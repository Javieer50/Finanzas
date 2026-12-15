// Visitas AGROLEON – funcionamiento sin conexión (abre al instante desde el teléfono)
const C='agroleon-v137';
const BASE=new URL('./',self.location).href;
const PAG=BASE+'index.html';
const ARCH=['index.html','manifest.json','icon-192.png','icon-512.png','apple-touch-icon.png','pdf.js'].map(f=>BASE+f);

// iOS no acepta respuestas "redirigidas" para abrir la app: se copian limpias
function limpia(r){if(!r.redirected)return r;return new Response(r.body,{status:r.status,statusText:r.statusText,headers:r.headers})}
// Busca en cualquier versión guardada (la nueva o la anterior)
async function guardado(u){return (await caches.match(u,{ignoreSearch:true}))||null}

// Instalar: guarda los archivos. Si no hay señal, copia lo de la versión anterior:
// la app NUNCA se queda sin copia en el teléfono.
self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(C);
    await Promise.all(ARCH.map(async u=>{
      try{const r=await fetch(new Request(u,{cache:'reload'}));if(r.ok){await c.put(u,limpia(r));return}}catch(x){}
      const g=await guardado(u);if(g)await c.put(u,g.clone());
    }));
    if(!(await c.match(PAG)))throw new Error('sin página');   // no reemplaza a la versión que sí funciona
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==C&&n.startsWith('agroleon-')).map(n=>caches.delete(n)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url);if(url.origin!==self.location.origin)return;
  const esPagina=req.mode==='navigate'||(req.headers.get('accept')||'').includes('text/html');
  if(esPagina){
    // Página: se abre AL INSTANTE con la copia del teléfono; con señal se actualiza en segundo plano
    e.respondWith((async()=>{
      const c=await caches.open(C);
      const g=await c.match(PAG)||await guardado(PAG)||await guardado(BASE);
      const red=fetch(new Request(PAG,{cache:'no-store'})).then(r=>{if(r.ok)c.put(PAG,limpia(r.clone()));return r});
      if(g){e.waitUntil(red.catch(()=>{}));return g}
      try{const r=await red;if(r.ok)return limpia(r)}catch(x){}
      return new Response('<meta name="viewport" content="width=device-width"><h2 style="font-family:sans-serif">Sin conexión</h2><p style="font-family:sans-serif">Abra la app una vez con internet para guardarla en el teléfono.</p>',{headers:{'Content-Type':'text/html; charset=utf-8'}});
    })());
    return;
  }
  // Iconos, pdf.js y demás: primero lo guardado; se actualiza en segundo plano
  e.respondWith((async()=>{
    const c=await caches.open(C);
    const g=await c.match(req,{ignoreSearch:true})||await guardado(req);
    const red=fetch(req).then(r=>{if(r.ok)c.put(req,limpia(r.clone()));return r}).catch(()=>null);
    if(g){e.waitUntil(red);return g}
    return (await red)||new Response('',{status:504});
  })());
});
