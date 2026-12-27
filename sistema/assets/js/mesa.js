'use strict';
/* Telas do computador: tabelas, calendário e coluna de apoio. O celular continua com as de telas.js, cartoes.js e planos.js. */
const mesa = matchMedia('(min-width:1180px)');
const MESA = {};
const telaDe = (t) => (mesa.matches && MESA[t]) || TELAS[t];
mesa.addEventListener('change', () => { if ($('.quadro') && (MESA[VJ.tela] || ['', 'cartoes', 'objetivos'].includes(VJ.tela))) { $('#tela').replaceChildren(); navegar(); } });

const sinal = (l) => l.tipo === 'receita' ? l.valor : l.tipo === 'despesa' ? -l.valor : 0;
const topoSimples = () => { const p = perfilAtual(); return html`<div class="linha1"><button type="button" class="trocar" data-perfis><span class="pessoas">${p.membros.map((m) => pessoa(m))}</span>${p.nome}${ic('caret-down')}</button><button type="button" class="redondo" data-olho aria-label="Esconder valores" aria-pressed="${VJ.oculto}">${ic(VJ.oculto ? 'eye-slash' : 'eye')}</button></div>`; };
/** Números do topo. Quando os nomes são os mesmos, os valores correm; quando mudam, a faixa é refeita. */
function placar(el, itens) {
  const nomes = itens.map((i) => i[0]).join('|');
  if (el.dataset.nomes !== nomes) { el.dataset.nomes = nomes; por(el, itens.map(([n, , cl, v], i) => v ? html`<button type="button" class="${cl}" data-v="${v}"><small>${n}</small>${contador(0, 'p' + i)}</button>` : html`<div class="${cl}"><small>${n}</small>${contador(0, 'p' + i)}</div>`)); }
  itens.forEach(([, v], i) => correr($('.p' + i, el), v, .7));
}
/** Guarda a resposta até algo mudar. */
async function lembrar(chave, rota, dados) { return VJ.cache[chave] ||= await pedir(rota, dados); }

