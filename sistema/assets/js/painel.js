'use strict';
/* Administração: entrada com senha e código do celular, usuários, suporte, assinaturas e sistema. */
const passe = { ler: () => '', guardar() {} };
const destrancar = async () => null;
const jaVolto = () => {};
const P = {};
// O quarto item: só no menu do computador; no celular a página abre por dentro da aba indicada.
const ABAS = [['', 'Início', 'house'], ['usuarios', 'Usuários', 'users'], ['suporte', 'Suporte', 'chat-circle-dots'], ['falhas', 'Falhas', 'bug', 'suporte'], ['assinaturas', 'Assinaturas', 'crown-simple'], ['pix', 'Pix', 'pix-logo', 'assinaturas'], ['sistema', 'Sistema', 'shield-check']];
const NOME_SIT = { livre: ['Livre', ''], cortesia: ['Cortesia', 'paga'], ativa: ['Ativa', 'paga'], teste: ['Teste', 'aberta'], tolerancia: ['Atrasada', 'fechada'], vencida: ['Vencida', 'atrasada'] };
const SIT_USUARIO = { espera: ['Esperando', 'fechada'], bloqueado: ['Suspensa', 'atrasada'] };
const selo = ([n, c]) => html`<span class="selo estado ${c}">${n}</span>`;
const PERIODO = { 1: 'Mensal', 3: 'Trimestral', 6: 'Semestral', 12: 'Anual' };
const FORMAS = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão', transferencia: 'Transferência' };
const borda = 'box-shadow:0 0 0 1px var(--traco)';
const linhaP = (icone, nome, at, fim, cor = '#6B4BD8') => html`<button type="button" class="item" data-at="${at}">${disco(icone, cor, 'p')}<span class="meio"><b>${nome}</b></span>${fim}${ic('caret-right')}</button>`;

/* ---------- instalar como aplicativo separado ---------- */
let convite = null;
const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); convite = e; });
addEventListener('appinstalled', () => { convite = null; $$('[data-instalar]').forEach((b) => b.remove()); avisar('Administração instalada'); });
async function instalar() {
  if (convite) { const c = convite; convite = null; await c.prompt(); return; }
  // Sem o convite do navegador, o caminho é pelo menu dele.
  const u = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const passos = ios ? ['Toque em Compartilhar', 'Adicionar à Tela de Início', 'Adicionar'] : /Android/.test(u) ? ['Abra o menu do Chrome (três pontos)', 'Adicionar à tela inicial', 'Instalar'] : ['Abra o menu do navegador (três pontos)', 'Transmitir, salvar e compartilhar', 'Instalar página como app'];
  folha('Instalar', html`<ol class="passos">${passos.map((p) => html`<li>${p}</li>`)}</ol>`, { classe: 'pequena' });
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-instalar]')) instalar().catch(falhou); });

/* ---------- entrar e ativar ---------- */
const campoCodigo = (rotulo = 'Código do celular') => campo('codigo', rotulo, { required: true, autocomplete: 'one-time-code', inputmode: 'text', autocapitalize: 'characters', maxlength: 14, placeholder: '000000', class: 'codigo-campo' });
function telaPorta(miolo) {
  if (!$('.entrada')) por($('#app'), html`<div class="entrada porta"><div class="lado">${marca()}<div class="nome"><b>VJ</b> Finanças</div><p>Administração</p></div><main class="painel"><div></div></main></div>`);
  const p = $('.painel>div');
  por(p, miolo);
  if (!calmo) gsap.from(p.children, { y: 16, opacity: 0, duration: .4, stagger: .05, ease: 'power3.out', clearProps: 'all' });
  return p;
}
function portaEntrar() {
  let email = '';
  try { email = localStorage.vjEmail || ''; } catch { /* segue */ }
  const p = telaPorta(html`<h1>Entrar</h1><form class="forma">${campo('email', 'E-mail', { tipo: 'email', valor: email, autocomplete: 'username', required: true })}${senhaCampo('senha', 'Senha', 'current-password')}${campoCodigo()}
    <button class="bt cheio" type="submit">Entrar</button></form><div class="rodape"><a class="bt texto" href="../index.php">Voltar ao app</a><button type="button" class="bt texto" data-perdi>Troquei de celular</button></div>`);
  ligarForma($('form', p), async (d) => entrou(await pedir('entrar', d)));
  $('[data-perdi]', p).onclick = () => portaAtivar();
}
async function portaAtivar() {
  let email = '';
  try { email = localStorage.vjEmail || ''; } catch { /* segue */ }
  const p = telaPorta(html`<h1>Ativar neste celular</h1><form class="forma"><div class="recado">${ic('key')}<span>Abra este arquivo na hospedagem<b>dados/codigo-do-painel.php</b></span></div>
    ${campo('servidor', 'Código do servidor', { required: true, autocomplete: 'off', inputmode: 'numeric', placeholder: '0000-0000-0000', class: 'codigo-campo' })}${campo('email', 'E-mail', { tipo: 'email', valor: email, autocomplete: 'username', required: true })}<div class="senha-aqui">${senhaCampo('senha', 'Senha', 'current-password')}</div><button type="button" class="bt texto" data-nova-senha style="justify-self:end;margin-top:-10px">Criar nova senha</button>
    <button class="bt cheio" type="submit">Continuar</button></form><div class="rodape">${VJ.e.ativo ? html`<button type="button" class="bt texto" data-volta>Voltar</button>` : html`<a class="bt texto" href="../index.php">Voltar ao app</a>`}</div>`);
  const v = $('[data-volta]', p), n = $('[data-nova-senha]', p);
  if (v) v.onclick = portaEntrar;
  n.onclick = () => {
    const criar = !!$('[name=senha]', p);
    por($('.senha-aqui', p), criar ? senhaCampo('nova_senha', 'Nova senha', 'new-password') : senhaCampo('senha', 'Senha', 'current-password'));
    n.textContent = criar ? 'Usar a senha atual' : 'Criar nova senha';
    $('.senha-aqui input', p).focus();
  };
  ligarForma($('form', p), async (d) => { const r = await pedir('ativar', d); portaCelular(r); });
  try { await pedir('ativar_codigo'); } catch (e) { falhou(e); }
}
const corpoCelular = (r) => {
  const q = qrcode(0, 'M');
  q.addData(r.link); q.make();
  return html`<form class="forma"><div class="qr">${new Trecho(q.createSvgTag({ scalable: true, margin: 0 }))}</div><p style="text-align:center;font-weight:500">Leia no Google Authenticator</p>
    <div class="dupla"><a class="bt leve" href="${r.link}">${ic('device-mobile')}Neste celular</a><button type="button" class="bt leve" data-chave>${ic('copy')}Copiar chave</button></div>
    ${campo('codigo', 'Código que apareceu', { required: true, autocomplete: 'one-time-code', inputmode: 'numeric', maxlength: 7, placeholder: '000000', class: 'codigo-campo' })}<button class="bt cheio" type="submit">Ativar</button></form>`;
};
function portaCelular(r) {
  const p = telaPorta(html`<h1>Verificação</h1>${corpoCelular(r)}`);
  $('[data-chave]', p).onclick = () => copiar(r.chave);
  ligarForma($('form', p), async (d) => {
    try { const x = await pedir('ativar_concluir', { ...d, desafio: r.desafio }); await mostrarReservas(x.reservas); entrou(x); } catch (e) { if (e.tipo === 'recomecar') { falhou(e); return portaAtivar(); } throw e; }
  });
}
function mostrarReservas(l) {
  return new Promise((ok) => {
    const texto = l.join('\n');
    const f = folha('Códigos reserva', html`<div class="forma"><p style="font-weight:500">Cada um abre a administração uma vez, sem o celular. Guarde fora dele.</p><div class="reservas">${l.map((c) => html`<span>${c}</span>`)}</div>
      <div class="dupla"><button type="button" class="bt leve" data-c>${ic('copy')}Copiar</button><button type="button" class="bt leve" data-b>${ic('download-simple')}Salvar</button></div><button type="button" class="bt cheio" data-fechar>Já guardei</button></div>`, { classe: 'pequena', aoFechar: ok });
    $('[data-c]', f.el).onclick = () => copiar(texto);
    $('[data-b]', f.el).onclick = () => { const a = document.createElement('a'); a.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(`VJ Finanças, códigos reserva da administração\n\n${texto}\n`); a.download = 'vj-codigos-reserva.txt'; a.click(); };
  });
}
function entrou(r) {
  delete r.reservas;
  Object.assign(VJ.e, r, { dentro: true });
  montar();
}

/* Ações delicadas pedem o código outra vez */
let confirmando = null;
function confirmarCodigo() {
  return confirmando ||= new Promise((ok) => {
    let certo = false;
    const f = folha('Confirme', html`<form class="forma">${campoCodigo()}<button class="bt cheio" type="submit">Confirmar</button></form>`, { classe: 'pequena sobre', aoFechar: () => { confirmando = null; ok(certo); } });
    ligarForma($('form', f.el), async (d) => { await pedir('confirmar', d); certo = true; await f.fechar(); });
    setTimeout(() => $('input', f.el).focus(), 350);
  });
}

