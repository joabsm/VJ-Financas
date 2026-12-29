'use strict';
/* Relatórios: período, comparação entre meses e exportação. */
const REL = { tipo: 'mes', base: 'tudo', de: '', ate: '', a: '', b: '' };
const TIPOS_REL = [['mes', 'Mês', 1], ['tri', '3 meses', 3], ['sem', '6 meses', 6], ['ano', 'Ano', 12], ['datas', 'Datas'], ['comparar', 'Comparar meses']];
const fimMes = (m) => { const [a, b] = m.split('-').map(Number); return `${m}-${new Date(a, b, 0).getDate()}`; };
const mesCurto = (m, ano) => MESES[m.slice(5, 7) - 1].slice(0, 3) + (ano ? '/' + m.slice(2, 4) : '');
const nomeRel = (id) => id === -1 ? { nome: 'Adiantamento de fatura', icone: 'credit-card', cor: '#7A8699' } : categoria(id) || { nome: 'Sem categoria', icone: 'tag', cor: '#7A8699' };
/** Valor curto para o eixo: 1,5 mil. */
const curtoN = (c) => { const v = Math.abs(c) / 100, f = (x) => String(Math.round(x * 10) / 10).replace('.', ','); return (c < 0 ? '−' : '') + (v >= 1e6 ? f(v / 1e6) + ' mi' : v >= 1000 ? f(v / 1000) + ' mil' : Math.round(v)); };

function limitesRel() {
  const m = VJ.mes, n = TIPOS_REL.find((x) => x[0] === REL.tipo)[2];
  if (REL.tipo === 'ano') return { de: m.slice(0, 4) + '-01-01', ate: m.slice(0, 4) + '-12-31' };
  if (REL.tipo === 'datas') return { de: REL.de, ate: REL.ate };
  if (REL.tipo === 'comparar') return { de: REL.b + '-01', ate: fimMes(REL.b), contra_de: REL.a + '-01', contra_ate: fimMes(REL.a) };
  return { de: somaMes(m, 1 - n) + '-01', ate: fimMes(m) };
}
function tituloRel() {
  const m = VJ.mes, n = TIPOS_REL.find((x) => x[0] === REL.tipo)[2], de = somaMes(m, 1 - (n || 1));
  if (REL.tipo === 'ano') return m.slice(0, 4);
  if (REL.tipo === 'datas') return `${curta(REL.de)} a ${curta(REL.ate)}`;
  if (REL.tipo === 'mes') return nomeMes(m);
  return `${maiusc(mesCurto(de, de.slice(0, 4) !== m.slice(0, 4)))} a ${mesCurto(m, true)}`;
}
/** Subiu ou caiu. bom: 1 quando subir é bom, -1 quando é ruim. */
function varia(v, antes, bom, pode = true) {
  if (!pode || antes <= 0 || v === antes) return '';
  const p = Math.round((v / antes - 1) * 100);
  if (!p) return '';
  return html`<span class="varia ${(p > 0) === (bom > 0) ? 'receita' : 'despesa'}">${ic(p > 0 ? 'arrow-up' : 'arrow-down')}${Math.min(999, Math.abs(p))}%</span>`;
}

