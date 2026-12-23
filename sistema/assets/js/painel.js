'use strict';
/* Administração: entrada com senha e código do celular, usuários, suporte, assinaturas e sistema. */
const passe = { ler: () => '', guardar() {} };
const destrancar = async () => null;
const jaVolto = () => {};
const P = {};
const ABAS = [['', 'Início', 'house'], ['usuarios', 'Usuários', 'users'], ['suporte', 'Suporte', 'chat-circle-dots'], ['assinaturas', 'Assinaturas', 'crown-simple'], ['sistema', 'Sistema', 'shield-check']];
const NOME_SIT = { livre: ['Livre', ''], cortesia: ['Cortesia', 'paga'], ativa: ['Ativa', 'paga'], teste: ['Teste', 'aberta'], tolerancia: ['Atrasada', 'fechada'], vencida: ['Vencida', 'atrasada'] };
const SIT_USUARIO = { espera: ['Esperando', 'fechada'], bloqueado: ['Suspensa', 'atrasada'] };
const selo = ([n, c]) => html`<span class="selo estado ${c}">${n}</span>`;
const PERIODO = { 1: 'Mensal', 3: 'Trimestral', 6: 'Semestral', 12: 'Anual' };
const FORMAS = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão', transferencia: 'Transferência' };
const borda = 'box-shadow:0 0 0 1px var(--traco)';
const linhaP = (icone, nome, at, fim, cor = '#6B4BD8') => html`<button type="button" class="item" data-at="${at}">${disco(icone, cor, 'p')}<span class="meio"><b>${nome}</b></span>${fim}${ic('caret-right')}</button>`;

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
    <button class="bt cheio" type="submit">Entrar</button></form><div class="rodape"><a class="bt texto" href="../">Voltar ao app</a><button type="button" class="bt texto" data-perdi>Troquei de celular</button></div>`);
  ligarForma($('form', p), async (d) => entrou(await pedir('entrar', d)));
  $('[data-perdi]', p).onclick = () => portaAtivar();
}
async function portaAtivar() {
  let email = '';
  try { email = localStorage.vjEmail || ''; } catch { /* segue */ }
  const p = telaPorta(html`<h1>Ativar neste celular</h1><form class="forma"><div class="recado">${ic('key')}<span>Abra este arquivo na hospedagem<b>dados/codigo-do-painel.php</b></span></div>
    ${campo('servidor', 'Código do servidor', { required: true, autocomplete: 'off', inputmode: 'numeric', placeholder: '0000-0000-0000', class: 'codigo-campo' })}${campo('email', 'E-mail', { tipo: 'email', valor: email, autocomplete: 'username', required: true })}<div class="senha-aqui">${senhaCampo('senha', 'Senha', 'current-password')}</div><button type="button" class="bt texto" data-nova-senha style="justify-self:end;margin-top:-10px">Criar nova senha</button>
    <button class="bt cheio" type="submit">Continuar</button></form><div class="rodape">${VJ.e.ativo ? html`<button type="button" class="bt texto" data-volta>Voltar</button>` : html`<a class="bt texto" href="../">Voltar ao app</a>`}</div>`);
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
      <a class="nav" href="../" style="margin-top:auto">${ic('arrow-u-up-left')}<span>Voltar ao app</span></a><button type="button" class="nav" data-sair>${ic('sign-out')}<span>Sair</span></button></nav>
    <main class="miolo" id="tela"></main><nav class="barra cinco" aria-label="Menu">${ABAS.map((a) => aba(a))}</nav></div>`);
  removeEventListener('hashchange', ir);
  addEventListener('hashchange', ir);
  corBarra();
  ir();
  vigiar();
}
function ir() {
  const k = location.hash.replace(/^#\/?/, '').split('/')[0], t = P[k] ? k : '';
  const mudou = VJ.tela !== t || !$('#tela').childElementCount;
  VJ.tela = t;
  $$('[data-ir]').forEach((a) => {
    const aqui = a.dataset.ir === t;
    aqui ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
    $('use', a).setAttribute('href', `${BASE}assets/img/icones.svg?v=${VJ.e.v}#${ABAS.find((x) => x[0] === a.dataset.ir)[2]}${aqui ? '-cheio' : ''}`);
  });
  if (mudou) { scrollTo(0, 0); $('#tela').replaceChildren(); }
  pontos();
  P[t]($('#tela'), mudou);
}
VJ.atualizar = () => P[VJ.tela]?.($('#tela'), false);
function pontos(f) {
  if (f) VJ.e.fila = f;
  for (const k of ['usuarios', 'suporte', 'assinaturas']) $$(`[data-ir=${k}]`).forEach((a) => a.classList.toggle('aviso-novo', VJ.e.fila[k] > 0));
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-sair]')) pedir('sair').catch(() => {}).finally(() => location.replace('./')); });
/** Parado por 15 minutos o servidor fecha a sessão; a tela fecha junto para não deixar nada à vista. */
let mexeu = Date.now();
function vigiar() {
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { mexeu = Date.now(); }, { passive: true });
  setInterval(() => { if (Date.now() - mexeu > 15 * 60000) location.replace('./'); }, 15000);
}
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });

