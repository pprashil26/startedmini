const C='started-mini-v1.10.1-shell',A=['./','index.html','styles-v1101.css','app-v1101.js','started-db-v1100.js','calendar-v1713.js','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'];
self.oninstall=e=>e.waitUntil(caches.open(C).then(c=>c.addAll(A)).then(()=>self.skipWaiting()));
self.onactivate=e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('started-mini-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
self.onfetch=e=>e.respondWith(e.request.mode==='navigate'?fetch(e.request).catch(()=>caches.match('index.html')):caches.match(e.request).then(r=>r||fetch(e.request)));
