const version='sharifa-feedback-pages-220c666f3262'
const shell=['./','./index.html','./engine.js','./engine.js?v=petra22','./mobile.css?v=petra22','./dispatch.dat','./jsQR.js','./open.html','./business.html','./queue.html','./flow.html','./petra.html','./groups.html?wa=business','./groups.html','./mobile.js?v=petra22','./mobile.js','./mobile.css','./app.webmanifest','./192.png','./512.png']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell.map(item=>new Request(new URL(item,self.location.href),{cache:'reload'})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('sharifa-feedback-pages-')&&key!==version)await caches.delete(key);await self.clients.claim()})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);url.hash=''
 if(e.request.method!=='GET'||url.origin!==self.location.origin)return
 const page=e.request.mode==='navigate'
 const path=new URL(url)
 if(page)path.search=''
 if(!shell.some(item=>new URL(item,self.location.href).href===path.href))return
 e.respondWith((async()=>{
  const cache=await caches.open(version)
  // Prefer the current page on launch and on Android return. Never cache
  // a session URL. A cold offline launch uses the last installed shell.
  if(page){
   try{
    const live=await fetch(e.request,{cache:'no-store',signal:AbortSignal.timeout(4500)})
    if(live.ok)return live
   }catch{}
  }
  return (await cache.match(path.href))||fetch(e.request)
 })())
})