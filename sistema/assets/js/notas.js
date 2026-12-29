'use strict';
/* Notas: texto, lista de tarefas e arquivos. No Conjunto, as duas pessoas escrevem e marcam. */
const NOTA_CORES = ['', '#D9A21B', '#E8743B', '#D6456B', '#8A5CD6', '#3B8FE0', '#00A96B'];
const nomeNota = (n) => n.titulo || n.texto.split('\n')[0].slice(0, 40) || n.itens[0]?.texto || 'Nota';
const corNota = (n) => n.cor ? new Trecho(`style="--c:${escapar(n.cor)}"`) : '';
const tique = (i) => html`<button type="button" class="tique" data-marca="${i.id}" aria-pressed="${i.feito}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l5 5L19 7"/></svg><span>${i.texto}</span></button>`;
/** O que falta vem primeiro; o que já foi feito desce. */
const emOrdem = (n) => [...n.itens.filter((i) => !i.feito), ...n.itens.filter((i) => i.feito)];
const andou = (n) => { const f = n.itens.filter((i) => i.feito).length; return html`<span class="fio"><i style="width:${f / n.itens.length * 100}%"></i></span><small class="livre">${f} de ${n.itens.length}</small>`; };
/** Endereços viram link; o resto do texto continua texto. */
const comLinks = (t) => t.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]])/).map((p, i) => i % 2 ? html`<a href="${p}" target="_blank" rel="noopener noreferrer">${p.replace(/^https?:\/\/(www\.)?/, '')}</a>` : p);

function cartaoNota(n) {
  const itens = emOrdem(n), max = n.texto ? 5 : 7, resta = itens.length - max;
  return html`<article class="nota ${n.cor && 'com-cor'}" data-nota="${n.id}" ${corNota(n)}><button type="button" class="abrir" aria-label="Abrir ${nomeNota(n)}"></button><button type="button" class="lapis" data-editar-n aria-label="Editar ${nomeNota(n)}">${ic('pencil-simple')}</button>
    ${n.titulo && html`<h3>${n.titulo}</h3>`}${n.texto && html`<p>${n.texto}</p>`}
    ${itens.length > 0 && html`<div class="tiques">${itens.slice(0, resta > 1 ? max : itens.length).map(tique)}${resta > 1 && html`<small>mais ${resta}</small>`}</div><footer class="andou">${andou(n)}</footer>`}
    ${(n.anexos > 0 || (n.no_resumo && VJ.tela === 'notas')) && html`<div class="marcas-n">${n.anexos > 0 && html`<span>${ic('paperclip')}${n.anexos}</span>`}${n.no_resumo && VJ.tela === 'notas' && html`<span aria-label="No Resumo">${ic('house')}</span>`}</div>`}</article>`;
}
/** Colunas de alturas parecidas: cada nota entra na mais curta, sem perder a ordem. */
function colunasNotas(el, lista) {
  const altura = (n) => 2 + (n.titulo ? 1.4 : 0) + Math.min(6, n.texto.split('\n').reduce((s, l) => s + Math.max(1, Math.ceil(l.length / 24)), 0) * !!n.texto) + Math.min(8, n.itens.length) * 1.5 + (n.itens.length ? 1 : 0) + (n.anexos || n.no_resumo ? 1 : 0);
  let antes = 0;
  const ver = () => {
    const k = Math.max(1, Math.min(lista.length, Math.floor((el.clientWidth + 12) / (el.clientWidth < 620 ? 158 : 262))));
    if (!el.clientWidth || k === antes) return;
    antes = k;
    const cs = Array.from({ length: k }, () => ({ h: 0, l: [] }));
    lista.forEach((n) => { const c = cs.reduce((a, b) => b.h < a.h - .01 ? b : a); c.l.push(n); c.h += altura(n); });
    por(el, cs.map((c) => html`<div>${c.l.map(cartaoNota)}</div>`));
  };
  ver();
  new ResizeObserver(ver).observe(el);
}

