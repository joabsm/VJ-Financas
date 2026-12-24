'use strict';
/* Conversa do suporte: a mesma no aplicativo e na administração, com print e andamento. */
const ANDAMENTO = [['Aberta', 'aberta'], ['Em análise', 'fechada'], ['Resolvida', 'paga']];
const seloAndamento = (n) => html`<span class="selo estado ${ANDAMENTO[n][1]}">${ANDAMENTO[n][0]}</span>`;
/** Prints já baixados nesta abertura. */
const prints = new Map();
const evento = (t) => html`<p class="fala-evento">${ic(/^VJ-/.test(t) ? 'bug' : /^(Resolvida|Corrigido)/.test(t) ? 'check-circle-cheio' : 'clock')}<span>${t}</span></p>`;
function baloes(lista, meu) {
  let dia = '';
  return lista.map((m) => {
    const d = m.criado_em.slice(0, 10), novo = d !== dia;
    dia = d;
    return html`${novo && html`<p class="fala-dia">${nomeDia(d)}</p>`}${m.tipo ? evento(m.texto) : html`<div class="fala ${!!m.suporte === meu ? 'minha' : ''} ${m.print ? 'com-print' : ''}">${m.print > 0 && html`<button type="button" class="print" data-print="${m.id}" aria-label="Abrir print" style="aspect-ratio:${m.largura}/${Math.min(m.altura, m.largura * 1.5)}">${prints.has(m.id) && html`<img src="${prints.get(m.id)}" alt="Print">`}</button>`}${m.texto && html`<span>${m.texto}</span>`}<time>${m.criado_em.slice(11, 16)}</time></div>`}`;
  });
}
async function baixarPrint(id) {
  if (!prints.has(id)) prints.set(id, 'data:image/jpeg;base64,' + (await pedir('suporte_print', { id, quieto: 1 })).img);
  return prints.get(id);
}
function verPrint(src) { folha('Print', html`<img class="print-grande" src="${src}" alt="Print">`, { classe: 'tela-print' }); }

