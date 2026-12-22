const local=[{image:'promos/strata.jpg',alt:'Strata 飞牛应用介绍'},{image:'promos/basalt.jpg',alt:'Basalt 飞牛应用介绍'}];
let slides=local,index=0;
function https(s){try{const u=new URL(s);return typeof s==='string'&&u.protocol==='https:'&&!u.username&&!u.password?s:null}catch{return null}}
function draw(){
 for(const host of document.querySelectorAll('[data-carousel]')){
  host.className='promo';host.setAttribute('aria-label','应用推荐');host.replaceChildren();
  const track=document.createElement('div');track.className='carousel-track';track.style.transform=`translateX(-${index%slides.length*100}%)`;
  const dots=document.createElement('div');dots.className='dots';
  slides.forEach((slide,i)=>{
   const item=document.createElement('div');item.className='carousel-slide';item.setAttribute('aria-hidden',String(i!==index));
   const img=new Image();img.src=slide.image;img.alt=slide.alt;img.referrerPolicy='no-referrer';img.draggable=false;
   img.onerror=()=>{if(slides!==local){slides=slides.filter(x=>x.image!==slide.image);if(!slides.length)slides=local;index=0;draw()}};
   if(slide.href){const link=document.createElement('a');link.href=slide.href;link.target='_blank';link.rel='noopener noreferrer';link.tabIndex=i===index?0:-1;link.append(img);item.append(link)}else item.append(img);
   track.append(item);
   const b=document.createElement('button');b.type='button';b.className=i===index?'on':'';b.setAttribute('aria-label','查看'+slide.alt);b.setAttribute('aria-pressed',String(i===index));b.onclick=()=>{index=i;move()};dots.append(b);
  });
  host.append(track);if(slides.length>1)host.append(dots);
 }
}
function move(){for(const host of document.querySelectorAll('[data-carousel]')){
 host.querySelector('.carousel-track').style.transform=`translateX(-${index*100}%)`;
 host.querySelectorAll('.carousel-slide').forEach((s,i)=>{s.setAttribute('aria-hidden',String(i!==index));const a=s.querySelector('a');if(a)a.tabIndex=i===index?0:-1});
 host.querySelectorAll('.dots button').forEach((b,i)=>{b.classList.toggle('on',i===index);b.setAttribute('aria-pressed',String(i===index))});
}}
async function refresh(){try{
 const r=await fetch('native/ads',{signal:AbortSignal.timeout(6000)});if(!r.ok)throw Error();
 const j=await r.json(),remote=(Array.isArray(j.slides)?j.slides:[]).slice(0,2).flatMap(s=>https(s.image)?[{image:s.image,href:https(s.href),alt:typeof s.alt==='string'?s.alt.slice(0,80):'应用推荐'}]:[]);
 slides=remote.length?remote:local;
}catch{slides=local}index=0;draw()}
export function initCarousel(){draw();refresh();setInterval(refresh,300000);setInterval(()=>{
 if(document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches||document.querySelector('[data-carousel]:hover')||document.querySelector('[data-carousel]:focus-within')||slides.length<2)return;
 index=(index+1)%slides.length;move();
},3000)}