/* ---------- marcar ---------- */
let notasNaTela = null, notaAberta = null, refazerNota = null, filaNotas = Promise.resolve(), indoNotas = 0;
const copiasNotas = () => [notaAberta, ...[notasNaTela, ...Object.values(VJ.cache), ...Object.values(VJ.antes)].flatMap((x) => [...(x?.notas || []), ...(Array.isArray(x?.lista) ? x.lista : [])])].filter((n) => n?.itens);
/** Marca na hora em todo lugar onde a nota aparece; os pedidos vão um de cada vez. */
function marcarItem(id, feito) {
  const pintar = (v) => {
    for (const n of copiasNotas()) for (const i of n.itens) if (i.id === id) i.feito = v;
    $$(`[data-marca="${id}"]`).forEach((b) => {
      b.setAttribute('aria-pressed', v);
      const n = copiasNotas().find((x) => x.itens.some((i) => i.id === id)), a = $('.andou', b.closest('.nota, .ver-nota'));
      if (n && a) { const f = n.itens.filter((i) => i.feito).length; $('i', a).style.width = `${f / n.itens.length * 100}%`; $('small', a).textContent = `${f} de ${n.itens.length}`; }
    });
    dispatchEvent(new Event('vj-nota'));
  };
  pintar(feito);
  indoNotas++;
  filaNotas = filaNotas.then(() => pedir('nota_marcar', { id, feito })).then(() => pintar(feito)).catch((e) => { pintar(!feito); falhou(e); }).finally(() => { indoNotas--; });
}
/** Traz o que a outra pessoa escreveu ou marcou, sem mexer em nada quando não mudou. */
async function frescasNotas() {
  const velha = VJ.cache.notas;
  if (VJ.tela !== 'notas' || document.hidden || raiz.dataset.trancado || indoNotas || !velha || $('.itens-n')) return;
  try {
    const r = await pedir('notas');
    if (VJ.cache.notas !== velha || indoNotas || VJ.tela !== 'notas' || JSON.stringify(r) === JSON.stringify(velha)) return;
    VJ.cache.notas = r;
    TELAS.notas($('#tela'), [], false);
    refazerNota?.(r.lista);
  } catch { /* tenta na próxima */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(frescasNotas, 700); });
setInterval(() => { if (VJ.e.dentro && osDois()) frescasNotas(); }, 20000);
function ligarNotas(el, achar) {
  el.addEventListener('click', (e) => {
    const m = e.target.closest('[data-marca]'), n = e.target.closest('[data-nota]'), ed = e.target.closest('[data-editar-n]');
    if (ed) { const x = achar(Number(n.dataset.nota)); if (x) filaNotas.then(() => editarNota(x)); } else if (m) { navigator.vibrate?.(12); marcarItem(Number(m.dataset.marca), m.getAttribute('aria-pressed') !== 'true'); } else if (n) { const x = achar(Number(n.dataset.nota)); if (x) abrirNota(x); }
  });
}

