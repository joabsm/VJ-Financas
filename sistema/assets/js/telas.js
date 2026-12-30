'use strict';
/* Telas: resumo, lançamentos, contas e categorias. */
const MENU = [['', 'Resumo', 'house'], ['lancamentos', 'Lançamentos', 'list-bullets'], ['contas', 'Contas', 'wallet'], ['cartoes', 'Cartões', 'credit-card'], ['orcamentos', 'Orçamentos', 'chart-donut'], ['objetivos', 'Objetivos', 'target'], ['proximos', 'Próximos meses', 'chart-line-up'], ['dois', 'A dois', 'handshake'], ['relatorios', 'Relatórios', 'chart-bar'], ['notas', 'Notas', 'note'], ['consumo', 'Consumo', 'gauge'], ['importar', 'Importar', 'tray-arrow-down'], ['categorias', 'Categorias', 'tag'], ['suporte', 'Suporte', 'chat-circle-dots'], ['ajustes', 'Ajustes', 'gear-six']];
/** Quem administra responde o suporte no painel; os outros pedem por aqui. */
const menuDe = () => MENU.filter(([k]) => k !== 'suporte' || !VJ.e.eu.admin);
const itemMenu = (k) => k === 'fechamento' ? [k, 'Fechamento', 'calendar-check'] : MENU.find((m) => m[0] === k);
/** No celular, o que não está na barra fica em "Mais"; os cartões acendem Contas. */
const NA_BARRA = { cartoes: 'contas', orcamentos: 'mais', objetivos: 'mais', dois: 'mais', relatorios: 'mais', proximos: 'mais', fechamento: 'mais', notas: 'mais', consumo: 'mais', importar: 'mais', categorias: 'mais', suporte: 'mais', ajustes: 'mais' };
const TELAS = {};

