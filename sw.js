'use strict';
const CACHE='viales-assets-v1';const scope=self.registration.scope;const shell=['./index.html','./logic.js','./app.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'].map(p=>new URL(p,scope).href);
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(shell)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{const r=event.request;if(r.method!=='GET'||!r.url.startsWith(scope))return;const url=new URL(r.url);if(r.mode==='navigate'){event.respondWith(fetch(r).catch(()=>caches.match(shell[0])));return;}if(!shell.includes(url.href)&&!url.href.startsWith(scope+'vendor/'))return;event.respondWith((async()=>{const c=await caches.open(CACHE);const cached=await c.match(r);if(cached&&r.cache!=='reload')return cached;try{const res=await fetch(r);if(res.ok&&!/text\/html/i.test(res.headers.get('content-type')||''))await c.put(r,res.clone());return res;}catch(e){if(cached)return cached;throw e;}})());});