let pedidoRel = 0, relAberto = null;
TELAS.relatorios = async (el, _, mudou) => {
  REL.b ||= VJ.mes; REL.a ||= somaMes(VJ.mes, -1);
  const comp = REL.tipo === 'comparar', p = perfilAtual();
  const passos = comp
    ? html`<div class="mes par-meses"><button type="button" data-lado="a">${nomeMes(REL.a)}</button><span>e</span><button type="button" data-lado="b">${nomeMes(REL.b)}</button></div>`
    : html`<div class="mes"><button type="button" class="redondo ${REL.tipo === 'datas' && 'some'}" data-passo="-1" aria-label="Período anterior">${ic('caret-left')}</button><button type="button" class="rotulo-rel" data-rotulo>${tituloRel()}</button><button type="button" class="redondo ${REL.tipo === 'datas' && 'some'}" data-passo="1" aria-label="Próximo período">${ic('caret-right')}</button></div>`;
  if (mudou || !$('.hero-rel', el)) por(el, html`<section class="hero hero-rel"><div class="cima"></div><div class="trio"><div><small>Receitas</small>${contador(null, 'v-rec')}<em></em></div><div class="g"><small>Sobra</small>${contador(null, 'v-sob')}<em></em></div><div><small>Despesas</small>${contador(null, 'v-des')}<em></em></div></div></section>
    <div class="pagina" id="corpo-rel"><div class="controles-rel"><div class="filtros"></div><div class="linha-rel"></div></div><div class="corpo"></div></div>`);
  por($('.cima', el), html`<div class="linha1"><button type="button" class="trocar" data-perfis><span class="pessoas">${p.membros.map((m) => pessoa(m))}</span>${p.nome}${ic('caret-down')}</button><span class="so-largo">${passos}</span><button type="button" class="redondo" data-olho aria-label="Esconder valores" aria-pressed="${VJ.oculto}">${ic(VJ.oculto ? 'eye-slash' : 'eye')}</button></div><div class="so-estreito">${passos}</div>`);
  por($('.controles-rel .filtros', el), TIPOS_REL.map(([k, n]) => html`<button type="button" class="chip" data-tipo="${k}" aria-pressed="${k === REL.tipo}">${n}</button>`));
  if (!$('.linha-rel .seg', el)) {
    por($('.linha-rel', el), html`${seg('base', [['tudo', 'Tudo'], ['pago', 'Só pago']], REL.base, 'mini')}<a class="bt leve curto so-mes-rel so-largo" href="#/fechamento">${ic('calendar-check')}Fechamento</a><button type="button" class="bt leve curto" data-exportar>${ic('download-simple')}Exportar</button>`);
    ligarSeg($('.linha-rel .seg', el), (v) => { REL.base = v; VJ.atualizar(); });
  }
  $('.so-mes-rel', el).hidden = REL.tipo !== 'mes';
  $('.hero-rel', el).onclick = $('#corpo-rel', el).onclick = (e) => {
    const x = (s) => e.target.closest(s);
    let b;
    if ((b = x('[data-tipo]'))) { if (b.dataset.tipo === 'datas') return escolherDatas(); REL.tipo = b.dataset.tipo; VJ.atualizar(); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calmo ? 'auto' : 'smooth' }); }
    else if ((b = x('[data-passo]'))) { const n = TIPOS_REL.find((t) => t[0] === REL.tipo)[2] || 1; VJ.mes = somaMes(VJ.mes, n * b.dataset.passo); VJ.atualizar(); }
    else if (x('[data-rotulo]')) { if (REL.tipo === 'datas') escolherDatas(); else pegarMes(VJ.mes, (m) => { VJ.mes = m; VJ.atualizar(); }); }
    else if ((b = x('[data-lado]'))) pegarMes(REL[b.dataset.lado], (m) => { REL[b.dataset.lado] = m; VJ.atualizar(); });
    else if (x('[data-exportar]')) exportar();
    else if (x('[data-realizado]')) abrirRealizado();
    else if ((b = x('[data-mudou]'))) abrirPorId(Number(b.dataset.mudou));
    else if ((b = x('[data-g]'))) abrirGrupo(b.dataset.t, Number(b.dataset.g));
    else if ((b = x('[data-ver-mes]'))) { VJ.mes = b.dataset.verMes; REL.tipo = 'mes'; scrollTo({ top: 0, behavior: calmo ? 'auto' : 'smooth' }); VJ.atualizar(); }
  };
  const dados = { ...limitesRel(), base: REL.base }, eu = ++pedidoRel, chave = 'rel' + JSON.stringify(dados);
  let r = VJ.cache[chave];
  if (!r) {
    $('.corpo', el).classList.add('espera');
    try { r = await buscar(chave, 'relatorio', dados); } catch (e) { if (eu === pedidoRel) semDados(e); return; }
  }
  if (eu !== pedidoRel || VJ.tela !== 'relatorios') return;
  relAberto = { r, dados };
  $('.corpo', el).classList.remove('espera');
  const t = r.totais, a = r.antes, sob = t.receitas - t.despesas, sobA = a.receitas - a.despesas, tem = a.receitas || a.despesas;
  correr($('.v-rec', el), t.receitas); correr($('.v-des', el), t.despesas); correr($('.v-sob', el), sob, .9);
  $('.trio', el).classList.toggle('longo', num(t.receitas).length + num(sob).length + num(t.despesas).length > 23);
  const [e1, e2, e3] = $$('.trio em', el);
  const la = comp && mesCurto(REL.a) + ' ';
  por(e1, comp ? html`<span class="n">${la}${num(a.receitas)}</span>` : varia(t.receitas, a.receitas, 1, r.compara)); por(e3, comp ? html`<span class="n">${la}${num(a.despesas)}</span>` : varia(t.despesas, a.despesas, -1, r.compara));
  por(e2, tem && r.compara ? html`<span class="n">${comp ? la : 'Antes: '}${num(sobA)}</span>` : '');
  corpoRel($('.corpo', el), r, comp);
};

