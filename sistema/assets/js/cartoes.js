'use strict';
/* Cartões: carteira, faturas e pagamento. O calendário repete as contas de app/cartoes.php. */
const cartao = (id) => (VJ.e.cartoes || []).find((c) => c.id === id);
const cartoesAtivos = () => (VJ.e.cartoes || []).filter((c) => !c.arquivado);
const diaNoMes = (m, d) => { const [a, b] = m.split('-').map(Number); return `${m}-${String(Math.min(d, new Date(a, b, 0).getDate())).padStart(2, '0')}`; };
const faturaDe = (c, data) => { let m = mesDe(data); if (data >= diaNoMes(m, c.fechamento)) m = somaMes(m, 1); return c.vencimento > c.fechamento ? m : somaMes(m, 1); };
const ESTADO = { aberta: 'Aberta', fechada: 'Fechada', atrasada: 'Atrasada', paga: 'Paga', futura: 'Futura', vazia: 'Sem compras' };
const seloEstado = (e) => html`<span class="selo estado ${e}">${ESTADO[e]}</span>`;
/** Cor clara pede letra escura. */
const clara = (h) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b > .3; };

function plastico(c, { i = 0 } = {}) {
  const livre = c.limite - c.usado, pct = c.limite ? Math.max(0, Math.min(100, c.usado / c.limite * 100)) : 0;
  return html`<button type="button" class="plastico ${clara(c.cor) && 'claro'}" style="--c:${c.cor}" data-cartao="${c.id}" data-i="${i}"><svg class="filete" viewBox="0 0 330 208" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><path d="M96 208 236 62l-32-18L330 4v112l-32-18-106 110z"/></svg>
    <span class="cima"><b>${c.nome}</b>${ic('contactless-payment')}</span>
    <span class="baixo">${c.limite > 0 ? html`<span><small>Disponível</small>${din(livre)}</span>` : html`<span></span>`}<span class="datas"><small>Fecha ${c.fechamento}</small><small>Vence ${c.vencimento}</small></span></span>
    ${c.limite > 0 && html`<span class="fio"><i style="width:${pct}%"></i></span>`}</button>`;
}

