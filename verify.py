"""Inspect the actual signed native artifact, including its nested executable modes."""
import hashlib
import json
from pathlib import Path
import tarfile

ROOT=Path(__file__).resolve().parent
with tarfile.open(ROOT/'radiance.fpk') as outer:
    names=outer.getnames()
    assert 'META-INF/signature.json' in names
    checksums=json.load(outer.extractfile('META-INF/checksums.json'))
    for item in checksums['files']:
        digest=hashlib.sha256()
        with outer.extractfile(item['path']) as f:
            for block in iter(lambda:f.read(4*1024*1024),b''):digest.update(block)
        assert digest.hexdigest()==item['sha256'],item['path']
    fields={k.strip():v.strip() for line in outer.extractfile('manifest').read().decode().splitlines() if '=' in line for k,v in [line.split('=',1)]}
    assert fields['appname']=='radiance' and fields['version']=='2.9.0-2'
    assert fields['maintainer']=='Radiance' and fields['distributor']=='伯承'
    assert 'install_dep_apps' not in fields
    resources=json.load(outer.extractfile('config/resource'));assert 'docker-project' not in resources
    privilege=json.load(outer.extractfile('config/privilege'));assert privilege['defaults']['run-as']=='package'
    for name in names:
        assert not name.endswith(('.key','.csr')) and '.private' not in name
    found=set();entry=None
    with tarfile.open(fileobj=outer.extractfile('app.tgz'),mode='r|gz') as app:
        for item in app:
            found.add(item.name)
            assert '/docker/' not in item.name and '.private' not in item.name and not item.name.endswith('.key')
            if item.name.endswith('web/index.html'):
                html=app.extractfile(item).read()
                assert html.count(b'href="https://github.com/Bocheng8/radiance-fnos"')==2
            if item.name.endswith('ui/config'):
                entry=json.load(app.extractfile(item))['.url']['radiance.main']
    assert entry['gatewaySocket']=='app.sock' and entry['gatewayPrefix']=='/app/radiance'
    for n in ('native.tar.gz','ld-linux-x86-64.so.2','ads.py','web/app.js','web/sdk.js','web/attachments.js','web/chat-store.js','web/carousel.js','web/promos/strata.jpg','web/promos/basalt.jpg','web/guide/4.jpg','web/support/wechat.png'):
        assert any(f.endswith(n) for f in found),n
print('Signed FPK contents verified')