/* ---------- quadro ---------- */
function montar() {
  const aba = ([r, n, i], cl) => html`<a class="${cl}" href="#/${r}" data-ir="${r}">${ic(i)}<span>${n}</span></a>`;
  por($('#app'), html`<div class="quadro"><nav class="trilho" aria-label="Menu"><a class="logo" href="#/">${marca()}<span><b>VJ</b> Finanças</span></a><span class="onde">Administração</span>${ABAS.map((a) => aba(a, 'nav'))}
      <span style="margin-top:auto"></span>${!instalado() && html`<button type="button" class="nav" data-instalar>${ic('download-simple')}<span>Instalar</span></button>`}<a class="nav" href="../index.php">${ic('arrow-u-up-left')}<span>Voltar ao app</span></a><button type="button" class="nav" data-sair>${ic('sign-out')}<span>Sair</span></button></nav>
    <main class="miolo" id="tela"></main><nav class="barra cinco" aria-label="Menu">${ABAS.filter((a) => !a[3]).map((a) => aba(a))}</nav></div>`);
  removeEventListener('hashchange', ir);
  addEventListener('hashchange', ir);
  corBarra();
  ir();
  vigiar();
  // Em segundo plano: Pix que caíram enquanto ninguém olhava e lembretes que faltam enviar.
  setTimeout(avisarOutroLado, 2500);
  setTimeout(() => pedir('pix_varrer').then((r) => { if (r.mudou) VJ.atualizar(); }).catch(() => {}), 900);
}
function ir() {
  const [k, id] = location.hash.replace(/^#\/?/, '').split('/'), t = P[k] ? k : '';
  const mudou = VJ.tela !== t || !$('#tela').childElementCount;
  VJ.tela = t;
  $$('[data-ir]').forEach((a) => {
    const eu = ABAS.find((x) => x[0] === t), aqui = a.dataset.ir === t || (eu[3] === a.dataset.ir && !!a.closest('.barra'));
    aqui ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
    $('use', a).setAttribute('href', `${BASE}assets/img/icones.svg?v=${VJ.e.v}#${ABAS.find((x) => x[0] === a.dataset.ir)[2]}${aqui && a.dataset.ir !== 'pix' ? '-cheio' : ''}`);
  });
  if (mudou) { scrollTo(0, 0); $('#tela').replaceChildren(); }
  pontos();
  P[t]($('#tela'), mudou);
  // Veio da notificação ou de um código: abre direto e deixa o endereço limpo.
  if (Number(id) && { suporte: 1, falhas: 1 }[t]) { history.replaceState(history.state, '', '#/' + t); t === 'suporte' ? abrirChamadoP(Number(id)) : abrirFalha(Number(id)); }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.tipo === 'ir' && e.data.hash) location.hash = e.data.hash; });
VJ.atualizar = () => P[VJ.tela]?.($('#tela'), false);
function pontos(f) {
  if (f) VJ.e.fila = f;
  for (const k of ['usuarios', 'suporte', 'falhas', 'assinaturas']) $$(`[data-ir=${k}]`).forEach((a) => a.classList.toggle('aviso-novo', VJ.e.fila[k] > 0 || (k === 'suporte' && VJ.e.fila.falhas > 0 && !!a.closest('.barra'))));
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-sair]')) pedir('sair').catch(() => {}).finally(() => location.replace('./')); });
/** Parado por 15 minutos o servidor fecha a sessão; a tela fecha junto para não deixar nada à vista. */
let mexeu = Date.now();
function vigiar() {
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { mexeu = Date.now(); }, { passive: true });
  setInterval(() => { if (Date.now() - mexeu > 15 * 60000) location.replace('./'); }, 15000);
}
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

const topoP = (titulo, fim) => html`<section class="hero topo-painel"><div class="linha1"><h1>${titulo}</h1><span class="so-estreito acoes-topo"><a class="redondo" href="../index.php" aria-label="Voltar ao app">${ic('arrow-u-up-left')}</a><button type="button" class="redondo" data-sair aria-label="Sair">${ic('sign-out')}</button></span></div>${fim}</section>`;
async function carregar(el, rota, dados, ver) {
  const t = VJ.tela;
  try { const r = await pedir(rota, dados); if (VJ.tela !== t) return; pontos(r.fila); ver(r); } catch (e) { falhou(e); }
}
const pessoaP = (x, cl = '') => pessoa({ id: 0, nome: x.nome, cor: x.cor || '#64748B' }, cl);

/* ---------- início ---------- */
P[''] = (el) => carregar(el, 'resumo', {}, (r) => {
  const mes = r.meses.at(-1), nf = r.fila.falhas, fila = r.espera.length + r.conferir.length + r.chamados.length + (r.mp_erro ? 1 : 0) + nf;
  por(el, html`${topoP('Administração', html`<div class="trio"><div><small>Usuários</small><span class="n">${r.usuarios}</span></div><div class="g"><small>Recebido em ${MESES[mes.mes.slice(5) - 1]}</small>${contador(mes.receita, 'livre')}</div><div><small>Na semana</small><span class="n">${r.usando}</span></div></div>`)}
    <div class="pagina duas"><div class="folga">
      <section class="bloco"><header><h2>Para resolver</h2></header>${fila ? html`<div class="papel">
        ${r.mp_erro && html`<a class="item" href="#/pix">${disco('pix-logo', '#D6456B', 'p')}<span class="meio"><b>Problema no Pix</b><span class="sub"><span>${r.mp_erro.texto}</span></span></span>${ic('caret-right')}</a>`}
        ${nf > 0 && html`<a class="item" href="#/falhas">${disco('bug', '#D6456B', 'p')}<span class="meio"><b>${nf} ${nf > 1 ? 'falhas novas' : 'falha nova'}</b></span>${ic('caret-right')}</a>`}
        ${r.espera.map((u) => html`<div class="item">${pessoaP(u)}<span class="meio"><b>${u.nome}</b><span class="sub"><span>Quer entrar</span></span></span><button type="button" class="abrir" data-u="${u.id}" aria-label="Abrir ${u.nome}"></button><button type="button" class="bt cheio curto" data-libera="${u.id}">Liberar</button></div>`)}
        ${r.conferir.map(linhaConferir)}
        ${r.chamados.map((c) => html`<button type="button" class="item" data-c="${c.id}">${pessoaP(c)}<span class="meio"><b>${c.nome}</b><span class="sub"><span>${c.assunto}, ${quando(c.mexido_em).toLowerCase()}</span></span></span><span class="bt leve curto">Responder</span></button>`)}</div>`
    : html`<div class="papel vazio">${ic('check-circle-cheio', 'tudo-certo')}<span>Tudo em dia</span></div>`}</section>
      ${r.vencendo.length > 0 && html`<section class="bloco"><header><h2>Vencendo</h2></header><div class="papel">${r.vencendo.map((u) => html`<button type="button" class="item" data-u="${u.id}">${pessoaP(u)}<span class="meio"><b>${u.nome}</b></span><span class="selo ${u.ate < hoje() && 'atraso'}">${ic('calendar-blank')}${curta(u.ate)}</span></button>`)}</div></section>`}
    </div><div class="folga">
      <section class="bloco"><header><h2>Recebido</h2></header><div class="papel barras-mes">${barrasMes(r.meses, 'receita', (v) => num(v).replace(/,00$/, ''))}</div></section>
      <section class="bloco"><header><h2>Contas novas</h2></header><div class="papel barras-mes">${barrasMes(r.meses, 'novos', String)}</div></section>
      ${r.recusadas > 0 && html`<button type="button" class="papel item" data-registro>${disco('warning-circle', '#D6456B', 'p')}<span class="meio"><b>${r.recusadas} ${r.recusadas > 1 ? 'entradas recusadas' : 'entrada recusada'}</b><span class="sub">Últimos 7 dias</span></span>${ic('caret-right')}</button>`}
    </div></div>`);
  if (!calmo) gsap.from($$('.barras-mes i', el), { scaleY: 0, transformOrigin: 'bottom', duration: .6, stagger: .03, ease: 'power3.out', clearProps: 'transform' });
  el.onclick = async (e) => {
    const u = e.target.closest('[data-u]'), c = e.target.closest('[data-c]'), l = e.target.closest('[data-libera]');
    if (l) comBotao(l, async () => { await pedir('usuario_situacao', { id: Number(l.dataset.libera), situacao: 'ativo' }); avisar('Acesso liberado'); VJ.atualizar(); });
    else if (u) abrirUsuario(Number(u.dataset.u));
    if (c) abrirChamadoP(Number(c.dataset.c));
    if (e.target.closest('[data-registro]')) location.hash = '#/sistema';
    resolverPix(e);
  };
});
/** Uma série só: barra com o valor em cima, mês embaixo; o mês de agora em destaque. */
function barrasMes(meses, k, texto) {
  const max = Math.max(1, ...meses.map((m) => m[k]));
  return html`<div class="colunas" role="img" aria-label="${meses.map((m) => `${MESES[m.mes.slice(5) - 1]}: ${texto(m[k])}`).join(', ')}">${meses.map((m, i) => html`<div class="${i === meses.length - 1 && 'agora'}"><span class="n livre">${m[k] ? texto(m[k]) : ''}</span><i style="height:${m[k] ? Math.max(4, m[k] / max * 100) : 1.5}%"></i><small>${MESES[m.mes.slice(5) - 1].slice(0, 3)}</small></div>`)}</div>`;
}
const linhaConferir = (p) => html`<div class="item conferir">${pessoaP(p)}<span class="meio"><b>${p.nome}</b><span class="sub"><span>${p.plano}, ${din(p.valor, 'livre')}</span><span class="fixo">${p.codigo}</span></span></span><button type="button" class="abrir" data-u="${p.usuario_id}" aria-label="Abrir ${p.nome}"></button>
  <span class="dois-bt"><button type="button" class="redondo nao" data-pix="${p.id}" data-pago="0" aria-label="Recusar pagamento">${ic('x')}</button><button type="button" class="redondo sim" data-pix="${p.id}" data-pago="1" aria-label="Confirmar pagamento">${ic('check')}</button></span></div>`;
async function resolverPix(e) {
  const b = e.target.closest('[data-pix]');
  if (!b) return;
  const pago = b.dataset.pago === '1';
  if (!pago && !await perguntar('Recusar o pagamento?', [{ nome: 'Recusar', valor: 1, cl: 'leve perigo' }])) return;
  comBotao(b, async () => { await pedir('pagamento_resolver', { pagamento: Number(b.dataset.pix), pago }); avisar(pago ? 'Pagamento confirmado' : 'Pagamento recusado'); VJ.atualizar(); });
}

