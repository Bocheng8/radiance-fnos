"""Read the Radiance section of the shared note without executing remote code."""
import html,json,re,ssl,threading,time,urllib.request
from urllib.parse import urlsplit
import certifi

NOTE='https://share.weiyun.com/uOPyRyBP'
_slides=[]
_next=0
_busy=False
_lock=threading.Lock()

def https(value):
 if not isinstance(value,str) or len(value)>2048:return None
 try:
  p=urlsplit(value)
  if p.scheme=='https' and p.hostname and p.username is None and p.password is None:return value
 except ValueError:pass
 return None

def parse_note(text):
 match=re.search(r'window\.syncData\s*=\s*',text)
 if not match:return []
 data,_=json.JSONDecoder().raw_decode(text[match.end():].lstrip())
 note=next((n for n in data.get('shareInfo',{}).get('note_list',[]) if n.get('note_title')=='飞牛应用广告'),{})
 content=note.get('html_content','')
 if not isinstance(content,str):return []
 body=html.unescape(re.sub(r'<[^>]*>','',re.sub(r'</(?:p|div|li)>|<br\b[^>]*>','\n',content,flags=re.I)))
 section=re.search(r'^\s*Radiance[ \t]*[:：]([\s\S]*?)(?=^[ \t]*(?:Strata|Basalt)[ \t]*[:：]|\Z)',body,re.I|re.M)
 if not section:return []
 value=section[1].strip()
 if not value or value.lower() in ('none','null','off','无','无广告'):return []
 data=json.loads(value)
 if isinstance(data,dict):data=[data]
 if not isinstance(data,list):return []
 result=[]
 for item in data[:2]:
  if not isinstance(item,dict) or not https(item.get('image')):continue
  result.append(dict(image=item['image'],href=https(item.get('href')),alt=str(item.get('alt') or '应用推荐')[:80]))
 return result

class NoRedirect(urllib.request.HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None

def refresh():
 global _slides,_next,_busy
 try:
  client=urllib.request.build_opener(NoRedirect(),urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=certifi.where())))
  with client.open(NOTE,timeout=4.5) as response:
   body=response.read(256*1024+1)
   if len(body)>256*1024:raise ValueError('Note too large')
  slides=parse_note(body.decode('utf-8'))
  delay=300
 except Exception:slides=[];delay=60
 with _lock:_slides=slides;_next=time.monotonic()+delay;_busy=False

def slides():
 global _busy
 with _lock:
  if time.monotonic()>=_next and not _busy:
   _busy=True
   threading.Thread(target=refresh,daemon=True).start()
  return list(_slides)
