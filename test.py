import os,socket,subprocess,http.client,threading,json
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
from PIL import Image
class Connection(http.client.HTTPConnection):
 def connect(self):
  self.sock=socket.socket(socket.AF_UNIX);self.sock.connect('app.sock')
class Gateway(BaseHTTPRequestHandler):
 def forward(self):
  c=Connection('internal')
  c.request(self.command,self.path,self.rfile.read(int(self.headers.get('Content-Length',0))),{**dict(self.headers),'Host':'internal','X-Trim-Userid':'1000','X-Trim-Isadmin':'true'})
  r=c.getresponse();self.send_response(r.status);self.send_header('Content-Type',r.getheader('Content-Type'));self.end_headers();self.wfile.write(r.read());c.close()
 do_GET=do_POST=forward
s=ThreadingHTTPServer(('127.0.0.1',0),Gateway)
threading.Thread(target=s.serve_forever,daemon=True).start()
d=Path('guide');d.mkdir(exist_ok=True)
from PIL import ImageDraw
import math
icon=Image.new('RGBA',(512,512))
draw=ImageDraw.Draw(icon)
draw.rounded_rectangle((0,0,511,511),112,'#251936')
for i in range(16):
 a=i*math.pi/8
 def pt(r):return (256+r*math.cos(a),256+r*math.sin(a))
 draw.line([pt(104),pt(194 if i%2==0 else 154)],'#ff9052',24)
draw.ellipse((181,181,331,331),fill='#ffd375')
for size in [64,256]:icon.resize((size,size)).save(d/f'{size}.png')
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox'])
 page=b.new_page(viewport={'width':1600,'height':1050})
 page.on('pageerror',lambda e:print(e))
 page.set_default_timeout(6000)
 page.goto(f'http://127.0.0.1:{s.server_port}/app/radiance/')
 page.click('#skip')
 page.wait_for_function("document.querySelector('#badge').textContent.length>0")
 for i,j in enumerate([0,2,3,4,5]):
  page.locator('nav button').nth(j).click()
  page.screenshot(path=str(d/f'{i}.jpg'))
 page.locator('nav button').nth(2).click()
 page.fill('#mirror','https://example.com');page.click('#add')
 page.wait_for_function("document.querySelector('#source').value==='https://example.com'")
 for op in ['stop','start']:subprocess.run(['sh','main.sh',op],check=True)
 page.reload()
 page.locator('nav button').nth(2).click()
 page.wait_for_function("document.querySelector('#source').value==='https://example.com'")
 page.select_option('#source','https://huggingface.co')
 page.wait_for_function("document.querySelector('#remove').disabled")
 page.select_option('#source','https://example.com')
 page.wait_for_function("!document.querySelector('#remove').disabled")
 page.click('#remove')
 page.wait_for_function("document.querySelector('#source').options.length===1")
 assert page.locator('#source').input_value()=='https://huggingface.co'
 page.locator('footer button').first.click()
 assert page.locator('h1').inner_text()=='监控'
 page.locator('footer button').last.click()
 assert page.locator('#qr img').count()==3 and page.locator('#qr').is_visible()
 b.close()