/* ---------- usuários ---------- */
const uFiltro = { filtro: 'todos', q: '', ate: 40 };
P.usuarios = (el, mudou) => {
  if (mudou) {
    por(el, html`${topoP('Usuários')}<div class="pagina estreita"><div class="linha-busca"><label class="busca">${ic('magnifying-glass')}<input type="search" placeholder="Buscar" aria-label="Buscar usuário" value="${uFiltro.q}"></label><button type="button" class="bt cheio" data-convidar>${ic('user-plus')}Convidar</button></div><div class="filtros"></div><div class="lista-u"></div></div>`);
    let t;
    $('input', el).addEventListener('input', (e) => { uFiltro.q = e.target.value; uFiltro.ate = 40; clearTimeout(t); t = setTimeout(() => P.usuarios(el, false), 260); });
    el.onclick = (e) => {
      const f = e.target.closest('[data-f]'), u = e.target.closest('[data-u]');
      if (f) { uFiltro.filtro = f.dataset.f; uFiltro.ate = 40; P.usuarios(el, false); }
      if (u) abrirUsuario(Number(u.dataset.u));
      if (e.target.closest('[data-convidar]')) abrirConvites();
      if (e.target.closest('[data-mais-u]')) { uFiltro.ate += 60; P.usuarios(el, false); }
    };
  }
  return carregar(el, 'usuarios', uFiltro, (r) => {
    if (!$('.lista-u', el)) return;
    const c = r.contagem;
    por($('.filtros', el), [['todos', 'Todos'], ['espera', 'Esperando'], ['vencida', 'Vencidas'], ['bloqueado', 'Suspensas']].filter(([k]) => k === 'todos' || c[k] || uFiltro.filtro === k).map(([k, n]) => html`<button type="button" class="chip" data-f="${k}" aria-pressed="${uFiltro.filtro === k}">${n} <span class="n">${c[k]}</span></button>`));
    por($('.lista-u', el), r.lista.length ? html`<div class="papel">${r.lista.map((u) => html`<button type="button" class="item" data-u="${u.id}">${pessoaP(u, 'm')}<span class="meio"><b>${u.nome}</b><span class="sub"><span>${u.email}</span></span></span><span class="fim">${SIT_USUARIO[u.situacao] ? selo(SIT_USUARIO[u.situacao]) : u.admin ? html`<span class="selo">Administra</span>` : r.cobranca ? selo(NOME_SIT[u.assinatura.situacao]) : ''}<small>${u.visto_em ? quando(u.visto_em).split(',')[0] : 'Nunca entrou'}</small></span></button>`)}</div>
      ${r.total > r.lista.length && html`<button type="button" class="bt leve largo" data-mais-u style="margin-top:14px">Mostrar mais</button>`}` : html`<div class="papel vazio">Ninguém aqui</div>`);
  });
};
async function abrirUsuario(id) {
  let r;
  try { r = await pedir('usuario', { id }); } catch (e) { return falhou(e); }
  const f = folha('Usuário', '', { aoFechar: () => VJ.atualizar() });
  const ver = (n) => {
    r = n;
    const u = r.usuario, a = r.assinatura, p = r.propria;
    por($('.rolagem', f.el), html`<div class="forma" style="gap:22px"><div class="ficha">${pessoaP(u, 'g')}<h2>${u.nome}</h2><button type="button" class="bt texto" data-at="email">${u.email}${ic('copy')}</button>
        <div class="chips-ficha">${selo(SIT_USUARIO[u.situacao] || (u.admin ? ['Administra', ''] : ['Ativa', 'paga']))}<span class="selo">Desde ${curta(u.criado_em.slice(0, 10))}</span><span class="selo">${u.visto_em ? 'Usou ' + quando(u.visto_em).split(',')[0].toLowerCase() : 'Nunca entrou'}</span>${u.com && html`<span class="selo">${ic('link')}${u.com}</span>`}</div></div>
      ${u.situacao === 'espera' && html`<button type="button" class="bt cheio" data-at="ativo">${ic('check')}Liberar acesso</button>`}
      ${!u.admin && html`<section class="bloco"><header><h2>Assinatura</h2><button type="button" class="bt texto" data-at="assinatura">Editar</button></header><div class="papel" style="${borda}"><div class="item">${disco('crown-simple', '#D9A21B', 'p')}<span class="meio"><b>${p?.cortesia ? 'Cortesia' : p?.plano || 'Sem plano'}</b><span class="sub">${a.por ? `Pela assinatura de ${a.por}` : p?.ate ? `Até ${curta(p.ate)}` : a.ate ? `Até ${curta(a.ate)}` : 'Sem vencimento'}</span></span>${r.cobranca && selo(NOME_SIT[a.situacao])}</div>
        ${r.planos.length > 0 && html`${r.pix === 'mp' && linhaP('pix-logo', r.aberta ? 'Pix aberto' : 'Gerar Pix', 'pix', r.aberta && din(r.aberta.valor, 'livre'), '#12A594')}${linhaP('hand-coins', 'Registrar pagamento', 'pagamento', '', '#00A96B')}`}</div></section>`}
      ${r.pagamentos.length > 0 && html`<section class="bloco"><header><h2>Pagamentos</h2></header><div class="papel" style="${borda}">${r.pagamentos.map(linhaPago)}</div></section>`}
      ${r.chamados.length > 0 && html`<section class="bloco"><header><h2>Conversas</h2></header><div class="papel" style="${borda}">${r.chamados.map((c) => html`<button type="button" class="item" data-c="${c.id}">${disco('chat-circle-dots', '#2B59C3', 'p')}<span class="meio"><b>${c.assunto}</b><span class="sub">${quando(c.mexido_em)}</span></span>${seloAndamento(c.resolvido ? 2 : c.andamento)}${ic('caret-right')}</button>`)}</div></section>`}
      ${r.sessoes.length > 0 && html`<section class="bloco"><header><h2>Aparelhos</h2></header><div class="papel" style="${borda}">${r.sessoes.map((s) => html`<div class="item aparelho">${disco(/Windows|Mac|Linux/.test(s.aparelho) ? 'monitor-play' : 'device-mobile', '#64748B', 'p')}<span class="meio"><b>${s.aparelho}</b><span class="sub"><span>${quando(s.visto_em)}</span></span><span class="marcas">${s.versao ? html`<span class="selo n ${s.versao !== r.versao && 'atraso'}">${s.versao}${s.versao !== r.versao && ', desatualizado'}</span>` : html`<span class="selo">Sem versão</span>`}<span class="selo">${s.modo === 'app' ? 'Instalado' : 'No navegador'}</span><span class="selo ${s.avisos ? 'certo' : ''}">${ic(s.avisos ? 'bell-ringing' : 'bell')}${s.avisos ? 'Notificações' : 'Sem notificações'}</span></span></span></div>`)}</div></section>`}
      ${r.falhas.length > 0 && html`<section class="bloco"><header><h2>Falhas</h2></header><div class="papel" style="${borda}">${r.falhas.map((x) => html`<button type="button" class="item" data-falha="${x.id}">${disco('bug', x.corrigida ? '#64748B' : '#D6456B', 'p')}<span class="meio"><b class="n">${x.codigo}</b><span class="sub"><span>${[x.acao || x.tela, x.vezes > 1 && `${x.vezes} vezes`].filter(Boolean).join(', ')}</span></span></span><span class="fim"><small>${quando(x.quando).split(',')[0]}</small></span>${ic('caret-right')}</button>`)}</div></section>`}
      ${!u.admin && html`<section class="bloco"><header><h2>Conta</h2></header><div class="papel" style="${borda}">${linhaP('key', 'Código para nova senha', 'codigo', '', '#6B4BD8')}${u.aparelhos > 0 && linhaP('devices', 'Desconectar aparelhos', 'desconectar', html`<span class="n" style="color:var(--tinta2)">${u.aparelhos}</span>`, '#64748B')}
        ${u.situacao === 'bloqueado' ? linhaP('check-circle', 'Reativar', 'ativo', '', '#00A96B') : linhaP('prohibit', 'Suspender', 'bloqueado', '', '#E8743B')}${linhaP('trash', 'Apagar conta', 'apagar', '', '#C8323E')}</div></section>`}</div>`);
  };
  ver(r);
  f.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-at]'), c = e.target.closest('[data-c]'), x = e.target.closest('[data-estorno]'), k = e.target.closest('[data-cob]'), u = r.usuario, reler = async () => { if (!f.saindo) ver(await pedir('usuario', { id })); };
    if (k) return abrirPix(Number(k.dataset.cob), reler, false);
    const fa = e.target.closest('[data-falha]');
    if (c) return abrirChamadoP(Number(c.dataset.c));
    if (fa) return abrirFalha(Number(fa.dataset.falha));
    try {
      if (x && await perguntar('Estornar este pagamento?', [{ nome: 'Estornar', valor: 1, cl: 'leve perigo' }])) { await pedir('pagamento_estornar', { pagamento: Number(x.dataset.estorno) }); ver(await pedir('usuario', { id })); avisar('Pagamento estornado'); }
      switch (b?.dataset.at) {
        case 'email': copiar(u.email); break;
        case 'ativo': ver(await pedir('usuario_situacao', { id, situacao: 'ativo' })); avisar('Acesso liberado'); break;
        case 'bloqueado': if (await perguntar(`Suspender ${u.nome.split(' ')[0]}?`, [{ nome: 'Suspender', valor: 1, cl: 'leve perigo' }], 'Sai de todos os aparelhos e não entra mais. Os dados ficam guardados.')) { ver(await pedir('usuario_situacao', { id, situacao: 'bloqueado' })); avisar('Conta suspensa'); } break;
        case 'desconectar': ver(await pedir('usuario_desconectar', { id })); avisar('Aparelhos desconectados'); break;
        case 'codigo': if (await perguntar('Gerar código para nova senha?', [{ nome: 'Gerar', valor: 1, cl: 'cheio' }], 'O código de recuperação anterior deixa de valer.')) { const { codigo } = await pedir('usuario_codigo', { id }); mostrarParaEnviar('Código para nova senha', codigo, `Seu código para criar uma nova senha no VJ Finanças: ${codigo}\nAbra o app e toque em "Esqueci a senha".`); } break;
        case 'apagar': if (await perguntar(`Apagar a conta de ${u.nome.split(' ')[0]}?`, [{ nome: 'Apagar para sempre', valor: 1, cl: 'leve perigo' }], u.com ? `Os dados pessoais somem e não voltam. O perfil Conjunto fica com ${u.com.split(' ')[0]}.` : 'Os dados somem e não voltam.')) { await pedir('usuario_apagar', { id }); await f.fechar(); avisar('Conta apagada'); } break;
        case 'pagamento': registrarPagamento(r, ver); break;
        case 'pix': r.aberta ? abrirPix(r.aberta.id, reler, false) : gerarPix(r, reler); break;
        case 'assinatura': editarAssinatura(r, ver); break;
      }
    } catch (y) { falhou(y); }
  });
}
const linhaPago = (p) => html`<div class="item">${disco(p.situacao === 'estornado' || p.situacao === 'recusado' ? 'arrow-counter-clockwise' : 'receipt', p.situacao === 'pago' ? '#00A96B' : p.situacao === 'conferir' ? '#D9A21B' : '#64748B', 'p')}<span class="meio"><b>${p.plano}</b><span class="sub"><span>${curta(p.data)}, ${FORMAS[p.forma]}</span></span></span><span class="fim">${din(p.valor, 'livre')}<small>${{ pago: p.ate && `até ${curta(p.ate)}`, estornado: 'Estornado', recusado: 'Recusado', conferir: 'Conferir' }[p.situacao]}</small></span>${p.cobranca ? html`<button type="button" class="redondo" data-cob="${p.cobranca}" aria-label="Abrir Pix">${ic('caret-right')}</button>` : p.situacao === 'pago' && html`<button type="button" class="redondo" data-estorno="${p.id}" aria-label="Estornar">${ic('arrow-counter-clockwise')}</button>`}</div>`;
function mostrarParaEnviar(titulo, codigo, texto) {
  const f = folha(titulo, html`<div class="forma"><div class="codigo">${codigo}</div><button type="button" class="bt cheio" data-e>${ic('share-network')}Enviar</button><button type="button" class="bt leve" data-c>${ic('copy')}Copiar</button></div>`, { classe: 'pequena' });
  $('[data-c]', f.el).onclick = () => copiar(codigo);
  $('[data-e]', f.el).onclick = () => enviarTexto(texto);
}
function enviarTexto(texto, link) {
  if (navigator.share) navigator.share(link ? { text: texto, url: link } : { text: texto }).catch(() => {});
  else open('https://wa.me/?text=' + encodeURIComponent(link ? `${texto} ${link}` : texto), '_blank', 'noopener');
}
const opPlano = (l, v, vazio) => html`<label class="campo"><span>Plano</span><select name="plano_id">${vazio && html`<option value="0">Sem plano</option>`}${l.map((p) => html`<option value="${p.id}" ${p.id === v && new Trecho('selected')}>${p.nome} (${PERIODO[p.meses].toLowerCase()})</option>`)}</select></label>`;
function registrarPagamento(r, ver) {
  const p0 = r.planos.find((p) => p.id === r.propria?.plano_id) || r.planos[0];
  const f = folha('Pagamento', html`<form class="forma"><div class="valorzao" style="--cor:var(--receita)"><span>R$</span><input name="valor" inputmode="numeric" autocomplete="off" aria-label="Valor" data-solto="1" placeholder="0,00" value="${nf.format(p0.valor / 100)}"></div>
    ${opPlano(r.planos, p0.id)}<div class="dupla"><label class="campo"><span>Forma</span><select name="forma">${Object.entries(FORMAS).map(([k, n]) => html`<option value="${k}">${n}</option>`)}</select></label>${campo('data', 'Data', { tipo: 'date', valor: hoje(), max: hoje(), required: true })}</div><button class="bt cheio" type="submit">Registrar</button></form>`, { classe: 'pequena' });
  const forma = $('form', f.el);
  ligarDinheiro(forma.elements.valor);
  forma.elements.plano_id.addEventListener('change', (e) => { const p = r.planos.find((x) => x.id === Number(e.target.value)); forma.elements.valor.value = nf.format(p.valor / 100); forma.elements.valor.dispatchEvent(new Event('input')); });
  ligarForma(forma, async (d) => { const n = await pedir('pagamento_registrar', { ...d, id: r.usuario.id, valor: lerDin(d.valor), plano_id: Number(d.plano_id) }); await f.fechar(); ver(n); avisar('Pagamento registrado'); });
}
function editarAssinatura(r, ver) {
  const p = r.propria || {};
  const f = folha('Assinatura', html`<form class="forma"><label class="marcar"><span>Cortesia</span><input type="checkbox" class="chave" name="cortesia" ${p.cortesia && new Trecho('checked')}></label><div class="abre ${!p.cortesia && 'on'}"><div>${opPlano(r.planos, p.plano_id, true)}${campo('ate', 'Vale até', { tipo: 'date', valor: p.ate || '' })}</div></div><button class="bt cheio" type="submit">Salvar</button></form>`, { classe: 'pequena' });
  $('[name=cortesia]', f.el).addEventListener('change', (e) => $('.abre', f.el).classList.toggle('on', !e.target.checked));
  ligarForma($('form', f.el), async (d) => { const n = await pedir('assinatura_salvar', { ...d, id: r.usuario.id, plano_id: Number(d.plano_id) }); await f.fechar(); ver(n); avisar('Salvo'); });
}
async function abrirConvites() {
  let r;
  try { r = await pedir('convites'); } catch (e) { return falhou(e); }
  const f = folha('Convidar', '');
  const ver = () => por($('.rolagem', f.el), html`<form class="forma">${campo('nota', 'Nome', { maxlength: 80, autocomplete: 'off' })}<label class="marcar"><span>Cortesia</span><input type="checkbox" class="chave" name="cortesia"></label><button class="bt cheio" type="submit">${ic('link')}Criar link</button></form>
    ${r.convites.length > 0 && html`<section class="bloco" style="margin-top:24px"><header><h2>Links abertos</h2></header><div class="papel" style="${borda}">${r.convites.map((c) => html`<div class="item">${disco('link', '#00A96B', 'p')}<span class="meio"><b>${c.nota || 'Sem nome'}</b><span class="sub"><span class="fixo">Até ${curta(c.expira.slice(0, 10))}</span>${c.cortesia && html`<span class="selo">Cortesia</span>`}</span></span><button type="button" class="redondo" data-env="${c.id}" aria-label="Enviar">${ic('share-network')}</button><button type="button" class="redondo" data-copia="${c.id}" aria-label="Copiar">${ic('copy')}</button><button type="button" class="redondo" data-x="${c.id}" aria-label="Cancelar">${ic('trash')}</button></div>`)}</div></section>`}`);
  const ligar = () => { ver(); ligarForma($('form', f.el), async (d) => { r = await pedir('convite_criar', d); ligar(); avisar('Link criado'); }); };
  ligar();
  f.el.addEventListener('click', async (e) => {
    const x = e.target.closest('[data-x]'), c = e.target.closest('[data-copia]'), v = e.target.closest('[data-env]'), de = (b, k) => r.convites.find((i) => i.id === Number(b.dataset[k]));
    if (c) copiar(de(c, 'copia').link);
    if (v) enviarTexto('Seu acesso ao VJ Finanças:', de(v, 'env').link);
    if (x) try { r = await pedir('convite_apagar', { id: Number(x.dataset.x) }); ligar(); } catch (y) { falhou(y); }
  });
}