const topoP = (titulo, fim) => html`<section class="hero topo-painel"><div class="linha1"><h1>${titulo}</h1><span class="so-estreito acoes-topo"><a class="redondo" href="../" aria-label="Voltar ao app">${ic('arrow-u-up-left')}</a><button type="button" class="redondo" data-sair aria-label="Sair">${ic('sign-out')}</button></span></div>${fim}</section>`;
async function carregar(el, rota, dados, ver) {
  const t = VJ.tela;
  try { const r = await pedir(rota, dados); if (VJ.tela !== t) return; pontos(r.fila); ver(r); } catch (e) { falhou(e); }
}
const pessoaP = (x, cl = '') => pessoa({ id: 0, nome: x.nome, cor: x.cor || '#64748B' }, cl);

/* ---------- início ---------- */
P[''] = (el) => carregar(el, 'resumo', {}, (r) => {
  const mes = r.meses.at(-1), fila = r.espera.length + r.conferir.length + r.chamados.length;
  por(el, html`${topoP('Administração', html`<div class="trio"><div><small>Usuários</small><span class="n">${r.usuarios}</span></div><div class="g"><small>Recebido em ${MESES[mes.mes.slice(5) - 1]}</small>${contador(mes.receita, 'livre')}</div><div><small>Na semana</small><span class="n">${r.usando}</span></div></div>`)}
    <div class="pagina duas"><div class="folga">
      <section class="bloco"><header><h2>Para resolver</h2></header>${fila ? html`<div class="papel">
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
        ${r.planos.length > 0 && linhaP('hand-coins', 'Registrar pagamento', 'pagamento', '', '#00A96B')}</div></section>`}
      ${r.pagamentos.length > 0 && html`<section class="bloco"><header><h2>Pagamentos</h2></header><div class="papel" style="${borda}">${r.pagamentos.map(linhaPago)}</div></section>`}
      ${r.chamados.length > 0 && html`<section class="bloco"><header><h2>Conversas</h2></header><div class="papel" style="${borda}">${r.chamados.map((c) => html`<button type="button" class="item" data-c="${c.id}">${disco('chat-circle-dots', '#2B59C3', 'p')}<span class="meio"><b>${c.assunto}</b><span class="sub">${quando(c.mexido_em)}</span></span>${c.resolvido ? html`<span class="selo">${ic('check')}</span>` : ''}${ic('caret-right')}</button>`)}</div></section>`}
      ${!u.admin && html`<section class="bloco"><header><h2>Conta</h2></header><div class="papel" style="${borda}">${linhaP('key', 'Código para nova senha', 'codigo', '', '#6B4BD8')}${u.aparelhos > 0 && linhaP('devices', 'Desconectar aparelhos', 'desconectar', html`<span class="n" style="color:var(--tinta2)">${u.aparelhos}</span>`, '#64748B')}
        ${u.situacao === 'bloqueado' ? linhaP('check-circle', 'Reativar', 'ativo', '', '#00A96B') : linhaP('prohibit', 'Suspender', 'bloqueado', '', '#E8743B')}${linhaP('trash', 'Apagar conta', 'apagar', '', '#C8323E')}</div></section>`}</div>`);
  };
  ver(r);
  f.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-at]'), c = e.target.closest('[data-c]'), x = e.target.closest('[data-estorno]'), u = r.usuario;
    if (c) return abrirChamadoP(Number(c.dataset.c));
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
        case 'assinatura': editarAssinatura(r, ver); break;
      }
    } catch (y) { falhou(y); }
  });
}
const linhaPago = (p) => html`<div class="item">${disco(p.situacao === 'estornado' || p.situacao === 'recusado' ? 'arrow-counter-clockwise' : 'receipt', p.situacao === 'pago' ? '#00A96B' : p.situacao === 'conferir' ? '#D9A21B' : '#64748B', 'p')}<span class="meio"><b>${p.plano}</b><span class="sub"><span>${curta(p.data)}, ${FORMAS[p.forma]}</span></span></span><span class="fim">${din(p.valor, 'livre')}<small>${{ pago: p.ate && `até ${curta(p.ate)}`, estornado: 'Estornado', recusado: 'Recusado', conferir: 'Conferir' }[p.situacao]}</small></span>${p.situacao === 'pago' && html`<button type="button" class="redondo" data-estorno="${p.id}" aria-label="Estornar">${ic('arrow-counter-clockwise')}</button>`}</div>`;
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
    ${r.chamados.length ? html`<div class="papel">${r.chamados.map((c) => html`<button type="button" class="item ${c.novo && 'nova'}" data-c="${c.id}">${pessoaP(c, 'm')}<span class="meio"><b>${c.nome}</b><span class="sub"><span>${c.ultima}</span></span></span><span class="fim"><small>${quando(c.mexido_em).split(',')[0]}</small><span class="selo ${c.novo && 'cheio'}">${c.assunto}</span></span></button>`)}</div>` : html`<div class="papel vazio">${ic('check-circle-cheio', 'tudo-certo')}<span>Nenhuma conversa</span></div>`}</div>`);
  ligarSeg($('.seg', el), (v) => { verResolvidas = v === '1'; P.suporte(el); });
  el.onclick = (e) => { const c = e.target.closest('[data-c]'); if (c) abrirChamadoP(Number(c.dataset.c)); };
});
async function abrirChamadoP(id) {
  let r;
  try { r = await pedir('suporte_ver', { id }); } catch (e) { return falhou(e); }
  const c = r.chamado;
  const f = abrirConversa({ titulo: c.nome, r, meu: true, enviar: (texto) => pedir('suporte_responder', { id, texto }), ler: () => pedir('suporte_ver', { id, quieto: 1 }), aoFechar: () => VJ.atualizar(),
    topo: (x) => { pontos(x.fila); return html`<div class="sobre-chamado"><span class="selo">${x.chamado.assunto}</span><span class="selo">${x.chamado.aparelho}</span><span class="selo">Versão ${x.chamado.versao}</span><button type="button" class="bt texto" data-res="${x.chamado.resolvido ? '' : '1'}">${ic(x.chamado.resolvido ? 'arrow-counter-clockwise' : 'check')}${x.chamado.resolvido ? 'Reabrir' : 'Resolver'}</button></div>`; } });
  $('.topo-conversa', f.el).addEventListener('click', async (e) => {
    const b = e.target.closest('[data-res]');
    if (!b) return;
    try { const x = await pedir('suporte_resolver', { id, resolvido: !!b.dataset.res }); if (b.dataset.res) { await f.fechar(); avisar('Conversa resolvida'); } else f.ver(x); } catch (y) { falhou(y); }
  });
}

/* ---------- assinaturas ---------- */
P.assinaturas = (el) => carregar(el, 'assinaturas', {}, (r) => {
  const ativos = r.planos.filter((p) => !p.arquivado), arq = r.planos.filter((p) => p.arquivado);
  por(el, html`${topoP('Assinaturas', html`<div class="trio"><div><small>Pagantes</small><span class="n">${r.ativas}</span></div><div class="g"><small>Recebido no mês</small>${contador(r.mes, 'livre')}</div><div><small>Cortesias</small><span class="n">${r.cortesias}</span></div></div>`)}
    <div class="pagina duas"><div class="folga"><div class="papel"><label class="item" style="cursor:pointer">${disco('crown-simple', '#D9A21B', 'p')}<span class="meio"><b>Cobrar assinatura</b></span><input type="checkbox" class="chave" data-cobrar ${r.cobranca && new Trecho('checked')}></label>${linhaP('pix-logo', 'Chave Pix', 'pix', r.pix ? '' : html`<span class="selo atraso">Falta</span>`, '#12A594')}</div>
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
    if (e.target.closest('[data-at=pix]')) editarPix();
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
async function editarPix() {
  let r;
  try { r = (await pedir('regras')).regras.pix; } catch (e) { return falhou(e); }
  const f = folha('Chave Pix', html`<form class="forma"><label class="campo"><span>Tipo</span><select name="pix_tipo">${[['celular', 'Celular'], ['email', 'E-mail'], ['documento', 'CPF ou CNPJ'], ['aleatoria', 'Aleatória']].map(([k, n]) => html`<option value="${k}" ${k === (r.tipo || 'aleatoria') && new Trecho('selected')}>${n}</option>`)}</select></label>
    ${campo('pix_chave', 'Chave', { valor: r.chave, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: 77 })}${campo('pix_nome', 'Nome de quem recebe', { valor: r.nome, maxlength: 25, autocomplete: 'off' })}${campo('pix_cidade', 'Cidade', { valor: r.cidade, maxlength: 15, autocomplete: 'off' })}<button class="bt cheio" type="submit">Salvar</button></form>`, { classe: 'pequena' });
  ligarForma($('form', f.el), async (d) => { await pedir('pix_salvar', d); await f.fechar(); avisar('Chave salva'); VJ.atualizar(); });
}