/* ---------- tela ---------- */
let buscaNota = '';
TELAS.notas = async (el, _, mudou) => {
  if (mudou || !$('.hero-notas', el)) {
    buscaNota = '';
    const p = perfilAtual();
    por(el, html`<section class="hero hero-notas"><div class="linha1"><button type="button" class="trocar" data-perfis><span class="pessoas">${p.membros.map((m) => pessoa(m))}</span>${p.nome}${ic('caret-down')}</button><button type="button" class="bt nova-n" data-nova>${ic('plus')}Nova</button></div>
      <div class="titulo-n"><h2>Notas</h2><small></small></div></section><div class="pagina notas-p"><label class="busca" hidden>${ic('magnifying-glass')}<input type="search" placeholder="Buscar" aria-label="Buscar nas notas" autocomplete="off"></label><div class="notas"></div></div>`);
    $('[data-nova]', el).addEventListener('click', () => editarNota());
    ligarNotas($('.notas-p', el), (id) => notasNaTela?.lista.find((n) => n.id === id));
    $('input[type=search]', el).addEventListener('input', (e) => { buscaNota = achavel(e.target.value); mostrar(); });
  }
  const contar = () => { const n = notasNaTela?.lista.reduce((s, x) => s + x.itens.filter((i) => !i.feito).length, 0) || 0, s = $('.titulo-n small', el); if (s) s.textContent = n ? `${n} ${n > 1 ? 'tarefas em aberto' : 'tarefa em aberto'}` : ''; };
  const mostrar = () => {
    const todas = notasNaTela.lista, ls = buscaNota ? todas.filter((n) => achavel([n.titulo, n.texto, ...n.itens.map((i) => i.texto)].join(' ')).includes(buscaNota)) : todas;
    // A caixa é nova a cada vez: quem mede a largura é ela.
    const cx = document.createElement('div');
    cx.className = 'notas';
    $('.notas', el).replaceWith(cx);
    $('.busca', el).hidden = todas.length < 7;
    if (ls.length) colunasNotas(cx, ls);
    else por(cx, html`<div class="papel vazio">${marca()}${buscaNota ? html`<span>Nada encontrado</span>` : html`<button type="button" class="bt cheio" data-nova-v>${ic('plus')}Nova nota</button>`}</div>`);
    $('[data-nova-v]', cx)?.addEventListener('click', () => editarNota());
    contar();
  };
  const eu = ++pedidoAtual;
  try { const r = await buscar('notas', 'notas'); if (eu !== pedidoAtual || VJ.tela !== 'notas') return; notasNaTela = r; } catch (e) { if (eu === pedidoAtual) semDados(e); return; }
  mostrar();
  if (mudou) setTimeout(frescasNotas, 900);
  if (mudou && !calmo) gsap.from($$('.nota', el).slice(0, 12), { y: 18, opacity: 0, duration: .4, stagger: .035, ease: 'power3.out', clearProps: 'transform,opacity' });
  if (!el.dataset.notas) { el.dataset.notas = '1'; addEventListener('vj-nota', () => { if (VJ.tela === 'notas') contar(); }); }
};
const resumoNotas = (ns) => ns?.length > 0 && html`<section class="bloco"><header><h2>Notas</h2><button type="button" class="bt texto" data-ir-para="notas">Ver todas</button></header><div class="notas"></div></section>`;