function montarQuadro() {
  const link = ([r, n, i], cl) => html`<a class="${cl}" href="#/${r}" data-ir="${r}">${ic(i)}<span>${n}</span></a>`;
  por($('#app'), html`<div class="quadro">
    <nav class="trilho" aria-label="Menu"><a class="logo" href="#/">${marca()}<span><b>VJ</b> Finanças</span></a>
      <button type="button" class="bt cheio" data-lancar>${ic('plus')}Lançar<kbd>N</kbd></button>${menuDe().map((m) => link(m, 'nav'))}${VJ.e.eu.admin && html`<a class="nav" href="painel/" data-adm>${ic('shield-check')}<span>Administração</span></a>`}
      <button type="button" class="quem" data-perfis></button></nav>
    <main class="miolo" id="tela"></main>
    <nav class="barra" aria-label="Menu">${link(itemMenu(''))}${link(itemMenu('lancamentos'))}<button type="button" class="mais" data-lancar aria-label="Lançar">${ic('plus')}</button>${link(itemMenu('contas'))}<button type="button" class="aba" data-mais-menu>${ic('dots-three-circle')}<span>Mais</span></button></nav></div>`);
  VJ.mes ||= mesDe(hoje());
  removeEventListener('hashchange', navegar);
  addEventListener('hashchange', navegar);
  navegar();
  marcarPontos();
}
function navegar() {
  // Endereço de antes da 1.12.6, guardado em atalhos.
  const [tela, ...resto] = location.hash.replace(/^#\/?/, '').replace(/^energia/, 'consumo/energia').replace('energia/nova', 'nova').split('/');
  const t = TELAS[tela] ? tela : '';
  const mudou = VJ.tela !== t || !$('#tela').childElementCount;
  VJ.tela = t;
  $$('.trilho [data-ir=dois]').forEach((a) => { a.hidden = !dupla(); });
  $$('[data-ir]').forEach((a) => {
    const aqui = a.dataset.ir === (t === 'fechamento' ? 'relatorios' : t) || (a.closest('.barra') && NA_BARRA[t] === a.dataset.ir);
    aqui ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
    const base = itemMenu(a.dataset.ir)[2];
    $('use', a).setAttribute('href', `${BASE}assets/img/icones.svg?v=${VJ.e.v}#${base}${aqui ? '-cheio' : ''}`);
  });
  const mais = $('[data-mais-menu]'), noMais = NA_BARRA[t] === 'mais';
  noMais ? mais.setAttribute('aria-current', 'page') : mais.removeAttribute('aria-current');
  $('use', mais).setAttribute('href', `${BASE}assets/img/icones.svg?v=${VJ.e.v}#dots-three-circle${noMais ? '-cheio' : ''}`);
  const p = perfilAtual();
  por($('.trilho .quem'), html`<span class="pessoas">${p.membros.map((m) => pessoa(m))}</span><span>${p.nome}</span>${ic('caret-down')}`);
  if (mudou) scrollTo(0, 0);
  telaDe(t)($('#tela'), resto, mudou);
  if (mudou) aquecer();
}
VJ.atualizar = (esperar = true) => { if (VJ.tela === 'ajustes') return; VJ.refaz = esperar; try { telaDe(VJ.tela)?.($('#tela'), [], false); } finally { VJ.refaz = false; } };

VJ.irMes = (m) => {
  if (m === VJ.mes) return;
  const lado = m > VJ.mes ? 1 : -1;
  VJ.mes = m;
  filtro.dia = '';
  $$('.mes b').forEach((b) => {
    if (b.closest('dialog')) return;
    if (calmo) { por(b, html`<span>${nomeMes(m)}</span>`); return; }
    gsap.to(b.firstChild, { x: -26 * lado, opacity: 0, duration: .14, ease: 'power2.in', onComplete: () => { por(b, html`<span>${nomeMes(m)}</span>`); gsap.from(b.firstChild, { x: 30 * lado, opacity: 0, duration: .34, ease: 'power3.out' }); } });
  });
  VJ.atualizar(false);
  aquecer();
};
const linhaMes = () => html`<div class="mes"><button type="button" class="redondo" data-mes="-1" aria-label="Mês anterior">${ic('caret-left')}</button><b data-meses role="button" tabindex="0" aria-label="Escolher mês"><span>${nomeMes(VJ.mes)}</span></b><button type="button" class="redondo" data-mes="1" aria-label="Próximo mês">${ic('caret-right')}</button></div>`;
const topo1 = () => { const p = perfilAtual(); return html`<div class="linha1"><button type="button" class="trocar" data-perfis><span class="pessoas">${p.membros.map((m) => pessoa(m))}</span>${p.nome}${ic('caret-down')}</button>
  <span class="so-largo">${linhaMes()}</span><button type="button" class="redondo" data-olho aria-label="Esconder valores" aria-pressed="${VJ.oculto}">${ic(VJ.oculto ? 'eye-slash' : 'eye')}</button></div><div class="so-estreito">${linhaMes()}</div>`; };

/* Toques que valem em qualquer tela */
document.addEventListener('click', (e) => {
  const x = (s) => e.target.closest(s);
  let b;
  if ((b = x('[data-mes]'))) VJ.irMes(somaMes(VJ.mes, Number(b.dataset.mes)));
  else if (x('[data-meses]')) escolherMes();
  else if ((b = x('[data-lancar]'))) lancar(VJ.tela === 'cartoes' && aberto.id && !b.dataset.lancar ? { cartao_id: aberto.id } : {}, b.dataset.lancar || 'despesa');
  else if (x('[data-perfis]')) escolherPerfil();
  else if (x('[data-mais-menu]')) abrirMais();
  else if ((b = x('[data-olho]'))) {
    VJ.oculto = !VJ.oculto;
    try { localStorage.vjOculto = VJ.oculto ? '1' : ''; } catch { /* segue */ }
    document.body.classList.toggle('privado', VJ.oculto);
    b.setAttribute('aria-pressed', VJ.oculto);
    por(b, ic(VJ.oculto ? 'eye-slash' : 'eye'));
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches?.('[data-meses]')) escolherMes(); });

/* Passar o dedo no topo troca o mês */
let dedo = null;
document.addEventListener('touchstart', (e) => { dedo = e.target.closest('.hero')?.querySelector('.mes') && !e.target.closest('.grafico-mes') && e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
document.addEventListener('touchend', (e) => { if (!dedo) return; const dx = e.changedTouches[0].clientX - dedo[0], dy = e.changedTouches[0].clientY - dedo[1]; dedo = null; if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) VJ.tela === 'relatorios' ? $(`.hero-rel [data-passo="${dx < 0 ? 1 : -1}"]:not(.some)`)?.click() : VJ.irMes(somaMes(VJ.mes, dx < 0 ? 1 : -1)); }, { passive: true });

function escolherPerfil() {
  const f = folha('Perfil', html`<div>${VJ.e.perfis.map((p) => html`<button type="button" class="item" data-p="${p.id}"><span class="pessoas">${p.membros.map((m) => pessoa(m))}</span><span class="meio"><b>${p.nome}</b></span>${p.id === VJ.e.perfil && ic('check', 'receita')}</button>`)}
    ${VJ.e.perfis.length < 2 && html`<button type="button" class="item" data-vincular>${disco('user-plus', '#00A96B', 'p')}<span class="meio"><b>Vincular pessoa</b></span></button>`}</div>`, { classe: 'pequena' });
  f.el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-vincular]')) { await f.fechar(); abrirVinculo(); return; }
    const b = e.target.closest('[data-p]');
    if (!b) return;
    const id = Number(b.dataset.p);
    if (id !== VJ.e.perfil) {
      let r;
      try { r = await pedir('perfil_trocar', { id }); } catch (x) { falhou(x); return; }
      // "A dois" só existe no perfil dos dois: ao sair dele, volta para o Resumo.
      if (VJ.tela === 'dois') { await f.fechar(); history.replaceState(history.state, '', '#/'); entrarPerfil(r); return; }
      entrarPerfil(r);
    }
    f.fechar();
  });
}
/** Recebe os dados de um perfil e redesenha. A cor do topo diz em qual você está. */
function entrarPerfil(r) {
  esquecer();
  Object.assign(VJ.e, r, { dentro: true });
  guardarResumo(VJ.e);
  raiz.dataset.perfil = perfilAtual().tipo;
  corBarra();
  $('#tela').replaceChildren();
  navegar();
}

