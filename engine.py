import os,json
from pathlib import Path

def gpus():
 result=[]
 for d in sorted(Path('/sys/class/kfd/kfd/topology/nodes').glob('[0-9]*'),key=lambda p:int(p.name)):
  try:
   props=dict(l.split()[:2] for l in (d/'properties').read_text().splitlines() if len(l.split())>=2)
   ver=int(props.get('gfx_target_version','0'))
   if not ver:continue
   node='renderD'+props['drm_render_minor']
   dev=Path('/sys/class/drm')/node/'device'
   def mib(name):
    try:return int((dev/('mem_info_vram_'+name)).read_text())//1048576
    except OSError:return 0
   total=mib('total')
   ok=all(os.access(p,os.R_OK|os.W_OK) for p in ['/dev/kfd','/dev/dri/'+node])
   gfx='gfx%d%d%x'%(ver//10000,ver//100%100,ver%100)
   state='权限不足' if not ok else '可用' if gfx.startswith(('gfx110','gfx115','gfx120')) else '架构未验证'
   result.append([len(result),'AMD Radeon · '+gfx,gfx,total,max(0,total-mib('used')),state,node])
  except (KeyError,ValueError,OSError):continue
 return result

def command(r,v,model,opt,port,gpu):
 home=r/'root/opt/radiance'
 system=r/'root/usr/lib/x86_64-linux-gnu'
 paths=[home/'lib',system]+sorted({p.parent for p in home.rglob('*.so*')})
 env=dict(os.environ,HOME=str(v),RADIANCE_HOME=':'.join(map(str,paths)),ROCR_VISIBLE_DEVICES=str(gpu[0]),GPU_MAX_ALLOC_PERCENT='100',GPU_MAX_HEAP_SIZE='100')
 cfg=v/'engine.yaml'
 cfg.write_text('server:\n  host: 127.0.0.1\n  port: %d\n  download-dir: %s\n'%(port,json.dumps(str(model.parent),ensure_ascii=False))+
   ('memory:\n  gpu-headroom-mib: %d\n'%opt['vram'] if opt['vram'] else '')+
   'models:\n  local:\n    model: %s\n    max-model-len: %d\n'%(json.dumps(str(model),ensure_ascii=False),opt['context']))
 return [Path(__file__).resolve().parent/'ld-linux-x86-64.so.2','--library-path',':'.join(map(str,paths)),home/'bin/radiance','--config',cfg],env