function corpoRel(el, r, comp) {
  const nada = !r.categorias.despesa.length && !r.categorias.receita.length;
  const varios = r.meses.length > 1, A = comp && mesCurto(REL.a, REL.a.slice(0, 4) !== REL.b.slice(0, 4)), B = comp && mesCurto(REL.b, REL.a.slice(0, 4) !== REL.b.slice(0, 4));
  const grupo = (tipo, nome) => {
    const l = r.categorias[tipo], tot = r.totais[tipo === 'despesa' ? 'despesas' : 'receitas'], bom = tipo === 'despesa' ? -1 : 1;
    if (!l.length) return '';
    if (comp) {
      const max = Math.max(1, ...l.map((c) => Math.max(c.valor, c.antes)));
      return html`<section class="bloco"><header><h2>${nome}</h2><div class="legenda lado"><div style="--c:var(--cinza)">${A}</div><div style="--c:var(--g1)">${B}</div></div></header><div class="papel compara">${[...l].sort((x, y) => Math.abs(y.valor - y.antes) - Math.abs(x.valor - x.antes)).map((c) => { const k = nomeRel(c.id), d = c.valor - c.antes; return html`<button type="button" data-g="${c.id}" data-t="${tipo}">${disco(k.icone, k.cor, 'p')}<b>${k.nome}</b><span class="n ${!d ? '' : (d > 0) === (bom > 0) ? 'receita' : 'despesa'}">${d > 0 ? '+' : ''}${num(d)}</span>
        <span class="duas"><i style="width:${Math.max(0, c.antes) / max * 100}%;--c:var(--cinza)"></i><span class="n">${num(c.antes)}</span><i style="width:${Math.max(0, c.valor) / max * 100}%;--c:var(--g1)"></i><span class="n">${num(c.valor)}</span></span></button>`; })}</div></section>`;
    }
    const max = Math.max(1, l[0].valor);
    return html`<section class="bloco"><header><h2>${nome}</h2></header><div class="papel rank rel">${l.map((c) => { const k = nomeRel(c.id); return html`<button type="button" data-g="${c.id}" data-t="${tipo}">${disco(k.icone, k.cor, 'p')}<b>${k.nome}${tot > 0 && c.valor > 0 && html` <small>${Math.round(c.valor / tot * 100)}%</small>`}</b>${din(c.valor)}<span class="fio" style="--c:${k.cor}"><i style="width:${Math.max(0, c.valor) / max * 100}%"></i></span>${varia(c.valor, c.antes, bom, r.compara) || html`<span></span>`}</button>`; })}</div></section>`;
  };
  const maxO = Math.max(1, ...r.origens.map((o) => o.valor));
  if (nada) { por(el, html`<div class="papel vazio">${marca()}<span>Nada neste período</span></div>`); return; }
  const mesesTab = varios && html`<section class="bloco"><header><h2>Mês a mês</h2></header><div class="papel rola"><table class="tabela meses-tab"><thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Sobra</th><th class="so-largo-c">Saldo</th></tr></thead><tbody>${r.meses.map((m) => html`<tr data-ver-mes="${m.mes}" tabindex="0"><td>${mesCurto(m.mes, r.de.slice(0, 4) !== r.ate.slice(0, 4))}</td><td><span class="n">${num(m.receitas)}</span></td><td><span class="n">${num(m.despesas)}</span></td><td><span class="n ${m.receitas < m.despesas && 'despesa'}">${num(m.receitas - m.despesas)}</span></td><td class="so-largo-c"><span class="n">${num(m.saldo)}</span></td></tr>`)}</tbody>
      <tfoot><tr><td>Média</td>${[r.totais.receitas, r.totais.despesas, r.totais.receitas - r.totais.despesas].map((v) => html`<td><span class="n">${num(Math.round(v / r.meses.length))}</span></td>`)}<td class="so-largo-c"></td></tr></tfoot></table></div></section>`;
  por(el, html`<div class="folga">
      ${varios && html`<section class="bloco"><header><h2>Receitas e despesas</h2><div class="legenda lado"><div style="--c:var(--g-receita)">Receitas</div><div style="--c:var(--g-despesa)">Despesas</div></div></header><div class="papel graf" data-graf="pares"></div></section>`}
      ${r.dias && r.dias.agora.concat(r.dias.antes).some((v) => v > 0) && html`<section class="bloco"><header><h2>Gasto acumulado</h2><div class="legenda lado"><div style="--c:var(--g-despesa)">${comp ? B : mesCurto(r.de)}</div><div style="--c:var(--cinza)">${comp ? A : mesCurto(r.antes_de)}</div></div></header><div class="papel graf" data-graf="dias"></div></section>`}
      ${!comp && blocoRealizado(r.realizado)}
      ${grupo('despesa', comp ? 'Despesas' : 'Despesas por categoria')}${mesesTab}</div>
    <div class="folga">
      ${varios && html`<section class="bloco"><header><h2>Saldo</h2></header><div class="papel graf" data-graf="saldo"></div></section>`}
      ${grupo('receita', comp ? 'Receitas' : 'Receitas por categoria')}
      ${!comp && r.origens.length > 1 && html`<section class="bloco"><header><h2>De onde saiu</h2></header><div class="papel rank rel parado">${r.origens.map((o) => { const c = o.cartao_id ? cartao(o.cartao_id) : conta(o.conta_id); return html`<div>${disco(o.cartao_id ? 'credit-card' : TIPO_CONTA[c?.tipo]?.[1] || 'wallet', c?.cor || '#7A8699', 'p')}<b>${c?.nome || ''}</b>${din(o.valor)}<span class="fio" style="--c:${c?.cor || '#7A8699'}"><i style="width:${Math.max(0, o.valor) / maxO * 100}%"></i></span><span></span></div>`; })}</div></section>`}
      ${!comp && r.maiores.length > 1 && html`<section class="bloco"><header><h2>Maiores despesas</h2></header><div class="papel maiores">${r.maiores.map((l) => linhaLanc(l, { dia: true }))}</div></section>`}</div>`);
  const g = (n) => $(`[data-graf=${n}]`, el);
  if (g('pares')) graficoPares(g('pares'), r.meses);
  if (g('dias')) graficoLinhas(g('dias'), [{ nome: comp ? A : mesCurto(r.antes_de), v: r.dias.antes, cor: 'var(--cinza)' }, { nome: comp ? B : mesCurto(r.de), v: r.dias.agora, cor: 'var(--g-despesa)', forte: true }], { zero: true, marca: (i) => i + 1, titulo: (i) => `Dia ${i + 1}`, rotulos: [0, 4, 9, 14, 19, 24, Math.max(r.dias.agora.length, r.dias.antes.length) - 1] });
  if (g('saldo')) graficoLinhas(g('saldo'), [{ nome: 'Saldo', v: r.meses.map((m) => m.saldo), cor: 'var(--g1)', forte: true, area: true }], { marca: (i) => mesCurto(r.meses[i].mes), titulo: (i) => nomeMes(r.meses[i].mes) });
  if ($('.maiores', el)) ligarLancs($('.maiores', el), r.maiores);
}

