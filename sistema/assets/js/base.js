'use strict';
/* Base do aplicativo: estado, pedidos ao servidor, desenho de tela, folhas e avisos. */
const VJ = { e: JSON.parse(document.getElementById('inicio').textContent), mes: '', cache: {}, antes: {}, indo: {}, tela: '', oculto: false };
try { VJ.oculto = localStorage.vjOculto === '1'; } catch { /* sem armazenamento */ }

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const raiz = document.documentElement;
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const largo = () => innerWidth >= 960;
/** A administração fica uma pasta para dentro. */
const BASE = VJ.e.base || '';

/* ---------- html seguro: tudo que entra é escapado, menos outro html`` ---------- */
class Trecho { constructor(s) { this.s = s; } toString() { return this.s; } }
const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const juntar = (v) => v == null || v === false || v === true ? '' : v instanceof Trecho ? v.s : Array.isArray(v) ? v.map(juntar).join('') : escapar(v);
const html = (p, ...v) => new Trecho(p.reduce((a, t, i) => a + t + (i < v.length ? (t.endsWith('aria-pressed="') ? String(!!v[i]) : juntar(v[i])) : ''), ''));
const por = (el, t) => { el.innerHTML = juntar(t); return el; };
const ic = (n, c = '') => html`<svg class="ic ${c}" aria-hidden="true"><use href="${BASE}assets/img/icones.svg?v=${VJ.e.v}#${n}"/></svg>`;
const marca = () => new Trecho('<svg class="marca" viewBox="190 140 644 574" aria-hidden="true"><path fill="var(--marca)" d="M200 234h76c25 0 44 10 56 32l101 209-52 98-9 2z"/><path fill="url(#gm)" d="M663 234.500h-71c-21 0-34 4.500-42 14.500L381 572l-8.500 3L413 659c49-57 94-122 145.500-222.500L511 465c-22 14-37 32-67 50 34-23 54-53 75-71l53-55c4-2 8-1 12 .5z"/><path fill="var(--marca)" d="M761 310v220c0 110-81 172.500-190 172.500-41 0-77-8.500-107-25l49-74.500c17 9 37 14 62 14 55 0 86.500-32 86.500-87V415z"/><g class="seta"><path fill="#00B377" d="M628 355 745 214l-40-22 117-39.500-9 121-31-30-141 155.500-51-8 23-41z"/><path fill="#00806A" d="m586 409 37 6-80 83z"/></g></svg>');