/* ---------- peças ---------- */
/** Soma por categoria principal, da maior para a menor. */
function porCategoria(ls, tipo = 'despesa') {
  const m = new Map();
  ls.forEach((l) => { if (l.tipo !== tipo || l.especie) return; const c = categoria(l.categoria_id), id = c?.pai_id || c?.id || 0; m.set(id, (m.get(id) || 0) + l.valor); });
  return [...m].map(([id, v]) => ({ id, v })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
}
function rankMesa(cs, sel = null, n = 8) {
  const t = cs.reduce((s, c) => s + c.v, 0);
  return html`<div class="papel rank">${cs.slice(0, n).map((c) => { const k = categoria(c.id); return html`<button type="button" data-cat="${c.id}" aria-pressed="${sel === c.id}">${disco(k?.icone || 'tag', k?.cor || '#7A8699', 'p')}<b>${k?.nome || 'Sem categoria'}</b><span class="n"><span class="rs">R$</span>${num(c.v)}<small>${Math.round(c.v * 100 / t)}%</small></span><span class="fio" style="--c:${k?.cor || '#7A8699'}"><i style="width:${c.v / cs[0].v * 100}%"></i></span></button>`; })}</div>`;
}
/** Valor que cabe em um dia do calendário: de 10 mil em diante, sem casa decimal. */
const curtinho = (c) => { const v = Math.abs(c) / 100; return v >= 1e4 && v < 1e6 ? (c < 0 ? '−' : '') + Math.round(v / 1000) + ' mil' : curtoN(c); };
/** Mês inteiro com o saldo de cada dia; tocar em um dia filtra a tabela. */
function calendario(ls, mes, sel) {
  const [a, m] = mes.split('-').map(Number), n = new Date(a, m, 0).getDate(), vazio = new Date(a, m - 1, 1).getDay(), dias = new Map();
  ls.forEach((l) => { const v = sinal(l); if (v) dias.set(l.ref, (dias.get(l.ref) || 0) + v); });
  const max = Math.max(1, ...[...dias.values()].map(Math.abs));
  return html`<div class="papel cal"><div class="cal-sem" aria-hidden="true">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((x) => html`<span>${x}</span>`)}</div>
    <div class="cal-dias">${Array.from({ length: vazio }, () => html`<span></span>`)}${Array.from({ length: n }, (_, i) => {
      const d = `${mes}-${String(i + 1).padStart(2, '0')}`, v = dias.get(d);
      return v === undefined ? html`<span class="${d === hoje() && 'hoje'}"><b>${i + 1}</b></span>`
        : html`<button type="button" data-dia="${d}" class="${v < 0 ? 'sai' : 'entra'} ${d === hoje() && 'hoje'}" style="--f:${Math.round(9 + 27 * Math.sqrt(Math.abs(v) / max))}%" aria-pressed="${sel === d}" aria-label="${curta(d)}, ${num(v)}"><b>${i + 1}</b><small class="n">${curtinho(v)}</small></button>`;
    })}</div></div>`;
}

/** Uma linha da tabela. dia: o que vai na coluna da esquerda. */
function linhaMesa(l, { dia = '', novo = false, compra = false } = {}) {
  const g = l.grupo, k = l.cartao_id && cartao(l.cartao_id), t = l.tipo === 'transferencia', c = !g && categoria(l.categoria_id), ob = l.objetivo_id && objetivo(l.objetivo_id), ct = conta(l.conta_id), para = conta(l.conta_destino_id);
  const atraso = !compra && !l.pago && l.ref < hoje(), nome = g ? `Fatura ${k?.nome}` : l.descricao;
  const cat = g ? nomeMes(l.fatura) : ob ? 'Objetivo' : t ? l.especie === 'acerto' ? 'Acerto' : 'Transferência' : c ? c.nome : 'Sem categoria';
  const onde = l.cartao_id && !g ? k : ct;
  return html`<div class="linha-l ${novo && 'novo'} ${atraso && 'atrasou'}" data-l="${l.id}"><span class="d">${dia}</span>
    <span class="com-quem">${g ? disco('credit-card', k?.cor || '#7A8699', 'p') : ob ? disco(ob.icone, ob.cor, 'p') : t ? disco(l.especie === 'acerto' ? 'handshake' : 'arrows-left-right', '#2B59C3', 'p') : disco(c?.icone || 'tag', c?.cor || '#7A8699', 'p')}${!g && quemDe(l)}</span>
    <span class="nome"><b title="${nome}">${nome}</b>${l.cartao_id && !g && !compra && html`<span class="selo">${curta(l.data)}</span>`}${!g && l.repeticao === 'parcelada' && html`<span class="selo">${l.numero}/${l.total}</span>`}${!g && l.repeticao === 'fixa' && html`<span class="selo" title="Fixa">${ic('repeat')}</span>`}${(l.parcial || l.parte_de) && html`<span class="selo">Parcial</span>`}${!g && seloFica(l)}${!g && l.anexos > 0 && html`<span class="selo" title="Comprovante">${ic('paperclip')}</span>`}</span>
    <span class="t">${cat}</span>${!compra && html`<span class="t cta" style="--c:${onde?.cor}"><span>${onde?.nome}${t && html` ${new Trecho('&rsaquo;')} ${para?.nome}`}</span></span>`}
    <button type="button" class="abrir" aria-label="Abrir ${nome}"></button>${valorDaLinha(l, 'v', l.valor < 0 && l.cartao_id ? html`<span class="n receita"><span class="rs">R$</span>+${num(-l.valor)}</span>` : din(l.valor, compra ? '' : l.tipo))}
    ${!compra && (l.cartao_id && !g ? html`<span></span>` : html`<button type="button" class="ck" aria-pressed="${!!l.pago}" aria-label="${l.tipo === 'receita' ? 'Recebido' : 'Pago'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l5 5L19 7"/></svg></button>`)}</div>`;
}
const diaTabela = (d) => html`<b class="${d === hoje() && 'hoje'}">${Number(d.slice(8))}</b><small>${d === hoje() ? 'hoje' : SEMANA[dataLocal(d).getDay()].slice(0, 3).toLowerCase()}</small>`;
/** Linhas agrupadas pelo dia: o número aparece uma vez só. */
const diaMes = (d) => html`<b class="${d === hoje() && 'hoje'}">${Number(d.slice(8))}</b><small>${mesCurto(d)}</small>`;
const linhasPorDia = (ls, campoDia = 'ref', op = {}) => ls.map((l, i) => { const novo = !i || ls[i - 1][campoDia] !== l[campoDia]; return linhaMesa(l, { ...op, novo, dia: novo ? (op.compra ? diaMes : diaTabela)(l[campoDia]) : '' }); });

/* ---------- lançamentos ---------- */
let ordem = { c: 'dia', s: 1 };
const COLUNAS = [['dia', 'Dia'], ['nome', 'Descrição'], ['cat', 'Categoria'], ['conta', 'Conta'], ['valor', 'Valor']];
const VALOR_COLUNA = {
  nome: (l) => l.grupo ? 'Fatura ' + cartao(l.cartao_id)?.nome : l.descricao,
  cat: (l) => l.grupo ? 'Fatura' : categoria(l.categoria_id)?.nome || '',
  conta: (l) => (l.cartao_id && !l.grupo ? cartao(l.cartao_id) : conta(l.conta_id))?.nome || '',
  valor: (l) => -l.valor,
};
const passaMesa = (l, fora) => (filtro.tipo === 'todos' || (filtro.tipo === 'pendentes' ? !l.pago : l.tipo === filtro.tipo))
  && (!filtro.conta || l.conta_id === filtro.conta || l.conta_destino_id === filtro.conta) && (!filtro.cartao || l.cartao_id === filtro.cartao)
  && (fora === 'cat' || filtro.cat === null || (filtro.cat ? l.categoria_id === filtro.cat || categoria(l.categoria_id)?.pai_id === filtro.cat : l.tipo === 'despesa' && !l.categoria_id))
  && (fora === 'dia' || !filtro.dia || l.ref === filtro.dia);

MESA.lancamentos = async (el, _, mudou) => {
  const refazer = () => MESA.lancamentos(el, _, false);
  if (mudou || !$('.tab-l', el)) {
    por(el, html`<section class="hero">${topo1()}<div class="placar"></div></section><div class="pagina com-lado"><div class="folga">
      <div class="ferramentas"><div class="filtros tipos-l"></div><div class="filtros escolhas"></div><label class="busca">${ic('magnifying-glass')}<input type="search" placeholder="Buscar" aria-label="Buscar" value="${filtro.q}"><kbd>/</kbd></label></div><div class="tab-l"></div></div><aside class="folga lado"></aside></div>`);
    let t;
    $('.busca input', el).addEventListener('input', (e) => { filtro.q = e.target.value; clearTimeout(t); t = setTimeout(refazer, 300); });
    $('.ferramentas', el).addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (e.target.closest('[data-limpa]')) filtro = { ...FILTRO, tipo: filtro.tipo, q: filtro.q }; else if (b) filtro.tipo = b.dataset.v; else return;
      refazer();
    });
    $('.placar', el).addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { filtro.tipo = filtro.tipo === b.dataset.v ? 'todos' : b.dataset.v; refazer(); } });
    $('.ferramentas', el).addEventListener('change', (e) => {
      const s = e.target.closest('select');
      if (!s) return;
      if (s.name === 'cat') filtro.cat = s.value === '' ? null : Number(s.value);
      else { filtro.conta = s.value[0] === 'c' ? Number(s.value.slice(1)) : 0; filtro.cartao = s.value[0] === 'k' ? Number(s.value.slice(1)) : 0; }
      refazer();
    });
    $('.lado', el).addEventListener('click', (e) => {
      const d = e.target.closest('[data-dia]'), c = e.target.closest('[data-cat]');
      if (d) filtro.dia = filtro.dia === d.dataset.dia ? '' : d.dataset.dia; else if (c) filtro.cat = filtro.cat === Number(c.dataset.cat) ? null : Number(c.dataset.cat); else return;
      refazer();
    });
  }
  const tipoCats = filtro.tipo === 'receita' ? 'receita' : 'despesa', pais = VJ.e.categorias.filter((c) => c.tipo === tipoCats && !c.arquivada && !c.pai_id);
  const op = opcao, temFiltro = filtro.conta || filtro.cartao || filtro.cat !== null || filtro.dia;
  por($('.tipos-l', el), html`${[['todos', 'Todos'], ['despesa', 'Despesas'], ['receita', 'Receitas'], ['transferencia', 'Transferências'], ['pendentes', 'Pendentes']].map(([v, n]) => html`<button type="button" class="chip" data-v="${v}" aria-pressed="${filtro.tipo === v}">${n}</button>`)}`);
  por($('.escolhas', el), html`<span class="chip lista-chip ${(filtro.conta || filtro.cartao) && 'usado'}"><select name="conta" aria-label="Conta">${op('', 'Conta', false, { ic: 'stack', lista: 'Todas' })}${contasAtivas().map((c) => op('c' + c.id, nomeConta(c), filtro.conta === c.id, caraConta(c)))}${cartoesAtivos().map((c) => op('k' + c.id, nomeConta(c), filtro.cartao === c.id, { ic: 'credit-card', cor: c.cor }))}</select></span>
    <span class="chip lista-chip ${filtro.cat !== null && 'usado'}"><select name="cat" aria-label="Categoria">${op('', 'Categoria', false, { ic: 'stack', lista: 'Todas' })}${pais.map((c) => html`${op(c.id, c.nome, filtro.cat === c.id, { ic: c.icone, cor: c.cor })}${VJ.e.categorias.filter((x) => x.pai_id === c.id && !x.arquivada).map((x) => op(x.id, x.nome, filtro.cat === x.id, { ic: x.icone, cor: x.cor, nivel: 1 }))}`)}${op(0, 'Sem categoria', filtro.cat === 0, { ic: 'tag' })}</select></span>
    ${temFiltro && html`<button type="button" class="chip" data-limpa>${filtro.dia ? curta(filtro.dia) : 'Limpar'}${ic('x')}</button>`}`);

  const eu = ++pedidoAtual, busca = filtro.q.trim().length > 1;
  let r;
  try { r = busca ? await pedir('buscar', { q: filtro.q.trim() }) : await lembrar('l' + VJ.mes, 'lancamentos', { mes: VJ.mes }); } catch (e) { if (eu === pedidoAtual) falhou(e); return; }
  if (eu !== pedidoAtual || VJ.tela !== 'lancamentos') return;
  const soltas = busca || filtro.cat !== null || filtro.cartao;
  const arrumar = (ls) => soltas ? ls.filter((l) => passaMesa(l) && !(l.especie === 'pagamento' && l.cartao_id)) : agruparFaturas(ls.filter((l) => passaMesa(l)));
  const lista = arrumar(r.lista), atras = filtro.dia ? [] : arrumar(r.atrasados || []), dentro = r.lista.filter((l) => passaMesa(l));
  const soma = (f) => dentro.reduce((s, l) => s + (f(l) ? Math.abs(sinal(l)) * Math.sign(l.valor) : 0), 0), rec = soma((l) => l.tipo === 'receita'), des = soma((l) => l.tipo === 'despesa');
  placar($('.placar', el), [['Receitas', rec, 'entra', 'receita'], ['Despesas', des, 'sai', 'despesa'], ['Balanço', rec - des], ['A pagar', soma((l) => l.tipo === 'despesa' && !l.pago) + atras.reduce((s, l) => s + (l.tipo === 'despesa' ? l.valor : 0), 0), '', 'pendentes']]);

  const novo = document.createElement('div'), campoDia = busca ? 'data' : 'ref', separa = !busca && VJ.mes === mesDe(hoje());
  novo.className = 'tab-l';
  let corpo;
  if (ordem.c === 'dia' && !busca) {
    const daVez = (ls) => ordem.s > 0 ? ls : [...ls].reverse(), jaFoi = lista.filter((l) => !separa || l.ref <= hoje()), vem = separa ? lista.filter((l) => l.ref > hoje()).reverse() : [];
    corpo = html`${atras.length > 0 && html`<h3 class="parte despesa">Atrasados</h3>${atras.map((l) => linhaMesa(l, { dia: diaMes(l.ref), novo: true }))}`}${linhasPorDia(daVez(jaFoi), campoDia)}${vem.length > 0 && html`<h3 class="parte">Próximos</h3>${linhasPorDia(daVez(vem), campoDia)}`}`;
  } else {
    const v = VALOR_COLUNA[ordem.c], ls = [...atras, ...lista];
    if (v) ls.sort((a, b) => { const x = v(a), y = v(b); return ordem.s * (typeof x === 'number' ? x - y : x.localeCompare(y, 'pt-BR')); }); else if (ordem.s < 0) ls.reverse();
    corpo = ls.map((l) => linhaMesa(l, { novo: true, dia: html`<span>${curta(l[campoDia])}</span>` }));
  }
  por(novo, lista.length || atras.length ? html`<div class="papel tabela-l"><div class="cab-l">${COLUNAS.map(([c, n]) => html`<button type="button" data-ordem="${c}" class="c-${c} ${ordem.c === c && 'sel'}">${n}${ordem.c === c && html`<span class="${ordem.s < 0 && 'vira'}">${ic('caret-down')}</span>`}</button>`)}</div>${corpo}</div>`
    : html`<div class="papel vazio">${marca()}<span>${busca ? 'Nada encontrado' : `Nada em ${nomeMes(VJ.mes).toLowerCase()}`}</span>${!busca && html`<button type="button" class="bt cheio" data-lancar="${filtro.tipo === 'receita' || filtro.tipo === 'transferencia' ? filtro.tipo : 'despesa'}">${ic('plus')}Lançar</button>`}</div>`);
  ligarLancs(novo, [...lista, ...atras]);
  $('.cab-l', novo)?.addEventListener('click', (e) => { const b = e.target.closest('[data-ordem]'); if (!b) return; ordem = { c: b.dataset.ordem, s: ordem.c === b.dataset.ordem ? -ordem.s : 1 }; refazer(); });
  $('.tab-l', el).replaceWith(novo);

  const cats = porCategoria(r.lista.filter((l) => passaMesa(l, 'cat')), tipoCats);
  por($('.lado', el), html`${!busca && calendario(r.lista.filter((l) => passaMesa(l, 'dia')), VJ.mes, filtro.dia)}
    ${cats.length > 0 && html`<section class="bloco"><header><h2>${tipoCats === 'receita' ? 'Receitas' : 'Despesas'} por categoria</h2></header>${rankMesa(cats, categoria(filtro.cat)?.pai_id || filtro.cat)}</section>`}`);
};

