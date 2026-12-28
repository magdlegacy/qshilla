const CACHE='qshilla-v111';
const SHELL=['./','./index.html','./styles.css?v=111','./app.js?v=111','./config.js?v=29','./supabase.vendor.js','./manifest.webmanifest','./icons/emerald192.png','./icons/emerald512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(SHELL.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{
  const ks=await caches.keys();
  const old=ks.filter(k=>k!==CACHE&&k.indexOf('qshilla-')===0);
  await Promise.all(old.map(k=>caches.delete(k)));
  await self.clients.claim();
  // If this replaces an older version, reload open windows once so the new
  // UI appears immediately instead of waiting for another close/open.
  if(old.length){
    const list=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const c of list){try{await c.navigate(c.url)}catch(_){}}
  }
})())});
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const isImage=/\.(png|jpg|jpeg|webp|svg|ico)$/.test(u.pathname);
  if(isImage){
    e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();caches.open(CACHE).then(c=>c.put(e.request,cp)).catch(()=>{})}return r})));
    return;
  }
  // Navigation, HTML, JS and CSS are network-first (revalidated), never
  // cache-first -- even when the URL carries ?v=... (the Android app opens
  // a fixed ?v= URL, which previously trapped it on the old page forever).
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{
    if(r.ok){const cp=r.clone();caches.open(CACHE).then(c=>c.put(e.request,cp)).catch(()=>{})}
    return r;
  }).catch(()=>caches.match(e.request).then(r=>r||(e.request.mode==='navigate'?caches.match('./index.html'):Response.error()))));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const chatId=e.notification.data&&e.notification.data.chatId;
  const url=chatId?('./#/chat/'+encodeURIComponent(chatId)):'./#/chats';
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const c of list){if('focus' in c){c.navigate(url).catch(()=>{});return c.focus()}}
    return clients.openWindow(url);
  }));
});
