'use strict';
/* O que dá para fazer com um lançamento sem abrir a edição: ver, mudar o valor e confirmar o pagamento. */
const corDoTipo = (l) => `var(--${l.valor < 0 ? 'receita' : { despesa: 'despesa', receita: 'receita', transferencia: 'transf' }[l.tipo]})`;
const discoDe = (l, cl = '') => { if (l.disco) return disco(...l.disco, cl); const c = categoria(l.categoria_id), ob = l.objetivo_id && objetivo(l.objetivo_id); return ob ? disco(ob.icone, ob.cor, cl) : l.tipo === 'transferencia' ? disco('arrows-left-right', '#2B59C3', cl) : disco(c?.icone || 'tag', c?.cor || '#7A8699', cl); };
const valorDe = (l) => l.valor < 0 ? html`<span class="n receita"><span class="rs">R$</span>+${num(-l.valor)}</span>` : din(l.valor, l.tipo);

/** Valor na lista: vira botão quando dá para mudar por aqui. */
const valorDaLinha = (l, cl, v) => l.grupo || l.especie || l.espelho ? html`<span class="${cl}">${v}</span>` : html`<button type="button" class="${cl} mexe" data-valor aria-label="Mudar valor de ${l.descricao}, R$ ${num(Math.abs(l.valor))}">${v}</button>`;

async function editarValor(l) {
  const antes = Math.abs(l.valor), valor = await calculadora({ titulo: l.descricao, valor: antes, cor: corDoTipo(l) });
  if (valor === null || valor === antes) return;
  const escopo = l.repeticao ? await perguntar('Aplicar em', ESCOPOS) : 'este';
  if (!escopo) return;
  try {
    const r = await mudar('lancamento_valor', { id: l.id, valor, escopo }), msg = html`${num(antes)} ${new Trecho('&rsaquo;')} ${din(valor)}`;
    if (r.alerta) avisarOrcamento(r.alerta, 'Valor mudado');
    else avisarComSaldo(msg, escopo === 'este' && !VJ.negativou ? { acao: 'Desfazer', aoTocar: () => mudar('lancamento_valor', { id: l.id, valor: antes }).catch(falhou) } : {});
  } catch (e) { falhou(e); }
}

