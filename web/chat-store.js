let dbPromise;
function db(){return dbPromise??=new Promise((ok,no)=>{
 const owner=document.querySelector('meta[name=userid]')?.content||'local';
 const req=indexedDB.open('radiance-fnos-chats-'+owner,1);
 req.onupgradeneeded=()=>req.result.createObjectStore('state');
 req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error);
 req.onblocked=()=>no(Error('请关闭其他 Radiance 窗口后重试'));
})}
export async function loadChats(){const d=await db();return new Promise((ok,no)=>{const r=d.transaction('state').objectStore('state').get('chats');r.onsuccess=()=>ok(Array.isArray(r.result)?r.result:[]);r.onerror=()=>no(r.error)})}
export async function saveChats(chats){const d=await db();return new Promise((ok,no)=>{const tx=d.transaction('state','readwrite');tx.objectStore('state').put(chats,'chats');tx.oncomplete=ok;tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error||Error('记录未保存'))})}
