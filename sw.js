const version='sharifa-feedback-pages-21b74b99b915'
const shell=['./','./index.html','./engine.js','./engine.js?v=petra18','./mobile.css?v=petra18','./dispatch.dat','./jsQR.js','./open.html','./business.html','./queue.html','./flow.html','./petra.html','./groups.html?wa=business','./groups.html','./mobile.js?v=petra18','./mobile.js','./mobile.css','./app.webmanifest','./192.png','./512.png']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('sharifa-feedback-pages-')&&key!==version)await caches.delete(key);await self.clients.claim()})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);url.hash=''
 if(e.request.method==='GET'&&shell.some(item=>new URL(item,self.location.href).href===url.href))e.respondWith(caches.match(url.href).then(hit=>hit||fetch(e.request)))
})