/* ---------- linhas de lançamento ---------- */
function linhaLanc(l, { dia = false, compra = false } = {}) {
  if (l.grupo) return linhaFatura(l, { dia });
  if (l.cartao_id) return linhaCompra(l, compra);
  const c = categoria(l.categoria_id), t = l.tipo === 'transferencia', ct = conta(l.conta_id), para = conta(l.conta_destino_id), ob = l.objetivo_id && objetivo(l.objetivo_id);
  const umaConta = !t && contasAtivas().length < 2;
  const atraso = !l.pago && l.ref < hoje();
  return html`<div class="item" data-l="${l.id}"><span class="com-quem">${ob ? disco(ob.icone, ob.cor) : t ? disco(l.especie === 'acerto' ? 'handshake' : 'arrows-left-right', '#2B59C3') : disco(c?.icone || 'tag', c?.cor || '#7A8699')}${quemDe(l)}</span>
    <span class="meio"><b>${l.descricao}</b><span class="sub">${dia && !atraso && html`<span class="fixo">${l.ref === hoje() || l.ref === somaDia(hoje(), 1) ? nomeDia(l.ref) : curta(l.ref)}</span>`}${atraso && html`<span class="selo atraso">${ic('warning-circle')}${curta(l.data)}</span>`}
      ${!umaConta && html`<span class="cta" style="--c:${ct?.cor}"><span>${ct?.nome}${t && html` ${new Trecho('&rsaquo;')} ${para?.nome}`}</span></span>`}${umaConta && !dia && c && c.nome !== l.descricao && html`<span>${c.nome}</span>`}${l.repeticao === 'parcelada' && html`<span class="selo">${l.numero}/${l.total}</span>`}${l.repeticao === 'fixa' && html`<span class="selo" title="Fixa">${ic('repeat')}</span>`}${(l.parcial || l.parte_de) && html`<span class="selo">Parcial</span>`}${seloFica(l)}${l.anexos > 0 && html`<span class="selo" title="Comprovante">${ic('paperclip')}</span>`}</span></span>
    <button type="button" class="abrir" aria-label="Abrir ${l.descricao}"></button>${valorDaLinha(l, 'fim', din(l.valor, l.tipo))}
    <button type="button" class="ck" aria-pressed="${!!l.pago}" aria-label="${l.tipo === 'receita' ? 'Recebido' : 'Pago'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l5 5L19 7"/></svg></button></div>`;
}
/** Compra no cartão: quem marca como paga é a fatura. */
function linhaCompra(l, compra) {
  const c = categoria(l.categoria_id), k = cartao(l.cartao_id);
  return html`<div class="item" data-l="${l.id}"><span class="com-quem">${disco(c?.icone || 'tag', c?.cor || '#7A8699')}${quemDe(l)}</span>
    <span class="meio"><b>${l.descricao}</b><span class="sub"><span class="fixo">${curta(l.data)}</span>${l.repeticao === 'parcelada' && html`<span class="selo">${l.numero}/${l.total}</span>`}${l.repeticao === 'fixa' && html`<span class="selo" title="Fixa">${ic('repeat')}</span>`}${seloFica(l)}${l.anexos > 0 && html`<span class="selo" title="Comprovante">${ic('paperclip')}</span>`}${compra ? c && c.nome !== l.descricao && html`<span>${c.nome}</span>` : html`<span class="cta" style="--c:${k?.cor}"><span>${k?.nome}</span></span>`}</span></span>
    <button type="button" class="abrir" aria-label="Abrir ${l.descricao}"></button>${valorDaLinha(l, 'fim', l.valor < 0 ? html`<span class="n receita"><span class="rs">R$</span>+${num(-l.valor)}</span>` : din(l.valor, compra ? '' : 'despesa'))}</div>`;
}
function ligarLancs(el, lista) {
  el.addEventListener('click', (e) => {
    const i = e.target.closest('[data-l]');
    if (!i) return;
    const l = lista.find((x) => String(x.id) === i.dataset.l), noCk = e.target.closest('.ck');
    if (l.grupo) {
      const c = cartao(l.cartao_id);
      if (!noCk) location.hash = `#/cartoes/${l.cartao_id}/${l.fatura}`;
      else if (l.pago) desfazerPagamento(c, l.fatura);
      else pagarFatura(c, { mes: l.fatura, falta: l.valor });
      return;
    }
    if (l.especie === 'acerto') { if (e.target.closest('button')) location.hash = '#/dois'; return; }
    e.target.closest('.ck') ? pagar(l, e.target.closest('.ck')) : e.target.closest('[data-valor]') ? editarValor(l) : e.target.closest('.abrir') && abrirLancamento(l);
  });
}

