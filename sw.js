'use strict';
// The deployment workflow replaces the vendor cache name; retain existing OCR files.
const CACHE='viales-assets-v1';
const SHELL='viales-shell-ocr-3.3';
const scope=self.registration.scope;
const shell=['./index.html','./logic.js?v=3.3','./app.js?v=3.3','./manifest.webmanifest','./icon-192.png','./icon-512.png'].map(p=>new URL(p,scope).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const c=await caches.open(SHELL);
  await c.addAll(shell.map(url=>new Request(url,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const r=event.request;
  if(r.method!=='GET'||!r.url.startsWith(scope))return;
  const url=new URL(r.url);
  if(r.mode==='navigate'){
    event.respondWith((async()=>{
      const c=await caches.open(SHELL);
      return await c.match(shell[0])||fetch(r);
    })());return;
  }
  if(shell.includes(url.href)){
    event.respondWith((async()=>{
      const c=await caches.open(SHELL);
      return await c.match(url.href)||fetch(r);
    })());return;
  }
  if(!url.href.startsWith(scope+'vendor/'))return;
  event.respondWith((async()=>{
    const c=await caches.open(CACHE),cached=await c.match(r);
    if(cached&&r.cache!=='reload')return cached;
    try{
      const res=await fetch(r);
      if(res.ok&&!/text\/html/i.test(res.headers.get('content-type')||''))await c.put(r,res.clone());
      return res;
    }catch(e){if(cached)return cached;throw e;}
  })());
});