/* ---------- suporte ---------- */
let verResolvidas = false;
P.suporte = (el) => carregar(el, 'suporte', { resolvidos: verResolvidas }, (r) => {
  por(el, html`${topoP('Suporte')}<div class="pagina estreita">${seg('res', [['', 'Abertas'], ['1', 'Resolvidas']], verResolvidas ? '1' : '')}
    ${r.falhas > 0 && !verResolvidas && html`<a class="papel item so-estreito" href="#/falhas">${disco('bug', '#D6456B', 'p')}<span class="meio"><b>Falhas</b></span><span class="selo ${r.fila.falhas > 0 && 'atraso'}">${r.falhas}</span>${ic('caret-right')}</a>`}
    ${r.chamados.length ? html`<div class="papel">${r.chamados.map((c) => html`<button type="button" class="item ${c.novo && 'nova'}" data-c="${c.id}">${pessoaP(c, 'm')}<span class="meio"><b>${c.nome}</b><span class="sub"><span>${c.ultima}</span></span></span><span class="fim"><small>${quando(c.mexido_em).split(',')[0]}</small><span class="selo ${c.novo ? 'cheio' : c.andamento ? 'estado fechada' : ''}">${!c.novo && c.andamento ? 'Em análise' : c.assunto}</span></span></button>`)}</div>` : html`<div class="papel vazio">${ic('check-circle-cheio', 'tudo-certo')}<span>Nenhuma conversa</span></div>`}</div>`);
  ligarSeg($('.seg', el), (v) => { verResolvidas = v === '1'; P.suporte(el); });
  el.onclick = (e) => { const c = e.target.closest('[data-c]'); if (c) abrirChamadoP(Number(c.dataset.c)); };
});
async function abrirChamadoP(id) {
  let r, aberto = false;
  try { r = await pedir('suporte_ver', { id }); } catch (e) { return falhou(e); }
  const c = r.chamado, dado = (n, v) => v && html`<div><dt>${n}</dt><dd>${v}</dd></div>`;
  const f = abrirConversa({ titulo: c.nome, r, meu: true, enviar: (m) => pedir('suporte_responder', { id, ...m }), ler: () => pedir('suporte_ver', { id, quieto: 1 }), prontas: abrirRespostas, aoFechar: () => VJ.atualizar(),
    topo: (x) => {
      pontos(x.fila);
      const k = x.chamado, s = k.situacao || { versao: k.versao, navegador: k.aparelho };
      return html`${seg('andamento', [['0', 'Aberta'], ['1', 'Em análise'], ['2', 'Resolvida']], String(k.andamento))}
        <div class="sobre-chamado">${k.codigo ? html`<button type="button" class="selo atraso toca" data-falha>${ic('bug')}${k.codigo}</button>` : html`<span class="selo">${k.assunto}</span>`}${k.corrigido && html`<span class="selo certo n">${ic('check')}${k.corrigido}</span>`}<button type="button" class="selo toca" data-ficha>${ic('user')}Ficha</button><button type="button" class="selo toca" data-situacao aria-expanded="${String(aberto)}">${ic('device-mobile')}Situação${ic('caret-down')}</button></div>
        <dl class="dados-pix situacao" ${!aberto && new Trecho('hidden')}>${dado('Tela', s.tela)}${dado('Ação', s.acao)}${dado('Quando', s.quando && quando(s.quando))}${dado('Versão', s.versao)}${dado('Aparelho', s.navegador)}${dado('Aplicativo', s.instalado === undefined ? '' : s.instalado ? 'Instalado' : 'No navegador')}${dado('Notificações', s.avisos === undefined ? '' : s.avisos ? 'Ligadas' : 'Desligadas')}</dl>`;
    },
    aoTopo: (el, ver) => ligarSeg($('.seg', el), async (v) => { try { ver(await pedir('suporte_andamento', { id, andamento: Number(v) })); if (v === '2') avisarOutroLado(); } catch (y) { falhou(y); } }) });
  $('.topo-conversa', f.el).addEventListener('click', (e) => {
    if (e.target.closest('[data-falha]')) return abrirFalha(c.falha_id);
    if (e.target.closest('[data-ficha]')) return abrirUsuario(c.usuario_id);
    const s = e.target.closest('[data-situacao]');
    if (s) { aberto = !aberto; s.setAttribute('aria-expanded', aberto); $('.situacao', f.el).hidden = !aberto; }
  });
}
/** Respostas prontas: um toque põe no campo; a lista é de quem administra. */
async function abrirRespostas(usar) {
  let l, edita = false;
  try { l = (await pedir('suporte_respostas')).lista; } catch (e) { return falhou(e); }
  const f = folha('Respostas prontas', '', { classe: 'pequena' });
  const ver = () => por($('.rolagem', f.el), html`<div class="forma">${l.length > 0 && html`<div class="papel" style="${borda}">${l.map((t, i) => html`<div class="item resposta"><button type="button" class="meio" data-usar="${i}">${t}</button>${edita && html`<button type="button" class="redondo" data-tira="${i}" aria-label="Apagar">${ic('trash')}</button>`}</div>`)}</div>`}
    ${edita ? html`<form class="forma"><label class="campo"><span>Nova resposta</span><textarea name="texto" rows="3" maxlength="600" required></textarea></label><button class="bt cheio" type="submit">Adicionar</button></form>` : html`<button type="button" class="bt texto" data-edita style="justify-self:center">Editar</button>`}</div>`);
  ver();
  const gravar = async (n) => { l = (await pedir('suporte_respostas', { lista: n })).lista; ver(); };
  f.el.addEventListener('click', async (e) => {
    const u = e.target.closest('[data-usar]'), t = e.target.closest('[data-tira]');
    if (e.target.closest('[data-edita]')) { edita = true; ver(); }
    if (t) try { await gravar(l.filter((_, i) => i !== Number(t.dataset.tira))); } catch (y) { falhou(y); }
    if (u && !edita) { const x = l[u.dataset.usar]; await f.fechar(); usar(x); }
  });
  f.el.addEventListener('submit', async (e) => { e.preventDefault(); const x = e.target.elements.texto.value.trim(); if (x) try { await gravar([...l, x]); } catch (y) { falhou(y); } });
}