/* ---------- resumo ---------- */
let linhaDoMes, verRank = 'pago', pedidoAtual = 0;
TELAS[''] = async (el, _, mudou) => {
  if (mudou || !$('.hero.cheia', el)) {
    por(el, html`<section class="hero cheia">${topo1()}
      <div class="trio"><button type="button" data-saldo><small>Inicial</small>${contador(null, 'v-ini')}</button><button type="button" class="g" data-saldo><small>Saldo${ic('question')}</small>${contador(null, 'v-sal')}</button><button type="button" data-saldo><small>Previsto</small>${contador(null, 'v-pre')}</button></div>
      <div class="grafico-mes"></div></section><div class="pagina duas" id="corpo"></div>`);
    linhaDoMes = new LinhaMes($('.grafico-mes', el));
  }
  const eu = ++pedidoAtual, chave = 'r' + VJ.mes;
  const ver = (r) => {
    correr($('.v-ini', el), r.totais.inicial); correr($('.v-sal', el), r.totais.saldo, .9); correr($('.v-pre', el), r.totais.previsto);
    $('.trio', el).classList.toggle('longo', ['inicial', 'saldo', 'previsto'].reduce((s, k) => s + num(r.totais[k]).length, 0) > 23);
    linhaDoMes.mostrar(r);
    corpoResumo($('#corpo', el), { ...r, pendentes: agruparFaturas(r.pendentes) });
  };
  if (VJ.cache[chave]) return ver(VJ.cache[chave]);
  try {
    const r = await buscar(chave, 'resumo', { mes: VJ.mes });
    if (eu === pedidoAtual && VJ.tela === '') ver(r);
  } catch (e) { if (eu === pedidoAtual) semDados(e); }
};
function corpoResumo(el, r) {
  const m = r.mov, a = r.anterior, temMov = m.rec_prev || m.des_prev || r.pendentes.length;
  const barra = (v, t, c) => html`<div class="fio" style="--c:var(${c})"><i style="width:${t ? Math.min(100, v / t * 100) : 0}%"></i></div><p class="de">de ${din(t)}</p>`;
  const totPend = r.pendentes.reduce((s, l) => s + (l.tipo === 'despesa' ? l.valor : 0), 0), nDesp = r.pendentes.filter((l) => l.tipo === 'despesa').length;
  const cats = r.categorias.map((c) => ({ ...c, v: c[verRank] })).filter((c) => c.v).sort((x, y) => y.v - x.v), totCat = cats.reduce((s, c) => s + c.v, 0);
  const ate = mesa.matches ? 7 : 4, ultimo = r.fluxo.some((f) => f.receitas || f.despesas);
  por(el, html`${faixaAssinatura()}<div class="folga">${resumoImportar()}${lembreteFecho(r)}
    <section class="papel trio-mov" aria-label="Movimento do mês">
      <button type="button" data-f="receita"><small>Receitas</small>${din(m.rec, 'receita')}${barra(m.rec, m.rec_prev, '--g-receita')}</button>
      <button type="button" data-f="despesa"><small>Despesas</small>${din(m.des, 'despesa')}${barra(m.des, m.des_prev, '--g-despesa')}</button>
      <div><small>Balanço</small>${din(m.rec - m.des)}${a.rec_prev || a.des_prev ? html`<p class="de" style="margin-top:0">${MESES[somaMes(r.mes, -1).slice(5) - 1].slice(0, 3)}: ${din(a.rec - a.des)}</p>` : ''}</div></section>
    ${!temMov && html`<section class="papel vazio">${marca()}<span>Nada em ${nomeMes(r.mes).toLowerCase()}</span><button type="button" class="bt cheio" data-lancar>${ic('plus')}Lançar</button></section>`}
    ${r.pendentes.length > 0 && html`<section class="bloco"><header><h2>${nDesp ? html`${nDesp} ${nDesp > 1 ? 'despesas pendentes' : 'despesa pendente'}: ${din(totPend, 'despesa')}` : 'Pendentes'}</h2>${r.pendentes.length > ate && html`<button type="button" class="bt texto" data-f="pendentes">Ver ${r.pendentes.length}</button>`}</header>
      <div class="papel pend">${r.pendentes.slice(0, ate).map((l) => linhaLanc(l, { dia: true }))}</div></section>`}
    ${resumoLuz(r.energia)}${resumoComb(r.combustivel)}${resumoNotas(r.notas)}
    ${r.categorias.length > 0 && html`<section class="bloco"><header><h2>Ranking de categorias</h2>${seg('rank', [['pago', 'Pago'], ['total', 'Previsto']], verRank, 'mini')}</header>
      <div class="papel rank">${cats.length ? cats.slice(0, 7).map((c) => { const k = categoria(c.id); return html`<button type="button" data-cat="${c.id || 0}">${disco(k?.icone || 'tag', k?.cor || '#7A8699', 'p')}<b>${k?.nome || 'Sem categoria'}</b>${din(c.v)}<span class="fio" style="--c:${k?.cor || '#7A8699'}"><i style="width:${c.v / cats[0].v * 100}%"></i></span></button>`; }) : html`<div class="vazio">Nada pago ainda</div>`}</div></section>`}
    <section class="bloco so-largo"><header><h2>Contas</h2></header><div class="papel"><table class="tabela"><thead><tr><th>Conta</th><th>Receitas</th><th>Despesas</th><th>Saldo</th><th>Previsto</th></tr></thead><tbody>${r.contas.map((c) => html`<tr data-conta="${c.id}"><td><span class="nomeconta">${disco(TIPO_CONTA[c.tipo][1], c.cor, 'p')}${c.nome}</span></td><td>${din(c.receitas)}</td><td>${din(c.despesas)}</td><td><b>${din(c.saldo, c.saldo < 0 && 'despesa')}</b></td><td>${din(c.previsto, c.previsto < 0 && 'despesa')}</td></tr>`)}</tbody>
      ${r.contas.length > 1 && html`<tfoot><tr><td>Total</td><td>${din(r.contas.reduce((s, c) => s + c.receitas, 0))}</td><td>${din(r.contas.reduce((s, c) => s + c.despesas, 0))}</td><td>${din(r.totais.saldo)}</td><td>${din(r.totais.previsto)}</td></tr></tfoot>`}</table></div></section>
  </div><div class="par-colunas"><div class="folga">${resumoDois(r)}
    ${r.orcamento.itens.length > 0 && html`<section class="bloco"><header><h2>Orçamento</h2><button type="button" class="bt texto" data-ir-para="orcamentos">Ver todos</button></header><div class="papel orcs"><div class="orc-total"><span>${sobra({ valor: r.orcamento.totais.orcado, total: r.orcamento.totais.total })}</span><span class="det">${din(r.orcamento.totais.total)} de ${din(r.orcamento.totais.orcado)}</span>${barraOrc({ valor: r.orcamento.totais.orcado, ...r.orcamento.totais }, r.mes)}</div>${r.orcamento.itens.slice(0, 3).map((o) => linhaOrc(o, r.mes))}</div></section>`}
    ${r.faturas.length > 0 && html`<section class="bloco"><header><h2>Faturas</h2></header>${listaCartoes(r.faturas)}</section>`}
    <section class="bloco so-estreito"><header><h2>Contas</h2></header><div class="papel">${r.contas.map((c) => html`<button type="button" class="item" data-conta="${c.id}">${disco(TIPO_CONTA[c.tipo][1], c.cor)}<span class="meio"><b>${c.nome}</b></span><span class="fim">${din(c.saldo, c.saldo < 0 && 'despesa')}${c.previsto !== c.saldo && html`<small>Previsto ${din(c.previsto)}</small>`}</span></button>`)}</div></section>
    ${objetivosAtivos().length > 0 && html`<section class="bloco"><header><h2>Objetivos</h2><button type="button" class="bt texto" data-ir-para="objetivos">Ver todos</button></header><div class="papel">${objetivosAtivos().slice(0, 4).map((o) => html`<button type="button" class="item" data-obj="${o.id}">${disco(o.icone, o.cor)}<span class="meio"><b>${o.nome}</b><span class="fio" style="--c:${o.cor};margin-top:5px"><i style="width:${Math.max(0, Math.min(100, o.guardado / o.valor * 100))}%"></i></span></span><span class="fim">${din(o.guardado)}<small>de ${din(o.valor)}</small></span></button>`)}</div></section>`}
    </div><div class="folga">${m.des_prev > 0 && html`<section class="bloco"><header><h2>Despesas por recorrência</h2></header><div class="papel">${rosca(r.recorrencia, 'total')}</div></section>`}
    ${ultimo && html`<section class="bloco"><header><h2>Fluxo de caixa</h2><button type="button" class="bt texto" data-ir-para="relatorios">Relatórios</button></header><div class="papel fluxo"></div></section>`}
  </div></div>`);
  $$('.seg', el).forEach((s) => ligarSeg(s, (v) => { verRank = v; corpoResumo(el, r); }));
  if (ultimo) fluxo($('.fluxo', el), r.fluxo, r.mes);
  const p = $('.pend', el);
  if (p) ligarLancs(p, r.pendentes);
  if (r.notas?.length) { colunasNotas($('.notas', el), r.notas); ligarNotas($('.notas', el), (id) => r.notas.find((n) => n.id === id)); }
  el.onclick = (e) => {
    const f = e.target.closest('[data-f]'), c = e.target.closest('[data-conta]'), k = e.target.closest('[data-cat]');
    const v = e.target.closest('[data-ir-para]'), o = e.target.closest('[data-obj]');
    if (v || e.target.closest('[data-orc]')) location.hash = '#/' + (v ? v.dataset.irPara : 'orcamentos');
    if (o) location.hash = '#/objetivos/' + o.dataset.obj;
    if (e.target.closest('[data-assinatura]')) abrirAssinatura();
    if (f) { filtro = { ...FILTRO, tipo: f.dataset.f }; location.hash = '#/lancamentos'; }
    if (k) { filtro = { ...FILTRO, cat: Number(k.dataset.cat) }; location.hash = '#/lancamentos'; }
    if (c) { filtro = { ...FILTRO, conta: Number(c.dataset.conta) }; location.hash = '#/lancamentos'; }
  };
}