/* ---------- previsto x realizado ---------- */
const linhaMudou = (l) => { const c = nomeRel(l.categoria_id || 0); return html`<button type="button" class="item" data-mudou="${l.id}">${disco(c.icone, c.cor)}<span class="meio"><b>${l.descricao}</b><span class="sub"><span class="fixo">${curta(l.data)}</span><span class="n">${num(l.valor - l.dif)} ${new Trecho('&rsaquo;')} ${num(l.valor)}</span></span></span><span class="fim">${seloDif(l.dif, l.tipo)}</span></button>`; };
const linhaFixa = (x) => { const c = nomeRel(x.categoria_id || 0); return html`<button type="button" class="item" data-mudou="${x.id}">${disco(c.icone, c.cor)}<span class="meio"><b>${x.descricao}</b><span class="sub"><span class="n">${num(x.antes)}</span><span class="fixo">${mesCurto(x.antes_em)}</span>${new Trecho('&rsaquo;')}<span class="n">${num(x.valor)}</span><span class="fixo">${mesCurto(x.em)}</span></span></span><span class="fim">${varia(x.valor, x.antes, x.tipo === 'receita' ? 1 : -1) || seloDif(x.valor - x.antes, x.tipo)}</span></button>`; };
/** Barra: o que já saiu, o que falta e a marca de onde estava previsto chegar. */
function quadroRealizado(z) {
  return [['despesa', 'Despesas'], ['receita', 'Receitas']].filter(([t]) => z[t].previsto > 0 || z[t].feito > 0 || z[t].falta > 0).map(([t, nome]) => {
    const x = z[t], fim = x.feito + x.falta, max = Math.max(x.previsto, fim, 1), pc = (v) => Math.max(0, v) / max * 100;
    return html`<div class="real-l" style="--c:var(--g-${t})"><div class="topo-r"><b>${nome}</b>${seloDif(fim - x.previsto, t)}</div>
      <div class="barra-r"><i style="width:${pc(x.feito)}%"></i><i class="falta" style="width:${pc(x.falta)}%"></i><em style="left:${pc(x.previsto)}%"></em></div>
      <dl><div><dt><i class="risca"></i>Previsto</dt><dd>${din(x.previsto)}</dd></div><div><dt><i></i>Realizado</dt><dd>${din(x.feito)}</dd></div><div><dt><i class="falta"></i>Falta</dt><dd>${din(x.falta)}</dd></div></dl></div>`;
  });
}
function blocoRealizado(z) {
  const q = quadroRealizado(z), ls = [...z.mudou.slice(0, 3).map(linhaMudou), ...(z.mudou.length ? [] : z.fixas.slice(0, 3).map(linhaFixa))];
  if (!q.length) return '';
  return html`<section class="bloco"><header><h2>Previsto x realizado</h2>${(z.mudou.length > 0 || z.fixas.length > 0) && html`<button type="button" class="bt texto" data-realizado>Ver tudo</button>`}</header><div class="papel real">${q}${ls.length > 0 && html`<div class="mudou-l">${ls}</div>`}</div></section>`;
}
function abrirRealizado() {
  const { dados } = relAberto;
  let z = relAberto.r.realizado;
  const f = folha('Previsto x realizado', '', { aoFechar: () => removeEventListener('vj-mudou', refazer) });
  const ver = () => {
    const soma = (t, k) => z[t][k], lista = (nome, l, linha) => l.length > 0 && html`<section class="bloco"><header><h2>${nome}</h2></header><div class="papel" style="box-shadow:0 0 0 1px var(--traco)">${l.map(linha)}</div></section>`;
    por($('.rolagem', f.el), html`<div class="forma" style="gap:20px"><div class="papel real" style="box-shadow:0 0 0 1px var(--traco)">${quadroRealizado(z)}</div>
      ${(soma('despesa', 'subiu') > 0 || soma('despesa', 'baixou') > 0) && html`<div class="dupla subiu-b"><div><small>${ic('arrow-up', 'despesa')}Aumentou</small>${din(soma('despesa', 'subiu'))}</div><div><small>${ic('arrow-down', 'receita')}Baixou</small>${din(soma('despesa', 'baixou'))}</div></div>`}
      ${lista('Despesas que mudaram', z.mudou.filter((l) => l.tipo === 'despesa'), linhaMudou)}${lista('Receitas que mudaram', z.mudou.filter((l) => l.tipo === 'receita'), linhaMudou)}${lista('Contas fixas', z.fixas, linhaFixa)}
      ${!z.mudou.length && !z.fixas.length && html`<div class="vazio">Tudo saiu como previsto</div>`}</div>`);
  };
  const refazer = async () => { if (f.saindo) return; try { z = (await pedir('relatorio', dados)).realizado; ver(); } catch { /* fica como estava */ } };
  ver();
  addEventListener('vj-mudou', refazer);
  f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-mudou]'); if (b) abrirPorId(Number(b.dataset.mudou)); });
}