/* ---------- contas ---------- */
MESA.contas = async (el, _, mudou) => {
  if (mudou || !$('#contas', el)) por(el, html`<section class="hero">${topoSimples()}<div class="placar"></div></section><div class="pagina com-lado" id="contas"></div>`);
  const eu = ++pedidoAtual, m = mesDe(hoje());
  let r, ls;
  try { [r, ls] = await Promise.all([lembrar('r' + m, 'resumo', { mes: m }), lembrar('l' + m, 'lancamentos', { mes: m })]); } catch (e) { if (eu === pedidoAtual) falhou(e); return; }
  if (eu !== pedidoAtual || VJ.tela !== 'contas') return;
  const velhas = VJ.e.contas.filter((c) => c.arquivada), reserva = (id) => objetivosAtivos().reduce((s, o) => s + (o.conta_id === id ? o.guardado : 0), 0), ks = cartoesAtivos();
  placar($('.placar', el), [['Saldo nas contas', r.totais.saldo, 'g'], ['Previsto no fim do mês', r.totais.previsto], ['Faturas em aberto', ks.reduce((s, c) => s + c.aberto, 0)], ['Em objetivos', objetivosAtivos().reduce((s, o) => s + o.guardado, 0)]]);
  const ultimos = agruparFaturas(ls.lista.filter((l) => l.pago && l.ref <= hoje())).slice(0, 10), p = $('#contas', el);
  por(p, html`<div class="folga"><section class="bloco"><header><h2>Contas</h2><button type="button" class="bt texto" data-nova>${ic('plus')}Nova</button></header>
      <div class="papel"><table class="tabela alta"><thead><tr><th>Conta</th><th>Entrou</th><th>Saiu</th><th>Saldo</th><th>Previsto</th></tr></thead><tbody>${r.contas.filter((x) => conta(x.id)).map((x) => { const c = conta(x.id); return html`<tr data-c="${c.id}" tabindex="0"><td><span class="nomeconta"><span class="com-quem">${disco(TIPO_CONTA[c.tipo][1], c.cor)}${donoDe(c)}</span><span><b>${c.nome}</b><small>${TIPO_CONTA[c.tipo][0]}${!c.no_total && html`<span class="selo">Fora do total</span>`}${reserva(c.id) > 0 && html`<span class="selo ${reserva(c.id) > c.saldo && 'atraso'}" title="Em objetivos">${ic('target')}${din(reserva(c.id))}</span>`}</small></span></span></td><td>${din(x.receitas, x.receitas && 'receita')}</td><td>${din(x.despesas, x.despesas && 'despesa')}</td><td class="forte">${din(x.saldo, x.saldo < 0 && 'despesa')}</td><td>${din(x.previsto, x.previsto < 0 && 'despesa')}</td></tr>`; })}</tbody></table></div></section>
    ${ultimos.length > 0 && html`<section class="bloco"><header><h2>Últimos movimentos</h2><button type="button" class="bt texto" data-ver-todos>Ver todos</button></header><div class="papel tabela-l ultimos">${linhasPorDia(ultimos)}</div></section>`}</div>
    <aside class="folga lado"><div class="dupla">${contasAtivas().length > 1 && html`<button type="button" class="bt leve largo" data-lancar="transferencia">${ic('arrows-left-right')}Transferir</button>`}<button type="button" class="bt leve largo" data-extrato>${ic('tray-arrow-down')}Extrato</button></div>
      <section class="bloco"><header><h2>Cartões</h2><button type="button" class="bt texto" data-novo-cartao>${ic('plus')}Novo</button></header>${ks.length > 0 && listaCartoes(ks.map((c) => ({ cartao_id: c.id, ...c.fatura })))}</section>
      ${objetivosAtivos().length > 0 && html`<section class="bloco"><header><h2>Objetivos</h2></header><div class="papel">${objetivosAtivos().slice(0, 5).map((o) => html`<a class="item" href="#/objetivos/${o.id}">${disco(o.icone, o.cor)}<span class="meio"><b>${o.nome}</b><span class="fio" style="--c:${o.cor};margin-top:5px"><i style="width:${Math.max(0, Math.min(100, o.guardado / o.valor * 100))}%"></i></span></span><span class="fim">${din(o.guardado)}<small>de ${din(o.valor)}</small></span></a>`)}</div></section>`}
      ${velhas.length > 0 && html`<section class="bloco"><header><h2>Arquivadas</h2></header><div class="papel">${velhas.map((c) => html`<div class="item">${disco(TIPO_CONTA[c.tipo][1], '#7A8699')}<span class="meio"><b>${c.nome}</b></span><button type="button" class="bt texto" data-volta="${c.id}">Reativar</button></div>`)}</div></section>`}</aside>`);
  const u = $('.ultimos', p);
  if (u) ligarLancs(u, ultimos);
  p.onclick = (e) => {
    const c = e.target.closest('tr[data-c]'), v = e.target.closest('[data-volta]');
    if (c) abrirSaldo({ conta_id: Number(c.dataset.c), mes: m });
    if (e.target.closest('[data-nova]')) editarConta();
    if (e.target.closest('[data-extrato]')) abrirExtrato();
    if (e.target.closest('[data-novo-cartao]')) editarCartao();
    if (e.target.closest('[data-ver-todos]')) { filtro = { ...FILTRO }; VJ.mes = m; location.hash = '#/lancamentos'; }
    if (v) mudar('conta_reativar', { id: Number(v.dataset.volta) }).catch(falhou);
  };
  p.onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('tr[data-c]')) abrirSaldo({ conta_id: Number(e.target.dataset.c), mes: m }); };
};