/* ---------- falhas ---------- */
let verCorrigidas = false;
const ORIGEM = { servidor: 'Servidor', aparelho: 'Aparelho' };
const vezes = (f) => `${f.vezes} ${f.vezes > 1 ? 'vezes' : 'vez'}`, gente = (f) => f.pessoas ? `${f.pessoas} ${f.pessoas > 1 ? 'pessoas' : 'pessoa'}` : 'Fora da conta';
const seloFalha = (f) => f.corrigida ? html`<span class="selo certo n">${ic('check')}${f.corrigida}</span>` : f.voltou ? html`<span class="selo atraso">Voltou</span>` : !f.vista ? html`<span class="selo cheio">Nova</span>` : '';
P.falhas = (el) => carregar(el, 'falhas', { corrigidas: verCorrigidas }, (r) => {
  por(el, html`${topoP('Falhas')}<div class="pagina estreita larga">${seg('cor', [['', `Abertas (${r.abertas})`], ['1', `Corrigidas (${r.corrigidas})`]], verCorrigidas ? '1' : '')}
    ${r.falhas.length ? html`<div class="papel lista-falhas">${r.falhas.map((f) => html`<button type="button" class="item" data-f="${f.id}">${disco('bug', f.corrigida ? '#64748B' : '#D6456B', 'p')}<span class="meio"><b>${f.acao || f.tela || ORIGEM[f.origem]}</b><span class="sub"><span><span class="n">${f.codigo}</span>, ${vezes(f)}, ${gente(f).toLowerCase()}</span></span></span><span class="so-largo tecnico">${f.texto}</span><span class="fim"><small>${quando(f.ultima)}</small>${seloFalha(f)}</span></button>`)}</div>`
    : html`<div class="papel vazio">${ic('check-circle-cheio', 'tudo-certo')}<span>Nenhuma falha</span></div>`}
    ${r.registro.length > 0 && !verCorrigidas && html`<div class="papel">${linhaP('file-text', 'Registro do servidor', 'registro', html`<span class="selo">${r.registro.length}</span>`, '#64748B')}</div>`}</div>`);
  ligarSeg($('.seg', el), (v) => { verCorrigidas = v === '1'; P.falhas(el); });
  el.onclick = (e) => { const f = e.target.closest('[data-f]'); if (f) abrirFalha(Number(f.dataset.f)); if (e.target.closest('[data-at=registro]')) abrirRegistro(r); };
});
async function abrirFalha(id) {
  let r;
  try { r = await pedir('falha', { id }); } catch (e) { return falhou(e); }
  const f = folha('Falha', '', { aoFechar: () => VJ.atualizar() });
  const dia = (s) => quando(s);
  const ver = (n) => {
    r = n;
    const x = r.falha;
    pontos(r.fila);
    por($('.rolagem', f.el), html`<div class="forma" style="gap:20px"><div class="ficha-falha"><h2 class="n">${x.codigo}</h2>${seloFalha({ ...x, vista: 1 })}<span class="selo">${ORIGEM[x.origem]}</span></div>
      <pre class="tecnico">${x.texto}${x.onde && `\n${x.onde}`}</pre>
      <dl class="dados-pix"><div><dt>Aconteceu</dt><dd>${vezes(x)}, ${gente(x).toLowerCase()}</dd></div><div><dt>Primeira</dt><dd>${dia(x.primeira)}</dd></div><div><dt>Última</dt><dd>${dia(x.ultima)}</dd></div>${x.versao && html`<div><dt>Versão</dt><dd class="n">${x.versao}</dd></div>`}</dl>
      <div class="dupla"><button type="button" class="bt leve" data-copiar>${ic('copy')}Copiar</button>${x.corrigida ? html`<button type="button" class="bt leve" data-reabrir>${ic('arrow-counter-clockwise')}Reabrir</button>` : html`<button type="button" class="bt cheio" data-corrigir>${ic('check')}Corrigida</button>`}</div>
      ${r.chamados.length > 0 && html`<section class="bloco"><header><h2>Conversas</h2></header><div class="papel" style="${borda}">${r.chamados.map((c) => html`<button type="button" class="item" data-c="${c.id}">${pessoaP(c)}<span class="meio"><b>${c.nome}</b><span class="sub">${quando(c.mexido_em)}</span></span>${seloAndamento(c.resolvido ? 2 : c.andamento)}${ic('caret-right')}</button>`)}</div></section>`}
      ${r.casos.length > 0 && html`<section class="bloco"><header><h2>Últimos casos</h2></header><div class="papel" style="${borda}">${r.casos.map((c) => { const m = html`${pessoaP({ nome: c.nome || '?', cor: c.cor })}<span class="meio"><b>${c.nome || 'Fora da conta'}</b><span class="sub"><span>${[c.tela, c.acao !== c.tela && c.acao].filter(Boolean).join(', ')}</span></span><span class="marcas"><span class="selo n">${c.versao || '?'}</span><span class="selo">${c.navegador}</span>${c.instalado && html`<span class="selo">Instalado</span>`}</span></span><span class="fim"><small>${quando(c.quando)}</small></span>`; return c.usuario_id ? html`<button type="button" class="item aparelho" data-u="${c.usuario_id}">${m}</button>` : html`<div class="item aparelho">${m}</div>`; })}</div></section>`}
      <button type="button" class="bt texto" style="justify-self:center;color:var(--despesa)" data-apagar>Apagar</button></div>`);
  };
  ver(r);
  f.el.addEventListener('click', async (e) => {
    const x = r.falha, c = e.target.closest('[data-c]'), u = e.target.closest('[data-u]'), re = e.target.closest('[data-reabrir]');
    if (c) return abrirChamadoP(Number(c.dataset.c));
    if (u) return abrirUsuario(Number(u.dataset.u));
    if (e.target.closest('[data-copiar]')) copiar(`${x.codigo} (${x.origem}), VJ Finanças ${r.versao}, PHP ${r.php}\n${x.texto}\n${x.onde}\n${vezes(x)}, ${gente(x).toLowerCase()}, última em ${x.ultima}\n` + r.casos.slice(0, 5).map((k) => [k.quando, k.tela, k.acao, k.versao, k.navegador, k.instalado ? 'instalado' : ''].filter(Boolean).join(', ')).join('\n'));
    if (re) comBotao(re, async () => ver(await pedir('falha_corrigir', { id, reabrir: 1 })));
    if (e.target.closest('[data-corrigir]')) {
      const g = folha('Corrigida', html`<form class="forma">${campo('versao', 'Na versão', { valor: r.versao, required: true, inputmode: 'decimal', autocomplete: 'off', maxlength: 11 })}<button class="bt cheio" type="submit">Salvar</button></form>`, { classe: 'pequena' });
      ligarForma($('form', g.el), async (d) => { const n = r.chamados.filter((k) => !k.resolvido).length; ver(await pedir('falha_corrigir', { id, ...d })); await g.fechar(); avisar(n ? `${n > 1 ? `${n} pessoas avisadas` : 'Pessoa avisada'}` : 'Salvo'); if (n) avisarOutroLado(); });
    }
    if (e.target.closest('[data-apagar]') && await perguntar(`Apagar ${x.codigo}?`, [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }])) try { await pedir('falha_apagar', { id }); await f.fechar(); } catch (y) { falhou(y); }
  });
}
/** O que ficou só no arquivo, porque o banco não respondia na hora. */
function abrirRegistro(r) {
  const f = folha('Registro do servidor', html`<div class="forma"><div class="papel" style="${borda}">${r.registro.map((x) => html`<div class="item reg">${disco('warning-circle', '#D6456B', 'p')}<span class="meio"><span class="alvo">${x.texto}</span><span class="sub"><span>${quando(x.quando)}</span>${x.vezes > 1 && html`<span>${x.vezes} vezes</span>`}</span></span></div>`)}</div>
    <div class="dupla"><button type="button" class="bt cheio" data-c>${ic('copy')}Copiar</button><button type="button" class="bt leve" data-l>${ic('trash')}Limpar</button></div></div>`, { aoFechar: () => VJ.atualizar() });
  f.el.addEventListener('click', (e) => {
    const l = e.target.closest('[data-l]');
    if (e.target.closest('[data-c]')) copiar(`VJ Finanças ${r.versao}, PHP ${r.php}\n` + r.registro.map((x) => `${x.quando} ${x.texto}${x.vezes > 1 ? ` (${x.vezes} vezes)` : ''}`).join('\n'));
    if (l) comBotao(l, async () => { await pedir('falhas', { limpar_registro: true }); await f.fechar(); });
  });
}