/* ---------- dinheiro e datas ---------- */
const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (c) => (c < 0 ? '−' : '') + nf.format(Math.abs(c) / 100);
const din = (c, cl = '') => html`<span class="n ${cl}"><span class="rs">R$</span>${num(c)}</span>`;
const lerDin = (s) => { const n = parseInt(String(s).replace(/\D/g, '') || '0', 10); return /[-−]/.test(s) ? -n : n; };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const maiusc = (s) => s[0].toUpperCase() + s.slice(1);
const hoje = () => VJ.e.hoje;
const mesDe = (d) => d.slice(0, 7);
const somaMes = (m, n) => { const [a, b] = m.split('-').map(Number); const t = a * 12 + b - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
const nomeMes = (m) => { const [a, b] = m.split('-'); return maiusc(MESES[b - 1]) + (a === hoje().slice(0, 4) ? '' : ' ' + a); };
const dataLocal = (d) => { const [a, m, x] = d.split('-').map(Number); return new Date(a, m - 1, x); };
const somaDia = (d, n) => { const x = dataLocal(d); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const curta = (d) => `${d.slice(8)}/${d.slice(5, 7)}` + (d.slice(0, 4) === hoje().slice(0, 4) ? '' : `/${d.slice(2, 4)}`);
const quando = (s) => { const d = s.slice(0, 10), h = s.slice(11, 16); return `${d === hoje() ? 'Hoje' : d === somaDia(hoje(), -1) ? 'Ontem' : curta(d)}, ${h}`; };
const nomeDia = (d) => d === hoje() ? 'Hoje' : d === somaDia(hoje(), -1) ? 'Ontem' : d === somaDia(hoje(), 1) ? 'Amanhã' : `${SEMANA[dataLocal(d).getDay()]}, ${Number(d.slice(8))}`;

/* ---------- cadastros do perfil aberto ---------- */
const perfilAtual = () => VJ.e.perfis.find((p) => p.id === VJ.e.perfil) || VJ.e.perfis[0];
const conta = (id) => VJ.e.contas.find((c) => c.id === id);
const categoria = (id) => VJ.e.categorias.find((c) => c.id === id);
const contasAtivas = () => VJ.e.contas.filter((c) => !c.arquivada);
const TIPO_CONTA = { corrente: ['Conta', 'bank'], carteira: ['Carteira', 'wallet'], poupanca: ['Poupança', 'piggy-bank'], investimento: ['Investimento', 'chart-line-up'], outra: ['Outra', 'coins'] };
const pessoa = (p, cl = '') => html`<span class="pessoa ${cl}" style="--c:${p.cor}" title="${p.nome}">${p.foto ? html`<img src="foto.php?u=${p.id}&amp;v=${p.foto}" alt="">` : (p.nome || '?').trim()[0].toUpperCase()}</span>`;
/** Foto que não abre dá lugar à inicial, em vez da imagem quebrada. */
document.addEventListener('error', (e) => { const p = e.target instanceof HTMLImageElement && e.target.closest('.pessoa'); if (p) e.target.replaceWith((p.title || '?').trim()[0].toUpperCase()); }, true);
const disco = (icone, cor, cl = '') => html`<span class="disco ${cl}" style="--c:${cor}">${ic(icone)}</span>`;

/* ---------- servidor ---------- */
class Recusa extends Error { constructor(m, campo, tipo) { super(m); this.campo = campo; this.tipo = tipo; } }
const comoApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
/** Versão, jeito de abrir e tela vão em todo pedido: se algo falhar, o suporte sabe onde foi. */
const telaAgora = () => BASE ? 'painel-' + (VJ.tela || 'inicio') : VJ.e.dentro ? VJ.tela || 'resumo' : VJ.e.trancado ? 'pin' : 'entrada';
async function pedir(rota, dados = {}) {
  let t, http;
  try {
    const r = await fetch('api.php?r=' + rota, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-VJ': '1', 'X-VJ-App': `${VJ.e.v};${comoApp() ? 'app' : 'site'};${telaAgora()}`, 'X-VJ-Passe': passe.ler() }, body: JSON.stringify({ perfil: VJ.e.perfil, ...dados }) });
    http = r.status;
    t = await r.text();
  } catch { throw new Recusa('Sem conexão. Verifique a internet.', '', 'rede'); }
  let j;
  try { j = JSON.parse(t); } catch {
    // A hospedagem às vezes pede uma nova verificação do navegador: recarregar resolve.
    let ja = '1';
    try { ja = sessionStorage.vjDesafio; sessionStorage.vjDesafio = '1'; } catch { /* segue */ }
    if (/aes\.js|__test/.test(t) && !ja) { location.reload(); await new Promise(() => {}); }
    const x = new Recusa('O servidor não respondeu. Tente de novo.', '', 'servidor');
    if (rota !== 'falha_relatar') x.codigo = relatar(new Error(`O servidor não respondeu (HTTP ${http})`), rota);
    throw x;
  }
  try { delete sessionStorage.vjDesafio; } catch { /* segue */ }
  if (!j.ok) {
    // O PIN venceu no meio do uso: pede e repete o que a pessoa estava fazendo.
    if (j.tipo === 'pin') { const r = await destrancar(); if (r) receberInicio(r); return pedir(rota, dados); }
    if (j.tipo === 'entrar' && VJ.e.dentro) { try { sessionStorage.vjAviso = j.erro; } catch { /* segue */ } location.reload(); await new Promise(() => {}); }
    if (j.tipo === 'perfil') { location.reload(); await new Promise(() => {}); }
    if (j.tipo === 'confirmar') { if (await confirmarCodigo()) return pedir(rota, dados); throw new Recusa('Não confirmado.', '', 'desistiu'); }
    if (j.tipo === 'assinatura') setTimeout(abrirAssinatura, 350);
    throw Object.assign(new Recusa(j.erro || 'Algo deu errado.', j.campo, j.tipo), { codigo: j.codigo || '' });
  }
  delete j.ok;
  if (j.passe) passe.guardar(j.passe);
  return j;
}
/* O que já foi visto fica em VJ.antes, por perfil. A tela mostra isso na hora e confere com o servidor por trás. */
const guardarResumo = (r) => { if (r?.resumo) VJ.cache['r' + r.resumo.mes] = r.resumo; delete r?.resumo; };
function esquecer() {
  for (const [k, v] of Object.entries(VJ.cache)) VJ.antes[VJ.e.perfil + ':' + k] = v;
  VJ.cache = {}; VJ.indo = {};
}
let buscando = 0;
const contarBusca = (n) => { buscando += n; clearTimeout(VJ.buscaT); VJ.buscaT = setTimeout(() => { buscando > 0 ? raiz.dataset.buscando = '' : delete raiz.dataset.buscando; }, buscando > 0 ? 350 : 0); };
/** Dados de uma tela. Só espera quando nunca foram vistos; se mudaram, a tela se refaz. */
function buscar(chave, rota, dados = {}) {
  if (VJ.cache[chave]) return Promise.resolve(VJ.cache[chave]);
  const cache = VJ.cache, tela = VJ.tela, velho = VJ.antes[VJ.e.perfil + ':' + chave], primeira = !VJ.indo[chave];
  if (primeira) {
    contarBusca(1);
    VJ.indo[chave] = pedir(rota, dados).then((r) => { cache[chave] = r; return r; }).finally(() => { contarBusca(-1); if (VJ.cache === cache) delete VJ.indo[chave]; });
  }
  // A tela que acabou de mudar algo espera o valor novo: redesenhar o antigo pareceria que nada aconteceu.
  if (!velho || VJ.refaz) {
    const el = $('#tela');
    if (!velho && el?.childElementCount && !$('.sem-valor', el)) { const t = setTimeout(() => el.classList.add('trocando'), 200); VJ.indo[chave].catch(() => {}).finally(() => { clearTimeout(t); el.classList.remove('trocando'); }); }
    return VJ.indo[chave];
  }
  if (primeira) VJ.indo[chave].then((r) => { if (VJ.cache === cache && VJ.tela === tela && JSON.stringify(r) !== JSON.stringify(velho)) VJ.atualizar?.(); }, (e) => { if (VJ.cache === cache) falhou(e); });
  return Promise.resolve(velho);
}
/** Com a primeira tela pronta, traz as próximas em um pedido só. */
function aquecer() {
  clearTimeout(VJ.aqueceT);
  VJ.aqueceT = setTimeout(async () => {
    const cache = VJ.cache, mes = VJ.mes;
    if (!VJ.e.dentro || raiz.dataset.trancado || document.hidden || cache['l' + mes]) return;
    if (Object.keys(VJ.indo).length) return aquecer();
    try { const r = await pedir('aquecer', { mes }); if (VJ.cache === cache) { cache['l' + mes] ||= r.l; cache['o' + mes] ||= r.o; cache.notas ||= r.notas; } } catch { /* cada tela busca a sua */ }
  }, 900);
}
/** Não veio nada: diz isso no lugar do conteúdo e deixa tentar de novo. */
function semDados(e) {
  falhou(e);
  const v = $$('#tela .pagina, #tela .lista-l, #tela .notas, #tela .corpo').find((x) => !x.childElementCount && !x.textContent.trim());
  if (v) por(v, html`<div class="papel vazio">${marca()}<span>Não carregou</span><button type="button" class="bt cheio" data-de-novo>${ic('arrows-clockwise')}Tentar de novo</button></div>`);
}
guardarResumo(VJ.e);
document.addEventListener('click', (e) => { if (e.target.closest('[data-de-novo]')) { $('#tela').replaceChildren(); navegar(); } });

/** Dados frescos sem trocar o perfil que está na tela. */
function receberInicio(r) {
  VJ.e.perfil && VJ.e.perfil !== r.perfil ? delete r.resumo : guardarResumo(r);
  VJ.e.eu = r.eu; VJ.e.hoje = r.hoje; VJ.e.perfis = r.perfis;
  if (!VJ.e.perfil || VJ.e.perfil === r.perfil) Object.assign(VJ.e, r, { dentro: true });
}
const receberCadastro = (r) => { for (const k of ['contas', 'categorias', 'cartoes', 'objetivos', 'divisao', 'espelho', 'importar']) VJ.e[k] = r[k]; };
let novidadesT;
/** A outra pessoa é avisada um pouco depois: vários lançamentos seguidos viram um aviso só. */
function novidadesDepois() { if (!dupla()) return; clearTimeout(novidadesT); novidadesT = setTimeout(enviarNovidades, 6000); }
function enviarNovidades() { clearTimeout(novidadesT); novidadesT = 0; pedir('avisos_novos').catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (document.hidden && novidadesT) enviarNovidades(); });
/** Muda dados do perfil: atualiza cadastros, limpa o que estava guardado e redesenha. */
async function mudar(rota, dados) {
  const antes = VJ.e.contas, perfil = VJ.e.perfil, r = await pedir(rota, dados);
  if (r.contas) receberCadastro(r);
  // Esta mudança deixou alguma conta no negativo? Quem chamou conta para a pessoa.
  VJ.negativou = r.contas && perfil === VJ.e.perfil ? r.contas.find((c) => c.saldo < 0 && !c.espelho && antes.some((a) => a.id === c.id && a.saldo >= 0)) || null : null;
  esquecer();
  VJ.atualizar?.();
  agendaMudou();
  if (/^(lancamento_salvar|lancamento_valor|extrato_salvar|dois_acertar|abastecer_salvar)$/.test(rota) || r.alerta) novidadesDepois();
  dispatchEvent(new Event('vj-mudou'));
  return r;
}

/* ---------- avisos ---------- */
let balaoT;
function avisar(msg, { ruim = false, acao, aoTocar, tempo } = {}) {
  $('.balao')?.remove();
  clearTimeout(balaoT);
  const b = document.createElement('div');
  b.className = 'balao' + (ruim ? ' ruim' : '');
  b.setAttribute('role', 'status');
  por(b, html`<div>${ic(ruim ? 'warning-circle' : 'check-circle-cheio')}<span class="${acao ? '' : 'solto'}">${msg}</span>${acao && html`<button type="button">${acao}</button>`}</div>`);
  if (b.showPopover) b.popover = 'manual';
  // Com uma folha aberta, o que está fora dela não recebe toque: o aviso mora dentro e sai para a página quando ela fecha.
  ([...pilha].reverse().find((f) => !f.saindo)?.el || document.body).append(b);
  b.showPopover?.();
  const sair = () => gsap.to(b, { y: 24, opacity: 0, duration: .22, ease: 'power2.in', onComplete: () => b.remove() });
  $('button', b)?.addEventListener('click', () => { sair(); aoTocar(); });
  gsap.from(b, { y: 40, opacity: 0, duration: calmo ? 0 : .45, ease: 'back.out(1.6)' });
  balaoT = setTimeout(sair, tempo || (acao ? 6500 : 3200));
}
/* ---------- quando algo quebra ---------- */
const relatadas = new Map();
/** Conta ao servidor o que quebrou neste aparelho. Devolve o código, ou vazio quando não deu. */
function relatar(e, rota = '') {
  const linha = String(e?.stack || '').split('\n').find((l) => /[\w-]+\.js/.test(l)) || '';
  const onde = (linha.match(/([\w.-]+\.js)(?:\?[^:)]*)?:(\d+)/) || []).slice(1).join(':');
  const funcao = (linha.match(/at (?:async )?([\w.$]+) /) || linha.match(/^\s*([\w.$]+)@/) || [])[1] || '';
  const texto = `${e?.name || 'Erro'}: ${e?.message || e}`.slice(0, 900), chave = texto + onde + rota, ja = relatadas.get(chave);
  // A mesma falha em sequência conta uma vez só.
  if (ja && Date.now() - ja.em < 30000) return ja.p;
  if (relatadas.size > 30) return Promise.resolve('');
  const p = pedir('falha_relatar', { texto, onde, funcao, rota, tela: telaAgora(), versao: VJ.e.v }).then((r) => r.codigo || '').catch(() => '');
  relatadas.set(chave, { em: Date.now(), p });
  return p;
}
/** Mostra o código e deixa avisar o suporte com um toque, já com a tela, a hora e o aparelho. */
async function avisarFalha(msg, codigo) {
  const espera = Promise.resolve(codigo || '');
  const c = await Promise.race([espera, new Promise((ok) => setTimeout(() => ok(null), 1500))]);
  const mostrar = (cod) => {
    const n = cod ? Number(cod.slice(3)) - 1000 : 0;
    const op = !n ? {} : BASE || VJ.e.eu?.admin ? { acao: 'Ver', aoTocar: () => { if (BASE) location.hash = '#/falhas/' + n; else location.href = 'painel/#/falhas/' + n; } }
      : VJ.e.dentro ? { acao: 'Avisar o suporte', aoTocar: () => novaConversa('Problema', cod) }
        : VJ.e.contato ? { acao: 'Avisar', aoTocar: () => open(`https://wa.me/${VJ.e.contato}?text=${encodeURIComponent(`Apareceu o erro ${cod} no VJ Finanças`)}`, '_blank', 'noopener') } : {};
    avisar(cod ? html`${msg}<small class="n">${cod}</small>` : msg, { ruim: true, tempo: cod ? 10000 : 4000, ...op });
  };
  mostrar(c || '');
  if (c === null) espera.then((x) => { if (x && $('.balao.ruim')) mostrar(x); });
}
function falhou(e) {
  if (e?.tipo === 'desistiu') return;
  if (e instanceof Recusa) { e.tipo === 'falha' ? avisarFalha('Algo deu errado', e.codigo) : e.tipo === 'servidor' ? avisarFalha('O servidor não respondeu', e.codigo) : avisar(e.message, { ruim: true }); return; }
  console.error(e);
  avisarFalha('Algo deu errado', relatar(e));
}
/** O que ninguém tratou: um botão que não faz nada também precisa chegar ao suporte. */
const semImporte = (e) => !(e instanceof Error) || e instanceof Recusa || /^(AbortError|NotAllowedError|InvalidStateError)$/.test(e.name) || /Failed to fetch|Load failed|NetworkError|ResizeObserver/i.test(e.message) || !String(e.stack).includes(location.origin);
addEventListener('error', (e) => { if (e.error && !semImporte(e.error)) avisarFalha('Algo deu errado', relatar(e.error)); });
addEventListener('unhandledrejection', (e) => { if (!semImporte(e.reason)) avisarFalha('Algo deu errado', relatar(e.reason)); });

/* ---------- imagens do aparelho ---------- */
/** Abre a galeria, a câmera ou os arquivos. */
function escolherArquivo(accept, varios = false) {
  return new Promise((ok) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = varios;
    i.onchange = () => ok([...i.files]);
    i.oncancel = () => ok([]);
    jaVolto();
    i.click();
  });
}
async function abrirImagem(arq, escala = (w, h) => Math.min(1, 1600 / Math.max(w, h))) {
  try {
    const b = await createImageBitmap(arq);
    // Fotos de câmera têm milhões de pontos: uma versão menor deixa o enquadramento leve.
    const k = escala(b.width, b.height), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k));
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = 'high';
    x.drawImage(b, 0, 0, c.width, c.height);
    b.close?.();
    return c;
  } catch { throw new Recusa('Não consegui abrir esta imagem. Escolha outra.'); }
}