/* ---------- cartões ---------- */
/** Todos os cartões somados, ao lado da carteira. */
function somaCartoes(cs) {
  const lim = cs.reduce((s, c) => s + c.limite, 0), uso = cs.reduce((s, c) => s + (c.limite ? c.usado : 0), 0);
  const abertas = cs.filter((c) => c.fatura?.falta > 0), vence = abertas.map((c) => c.fatura.vence).sort()[0];
  return html`<div class="soma-cartoes"><div><small>Faturas em aberto</small>${din(cs.reduce((s, c) => s + c.aberto, 0), 'g')}</div>
    <dl>${lim > 0 && html`<div><dt>Limite</dt><dd>${din(lim)}</dd></div><div><dt>Usado</dt><dd>${din(uso)}</dd></div><div><dt>Disponível</dt><dd>${din(lim - uso)}</dd></div>`}${vence && html`<div><dt>Vence</dt><dd class="n">${curta(vence)}</dd></div>`}</dl>
    ${lim > 0 && html`<span class="fio">${cs.filter((c) => c.limite && c.usado > 0).map((c) => html`<i style="width:${Math.min(100, c.usado / lim * 100)}%;--c:${c.cor}" title="${c.nome}"></i>`)}</span>`}</div>`;
}
function faturaMesa(c, r, fat, botoes) {
  const f = r.fatura, max = Math.max(1, ...r.barras.map((b) => b.total)), cats = porCategoria(r.lista), parc = r.lista.filter((l) => l.repeticao === 'parcelada').sort((a, b) => a.total - a.numero - (b.total - b.numero));
  return html`<div class="folga"><section class="papel fatura deitada" style="--c:${c.cor}"><div class="lado-fatura"><div class="resumo-fatura"><div><small>Fatura de ${nomeMes(fat).toLowerCase()}</small>${din(f.total, 'g')}</div>${seloEstado(f.estado)}</div>
        <div class="datas-fatura"><span>Fecha ${curta(f.fecha)}</span><span class="${f.estado === 'atrasada' && 'despesa'}">Vence ${curta(f.vence)}</span>${r.adiantado > 0 && f.falta > 0 && html`<span>Falta <b>${din(f.falta)}</b></span>`}</div>${botoes}</div>
      <div class="tira" role="group" aria-label="Faturas">${r.barras.map((b) => html`<button type="button" data-fat="${b.mes}" class="${b.estado}" aria-pressed="${b.mes === fat}" aria-label="${nomeMes(b.mes)}, ${num(b.total)}"><em class="n">${b.total > 0 ? curtoN(b.total) : ''}</em><i style="height:${b.total > 0 ? Math.max(5, b.total / max * 104) : 3}px"></i><span>${mesCurto(b.mes)}</span></button>`)}</div></section>
    ${r.lista.length > 0 ? html`<section class="bloco"><header><h2>Compras</h2><span class="quantos">${r.lista.length}</span></header><div class="papel tabela-l compras">${linhasPorDia(r.lista, 'data', { compra: true })}</div></section>` : html`<section class="papel vazio">${marca()}<span>Nenhuma compra em ${nomeMes(fat).toLowerCase()}</span></section>`}</div>
    <aside class="folga lado">${cats.length > 0 && html`<section class="bloco"><header><h2>Por categoria</h2></header>${rankMesa(cats)}</section>`}
      ${parc.length > 0 && html`<section class="bloco"><header><h2>Parceladas</h2>${din(parc.reduce((s, l) => s + l.valor, 0))}</header><div class="papel">${parc.map((l) => { const k = categoria(l.categoria_id); return html`<div class="item parc" data-l="${l.id}">${disco(k?.icone || 'tag', k?.cor || '#7A8699', 'p')}<span class="meio"><b>${l.descricao}</b><span class="fio" style="--c:${k?.cor || '#7A8699'}"><i style="width:${l.numero / l.total * 100}%"></i></span><span class="sub"><span class="fixo">${l.numero} de ${l.total}</span><span>Termina em ${mesCurto(somaMes(fat, l.total - l.numero), true)}</span></span></span><span class="fim">${din(l.valor)}</span><button type="button" class="abrir" aria-label="Abrir ${l.descricao}"></button></div>`; })}</div></section>`}</aside>`;
}

