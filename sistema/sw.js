/* Guarda visual, fontes e ícones no aparelho. Dados financeiros nunca ficam no cache. */
const CACHE = 'vj-' + (new URL(location).searchParams.get('v') || '0');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((k) => Promise.all(k.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())
));
const FORA = `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VJ Finanças</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:22px;background:#021346;color:#fff;font:600 20px system-ui}a{background:#00845A;color:#fff;text-decoration:none;border-radius:14px;padding:14px 26px;font-size:17px}</style>
<div>Sem conexão</div><a href="./">Tentar de novo</a></html>`;
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => new Response(FORA, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
  } else if (u.pathname.includes('/assets/')) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const tem = await c.match(e.request);
      if (tem) return tem;
      const r = await fetch(e.request);
      if (r.ok && !(r.headers.get('Content-Type') || '').includes('text/html')) c.put(e.request, r.clone());
      return r;
    }));
  }
});
