import base64,hashlib,http.client,json,os,socket,threading,time,unittest
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import ads,server

class Running:
 def poll(self):return None

captured=[]
class Engine(BaseHTTPRequestHandler):
 def log_message(self,*a):pass
 def do_POST(self):
  body=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
  captured.append(body)
  data=json.dumps({'choices':[{'message':{'role':'assistant','content':'image accepted'}}]}).encode()
  self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)));self.end_headers();self.wfile.write(data)

class Connection(http.client.HTTPConnection):
 def connect(self):self.sock=socket.socket(socket.AF_UNIX);self.sock.connect('test.sock')

class GatewayTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  Path('test.sock').unlink(missing_ok=True)
  cls.unix=server.Unix('test.sock',server.Handler)
  cls.engine=ThreadingHTTPServer(('127.0.0.1',0),Engine)
  server.port=cls.engine.server_port;server.proc=Running()
  for s in [cls.unix,cls.engine]:threading.Thread(target=s.serve_forever,daemon=True).start()
 @classmethod
 def tearDownClass(cls):
  for s in [cls.unix,cls.engine]:s.shutdown();s.server_close()
  Path('test.sock').unlink(missing_ok=True)
 def request(self,path,body=None,headers=None):
  h={'Host':'rewritten.internal','X-Trim-Isadmin':'true','X-Trim-Userid':'1000','X-Radiance-Fnos':server.token}
  h.update(headers or {})
  c=Connection('gateway');c.request('POST' if body else 'GET','/app/radiance/'+path,body,h);r=c.getresponse();status=r.status;data=r.read();c.close();return status,data
 def test_static_gateway(self):
  body=self.request('')[1]
  self.assertIn(b'name="userid" content="1000"',body)
  self.assertNotIn(b'__USERID__',body)
  for path in ['','app.js','style.css','sdk.js','chat-store.js','attachments.js','carousel.js','icon.png','promos/strata.jpg','promos/basalt.jpg','native/ads']:
   self.assertEqual(self.request(path)[0],200,path)
  self.assertEqual(self.request('app.js',headers={'X-Trim-Isadmin':'false'})[0],403)
  self.assertEqual(self.request('app.js',headers={'Sec-Fetch-Site':'cross-site'})[0],403)
  self.assertEqual(self.request('../server.py')[0],404)
 def test_image_proxy(self):
  image=Path('web/icon.png').read_bytes()
  parts=[{'type':'text','text':'看这张图片'},{'type':'image_url','image_url':{'url':'data:image/png;base64,'+base64.b64encode(image).decode()}}]
  body=json.dumps({'model':'local','messages':[{'role':'user','content':parts}],'stream':False}).encode()
  status,response=self.request('engine/v1/chat/completions',body,{'Content-Type':'application/json'})
  self.assertEqual(status,200)
  got=captured[-1]['messages'][0]['content']
  self.assertEqual(got,parts)
  self.assertEqual(base64.b64decode(got[1]['image_url']['url'].split(',')[1]),image)
  self.assertEqual(self.request('engine/v1/chat/completions',body,{'X-Radiance-Fnos':''})[0],403)
 def test_note_parser(self):
  def note(value):return 'window.syncData = '+json.dumps({'shareInfo':{'note_list':[{'note_title':'飞牛应用广告','html_content':value}]}})+';\n'
  good='https://example.com/banner.jpg'
  text='Strata: [{"image":"https://example.com/other.jpg"}]\nRadiance: '+json.dumps([{'image':good,'href':'https://example.com/'},{'image':good}])+'\nBasalt: none'
  items=ads.parse_note(note(text));self.assertEqual(len(items),2);self.assertIsNone(items[1]['href'])
  for v in ['none','','null','off']:
   self.assertEqual(ads.parse_note(note('Radiance: '+v)),[])
  self.assertEqual(ads.parse_note(note('Radiance: [{"image":"javascript:alert(1)"}]')),[])
  items=ads.parse_note(note('Radiance: [{"image":"'+good+'","href":"javascript:alert(1)"}]'))
  self.assertIsNone(items[0]['href'])

if __name__=='__main__':unittest.main(verbosity=2)