/* ---------- orçamentos ---------- */
MESA.orcamentos = async (el, _, mudou) => {
  if (mudou || !$('#orcs.com-lado', el)) por(el, html`<section class="hero hero-orc">${topo1()}<div class="placar"></div><div class="faixa"></div></section><div class="pagina com-lado" id="orcs"></div>`);
  const eu = ++pedidoAtual;
  let r, s;
  try { [r, s] = await Promise.all([lembrar('o' + VJ.mes, 'orcamentos', { mes: VJ.mes }), lembrar('r' + VJ.mes, 'resumo', { mes: VJ.mes })]); } catch (e) { if (eu === pedidoAtual) falhou(e); return; }
  if (eu !== pedidoAtual || VJ.tela !== 'orcamentos') return;
  const t = r.totais, resta = t.orcado - t.total, tem = r.itens.length > 0, [a, m] = r.mes.split('-').map(Number), ultimo = new Date(a, m, 0).getDate();
  const principais = VJ.e.categorias.filter((c) => c.tipo === 'despesa' && !c.pai_id && !c.arquivada), media = principais.reduce((x, c) => x + (r.medias[c.id] || 0), 0), livre = r.sem.reduce((x, c) => x + c.total, 0);
  const porDia = tem && r.mes === mesDe(hoje()) && resta > 0 ? Math.floor(resta / (ultimo - Number(hoje().slice(8)) + 1)) : 0;
  placar($('.placar', el), tem ? [['Orçado', t.orcado], ['Gasto', t.total], [resta < 0 ? 'Passou' : 'Resta', Math.abs(resta), 'g'], porDia ? [`Por dia até ${ultimo}/${r.mes.slice(5)}`, porDia] : ['Fora do orçamento', livre]] : [['Gasto', livre, 'g'], ['Média de 3 meses', media], [livre > media ? 'Acima da média' : 'Abaixo da média', Math.abs(livre - media)]]);
  por($('.faixa', el), tem ? barraOrc({ valor: t.orcado, ...t }, r.mes) : '');
  const semOrc = [...r.sem.map((x) => ({ id: x.categoria_id, total: x.total })), ...principais.filter((c) => r.medias[c.id] && !r.sem.some((x) => x.categoria_id === c.id) && !r.itens.some((x) => x.categoria_id === c.id)).map((c) => ({ id: c.id, total: 0 }))];
  const maior = Math.max(1, ...semOrc.map((x) => Math.max(x.total, r.medias[x.id] || 0))), c = $('#orcs', el), celula = (v) => v ? din(v) : html`<span class="nada">–</span>`;
  por(c, html`<div class="folga">${tem && html`<section class="bloco"><header><h2>Categorias</h2><button type="button" class="bt texto" data-novo>${ic('plus')}Novo</button></header><div class="papel tab-orc"><div class="cab-o"><span></span><span>Categoria</span><span>Gasto</span><span>Média</span><span>Orçado</span><span>Resta</span></div>
      ${r.itens.map((o) => { const k = categoria(o.categoria_id); return html`<button type="button" class="linha-o" data-orc="${o.categoria_id}">${disco(k?.icone || 'tag', k?.cor || '#7A8699')}<span class="nome"><b>${k?.nome}</b>${barraOrc(o, r.mes)}</span>${din(o.total)}${celula(r.medias[o.categoria_id])}${din(o.valor)}<span class="${o.total > o.valor ? 'n despesa' : 'n'}"><span class="rs">R$</span>${num(o.valor - o.total)}</span></button>`; })}</div></section>`}
    ${semOrc.length > 0 && html`<section class="bloco"><header><h2>Sem orçamento</h2>${semOrc.some((x) => x.id && r.medias[x.id]) && html`<button type="button" class="bt ${tem ? 'texto' : 'cheio baixo'}" data-montar>${ic('chart-donut')}Montar pela média</button>`}</header><div class="papel tab-orc"><div class="cab-o"><span></span><span>Categoria</span><span>Gasto</span><span>Média</span><span>Orçado</span></div>
      ${semOrc.map((x) => { const k = categoria(x.id); return html`<button type="button" class="linha-o" ${k ? new Trecho(`data-orc="${k.id}"`) : new Trecho('data-sem-cat')}>${disco(k?.icone || 'tag', k?.cor || '#7A8699')}<span class="nome"><b>${k?.nome || 'Sem categoria'}</b><span class="fio alto" style="--c:${k?.cor || '#7A8699'}"><i style="width:${x.total / maior * 100}%"></i></span></span>${celula(x.total)}${celula(r.medias[x.id])}<span class="definir">${k ? 'Definir' : 'Ver'}</span></button>`; })}</div></section>`}
    ${!tem && !semOrc.length && html`<section class="papel vazio">${marca()}<span>Nenhum orçamento em ${nomeMes(r.mes).toLowerCase()}</span><button type="button" class="bt cheio" data-novo>${ic('plus')}Novo orçamento</button></section>`}</div>
    <aside class="folga lado">${s.mov.des_prev > 0 && html`<section class="bloco"><header><h2>Despesas por recorrência</h2></header><div class="papel">${rosca(s.recorrencia, 'total')}</div></section>`}
      ${s.fluxo.some((f) => f.receitas || f.despesas) && html`<section class="bloco"><header><h2>Últimos 6 meses</h2></header><div class="papel fluxo"></div></section>`}</aside>`);
  const g = $('.fluxo', c);
  if (g) fluxo(g, s.fluxo, s.mes);
  c.onclick = (e) => {
    const b = e.target.closest('[data-orc]');
    if (e.target.closest('[data-novo]')) editarOrcamento({}, r);
    if (e.target.closest('[data-montar]')) montarOrcamento(r, semOrc.filter((x) => x.id && r.medias[x.id]));
    if (b) editarOrcamento(r.itens.find((o) => o.categoria_id === Number(b.dataset.orc)) || { categoria_id: Number(b.dataset.orc) }, r);
    if (e.target.closest('[data-sem-cat]')) { filtro = { ...FILTRO, cat: 0 }; location.hash = '#/lancamentos'; }
  };
};
/** Vários orçamentos de uma vez, começando pela média; campo vazio fica de fora. */
function montarOrcamento(r, cats) {
  const f = folha('Montar orçamento', html`<form class="forma montar" autocomplete="off"><div class="papel">${cats.sort((x, y) => r.medias[y.id] - r.medias[x.id]).map(({ id }) => { const k = categoria(id); return html`<label class="item">${disco(k.icone, k.cor, 'p')}<span class="meio"><b>${k.nome}</b><span class="sub"><span>Média ${din(r.medias[id])}</span></span></span><input name="c${id}" data-id="${id}" inputmode="numeric" placeholder="0,00" value="${num(r.medias[id])}" aria-label="${k.nome}"></label>`; })}</div>
    <div class="total-montar"><span>Total por mês</span><b></b></div><button class="bt cheio largo" type="submit">Salvar</button></form>`);
  const forma = $('form', f.el), campos = $$('input', forma), ver = () => por($('.total-montar b', forma), din(campos.reduce((s, i) => s + Math.abs(lerDin(i.value)), 0)));
  campos.forEach((i) => ligarDinheiro(i));
  forma.addEventListener('input', ver);
  ver();
  ligarForma(forma, async () => {
    const itens = campos.map((i) => ({ categoria_id: Number(i.dataset.id), valor: Math.abs(lerDin(i.value)) })).filter((x) => x.valor > 0);
    await mudar('orcamentos_montar', { mes: r.mes, itens });
    await f.fechar();
    avisar('Salvo');
  });
}