/* ---------- lançamentos ---------- */
const FILTRO = { tipo: 'todos', conta: 0, cartao: 0, cat: null, dia: '', q: '' };
let filtro = { ...FILTRO };
TELAS.lancamentos = async (el, _, mudou) => {
  if (mudou || !$('.lista-l', el)) {
    por(el, html`<section class="hero" style="padding-bottom:14px">${topo1()}</section><div class="pagina estreita">
      <div class="folga" style="gap:14px"><div style="display:flex;gap:10px"><label class="busca">${ic('magnifying-glass')}<input type="search" placeholder="Buscar" aria-label="Buscar" value="${filtro.q}"></label></div><div class="filtros"></div></div><div class="lista-l"></div></div>`);
    let t;
    $('.busca input', el).addEventListener('input', (e) => { filtro.q = e.target.value; clearTimeout(t); t = setTimeout(() => TELAS.lancamentos(el, _, false), 300); });
    $('.filtros', el).addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (e.target.closest('[data-limpa]')) { filtro.conta = 0; filtro.cat = null; } else if (b) filtro.tipo = b.dataset.v; else return;
      TELAS.lancamentos(el, _, false);
    });
  }
  const nomeExtra = filtro.conta ? conta(filtro.conta)?.nome : filtro.cat !== null ? categoria(filtro.cat)?.nome || 'Sem categoria' : '';
  por($('.filtros', el), html`${nomeExtra && html`<button type="button" class="chip" data-limpa aria-pressed="true">${nomeExtra}${ic('x')}</button>`}${[['todos', 'Todos'], ['despesa', 'Despesas'], ['receita', 'Receitas'], ['transferencia', 'Transferências'], ['pendentes', 'Pendentes']].map(([v, n]) => html`<button type="button" class="chip" data-v="${v}" aria-pressed="${filtro.tipo === v}">${n}</button>`)}`);
  const eu = ++pedidoAtual, busca = filtro.q.trim().length > 1, chave = 'l' + VJ.mes;
  let r = !busca && VJ.cache[chave];
  if (!r) {
    try { r = busca ? await pedir('buscar', { q: filtro.q.trim() }) : await buscar(chave, 'lancamentos', { mes: VJ.mes }); } catch (e) { if (eu === pedidoAtual) semDados(e); return; }
    if (eu !== pedidoAtual || VJ.tela !== 'lancamentos') return;
  }
  const passa = (l) => (filtro.tipo === 'todos' || (filtro.tipo === 'pendentes' ? !l.pago : l.tipo === filtro.tipo)) && (!filtro.conta || l.conta_id === filtro.conta || l.conta_destino_id === filtro.conta)
    && (filtro.cat === null || (l.tipo === 'despesa' && (filtro.cat ? l.categoria_id === filtro.cat || categoria(l.categoria_id)?.pai_id === filtro.cat : !l.categoria_id)));
  const arrumar = (ls) => busca || filtro.cat !== null ? ls.filter((l) => passa(l) && l.especie !== 'pagamento') : agruparFaturas(ls.filter(passa));
  const lista = arrumar(r.lista), atras = arrumar(r.atrasados || []), dias = Map.groupBy ? Map.groupBy(lista, (l) => busca ? l.data : l.ref) : lista.reduce((m, l) => m.set(busca ? l.data : l.ref, [...(m.get(busca ? l.data : l.ref) || []), l]), new Map());
  const soma = (ls) => ls.reduce((s, l) => s + (l.tipo === 'receita' ? l.valor : l.tipo === 'despesa' ? -l.valor : 0), 0);
  // No mês atual, o que já aconteceu vem primeiro; o que ainda vem fica no fim, em ordem de data.
  const separa = !busca && VJ.mes === mesDe(hoje()), passados = [...dias].filter(([d]) => !separa || d <= hoje()), proximos = separa ? [...dias].filter(([d]) => d > hoje()).reverse() : [];
  const secao = ([d, ls]) => html`<section><div class="dia"><span>${busca ? curta(d) : nomeDia(d)}</span>${din(soma(ls))}</div><div class="papel">${ls.map((l) => linhaLanc(l))}</div></section>`;
  const novo = document.createElement('div');
  novo.className = 'lista-l dias';
  por(novo, lista.length || atras.length ? html`${atras.length > 0 && html`<section><div class="dia despesa"><span>Atrasados</span>${din(soma(atras))}</div><div class="papel">${atras.map((l) => linhaLanc(l))}</div></section>`}
    ${passados.map(secao)}${proximos.length > 0 && html`<h2 style="padding:6px 4px 0">Próximos</h2>`}${proximos.map(secao)}`
    : html`<div class="papel vazio">${marca()}<span>${busca ? 'Nada encontrado' : `Nada em ${nomeMes(VJ.mes).toLowerCase()}`}</span>${!busca && html`<button type="button" class="bt cheio" data-lancar="${filtro.tipo === 'receita' || filtro.tipo === 'transferencia' ? filtro.tipo : 'despesa'}">${ic('plus')}Lançar</button>`}</div>`);
  ligarLancs(novo, [...lista, ...atras]);
  $('.lista-l', el).replaceWith(novo);
};