let aberto = { id: 0, fat: '' };
TELAS.cartoes = async (el, resto, mudou) => {
  const cs = cartoesAtivos();
  if (resto.length) aberto = { id: Number(resto[0]) || 0, fat: resto[1] || '' };
  if (!cs.some((c) => c.id === aberto.id)) aberto = { id: cs[0]?.id || 0, fat: '' };
  const velhos = VJ.e.cartoes.filter((c) => c.arquivado);
  // A carteira só é refeita quando muda; assim a rolagem não pula.
  const marcaAtual = JSON.stringify(VJ.e.cartoes.map((c) => ({ ...c, fatura: mesa.matches ? c.aberto : 0 }))) + VJ.e.perfil;
  if (mudou || $('.carteira', el)?.dataset.m !== marcaAtual) {
    const antes = $('.carteira', el)?.scrollLeft || 0, novo = !$('.carteira', el);
    por(el, html`<section class="hero hero-cartoes" style="padding-bottom:22px"><div class="linha1"><button type="button" class="trocar" data-perfis><span class="pessoas">${perfilAtual().membros.map((m) => pessoa(m))}</span>${perfilAtual().nome}${ic('caret-down')}</button><button type="button" class="redondo" data-olho aria-label="Esconder valores" aria-pressed="${VJ.oculto}">${ic(VJ.oculto ? 'eye-slash' : 'eye')}</button></div>
      <div class="carteira">${cs.map((c, i) => plastico(c, { i }))}<button type="button" class="plastico novo" data-novo-cartao>${ic('plus')}<b>Novo cartão</b></button></div>${mesa.matches && cs.length > 0 && somaCartoes(cs)}</section>
      <div class="pagina ${mesa.matches ? 'com-lado' : 'estreita'}" id="fatura"></div>
      ${velhos.length > 0 && html`<div class="pagina estreita"><section class="bloco"><header><h2>Arquivados</h2></header><div class="papel">${velhos.map((c) => html`<div class="item">${disco('credit-card', '#7A8699')}<span class="meio"><b>${c.nome}</b></span><button type="button" class="bt texto" data-volta-cartao="${c.id}">Reativar</button></div>`)}</div></section></div>`}`);
    const cart = $('.carteira', el);
    cart.dataset.m = marcaAtual;
    cart.scrollLeft = antes;
    if (novo && !calmo) gsap.from(cart.children, { y: 46, rotate: 3, opacity: 0, duration: .55, stagger: .07, ease: 'power3.out', clearProps: 'transform,opacity' });
    let t;
    const centrar = () => { // o cartão no meio é o escolhido
      if (cart.scrollWidth <= cart.clientWidth + 4) return;
      const meio = cart.getBoundingClientRect().left + cart.clientWidth / 2;
      const p = $$('[data-cartao]', cart).reduce((a, b) => { const d = (x) => { const r = x.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - meio); }; return d(b) < d(a) ? b : a; });
      escolherCartao(Number(p.dataset.cartao), false);
    };
    cart.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => { if (cart.dataset.solta) delete cart.dataset.solta; else if (cs.length) centrar(); }, 140); }, { passive: true });
    if (novo || resto.length) { const p = $(`[data-cartao="${aberto.id}"]`, cart); if (p) { cart.dataset.solta = 1; p.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }); setTimeout(() => delete cart.dataset.solta, 260); } }
  }
  el.onclick = async (e) => {
    const b = e.target.closest('[data-cartao]'), v = e.target.closest('[data-volta-cartao]');
    if (e.target.closest('[data-novo-cartao]')) editarCartao();
    if (b) escolherCartao(Number(b.dataset.cartao), true);
    if (v) mudar('cartao_reativar', { id: Number(v.dataset.voltaCartao) }).catch(falhou);
  };
  marcarCartao();
  if (aberto.id) verFatura(); else $('#fatura', el)?.replaceChildren();
};
const marcarCartao = () => $$('.carteira [data-cartao]').forEach((p) => p.setAttribute('aria-pressed', Number(p.dataset.cartao) === aberto.id));
function escolherCartao(id, rolar) {
  if (rolar) { const c = $('.carteira'); c.dataset.solta = 1; $(`[data-cartao="${id}"]`, c).scrollIntoView({ inline: 'center', block: 'nearest', behavior: calmo ? 'auto' : 'smooth' }); setTimeout(() => delete c.dataset.solta, 700); }
  if (id === aberto.id) return;
  aberto = { id, fat: '' };
  marcarCartao();
  verFatura();
}