/** A pessoa cobre o que não quer mostrar. O que foi coberto não sai do aparelho. */
function cobrirPrint(img) {
  return new Promise((ok) => {
    let r = null, novo = null;
    const areas = [];
    const f = folha('Arraste para cobrir', html`<div class="cobrir"><canvas width="${img.width}" height="${img.height}"></canvas></div><div class="dupla pe-print"><button type="button" class="bt leve" data-volta disabled>${ic('arrow-counter-clockwise')}Desfazer</button><button type="button" class="bt cheio" data-ok>${ic('check')}Usar</button></div>`, { classe: 'tela-print', aoFechar: () => ok(r) });
    const c = $('canvas', f.el), x = c.getContext('2d'), volta = $('[data-volta]', f.el);
    const pintar = () => { x.drawImage(img, 0, 0); x.fillStyle = '#0B1B3F'; for (const [a, b, l, h] of novo ? [...areas, novo] : areas) x.fillRect(a, b, l, h); };
    const ponto = (e) => { const q = c.getBoundingClientRect(), k = c.width / q.width; return [(e.clientX - q.left) * k, (e.clientY - q.top) * k, k]; };
    let de = null;
    c.addEventListener('pointerdown', (e) => { if (e.button > 0) return; de = ponto(e); c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => {
      if (!de) return;
      const [a, b] = ponto(e);
      novo = [Math.min(a, de[0]), Math.min(b, de[1]), Math.abs(a - de[0]), Math.abs(b - de[1])];
      requestAnimationFrame(pintar);
    });
    const fim = (e) => {
      if (!de) return;
      const k = de[2];
      // Um traço reto cobre uma linha de texto; um toque sem arrastar não faz nada.
      if (novo && Math.max(novo[2], novo[3]) > 10 * k) { const m = 16 * k; if (novo[3] < m) { novo[1] -= (m - novo[3]) / 2; novo[3] = m; } if (novo[2] < m) { novo[0] -= (m - novo[2]) / 2; novo[2] = m; } if (e.type === 'pointerup') areas.push(novo); }
      de = novo = null;
      volta.disabled = !areas.length;
      requestAnimationFrame(pintar);
    };
    c.addEventListener('pointerup', fim);
    c.addEventListener('pointercancel', fim);
    volta.onclick = () => { areas.pop(); volta.disabled = !areas.length; pintar(); };
    $('[data-ok]', f.el).onclick = () => { novo = null; pintar(); r = c.toDataURL('image/jpeg', .82); f.fechar(); };
    pintar();
  });
}
/** Escolhe (ou recebe) a imagem, cobre e devolve pronta para enviar. */
async function pegarPrint(arq) {
  arq ||= (await escolherArquivo('image/*'))[0];
  if (!arq) return null;
  return cobrirPrint(await abrirImagem(arq, (w, h) => Math.min(1, 1920 / Math.max(w, h), Math.sqrt(2600000 / (w * h)))));
}
/** Botão de print com a miniatura ao lado; .valor() é o que vai no envio. */
function ligarPrint(botao, lugar, area) {
  let src = null;
  const ver = () => {
    por(lugar, src && html`<span class="mini-print"><img src="${src}" alt="Print"><button type="button" aria-label="Tirar print">${ic('x')}</button></span>`);
    lugar.hidden = !src;
    if (src) $('button', lugar).onclick = () => { src = null; ver(); };
  };
  const pegar = async (arq) => { try { const p = await pegarPrint(arq); if (p) { src = p; ver(); } } catch (e) { falhou(e); } };
  botao.addEventListener('click', () => pegar());
  area.addEventListener('paste', (e) => { const a = [...e.clipboardData?.files || []].find((x) => x.type.startsWith('image/')); if (a) { e.preventDefault(); pegar(a); } });
  ver();
  return { valor: () => src ? { print: src.split(',')[1] } : {}, src: () => src, limpar: () => { src = null; ver(); } };
}

/**
 * Abre a conversa em uma folha.
 * meu: true quando quem está lendo é o suporte. ler() busca de novo sem contar como uso. prontas(cx) abre as respostas prontas.
 */
function abrirConversa({ titulo, r, meu, enviar, ler, topo, aoTopo, prontas, aoFechar }) {
  let vivo = true, n = -1, marca = '', cima = '';
  const f = folha(titulo, html`<div class="conversa"><div class="falas" aria-live="polite"></div></div>`, { classe: 'com-escrita', aoFechar: () => { vivo = false; clearInterval(t); aoFechar?.(); } });
  if (topo) $('header.cab', f.el).insertAdjacentHTML('afterend', '<div class="topo-conversa"></div>');
  $('.folha-corpo', f.el).insertAdjacentHTML('beforeend', juntar(html`<form class="escrever"><div class="vai-print" hidden></div>${prontas && html`<button type="button" class="redondo" data-prontas aria-label="Respostas prontas">${ic('chat-centered-text')}</button>`}<button type="button" class="redondo" data-anexar aria-label="Enviar print">${ic('image')}</button><label class="so-leitor" for="fala">Mensagem</label><textarea id="fala" name="texto" rows="1" maxlength="2000" placeholder="Mensagem"></textarea><button type="submit" class="enviar" aria-label="Enviar">${ic('paper-plane-right')}</button></form>`));
  const rol = $('.rolagem', f.el), forma = $('.escrever', f.el), cx = $('textarea', forma), b = $('.enviar', forma), print = ligarPrint($('[data-anexar]', forma), $('.vai-print', forma), cx);
  const carregarPrints = async () => {
    for (const q of $$('[data-print]', f.el).reverse()) {
      if ($('img', q) || !vivo) continue;
      try { const src = await baixarPrint(Number(q.dataset.print)); por(q, html`<img src="${src}" alt="Print">`); } catch (e) { if (e.tipo === 'rede') return; por(q, ic('image')); q.disabled = true; }
    }
  };
  const ver = (novo) => {
    r = novo;
    const h = topo ? juntar(topo(r)) : '';
    if (h !== cima) { cima = h; const t = $('.topo-conversa', f.el); t.innerHTML = h; aoTopo?.(t, ver); }
    // Uma linha de andamento pode mudar no lugar: compara também a última.
    const u = r.mensagens.at(-1), chave = `${r.mensagens.length}|${u?.id}|${u?.texto}`;
    if (chave === marca) return;
    const antes = n;
    marca = chave;
    n = r.mensagens.length;
    por($('.falas', f.el), baloes(r.mensagens, meu));
    rol.scrollTop = rol.scrollHeight;
    if (antes >= 0 && n > antes && !calmo) gsap.from($$('.fala,.fala-evento', f.el).slice(antes - n), { y: 18, opacity: 0, scale: .96, duration: .3, ease: 'power3.out', clearProps: 'transform,opacity' });
    carregarPrints();
  };
  ver(r);
  requestAnimationFrame(() => { rol.scrollTop = rol.scrollHeight; });
  const crescer = () => { cx.style.height = 'auto'; cx.style.height = Math.min(140, cx.scrollHeight + 3) + 'px'; };
  cx.addEventListener('input', crescer);
  cx.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && largo()) { e.preventDefault(); forma.requestSubmit(); } });
  $('.falas', f.el).addEventListener('click', (e) => { const i = e.target.closest('[data-print]')?.querySelector('img'); if (i) verPrint(i.src); });
  $('[data-prontas]', forma)?.addEventListener('click', () => prontas((texto) => { cx.value = cx.value.trim() ? cx.value.trimEnd() + '\n' + texto : texto; crescer(); cx.focus(); }));
  forma.addEventListener('submit', async (e) => {
    e.preventDefault();
    const texto = cx.value.trim(), foto = print.valor(), src = print.src();
    if ((!texto && !src) || forma.dataset.indo) return;
    forma.dataset.indo = 1; b.classList.add('gira');
    try {
      const x = await enviar({ texto, ...foto }, r);
      cx.value = ''; print.limpar(); crescer();
      if (src) { const m = x.mensagens.findLast((y) => y.print); if (m) prints.set(m.id, src); }
      ver(x);
      avisarOutroLado();
    } catch (x) { falhou(x); } finally { delete forma.dataset.indo; b.classList.remove('gira'); cx.focus(); }
  });
  const t = setInterval(async () => { if (document.hidden || forma.dataset.indo) return; try { const x = await ler(r); if (vivo && !forma.dataset.indo) ver(x); } catch { /* tenta na próxima */ } }, 20000);
  return Object.assign(f, { ver });
}
/** A notificação sai depois, sem segurar quem mandou. */
const avisarOutroLado = () => { pedir('avisos_suporte', { quieto: 1 }).catch(() => {}); };