/* ---------- contas ---------- */
TELAS.contas = (el) => {
  const ativas = contasAtivas(), velhas = VJ.e.contas.filter((c) => c.arquivada), total = ativas.reduce((s, c) => s + (c.no_total ? c.saldo : 0), 0);
  const antes = $('.v-tot', el)?.dataset.c, reserva = (id) => objetivosAtivos().reduce((s, o) => s + (o.conta_id === id ? o.guardado : 0), 0);
  por(el, html`<section class="hero" style="padding-bottom:24px">${html`<div class="linha1"><button type="button" class="trocar" data-perfis><span class="pessoas">${perfilAtual().membros.map((m) => pessoa(m))}</span>${perfilAtual().nome}${ic('caret-down')}</button><button type="button" class="redondo" data-olho aria-label="Esconder valores" aria-pressed="${VJ.oculto}">${ic(VJ.oculto ? 'eye-slash' : 'eye')}</button></div>`}
    <div class="trio" style="grid-template-columns:1fr"><div class="g"><small>Saldo nas contas</small>${contador(antes ? Number(antes) : null, 'v-tot')}</div></div></section>
    <div class="pagina estreita"><section class="bloco"><header><h2>Contas</h2><button type="button" class="bt texto" data-nova>${ic('plus')}Nova</button></header>
      <div class="papel">${ativas.map((c) => html`<button type="button" class="item" data-c="${c.id}"><span class="com-quem">${disco(TIPO_CONTA[c.tipo][1], c.cor)}${donoDe(c)}</span><span class="meio"><b>${c.nome}</b><span class="sub"><span>${TIPO_CONTA[c.tipo][0]}</span>${!c.no_total && html`<span class="selo">Fora do total</span>`}</span>${reserva(c.id) > 0 && html`<span class="sub"><span class="selo ${reserva(c.id) > c.saldo && 'atraso'}" title="Em objetivos">${ic('target')}${din(reserva(c.id))}</span></span>`}</span><span class="fim">${din(c.saldo, c.saldo < 0 && 'despesa')}</span></button>`)}</div></section>
      <section class="bloco"><header><h2>Cartões</h2><button type="button" class="bt texto" data-novo-cartao>${ic('plus')}Novo</button></header>${cartoesAtivos().length > 0 && listaCartoes(cartoesAtivos().map((c) => ({ cartao_id: c.id, ...c.fatura })))}</section>
      <div class="${ativas.length > 1 && 'dupla'}">${ativas.length > 1 && html`<button type="button" class="bt leve largo" data-lancar="transferencia">${ic('arrows-left-right')}Transferir</button>`}<button type="button" class="bt leve largo" data-extrato>${ic('tray-arrow-down')}Extrato</button></div>
      ${velhas.length > 0 && html`<section class="bloco"><header><h2>Arquivadas</h2></header><div class="papel">${velhas.map((c) => html`<div class="item">${disco(TIPO_CONTA[c.tipo][1], '#7A8699')}<span class="meio"><b>${c.nome}</b></span><button type="button" class="bt texto" data-volta="${c.id}">Reativar</button></div>`)}</div></section>`}</div>`);
  correr($('.v-tot', el), total);
  $('.pagina', el).addEventListener('click', (e) => {
    const c = e.target.closest('[data-c]'), v = e.target.closest('[data-volta]');
    if (c) abrirSaldo({ conta_id: Number(c.dataset.c), mes: mesDe(hoje()) });
    if (e.target.closest('[data-nova]')) editarConta();
    if (e.target.closest('[data-extrato]')) abrirExtrato();
    if (e.target.closest('[data-novo-cartao]')) editarCartao();
    if (v) mudar('conta_reativar', { id: Number(v.dataset.volta) }).catch(falhou);
  });
};

