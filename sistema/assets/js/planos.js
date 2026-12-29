'use strict';
/* Orçamentos e objetivos. */
const objetivo = (id) => (VJ.e.objetivos || []).find((o) => o.id === id);
const objetivosAtivos = () => (VJ.e.objetivos || []).filter((o) => !o.arquivado);

/* ---------- orçamento ---------- */
/** Parte do mês que já passou: null fora do mês atual. */
const ritmo = (mes) => { if (mes !== mesDe(hoje())) return null; const [a, m] = mes.split('-').map(Number); return Number(hoje().slice(8)) / new Date(a, m, 0).getDate(); };
const situacaoOrc = (total, valor) => total > valor ? 'passou' : total >= valor * .8 ? 'perto' : 'folga';
/** Cheio é o que foi pago, claro é o que está pendente, e o risco marca o dia de hoje. */
function barraOrc(o, mes) {
  const teto = Math.max(o.valor, o.total, 1), r = ritmo(mes);
  return html`<span class="barra-orc ${situacaoOrc(o.total, o.valor)}"><i class="pend" style="width:${Math.max(0, o.total) / teto * 100}%"></i><i class="pago" style="width:${Math.max(0, Math.min(o.pago, o.total)) / teto * 100}%"></i>${o.total > o.valor && html`<b style="left:${o.valor / teto * 100}%"></b>`}${r !== null && o.total <= o.valor && html`<em style="left:${r * 100}%"></em>`}</span>`;
}
const sobra = (o) => o.total > o.valor ? html`<span class="despesa">Passou ${din(o.total - o.valor)}</span>` : html`<span>Resta ${din(o.valor - o.total)}</span>`;
const linhaOrc = (o, mes) => { const c = categoria(o.categoria_id); return html`<button type="button" class="orc" data-orc="${o.categoria_id}">${disco(c?.icone || 'tag', c?.cor || '#7A8699')}<b>${c?.nome}</b><span class="resta">${sobra(o)}</span>${barraOrc(o, mes)}<span class="det"><span>${din(o.total)} de ${din(o.valor)}</span><span>${Math.floor(o.total * 100 / o.valor)}%</span></span></button>`; };