/* ---------- escolher ---------- */
function pegarMes(atual, ao) {
  let ano = Number(atual.slice(0, 4));
  const f = folha('Mês', '', { classe: 'pequena' });
  const ver = () => por($('.rolagem', f.el), html`<div class="mes" style="margin-bottom:12px"><button type="button" class="redondo" data-ano="-1" aria-label="Ano anterior">${ic('caret-left')}</button><b style="text-align:center">${ano}</b><button type="button" class="redondo" data-ano="1" aria-label="Próximo ano">${ic('caret-right')}</button></div>
    <div class="meses">${MESES.map((n, i) => { const m = `${ano}-${String(i + 1).padStart(2, '0')}`; return html`<button type="button" data-m="${m}" class="${m === mesDe(hoje()) && 'agora'}" aria-pressed="${m === atual}">${n.slice(0, 3)}</button>`; })}</div>`);
  ver();
  f.el.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-ano]'), m = e.target.closest('[data-m]');
    if (a) { ano = Math.max(2000, Math.min(2099, ano + Number(a.dataset.ano))); ver(); }
    if (m) { await f.fechar(); ao(m.dataset.m); }
  });
}
function escolherDatas() {
  const l = REL.de ? REL : limitesRel();
  const f = folha('Período', html`<form class="forma"><div class="dupla">${campo('de', 'De', { tipo: 'date', valor: l.de, required: true })}${campo('ate', 'Até', { tipo: 'date', valor: l.ate, required: true })}</div><button class="bt cheio" type="submit">Ver</button></form>`, { classe: 'pequena' });
  ligarForma($('form', f.el), async (d) => {
    if (d.de > d.ate) [d.de, d.ate] = [d.ate, d.de];
    const n = (Number(d.ate.slice(0, 4)) - Number(d.de.slice(0, 4))) * 12 + Number(d.ate.slice(5, 7)) - Number(d.de.slice(5, 7));
    if (n > 24) throw new Recusa('Escolha até 2 anos.', 'ate');
    Object.assign(REL, { tipo: 'datas', de: d.de, ate: d.ate });
    await f.fechar(); VJ.atualizar();
  });
}
/** Lançamentos que formam uma categoria do relatório. */
async function abrirGrupo(tipo, id) {
  const { dados } = relAberto, k = nomeRel(id);
  let { r } = relAberto, l;
  const itens = async () => { l = (await pedir('relatorio_itens', { ...dados, tipo, categoria_id: id })).lista; };
  try { await itens(); } catch (e) { return falhou(e); }
  const f = folha(k.nome, '', { aoFechar: () => removeEventListener('vj-mudou', refazer) });
  const ver = () => { const c = r.categorias[tipo].find((x) => x.id === id); if (!c) return void f.fechar(); const max = Math.max(1, ...c.subs.map((s) => s.valor)); por($('.rolagem', f.el), html`<div class="forma" style="gap:20px"><div class="total-grupo">${disco(k.icone, k.cor)}${din(c.valor)}${c.antes > 0 && html`<small>Antes: ${din(c.antes)}</small>`}</div>
    ${c.subs.length > 0 && html`<div class="papel rank rel parado" style="box-shadow:0 0 0 1px var(--traco)">${c.subs.map((s) => { const q = nomeRel(s.id); return html`<div>${disco(q.icone, k.cor, 'p')}<b>${s.id === id ? 'Outros' : q.nome}</b>${din(s.valor)}<span class="fio" style="--c:${k.cor}"><i style="width:${Math.max(0, s.valor) / max * 100}%"></i></span><span></span></div>`; })}</div>`}
    ${l.length ? html`<div class="papel itens" style="box-shadow:0 0 0 1px var(--traco)">${l.map((i) => linhaLanc(i.especie ? { ...i, repeticao: null } : i, { dia: true }))}</div>` : html`<div class="vazio">Nada neste período</div>`}</div>`); };
  const refazer = async () => { if (f.saindo) return; try { [r] = await Promise.all([pedir('relatorio', dados), itens()]); ver(); } catch { /* fica como estava */ } };
  ver();
  addEventListener('vj-mudou', refazer);
  f.el.addEventListener('click', (e) => {
    const i = e.target.closest('[data-l]'), ck = e.target.closest('.ck'), x = i && l.find((y) => String(y.id) === i.dataset.l);
    if (!x || x.especie) return;
    if (ck) return pagar(x, ck);
    if (e.target.closest('[data-valor]')) editarValor(x);
    else if (e.target.closest('.abrir')) abrirLancamento(x);
  });
}

