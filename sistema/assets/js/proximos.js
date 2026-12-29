'use strict';
/* Próximos meses: o que já está marcado, mês a mês, e quanto uma compra pesaria. */
const PREV = { meses: 6, diario: false, compra: null, aberto: '' };
const diaMesN = (d) => `${Number(d.slice(8))} de ${MESES[d.slice(5, 7) - 1]}${d.slice(0, 4) === hoje().slice(0, 4) ? '' : ' de ' + d.slice(0, 4)}`;

TELAS.proximos = async (el, _, mudou) => {
  if (mudou || !$('.hero-prev', el)) {
    PREV.compra = null;
    por(el, html`<section class="hero hero-prev" style="padding-bottom:24px">${topoSimples()}<div class="trio" style="grid-template-columns:1fr"><div class="g"><small class="r-menor">Menor saldo</small>${contador(null, 'v-menor')}</div></div></section>
      <div class="pagina duas"><div class="folga"><section class="papel graf-prev"><div class="cab-prev">${seg('prev', [['6', '6 meses'], ['12', '12 meses']], String(PREV.meses), 'mini')}</div><div class="graf"></div><label class="marcar dia-a-dia" hidden><span></span><input type="checkbox" class="chave" data-diario ${PREV.diario && new Trecho('checked')}></label></section>
        <section class="papel pad simula"><h2>E se eu comprar?</h2><div class="valorzao"><span>R$</span><input name="valor" inputmode="numeric" placeholder="0,00" aria-label="Valor da compra" data-solto="1"></div>
          <div class="dupla"><label class="campo"><span>Onde</span><select name="origem"></select></label><div class="campo"><span>Parcelas</span><div class="passo"><button type="button" class="redondo" data-parc="-1" aria-label="Menos">${ic('caret-left')}</button><input name="parcelas" inputmode="numeric" value="1" aria-label="Parcelas"><button type="button" class="redondo" data-parc="1" aria-label="Mais">${ic('caret-right')}</button></div></div></div>
          <div class="veredito" aria-live="polite" hidden></div></section></div>
      <div class="folga"><section class="bloco"><header><h2>Mês a mês</h2></header><div class="papel meses-prev"></div></section><section class="bloco parc-prev" hidden></section></div></div>`);
    const s = $('.simula', el), i = (n) => $(`[name=${n}]`, s);
    let t;
    const simular = () => {
      clearTimeout(t);
      t = setTimeout(() => { const v = lerDin(i('valor').value); PREV.compra = v > 0 ? { valor: v, parcelas: Math.max(1, Math.min(120, parseInt(i('parcelas').value) || 1)), origem: i('origem').value } : null; verPrevisao(el); }, 350);
    };
    por(i('origem'), opcoesOrigem('despesa', cartoesLivres()[0] ? 'c' + cartoesLivres()[0].id : String(contasLivres()[0]?.id || '')));
    ligarDinheiro(i('valor'), { ao: simular });
    i('origem').addEventListener('change', simular);
    i('parcelas').addEventListener('input', simular);
    ligarSeg($('.seg', el), (v) => { PREV.meses = Number(v); verPrevisao(el); });
    $('[data-diario]', el).addEventListener('change', (e) => { PREV.diario = e.target.checked; verPrevisao(el); });
    $('.pagina', el).addEventListener('click', (e) => {
      const p = e.target.closest('[data-parc]'), m = e.target.closest('[data-mes-prev]'), v = e.target.closest('[data-ver-mes]');
      if (p) { i('parcelas').value = Math.max(1, Math.min(120, (parseInt(i('parcelas').value) || 1) + Number(p.dataset.parc))); simular(); }
      if (m) { const a = m.getAttribute('aria-expanded') !== 'true'; PREV.aberto = a ? m.dataset.mesPrev : ''; $$('[data-mes-prev]', el).forEach((b) => { b.setAttribute('aria-expanded', b === m && a); b.nextElementSibling.hidden = !(b === m && a); }); }
      if (v) { filtro = { ...FILTRO }; VJ.mes = v.dataset.verMes; location.hash = '#/lancamentos'; }
      if (e.target.closest('[data-comprar]')) { const c = PREV.compra, k = c.origem[0] === 'c' ? cartao(Number(c.origem.slice(1))) : null; lancar({ valor: c.valor, ...(k ? { cartao_id: k.id, conta_id: k.conta_id } : { conta_id: Number(c.origem) }) }, 'despesa', { parcelas: c.parcelas }); }
    });
  }
  verPrevisao(el);
};
async function verPrevisao(el) {
  const eu = ++pedidoAtual;
  let r;
  try { const qual = { meses: PREV.meses, diario: PREV.diario, compra: PREV.compra || undefined }; r = await buscar('prev' + JSON.stringify(qual), 'previsao', qual); } catch (e) { if (eu === pedidoAtual) semDados(e); return; }
  if (eu !== pedidoAtual || VJ.tela !== 'proximos') return;
  const c = r.compra, ms = r.meses, p = (m) => c ? m.com : m, pior = ms.reduce((a, m) => p(m).menor < p(a).menor ? m : a), w = p(pior);
  $('.r-menor', el).textContent = `Menor saldo, ${w.menor_dia === hoje() ? 'hoje' : diaMesN(w.menor_dia)}`;
  correr($('.v-menor', el), w.menor);
  const dd = $('.dia-a-dia', el);
  dd.hidden = !r.media;
  por($('span', dd), html`Gastos do dia a dia <small>${din(r.media)} por mês</small>`);
  const vazio = ms.every((m) => !m.fim && !p(m).fim);
  $('.graf', el).hidden = vazio;
  if (!vazio) graficoLinhas($('.graf', el), [{ nome: c ? 'sem a compra' : 'previsto', v: ms.map((m) => m.fim), cor: c ? 'var(--cinza)' : 'var(--g1)', forte: !c, area: !c }, ...(c ? [{ nome: 'com a compra', v: ms.map((m) => m.com.fim), cor: 'var(--g1)', forte: true, area: true }] : [])], { marca: (i) => mesCurto(ms[i].mes), titulo: (i) => `Fim de ${mesRotulo(ms[i].mes)}` });

  const v = $('.veredito', el);
  v.hidden = !c;
  if (c) {
    const base = Math.min(...ms.map((m) => m.menor)), k = PREV.compra.origem[0] === 'c' ? cartao(Number(PREV.compra.origem.slice(1))) : null, livre = k?.limite ? k.limite - k.usado : null, fura = livre !== null && PREV.compra.valor > livre;
    const quebra = ms.find((m) => m.com.menor < 0 && m.menor >= 0);
    v.className = `veredito ${quebra || fura ? 'ruim' : ''}`;
    por(v, html`<div class="cab-ver">${ic(quebra || fura ? 'warning-circle' : 'check-circle')}<span><b>${quebra ? `Fica negativo em ${diaMesN(quebra.com.menor_dia)}` : fura ? `Passa do limite do ${k.nome}` : base < 0 ? 'Já ficaria negativo sem a compra' : 'Cabe no que está previsto'}</b><small>${c.parcelas > 1 ? html`${c.parcelas}x de ${din(c.parcela)}, até ${mesRotulo(mesDe(c.ultima))}` : html`${c.primeira === hoje() ? 'Sai hoje' : `Sai em ${diaMesN(c.primeira)}`}`}</small></span></div>
      <dl class="dados-pix"><div><dt>Menor saldo</dt><dd>${din(w.menor, w.menor < 0 && 'despesa')}</dd></div>${c.parcelas > 1 && html`<div><dt>Fim de ${mesRotulo(ms.at(-1).mes)}</dt><dd>${din(ms.at(-1).com.fim, ms.at(-1).com.fim < 0 && 'despesa')}</dd></div>`}${fura && html`<div><dt>Acima do limite</dt><dd>${din(PREV.compra.valor - livre, 'despesa')}</dd></div>`}</dl>
      <button type="button" class="bt cheio largo" data-comprar>${ic('plus')}Lançar</button>`);
  }
  const det = (n, x) => x !== 0 && html`<div><dt>${n}</dt><dd>${comSinal(x)}</dd></div>`;
  por($('.meses-prev', el), ms.map((m, i) => { const z = p(m), aberto = PREV.aberto === m.mes, sobra = z.fim - (i ? p(ms[i - 1]).fim : m.inicial); return html`<button type="button" class="item mes-prev" data-mes-prev="${m.mes}" aria-expanded="${String(aberto)}"><span class="meio"><b>${nomeMes(m.mes)}</b><span class="sub">${z.menor < 0 ? html`<span class="selo atraso">${ic('warning-circle')}${curta(z.menor_dia)}</span>` : ''}${sobra !== 0 && comSinal(sobra)}</span></span><span class="fim">${din(z.fim, z.fim < 0 && 'despesa')}</span>${ic('caret-down')}</button>
    <div class="detalhe-prev" ${!aberto && new Trecho('hidden')}><dl class="dados-pix">${det('Receitas', m.entra)}${det('Fixas', m.fixas)}${det('Parceladas', m.parcelas)}${det('Faturas', m.faturas)}${det('Outras', m.outras)}${det('Dia a dia', m.diario)}${det('Transferências', m.transf)}${c && det('A compra', sobra - (m.fim - m.inicial))}<div><dt>Menor saldo, ${curta(z.menor_dia)}</dt><dd>${din(z.menor, z.menor < 0 && 'despesa')}</dd></div></dl><button type="button" class="bt texto" data-ver-mes="${m.mes}">Ver lançamentos</button></div>`; }));

  const q = $('.parc-prev', el);
  q.hidden = !r.parcelas.length;
  por(q, html`<header><h2>Parcelas</h2>${din(r.parcelas.reduce((s, x) => s + x.valor, 0))}</header><div class="papel">${r.parcelas.map((x) => { const k = categoria(x.categoria_id), o = x.cartao_id ? cartao(x.cartao_id) : conta(x.conta_id); return html`<div class="item parc">${disco(k?.icone || 'tag', k?.cor || '#7A8699', 'p')}<span class="meio"><b>${x.descricao}</b><span class="sub"><span>Termina em ${mesRotulo(mesDe(x.ultima))}${o && `, ${o.nome}`}</span></span><span class="fio" style="--c:${k?.cor || '#7A8699'};margin-top:6px"><i style="width:${(x.total - x.faltam) / x.total * 100}%"></i></span></span><span class="fim">${din(x.valor)}<small>${x.faltam > 1 ? `faltam ${x.faltam}` : 'última'}</small></span></div>`; })}</div>`);
}