TELAS.orcamentos = async (el, _, mudou) => {
  if (mudou || !$('.hero-orc', el)) {
    por(el, html`<section class="hero hero-orc">${topo1()}
      <div class="trio"><div><small>Orçado</small>${contador(null, 'v-orc')}</div><div class="g"><small class="r-resta">Resta</small>${contador(null, 'v-res')}</div><div><small>Gasto</small>${contador(null, 'v-gas')}</div></div>
      <div class="faixa"></div></section><div class="pagina estreita" id="orcs"></div>`);
  }
  const eu = ++pedidoAtual, chave = 'o' + VJ.mes;
  let r = VJ.cache[chave];
  if (!r) {
    try { r = await buscar(chave, 'orcamentos', { mes: VJ.mes }); } catch (e) { if (eu === pedidoAtual) semDados(e); return; }
    if (eu !== pedidoAtual || VJ.tela !== 'orcamentos') return;
  }
  const t = r.totais, resta = t.orcado - t.total;
  correr($('.v-orc', el), t.orcado); correr($('.v-res', el), Math.abs(resta), .9); correr($('.v-gas', el), t.total);
  $('.r-resta', el).textContent = resta < 0 ? 'Passou' : 'Resta';
  $('.trio', el).classList.toggle('longo', num(t.orcado).length + num(resta).length + num(t.total).length > 23);
  let porDia = '';
  if (r.mes === mesDe(hoje()) && resta > 0) { const [a, m] = r.mes.split('-').map(Number), faltam = new Date(a, m, 0).getDate() - Number(hoje().slice(8)) + 1; porDia = html`<p>${din(Math.floor(resta / faltam))} por dia até ${new Date(a, m, 0).getDate()}/${r.mes.slice(5)}</p>`; }
  por($('.faixa', el), t.orcado ? html`${barraOrc({ valor: t.orcado, ...t }, r.mes)}${porDia}` : '');
  const c = $('#orcs', el);
  por(c, html`${r.itens.length ? html`<section class="bloco"><header><h2>Categorias</h2><button type="button" class="bt texto" data-novo>${ic('plus')}Novo</button></header><div class="papel orcs">${r.itens.map((o) => linhaOrc(o, r.mes))}</div></section>`
    : html`<section class="papel vazio">${marca()}<span>Nenhum orçamento em ${nomeMes(r.mes).toLowerCase()}</span><button type="button" class="bt cheio" data-novo>${ic('plus')}Novo orçamento</button></section>`}
    ${r.sem.length > 0 && html`<section class="bloco"><header><h2>Sem orçamento</h2></header><div class="papel">${r.sem.map((s) => { const k = categoria(s.categoria_id); return html`<button type="button" class="item" ${k ? new Trecho(`data-orc="${k.id}"`) : new Trecho('data-sem-cat')}>${disco(k?.icone || 'tag', k?.cor || '#7A8699')}<span class="meio"><b>${k?.nome || 'Sem categoria'}</b></span><span class="fim">${din(s.total)}</span>${ic(k ? 'plus' : 'caret-right')}</button>`; })}</div></section>`}`);
  if (!calmo && mudou && $('.barra-orc i', el)) gsap.from($$('.barra-orc i', el), { scaleX: 0, transformOrigin: '0 50%', duration: .6, stagger: .025, ease: 'power3.out', clearProps: 'transform' });
  c.onclick = (e) => {
    const b = e.target.closest('[data-orc]');
    if (e.target.closest('[data-novo]')) editarOrcamento({}, r);
    if (b) editarOrcamento(r.itens.find((o) => o.categoria_id === Number(b.dataset.orc)) || { categoria_id: Number(b.dataset.orc) }, r);
    if (e.target.closest('[data-sem-cat]')) { filtro = { ...FILTRO, cat: 0 }; location.hash = '#/lancamentos'; }
  };
};
function editarOrcamento(o, r) {
  let cat = o.categoria_id || null;
  const existe = !!o.valor, so = nomeMes(r.mes).toLowerCase();
  const f = folha(existe ? 'Orçamento' : 'Novo orçamento', html`<form class="forma" autocomplete="off">
    <div class="valorzao" style="--cor:var(--tinta)"><span>R$</span><input name="valor" inputmode="numeric" placeholder="0,00" aria-label="Valor" data-solto="1" value="${o.valor ? num(o.valor) : ''}"></div>
    <div class="media"></div>
    <div class="campo"><span id="r-orc">Categoria</span><button type="button" class="escolha" data-campo="categoria_id" aria-labelledby="r-orc" ${existe && new Trecho('disabled')}></button></div>
    ${seg('vale', [['sempre', 'Todo mês'], ['so', `Só ${so}`]], o.so_este ? 'so' : 'sempre')}
    ${existe && html`<button type="button" class="bt texto" data-ver style="justify-self:center">${ic('list-bullets')}Ver lançamentos</button>`}
    <button class="bt cheio" type="submit">Salvar</button></form>`, { classe: 'pequena', botao: existe && html`<button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  const forma = $('form', f.el), val = forma.elements.valor, sg = $('.seg', forma);
  const ver = () => {
    const c = categoria(cat), m = r.medias[cat];
    por($('.escolha', forma), c ? html`${disco(c.icone, c.cor, 'p')}<span>${c.nome}</span>` : html`${disco('tag', '#7A8699', 'p')}<span>Escolher</span>`);
    por($('.media', forma), m ? html`<button type="button" class="chip" data-media="${m}">Média de 3 meses ${din(m)}</button>` : '');
  };
  ligarDinheiro(val); ligarSeg(sg); ver();
  if (!existe && cat && matchMedia('(hover:hover)').matches) val.focus();
  forma.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-media]');
    if (m) { val.value = num(Number(m.dataset.media)); val.dispatchEvent(new Event('input', { bubbles: true })); }
    if (e.target.closest('.escolha')) {
      const n = await escolherCategoria('despesa', cat);
      if (n === undefined) return;
      cat = n;
      const ja = r.itens.find((i) => i.categoria_id === n);
      if (ja && !val.value) { val.value = num(ja.valor); val.dispatchEvent(new Event('input', { bubbles: true })); }
      $('.escolha', forma).closest('.campo').classList.remove('ruim');
      ver();
    }
    if (e.target.closest('[data-ver]')) { await f.fechar(); filtro = { ...FILTRO, cat }; location.hash = '#/lancamentos'; }
  });
  ligarForma(forma, async (d) => {
    await mudar('orcamento_salvar', { categoria_id: cat, mes: r.mes, valor: Math.abs(lerDin(d.valor)), so_este: sg.dataset.valor === 'so' });
    await f.fechar();
    avisar('Salvo');
  });
  $('[data-apagar]', f.el)?.addEventListener('click', async () => {
    const x = await perguntar(`Apagar ${categoria(cat).nome}?`, [{ nome: `Só ${so}`, valor: 'so', cl: 'leve perigo' }, { nome: `De ${so} em diante`, valor: 'sempre', cl: 'leve perigo' }]);
    if (x) mudar('orcamento_apagar', { categoria_id: cat, mes: r.mes, so_este: x === 'so' }).then(() => { f.fechar(); avisar('Orçamento apagado'); }).catch(falhou);
  });
}
/** Mostrado depois de salvar uma despesa que chegou perto do limite. */
function avisarOrcamento(a, prefixo) {
  const n = categoria(a.categoria_id)?.nome;
  avisar(a.passou ? html`${prefixo}. ${n} passou ${din(a.passou)} do orçamento` : `${prefixo}. ${n} em ${a.pct}% do orçamento`, { ruim: a.passou > 0, tempo: 5200 });
}

/* ---------- objetivos ---------- */
const ICONES_OBJ = 'target airplane-tilt island suitcase-rolling house car motorcycle graduation-cap heart baby gift device-mobile laptop couch umbrella first-aid piggy-bank diamond game-controller bicycle paw-print storefront wrench church star'.split(' ');
const TRILHA = 'M6 78C60 76 86 66 128 54S196 46 236 28 284 12 296 9';
/** O caminho sobe como a seta da marca; a seta mostra onde você está e o alvo é o fim. */
const trilha = (o) => html`<svg class="trilha" viewBox="-6 -8 326 100" style="--c:${o.cor}" data-obj="${o.id}" aria-hidden="true"><path class="falta" pathLength="100" d="${TRILHA}"/><path class="feito" pathLength="100" d="${TRILHA}"/><g transform="translate(303 6)"><circle r="9"/><circle r="3.500" class="miolo-alvo"/></g><path class="ponta" d="M15 0 -8 -11 -3 0 -8 11Z"/></svg>`;
const trilhaAntes = {};
function andarTrilha(s, o) {
  const f = $('.feito', s), p = $('.ponta', s), t = f.getTotalLength(), alvo = Math.max(0, Math.min(1, o.guardado / o.valor));
  const por100 = (k) => {
    f.style.strokeDasharray = `${k * 100} 101`;
    f.style.opacity = k > .004 ? 1 : 0;
    const a = f.getPointAtLength(t * Math.max(0, k - .03)), b = f.getPointAtLength(t * Math.min(1, Math.max(.03, k)));
    p.setAttribute('transform', `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI).toFixed(1)})`);
    p.style.opacity = k >= 1 ? 0 : 1;
  };
  const de = trilhaAntes[o.id] ?? 0, m = { k: de };
  trilhaAntes[o.id] = alvo;
  s.classList.toggle('cheia', alvo >= 1);
  if (calmo || de === alvo) return por100(alvo);
  por100(de);
  gsap.to(m, { k: alvo, duration: 1.1, delay: .12, ease: 'power3.inOut', onUpdate: () => por100(m.k) });
}
const mesesAte = (d) => { const [a, m] = hoje().split('-').map(Number), [b, n] = d.split('-').map(Number); return Math.max(1, (b * 12 + n) - (a * 12 + m)); };
const mesAno = (d) => `${MESES[d.slice(5, 7) - 1].slice(0, 3)} ${d.slice(0, 4)}`;
function planoObj(o) {
  const falta = o.valor - o.guardado;
  if (falta <= 0) return html`<span class="selo estado paga">${ic('check')}Alcançado</span>`;
  const r = [];
  if (o.prazo) r.push(o.prazo < hoje() ? html`<span class="selo atraso">Prazo ${mesAno(o.prazo)}</span>` : html`<span class="selo">Até ${mesAno(o.prazo)}</span>`, o.prazo >= hoje() && html`<span class="selo">${din(Math.ceil(falta / mesesAte(o.prazo)))} por mês</span>`);
  if (o.todo_mes) r.push(html`<span class="selo estado aberta">${ic('repeat')}Chega em ${mesAno(somaMes(mesDe(hoje()), Math.ceil(falta / o.todo_mes)))}</span>`);
  return r;
}
const cartaoObj = (o) => html`<article class="papel meta" data-o="${o.id}"><button type="button" class="abrir" aria-label="Abrir ${o.nome}"></button><header>${disco(o.icone, o.cor)}<b>${o.nome}</b><span class="n">${Math.floor(Math.min(100, Math.max(0, o.guardado * 100 / o.valor)))}%</span></header>${trilha(o)}
  <div class="valores"><span>${din(o.guardado, 'g')}<small>de ${din(o.valor)}</small></span><button type="button" class="bt ${o.guardado >= o.valor ? 'leve' : 'cheio'}" data-guardar>${o.guardado >= o.valor ? 'Usar' : html`${ic('plus')}Guardar`}</button></div><div class="planos">${planoObj(o)}</div></article>`;

TELAS.objetivos = (el, resto, mudou) => {
  const os = objetivosAtivos(), velhos = (VJ.e.objetivos || []).filter((o) => o.arquivado), antes = $('.v-gua', el)?.dataset.c;
  por(el, html`<section class="hero" style="padding-bottom:24px"><div class="linha1"><button type="button" class="trocar" data-perfis><span class="pessoas">${perfilAtual().membros.map((m) => pessoa(m))}</span>${perfilAtual().nome}${ic('caret-down')}</button><button type="button" class="redondo" data-olho aria-label="Esconder valores" aria-pressed="${VJ.oculto}">${ic(VJ.oculto ? 'eye-slash' : 'eye')}</button></div>
      <div class="trio" style="grid-template-columns:1fr"><div class="g"><small>Guardado</small>${contador(antes ? Number(antes) : null, 'v-gua')}</div></div></section>
    <div class="pagina larga-obj"><section class="bloco"><header><h2>Objetivos</h2>${os.length > 0 && html`<button type="button" class="bt texto" data-novo>${ic('plus')}Novo</button>`}</header>
      ${os.length ? html`<div class="metas">${os.map(cartaoObj)}${mesa.matches && html`<button type="button" class="meta-nova" data-novo>${ic('plus')}<b>Novo objetivo</b></button>`}</div>` : html`<div class="papel vazio">${marca()}<span>Nenhum objetivo</span><button type="button" class="bt cheio" data-novo>${ic('plus')}Novo objetivo</button></div>`}</section>
      ${velhos.length > 0 && html`<section class="bloco"><header><h2>Arquivados</h2></header><div class="papel">${velhos.map((o) => html`<div class="item">${disco(o.icone, '#7A8699')}<span class="meio"><b>${o.nome}</b><span class="sub">${din(o.guardado)}</span></span><button type="button" class="bt texto" data-volta-obj="${o.id}">Reativar</button></div>`)}</div></section>`}</div>`);
  correr($('.v-gua', el), os.reduce((s, o) => s + o.guardado, 0));
  if (mudou) os.forEach((o) => { trilhaAntes[o.id] = 0; });
  $$('.trilha', el).forEach((s) => andarTrilha(s, objetivo(Number(s.dataset.obj))));
  $('.pagina', el).addEventListener('click', (e) => {
    const c = e.target.closest('[data-o]'), v = e.target.closest('[data-volta-obj]');
    if (e.target.closest('[data-novo]')) editarObjetivo();
    if (v) mudar('objetivo_arquivar', { id: Number(v.dataset.voltaObj), arquivar: false }).catch(falhou);
    if (!c) return;
    const o = objetivo(Number(c.dataset.o));
    if (e.target.closest('[data-guardar]')) moverObjetivo(o, o.guardado >= o.valor ? 'retirar' : 'guardar'); else abrirObjetivo(o.id);
  });
  if (resto?.[0]) { const o = objetivo(Number(resto[0])); history.replaceState(null, '', '#/objetivos'); if (o) abrirObjetivo(o.id); }
};
async function abrirObjetivo(id) {
  let r;
  const buscar = () => pedir('objetivo', { id });
  try { r = await buscar(); } catch (e) { return falhou(e); }
  const f = folha(objetivo(id).nome, '', { botao: html`<button type="button" class="redondo" data-editar aria-label="Editar">${ic('pencil-simple')}</button>` });
  const ver = () => {
    const o = objetivo(id);
    if (!o) return;
    $('h2', f.el).textContent = o.nome;
    por($('.rolagem', f.el), html`<div class="forma detalhe-obj">${trilha(o)}
      <div class="valores"><span>${din(o.guardado, 'g')}<small>de ${din(o.valor)}</small></span><span style="text-align:right"><small>${o.guardado >= o.valor ? 'Guardado em' : 'Falta'}</small>${o.guardado >= o.valor ? html`<b>${conta(o.conta_id)?.nome}</b>` : din(o.valor - o.guardado, 'm')}</span></div><div class="planos">${planoObj(o)}</div>
      <div class="dupla"><button type="button" class="bt cheio" data-m="guardar">${ic('plus')}Guardar</button><button type="button" class="bt leve" data-m="retirar" ${o.guardado <= 0 && new Trecho('disabled')}>${ic('minus')}Retirar</button></div>
      ${r.series.length > 0 && html`<div class="papel" style="box-shadow:0 0 0 1px var(--traco)">${r.series.map((s) => html`<div class="item">${disco('repeat', o.cor, 'p')}<span class="meio"><b>Todo mês</b><span class="sub"><span class="fixo">Dia ${Number(s.proxima.slice(8))}</span><span>${conta(s.conta_id)?.nome}</span></span></span><span class="fim">${din(s.valor)}</span><button type="button" class="redondo" data-parar aria-label="Parar">${ic('x')}</button></div>`)}</div>`}
      ${r.lista.length > 0 && html`<section class="bloco"><header><h2>Histórico</h2></header><div class="papel" style="box-shadow:0 0 0 1px var(--traco)">${r.lista.map((l) => { const q = perfilAtual().membros.length > 1 && perfilAtual().membros.find((m) => m.id === l.criado_por); return html`<div class="item"><span class="com-quem">${disco(l.valor < 0 ? 'arrow-up' : 'arrow-down', l.valor < 0 ? '#C8323E' : '#00A96B', 'p')}${q && pessoa(q)}</span><span class="meio"><b>${l.valor < 0 ? 'Retirado' : 'Guardado'}</b><span class="sub"><span class="fixo">${curta(l.data)}</span>${l.conta_id && html`<span>${conta(l.conta_id)?.nome}</span>`}</span></span><span class="fim">${din(Math.abs(l.valor))}</span><button type="button" class="redondo" data-tira="${l.tipo}${l.id}" aria-label="Apagar">${ic('trash')}</button></div>`; })}</div></section>`}</div>`);
    andarTrilha($('.trilha', f.el), o);
  };
  ver();
  const refazer = async () => { if (!objetivo(id)) return f.fechar(); r = await buscar(); ver(); };
  f.el.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-m]'), t = e.target.closest('[data-tira]');
    try {
      if (m) moverObjetivo(objetivo(id), m.dataset.m, refazer);
      if (e.target.closest('[data-editar]')) editarObjetivo(objetivo(id), refazer);
      if (e.target.closest('[data-parar]') && await perguntar('Parar de guardar todo mês?', [{ nome: 'Parar', valor: 1, cl: 'leve perigo' }])) { await mudar('objetivo_parar', { id }); await refazer(); }
      if (t && await perguntar('Apagar este registro?', [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }])) { await mudar('objetivo_mov_apagar', { id, tipo: t.dataset.tira[0], mov: Number(t.dataset.tira.slice(1)) }); await refazer(); }
    } catch (x) { falhou(x); }
  });
}
function moverObjetivo(o, sentido, depois) {
  const guardar = sentido === 'guardar', outra = contasLivres().find((c) => c.id !== o.conta_id)?.id || o.conta_id;
  const f = folha(guardar ? `Guardar em ${o.nome}` : `Retirar de ${o.nome}`, html`<form class="forma" autocomplete="off"><div class="valorzao" style="--cor:var(--${guardar ? 'receita' : 'tinta'})"><span>R$</span><input name="valor" inputmode="numeric" placeholder="0,00" aria-label="Valor" data-solto="1"></div>
    <div class="media">${!guardar ? html`<button type="button" class="chip" data-v="${o.guardado}">Tudo ${din(o.guardado)}</button>` : o.prazo && o.prazo >= hoje() && o.valor > o.guardado && html`<button type="button" class="chip" data-v="${Math.ceil((o.valor - o.guardado) / mesesAte(o.prazo))}">${din(Math.ceil((o.valor - o.guardado) / mesesAte(o.prazo)))} por mês</button>`}</div>
    <div class="dupla"><label class="campo"><span>${guardar ? 'Sai de' : 'Vai para'}</span><select name="conta_id">${opcoesConta(outra)}</select></label>${campo('data', 'Data', { tipo: 'date', valor: hoje(), max: hoje(), required: true })}</div>
    ${guardar && html`<div class="abre todo-mes ${outra !== o.conta_id && 'on'}" style="margin-top:-16px"><div><label class="marcar"><span>Guardar todo mês</span><input type="checkbox" class="chave" name="todo_mes"></label></div></div>`}
    <button class="bt cheio" type="submit">${guardar ? 'Guardar' : 'Retirar'}</button></form>`, { classe: 'pequena' });
  const forma = $('form', f.el), el = forma.elements;
  ligarDinheiro(el.valor);
  if (matchMedia('(hover:hover)').matches) el.valor.focus();
  el.conta_id.addEventListener('change', () => { if (!guardar) return; const muda = Number(el.conta_id.value) !== o.conta_id; $('.todo-mes', forma).classList.toggle('on', muda); if (!muda) el.todo_mes.checked = false; });
  forma.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { el.valor.value = num(Number(b.dataset.v)); el.valor.dispatchEvent(new Event('input', { bubbles: true })); } });
  ligarForma(forma, async (d) => {
    const r = await mudar('objetivo_mover', { id: o.id, sentido, valor: Math.abs(lerDin(d.valor)), conta_id: d.conta_id, data: d.data, todo_mes: d.todo_mes });
    await f.fechar();
    await depois?.();
    if (r.concluiu) festejar(o); else avisar(guardar ? 'Guardado' : 'Retirado');
  });
}
function editarObjetivo(o = {}, depois) {
  const poup = contasLivres().find((c) => c.tipo === 'poupanca') || contasLivres()[0];
  const v = { nome: '', icone: 'target', cor: CORES[0], valor: 0, prazo: '', conta_id: poup?.id, ...o };
  const f = folha(o.id ? 'Objetivo' : 'Novo objetivo', html`<form class="forma" autocomplete="off"><div class="valorzao" style="--cor:var(--tinta)"><span>R$</span><input name="valor" inputmode="numeric" placeholder="0,00" aria-label="Valor do objetivo" data-solto="1" value="${v.valor ? num(v.valor) : ''}"></div>
    <div style="display:grid;grid-template-columns:auto 1fr;gap:14px;align-items:end"><span class="amostra"></span>${campo('nome', 'Nome', { valor: v.nome, required: true, maxlength: 60 })}</div>
    <div class="dupla">${campo('prazo', 'Prazo', { tipo: 'date', valor: v.prazo || '' })}<label class="campo"><span>Guardar em</span><select name="conta_id">${opcoesConta(v.conta_id)}</select></label></div>
    ${!o.id && html`<label class="campo"><span>Já guardado</span><input name="inicial" inputmode="numeric" placeholder="0,00"></label>`}
    <div><span class="rotulo">Cor</span><div class="cores">${CORES.map((x) => html`<button type="button" style="--c:${x}" data-cor="${x}" aria-label="Cor ${x}">${ic('check')}</button>`)}</div></div>
    <div><span class="rotulo">Ícone</span><div class="icones">${ICONES_OBJ.map((x) => html`<button type="button" data-ic="${x}" aria-label="${x}">${ic(x)}</button>`)}</div></div>
    ${o.id && html`<button type="button" class="bt texto" data-arquivar style="justify-self:center">${ic('archive')}Arquivar</button>`}
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`, { botao: o.id && html`<button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  const forma = $('form', f.el), el = forma.elements;
  const ver = () => {
    por($('.amostra', forma), disco(v.icone, v.cor)); $('.amostra .disco', forma).style.cssText += 'width:52px;height:52px';
    $$('[data-cor]', forma).forEach((b) => b.setAttribute('aria-pressed', b.dataset.cor === v.cor));
    $$('[data-ic]', forma).forEach((b) => b.setAttribute('aria-pressed', b.dataset.ic === v.icone));
  };
  ligarDinheiro(el.valor); if (el.inicial) ligarDinheiro(el.inicial); ver();
  forma.addEventListener('click', (e) => { const a = e.target.closest('[data-cor]'), b = e.target.closest('[data-ic]'); if (a) v.cor = a.dataset.cor; if (b) v.icone = b.dataset.ic; if (a || b) ver(); });
  ligarForma(forma, async (d) => {
    const r = await mudar('objetivo_salvar', { ...d, id: o.id, valor: Math.abs(lerDin(d.valor)), inicial: Math.abs(lerDin(d.inicial || '')), icone: v.icone, cor: v.cor });
    await f.fechar();
    await depois?.();
    if (r.id && VJ.tela !== 'objetivos') location.hash = '#/objetivos';
    avisar('Salvo');
  });
  $('[data-arquivar]', forma)?.addEventListener('click', async () => { try { await mudar('objetivo_arquivar', { id: o.id, arquivar: true }); await f.fechar(); pilha.at(-1)?.fechar(); avisar('Objetivo arquivado'); } catch (x) { falhou(x); } });
  $('[data-apagar]', f.el)?.addEventListener('click', async () => {
    if (!await perguntar(`Apagar ${o.nome}?`, [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }])) return;
    try { await mudar('objetivo_apagar', { id: o.id }); await f.fechar(); await depois?.(); avisar('Objetivo apagado'); } catch (x) { falhou(x); }
  });
}
/** Setas da marca sobem em leque quando o objetivo é alcançado. */
function festejar(o) { avisar(`${o.nome}: objetivo alcançado`, { tempo: 5000 }); festa(o.cor); }
function festa(cor) {
  navigator.vibrate?.([40, 60, 40, 60, 120]);
  if (calmo) return;
  const d = document.createElement('div');
  d.className = 'festa';
  d.setAttribute('aria-hidden', 'true');
  por(d, Array.from({ length: 34 }, (_, i) => html`<svg viewBox="-10 -13 28 26" style="fill:${[cor, '#22D699', '#00A96B', '#F0A020', '#3B6FE0'][i % 5]}"><path d="M15 0 -8 -11 -3 0 -8 11Z"/></svg>`));
  if (d.showPopover) d.popover = 'manual';
  document.body.append(d);
  d.showPopover?.();
  const tl = gsap.timeline({ onComplete: () => d.remove() });
  $$('svg', d).forEach((s, i) => {
    const a = (-150 + 120 * (i / 33)) * Math.PI / 180, r = innerHeight * (.45 + Math.random() * .5), x = Math.cos(a) * r * .75, y = Math.sin(a) * r;
    tl.fromTo(s, { x: 0, y: 0, scale: .3 + Math.random() * .3, rotate: a * 180 / Math.PI, opacity: 1 }, { x, y, scale: .7 + Math.random() * 1.1, duration: 1 + Math.random() * .5, ease: 'power3.out' }, Math.random() * .22)
      .to(s, { y: y + 160, opacity: 0, rotate: '+=70', duration: .8, ease: 'power1.in' }, 1.1 + Math.random() * .3);
  });
}

