/*
 * Guarda visual, fontes e ícones no aparelho; recebe arquivos do "Compartilhar" e mostra os lembretes.
 * Dados financeiros não ficam no cache. A única exceção é a agenda de vencimentos (nome, data e valor),
 * guardada só quando a pessoa liga os lembretes e apagada quando ela desliga ou sai.
 * O endereço deste arquivo não muda entre versões: quem muda é o ?v= dos arquivos em assets/.
 */
const CACHE = 'vj-visual', AGENDA = 'vj-lembretes', RECEBIDO = 'vj-recebido';
const FORA = `<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VJ Finanças</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:22px;background:#021346;color:#fff;font:600 20px system-ui}a{background:#00845A;color:#fff;text-decoration:none;border-radius:14px;padding:14px 26px;font-size:17px}</style>
<div>Sem conexão</div><a href="./index.php">Tentar de novo</a></html>`;
const versaoDe = (u) => new URL(u).searchParams.get('v');

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => ![CACHE, AGENDA, RECEBIDO].includes(n)).map((n) => caches.delete(n))))));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  if (e.request.method === 'POST' && u.searchParams.has('compartilhado')) { e.respondWith(receber(e.request)); return; }
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') {
    if (u.pathname.endsWith('/comprovante.php')) return;
    e.respondWith(fetch(e.request).catch(() => new Response(FORA, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
  } else if (u.pathname.includes('/assets/')) {
    e.respondWith(doCache(e, u));
  }
});
async function doCache(e, u) {
  const c = await caches.open(CACHE);
  const tem = await c.match(e.request);
  if (tem) return tem;
  const r = await fetch(e.request);
  if (r.ok && !(r.headers.get('Content-Type') || '').includes('text/html')) {
    const copia = r.clone();
    e.waitUntil((async () => {
      await c.put(e.request, copia);
      // Chegou uma versão nova deste arquivo: a velha sai.
      for (const k of await c.keys()) if (new URL(k.url).pathname === u.pathname && versaoDe(k.url) !== versaoDe(u)) await c.delete(k);
    })());
  }
  return r;
}

/* ---------- arquivo compartilhado por outro aplicativo ---------- */
/** Fica no aparelho até o VJ abrir (e o PIN ser digitado). */
async function receber(pedido) {
  try {
    const arqs = (await pedido.formData()).getAll('arquivo').filter((a) => a instanceof File && a.size && a.size < 25000000).slice(0, 6);
    await caches.delete(RECEBIDO);
    const c = await caches.open(RECEBIDO);
    await Promise.all(arqs.map((a, i) => c.put('./_recebido/' + i, new Response(a, { headers: { 'Content-Type': a.type || 'application/octet-stream', 'X-Nome': encodeURIComponent(a.name || 'arquivo') } }))));
  } catch { /* abre mesmo assim */ }
  return Response.redirect('./index.php?recebido=1', 303);
}