/* ---------- sistema ---------- */
P.sistema = async (el, mudou) => {
  let g, s;
  try { [g, s] = await Promise.all([pedir('regras'), pedir('seguranca')]); } catch (e) { return falhou(e); }
  if (VJ.tela !== 'sistema') return;
  const r = g.regras;
  let l = s.registro;
  const linhaReg = (x) => { const mau = /recusada/i.test(x.acao); return html`<div class="item reg">${disco(mau ? 'warning-circle' : 'clock', mau ? '#D6456B' : '#64748B', 'p')}<span class="meio"><b>${x.acao}</b>${x.alvo && html`<span class="alvo">${x.alvo}</span>`}<span class="sub"><span>${quando(x.quando)}</span><span>${x.aparelho}</span><span>${x.ip}</span></span></span></div>`; };
  por(el, html`${topoP('Sistema')}<div class="pagina duas"><div class="folga">
    <section class="bloco"><header><h2>Quem pode criar conta</h2></header><div class="papel pad">${seg('cadastro', [['convite', 'Convidados'], ['aprovacao', 'Com liberação'], ['aberto', 'Todos']], r.cadastro)}</div></section>
    <section class="bloco"><header><h2>Regras</h2></header><form class="papel pad forma"><div class="dupla">${campo('teste', 'Dias de teste', { tipo: 'number', valor: r.teste, min: 0, max: 365, inputmode: 'numeric', required: true })}${campo('tolerancia', 'Dias de atraso', { tipo: 'number', valor: r.tolerancia, min: 0, max: 60, inputmode: 'numeric', required: true })}</div>${campo('contato', 'WhatsApp do suporte', { tipo: 'tel', valor: r.contato.replace(/^55/, ''), inputmode: 'tel', placeholder: '(99) 99999-9999', autocomplete: 'off' })}<button class="bt leve" type="submit">Salvar</button></form></section>
    <section class="bloco"><header><h2>Segurança</h2></header><div class="papel">${linhaP('device-mobile', 'Trocar celular da verificação', 'trocar', '', '#6B4BD8')}${linhaP('password', 'Códigos reserva', 'reservas', html`<span class="selo ${s.reservas < 3 && 'atraso'}">${s.reservas}</span>`, '#00A96B')}${linhaP('download-simple', 'Baixar backup', 'backup', '', '#1F3F8F')}</div></section>
    ${s.copias.length > 0 && html`<section class="bloco"><header><h2>Versões anteriores</h2></header><div class="papel">${s.copias.map((c) => html`<div class="item">${disco('clock', '#64748B', 'p')}<span class="meio"><b>${c.versao}</b><span class="sub">${quando(c.quando)}</span></span><button type="button" class="bt texto" data-volta="${c.arquivo}" data-v="${c.versao}">Restaurar</button></div>`)}</div></section>`}
  </div><div class="folga"><section class="bloco"><header><h2>Registro</h2><span class="selo estado ${s.integro ? 'paga' : 'atrasada'}">${ic(s.integro ? 'shield-check' : 'warning-circle')}${s.integro ? 'Íntegro' : 'Alterado'}</span></header><div class="papel registro">${l.map(linhaReg)}</div>${l.length === 15 && html`<button type="button" class="bt leve largo" data-antes style="margin-top:14px">Mostrar mais</button>`}</section></div></div>`);
  ligarSeg($('.seg', el), async (v) => { try { await pedir('regras_salvar', { cadastro: v }); avisar('Salvo'); } catch (e) { falhou(e); VJ.atualizar(); } });
  ligarForma($('form', el), async (d) => { await pedir('regras_salvar', d); avisar('Salvo'); });
  el.onclick = async (e) => {
    const at = e.target.closest('[data-at]')?.dataset.at, v = e.target.closest('[data-volta]'), m = e.target.closest('[data-antes]');
    try {
      if (at === 'trocar') trocarCelular(await pedir('verificacao_trocar'));
      if (at === 'reservas' && await perguntar('Gerar novos códigos reserva?', [{ nome: 'Gerar', valor: 1, cl: 'cheio' }], 'Os anteriores deixam de valer.')) { await mostrarReservas((await pedir('reservas')).reservas); VJ.atualizar(); }
      if (at === 'backup') { const { bilhete } = await pedir('backup'); location.href = 'backup.php?b=' + encodeURIComponent(bilhete); }
      if (v && await perguntar(`Voltar para a ${v.dataset.v}?`, [{ nome: 'Restaurar', valor: 1, cl: 'cheio' }])) { await pedir('versao_voltar', { copia: v.dataset.volta }); location.replace('../'); }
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
