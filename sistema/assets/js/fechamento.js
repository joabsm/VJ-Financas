'use strict';
/* Fechamento do mês: o que entrou e sobrou, quem pagou o quê, o que subiu, e cada um confere. */
const catFecha = (id) => id === -1 ? { nome: 'Adiantamento de fatura', icone: 'credit-card', cor: '#7A8699' } : categoria(id) || { nome: 'Sem categoria', icone: 'tag', cor: '#7A8699' };
TELAS.fechamento = async (el, resto, mudou) => {
  const alvo = resto?.[0];
  if (/^20\d\d-\d\d$/.test(alvo || '')) { VJ.mes = alvo; history.replaceState(history.state, '', '#/fechamento'); if (!mudou) mudou = true; }
  if (mudou || !$('.hero-fecha', el)) por(el, html`<section class="hero hero-fecha">${topo1()}<div class="trio"><div><small>Entrou</small>${contador(null, 'v-ent')}</div><div class="g"><small class="r-sobra">Sobrou</small>${contador(null, 'v-sob')}</div><div><small>Saiu</small>${contador(null, 'v-sai')}</div></div></section><div class="pagina duas" id="corpo-fecha"></div>`);
  const eu = ++pedidoAtual, chave = 'fecha' + VJ.mes;
  let r = VJ.cache[chave];
  if (!r) {
    try { r = await buscar(chave, 'fechamento', { mes: VJ.mes }); } catch (e) { if (eu === pedidoAtual) semDados(e); return; }
    if (eu !== pedidoAtual || VJ.tela !== 'fechamento') return;
  }
  verFechamento(el, r);
};
function verFechamento(el, r) {
  const t = r.totais, sobra = t.entrou - t.saiu, a = r.antes, ms = osDois(), d = r.dois, corpo = $('#corpo-fecha', el), tem = t.entrou || t.saiu || t.a_pagar || t.a_receber;
  $('.r-sobra', el).textContent = sobra < 0 ? 'Faltou' : r.aberto ? 'Sobra até agora' : 'Sobrou';
  correr($('.v-ent', el), t.entrou); correr($('.v-sai', el), t.saiu); correr($('.v-sob', el), Math.abs(sobra), .9);
  $('.hero-fecha .trio', el).classList.toggle('longo', [t.entrou, t.saiu, sobra].reduce((s, v) => s + num(v).length, 0) > 23);
  if (!tem) { por(corpo, html`<section class="papel vazio">${marca()}<span>Nada em ${mesRotulo(r.mes)}</span></section>`); return; }
  const antes = MESES[somaMes(r.mes, -1).slice(5) - 1], tot = d ? Math.max(1, ms.reduce((s, m) => s + Math.max(0, d.pagou[m.id]), 0)) : 1, cores = d && coresDois();
  const linhaCat = (x, sub, v, cl) => { const c = catFecha(x.id); return html`<button type="button" class="item" data-cat-fecha="${x.id}">${disco(c.icone, c.cor, 'p')}<span class="meio"><b>${c.nome}</b><span class="sub">${sub}</span></span><span class="fim"><span class="n ${cl}">${v}</span></span></button>`; };
  const feitos = r.conferido, eu = feitos.find((c) => c.id === VJ.e.eu.id), gente = perfilAtual().membros;
  por(corpo, html`<div class="folga">
    ${d && html`<section class="bloco"><header><h2>Quem pagou</h2></header><div class="papel quem-pagou"><div class="fio-duplo" aria-hidden="true">${ms.map((m, i) => html`<i style="width:${Math.max(0, d.pagou[m.id]) / tot * 100}%;--c:${cores[i]}"></i>`)}</div>
      <div class="dois-lados">${ms.map((m) => html`<div><div class="cab-lado">${pessoa(m)}<span><b>${primeiro(m)}</b>${din(d.pagou[m.id])}</span></div>${(d.cats[m.id] || []).map((x) => { const c = catFecha(x.id); return html`<div class="gasto-lado">${disco(c.icone, c.cor, 'p')}<span><b>${c.nome}</b>${din(x.v)}</span></div>`; })}</div>`)}</div>
      ${d.pagou[0] !== 0 && html`<div class="outros"><div><span>Pago pelos dois</span>${din(d.pagou[0])}</div></div>`}</div>
      ${d.saldo !== null && html`<a class="papel item" href="#/dois" style="margin-top:12px"><span class="pessoas">${ms.map((m) => pessoa(m))}</span><span class="meio"><b>${d.saldo ? `${primeiro(d.saldo > 0 ? ms[1] : ms[0])} paga a ${primeiro(d.saldo > 0 ? ms[0] : ms[1])}` : 'Tudo certo entre vocês'}</b>${!r.aberto && html`<span class="sub"><span>Saldo de hoje</span></span>`}</span>${d.saldo !== 0 && html`<span class="fim">${din(Math.abs(d.saldo))}</span>`}${ic('caret-right')}</a>`}</section>`}
    ${r.subiu.length > 0 && html`<section class="bloco"><header><h2>Subiu</h2></header><div class="papel">${r.subiu.map((x) => linhaCat(x, x.media ? html`<span>${din(x.agora)}, média ${din(x.media)}</span>` : html`<span>${din(x.agora)}, sem gasto antes</span>`, html`+${num(x.dif)}`, 'despesa'))}</div></section>`}
    ${r.desceu.length > 0 && html`<section class="bloco"><header><h2>Desceu</h2></header><div class="papel">${r.desceu.map((x) => linhaCat(x, html`<span>${din(x.agora)}, média ${din(x.media)}</span>`, html`−${num(-x.dif)}`, 'receita'))}</div></section>`}</div>
  <div class="folga">
    <section class="papel confere"><div class="gente">${gente.map((m) => { const c = feitos.find((x) => x.id === m.id); return html`<div class="${c && 'ok'}">${pessoa(m, 'g')}<span class="visto">${ic('check')}</span><b>${m.id === VJ.e.eu.id ? 'Você' : primeiro(m)}</b><small>${c ? c.mudou ? 'Mudou depois' : 'Conferiu' : 'Falta conferir'}</small></div>`; })}</div>
      ${!r.futuro && (eu && !eu.mudou ? html`<button type="button" class="bt texto" data-conferir="0">Desfazer</button>` : html`<button type="button" class="bt cheio largo" data-conferir="1">${ic('check')}${eu ? 'Conferir de novo' : `Conferir ${mesRotulo(r.mes)}`}</button>`)}</section>
    <section class="bloco"><header><h2>Contra ${antes}</h2></header><div class="papel dados-pix"><div><dt>Entrou</dt><dd>${varia(t.entrou, a.entrou, 1)} ${din(a.entrou)}</dd></div><div><dt>Saiu</dt><dd>${varia(t.saiu, a.saiu, -1)} ${din(a.saiu)}</dd></div><div><dt>Sobrou</dt><dd>${din(a.entrou - a.saiu, a.entrou < a.saiu && 'despesa')}</dd></div></div></section>
    ${(t.a_pagar > 0 || t.a_receber > 0) && html`<section class="bloco"><header><h2>Ainda pendente</h2></header><button type="button" class="papel dados-pix" data-pendentes>${t.a_pagar > 0 && html`<div><dt>A pagar</dt><dd>${din(t.a_pagar, 'despesa')}</dd></div>`}${t.a_receber > 0 && html`<div><dt>A receber</dt><dd>${din(t.a_receber, 'receita')}</dd></div>`}</button></section>`}
    ${r.maiores.length > 0 && html`<section class="bloco"><header><h2>Maiores gastos</h2></header><div class="papel maiores">${r.maiores.map((l) => linhaLanc(l, { dia: true }))}</div></section>`}
    ${r.orcamento.length > 0 && html`<section class="bloco"><header><h2>Passou do orçamento</h2></header><div class="papel">${r.orcamento.map((o) => linhaCat({ id: o.categoria_id }, html`<span>${din(o.total)} de ${din(o.valor)}</span>`, html`+${num(o.total - o.valor)}`, 'despesa'))}</div></section>`}
    ${r.guardado !== 0 && html`<section class="papel item">${disco('target', '#00A96B', 'p')}<span class="meio"><b>${r.guardado > 0 ? 'Guardado em objetivos' : 'Retirado dos objetivos'}</b></span><span class="fim">${din(Math.abs(r.guardado))}</span></section>`}</div>`);
  const mg = $('.maiores', corpo);
  if (mg) ligarLancs(mg, r.maiores);
  corpo.onclick = async (e) => {
    const c = e.target.closest('[data-conferir]'), k = e.target.closest('[data-cat-fecha]');
    if (k) { filtro = { ...FILTRO, cat: Math.max(0, Number(k.dataset.catFecha)) }; location.hash = '#/lancamentos'; }
    if (e.target.closest('[data-pendentes]')) { filtro = { ...FILTRO, tipo: 'pendentes' }; location.hash = '#/lancamentos'; }
    if (c) comBotao(c, async () => {
      const sim = c.dataset.conferir === '1', n = await pedir('fechamento_conferir', { mes: r.mes, desfazer: !sim });
      esquecer(); VJ.cache['fecha' + r.mes] = n;
      if (sim) novidadesDepois();
      verFechamento(el, n);
      if (sim && gente.length > 1 && gente.every((m) => n.conferido.some((x) => x.id === m.id && !x.mudou))) { avisar(`${nomeMes(r.mes)} conferido pelos dois`, { tempo: 5000 }); festa('#00A96B'); }
      if (sim && !calmo) gsap.from($$('.confere .ok .visto', el), { scale: 0, duration: .5, ease: 'back.out(2.4)', clearProps: 'transform' });
    });
  };
}
/** No começo do mês, na tela inicial. */
const lembreteFecho = (r) => r.fechar && html`<button type="button" class="papel item" data-ir-para="fechamento/${r.fechar}">${disco('calendar-check', '#00A96B')}<span class="meio"><b>Fechamento de ${mesRotulo(r.fechar)}</b></span>${ic('caret-right')}</button>`;