/* ---------- a bolinha ---------- */
const FEITO = { despesa: ['pagamento', 'Pago', 'Pago em'], receita: ['recebimento', 'Recebido', 'Recebido em'], transferencia: ['transferência', 'Feita', 'Feita em'] };
/** Quanto passou ou faltou para o previsto. Subir é ruim na despesa e bom na receita. */
const seloDif = (dif, tipo) => dif ? html`<span class="varia ${(dif > 0) === (tipo === 'receita') ? 'receita' : 'despesa'}">${ic(dif > 0 ? 'arrow-up' : 'arrow-down')}<span class="n">${num(Math.abs(dif))}</span></span>` : '';
/** Pergunta antes de marcar: valor real, total ou parcial, dia e o que fazer com as próximas. Devolve null se a pessoa desistir. */
function confirmarPago(l, ct = conta(l.conta_id)) {
  return new Promise((ok) => {
    let r = null, valor = l.valor, parcial = false;
    const [nome, , em] = FEITO[l.tipo], venceu = l.data < hoje(), rec = l.tipo === 'receita', repete = l.repeticao === 'fixa' || (l.repeticao === 'parcelada' && l.numero < l.total);
    const f = folha(`Confirmar ${nome}`, html`<form class="forma conf">
      <div class="resumo-l">${discoDe(l)}<b>${l.descricao}</b><button type="button" class="valor-l" data-valor></button><small class="dif-c"></small></div>
      <div class="s-modo">${seg('modo', [['total', 'Total'], ['parcial', 'Parcial']], 'total')}
        <div class="abre so-prox"><div class="prox-c"></div></div>
        <div class="abre so-resto"><div>${campo('resto_em', `O que falta ${rec ? 'entra' : 'vence'} em`, { tipo: 'date', valor: venceu ? hoje() : l.data, min: '2000-01-01', required: true })}</div></div></div>
      <div class="s-dia"><span class="rotulo">${em}</span>${seg('dia', [['hoje', 'Hoje'], ...(venceu ? [['venc', curta(l.data)]] : []), ['outro', 'Outro dia']], 'hoje')}
        <div class="abre so-dia"><div>${campo('dia', em, { tipo: 'date', valor: venceu ? l.data : hoje(), max: hoje(), min: '2000-01-01', required: true })}</div></div></div>
      ${ct && !ct.espelho && html`<div class="depois-c">${disco(caraConta(ct).ic, ct.cor, 'p')}<div><span>${ct.nome}</span><p></p></div></div>`}
      <div class="dupla"><button type="button" class="bt leve" data-fechar>Cancelar</button><button type="submit" class="bt cheio">${ic('check')}Confirmar</button></div></form>`,
    { classe: 'pequena centro', aoFechar: () => ok(r) });
    const forma = $('form', f.el), dia = forma.elements.dia, resto = forma.elements.resto_em, sDia = $('.s-dia .seg', forma), abre = (c, v) => $(c, forma).classList.toggle('on', !!v);
    const ver = () => {
      const dif = valor - l.valor, muda = rec ? valor : -valor, prox = repete && !parcial && dif !== 0;
      por($('[data-valor]', forma), html`${valorDe({ ...l, valor })}${ic('calculator')}`);
      $('[data-valor]', forma).setAttribute('aria-label', `Mudar valor, R$ ${num(valor)}`);
      por($('.dif-c', forma), parcial ? html`Falta <span class="n">${num(-dif)}</span>` : dif ? html`Previsto <span class="n">${num(l.valor)}</span>${seloDif(dif, l.tipo)}` : l.repeticao === 'parcelada' ? `Parcela ${l.numero} de ${l.total}` : '');
      resto.disabled = !parcial;
      if (prox) { por($('.prox-c', forma), html`<div><span class="rotulo">Próximas</span>${seg('prox', [['este', html`Manter <span class="n">${num(l.valor)}</span>`], ['proximos', html`Mudar para <span class="n">${num(valor)}</span>`]], $('.prox-c .seg', forma)?.dataset.valor || 'este', 'duas-l')}</div>`); ligarSeg($('.prox-c .seg', forma)); }
      abre('.so-prox', prox); abre('.so-resto', parcial);
      if ($('.depois-c p', forma)) por($('.depois-c p', forma), html`${din(ct.saldo)}${ic('arrow-right')}${din(ct.saldo + muda, ct.saldo + muda < 0 && 'despesa')}`);
    };
    const quanto = (v, titulo) => calculadora({ titulo, valor: v, cor: corDoTipo(l) });
    const modo = ligarSeg($('.s-modo>.seg', forma), async (m) => {
      if (m === 'total') { parcial = false; valor = l.valor; return ver(); }
      if (valor >= l.valor) {
        const v = await quanto(0, rec ? 'Quanto entrou' : 'Quanto foi pago');
        if (v === null || v >= l.valor) { modo('total'); valor = v || l.valor; return ver(); }
        valor = v;
      }
      parcial = true; ver();
    });
    $('[data-valor]', forma).addEventListener('click', async () => {
      const v = await quanto(valor, l.descricao);
      if (v === null) return;
      if (parcial && v >= l.valor) { parcial = false; modo('total'); }
      valor = v; ver();
    });
    dia.disabled = true;
    ligarSeg(sDia, (v) => { abre('.so-dia', v === 'outro'); dia.disabled = v !== 'outro'; });
    ligarForma(forma, async () => {
      r = { pago_em: { hoje: hoje(), venc: l.data }[sDia.dataset.valor] || dia.value, ...(valor !== l.valor && { valor }), ...(parcial && { parcial: true, resto_em: resto.value }), ...($('.so-prox.on .seg', forma)?.dataset.valor === 'proximos' && { escopo: 'proximos' }) };
      await f.fechar();
    });
    ver();
    if (comMouse.matches) $('[type=submit]', forma).focus({ preventScroll: true });
  });
}
function confirmarVolta(l) {
  return new Promise((ok) => {
    let r = false;
    const f = folha(`Desfazer ${FEITO[l.tipo][0]}`, html`<div class="forma conf"><div class="resumo-l">${discoDe(l)}<b>${l.descricao}</b>${valorDe(l)}<small>${FEITO[l.tipo][2]} ${curta(l.pago_em || l.ref)}</small></div>
      <div class="dupla"><button type="button" class="bt leve" data-fechar>Cancelar</button><button type="button" class="bt leve perigo" data-sim>${ic('arrow-u-up-left')}Desfazer</button></div></div>`, { classe: 'pequena centro', aoFechar: () => ok(r) });
    $('[data-sim]', f.el).addEventListener('click', () => { r = true; f.fechar(); });
  });
}
/** Marca ou desmarca, sempre com confirmação. */
async function pagar(l, botao) {
  const sim = !l.pago, alheio = l.espelho && !donoDaqui(l.espelho);   // do Pessoal do outro: o servidor explica
  const o = alheio ? { pago_em: hoje() } : sim ? await confirmarPago(l) : await confirmarVolta(l) && {};
  if (!o) return;
  if (!o.parcial) { botao?.setAttribute('aria-pressed', sim); l.pago = sim ? 1 : 0; }
  try {
    const [r] = await Promise.all([mudar('lancamento_pagar', { id: l.id, pago: sim, ...o }), new Promise((ok) => setTimeout(ok, 380))]);
    contarPago(l, o, r, sim);
  } catch (e) { if (!o.parcial) { l.pago = sim ? 0 : 1; botao?.setAttribute('aria-pressed', !sim); } falhou(e); }
}
/** Só fala quando há algo a dizer: orçamento, saldo negativo, o que falta ou as próximas. */
function contarPago(l, o, r, sim = true) {
  const feito = sim ? FEITO[l.tipo][1] : 'Desfeito';
  if (r.alerta) avisarOrcamento(r.alerta, feito);
  else if (o.parcial) avisarComSaldo(html`Falta ${din(l.valor - o.valor)}`);
  else if (o.escopo) avisarComSaldo(html`Próximas em ${din(o.valor)}`);
  else if (VJ.negativou) avisarComSaldo(feito);
}