/* ---------- categorias ---------- */
const historico = (c, h) => { const vs = h.somas[c.id] || [0, 0, 0, 0, 0, 0], max = Math.max(1, ...vs); return html`<div class="hist" style="--c:${c.cor}">${vs.map((v, i) => html`<button type="button" data-mes-cat="${h.meses[i]}" class="${i === 5 && 'atual'}" title="${nomeMes(h.meses[i])}: R$ ${num(v)}" aria-label="${nomeMes(h.meses[i])}, ${num(v)}"><i style="height:${v > 0 ? Math.max(6, v / max * 100) : 0}%"></i><small>${mesCurto(h.meses[i])}</small></button>`)}</div>`; };
MESA.categorias = async (el, _, mudou) => {
  if (mudou || !$('.quadro-cat', el)) por(el, html`<section class="hero">${topo1()}<div class="placar"></div></section><div class="pagina"><div class="ferramentas"><div class="seg-cat"></div><button type="button" class="bt cheio baixo" data-nova>${ic('plus')}Nova categoria</button></div><div class="quadro-cat"></div></div>`);
  const eu = ++pedidoAtual, pagina = $('.pagina', el);
  por($('.seg-cat', el), seg('tipo', [['despesa', 'Despesas'], ['receita', 'Receitas']], tipoCat));
  ligarSeg($('.seg', el), (v) => { tipoCat = v; setTimeout(() => MESA.categorias(el, _, false), calmo ? 0 : 220); });
  let r, h;
  try { r = await lembrar('l' + VJ.mes, 'lancamentos', { mes: VJ.mes }); h = await lembrar('h' + VJ.mes, 'categorias_meses', { mes: VJ.mes }); } catch (e) { if (eu === pedidoAtual) falhou(e); return; }
  if (eu !== pedidoAtual || VJ.tela !== 'categorias') return;
  const todas = VJ.e.categorias.filter((c) => c.tipo === tipoCat), pais = todas.filter((c) => !c.pai_id && !c.arquivada), velhas = todas.filter((c) => c.arquivada && !c.pai_id);
  const soma = new Map(), quantos = new Map();
  r.lista.forEach((l) => { if (l.tipo !== tipoCat || l.especie) return; const c = categoria(l.categoria_id); [...new Set([c?.id || 0, c?.pai_id || c?.id || 0])].forEach((id) => { soma.set(id, (soma.get(id) || 0) + l.valor); quantos.set(id, (quantos.get(id) || 0) + 1); }); });
  const total = [0, ...todas.filter((c) => !c.pai_id).map((c) => c.id)].reduce((s, id) => s + (soma.get(id) || 0), 0), usadas = pais.filter((c) => soma.get(c.id) > 0), primeira = [...usadas].sort((a, b) => soma.get(b.id) - soma.get(a.id))[0];
  placar($('.placar', el), [[tipoCat === 'despesa' ? 'Despesas' : 'Receitas', total, 'g'], [primeira ? primeira.nome : 'Maior categoria', primeira ? soma.get(primeira.id) : 0], ['Sem categoria', soma.get(0) || 0]]);
  // Quem teve movimento nos 6 meses vem primeiro, com o histórico; o resto fica compacto embaixo.
  const viva = (c) => h.somas[c.id]?.some((x) => x > 0) || soma.has(c.id), cartoes = [pais.filter(viva), pais.filter((c) => !viva(c))].map((g) => g.map((c) => { const f = todas.filter((x) => x.pai_id === c.id && !x.arquivada), v = soma.get(c.id) || 0, q = quantos.get(c.id) || 0; return html`<article class="papel cartao-cat ${!viva(c) && 'parada'}"><header>${disco(c.icone, c.cor)}<span class="meio"><b>${c.nome}</b><small>${q ? `${q} ${q > 1 ? 'lançamentos' : 'lançamento'}` : 'Sem uso no mês'}</small></span>${v !== 0 && html`<button type="button" class="valor" data-ver="${c.id}" aria-label="Lançamentos de ${c.nome}">${din(v)}<small>${total ? Math.round(v * 100 / total) : 0}%</small></button>`}</header>
      ${viva(c) && historico(c, h)}
      ${f.length > 0 && html`<div class="subs">${f.map((x) => html`<button type="button" class="chip" data-k="${x.id}">${x.nome}${soma.get(x.id) > 0 && html`<span class="n">${num(soma.get(x.id))}</span>`}</button>`)}</div>`}
      <button type="button" class="abrir" data-k="${c.id}" aria-label="Editar ${c.nome}"></button></article>`; }));
  por($('.quadro-cat', el), html`${cartoes[0].length > 0 && html`<div class="mural">${cartoes[0]}</div>`}${(cartoes[1].length > 0 || velhas.length > 0) && html`<div class="mural">${cartoes[1]}
    ${velhas.map((c) => html`<article class="papel cartao-cat parada"><header>${disco(c.icone, '#7A8699')}<span class="meio"><b>${c.nome}</b><small>Arquivada</small></span><button type="button" class="bt texto" data-volta="${c.id}">Reativar</button></header></article>`)}</div>`}`);
  pagina.onclick = (e) => {
    const k = e.target.closest('[data-k]'), v = e.target.closest('[data-volta]'), x = e.target.closest('[data-ver]'), q = e.target.closest('[data-mes-cat]');
    if (q) return VJ.irMes(q.dataset.mesCat);
    if (x) { filtro = { ...FILTRO, tipo: tipoCat, cat: Number(x.dataset.ver) }; location.hash = '#/lancamentos'; return; }
    if (k) editarCategoria(categoria(Number(k.dataset.k)));
    if (e.target.closest('[data-nova]')) editarCategoria({ tipo: tipoCat });
    if (v) mudar('categoria_reativar', { id: Number(v.dataset.volta) }).catch(falhou);
  };
};

/* ---------- teclado: N lança, / busca, setas trocam o mês ---------- */
document.addEventListener('keydown', (e) => {
  if (!mesa.matches || !$('.quadro') || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || $('dialog[open]') || e.target.closest?.('input,select,textarea,[role=group]')) return;
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); $('.trilho [data-lancar]').click(); }
  else if (e.key === '/') { e.preventDefault(); const focar = () => $('.busca input')?.focus(); if (VJ.tela === 'lancamentos') focar(); else { addEventListener('hashchange', () => setTimeout(focar), { once: true }); location.hash = '#/lancamentos'; } }
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && VJ.tela !== 'relatorios' && $('.hero .mes')) { e.preventDefault(); VJ.irMes(somaMes(VJ.mes, e.key === 'ArrowLeft' ? -1 : 1)); }
});
