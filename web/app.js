import {TrimApp} from './sdk.js';
import {readImage,contentParts,MAX_FILES} from './attachments.js';
import {loadChats,saveChats} from './chat-store.js';
import {initCarousel} from './carousel.js';
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],id=s=>document.getElementById(s),txt=(k,v)=>id(k).textContent=v;
const fields='root gpu context vram port lan'.split(' '),titles={home:'首页',chat:'聊天',models:'模型管理',tasks:'任务',settings:'设置'};
let state,pageName='home',pane='display',chats=[],current='',pending=null,reading=false,step=0,writeQueue=Promise.resolve(),draftTimer,statusBusy=false;
let prefs={mode:'desktop',zoom:1,font:14};
try{Object.assign(prefs,JSON.parse(localStorage.getItem('radiance-display')||'{}'))}catch{}
if(!['desktop','original'].includes(prefs.mode))prefs.mode='desktop';
if(![.75,.85,1,1.1,1.25,1.5].includes(prefs.zoom))prefs.zoom=1;
if(![12,14,16,18,20].includes(prefs.font))prefs.font=14;
function notify(s){const o=$('output');o.hidden=false;o.textContent=String(s);clearTimeout(window.noticeTimer);window.noticeTimer=setTimeout(()=>o.hidden=true,6000)}
function storePrefs(){try{localStorage.setItem('radiance-display',JSON.stringify(prefs))}catch{notify('浏览器无法保存显示偏好，本次更改仍然生效')}}
function display(){id('app').className=prefs.mode;document.documentElement.style.setProperty('--zoom',prefs.zoom);document.documentElement.style.fontSize=prefs.font+'px';id('zoom').value=prefs.zoom;id('font').value=prefs.font;all('input[name=mode]').forEach(x=>x.checked=x.value===prefs.mode)}
display();
function persist(){const snapshot=structuredClone(chats);writeQueue=writeQueue.catch(()=>{}).then(()=>saveChats(snapshot)).catch(()=>notify('聊天记录未能保存，浏览器存储空间可能不足。请清理不需要的会话。'));return writeQueue}
function convo(){return chats.find(c=>c.id===current)}
function menu(open){id('app').classList.toggle('menu-open',open);id('scrim').hidden=!open}
id('open-menu').onclick=()=>menu(true);id('close-menu').onclick=()=>menu(false);id('scrim').onclick=()=>menu(false);
function go(name,nextPane){pageName=name;if(nextPane)pane=nextPane;
 all('[data-view]').forEach(x=>x.hidden=x.dataset.view!==name);all('[data-pane]').forEach(x=>x.hidden=x.dataset.pane!==pane);
 all('[data-go]').forEach(x=>x.classList.toggle('on',x.dataset.go===name));all('[data-setting]').forEach(x=>x.classList.toggle('on',name==='settings'&&x.dataset.setting===pane));
 txt('heading',name==='home'&&prefs.mode==='desktop'?'新聊天':titles[name]);menu(false);
 if(name==='chat'){ensureChat();drawMessages();restoreDraft()}
 if(name==='home')stats();
}
all('[data-go]').forEach(x=>x.onclick=()=>go(x.dataset.go));all('[data-setting]').forEach(x=>x.onclick=()=>go('settings',x.dataset.setting));
id('apply-mode').onclick=()=>{prefs.mode=$('input[name=mode]:checked').value;display();storePrefs();persist();go(pageName,pane);notify('界面已切换，无需重启')};
for(const k of ['zoom','font'])id(k).onchange=()=>{prefs[k]=Number(id(k).value);display();storePrefs()};
id('reset-display').onclick=()=>{prefs.zoom=1;prefs.font=14;display();storePrefs()};
function makeChat(){const c={id:crypto.randomUUID?.()||Date.now()+'-'+Math.random(),title:'新聊天',messages:[],images:[],draft:'',tokens:0,updated:Date.now()};chats.unshift(c);current=c.id;renderConversations();persist();return c}
function ensureChat(){return convo()||makeChat()}
function renderConversations(){try{localStorage.setItem('radiance-current-chat',current)}catch{}const el=id('conversations');el.replaceChildren();for(const c of chats){const b=document.createElement('button');b.className='conversation'+(c.id===current?' active':'');b.textContent=c.title;const s=document.createElement('span');s.textContent=new Date(c.updated).toLocaleDateString();b.append(s);b.onclick=()=>{stashDraft();current=c.id;go('chat');renderConversations()};el.append(b)}stats()}
function stats(){txt('stat-chats',chats.length);txt('stat-messages',chats.reduce((n,c)=>n+c.messages.length,0));txt('stat-tokens',chats.reduce((n,c)=>n+(c.tokens||0),0).toLocaleString());
 const heat=id('heat');heat.replaceChildren();const now=new Date();now.setHours(23,59,59,999);for(let i=167;i>=0;i--){const date=new Date(now);date.setDate(date.getDate()-i);const label=date.toLocaleDateString();const active=chats.some(c=>new Date(c.updated).toLocaleDateString()===label&&c.messages.length);const cell=document.createElement('i');cell.title=label;if(active)cell.setAttribute('aria-label',label+' 有对话');heat.append(cell)}
}
function stashDraft(){const c=convo();if(c){c.draft=id('prompt').value;persist()}}
function restoreDraft(){const c=convo();if(!c)return;id('prompt').value=c.draft||'';txt('chat-title',c.title);drawAttachments();buttons()}
id('prompt').oninput=()=>{const c=ensureChat();c.draft=id('prompt').value;clearTimeout(draftTimer);draftTimer=setTimeout(persist,350)};
id('prompt').onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();id('send').click()}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)persist()});
id('home-title').onclick=()=>go('home');
id('new-chat').onclick=()=>{stashDraft();makeChat();go('chat')};
async function clearChats(){if(pending||reading)return notify('请等待生成或附件读取完成');if(!confirm('永久清空此浏览器保存的全部聊天记录和图片？'))return;chats=[];current='';id('prompt').value='';await persist();renderConversations();go('home')}
id('clear-chats').onclick=id('clear-chats-settings').onclick=clearChats;
id('delete-chat').onclick=()=>{if(pending||reading)return notify('请等待生成或附件读取完成');if(!confirm('删除当前会话及其图片？'))return;chats=chats.filter(c=>c.id!==current);current='';persist();renderConversations();go('home')};
function buttons(){id('send').disabled=!!pending||reading||state?.state!=='服务就绪';id('attach').disabled=reading||!!pending;id('prompt').disabled=!!pending;id('stop-send').hidden=!pending;id('delete-chat').disabled=!!pending||reading;txt('task-chat',pending?'正在生成回答':'没有正在生成的回答')}
function drawAttachments(){const host=id('attachments');host.replaceChildren();for(const [i,image] of (convo()?.images||[]).entries()){const d=document.createElement('div');d.className='attachment';const img=new Image();img.src=image.url;img.alt=image.name;const b=document.createElement('button');b.textContent='×';b.setAttribute('aria-label','移除'+image.name);b.disabled=!!pending||reading;b.onclick=()=>{convo().images.splice(i,1);persist();drawAttachments()};const n=document.createElement('small');n.textContent=image.name;d.append(img,b,n);host.append(d)}}
id('attach').onclick=()=>{id('image-input').value='';id('image-input').click()};
async function addImages(files){if(reading||pending)return;const c=ensureChat();reading=true;buttons();drawAttachments();
 try{for(const file of files){if(c.images.length>=MAX_FILES){notify('每次最多添加 4 张图片');break}try{c.images.push(await readImage(file))}catch(e){notify(e.message)}}await persist()}
 finally{reading=false;if(convo()===c)drawAttachments();buttons();id('image-input').value=''}
}
id('image-input').onchange=e=>addImages([...e.target.files]);
id('prompt').addEventListener('paste',e=>{const files=[...e.clipboardData.files];if(files.length){e.preventDefault();addImages(files)}});
id('messages').addEventListener('dragover',e=>e.preventDefault());id('messages').addEventListener('drop',e=>{e.preventDefault();addImages([...e.dataTransfer.files])});
function renderContent(el,content){if(Array.isArray(content)){for(const part of content){if(part.type==='text'){const p=document.createElement('div');p.textContent=part.text;el.append(p)}else if(part.type==='image_url'&&/^data:image\/(jpeg|png|webp|gif);base64,/.test(part.image_url?.url||'')){const img=new Image();img.src=part.image_url.url;img.alt='会话图片';el.append(img)}}}else el.textContent=String(content||'')}
function drawMessages(){const host=id('messages'),c=convo();host.replaceChildren();const messages=[...(c?.messages||[]),...(pending?.chat===c?[pending.user]:[])];
 if(!messages.length){const p=document.createElement('p');p.className='muted';p.textContent='开始一个新的对话，也可以添加图片。';host.append(p)}
 for(const m of messages){const d=document.createElement('div');d.className='message '+(m.role==='user'?'user':'assistant');const bubble=document.createElement('div');bubble.className='bubble';if(m.role==='assistant'){const h=document.createElement('span');h.className='speaker';h.textContent='Radiance';bubble.append(h)}const text=document.createElement('div');renderContent(text,m.content);bubble.append(text);d.append(bubble);host.append(d)}
 if(pending?.chat===c){const p=document.createElement('p');p.className='muted';p.textContent='正在生成…';host.append(p)}host.scrollTop=host.scrollHeight;
}
id('send').onclick=async()=>{
 if(pending||reading)return;if(state?.state!=='服务就绪')return notify('请先加载模型，等待服务就绪');
 const c=ensureChat(),text=id('prompt').value.trim(),images=[...c.images];if(!text&&!images.length)return;
 const user={role:'user',content:contentParts(text,images)},draft=c.draft,controller=new AbortController();
 const payload=JSON.stringify({model:'local',messages:[...c.messages,user],stream:false});
 if(new Blob([payload]).size>60*1024*1024)return notify('此会话包含的图片过多，请新建会话后发送');
 pending={chat:c,user,controller};c.draft='';c.images=[];restoreDraft();drawMessages();await persist();
 const timeout=setTimeout(()=>controller.abort(),10*60*1000);
 try{
  const res=await fetch('engine/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json','X-Radiance-Fnos':$('meta[name=token]').content},body:payload,signal:controller.signal});
  const j=await res.json().catch(()=>({error:'推理服务没有返回有效内容'}));
  if(!res.ok||!j.choices?.[0]?.message)throw Error(typeof j.error==='string'?j.error:j.error?.message||'推理失败，请查看设置中的监控与日志');
  const response=j.choices[0].message;if(typeof response.content!=='string'&&!Array.isArray(response.content))throw Error('模型未返回可显示的回答');
  c.messages.push(user,{role:'assistant',content:response.content});c.updated=Date.now();c.tokens+=(j.usage?.total_tokens||0);if(c.title==='新聊天')c.title=(text||images[0]?.name||'图片对话').slice(0,32);
 }catch(e){c.draft=draft||text;c.images=images;notify((e.name==='AbortError'?'生成已停止或超时':e.message)+(images.length?'。若模型不支持图片，请移除附件或更换视觉模型。':''))}
 finally{clearTimeout(timeout);pending=null;await persist();renderConversations();if(convo()===c){restoreDraft();drawMessages()}buttons()}
};
id('stop-send').onclick=()=>pending?.controller.abort();
function options(k,items,value){id(k).replaceChildren(...items.map(v=>new Option(v,v,false,v===value)))}
function button(el,title,fn){const b=document.createElement('button');b.textContent=title;b.onclick=fn;el.append(b);return b}
function renderStatus(s,op,first){const o=s.opt;
 if(first||op==='save'){options('root',s.roots,o.root);for(const k of fields)id(k)[k==='lan'?'checked':'value']=o[k]}
 if(first||op!=='status'){options('source',o.sources,o.source);options('source-settings',o.sources,o.source)}
 id('remove').disabled=o.source===o.sources[0];id('key').value=o.key;
 txt('endpoint','http://'+location.hostname+':'+o.port+'/v1 · '+(o.lan?'已启用':'已关闭'));txt('badge',s.state);txt('gpuTitle',s.gpus[0]?.[1]||'未检测到 AMD 显卡');
 txt('hardware',s.gpus.map(g=>'GPU '+g[0]+' · '+g[1]+' · 可用 '+g[4]+' / '+g[3]+' MiB · 设备访问 '+g[5]).join(' | ')||'请检查驱动和设备权限。需兼容的 RDNA 3 / 3.5 / 4 设备。');
 txt('memory',s.ram+' MiB');txt('space',s.disk+' GiB');txt('active','Radiance · ROCm · '+(s.current||'请选择模型'));txt('folder',o.root||'请先授权可读写的模型目录');txt('progress',s.progress);txt('task-progress',s.progress||'暂无下载任务');txt('task-engine',s.state);txt('model-name',s.current||'未加载模型');txt('gpu-name',s.gpus[0]?.[1]||'查看本地模型');
 txt('devices',s.gpus.map(g=>'GPU '+g[0]+' · '+g[1]+' · 已使用 '+(g[3]-g[4])+' / '+g[3]+' MiB').join('\n')||'未检测到可用显卡');txt('usage','内存可用 '+s.ram+' MiB · 磁盘可用 '+s.disk+' GiB · 每 10 秒刷新');txt('log',s.log||'暂无引擎日志');
 txt('chat-status',s.state==='服务就绪'?'Ctrl / ⌘ + Enter 发送。图片需视觉模型，单张最多 10 MiB，最多 4 张。':'请先加载模型，等待服务就绪。聊天记录保存在此浏览器。');
 if(first||s.current!==state?.current||JSON.stringify(s.models)!==JSON.stringify(state?.models)){
  const list=id('list');list.replaceChildren();for(const name of s.models){const row=document.createElement('div');row.className='row';const span=document.createElement('span');span.textContent=name;row.append(span);list.append(row);const active=s.current===name;button(row,active?'卸载':'加载',()=>call(active?'stop':'load',{name}));button(row,'删除',()=>confirm('永久删除文件 '+name+'？')&&call('delete',{name})).disabled=active}
 }
 state=s;buttons();
}
async function call(op='status',extra={}){
 if(op==='status'&&statusBusy)return false;if(op==='status')statusBusy=true;
 try{const res=await fetch('action',{method:'POST',headers:{'Content-Type':'application/json','X-Radiance-Fnos':$('meta[name=token]').content},body:JSON.stringify({op,...extra}),signal:AbortSignal.timeout(15000)});const s=await res.json().catch(()=>({error:'无法连接应用，请刷新页面'}));if(!res.ok||s.error)throw Error(s.error||'请求失败');renderStatus(s,op,!state);if(op!=='status')notify(op==='load'?'引擎正在启动':'操作已完成');return true}
 catch(e){notify(e.message);if(state)for(const k of ['source','source-settings'])id(k).value=state.opt.source;return false}
 finally{if(op==='status')statusBusy=false}
}
id('auth').onclick=id('auth-settings').onclick=async()=>{try{await new TrimApp().openAppSetting()}catch{notify('在飞牛应用中心 → Radiance → 设置中授权模型目录，然后重新打开应用')}};
id('scan').onclick=async()=>{if(await call())notify('已发现 '+state.models.length+' 个模型')};
for(const k of ['source','source-settings'])id(k).onchange=e=>call('select',{source:e.target.value});
id('add').onclick=async()=>{if(await call('add',{source:id('mirror').value}))id('mirror').value=''};
id('remove').onclick=()=>call('remove',{source:id('source-settings').value});
id('download').onclick=()=>call('download',{repo:id('repo').value.trim(),file:id('file').value.trim()});
id('show').onclick=()=>id('key').type=id('key').type==='password'?'text':'password';id('reset').onclick=()=>confirm('重置后旧密钥将失效，继续？')&&call('key');
all('.save').forEach(b=>b.onclick=()=>call('save',Object.fromEntries(fields.map(k=>[k,k==='lan'?id(k).checked:id(k).type==='number'?Number(id(k).value):id(k).value]))));
id('refresh').onclick=()=>call();
['wechat','alipay','contact'].forEach((k,i)=>{const el=document.createElement('article');el.textContent=['微信赞赏','支付宝赞赏','交流与合作'][i];const img=new Image();img.src='support/'+k+'.png';img.alt=['微信赞赏码','支付宝赞赏码','交流与合作二维码'][i];el.append(img);id('qr').append(el)});
const tips=['在首页查看会话概览，项目原版首页可查看硬件状态。','授权模型目录，扫描 .rad 文件或下载兼容模型。','保存推理设置后重新加载模型。图片问答需要支持图片的视觉模型。','按需开启局域网 API，使用访问密钥调用。','设置中可即时切换界面、调整缩放与字体，并查看监控。'];
function slide(i){step=i;id('slide').src='guide/'+i+'.jpg';txt('step',(i+1)+' / 5');txt('tip',tips[i]);txt('next',i===4?'完成':'下一步');id('prev').disabled=!i}
id('help').onclick=()=>{slide(0);id('tutorial').showModal()};id('prev').onclick=()=>slide(step-1);id('next').onclick=()=>step===4?id('tutorial').close():slide(step+1);id('skip').onclick=()=>id('tutorial').close();id('tutorial').onclose=()=>{try{localStorage.setItem('radiance-tour','1')}catch{}};
initCarousel();
try{chats=await loadChats();chats=chats.filter(c=>c&&Array.isArray(c.messages)&&typeof c.id==='string');for(const c of chats){c.images??=[];c.draft??=''}}catch{notify('此浏览器无法保存聊天记录，关闭页面后会丢失本次会话')}
try{current=localStorage.getItem('radiance-current-chat')||chats[0]?.id||''}catch{current=chats[0]?.id||''}
renderConversations();go('home');await call();
try{if(!localStorage.getItem('radiance-tour'))id('help').click()}catch{}
setInterval(()=>{if(!document.hidden)call()},10000);
