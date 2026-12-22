export const MAX_FILES=4,MAX_BYTES=10*1024*1024;
const allowed=new Set(['image/jpeg','image/png','image/webp','image/gif']);
export async function readImage(file){
 if(!allowed.has(file.type))throw Error('支持 JPG、PNG、WebP、GIF 图片。HEIC 请先转换为 JPG。');
 if(file.size>MAX_BYTES)throw Error('单张图片不能超过 10 MiB');
 if(!file.size)throw Error('图片为空');
 const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const signature=String.fromCharCode(...bytes);
 const valid=(file.type==='image/png'&&bytes[0]===137&&signature.slice(1,4)==='PNG')||(file.type==='image/jpeg'&&bytes[0]===255&&bytes[1]===216)||(file.type==='image/gif'&&signature.startsWith('GIF8'))||(file.type==='image/webp'&&signature.startsWith('RIFF')&&signature.slice(8,12)==='WEBP');
 if(!valid)throw Error('图片内容与格式不匹配，请重新导出为 JPG 或 PNG');
 const url=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(Error('无法读取图片，请重新选择'));r.readAsDataURL(file)});
 const image=new Image();image.src=url;
 try{await image.decode()}catch{throw Error('图片已损坏或浏览器无法解码，请换成 JPG 或 PNG')}
 if(!image.naturalWidth||!image.naturalHeight)throw Error('无效图片');
 if(image.naturalWidth*image.naturalHeight>40000000)throw Error('图片分辨率过大，请缩小至 4000 万像素以内');
 return {name:file.name.slice(0,160),url,type:file.type};
}
export function contentParts(text,images){
 if(!images.length)return text;
 return [...(text?[{type:'text',text}]:[]),...images.map(image=>({type:'image_url',image_url:{url:image.url}}))];
}