/* ---------- folhas: sobem no celular, entram pela lateral no computador; o botão voltar fecha ---------- */
const pilha = [];
function folha(titulo, conteudo, { classe = '', botao, aoFechar } = {}) {
  const d = document.createElement('dialog');
  d.className = 'folha ' + classe;
  d.setAttribute('aria-label', titulo);
  por(d, html`<div class="folha-corpo"><header class="cab"><h2>${titulo}</h2>${botao}<button type="button" class="redondo" data-fechar aria-label="Fechar">${ic('x')}</button></header><div class="rolagem">${conteudo}</div></div>`);
  document.body.append(d);
  d.showModal();
  history.pushState({ folha: pilha.length + 1 }, '');
  const corpo = $('.folha-corpo', d);
  const f = { el: d, corpo, fechada: false };
  const lado = largo() && !d.classList.contains('pequena'), centro = largo() || d.classList.contains('centro');
  const fora = lado ? { x: 60, opacity: 0 } : centro ? { scale: .94, opacity: 0 } : { yPercent: 100 };
  f.sair = () => new Promise((ok) => {
    gsap.to(d, { '--v': 0, duration: .2 });
    gsap.to(corpo, { ...fora, duration: calmo ? 0 : .22, ease: 'power2.in', onComplete: () => { const b = $('.balao', d); if (b) { (pilha.at(-1)?.el || document.body).append(b); b.showPopover?.(); } d.close(); d.remove(); aoFechar?.(); ok(); } });
  });
  f.fechar = () => f.saindo ||= new Promise((ok) => { f.ok = ok; pilha.at(-1) === f ? history.back() : ok(); });
  pilha.push(f);
  gsap.to(d, { '--v': 1, duration: calmo ? 0 : .3 });
  gsap.from(corpo, { ...fora, duration: calmo ? 0 : .42, ease: 'power3.out', clearProps: 'transform,opacity' });
  d.addEventListener('cancel', (e) => { e.preventDefault(); f.fechar(); });
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-fechar]')) f.fechar(); });
  arrastar(f);
  return f;
}
addEventListener('popstate', (e) => {
  const nivel = e.state?.folha || 0;
  while (pilha.length > nivel) { const f = pilha.pop(); f.sair().then(() => f.ok?.()); }
});
function arrastar(f) {
  const cab = $('header.cab', f.el);
  let y0 = null, dy = 0, t0;
  cab.addEventListener('pointerdown', (e) => { if (largo() || f.el.classList.contains('centro') || e.target.closest('button')) return; y0 = e.clientY; dy = 0; t0 = e.timeStamp; cab.setPointerCapture(e.pointerId); });
  cab.addEventListener('pointermove', (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); gsap.set(f.corpo, { y: dy }); });
  const fim = (e) => { if (y0 === null) return; y0 = null; if (dy > 120 || dy / Math.max(1, e.timeStamp - t0) > .6) f.fechar(); else gsap.to(f.corpo, { y: 0, duration: .35, ease: 'power3.out', clearProps: 'transform' }); };
  cab.addEventListener('pointerup', fim);
  cab.addEventListener('pointercancel', fim);
}
/** Pergunta curta. Devolve a opção escolhida ou null. */
function perguntar(titulo, opcoes, texto) {
  return new Promise((ok) => {
    let r = null;
    const f = folha(titulo, html`<div class="forma">${texto && html`<p>${texto}</p>`}${opcoes.map((o, i) => html`<button type="button" class="bt largo ${o.cl || 'leve'}" data-i="${i}">${o.nome}</button>`)}</div>`, { classe: 'pequena', aoFechar: () => ok(r) });
    f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { r = opcoes[b.dataset.i].valor; f.fechar(); } });
  });
}

