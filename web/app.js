import {TrimApp} from './sdk.js';
const $=s=>document.querySelector(s), id=s=>document.getElementById(s),txt=(k,v)=>id(k).textContent=v;
const titles=['首页','聊天','模型管理','推理设置','API 服务','设置','赞赏支持','监控'],fields='root gpu context vram port lan'.split(' ');
let state,tab=0,timer,step=0;
function notify(v){let o=$('output');o.hidden=false;o.textContent=v;clearTimeout(timer);timer=setTimeout(()=>o.hidden=true,4300)}
function button(el,name,fn){let b=document.createElement('button');b.textContent=name;b.onclick=fn;el.append(b);return b}
function page(i){tab=i;$('h1').textContent=titles[i];document.querySelectorAll('section').forEach((e,j)=>e.hidden=i!==j);document.querySelectorAll('nav button').forEach((e,j)=>e.classList.toggle('on',i===j));document.querySelectorAll('footer button').forEach(b=>b.classList.toggle('on',+b.dataset.page===i));window.scrollTo(0,0);chat()}
let history=[],last='',seq=0;
id('clear').onclick=()=>{seq++;history=[];txt('messages','');id('send').disabled=false};
function chat(){let ok=state?.state==='服务就绪';id('empty').hidden=ok;id('talk').hidden=!ok;if(last!==state?.current){id('clear').click();last=state?.current}}
id('send').onclick=async()=>{
 const input=id('prompt'),content=input.value.trim(),n=++seq;if(!content)return;
 id('send').disabled=true;const messages=[...history,{role:'user',content}];
 function draw(a){txt('messages',a.map(x=>(x.role==='user'?'我':'Radiance')+'　'+x.content).join(String.fromCharCode(10,10)))}
 draw(messages);input.value='';
 try{
 let r=await fetch('engine/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json','X-Radiance-Fnos':$('meta[name=token]').content},body:JSON.stringify({model:'local',messages,stream:false})});
 let j=await r.json();if(n!==seq)return;if(!r.ok||!j.choices?.length)throw Error(j.error?.message||j.error||'推理失败');
 history=[...messages,j.choices[0].message];draw(history)
 }catch(e){if(n===seq){input.value=content;draw(history);notify(e.message)}}finally{if(n===seq)id('send').disabled=false}
};
titles.slice(0,6).forEach((t,i)=>button($('nav'),t,()=>page(i)));
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>page(+b.dataset.page));
function options(k,items,v){id(k).replaceChildren(...items.map(x=>new Option(x,x,false,x===v)))}
async function call(op='status',extra={},init=false){
 try{
 const res=await fetch('action',{method:'POST',headers:{'Content-Type':'application/json','X-Radiance-Fnos':$('meta[name=token]').content},body:JSON.stringify({op,...extra})});
 const s=await res.json();if(res.status===403&&state){location.reload();return}if(s.error)throw Error(s.error);
 const o=s.opt;
 if(init||!state||op==='save'){options('root',s.roots,o.root);for(let k of fields)id(k)[k==='lan'?'checked':'value']=o[k]}
 if(!state||op!=='status')options('source',o.sources,o.source);
 id('remove').disabled=o.source===o.sources[0];id('key').value=o.key;
 txt('endpoint','http://'+location.hostname+':'+o.port+'/v1 · '+(o.lan?'已启用':'已关闭'));
 txt('badge',s.state);txt('gpuTitle',s.gpus[0]?.[1]||'未检测到 AMD 显卡');
 txt('hardware',s.gpus.map(g=>'GPU '+g[0]+' · '+g[1]+' · 可用 '+g[4]+' / '+g[3]+' MiB · 设备访问 '+g[5]).join(' | ')||'请检查驱动和设备权限。需兼容的 RDNA 3 / 3.5 / 4 设备。');
 txt('memory',s.ram+' MiB');txt('space',s.disk+' GiB');txt('active','Radiance · ROCm'+' · '+(s.current||'请选择模型'));
 txt('folder',o.root||'请授权可读写的模型目录');txt('progress',s.progress);txt('log',s.log||'暂无引擎日志');
 if(!state||s.current!==state.current||JSON.stringify(s.models)!==JSON.stringify(state.models)){
 id('list').replaceChildren();for(let name of s.models){let row=document.createElement('div');row.className='row';row.textContent=name;id('list').append(row);let active=name===s.current;button(row,active?'卸载':'加载',()=>call(active?'stop':'load',{name}));button(row,'删除',()=>confirm('永久删除文件 '+name+'？')&&call('delete',{name})).disabled=active}}
 txt('devices',s.gpus.map(g=>g[1]+' · 已使用 '+(g[3]-g[4])+' / '+g[3]+' MiB').join('\n')||'未检测到可用显卡');
 txt('usage','内存可用 '+s.ram+' MiB · 磁盘可用 '+s.disk+' GiB · 每 10 秒刷新');
 txt('events',s.log||'等待引擎启动');state=s;chat();if(op!=='status')notify(op==='load'?'引擎正在启动':'操作已完成');return true
 }catch(e){notify(e.message);if(state)id('source').value=state.opt.source}
}
id('auth').onclick=async()=>{try{await new TrimApp().openAppSetting()}catch{notify('在飞牛应用中心 → Radiance → 设置中授权目录后重新打开应用')}};
id('scan').onclick=async()=>{if(await call())notify('已发现 '+state.models.length+' 个模型')};
id('source').onchange=e=>call('select',{source:e.target.value});
id('add').onclick=async()=>{if(await call('add',{source:id('mirror').value}))id('mirror').value=''};
id('remove').onclick=()=>call('remove',{source:id('source').value});
id('download').onclick=()=>call('download',{repo:id('repo').value.trim(),file:id('file').value.trim()});
id('show').onclick=()=>id('key').type=id('key').type==='password'?'text':'password';
id('reset').onclick=()=>confirm('重置后旧密钥将失效，继续？')&&call('key');
document.querySelectorAll('.save').forEach(b=>b.onclick=()=>call('save',Object.fromEntries(fields.map(k=>[k,k==='lan'?id(k).checked:id(k).type==='number'?Number(id(k).value):id(k).value]))));
['wechat','alipay','contact'].forEach((k,i)=>{let el=document.createElement('article');el.textContent=['微信赞赏','支付宝赞赏','交流与合作'][i];let img=new Image();img.src='support/'+k+'.png';el.append(img);id('qr').append(el)});
const tips=['先在首页查看显卡与驱动状态。','授权模型目录后，扫描已有模型，或选择下载源并填写仓库和文件名。','选择首页显示的显卡编号，按显存大小调整上下文长度。返回模型管理点击加载，完成后进入聊天。','按需打开局域网服务，复制密钥到客户端。','在设置中切换模型目录、查看日志或再次打开教程。'];
function slide(i){step=i;id('slide').src='guide/'+i+'.jpg';txt('step',(i+1)+' / 5　'+titles[[0,2,3,4,5][i]]);txt('tip',tips[i]);txt('next',i===4?'完成':'下一步');id('prev').disabled=!i}
id('help').onclick=()=>{slide(0);$('dialog').showModal()};id('prev').onclick=()=>slide(step-1);id('next').onclick=()=>step===4?$('dialog').close():slide(step+1);id('skip').onclick=()=>$('dialog').close();$('dialog').onclose=()=>localStorage.setItem('radiance-tour','1');
id('refresh').onclick=()=>call();page(0);call().then(()=>{if(!localStorage.getItem('radiance-tour'))id('help').click()});setInterval(()=>{if(!document.hidden)call()},10000);