/* ---------- menu "Mais" do celular ---------- */
function abrirMais() {
  const adm = VJ.e.eu.admin, novo = { importar: VJ.e.importar, ajustes: VJ.novidade, suporte: VJ.e.suporte, painel: VJ.e.fila };
  const f = folha('Mais', html`<div class="grade-mais">${['proximos', 'relatorios', dupla() && 'dois', 'fechamento', 'notas', 'energia', 'importar', 'cartoes', 'orcamentos', 'objetivos', 'categorias', adm ? 'painel' : 'suporte', 'ajustes'].filter(Boolean).map((k, i) => { const m = k === 'painel' ? [k, 'Administração', 'shield-check'] : itemMenu(k); return html`<button type="button" data-vai="${k}" class="${i < (dupla() ? 4 : 0) && 'largo'} ${novo[k] && 'aviso-novo'}">${disco(m[2], { proximos: '#3B6FE0', fechamento: '#D9822B', relatorios: '#12A594', dois: '#00805C', notas: '#D9A21B', energia: '#C77700', importar: '#2B59C3', cartoes: '#1F3F8F', orcamentos: '#E8743B', objetivos: '#00A96B', categorias: '#8A5CD6', suporte: '#2B59C3', painel: '#6B4BD8', ajustes: '#64748B' }[k])}${m[1]}</button>`; })}</div>`, { classe: 'pequena' });
  f.el.addEventListener('click', async (e) => { const b = e.target.closest('[data-vai]'); if (!b) return; if (b.dataset.vai === 'painel') { abrirPainel(); return; } await f.fechar(); location.hash = '#/' + b.dataset.vai; });
}