/* ---------- formulários ---------- */
const campo = (nome, rotulo, extra = {}) => {
  const { tipo = 'text', valor = '', olho, ...at } = extra;
  const attrs = Object.entries(at).filter(([, v]) => v !== false && v != null).map(([k, v]) => new Trecho(` ${k}="${escapar(v === true ? '' : v)}"`));
  return html`<label class="campo ${olho && 'com-olho'}"><span>${rotulo}</span><input name="${nome}" type="${tipo}" value="${valor}"${attrs}>${olho && html`<button type="button" class="redondo olho" aria-label="Mostrar senha" aria-pressed="false">${ic('eye')}</button>`}</label>`;
};
const senhaCampo = (nome, rotulo, uso) => campo(nome, rotulo, { tipo: 'password', olho: true, autocomplete: uso, required: true, minlength: uso === 'new-password' ? 8 : false });
document.addEventListener('click', (e) => {
  const o = e.target.closest('.olho');
  if (!o) return;
  const i = $('input', o.parentNode), v = i.type === 'password';
  i.type = v ? 'text' : 'password';
  o.setAttribute('aria-pressed', v);
  por(o, ic(v ? 'eye-slash' : 'eye'));
});
const lerForma = (f) => { const d = Object.fromEntries(new FormData(f)); $$('input[type=checkbox]', f).forEach((c) => { d[c.name] = c.checked; }); return d; };
function erroNoCampo(f, nome, msg) {
  const i = f.elements[nome] || $(`[data-campo="${nome}"]`, f);
  if (!i) return false;
  const c = i.closest('.campo, .valorzao, .aceite');
  c.classList.add('ruim');
  const p = document.createElement('p');
  p.className = 'erro';
  p.setAttribute('role', 'alert');
  p.textContent = msg;
  c.classList.contains('valorzao') ? c.after(p) : c.append(p);
  i.focus?.({ preventScroll: true });
  c.scrollIntoView({ block: 'center', behavior: calmo ? 'auto' : 'smooth' });
  if (!calmo) gsap.fromTo(c, { x: -7 }, { x: 0, duration: .5, ease: 'elastic.out(1.2,.3)', clearProps: 'x' });
  return true;
}
/** Liga um formulário: trava o botão, mostra o erro no campo certo. */
function ligarForma(f, enviar) {
  f.noValidate = true;
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (f.dataset.indo) return;
    $$('.erro', f).forEach((x) => x.remove());
    $$('.ruim', f).forEach((x) => x.classList.remove('ruim'));
    const ruim = [...f.elements].find((i) => i.willValidate && !i.validity.valid && i.offsetParent && getComputedStyle(i).visibility !== 'hidden');
    if (ruim) return void erroNoCampo(f, ruim.name, ruim.type === 'checkbox' ? 'Aceite para continuar.' : ruim.validity.valueMissing ? 'Preencha este campo.' : ruim.validity.tooShort ? 'Use pelo menos 8 caracteres.' : ruim.type === 'email' ? 'E-mail inválido.' : 'Valor inválido.');
    const b = e.submitter || $('[type=submit]', f);
    f.dataset.indo = 1;
    b?.classList.add('gira');
    try { await enviar(lerForma(f), b); } catch (x) { if (!(x instanceof Recusa && x.campo && erroNoCampo(f, x.campo, x.message))) falhou(x); } finally { delete f.dataset.indo; b?.classList.remove('gira'); }
  });
  f.addEventListener('input', (e) => { const c = e.target.closest('.campo.ruim, .aceite.ruim'); if (c) { c.classList.remove('ruim'); $('.erro', c)?.remove(); } });
}
async function comBotao(b, f) { if (b.classList.contains('gira')) return; b.classList.add('gira'); try { return await f(); } catch (x) { falhou(x); } finally { b.classList.remove('gira'); } }

