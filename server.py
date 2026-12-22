import os,sys,json,subprocess as sp,signal,shutil,socket,socketserver,threading,secrets,urllib.request as url,ssl,re,http.client,time
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import certifi,sources,ads
os.umask(0o077)
A=Path(__file__).resolve().parent
V=Path(os.environ['TRIM_PKGVAR'])
R=V/'runtime'
P='/app/radiance/'
S=A/'app.sock'
roots=[Path(x).resolve() for x in os.getenv('TRIM_DATA_ACCESSIBLE_PATHS','').split(':') if x and Path(x).is_dir() and os.access(x,os.W_OK|os.R_OK)]
cfg=V/'settings.json'
opt=dict(source=sources.DEFAULT,sources=[sources.DEFAULT],root=str(roots[0]) if roots else '',gpu=0,context=8192,vram=0,port=8789,lan=False,key=secrets.token_urlsafe(32))
if cfg.exists(): opt.update(json.loads(cfg.read_text()))
if Path(opt['root']) not in roots:opt['root']=str(roots[0]) if roots else ''
lock=threading.RLock()
proc=api=None
token=secrets.token_urlsafe()
port=0
current=progress=''
def save():
 temp=cfg.with_suffix('.tmp')
 temp.write_text(json.dumps(opt))
 temp.replace(cfg)
save()
from engine import gpus,command
def root():
 d=Path(opt['root'])
 if d not in roots or d.resolve()!=d:raise ValueError('请先在飞牛应用设置中授权可读写模型目录')
 return d
def models():
 return [str(f.relative_to(root())) for f in root().rglob('*.rad') if f.is_file() and not f.is_symlink() and f.resolve()==f]
def stop():
 global proc,current
 if proc and proc.poll() is None:
  os.killpg(proc.pid,signal.SIGTERM)
  try:proc.wait(15)
  except sp.TimeoutExpired:os.killpg(proc.pid,signal.SIGKILL);proc.wait()
 proc=None
 current=''
def launch(name):
 global port,current,proc
 if name not in models():raise ValueError('请选择授权目录内的 .rad 模型')
 gpu=next((g for g in gpus() if int(g[0])==opt['gpu']),None)
 if not gpu or gpu[5]!='可用':raise ValueError('请检查 AMD 驱动、显卡编号和 kfd/render 设备权限')
 stop()
 with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
 cmd,env=command(R,V,root()/name,opt,port,gpu)
 with (V/'engine.log').open('ab') as log:
  proc=sp.Popen(cmd,cwd=V,env=env,start_new_session=True,stdout=log,stderr=log)
 current=name
def fetch(base,repo,file,dest):
 global progress
 tmp=dest.parent/('.'+secrets.token_hex(10)+'.part')
 try:
  with sources.download(base,repo,file,ssl.create_default_context(cafile=certifi.where())) as src,tmp.open('xb') as out:
   if 'text/html' in src.headers.get('content-type',''):raise ValueError('无效模型链接')
   while data:=src.read(1048576):
    out.write(data);progress=f'下载中 {out.tell()//1048576} MiB'
   if not out.tell() or int(src.headers.get('Content-Length',out.tell()))!=out.tell():raise ValueError('文件不完整')
  os.link(tmp,dest);progress='下载完成'
 except Exception as e:progress='下载失败 '+str(e)
 finally:tmp.unlink(missing_ok=True)
