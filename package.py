import json,hashlib,shutil,subprocess,sys
from pathlib import Path
p=Path('pack')
for d in ['cmd','config','app/ui/images']:(p/d).mkdir(exist_ok=True,parents=True)
(p/'manifest').write_bytes("""appname = radiance
version = 2.9.0-2
display_name = Radiance
desc = <p>在飞牛 NAS 使用 AMD 显卡运行 Radiance，提供本地聊天、模型管理、自定义下载源、硬件监控和局域网 API。</p><p>适用 x86_64，需支持的 RDNA 3、3.5 或 4 设备及兼容的 amdgpu 驱动。</p>
changelog = <p>新增可即时切换的桌面界面、会话记录、图片附件、页面缩放和字体设置，监控整合至设置页面。</p>
platform = x86
source = thirdparty
maintainer = Radiance
distributor = 伯承
desktop_uidir = ui
desktop_applaunchname = radiance.main
os_min_version = 1.2.1102
disable_authorization_path = false
micro_app = true
checkport = false
ctl_stop = true
""".encode())
for name,op in dict(install_init='',upgrade_init='',install_callback='setup',upgrade_callback='setup',config_init='',config_callback='configure',uninstall_init='stop',uninstall_callback='',main='"$1"').items():
 (p/'cmd'/name).write_bytes(('#!/bin/sh\n'+('exec /bin/sh "$TRIM_APPDEST/main.sh" '+op if op else 'exit 0')+'\n').encode())
for f,data in {'config/privilege':{'defaults':{'run-as':'package'},'username':'radiance','groupname':'radiance','join-groups':['video','render']},'config/resource':{},'app/ui/config':{'.url':{'radiance.main':{'title':'Radiance','icon':'images/icon_{0}.png','type':'iframe','gatewayPrefix':'/app/radiance','gatewaySocket':'app.sock','url':'/app/radiance/','allUsers':False,'feature':{'app':{'pageOrientation':'auto','desktopMode':'auto'}}}}}}.items():
 (p/f).write_text(json.dumps(data))
for n in [64,256]:
 for f in ['ICON.PNG' if n==64 else 'ICON_256.PNG',f'app/ui/images/icon_{n}.png']:shutil.copy(f'icons/{n}.png',p/f)
shutil.copytree('web',p/'app/web',dirs_exist_ok=True)
for f in ['main.sh','server.py','sources.py','ads.py','native.tar.gz','LICENSE','NOTICE','engine.py','patchelf','patchelf.COPYING','ld-linux-x86-64.so.2']:
 shutil.copy(f,p/'app')
def sha(f):
 with open(f,'rb') as stream:return hashlib.file_digest(stream,'sha256').hexdigest()
(p/'app/native.sha256').write_bytes(''.join(sha(f)+'  '+f+'\n' for f in ['native.tar.gz']).encode())
subprocess.run([sys.argv[1],'build','--directory',str(p),*[str(Path(x).resolve()) if not x.startswith('--') else x for x in sys.argv[2:]]],check=True)
Path('radiance.fpk.sha256').write_bytes((sha('radiance.fpk')+'  radiance.fpk\n').encode())