/* Valor em centavos, digitado da direita para a esquerda */
const regua = document.createElement('canvas').getContext('2d');
function ligarDinheiro(i, { negativo = false, ao } = {}) {
  const ajustar = () => {
    if (!i.dataset.solto) return;
    const e = getComputedStyle(i);
    regua.font = `${e.fontWeight} ${e.fontSize} ${e.fontFamily}`;
    i.style.width = Math.ceil(regua.measureText(i.value || i.placeholder).width) + 8 + 'px';
  };
  i.addEventListener('input', () => {
    const v = lerDin(i.value);
    const neg = negativo && /[-−]/.test(i.value);
    i.value = v === 0 && !neg ? '' : (neg ? '−' : '') + nf.format(Math.min(Math.abs(v), 99999999999) / 100);
    ajustar();
    ao?.(lerDin(i.value));
  });
  ajustar();
  if (i.closest('.valorzao')) comCalculadora(i, { negativo });
}

/* Botões lado a lado com marcador que desliza */
const seg = (nome, opcoes, valor, cl = '') => html`<div class="seg ${cl}" role="group" data-seg="${nome}" data-valor="${valor}"><i></i>${opcoes.map(([v, r]) => html`<button type="button" data-v="${v}" aria-pressed="${v === valor}">${r}</button>`)}</div>`;
function ligarSeg(el, ao) {
  const i = $('i', el);
  const mover = (anima) => { const b = $('[aria-pressed=true]', el); if (!b || !b.offsetWidth) return; if (!anima) i.style.transition = 'none'; i.style.width = b.offsetWidth + 'px'; i.style.transform = `translateX(${b.offsetLeft}px)`; if (!anima) { void i.offsetWidth; i.style.transition = ''; } };
  new ResizeObserver(() => mover(false)).observe(el);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.getAttribute('aria-pressed') === 'true') return;
    $$('button', el).forEach((x) => x.setAttribute('aria-pressed', x === b));
    el.dataset.valor = b.dataset.v;
    mover(true);
    ao?.(b.dataset.v);
  });
  /** Escolhe por fora, sem avisar. */
  return (v) => { $$('button', el).forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === v)); el.dataset.valor = v; mover(true); };
}