/* ---------- lembretes ---------- */
const guardar = async (k, v) => (await caches.open(AGENDA)).put('./_' + k, new Response(JSON.stringify(v)));
const ler = async (k) => { try { return await (await (await caches.open(AGENDA)).match('./_' + k)).json(); } catch { return null; } };
/** As figuras ficam junto da agenda: o aviso sai completo sem pedir nada ao servidor. */
async function figuras(novas) {
  const f = novas ? null : await ler('figuras');
  if (f) return f;
  const ler64 = async (u) => {
    try {
      const r = await fetch(u);
      if (!r.ok || !(r.headers.get('Content-Type') || '').startsWith('image/')) return u;
      return 'data:image/png;base64,' + btoa([...new Uint8Array(await r.arrayBuffer())].map((b) => String.fromCharCode(b)).join(''));
    } catch { return u; }
  };
  const n = { icon: await ler64('assets/img/icon-192.png'), badge: await ler64('assets/img/aviso.png') };
  if (novas) await guardar('figuras', n);
  return n;
}
const diaDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const falta = (de, ate) => Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 86400000);
const dinheiro = (c) => 'R$ ' + (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const diaMes = (d) => d.slice(8) + '/' + d.slice(5, 7);

function frase(tipo, l, dia) {
  const i = l[0], n = l.length, rec = l.every((x) => x.t === 'receita');
  if (i.id === 'a') {
    const f = falta(dia, i.d), [q, foi] = i.t === 'teste' ? ['Seu teste termina', 'Seu teste terminou'] : ['Sua assinatura vence', 'Sua assinatura venceu'];
    return f < 0 ? `${foi} ${f === -1 ? 'ontem' : 'em ' + diaMes(i.d)}` : `${q} ${f === 0 ? 'hoje' : f === 1 ? 'amanhã' : `em ${f} dias`}`;
  }
  if (n > 1) return rec ? `${n} valores para receber${tipo === 'hoje' ? ' hoje' : ''}` : { hoje: `${n} contas vencem hoje`, antes: `${n} contas vencem em breve`, atraso: `${n} contas venceram` }[tipo];
  const f = falta(dia, i.d), q = tipo === 'hoje' ? 'hoje' : tipo === 'antes' ? (f === 1 ? 'amanhã' : `em ${f} dias`) : (f === -1 ? 'ontem' : `em ${diaMes(i.d)}`);
  return rec ? (tipo === 'atraso' ? `${i.n} era para ${q}` : `${i.n} para receber ${q}`) : `${i.n} ${tipo === 'atraso' ? 'venceu' : 'vence'} ${q}`;
}
/** Mostra uma notificação por grupo. Cada vencimento avisa uma vez em cada momento. */
async function mostrar(itens, config, repetir = false) {
  const agora = new Date(), dia = diaDe(agora), vistos = (await ler('vistos')) || {}, noite = agora.getHours() < 7 || agora.getHours() >= 22;
  // A assinatura do VJ avisa separada das contas e sempre 3 dias antes.
  const grupos = { atraso: [], hoje: [], antes: [], renovar: [] };
  for (const i of itens) {
    const f = falta(dia, i.d), tipo = f === 0 ? 'hoje' : f > 0 && f <= (i.id === 'a' ? 3 : config.antes) ? 'antes' : f < 0 && f >= -2 ? 'atraso' : '';
    const chave = `${i.id}|${i.d}|${tipo}`;
    if (!tipo || (vistos[chave] && !repetir)) continue;
    grupos[i.id === 'a' ? 'renovar' : tipo].push(i);
    vistos[chave] = dia;
  }
  let n = 0;
  const fig = Object.values(grupos).some((l) => l.length) ? await figuras() : {};
  for (const [tipo, l] of Object.entries(grupos)) {
    if (!l.length) continue;
    n++;
    const um = l.length === 1 ? l[0] : null, val = (i) => config.valores && i.v ? dinheiro(i.v) : '';
    await self.registration.showNotification(frase(tipo, l, dia), {
      body: um ? [val(um), um.c].filter(Boolean).join(' - ') : l.slice(0, 5).map((i) => [i.n, val(i)].filter(Boolean).join(': ')).join('\n') + (l.length > 5 ? `\ne mais ${l.length - 5}` : ''),
      ...fig, lang: 'pt-BR', tag: `vj-${tipo}-${dia}`, silent: noite, data: um ? { id: um.id, p: um.p } : {},
      actions: um && um.id[0] === 'l' ? [{ action: 'pagar', title: um.t === 'receita' ? 'Já recebi' : 'Já paguei' }, { action: 'abrir', title: 'Abrir' }] : um?.id === 'a' ? [{ action: 'abrir', title: um.t === 'teste' ? 'Assinar' : 'Renovar' }] : [],
    });
  }
  const limite = diaDe(new Date(agora - 50 * 86400000));
  for (const k of Object.keys(vistos)) if (vistos[k] < limite) delete vistos[k];
  await guardar('vistos', vistos);
  return n;
}
/** Mensagem pronta: código para apagar a conta, Pix gerado. A mesma etiqueta não aparece duas vezes. */
async function recado(m) {
  await self.registration.showNotification(m.titulo, { body: m.texto, ...await figuras(), lang: 'pt-BR', tag: m.tag, renotify: true, requireInteraction: m.tag === 'vj-codigo', data: { id: m.id || '', p: m.p || '', ir: m.ir || '' } });
}
async function lembrar() {
  const a = await ler('agenda');
  if (a) await mostrar(a.itens, a.config);
}
self.addEventListener('periodicsync', (e) => { if (e.tag === 'lembretes') e.waitUntil(lembrar()); });
self.addEventListener('push', (e) => e.waitUntil((async () => {
  let d = null;
  try { d = e.data.json(); } catch { /* sem conteúdo: usa a agenda */ }
  if (!d) return lembrar();
  if (d.msg) return recado(d.msg);
  // O navegador exige mostrar algo a cada aviso recebido: se já mostrou por aqui, repete no mesmo lugar.
  if (!await mostrar(d.itens, d.config)) await mostrar(d.itens, d.config, true);
})()));
self.addEventListener('message', (e) => {
  const m = e.data || {};
  if (m.tipo === 'agenda') e.waitUntil(Promise.all([guardar('agenda', { itens: m.itens, config: m.config }), ler('figuras').then((f) => f || figuras(true))]));
  if (m.tipo === 'recado') e.waitUntil(recado(m.msg));
  if (m.tipo === 'limpar') e.waitUntil(caches.delete(AGENDA));
  if (m.tipo === 'testar') {
    const i = m.itens[0];
    if (!i) { e.waitUntil(recado({ titulo: 'Lembretes funcionando', texto: 'Nada para vencer nos próximos dias.', tag: 'vj-teste' })); return; }
    const dia = diaDe(new Date()), f = falta(dia, i.d);
    e.waitUntil(figuras().then((fig) => self.registration.showNotification(f > 7 ? `${i.n} vence em ${diaMes(i.d)}` : frase(f ? 'antes' : 'hoje', [i], dia), { body: [m.config.valores ? dinheiro(i.v) : '', i.c].filter(Boolean).join(' - '), ...fig, lang: 'pt-BR', tag: 'vj-teste', renotify: true })));
  }
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { id = '', p = '', ir = '' } = e.notification.data || {}, pagar = e.action === 'pagar';
  e.waitUntil((async () => {
    // Suporte e falhas dizem para onde ir: aplicativo ou administração, sempre dentro desta pasta.
    if (ir) {
      const para = new URL(ir, location), pasta = (u) => u.pathname.replace(/index\.php$/, '');
      if (para.origin !== location.origin || !para.pathname.startsWith(new URL('./', location).pathname)) return;
      const c = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find((x) => pasta(new URL(x.url)) === pasta(para));
      if (c) { await c.focus(); c.postMessage({ tipo: 'ir', hash: para.hash }); } else await self.clients.openWindow(para.href);
      return;
    }
    const c = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find((x) => [new URL('./', location).pathname, new URL('./index.php', location).pathname].includes(new URL(x.url).pathname));
    if (c) { await c.focus(); c.postMessage({ tipo: 'abrir', id, p, pagar }); return; }
    await self.clients.openWindow('./index.php?aviso=' + encodeURIComponent(id) + '&p=' + p + (pagar ? '&pagar=1' : ''));
  })());
});
