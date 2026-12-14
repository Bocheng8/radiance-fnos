import urllib.request as request,ipaddress,socket,re
from urllib.parse import urlsplit,quote
DEFAULT='https://huggingface.co'
def validate(uri):
 u=urlsplit(uri)
 if u.scheme!='https' or not u.hostname or u.username!=None or u.fragment or u.port not in (None,443) or '\\' in uri:raise ValueError('请使用公开的 HTTPS 镜像地址')
 for rec in socket.getaddrinfo(u.hostname,443,type=socket.SOCK_STREAM):
  if not ipaddress.ip_address(rec[4][0]).is_global:raise ValueError('下载源必须指向公网')
 return uri
class Checked(request.HTTPRedirectHandler):
 def redirect_request(self,req,fp,code,msg,headers,newurl):
  return super().redirect_request(req,fp,code,msg,headers,validate(newurl))
def download(base,repo,file,context):
 uri=base+'/'+quote(repo)+'/resolve/main/'+quote(file)
 return request.build_opener(Checked(),request.HTTPSHandler(context=context)).open(validate(uri),timeout=90)
def change(opt,op,value):
 value=value.strip().rstrip('/')
 if op=='add':
  if not re.fullmatch(r'https://[A-Za-z0-9.-]+(?::443)?(?:/[\w.-]+)*',value) or '..' in value:raise ValueError('请输入 HTTPS 根地址，不含参数、账号或令牌')
  validate(value)
  if value not in opt['sources']:opt['sources'].append(value)
 if value not in opt['sources']:raise ValueError('下载源不存在')
 if op=='remove':
  if value==DEFAULT:raise ValueError('内置源不能删除')
  opt['sources'].remove(value)
  if opt['source']==value:opt['source']=DEFAULT
 else:opt['source']=value