/* ---------- ver um lançamento ---------- */
function abrirLancamento(l) {
  if (l.espelho) return abrirCopia(l);
  let apagando = false;
  const refazer = async () => {
    if (apagando || f.saindo) return;
    try { l = (await pedir('lancamento', { id: l.id })).lancamento; ver(); } catch (e) { if (e instanceof Recusa) f.fechar(); }
  };
  const f = folha(TIPOS[l.tipo], '', { classe: 'pequena detalhe', aoFechar: () => removeEventListener('vj-mudou', refazer),
    botao: html`<button type="button" class="redondo" data-editar aria-label="Editar">${ic('pencil-simple')}</button><button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  por($('.rolagem', f.el), html`<div class="forma"><div class="ver-l forma"></div><div class="partes-l"></div><div class="comprovantes"></div></div>`);
  const linha = (d, nome, v) => html`<div class="item">${d}<span class="meio"><small>${nome}</small><b>${v}</b></span></div>`, cinza = (i) => disco(i, '#64748B', 'p');
  const ver = () => {
    const c = categoria(l.categoria_id), k = l.cartao_id && cartao(l.cartao_id), ct = conta(l.conta_id), para = conta(l.conta_destino_id), t = l.tipo === 'transferencia', ob = l.objetivo_id && objetivo(l.objetivo_id), ms = osDois();
    const [, feito, em] = FEITO[l.tipo], atraso = !k && !l.pago && l.ref < hoje(), quem = ms?.find((m) => m.id === l.criado_por), pg = ms && VJ.e.divisao && l.tipo === 'despesa' && !l.especie ? pagador(l) : null;
    por($('.ver-l', f.el), html`<div class="resumo-l">${discoDe(l)}<b>${l.descricao}</b>${l.especie ? valorDe(l) : html`<button type="button" class="valor-l" data-valor aria-label="Mudar valor, R$ ${num(Math.abs(l.valor))}">${valorDe(l)}${ic('calculator')}</button>`}</div>
      ${k ? '' : l.pago ? html`<button type="button" class="situ pago" data-pago>${ic('check-circle-cheio')}<span>${em} ${curta(l.pago_em || l.ref)}</span>${ic('arrow-u-up-left')}</button>`
        : html`<button type="button" class="bt cheio largo" data-pago>${ic('check')}Marcar como ${feito.toLowerCase()}</button>`}
      <div class="papel fina fatos">
        ${linha(cinza('calendar-blank'), k ? 'Compra' : l.tipo === 'despesa' ? 'Vencimento' : 'Data', html`${curta(l.data)}${atraso && html` <span class="selo atraso">${ic('warning-circle')}Atrasado</span>`}`)}
        ${ob ? linha(disco(ob.icone, ob.cor, 'p'), 'Objetivo', ob.nome) : !t && linha(disco(c?.icone || 'tag', c?.cor || '#7A8699', 'p'), 'Categoria', c?.pai_id ? html`${categoria(c.pai_id)?.nome} ${new Trecho('&rsaquo;')} ${c.nome}` : c?.nome || 'Sem categoria')}
        ${k ? html`<a class="item" href="#/cartoes/${k.id}/${l.fatura}" data-ir>${disco('credit-card', k.cor, 'p')}<span class="meio"><small>${k.nome}</small><b>Fatura de ${nomeMes(l.fatura).toLowerCase()}</b></span>${ic('caret-right')}</a>`
          : linha(disco(caraConta(ct || {}).ic, ct?.cor || '#64748B', 'p'), t ? 'De' : 'Conta', ct?.nome || '')}
        ${t && linha(disco(caraConta(para || {}).ic, para?.cor || '#64748B', 'p'), 'Para', para?.nome || '')}
        ${l.repeticao && linha(cinza(l.repeticao === 'fixa' ? 'repeat' : 'stack'), 'Repete', l.repeticao === 'fixa' ? FREQ[l.frequencia] || 'Todo mês' : `Parcela ${l.numero} de ${l.total}`)}
        ${pg !== null && linha(pg ? pessoa(ms.find((m) => m.id === pg)) : html`<span class="pessoas">${ms.map((m) => pessoa(m))}</span>`, l.pago ? 'Quem pagou' : 'Quem paga', pg ? primeiro(ms.find((m) => m.id === pg)) : 'Nós dois')}
        ${quem && linha(pessoa(quem), 'Lançado por', primeiro(quem))}
        ${!!l.so_pessoal && VJ.e.espelho && linha(cinza('lock-key'), 'Conjunto', 'Fica só no Pessoal')}
        ${l.previsto != null && linha(cinza('scales'), 'Previsto', html`<span class="n">${num(l.previsto)}</span>${seloDif(l.valor + (l.parcial || 0) - l.previsto, l.tipo)}`)}
        ${l.consumo && html`<a class="item" href="#/consumo" data-consumo>${l.consumo.de === 'talao' ? disco('lightning', '#C77700', 'p') : disco('gas-pump', '#0082A8', 'p')}<span class="meio"><small>${l.consumo.de === 'talao' ? `Talão de ${nomeMes(l.consumo.mes).toLowerCase()}` : l.consumo.nome}</small><b>${l.consumo.de === 'talao' ? kwh(l.consumo.consumo) : html`${numLitros(l.consumo.litros)} ${unLitros(l.consumo.combustivel)} de ${COMBUSTIVEL[l.consumo.combustivel][0].toLowerCase()}`}</b></span>${ic('caret-right')}</a>`}
        ${l.obs && html`<div class="item">${cinza('note-pencil')}<span class="meio obs">${l.obs}</span></div>`}</div>`);
    const ps = l.partes || [], total = ps.reduce((a, p) => a + p.valor, 0), pagos = ps.reduce((a, p) => a + (p.pago ? p.valor : 0), 0), vs = l.valores || [];
    por($('.partes-l', f.el), html`${ps.length > 1 && html`<section class="bloco"><header><h2>Pagamentos</h2><small><span class="n">${num(pagos)}</span> de <span class="n">${num(total)}</span></small></header>
        <span class="fio alto" style="--c:var(--receita)"><i style="width:${pagos / total * 100}%"></i></span>
        <div class="papel fina">${ps.map((p) => html`<button type="button" class="item" data-parte="${p.id}" ${p.id === l.id && new Trecho('aria-current="true"')}>${disco(p.pago ? 'check' : 'clock', p.pago ? '#00A96B' : '#E8743B', 'p')}<span class="meio"><b>${p.pago ? curta(p.pago_em) : 'Falta'}</b>${!p.pago && html`<span class="sub"><span class="fixo">${curta(p.data)}</span></span>`}</span><span class="fim"><span class="n">${num(p.valor)}</span></span></button>`)}</div></section>`}
      ${vs.length > 1 && vs.some((v) => v.valor !== vs[0].valor) && html`<section class="bloco evolucao"><header><h2>Últimas vezes</h2><small></small></header><div class="barras-v"></div></section>`}`);
    if ($('.barras-v', f.el)) barrasDeValor($('.evolucao', f.el), vs, l.tipo);
  };
  ver();
  // A lista não traz tudo: pagamentos parciais, valores de antes e o talão ou abastecimento vêm agora.
  if (l.tipo === 'despesa' || l.parcial || l.parte_de || l.repeticao === 'fixa') refazer();
  montarAnexos($('.comprovantes', f.el), l);
  addEventListener('vj-mudou', refazer);
  f.el.addEventListener('click', async (e) => {
    const x = (s) => e.target.closest(s);
    if (x('[data-editar]')) { await f.fechar(); lancar(l); }
    else if (x('[data-valor]')) editarValor(l);
    else if (x('[data-pago]')) pagar(l);
    else if (x('[data-parte]')) { const id = Number(x('[data-parte]').dataset.parte); if (id !== l.id) { await f.fechar(); abrirPorId(id); } }
    else if (x('[data-consumo]')) { e.preventDefault(); await f.fechar(); irConsumo(l.consumo); }
    else if (x('[data-ir]')) { e.preventDefault(); const h = x('[data-ir]').getAttribute('href'); await f.fechar(); location.hash = h; }
    else if (x('[data-apagar]')) { apagando = true; if (await apagarLancamento(l)) f.fechar(); else apagando = false; }
  });
  return f;
}

async function abrirPorId(id) { try { abrirLancamento((await pedir('lancamento', { id })).lancamento); } catch (e) { falhou(e); } }
/** Barras com as últimas vezes de uma conta fixa. Tocar em uma mostra o valor dela no título. */
function barrasDeValor(el, vs, tipo) {
  const max = Math.max(1, ...vs.map((v) => v.valor)), box = $('.barras-v', el), leg = $('small', el);
  por(box, vs.map((v, i) => html`<button type="button" data-i="${i}" aria-label="${curta(v.data)}, R$ ${num(v.valor)}"><i style="height:${Math.max(3, v.valor / max * 100)}%"></i><span>${mesCurto(v.data)}</span></button>`));
  const ver = (i) => {
    $$('button', box).forEach((b, k) => b.classList.toggle('on', k === i));
    por(leg, html`<span class="n">${num(vs[i].valor)}</span>${i > 0 && seloDif(vs[i].valor - vs[i - 1].valor, tipo)}`);
  };
  ver(vs.length - 1);
  for (const ev of ['pointerover', 'click', 'focusin']) box.addEventListener(ev, (e) => { const b = e.target.closest('[data-i]'); if (b) ver(Number(b.dataset.i)); });
}
