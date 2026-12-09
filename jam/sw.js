/* JAM's offline helper: keeps a copy so the Home Screen app opens without a connection, and fetches new versions when online. */
const CACHE='jam-1x3ggh9',FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&k.startsWith('jam-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'))));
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