/* ---------- assinaturas ---------- */
P.assinaturas = (el) => carregar(el, 'assinaturas', {}, (r) => {
  const ativos = r.planos.filter((p) => !p.arquivado), arq = r.planos.filter((p) => p.arquivado);
  por(el, html`${topoP('Assinaturas', html`<div class="trio"><div><small>Pagantes</small><span class="n">${r.ativas}</span></div><div class="g"><small>Recebido no mês</small>${contador(r.mes, 'livre')}</div><div><small>Cortesias</small><span class="n">${r.cortesias}</span></div></div>`)}
    <div class="pagina duas"><div class="folga"><div class="papel"><label class="item" style="cursor:pointer">${disco('crown-simple', '#D9A21B', 'p')}<span class="meio"><b>Cobrar assinatura</b></span><input type="checkbox" class="chave" data-cobrar ${r.cobranca && new Trecho('checked')}></label>${linhaP('pix-logo', 'Pix', 'pix', r.pix ? html`<span style="color:var(--tinta2)">${r.pix === 'mp' ? 'Automático' : 'Chave'}</span>` : html`<span class="selo atraso">Falta</span>`, '#12A594')}</div>
      ${r.conferir.length > 0 && html`<section class="bloco"><header><h2>Conferir no banco</h2></header><div class="papel">${r.conferir.map(linhaConferir)}</div></section>`}
      <section class="bloco"><header><h2>Planos</h2><button type="button" class="bt texto" data-plano="0">${ic('plus')}Novo</button></header>${ativos.length ? html`<div class="papel">${ativos.map((p) => html`<button type="button" class="item" data-plano="${p.id}">${disco('crown-simple', '#6B4BD8', 'p')}<span class="meio"><b>${p.nome}</b><span class="sub">${PERIODO[p.meses]}</span></span><span class="fim">${din(p.valor, 'livre')}</span></button>`)}</div>` : html`<div class="papel vazio"><button type="button" class="bt cheio" data-plano="0">${ic('plus')}Criar plano</button></div>`}
        ${arq.length > 0 && html`<div class="papel" style="margin-top:12px;opacity:.75">${arq.map((p) => html`<div class="item">${disco('archive', '#64748B', 'p')}<span class="meio"><b>${p.nome}</b></span><button type="button" class="bt texto" data-reativar="${p.id}">Reativar</button></div>`)}</div>`}</section></div>
    <div class="folga"><section class="bloco"><header><h2>Pagamentos</h2></header>${r.pagamentos.length ? html`<div class="papel">${r.pagamentos.map((p) => html`<button type="button" class="item" ${p.cor ? new Trecho(`data-u="${p.usuario_id}"`) : ''}>${pessoaP(p)}<span class="meio"><b>${p.nome}</b><span class="sub"><span>${p.plano}, ${FORMAS[p.forma]}</span></span></span><span class="fim ${p.situacao === 'estornado' && 'riscado'}">${din(p.valor, 'livre')}<small>${p.situacao === 'estornado' ? 'Estornado' : curta(p.data)}</small></span></button>`)}</div>` : html`<div class="papel vazio">Nenhum pagamento</div>`}</section></div></div>`);
  $('[data-cobrar]', el).addEventListener('change', async (e) => {
    const c = e.target, liga = c.checked;
    try {
      if (!await perguntar(liga ? 'Ligar a cobrança?' : 'Desligar a cobrança?', [{ nome: liga ? 'Ligar' : 'Desligar', valor: 1, cl: 'cheio' }], liga ? 'Quem já usa ganha o período de teste a partir de hoje.' : 'Todos usam sem pagar.')) { c.checked = !liga; return; }
      await pedir('cobranca', { ligada: liga }); avisar(liga ? 'Cobrança ligada' : 'Cobrança desligada'); VJ.atualizar();
    } catch (x) { c.checked = !liga; falhou(x); }
  });
  el.onclick = (e) => {
    const p = e.target.closest('[data-plano]'), v = e.target.closest('[data-reativar]'), u = e.target.closest('[data-u]');
    if (p) editarPlano(r.planos.find((x) => x.id === Number(p.dataset.plano)));
    if (v) comBotao(v, async () => { await pedir('plano_arquivar', { id: Number(v.dataset.reativar), arquivado: false }); VJ.atualizar(); });
    if (e.target.closest('[data-at=pix]')) location.hash = '#/pix';
    if (u && !e.target.closest('[data-pix]')) abrirUsuario(Number(u.dataset.u));
    resolverPix(e);
  };
});
function editarPlano(p) {
  let meses = p?.meses || 1;
  const f = folha(p ? 'Plano' : 'Novo plano', html`<form class="forma"><div class="valorzao" style="--cor:var(--receita)"><span>R$</span><input name="valor" inputmode="numeric" autocomplete="off" aria-label="Valor" data-solto="1" placeholder="0,00" value="${p ? nf.format(p.valor / 100) : ''}"></div>${campo('nome', 'Nome', { valor: p?.nome || '', required: true, maxlength: 40 })}
    <div><span class="rotulo">Período</span>${seg('meses', [['1', 'Mês'], ['3', '3 meses'], ['6', '6 meses'], ['12', 'Ano']], String(meses))}</div><button class="bt cheio" type="submit">Salvar</button>${p && html`<button type="button" class="bt texto perigo" data-arq style="justify-self:center">${ic('archive')}Arquivar</button>`}</form>`, { classe: 'pequena' });
  const forma = $('form', f.el);
  ligarDinheiro(forma.elements.valor);
  ligarSeg($('.seg', forma), (v) => { meses = Number(v); });
  ligarForma(forma, async (d) => { await pedir('plano_salvar', { ...d, id: p?.id || 0, valor: lerDin(d.valor), meses }); await f.fechar(); avisar('Plano salvo'); VJ.atualizar(); });
  $('[data-arq]', f.el)?.addEventListener('click', (e) => comBotao(e.currentTarget, async () => { await pedir('plano_arquivar', { id: p.id, arquivado: true }); await f.fechar(); VJ.atualizar(); }));
}
async function editarPix(depois) {
  let r;
  try { r = (await pedir('regras')).regras.pix; } catch (e) { return falhou(e); }
  const f = folha('Chave Pix', html`<form class="forma"><label class="campo"><span>Tipo</span><select name="pix_tipo">${[['celular', 'Celular'], ['email', 'E-mail'], ['documento', 'CPF ou CNPJ'], ['aleatoria', 'Aleatória']].map(([k, n]) => html`<option value="${k}" ${k === (r.tipo || 'aleatoria') && new Trecho('selected')}>${n}</option>`)}</select></label>
    ${campo('pix_chave', 'Chave', { valor: r.chave, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: 77 })}${campo('pix_nome', 'Nome de quem recebe', { valor: r.nome, maxlength: 25, autocomplete: 'off' })}${campo('pix_cidade', 'Cidade', { valor: r.cidade, maxlength: 15, autocomplete: 'off' })}<button class="bt cheio" type="submit">Salvar</button></form>`, { classe: 'pequena' });
  ligarForma($('form', f.el), async (d) => { await pedir('pix_salvar', d); await f.fechar(); avisar('Chave salva'); depois?.(); VJ.atualizar(); });
}