let pedidoFatura = 0;
async function verFatura() {
  const el = $('#fatura'), c = cartao(aberto.id), eu = ++pedidoFatura, fat = aberto.fat || c.fatura.mes, chave = `f${c.id}-${fat}`;
  let r = VJ.cache[chave];
  if (!r) {
    try { r = await pedir('fatura', { cartao_id: c.id, fatura: fat }); VJ.cache[chave] = r; } catch (e) { if (eu === pedidoFatura) falhou(e); return; }
  }
  if (eu !== pedidoFatura || VJ.tela !== 'cartoes' || !el.isConnected) return;
  aberto.fat = fat;
  const f = r.fatura, max = Math.max(1, ...r.barras.map((b) => b.total)), antes = $('.tira', el)?.scrollLeft, mesmo = el.dataset.c === String(c.id);
  const botoes = c.espelho ? html`<div class="acoes-fatura">${membro(c.dono_id) && html`<span class="veio">${pessoa(membro(c.dono_id))}<span>Pessoal de ${primeiro(membro(c.dono_id))}</span></span>`}${donoDaqui(c.dono_id) && html`<button type="button" class="bt leve" data-la>${ic('pencil-simple')}Abrir no Pessoal</button>`}</div>` : html`<div class="acoes-fatura">${f.falta > 0 && html`<button type="button" class="bt cheio" data-pagar>${ic('check')}Pagar</button>`}${(f.estado === 'paga' || r.adiantado > 0 || (f.total > 0 && f.falta === 0)) && html`<button type="button" class="bt leve" data-reabrir>${ic('arrow-u-up-left')}Desfazer pagamento</button>`}<button type="button" class="bt leve" data-comprar>${ic('plus')}Compra</button><button type="button" class="redondo" data-editar aria-label="Editar cartão">${ic('pencil-simple')}</button></div>`;
  por(el, mesa.matches ? faturaMesa(c, r, fat, botoes) : html`<section class="papel fatura" style="--c:${c.cor}">
      <div class="tira" role="group" aria-label="Faturas">${r.barras.map((b) => html`<button type="button" data-fat="${b.mes}" class="${b.estado}" aria-pressed="${b.mes === fat}" aria-label="${nomeMes(b.mes)}, ${num(b.total)}"><i style="height:${b.total > 0 ? Math.max(5, b.total / max * 58) : 3}px"></i><span>${MESES[b.mes.slice(5) - 1].slice(0, 3)}</span></button>`)}</div>
      <div class="resumo-fatura"><div><small>Fatura de ${nomeMes(fat).toLowerCase()}</small>${din(f.total, 'g')}</div>${seloEstado(f.estado)}</div>
      <div class="datas-fatura"><span>Fecha ${curta(f.fecha)}</span><span class="${f.estado === 'atrasada' && 'despesa'}">Vence ${curta(f.vence)}</span>${r.adiantado > 0 && f.falta > 0 && html`<span>Falta <b>${din(f.falta)}</b></span>`}</div>
      ${botoes}</section>
    ${r.lista.length > 0 ? html`<section class="bloco"><header><h2>Compras</h2><span style="color:var(--tinta2);font-weight:500">${r.lista.length}</span></header><div class="papel compras">${r.lista.map((l) => linhaLanc(l, { compra: true }))}</div></section>` : ''}`);
  el.dataset.c = c.id;
  const tira = $('.tira', el), sel = $('[aria-pressed=true]', tira);
  if (mesmo && antes != null) tira.scrollLeft = antes;
  const alvo = sel.offsetLeft - tira.clientWidth / 2 + sel.offsetWidth / 2;
  if (sel.offsetLeft < tira.scrollLeft + 20 || sel.offsetLeft + sel.offsetWidth > tira.scrollLeft + tira.clientWidth - 20 || !mesmo) tira.scrollTo({ left: alvo, behavior: mesmo && !calmo ? 'smooth' : 'instant' });
  if (!mesmo && !calmo) gsap.from($$('.tira i', el), { scaleY: 0, transformOrigin: '50% 100%', duration: .5, stagger: .025, ease: 'power3.out', clearProps: 'transform' });
  const compras = $('.compras', el);
  if (compras) ligarLancs(compras, r.lista);
  if (mesa.matches && $('.parc', el)) ligarLancs($('.parc', el).parentNode, r.lista);
  el.onclick = async (e) => {
    const b = e.target.closest('[data-fat]');
    if (b) { aberto.fat = b.dataset.fat; $$('.tira button', el).forEach((x) => x.setAttribute('aria-pressed', x === b)); verFatura(); }
    if (e.target.closest('[data-pagar]')) pagarFatura(c, f);
    if (e.target.closest('[data-la]')) irAoPessoal(`f${c.espelho}/${fat}`);
    if (e.target.closest('[data-reabrir]')) desfazerPagamento(c, fat);
    if (e.target.closest('[data-comprar]')) lancar({ cartao_id: c.id });
    if (e.target.closest('[data-editar]')) editarCartao(c);
    const k = e.target.closest('[data-cat]');
    if (k) { filtro = { ...FILTRO, cartao: c.id, cat: Number(k.dataset.cat) }; VJ.mes = fat; location.hash = '#/lancamentos'; }
  };
}
async function desfazerPagamento(c, fat) {
  if (c.espelho) return daFora(c, `f${c.espelho}/${fat}`);
  if (!await perguntar(`Desfazer o pagamento de ${nomeMes(fat).toLowerCase()}?`, [{ nome: 'Desfazer', valor: 1, cl: 'leve perigo' }])) return;
  try { await mudar('fatura_reabrir', { cartao_id: c.id, fatura: fat }); avisar('Pagamento desfeito'); } catch (x) { falhou(x); }
}
function pagarFatura(c, f) {
  if (c.espelho) return daFora(c, `f${c.espelho}/${f.mes}`);
  const fo = folha(`Pagar ${c.nome}`, html`<form class="forma" autocomplete="off"><div class="valorzao" style="--cor:var(--tinta)"><span>R$</span><input name="valor" inputmode="numeric" placeholder="0,00" aria-label="Valor" data-solto="1" value="${num(f.falta)}"></div>
    <div class="dupla"><label class="campo"><span>Conta</span><select name="conta_id">${opcoesConta(c.conta_id)}</select></label>${campo('data', 'Data', { tipo: 'date', valor: hoje(), max: hoje(), required: true })}</div>
    <button class="bt cheio" type="submit">Pagar</button></form>`, { classe: 'pequena' });
  const forma = $('form', fo.el);
  ligarDinheiro(forma.elements.valor);
  ligarForma(forma, async (d) => {
    const v = Math.abs(lerDin(d.valor));
    await mudar('fatura_pagar', { cartao_id: c.id, fatura: f.mes, valor: v, conta_id: d.conta_id, data: d.data });
    await fo.fechar();
    avisar(v < f.falta ? 'Pagamento salvo' : 'Fatura paga');
  });
}
function editarCartao(c = {}) {
  if (c.espelho) return daFora(c, `f${c.espelho}/${c.fatura?.mes || ''}`);
  const v = { nome: '', cor: CORES[2], limite: 0, fechamento: '', vencimento: '', conta_id: contasLivres()[0]?.id, ...c };
  const dias = (s) => [html`<option value="" ${!s && new Trecho('selected')} disabled>Dia</option>`, ...Array.from({ length: 31 }, (_, i) => html`<option value="${i + 1}" ${i + 1 === s && new Trecho('selected')}>${i + 1}</option>`)];
  const f = folha(c.id ? 'Cartão' : 'Novo cartão', html`<form class="forma" autocomplete="off"><div class="amostra-cartao"></div>
    ${campo('nome', 'Nome', { valor: v.nome, required: true, maxlength: 40 })}
    <label class="campo"><span>Limite</span><input name="limite" inputmode="numeric" placeholder="0,00" value="${v.limite ? num(v.limite) : ''}"></label>
    <div class="dupla"><label class="campo"><span>Fecha no dia</span><select name="fechamento" data-modo="dias" required>${dias(v.fechamento)}</select></label><label class="campo"><span>Vence no dia</span><select name="vencimento" data-modo="dias" required>${dias(v.vencimento)}</select></label></div>
    <div class="${osDois() && 'dupla'}"><label class="campo"><span>Conta que paga</span><select name="conta_id">${opcoesConta(v.conta_id)}</select></label>${campoDono(v.dono_id)}</div>
    <div><span class="rotulo">Cor</span><div class="cores">${CORES.map((x) => html`<button type="button" style="--c:${x}" data-cor="${x}" aria-pressed="${x === v.cor}" aria-label="Cor ${x}">${ic('check')}</button>`)}</div></div>
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`,
  { botao: c.id && html`<button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  const forma = $('form', f.el), el = forma.elements;
  const ver = () => {
    por($('.amostra-cartao', forma), plastico({ id: 0, nome: el.nome.value || 'Cartão', cor: v.cor, limite: lerDin(el.limite.value), usado: c.usado || 0, fechamento: el.fechamento.value, vencimento: el.vencimento.value }));
    $('.plastico', forma).tabIndex = -1;
  };
  ligarDinheiro(el.limite);
  forma.addEventListener('input', ver);
  forma.addEventListener('click', (e) => { const b = e.target.closest('[data-cor]'); if (b) { v.cor = b.dataset.cor; $$('[data-cor]', forma).forEach((x) => x.setAttribute('aria-pressed', x === b)); ver(); } });
  ver();
  ligarForma(forma, async (d) => {
    const antes = VJ.e.cartoes.map((x) => x.id), r = await pedir('cartao_salvar', { ...d, id: c.id, limite: Math.abs(lerDin(d.limite)), cor: v.cor });
    Object.assign(VJ.e, { contas: r.contas, categorias: r.categorias, cartoes: r.cartoes });
    VJ.cache = {};
    const novo = r.cartoes.find((x) => !antes.includes(x.id));
    if (novo) aberto = { id: novo.id, fat: '' };
    await f.fechar();
    if (VJ.tela === 'cartoes') telaDe('cartoes')($('#tela'), [], !!novo); else if (novo) location.hash = '#/cartoes'; else VJ.atualizar();
    avisar('Salvo');
  });
  $('[data-apagar]', f.el)?.addEventListener('click', async () => {
    if (await perguntar(`Apagar ${c.nome}?`, [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }])) mudar('cartao_apagar', { id: c.id }).then(() => { f.fechar(); avisar('Cartão apagado'); }).catch(falhou);
  });
}

/* ---------- fatura como uma linha só nas listas ---------- */
/** Junta as compras de cada fatura; o resto passa como veio. */
function agruparFaturas(lista) {
  const g = new Map(), r = [];
  lista.forEach((l) => {
    if (!l.cartao_id) { r.push(l); return; }
    const k = `${l.cartao_id}/${l.fatura}/${l.ref}/${l.pago}`;
    if (!g.has(k)) { const x = { ...l, id: k, grupo: true, valor: 0 }; g.set(k, x); r.push(x); }
    g.get(k).valor += l.valor;
  });
  return r.filter((l) => !l.grupo || l.valor !== 0);
}
function linhaFatura(l, { dia = false } = {}) {
  const c = cartao(l.cartao_id), atraso = !l.pago && l.ref < hoje();
  return html`<div class="item" data-l="${l.id}">${disco('credit-card', c?.cor || '#7A8699')}
    <span class="meio"><b>Fatura ${c?.nome}</b><span class="sub">${atraso ? html`<span class="selo atraso">${ic('warning-circle')}${curta(l.ref)}</span>` : html`<span class="fixo">${dia ? curta(l.ref) : nomeMes(l.fatura)}</span>`}</span></span>
    <span class="fim">${din(l.valor, 'despesa')}</span><button type="button" class="abrir" aria-label="Abrir fatura ${c?.nome}"></button>
    <button type="button" class="ck" aria-pressed="${!!l.pago}" aria-label="Pago"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l5 5L19 7"/></svg></button></div>`;
}
/** Cartões no resumo do mês e na tela de contas. */
const listaCartoes = (fs) => html`<div class="papel">${fs.map((f) => { const c = cartao(f.cartao_id); return !c ? '' : html`<button type="button" class="item" data-ver-cartao="${c.id}/${f.mes}">${disco('credit-card', c.cor)}<span class="meio"><b>${c.nome}</b><span class="sub">${seloEstado(f.estado)}<span class="fixo">${curta(f.vence)}</span></span></span><span class="fim">${din(f.total)}</span></button>`; })}</div>`;
document.addEventListener('click', (e) => { const b = e.target.closest('[data-ver-cartao]'); if (b) location.hash = '#/cartoes/' + b.dataset.verCartao; });