/* ---------- exportar ---------- */
function exportar() {
  const celular = matchMedia('(pointer:coarse)').matches;
  const f = folha('Exportar', html`<div class="forma"><div class="formatos"><button type="button" data-fm="pdf"><span class="folhinha" style="--c:#C8323E">PDF</span>Relatório</button><button type="button" data-fm="xlsx"><span class="folhinha" style="--c:#0B7A48">XLS</span>Excel</button></div>
    <label class="marcar"><span>Lançamentos no PDF</span><input type="checkbox" class="chave" checked></label><div class="pronto" aria-live="polite"></div></div>`, { classe: 'pequena' });
  let url;
  const { dados } = relAberto;
  f.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-fm]');
    if (!b || $('.gira', f.el)) return;
    b.classList.add('gira');
    por($('.pronto', f.el), '');
    try {
      const r = await pedir('relatorio_exportar', { ...dados, formato: b.dataset.fm, lista: $('.chave', f.el).checked });
      const by = Uint8Array.from(atob(r.dados), (c) => c.charCodeAt(0)), arq = new File([by], r.nome, { type: r.tipo });
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(arq);
      const salvar = () => { const a = document.createElement('a'); a.href = url; a.download = r.nome; f.el.append(a); a.click(); a.remove(); };
      if (!celular) { salvar(); avisar('Arquivo salvo'); return; }
      const envia = navigator.canShare?.({ files: [arq] });
      por($('.pronto', f.el), html`<div class="recado">${ic('check-circle-cheio')}<span><b>${r.nome}</b>${by.length > 1048576 ? (by.length / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.ceil(by.length / 1024) + ' KB'}</span></div><div class="${envia && 'dupla'}"><button type="button" class="bt cheio largo" data-salva>${ic('download-simple')}Salvar</button>${envia && html`<button type="button" class="bt leve largo" data-envia>${ic('share-network')}Enviar</button>`}</div>`);
      if (!calmo) gsap.from($('.pronto', f.el).children, { y: 14, opacity: 0, duration: .35, stagger: .06, ease: 'power3.out', clearProps: 'all' });
      $('[data-salva]', f.el).onclick = salvar;
      if (envia) $('[data-envia]', f.el).onclick = () => navigator.share({ files: [arq] }).catch(() => {});
    } catch (x) { falhou(x); } finally { b.classList.remove('gira'); }
  });
}