/* ---------- Pix ---------- */
const SIT_PIX = { aguardando: ['Aguardando', 'aberta'], pago: ['Pago', 'paga'], vencido: ['Vencido', ''], cancelado: ['Cancelado', ''], recusado: ['Recusado', 'atrasada'], devolvido: ['Devolvido', 'fechada'] };
const VALIDADES = { 30: '30 minutos', 60: '1 hora', 360: '6 horas', 1440: '24 horas' };
const xFiltro = { filtro: 'todos', q: '', ate: 30 };
P.pix = (el, mudou) => {
  if (mudou) {
    por(el, html`<div class="topo-pix"></div><div class="pagina duas pag-pix"><div class="aviso-pix"></div><div class="folga conf-pix"></div><div class="folga"><section class="bloco"><header><h2>Cobranças</h2><button type="button" class="bt texto" data-at="varrer">${ic('arrows-clockwise')}Conferir</button></header>
      <div class="linha-busca"><label class="busca">${ic('magnifying-glass')}<input type="search" placeholder="Buscar" aria-label="Buscar cobrança" value="${xFiltro.q}"></label></div><div class="filtros"></div><div class="lista-pix"></div></section></div></div>`);
    let t;
    $('.busca input', el).addEventListener('input', (e) => { xFiltro.q = e.target.value; xFiltro.ate = 30; clearTimeout(t); t = setTimeout(() => P.pix(el, false), 260); });
  }
  return carregar(el, 'pix', xFiltro, (r) => verPix(el, r));
};
function verPix(el, r) {
  if (!$('.lista-pix', el)) return;
  const c = r.contagem;
  por($('.topo-pix', el), topoP('Pix', html`<div class="trio"><div><small>Hoje</small>${din(r.hoje, 'livre')}</div><div class="g"><small>Recebido no mês</small>${din(r.mes, 'livre')}</div><div><small>Aguardando</small>${din(r.espera, 'livre')}</div></div>`));
  por($('.aviso-pix', el), r.erro && html`<div class="recado mau">${ic('warning-circle')}<span><b>${r.erro.texto}</b><small>${quando(r.erro.quando)}</small></span></div>`);
  $('.pag-pix', el).classList.toggle('ligada', !!r.conta);
  por($('.conf-pix', el), html`<section class="bloco"><header><h2>Mercado Pago</h2>${r.conta && html`<span class="selo estado ${!r.conta.abre || r.erro ? 'atrasada' : r.conta.teste ? 'fechada' : 'paga'}">${!r.conta.abre ? 'Conectar de novo' : r.erro ? 'Com problema' : r.conta.teste ? 'Teste' : 'Conectado'}</span>`}</header>
      ${r.conta ? html`<div class="papel"><div class="item">${disco('pix-logo', '#12A594', 'p')}<span class="meio"><b>${r.conta.nome}</b><span class="sub"><span>Conta ${r.conta.numero}</span></span></span></div>${linhaP('plugs-connected', 'Testar conexão', 'testar', '', '#00A96B')}${linhaP('key', 'Trocar chave de acesso', 'conectar', '', '#6B4BD8')}${linhaP('link-break', 'Desconectar', 'desconectar', '', '#C8323E')}</div>`
    : html`<div class="papel vazio">${disco('pix-logo', '#12A594')}<button type="button" class="bt cheio" data-at="conectar">Conectar</button></div>`}</section>
    <section class="bloco"><header><h2>Recebimento</h2></header><div class="papel pad forma">${r.conta && r.chave && seg('modo', [['mp', 'Automático'], ['chave', 'Chave Pix']], r.modo)}
      ${r.conta && html`<label class="campo"><span>Validade do Pix</span><select data-validade>${Object.entries(VALIDADES).map(([k, n]) => html`<option value="${k}" ${Number(k) === r.validade && new Trecho('selected')}>${n}</option>`)}</select></label>`}
      <button type="button" class="bt leve" data-at="chave">${ic('key')}${r.chave ? 'Trocar chave Pix' : 'Usar chave Pix'}</button></div></section>`);
  if ($('.conf-pix .seg', el)) ligarSeg($('.conf-pix .seg', el), (v) => opcoesPix(el, { modo: v }));
  $('[data-validade]', el)?.addEventListener('change', (e) => opcoesPix(el, { validade: Number(e.target.value) }));
  por($('.filtros', el), [['todos', 'Todas'], ['aguardando', 'Aguardando'], ['pago', 'Pagas'], ['fora', 'Não pagas'], ['devolvido', 'Devolvidas']].filter(([k]) => k === 'todos' || c[k] || xFiltro.filtro === k).map(([k, n]) => html`<button type="button" class="chip" data-f="${k}" aria-pressed="${xFiltro.filtro === k}">${n} <span class="n">${c[k]}</span></button>`));
  por($('.lista-pix', el), r.lista.length ? html`<div class="papel">${r.lista.map((p) => html`<button type="button" class="item" data-cob="${p.id}">${pessoaP(p)}<span class="meio"><b>${p.nome}</b><span class="sub"><span>${p.plano}, ${quando(p.quando).toLowerCase()}</span></span></span><span class="fim ${p.situacao === 'devolvido' && 'riscado'}">${din(p.valor, 'livre')}${selo(SIT_PIX[p.situacao])}</span></button>`)}</div>
    ${r.total > r.lista.length && html`<button type="button" class="bt leve largo" data-mais-x style="margin-top:14px">Mostrar mais</button>`}` : html`<div class="papel vazio">Nenhuma cobrança</div>`);
  el.onclick = async (e) => {
    const b = e.target.closest('[data-at]'), f = e.target.closest('[data-f]'), k = e.target.closest('[data-cob]');
    if (f) { xFiltro.filtro = f.dataset.f; xFiltro.ate = 30; P.pix(el, false); }
    if (k) abrirPix(Number(k.dataset.cob), () => P.pix(el, false));
    if (e.target.closest('[data-mais-x]')) { xFiltro.ate += 60; P.pix(el, false); }
    switch (b?.dataset.at) {
      case 'varrer': comBotao(b, async () => { const n = (await pedir('pix_varrer')).mudou; await P.pix(el, false); avisar(n ? `${n} ${n > 1 ? 'cobranças mudaram' : 'cobrança mudou'}` : 'Tudo conferido'); }); break;
      case 'testar': comBotao(b, async () => { try { verPix(el, await pedir('pix_testar', xFiltro)); avisar('Conexão funcionando'); } catch (x) { P.pix(el, false); throw x; } }); break;
      case 'conectar': conectarPix(el); break;
      case 'chave': editarPix(); break;
      case 'desconectar': if (await perguntar('Desconectar o Mercado Pago?', [{ nome: 'Desconectar', valor: 1, cl: 'leve perigo' }], 'Os Pix em aberto são cancelados.')) try { verPix(el, await pedir('pix_desconectar', xFiltro)); avisar('Desconectado'); } catch (x) { falhou(x); }
    }
  };
}
async function opcoesPix(el, d) { try { verPix(el, await pedir('pix_opcoes', { ...xFiltro, ...d })); avisar('Salvo'); } catch (e) { falhou(e); P.pix(el, false); } }
function conectarPix(el) {
  const f = folha('Mercado Pago', html`<form class="forma"><a class="bt leve" href="https://www.mercadopago.com.br/developers/panel/app" target="_blank" rel="noopener noreferrer">${ic('arrow-square-out')}Abrir Suas integrações</a>
    ${campo('token', 'Access Token de produção', { tipo: 'password', olho: true, required: true, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: 300, placeholder: 'APP_USR-' })}<button class="bt cheio" type="submit">Conectar</button></form>`, { classe: 'pequena' });
  ligarForma($('form', f.el), async (d) => { const r = await pedir('pix_conectar', { ...xFiltro, token: d.token }); await f.fechar(); verPix(el, r); avisar('Mercado Pago conectado'); });
}
/** Uma cobrança: situação, código para enviar, cancelar ou devolver. */
async function abrirPix(cobranca, depois, usuario = true) {
  let r;
  try { r = (await pedir('pix_ver', { cobranca })).pix; } catch (e) { return falhou(e); }
  let mexido = false;
  const f = folha('Pix', '', { classe: 'pequena', aoFechar: () => { if (mexido) depois?.(); } });
  const linha = (n, v) => v && html`<div><dt>${n}</dt><dd>${v}</dd></div>`;
  const ver = () => {
    const viva = r.situacao === 'aguardando';
    por($('.rolagem', f.el), html`<div class="forma" style="gap:18px"><div class="ficha">${selo(SIT_PIX[r.situacao])}<h2 style="font-size:32px">${din(r.valor, 'livre')}</h2><b>${r.nome}</b></div>
      ${viva && r.codigo && html`<div class="pagar-pix"><div class="qr">${qrDe(r.codigo)}</div><div class="dupla" style="width:100%"><button type="button" class="bt cheio" data-x="enviar">${ic('share-network')}Enviar</button><button type="button" class="bt leve" data-x="copiar">${ic('copy')}Copiar</button></div></div>`}
      <dl class="dados-pix">${linha('Plano', r.plano)}${linha('Gerado', quando(r.criado_em))}${viva && linha('Vence', quando(r.expira_em))}${linha('Pago', r.pago_em && quando(r.pago_em))}${linha('Caiu na conta', r.liquido > 0 && din(r.liquido, 'livre'))}${linha('Período', r.ate && r.situacao === 'pago' && `${curta(r.de)} a ${curta(r.ate)}`)}${linha('Devolvido', r.devolvido_em && quando(r.devolvido_em))}${linha('Operação', r.numero && html`<button type="button" class="bt texto" data-x="numero">${r.numero}${ic('copy')}</button>`)}</dl>
      ${(viva || r.situacao === 'pago') && html`<button type="button" class="bt leve" data-x="conferir">${ic('arrows-clockwise')}Conferir agora</button>`}
      ${usuario && r.cor && html`<button type="button" class="bt leve" data-x="usuario">${ic('user')}Abrir usuário</button>`}
      ${viva && html`<button type="button" class="bt texto perigo" data-x="cancelar" style="justify-self:center">Cancelar Pix</button>`}${r.situacao === 'pago' && html`<button type="button" class="bt texto perigo" data-x="devolver" style="justify-self:center">${ic('arrow-counter-clockwise')}Devolver dinheiro</button>`}</div>`);
  };
  ver();
  f.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-x]');
    if (!b) return;
    const fazer = (rota, frase) => comBotao(b, async () => { const antes = r.situacao; r = (await pedir(rota, { cobranca })).pix; mexido ||= r.situacao !== antes; ver(); avisar(typeof frase === 'function' ? frase(antes) : frase); });
    switch (b.dataset.x) {
      case 'copiar': copiar(r.codigo); break;
      case 'numero': copiar(r.numero); break;
      case 'enviar': enviarTexto(`VJ Finanças, ${r.plano}: R$ ${num(r.valor)}\nPix copia e cola:\n\n${r.codigo}`); break;
      case 'conferir': fazer('pix_conferir', (antes) => r.situacao !== antes ? `Agora: ${SIT_PIX[r.situacao][0].toLowerCase()}` : r.situacao === 'pago' ? 'Pagamento certo' : 'Ainda não caiu'); break;
      case 'cancelar': if (await perguntar('Cancelar este Pix?', [{ nome: 'Cancelar Pix', valor: 1, cl: 'leve perigo' }])) fazer('pix_cancelar', () => r.situacao === 'pago' ? 'Já estava pago' : 'Pix cancelado'); break;
      case 'devolver': if (await perguntar(`Devolver R$ ${num(r.valor)}?`, [{ nome: 'Devolver', valor: 1, cl: 'leve perigo' }], `O dinheiro volta para quem pagou${r.ate ? ' e a assinatura perde este período' : ''}.`)) fazer('pix_devolver', 'Dinheiro devolvido'); break;
      case 'usuario': await f.fechar(); if (!pilha.length) abrirUsuario(r.usuario_id); break;
    }
  });
}
const qrDe = (t) => { const q = qrcode(0, 'M'); q.addData(t); q.make(); return new Trecho(q.createSvgTag({ scalable: true, margin: 0 })); };
function gerarPix(r, depois) {
  const p0 = r.planos.find((p) => p.id === r.propria?.plano_id) || r.planos[0];
  const f = folha('Gerar Pix', html`<form class="forma">${opPlano(r.planos, p0.id)}<div class="valor-plano">${din(p0.valor, 'livre')}</div><button class="bt cheio" type="submit">Gerar</button></form>`, { classe: 'pequena' });
  $('select', f.el).addEventListener('change', (e) => por($('.valor-plano', f.el), din(r.planos.find((x) => x.id === Number(e.target.value)).valor, 'livre')));
  ligarForma($('form', f.el), async (d) => { const x = (await pedir('pix_gerar', { id: r.usuario.id, plano_id: Number(d.plano_id) })).pix; await f.fechar(); depois(); abrirPix(x.id, depois, false); });
}
function editarResponsavel(r) {
  const f = folha('Responsável', html`<form class="forma">${campo('responsavel', 'Nome completo', { valor: r.responsavel, maxlength: 80, autocomplete: 'name' })}${campo('documento', 'CPF ou CNPJ', { valor: r.documento, inputmode: 'numeric', maxlength: 18, autocomplete: 'off' })}${campo('endereco', 'Endereço', { valor: r.endereco, maxlength: 160, autocomplete: 'street-address' })}${campo('email_contato', 'E-mail de contato', { tipo: 'email', valor: r.email_contato, maxlength: 160, autocomplete: 'email' })}
    <p style="font-weight:500;color:var(--tinta2)">Aparece para todos nos termos.</p><button class="bt cheio" type="submit">Salvar</button></form>`, { classe: 'pequena' });
  ligarForma($('form', f.el), async (d) => { await pedir('regras_salvar', d); await f.fechar(); avisar('Salvo'); VJ.atualizar(); });
}

