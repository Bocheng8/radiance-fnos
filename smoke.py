from pathlib import Path
from engine import command
import subprocess as sp
v=Path('var').resolve()
cmd,env=command(v/'runtime',v,Path('models/测试.rad').resolve(),dict(vram=128,context=8192),8799,[0])
for args in [cmd[:1]+['--help'],cmd+['--check']]:
 p=sp.run(args,env=env,capture_output=True,timeout=30)
 print(p.stdout[:500],p.stderr[:500],flush=True)
 p.check_returncode()