/* ---------- ver ---------- */
function abrirNota(n) {
  const f = folha('Nota', '', { classe: 'pequena ver-nota', aoFechar: () => { notaAberta = refazerNota = null; }, botao: html`<button type="button" class="redondo" data-editar aria-label="Editar">${ic('pencil-simple')}</button><button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  notaAberta = n;
  por($('.rolagem', f.el), html`<div class="forma"><div class="corpo-n"></div><div class="comprovantes"></div><label class="item chave-linha no-resumo">${disco('house', '#3B6FE0', 'p')}<span class="meio"><b>Mostrar no Resumo</b></span><input type="checkbox" class="chave" ${n.no_resumo && new Trecho('checked')}></label><small class="quem-n"></small></div>`);
  const ver = () => {
    const ms = osDois(), quem = ms?.find((m) => m.id === n.mexido_por);
    $('header.cab h2', f.el).textContent = n.titulo || 'Nota';
    por($('.corpo-n', f.el), html`${n.texto && html`<div class="nota ${n.cor && 'com-cor'} texto-n" ${corNota(n)}>${comLinks(n.texto)}</div>`}
      ${n.itens.length > 0 && html`<div class="nota ${n.cor && 'com-cor'} lista-n" ${corNota(n)}><div class="tiques">${emOrdem(n).map(tique)}</div><footer class="andou">${andou(n)}</footer></div><button type="button" class="bt texto" data-limpar>${ic('arrow-counter-clockwise')}Desmarcar tudo</button>`}`);
    limpar();
    $('.quem-n', f.el).textContent = `${quem ? primeiro(quem) + ', ' : ''}${quem ? quando(n.mexido_em).toLowerCase() : quando(n.mexido_em)}`;
  };
  const limpar = () => { const b = $('[data-limpar]', f.el); if (b) b.hidden = !n.itens.some((i) => i.feito); };
  ver();
  refazerNota = (ls) => { const x = ls.find((y) => y.id === n.id); if (x && !f.saindo && JSON.stringify(x) !== JSON.stringify(n)) { n = notaAberta = x; ver(); $('.no-resumo .chave', f.el).checked = n.no_resumo; } };
  montarAnexos($('.comprovantes', f.el), n, true);
  f.el.addEventListener('change', async (e) => {
    const c = e.target.closest('.no-resumo .chave');
    if (c) try { await mudar('nota_resumo', { id: n.id, ligar: c.checked }); n.no_resumo = c.checked; } catch (x) { c.checked = !c.checked; falhou(x); }
  });
  f.el.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-marca]');
    if (m) { navigator.vibrate?.(12); marcarItem(Number(m.dataset.marca), m.getAttribute('aria-pressed') !== 'true'); limpar(); }
    if (e.target.closest('[data-limpar]')) comBotao(e.target.closest('[data-limpar]'), async () => { await filaNotas; await mudar('nota_marcar', { nota: n.id }); n.itens.forEach((i) => { i.feito = false; }); ver(); });
    if (e.target.closest('[data-editar]')) { await filaNotas; editarNota(n, { aoSalvar: (x) => { n = notaAberta = x; ver(); $('.no-resumo .chave', f.el).checked = n.no_resumo; } }); }
    if (e.target.closest('[data-apagar]')) {
      if (!await perguntar('Apagar a nota?', [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }])) return;
      try { await mudar('nota_apagar', { id: n.id }); await f.fechar(); avisar('Nota apagada', { acao: 'Desfazer', aoTocar: () => mudar('nota_voltar', { id: n.id }).catch(falhou) }); } catch (x) { falhou(x); }
    }
  });
}

/* ---------- escrever ---------- */
function editarNota(n = {}, { aoSalvar, rascunho } = {}) {
  const v = rascunho || { titulo: n.titulo || '', texto: n.texto || '', cor: n.cor || '', no_resumo: !!n.no_resumo, itens: (n.itens || []).map(({ id, texto }) => ({ id, texto })) };
  let cor = v.cor, salvou = false;
  const linhaItem = (i = {}) => html`<div class="linha-item" data-id="${i.id || ''}"><i></i><input value="${i.texto || ''}" maxlength="200" enterkeyhint="next" autocomplete="off" aria-label="Item da lista"><button type="button" class="redondo" data-tira aria-label="Tirar item" tabindex="-1">${ic('x')}</button></div>`;
  const f = folha(n.id ? 'Editar nota' : 'Nova nota', html`<form class="forma">${campo('titulo', 'Título', { valor: v.titulo, maxlength: 120, autocomplete: 'off', enterkeyhint: 'next' })}
    <label class="campo"><span>Texto</span><textarea name="texto" rows="3" maxlength="8000">${v.texto}</textarea></label>
    <div><span class="rotulo">Lista de tarefas</span><div class="itens-n">${v.itens.map(linhaItem)}</div><button type="button" class="bt texto" data-mais-item>${ic('plus')}Item</button></div>
    <div><span class="rotulo">Cor</span><div class="cores cores-n">${NOTA_CORES.map((c) => html`<button type="button" style="--c:${c || 'var(--papel2)'}" class="${!c && 'sem'}" data-cor="${c}" aria-pressed="${c === cor}" aria-label="${c ? 'Cor ' + c : 'Sem cor'}">${ic('check')}</button>`)}</div></div>
    ${!n.id && html`<div class="comprovantes"></div>`}
    <label class="item chave-linha no-resumo">${disco('house', '#3B6FE0', 'p')}<span class="meio"><b>Mostrar no Resumo</b></span><input type="checkbox" class="chave" name="no_resumo" ${v.no_resumo && new Trecho('checked')}></label>
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`, { classe: 'pequena', aoFechar: () => {
      // Fechou sem salvar: o que foi escrito não se perde num toque errado.
      const d = ler();
      if (!salvou && JSON.stringify(d) !== inicial && (d.titulo || d.texto || d.itens.length)) avisar('Nota não salva', { acao: 'Continuar', tempo: 9000, aoTocar: () => editarNota(n, { aoSalvar, rascunho: d }) });
    } });
  const forma = $('form', f.el), itens = $('.itens-n', f.el), area = $('textarea', f.el), anexos = n.id ? null : montarAnexos($('.comprovantes', f.el), {}, true);
  const ler = () => ({ titulo: forma.elements.titulo.value.trim(), texto: area.value.trim(), cor, no_resumo: forma.elements.no_resumo.checked, itens: $$('.linha-item', itens).map((l) => ({ id: Number(l.dataset.id) || undefined, texto: $('input', l).value.trim() })).filter((i) => i.texto) });
  const inicial = rascunho ? '' : JSON.stringify(ler());
  const crescer = () => { area.style.height = 'auto'; area.style.height = Math.min(420, area.scrollHeight + 3) + 'px'; };
  const incluir = (depois, texto = '', focar = true) => {
    const m = document.createElement('div');
    por(m, linhaItem({ texto }));
    const l = m.firstElementChild;
    depois ? depois.after(l) : itens.append(l);
    if (focar) { $('input', l).focus(); l.scrollIntoView({ block: 'nearest' }); }
    return l;
  };
  crescer();
  area.addEventListener('input', crescer);
  if (!n.id && !rascunho && !celular) forma.elements.titulo.focus();
  $('[data-mais-item]', f.el).addEventListener('click', () => { const v = $$('.linha-item', itens).at(-1); v && !$('input', v).value.trim() ? $('input', v).focus() : incluir(); });
  itens.addEventListener('keydown', (e) => {
    const l = e.target.closest('.linha-item');
    if (!l || e.isComposing) return;
    if (e.key === 'Enter') { e.preventDefault(); if (e.target.value.trim()) incluir(l); }
    if (e.key === 'Backspace' && !e.target.value) { e.preventDefault(); const a = l.previousElementSibling; l.remove(); if (a) $('input', a).focus(); }
  });
  // Colar várias linhas cria um item para cada uma.
  itens.addEventListener('paste', (e) => {
    const t = e.clipboardData?.getData('text/plain') || '', ls = t.split(/\r?\n/).map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean);
    if (ls.length < 2) return;
    e.preventDefault();
    let l = e.target.closest('.linha-item');
    if (!e.target.value.trim()) e.target.value = ls.shift().slice(0, 200);
    for (const x of ls.slice(0, 99)) l = incluir(l, x.slice(0, 200), false);
    $('input', l).focus();
  });
  f.el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tira]'), c = e.target.closest('[data-cor]');
    if (t) t.closest('.linha-item').remove();
    if (c) { cor = c.dataset.cor; $$('[data-cor]', f.el).forEach((x) => x.setAttribute('aria-pressed', x === c)); }
  });
  ligarForma(forma, async () => {
    const r = await mudar('nota_salvar', { ...ler(), id: n.id, vistos: (n.itens || []).map((i) => i.id), com_arquivo: !!anexos?.tem() });
    salvou = true;
    const ruim = anexos ? await anexos.enviar(r.id) : 0;
    await f.fechar();
    aoSalvar?.(r.lista.find((x) => x.id === r.id));
    avisar(ruim ? 'Salvo, mas um arquivo não foi' : 'Salvo', { ruim: ruim > 0 });
  });
}