/* Número que corre até o novo valor */
function correr(el, para, dur = .7) {
  const de = Number(el.dataset.c || 0), alvo = $('.val', el) || el;
  el.dataset.c = para;
  // Primeiro valor: aparece pronto. Contar a partir do zero mostraria um saldo que não existe.
  if (el.classList.contains('sem-valor')) { el.classList.remove('sem-valor'); alvo.textContent = num(para); if (!calmo) gsap.fromTo(el, { opacity: .3 }, { opacity: 1, duration: .28, clearProps: 'opacity' }); return; }
  if (calmo || de === para) { alvo.textContent = num(para); return; }
  gsap.killTweensOf(el);
  const o = { v: de };
  gsap.to(o, { v: para, duration: dur, ease: 'power3.out', onUpdate: () => { if (Number(el.dataset.c) === para) alvo.textContent = num(Math.round(o.v)); } });
}
/** Valor que corre quando muda. Com null, fica o lugar reservado até o número chegar. */
const contador = (c, cl = '') => html`<span class="n ${cl} ${c === null && 'sem-valor'}" data-c="${c ?? ''}"><span class="rs">R$</span><span class="val">${c === null ? new Trecho('&nbsp;') : num(c)}</span></span>`;

function aplicarTema(t) {
  raiz.dataset.tema = t;
  try { localStorage.vjTema = t; } catch { /* segue */ }
  raiz.dataset.modo = t === 'escuro' || (t === 'auto' && matchMedia('(prefers-color-scheme:dark)').matches) ? 'escuro' : 'claro';
  corBarra();
}
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { if (raiz.dataset.tema === 'auto') aplicarTema('auto'); });
function corBarra() { $('meta[name=theme-color]').content = getComputedStyle(raiz).getPropertyValue('--hero').trim(); }
async function copiar(t) {
  try { await navigator.clipboard.writeText(t); } catch {
    const a = document.createElement('textarea'); a.value = t; (pilha.at(-1)?.el || document.body).append(a); a.select(); document.execCommand('copy'); a.remove();
  }
  avisar('Copiado');
}

/* O navegador guarda o arquivo de instalação por dias. Depois de cada versão, a página busca o novo uma vez, para o aplicativo instalado acompanhar. */
try {
  if (localStorage.vjInstalacao !== VJ.e.v) fetch(BASE + 'manifest.webmanifest', { cache: 'reload', credentials: 'include' }).then((r) => { if (r.ok) localStorage.vjInstalacao = VJ.e.v; }).catch(() => {});
} catch { /* sem armazenamento: fica para o navegador */ }