def status():
 log=V/'engine.log'
 tail=''
 if log.exists():
  with log.open('rb') as f:f.seek(max(0,log.stat().st_size-5000));tail=f.read().decode(errors='replace')
 state='未加载'
 if proc:
  state='启动失败，请查看日志' if proc.poll()!=None else '加载中'
  if proc.poll()==None:
   try:
    with url.urlopen(f'http://127.0.0.1:{port}/health',timeout=1) as r:
     if r.status==200:state='服务就绪'
   except Exception:pass
 mem=dict((k,int(v.split()[0])) for k,v in (line.split(':') for line in Path('/proc/meminfo').read_text().splitlines()))
 return dict(opt=dict(opt),roots=list(map(str,roots)),models=models() if opt['root'] else [],current=current,state=state,gpus=gpus(),log=tail,progress=progress,ram=mem['MemAvailable']//1024,disk=shutil.disk_usage(opt['root'] or V).free//2**30)
def action(x):
 global progress,api
 with lock:
  op=x['op'];name=x.get('name','')
  if op=='load':launch(name)
  elif op=='stop':stop()
  elif op=='delete':
   if name==current or name not in models():raise ValueError('请先卸载模型')
   (root()/name).unlink()
  elif op=='download':
   repo=x['repo'];file=x['file']
   if progress.startswith('下载中') or not re.fullmatch(r'[\w.-]+/[\w.-]+',repo) or not re.fullmatch(r'[\w.-]+\.rad',file) or '..' in repo+file:raise ValueError('请检查仓库和文件名，或等待下载结束')
   dest=root()/file
   if dest.exists():raise ValueError('模型已存在')
   progress='下载中';threading.Thread(target=fetch,args=(opt["source"],repo,file,dest),daemon=True).start()
  elif op in ('add','remove','select'):sources.change(opt,op,x['source']);save()
  elif op=='key':opt['key']=secrets.token_urlsafe(32);save()
  elif op=='save':
   if x['root'] not in [str(r) for r in roots]+['']:raise ValueError('无效设置')
   for k,lo,hi in [('port',1024,65535),('gpu',0,128),('context',128,1048576),('vram',0,524288),]:
    if type(x[k])!=int or not lo<=x[k]<=hi:raise ValueError('请检查 '+k)
   if x['root']!=opt['root']:
    if progress.startswith('下载中'):raise ValueError('请等待下载结束')
    stop()
   listen(x['lan'] is True,x['port'])
   opt.update({k:x[k] for k in 'root gpu context vram port'.split()});opt['lan']=bool(api);save()
  elif op!='status':raise ValueError('未知操作')
  return status()

class Handler(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def reply(self,body,mime='application/json',status=200):
  if not isinstance(body,bytes):body=json.dumps(body).encode()
  self.send_response(status);self.send_header('Content-Type',mime);self.send_header('Content-Length',str(len(body)))
  self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Content-Security-Policy',"frame-ancestors 'self'");self.end_headers()
  if self.command!='HEAD':self.wfile.write(body)
 def handle_request(self):
  lan=isinstance(self.server,ThreadingHTTPServer)
  route=self.path.split('?')[0]
  if lan:
   k=self.headers.get('x-api-key') or self.headers.get('Authorization','').removeprefix('Bearer ')
   if not secrets.compare_digest(k.encode(),opt['key'].encode()):return self.reply({'error':'Unauthorized'},status=401)
   if route not in ['/v1/messages','/v1/chat/completions','/v1/models','/v1/responses','/v1/messages/count_tokens','/v1/completions','/v1/embeddings']:return self.send_error(404)
   target=self.path
  else:
   if self.headers.get('X-Trim-Isadmin')!='true' or not self.headers.get('X-Trim-Userid','').isdigit() or self.headers.get('Sec-Fetch-Site') in ('cross-site','same-site'):return self.send_error(403)
   if route==P.rstrip('/'):route=P
   if not route.startswith(P):return self.send_error(404)
   path=route[len(P):]
   if path=='native/ads' and self.command in ('GET','HEAD'):return self.reply({'slides':ads.slides()})
   if path in ('engine/v1/chat/completions','engine/v1/models'):target=self.path[len(P+'engine'):]
   elif self.command in ('GET','HEAD'):
    path=path or 'index.html'
    if not re.fullmatch(r'index\.html|app\.js|style\.css|chat-store\.js|attachments\.js|carousel\.js|support/\w+\.png|guide/\w+\.jpg|promos/(?:strata|basalt)\.jpg|icon\.png|bridge\.js|sdk\.js',path):return self.send_error(404)
    f=A/'web'/path
    if not f.is_file():return self.send_error(404)
    return self.reply(f.read_bytes().replace(b'__TOKEN__',token.encode()).replace(b'__USERID__',self.headers['X-Trim-Userid'].encode()) if path=='index.html' else f.read_bytes(),{'.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.jpg':'image/jpeg','.png':'image/png'}[f.suffix])
   elif path!='action':return self.send_error(404)
   if self.command=='POST' and self.headers.get('X-Radiance-Fnos')!=token:return self.reply({'error':'服务已重启，请刷新窗口'},status=403)
  n=int(self.headers.get('Content-Length',0))
  if not 0<=n<=64*1024**2:return self.send_error(413)
  body=self.rfile.read(n)
  if not lan and path=='action':
   try:return self.reply(action(json.loads(body)))
   except Exception as e:return self.reply({'error':str(e)},status=400)
  if not proc or proc.poll()!=None:return self.reply({'error':'请先加载模型'},status=503)
  c=http.client.HTTPConnection('127.0.0.1',port,timeout=1800)
  try:
   c.request(self.command,target,body,{'Via':'1.1 radiance-fnos','Content-Type':self.headers.get('Content-Type','application/json'),'Accept':self.headers.get('Accept','*/*')})
   r=c.getresponse();mime=r.getheader('Content-Type','application/octet-stream')
   if 'text/html' in mime:
    return self.send_error(502)
   self.send_response(r.status);self.send_header('Content-Type',mime);self.send_header('Cache-Control','no-store');self.end_headers()
   while data:=r.read1(65536):self.wfile.write(data)
  except (ConnectionError,http.client.HTTPException,TimeoutError):self.close_connection=True
  finally:c.close()
 do_GET=do_POST=do_HEAD=handle_request
class Unix(socketserver.ThreadingMixIn,socketserver.UnixStreamServer):
 daemon_threads=True
def listen(enabled,p):
 global api
 if enabled and api and api.server_port==p:return
 new=ThreadingHTTPServer(('0.0.0.0',p),Handler) if enabled else None
 if api:api.shutdown();api.server_close()
 api=new
 if api:threading.Thread(target=api.serve_forever,daemon=True).start()
def shutdown(*args):
 stop();S.unlink(missing_ok=True);sys.exit()
if __name__=='__main__':
 if S.is_socket():S.unlink()
 server=Unix(str(S),Handler);S.chmod(0o660)
 signal.signal(signal.SIGTERM,shutdown)
 try:listen(opt['lan'],opt['port'])
 except OSError:opt['lan']=False;save()
 server.serve_forever()
