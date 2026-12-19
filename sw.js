const version='sharifa-feedback-pages-6cd3e3652df0'
const shell=['./','./index.html','./engine.js','./engine.js?v=biz4','./dispatch.dat','./jsQR.js','./open.html','./business.html','./groups.html?wa=business','./groups.html','./mobile.js?v=biz4','./mobile.js','./mobile.css','./app.webmanifest','./192.png','./512.png']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('sharifa-feedback-pages-')&&key!==version)await caches.delete(key);await self.clients.claim()})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);url.hash=''
 if(e.request.method==='GET'&&shell.some(item=>new URL(item,self.location.href).href===url.href))e.respondWith(caches.match(url.href).then(hit=>hit||fetch(e.request)))
})