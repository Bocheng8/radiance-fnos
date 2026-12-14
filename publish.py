import os,subprocess as sp,hashlib,json,re
repo=os.environ['GITHUB_REPOSITORY']
rid=os.environ['RID']
assert rid.isdigit()
base=f'repos/{repo}/releases'
def api(*args):return sp.check_output(['gh','api',*args])
r=json.loads(api(base+'/'+rid))
assert r['draft'] and r['tag_name']=='v2.9.0-fnos.1'
parts=sorted([a for a in r['assets'] if re.fullmatch('part-[0-9]{3}',a['name'])],key=lambda a:a['name'])
with open('radiance.fpk','wb') as out:
 for x in parts:out.write(api(base+'/assets/'+str(x['id']),'-H','Accept: application/octet-stream'))
with open('radiance.fpk','rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
assert sha==os.environ['SHA']==open('radiance.fpk.sha256').read().split()[0]
for f in ['radiance.fpk','radiance.fpk.sha256']:
 a=json.loads(sp.check_output(['curl','-fsS','-H','@-','-H','Content-Type: application/octet-stream','--data-binary','@'+f,f'https://uploads.github.com/repos/{repo}/releases/{rid}/assets?name={f}'],input=('Authorization: Bearer '+os.environ['GH_TOKEN']+'\n').encode()))
 with open(f,'rb') as data:assert a['digest']=='sha256:'+hashlib.file_digest(data,'sha256').hexdigest()
for x in parts:api('-X','DELETE',base+'/assets/'+str(x['id']))
api('-X','PATCH',base+'/'+rid,'-F','draft=false','-f','tag_name=v2.9.0-fnos.1','-f','make_latest=true')
