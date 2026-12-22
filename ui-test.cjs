const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'C:/Users/Administrator/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs=require('fs'),path=require('path'),assert=require('assert');
const png=fs.readFileSync('web/icon.png'),out='.private/ui-results';fs.mkdirSync(out,{recursive:true});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function recommendations(browser){
 const context=await browser.newContext({viewport:{width:1600,height:1000},reducedMotion:'no-preference'});
 await context.addInitScript(()=>localStorage.setItem('radiance-tour','1'));
 let phase='remote';
 await context.route('**/*',r=>{
  const u=new URL(r.request().url()),p=u.pathname.replace('/app/radiance/','');
  if(u.host==='image.example.com')return u.pathname==='/broken.png'?r.abort():r.fulfill({body:png,contentType:'image/png'});
  if(p==='native/ads')return phase==='offline'?r.fulfill({status:503,json:{}}):r.fulfill({json:{slides:phase==='broken'?[{image:'https://image.example.com/broken.png'}]:[{image:'https://image.example.com/one.png',href:'https://example.com/'},{image:'https://image.example.com/two.png'}]}});
  if(p==='action')return r.fulfill({status:503,json:{error:'offline test'}});
  const f=path.join('web',p||'index.html');return fs.existsSync(f)?r.fulfill({path:f}):r.abort();
 });
 const p=await context.newPage();await p.goto('http://localhost/app/radiance/');
 await p.waitForFunction(()=>document.querySelector('[data-carousel] img').src.startsWith('https://image.example.com'));
 assert.equal(await p.locator('[data-carousel] a').count(),2,'one linked slide per component');
 await p.mouse.move(1400,30);await p.waitForFunction(()=>document.querySelector('.carousel-track').style.transform==='translateX(-100%)',{},{timeout:5000});
 await p.locator('[data-carousel]').first().locator('.dots button').first().click();
 assert.equal(await p.locator('.carousel-track').first().evaluate(e=>e.style.transform),'translateX(0%)');
 await p.emulateMedia({reducedMotion:'reduce'});await p.mouse.move(1400,30);await wait(3300);
 assert.equal(await p.locator('.carousel-track').first().evaluate(e=>e.style.transform),'translateX(0%)');
 for(const next of ['offline','broken']){phase=next;await p.reload();await p.waitForFunction(()=>document.querySelector('[data-carousel] img').src.includes('promos/strata.jpg'));assert.equal(await p.locator('[data-carousel] a').count(),0)}
 await context.close();
}
async function test(browser,label,mobile){
 const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1600,height:1000},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
 await context.addInitScript(()=>localStorage.setItem('radiance-tour','1'));
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 let fail=false,hold=false,release,requests=[],actions=[];
 const opt={root:'/models',gpu:0,context:8192,vram:0,port:8789,lan:false,key:'example-key',source:'https://huggingface.co',sources:['https://huggingface.co']};
 await context.route('**/*',async route=>{
  const p=new URL(route.request().url()).pathname.replace('/app/radiance/','');
  if(p==='native/ads')return route.fulfill({json:{slides:[]}});
  if(p==='action'){
   const x=route.request().postDataJSON();actions.push(x);
   if(x.op==='save')Object.assign(opt,x);
   if(x.op==='add'){opt.sources.push(x.source);opt.source=x.source}
   if(x.op==='remove'){opt.sources=opt.sources.filter(s=>s!==x.source);opt.source=opt.sources[0]}
   if(x.op==='select')opt.source=x.source;
   return route.fulfill({json:{opt,roots:['/models'],models:['vision.rad'],current:'vision.rad',state:'服务就绪',gpus:[[0,'AMD Radeon · gfx1201','gfx1201',16384,15360,'可用']],ram:29850,disk:1260,log:'',progress:''}})
  }
  if(p==='engine/v1/chat/completions'){
   requests.push(route.request().postDataJSON());if(hold)await new Promise(r=>release=r);
   return route.fulfill(fail?{status:400,json:{error:{message:'Model does not support images'}}}:{json:{choices:[{message:{role:'assistant',content:'图片已收到。'}}],usage:{total_tokens:20}}});
  }
  const f=path.join('web',p||'index.html');if(fs.existsSync(f))return route.fulfill({path:f});return route.abort();
 });
 const nav=async go=>{if(mobile)await page.locator('#open-menu').click();await page.locator(go).first().click()};
 await page.goto('http://localhost/app/radiance/');await page.waitForFunction(()=>document.querySelector('#badge').textContent==='服务就绪');
 await page.screenshot({path:out+'/'+label+'-home.png'});
 assert.equal(await page.locator('[data-carousel]').count(),2);
 assert.equal(await page.locator('[data-carousel] a').count(),0,'local banners must not link');
 await nav('#new-chat');
 await page.locator('#prompt').fill('看看这张图片');
 await page.locator('#image-input').setInputFiles({name:'测试图片.png',mimeType:'image/png',buffer:png});
 await page.waitForFunction(()=>document.querySelectorAll('#attachments img').length===1&&!document.querySelector('#send').disabled);
 await page.screenshot({path:out+'/'+label+'-attachment.png'});
 // Switch shells with a selected image and unsent text.
 await nav('footer [data-setting="display"]');await page.locator('input[name=mode][value=original]').check();await page.locator('#apply-mode').click();
 await nav('.originalnav [data-go=chat]');assert.equal(await page.locator('#prompt').inputValue(),'看看这张图片');assert.equal(await page.locator('#attachments img').count(),1);
 await page.reload();await page.waitForFunction(()=>document.querySelector('#badge').textContent==='服务就绪');
 assert.equal(await page.locator('#app.original').count(),1);await nav('.originalnav [data-go=chat]');assert.equal(await page.locator('#prompt').inputValue(),'看看这张图片');assert.equal(await page.locator('#attachments img').count(),1);
 // Send and inspect actual multimodal payload instead of only its thumbnail.
 await page.locator('#send').click();await page.waitForFunction(()=>document.querySelector('#messages').textContent.includes('图片已收到'));
 let content=requests.at(-1).messages.at(-1).content;assert.equal(content[0].text,'看看这张图片');assert.equal(content[1].type,'image_url');assert.deepEqual(Buffer.from(content[1].image_url.url.split(',')[1],'base64'),png);
 // Failure keeps the image and draft for retry.
 fail=true;await page.locator('#prompt').fill('不支持视觉时');await page.locator('#image-input').setInputFiles({name:'again.png',mimeType:'image/png',buffer:png});
 await page.waitForFunction(()=>document.querySelectorAll('#attachments img').length===1&&!document.querySelector('#send').disabled);await page.locator('#send').click();
 await page.waitForFunction(()=>document.querySelector('#prompt').value==='不支持视觉时'&&!document.querySelector('#send').disabled);assert.equal(await page.locator('#attachments img').count(),1);assert((await page.locator('output').textContent()).includes('视觉模型'));
 await page.locator('#attachments button').click();assert.equal(await page.locator('#attachments img').count(),0);
 // Bad type, damaged image and size limits.
 for(const [name,mimeType,buffer] of [['bad.svg','image/svg+xml',Buffer.from('<svg/>')],['broken.png','image/png',Buffer.from('broken')],['large.png','image/png',Buffer.alloc(11*1024*1024)]]){
  await page.locator('#image-input').setInputFiles({name,mimeType,buffer});await page.waitForFunction(()=>!document.querySelector('#attach').disabled);assert.equal(await page.locator('#attachments img').count(),0)
 }
 await page.locator('#image-input').setInputFiles(Array.from({length:5},(_,i)=>({name:'batch-'+i+'.png',mimeType:'image/png',buffer:png})));
 await page.waitForFunction(()=>document.querySelectorAll('#attachments img').length===4&&!document.querySelector('#attach').disabled);
 for(let i=0;i<4;i++)await page.locator('#attachments button').first().click();
 // Same image can be chosen again after removal.
 await page.locator('#image-input').setInputFiles({name:'again.png',mimeType:'image/png',buffer:png});await page.waitForFunction(()=>document.querySelectorAll('#attachments img').length===1&&!document.querySelector('#send').disabled);
 // Mode switch during generation keeps the original request alive.
 fail=false;hold=true;await page.locator('#send').click();await page.waitForFunction(()=>!document.querySelector('#stop-send').hidden);
 await nav('footer [data-setting="display"]');await page.locator('input[name=mode][value=desktop]').check();await page.locator('#apply-mode').click();
 assert.equal(actions.filter(a=>['stop','load','save'].includes(a.op)).length,0,'display changes must not restart the engine');
 while(!release)await wait(10);release();hold=false;await page.waitForFunction(()=>document.querySelector('#stop-send').hidden);
 await page.locator('#zoom').selectOption('1.25');await page.locator('#font').selectOption('18');
 await page.reload();await page.waitForFunction(()=>document.querySelector('#badge').textContent==='服务就绪');await nav('footer [data-setting="display"]');
 assert.equal(await page.locator('#zoom').inputValue(),'1.25');assert.equal(await page.locator('#font').inputValue(),'18');
 assert.equal(await page.locator('.settingsnav [data-setting="monitor"]').count(),1);assert.equal(await page.locator('footer [data-setting="monitor"]').count(),0);
 await page.locator('#reset-display').click();await page.locator('.settingscontent').evaluate(e=>e.scrollTop=0);await page.screenshot({path:out+'/'+label+'-settings.png'});
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))throw Error('horizontal overflow '+label);
 // Responsive scaled layout still allows the reset control.
 await page.locator('#zoom').selectOption('1.5');await page.locator('#font').selectOption('20');await page.locator('#reset-display').click();
 if(mobile){await page.locator('#open-menu').click();await page.screenshot({path:out+'/'+label+'-sidebar.png'});await page.locator('#scrim').click({position:{x:380,y:400}})}
 assert.deepEqual(errors,[]);await context.close();return {label,requests:requests.length,checks:'attachments, persistence, failures, live switching, zoom, font, sidebar'};
}
(async()=>{
 const results=[];
 for(const engine of (process.env.TEST_WEBKIT?['chromium','webkit']:['chromium'])){
  const b=await (engine==='webkit'?webkit:chromium).launch(engine==='chromium'&&!process.env.CI?{channel:'msedge',headless:true}:{headless:true});
  try{for(const mobile of [false,true])results.push(await test(b,engine+(mobile?'-mobile':'-desktop'),mobile));await recommendations(b);results.push({label:engine+'-carousel',checks:'remote links, local fallback, broken image, auto rotation, reduced motion'})}finally{await b.close()}
 }
 fs.writeFileSync(out+'/report.json',JSON.stringify(results,null,2));console.log(results);
})().catch(e=>{console.error(e);process.exit(1)});