/* ---------- sistema ---------- */
P.sistema = async (el, mudou) => {
  let g, s, av;
  try { [g, s, av] = await Promise.all([pedir('regras'), pedir('seguranca'), pedir('avisos_opcoes')]); } catch (e) { return falhou(e); }
  if (VJ.tela !== 'sistema') return;
  const r = g.regras;
  let l = s.registro;
  const linhaReg = (x) => { const mau = /recusada/i.test(x.acao); return html`<div class="item reg">${disco(mau ? 'warning-circle' : 'clock', mau ? '#D6456B' : '#64748B', 'p')}<span class="meio"><b>${x.acao}</b>${x.alvo && html`<span class="alvo">${x.alvo}</span>`}<span class="sub"><span>${quando(x.quando)}</span><span>${x.aparelho}</span><span>${x.ip}</span></span></span></div>`; };
  por(el, html`${topoP('Sistema')}<div class="pagina duas"><div class="folga">
    <section class="bloco"><header><h2>Quem pode criar conta</h2></header><div class="papel pad">${seg('cadastro', [['convite', 'Convidados'], ['aprovacao', 'Com liberação'], ['aberto', 'Todos']], r.cadastro)}</div></section>
    <section class="bloco"><header><h2>Regras</h2></header><form class="papel pad forma"><div class="dupla">${campo('teste', 'Dias de teste', { tipo: 'number', valor: r.teste, min: 0, max: 365, inputmode: 'numeric', required: true })}${campo('tolerancia', 'Dias de atraso', { tipo: 'number', valor: r.tolerancia, min: 0, max: 60, inputmode: 'numeric', required: true })}</div>${campo('contato', 'WhatsApp do suporte', { tipo: 'tel', valor: r.contato.replace(/^55/, ''), inputmode: 'tel', placeholder: '(99) 99999-9999', autocomplete: 'off' })}<button class="bt leve" type="submit">Salvar</button></form></section>
    ${!instalado() && html`<div class="papel so-estreito"><button type="button" class="item" data-instalar>${disco('download-simple', '#6B4BD8', 'p')}<span class="meio"><b>Instalar no aparelho</b></span>${ic('caret-right')}</button></div>`}
    <section class="bloco"><header><h2>Notificações</h2></header><div class="papel">${av.aparelhos ? html`<label class="item" style="cursor:pointer">${disco('chat-circle-dots', '#2B59C3', 'p')}<span class="meio"><b>Mensagens do suporte</b></span><input type="checkbox" class="chave" data-aviso="mensagens" ${av.mensagens && new Trecho('checked')}></label>
      <label class="item" style="cursor:pointer">${disco('bug', '#D6456B', 'p')}<span class="meio"><b>Falhas novas</b></span><input type="checkbox" class="chave" data-aviso="falhas" ${av.falhas && new Trecho('checked')}></label>${linhaP('bell-ringing', 'Testar', 'testar', html`<span style="color:var(--tinta2)">${av.aparelhos} ${av.aparelhos > 1 ? 'aparelhos' : 'aparelho'}</span>`, '#6B4BD8')}`
    : html`<a class="item" href="../index.php#/ajustes">${disco('bell', '#64748B', 'p')}<span class="meio"><b>Ligar no aplicativo</b></span><span class="selo atraso">Desligadas</span>${ic('caret-right')}</a>`}</div></section>
    <section class="bloco"><header><h2>Segurança</h2></header><div class="papel">${linhaP('device-mobile', 'Trocar celular da verificação', 'trocar', '', '#6B4BD8')}${linhaP('password', 'Códigos reserva', 'reservas', html`<span class="selo ${s.reservas < 3 && 'atraso'}">${s.reservas}</span>`, '#00A96B')}${linhaP('download-simple', 'Baixar backup', 'backup', '', '#1F3F8F')}</div></section>
    <section class="bloco"><header><h2>Termos e privacidade</h2></header><div class="papel">${linhaP('identification-card', 'Responsável', 'resp', r.responsavel ? html`<span style="color:var(--tinta2)">${r.responsavel.split(' ')[0]}</span>` : html`<span class="selo atraso">Falta</span>`, '#2B59C3')}<a class="item" href="../termos.php" target="_blank">${disco('file-text', '#64748B', 'p')}<span class="meio"><b>Termos de uso</b></span>${ic('arrow-square-out')}</a><a class="item" href="../privacidade.php" target="_blank">${disco('shield-check', '#64748B', 'p')}<span class="meio"><b>Privacidade</b></span>${ic('arrow-square-out')}</a></div></section>
    <div class="papel">${linhaP('info', 'Sobre', 'sobre', html`<span style="color:var(--tinta2)">${VJ.e.v}</span>`, '#64748B')}</div>
    ${s.copias.length > 0 && html`<section class="bloco"><header><h2>Versões anteriores</h2></header><div class="papel">${s.copias.map((c) => html`<div class="item">${disco('clock', '#64748B', 'p')}<span class="meio"><b>${c.versao}</b><span class="sub">${quando(c.quando)}</span></span><button type="button" class="bt texto" data-volta="${c.arquivo}" data-v="${c.versao}">Restaurar</button></div>`)}</div></section>`}
  </div><div class="folga"><section class="bloco"><header><h2>Registro</h2><span class="selo estado ${s.integro ? 'paga' : 'atrasada'}">${ic(s.integro ? 'shield-check' : 'warning-circle')}${s.integro ? 'Íntegro' : 'Alterado'}</span></header><div class="papel registro">${l.map(linhaReg)}</div>${l.length === 15 && html`<button type="button" class="bt leve largo" data-antes style="margin-top:14px">Mostrar mais</button>`}</section></div></div>`);
  ligarSeg($('.seg', el), async (v) => { try { await pedir('regras_salvar', { cadastro: v }); avisar('Salvo'); } catch (e) { falhou(e); VJ.atualizar(); } });
  ligarForma($('form', el), async (d) => { await pedir('regras_salvar', d); avisar('Salvo'); });
  $$('[data-aviso]', el).forEach((c) => c.addEventListener('change', async () => { try { await pedir('avisos_opcoes', Object.fromEntries($$('[data-aviso]', el).map((x) => [x.dataset.aviso, x.checked]))); avisar('Salvo'); } catch (e) { c.checked = !c.checked; falhou(e); } }));
  el.onclick = async (e) => {
    const at = e.target.closest('[data-at]')?.dataset.at, v = e.target.closest('[data-volta]'), m = e.target.closest('[data-antes]');
    try {
      if (at === 'testar') { const { enviados } = await pedir('avisos_testar'); avisar(enviados ? 'Notificação enviada' : 'Não chegou em nenhum aparelho', { ruim: !enviados }); }
      if (at === 'sobre') abrirSobre();
      if (at === 'resp') editarResponsavel(r);
      if (at === 'trocar') trocarCelular(await pedir('verificacao_trocar'));
      if (at === 'reservas' && await perguntar('Gerar novos códigos reserva?', [{ nome: 'Gerar', valor: 1, cl: 'cheio' }], 'Os anteriores deixam de valer.')) { await mostrarReservas((await pedir('reservas')).reservas); VJ.atualizar(); }
      if (at === 'backup') { const { bilhete } = await pedir('backup'); location.href = 'backup.php?b=' + encodeURIComponent(bilhete); }
      if (v && await perguntar(`Voltar para a ${v.dataset.v}?`, [{ nome: 'Restaurar', valor: 1, cl: 'cheio' }])) { await pedir('versao_voltar', { copia: v.dataset.volta }); location.replace('../index.php'); }
      if (m) comBotao(m, async () => { const x = (await pedir('seguranca', { antes: l.at(-1).id })).registro; l = [...l, ...x]; $('.registro', el).insertAdjacentHTML('beforeend', juntar(x.map(linhaReg))); if (x.length < 15) m.remove(); });
    } catch (x) { falhou(x); }
  };
};
function trocarCelular(r) {
  const f = folha('Trocar celular', corpoCelular(r), { classe: 'pequena' });
  $('[data-chave]', f.el).onclick = () => copiar(r.chave);
  ligarForma($('form', f.el), async (d) => { const x = await pedir('ativar_concluir', { ...d, desafio: r.desafio }); await f.fechar(); await mostrarReservas(x.reservas); avisar('Verificação trocada'); VJ.atualizar(); });
}

/* ---------- começo ---------- */
corBarra();
if (VJ.e.erro) telaPorta(html`<h1>Fora do ar</h1><p style="margin-bottom:20px;font-weight:500">${VJ.e.erro}</p><a class="bt cheio largo" href="./">Tentar de novo</a>`);
else if (VJ.e.dentro) montar();
else {
  VJ.e.ativo ? portaEntrar() : portaAtivar();
  let recado;
  try { recado = sessionStorage.vjAviso; delete sessionStorage.vjAviso; } catch { /* segue */ }
  if (recado) avisar(recado, { ruim: true });
}
