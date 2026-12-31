/* JAM's offline helper: keeps a copy so the Home Screen app opens without a connection, and fetches new versions when online.
   On a very weak signal the app's own page waits at most 3 seconds for the network, then opens from the saved copy (Manifest 1.27.1).
   Only the app's own files get the time limit; other requests go to the network as before, and requests to other sites are never touched. */
const CACHE='jam-1mrkh13',FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./apple-touch-icon.png'],WAIT=3000;
const OWN=new Set(FILES.map(f=>new URL(f,self.registration.scope).pathname));
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k.startsWith('jam-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  let keep=Promise.resolve();
  const net=fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();keep=caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{})}return r});
  /* 1.23: its own copy first: the site's helper (OFFLINE_SW) may hold an older one */
  const mine=(k,o)=>caches.open(CACHE).then(c=>c.match(k,o)).then(r=>r||caches.match(k,o));
  const saved=()=>mine(e.request,{ignoreSearch:true}).then(r=>r||mine('./index.html'));
  if(e.request.mode!=='navigate'&&!OWN.has(new URL(e.request.url).pathname)){e.respondWith(net.catch(saved));return}
  /* the app's own page: whichever comes first, the network or (after WAIT ms, if there is one) the saved copy; the download goes on to refresh the copy */
  e.waitUntil(net.then(()=>keep,()=>{}));
  e.respondWith(new Promise(done=>{
    let sent=false;const send=r=>{if(!sent){sent=true;clearTimeout(t);done(r||Response.error())}};
    const t=setTimeout(()=>{saved().then(r=>{if(r)send(r)},()=>{})},WAIT);
    net.then(send,()=>saved().then(send,()=>send()));
  }));
});
/* Share target: files sent to this app from another app's Share sheet arrive as a POST to ./share-target. Keep them in the cache jam:shared, then open the app, which takes them and deletes the cache. */
const SHARED='jam:shared';
self.addEventListener('fetch',e=>{
  if(e.request.method!=='POST'||new URL(e.request.url).pathname!==new URL('share-target',self.registration.scope).pathname)return;
  e.respondWith((async()=>{
    try{
      const fd=await e.request.formData(),list=fd.getAll('files').filter(f=>f&&typeof f==='object'&&typeof f.name==='string'),at=String(Date.now());
      await caches.delete(SHARED);const c=await caches.open(SHARED);let n=0;
      for(const f of list)await c.put('shared/'+(n++),new Response(f,{headers:{'Content-Type':f.type||'application/octet-stream','X-Name':encodeURIComponent(f.name),'X-Shared-At':at}}));
    }catch(err){}
    return Response.redirect(self.registration.scope+'?shared=1',303);
  })());
});
