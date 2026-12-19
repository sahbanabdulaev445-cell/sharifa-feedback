const version='sharifa-feedback-pages-4a73bd8b5c2d'
const shell=['./','./index.html','./engine.js','./jsQR.js','./open.html','./mobile.js?v=quick1','./mobile.js','./mobile.css','./app.webmanifest','./192.png','./512.png']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('sharifa-feedback-pages-')&&key!==version)await caches.delete(key);await self.clients.claim()})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);url.hash=''
 if(e.request.method==='GET'&&shell.some(item=>new URL(item,self.location.href).href===url.href))e.respondWith(caches.match(url.href).then(hit=>hit||fetch(e.request)))
})