/* ---------- categorias ---------- */
let tipoCat = 'despesa';
TELAS.categorias = (el) => {
  const todas = VJ.e.categorias.filter((c) => c.tipo === tipoCat), pais = todas.filter((c) => !c.pai_id && !c.arquivada), velhas = todas.filter((c) => c.arquivada && !c.pai_id);
  por(el, html`<div class="pagina estreita" style="padding-top:calc(18px + env(safe-area-inset-top))"><section class="bloco"><header><h2 style="font-size:26px">Categorias</h2><button type="button" class="bt texto" data-nova>${ic('plus')}Nova</button></header>
    ${seg('tipo', [['despesa', 'Despesas'], ['receita', 'Receitas']], tipoCat)}</section>
    <div class="papel">${pais.map((c) => { const f = todas.filter((x) => x.pai_id === c.id && !x.arquivada); return html`<div class="item">${disco(c.icone, c.cor)}<span class="meio"><b>${c.nome}</b>${f.length > 0 && html`<span style="display:flex;flex-wrap:wrap;gap:6px;padding:5px 0 3px">${f.map((x) => html`<button type="button" class="chip" style="min-height:36px;padding:0 12px;font-size:14px;position:relative;z-index:1" data-k="${x.id}">${x.nome}</button>`)}</span>`}</span>${ic('caret-right')}<button type="button" class="abrir" data-k="${c.id}" aria-label="Editar ${c.nome}"></button></div>`; })}</div>
    ${velhas.length > 0 && html`<section class="bloco"><header><h2>Arquivadas</h2></header><div class="papel">${velhas.map((c) => html`<div class="item">${disco(c.icone, '#7A8699')}<span class="meio"><b>${c.nome}</b></span><button type="button" class="bt texto" data-volta="${c.id}">Reativar</button></div>`)}</div></section>`}</div>`);
  ligarSeg($('.seg', el), (v) => { tipoCat = v; setTimeout(() => TELAS.categorias(el), calmo ? 0 : 220); });
  $('.pagina', el).addEventListener('click', (e) => {
    const k = e.target.closest('[data-k]'), v = e.target.closest('[data-volta]');
    if (k) editarCategoria(categoria(Number(k.dataset.k)));
    if (e.target.closest('[data-nova]')) editarCategoria({ tipo: tipoCat });
    if (v) mudar('categoria_reativar', { id: Number(v.dataset.volta) }).catch(falhou);
  });
};
