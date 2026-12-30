'use strict';
/* Folhas de lançamento, conta e categoria. */
const TIPOS = { despesa: 'Despesa', receita: 'Receita', transferencia: 'Transferência' };
const FREQ = { semanal: 'Toda semana', quinzenal: 'A cada 2 semanas', mensal: 'Todo mês', bimestral: 'A cada 2 meses', trimestral: 'A cada 3 meses', semestral: 'A cada 6 meses', anual: 'Todo ano' };
const ESCOPOS = [{ nome: 'Só este', valor: 'este' }, { nome: 'Este e os próximos', valor: 'proximos' }, { nome: 'Todos', valor: 'todos' }];
const CORES = ['#00A96B', '#0F8A7E', '#1F3F8F', '#3B8FE0', '#6B4BD8', '#8A5CD6', '#C2559D', '#D6456B', '#C8323E', '#E8743B', '#F08C2E', '#D9A21B', '#64748B', '#1F2937'];
const ICONES = 'house shopping-cart fork-knife car heartbeat graduation-cap confetti monitor-play t-shirt user bank briefcase hand-coins storefront chart-line-up piggy-bank gift paw-print baby airplane-tilt game-controller barbell scissors wrench lightning drop flame wifi-high device-mobile coffee beer-bottle pizza hamburger book-open music-notes film-slate bus gas-pump bicycle first-aid pill tooth plant church credit-card receipt percent coins money house-line couch washing-machine paint-roller camera handshake star heart tag dots-three-circle'.split(' ');
const caraConta = (c) => ({ ic: TIPO_CONTA[c.tipo]?.[1] || 'bank', cor: c.cor });
const opcoesConta = (sel) => VJ.e.contas.filter((c) => (!c.arquivada && !c.espelho) || c.id === sel).map((c) => opcao(c.id, c.nome, c.id === sel, { ...caraConta(c), din: c.saldo }));
/** Contas e, para despesa, os cartões. Cartão vai com "c" na frente do número. */
const opcoesOrigem = (tipo, sel) => {
  const id = Number(sel) || 0, cs = tipo === 'despesa' ? (VJ.e.cartoes || []).filter((c) => (!c.arquivado && !c.espelho) || 'c' + c.id === sel) : [];
  return cs.length ? html`<optgroup label="Contas">${opcoesConta(id)}</optgroup><optgroup label="Cartões">${cs.map((c) => opcao('c' + c.id, c.nome, 'c' + c.id === sel, { ic: 'credit-card', cor: c.cor, ...(c.limite ? { sub: 'Livre', din: c.limite - c.usado } : {}) }))}</optgroup>` : opcoesConta(id);
};
let ultimaConta = {};

/** ex: importado (linha do extrato), ligar (talão ou abastecimento de onde veio), tirar (tira da lista) e anexos (arquivos que já vieram). */
function lancar(l = {}, tipoNovo = 'despesa', ex = {}) {
  if (l.espelho) return abrirCopia(l);
  const novo = !l.id, serie = !!l.repeticao;
  const v = { tipo: tipoNovo, data: hoje(), pago: true, descricao: '', obs: '', ...l };
  if (novo && VJ.mes && VJ.mes !== mesDe(hoje()) && !l.data) { v.data = VJ.mes + '-01'; v.pago = VJ.mes < mesDe(hoje()); }
  const contas = contasLivres();
  const ultima = String(ultimaConta[VJ.e.perfil] || ''), cartaoUltimo = v.tipo === 'despesa' && cartoesLivres().find((c) => 'c' + c.id === ultima);
  let origem = v.cartao_id ? 'c' + v.cartao_id : novo && !v.conta_id && cartaoUltimo ? ultima : '';
  v.conta_id ||= contas.find((c) => String(c.id) === ultima)?.id || contas[0]?.id;
  origem ||= String(v.conta_id);
  v.conta_destino_id ||= contas.find((c) => c.id !== v.conta_id)?.id;
  let cat = v.categoria_id || null, tocouPago = !novo;

  const f = folha(novo ? (ex.importado ? 'Importar' : 'Lançar') : serie ? (v.repeticao === 'fixa' ? 'Lançamento fixo' : `Parcela ${v.numero} de ${v.total}`) : 'Lançamento', html`<form class="forma" autocomplete="off">
    ${novo && !ex.importado && !ex.parcelas && !ex.ligar && html`<label class="frase">${ic('chat-centered-text')}<input name="frase" maxlength="160" enterkeyhint="done" placeholder="mercado 120 no ${(cartoesLivres()[0] || contasLivres()[0])?.nome || 'cartão'} ontem" aria-label="Lançar numa frase"></label>`}
    ${seg('tipo', Object.entries(TIPOS), v.tipo)}
    <div class="valorzao"><span>R$</span><input name="valor" inputmode="numeric" placeholder="0,00" aria-label="Valor" data-solto="1" value="${v.valor ? num(Math.abs(v.valor)) : ''}"></div>
    <div class="campo"><label class="rotulo" for="l-desc">Descrição</label><input id="l-desc" name="descricao" maxlength="120" value="${v.descricao}"><div class="sugestoes" hidden></div></div>
    <div class="dupla">
      <div class="campo so-cat"><span id="r-cat">Categoria</span><button type="button" class="escolha" data-campo="categoria_id" aria-labelledby="r-cat"></button></div>
      <label class="campo"><span class="r-conta">Conta</span><select name="conta_id">${opcoesOrigem(v.tipo, origem)}</select></label>
      <label class="campo so-transf" hidden><span>Para</span><select name="conta_destino_id">${opcoesConta(v.conta_destino_id)}</select></label>
    </div>
    <div><div class="dupla">
      ${campo('data', 'Data', { tipo: 'date', valor: v.data, required: true, min: '2000-01-01', max: '2100-12-31' })}
      <label class="campo so-cartao" hidden><span>Fatura</span><select name="fatura"></select></label>
      <div class="campo so-pago"><span class="r-pago">Pago</span><label class="marcar" style="min-height:52px"><input type="checkbox" class="chave" name="pago" ${v.pago && new Trecho('checked')}><span class="so-leitor">Pago</span></label></div>
    </div>
    <div class="abre pago-em"><div>${campo('pago_em', 'Pago em', { tipo: 'date', valor: v.pago_em || v.data, max: hoje() })}</div></div>
    <div class="abre estorno"><div><label class="marcar"><span>Estorno</span><input type="checkbox" class="chave" name="estorno" ${v.valor < 0 && new Trecho('checked')}></label></div></div></div>
    ${osDois() && VJ.e.divisao && html`<div class="forma dividir"></div>`}
    ${!serie && html`<div>
      <span class="rotulo">Repetir</span>${seg('repeticao', [['unica', 'Única'], ['fixa', 'Fixa'], ['parcelada', 'Parcelada']], 'unica')}
      <div class="abre rep-freq"><div><label class="campo"><span>Frequência</span><select name="frequencia">${Object.entries(FREQ).map(([k, r]) => html`<option value="${k}" ${k === 'mensal' && new Trecho('selected')}>${r}</option>`)}</select></label></div></div>
      <div class="abre rep-parc"><div>
        <div class="dupla">${[['parcela_inicial', 'Da parcela', 1], ['parcelas', 'Até a parcela', 2]].map(([n, r, x]) => html`<div class="campo"><span>${r}</span><div class="passo"><button type="button" class="redondo" data-menos="${n}" aria-label="Menos">${ic('caret-left')}</button><input name="${n}" inputmode="numeric" value="${x}" aria-label="${r}"><button type="button" class="redondo" data-mais="${n}" aria-label="Mais">${ic('caret-right')}</button></div></div>`)}</div>
        ${seg('valor_modo', [['total', 'Valor total'], ['parcela', 'Valor da parcela']], 'total')}
        <div class="conta-parcelas" aria-live="polite"></div></div></div></div>`}
    ${VJ.e.espelho && html`<label class="marcar vai-conjunto"><span>Enviar para o Conjunto</span><input type="checkbox" class="chave" name="vai" ${!l.so_pessoal && new Trecho('checked')}></label>`}
    <div class="comprovantes"></div>
    <label class="campo"><span>Observação</span><textarea name="obs" maxlength="500" rows="2">${v.obs}</textarea></label>
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div>
  </form>`, { botao: (!novo || ex.tirar) && html`<button type="button" class="redondo despesa" data-apagar aria-label="${novo ? 'Tirar da lista' : 'Apagar'}">${ic('trash')}</button>` });

  const forma = $('form', f.el), el = forma.elements;
  const valorSeg = (n) => $(`[data-seg="${n}"]`, forma)?.dataset.valor;
  const abrir = (c, sim) => $(c, forma)?.classList.toggle('on', sim);
  const verCat = () => {
    const c = categoria(cat);
    por($('.escolha', forma), c ? html`${disco(c.icone, c.cor, 'p')}<span>${c.nome}</span>` : html`${disco('tag', '#7A8699', 'p')}<span>Escolher</span>`);
  };
  const noCartao = () => valorSeg('tipo') === 'despesa' && el.conta_id.value[0] === 'c' ? cartao(Number(el.conta_id.value.slice(1))) : null;
  const anexos = montarAnexos($('.comprovantes', forma), l);
  if (ex.anexos) anexos.receber(ex.anexos);
  let tocouFatura = false;
  /** A chave só aparece quando o lançamento iria pelas regras escolhidas. */
  const verVai = () => {
    const x = $('.vai-conjunto', forma), c = noCartao();
    if (x) x.hidden = !segue({ tipo: valorSeg('tipo'), conta_id: Number(el.conta_id.value), conta_destino_id: Number(el.conta_destino_id.value), cartao_id: c?.id, categoria_id: cat, mes: c ? el.fatura.value : mesDe(!el.pago_em.disabled && el.pago.checked ? el.pago_em.value : el.data.value || hoje()) });
  };
  // Quem paga quando ninguém escolhe: o dono da conta, do cartão ou quem está lançando.
  const autoPaga = () => { const c = noCartao(); return pagador({ conta_id: c ? c.conta_id : Number(el.conta_id.value), cartao_id: c?.id, pago_por: l.pago ? l.pago_por : null, criado_por: l.criado_por ?? VJ.e.eu.id }); };
  const divide = $('.dividir', forma) && montarDividir($('.dividir', forma), l, { valor: () => Math.abs(lerDin(el.valor.value)), auto: autoPaga });
  /** No cartão entra a fatura no lugar do "pago". */
  const verOrigem = () => {
    const c = noCartao(), rep = valorSeg('repeticao') || '';
    $('.so-pago', forma).hidden = !!c;
    $('.so-cartao', forma).hidden = !c;
    el.pago.disabled = !!c;
    el.fatura.disabled = !c;
    if (c) {
      const auto = faturaDe(c, el.data.value || hoje()), igual = v.fatura && v.cartao_id === c.id && el.data.value === v.data;
      const sel = tocouFatura && el.fatura.value ? el.fatura.value : igual ? v.fatura : auto, de = somaMes(sel < auto ? sel : auto, -1);
      por(el.fatura, Array.from({ length: 7 }, (_, i) => somaMes(de, i)).map((m) => html`<option value="${m}" ${m === sel && new Trecho('selected')}>${nomeMes(m)}</option>`));
    }
    const podeEstornar = !!c && (serie ? v.valor < 0 : rep === 'unica');
    if (!podeEstornar) el.estorno.checked = false;
    abrir('.estorno', podeEstornar);
    abrir('.rep-freq', rep === 'fixa' || (rep === 'parcelada' && !c));
    if (c) forma.style.setProperty('--cor', `var(--${el.estorno.checked ? 'receita' : 'despesa'})`);
    if (divide) { $('.dividir', forma).hidden = valorSeg('tipo') !== 'despesa'; divide.ver(); }
    verPago();
    verVai();
  };
  // Só vale (e só é conferida) quando aparece na tela.
  const verPago = () => {
    const sim = !noCartao() && el.pago.checked && ((!novo && v.pago) || el.data.value < hoje());
    abrir('.pago-em', sim);
    el.pago_em.disabled = !sim;
    if (el.pago_em.value > hoje()) el.pago_em.value = hoje();
  };
  const verParcelas = () => {
    if (serie) return;
    const n = parseInt(el.parcelas.value) || 0, val = Math.abs(lerDin(el.valor.value)), cada = valorSeg('valor_modo') === 'parcela' ? val : Math.floor(val / Math.max(1, n));
    por($('.conta-parcelas', forma), html`${n}x de ${din(cada)}`);
  };
  const verTipo = (t) => {
    forma.style.setProperty('--cor', `var(--${{ despesa: 'despesa', receita: 'receita', transferencia: 'transf' }[t]})`);
    $('.so-cat', forma).hidden = t === 'transferencia';
    $('.so-transf', forma).hidden = t !== 'transferencia';
    $('.r-conta', forma).textContent = t === 'transferencia' ? 'De' : t === 'despesa' && cartoesAtivos().length ? 'Conta ou cartão' : 'Conta';
    origem = el.conta_id.value || origem;
    por(el.conta_id, opcoesOrigem(t, t !== 'despesa' && origem[0] === 'c' ? String(v.conta_id) : origem));
    const p = { despesa: 'Pago', receita: 'Recebido', transferencia: 'Feita' }[t];
    $('.r-pago', forma).textContent = p; $('.marcar .so-leitor', forma).textContent = p; $('.pago-em span', forma).textContent = p + ' em';
    if (cat && categoria(cat)?.tipo !== t) { cat = null; verCat(); }
  };
  $$('.seg', forma).forEach((s) => ligarSeg(s, (x) => {
    if (s.dataset.seg === 'tipo') { verTipo(x); verOrigem(); }
    if (s.dataset.seg === 'repeticao') { abrir('.rep-parc', x === 'parcelada'); verOrigem(); }
    verParcelas();
  }));
  ligarDinheiro(el.valor, { ao: () => { verParcelas(); divide?.ver(); } });
  verCat(); verTipo(v.tipo); verOrigem(); verParcelas();
  el.conta_id.addEventListener('change', () => { tocouFatura = false; verOrigem(); });
  el.fatura.addEventListener('change', () => { tocouFatura = true; });
  el.estorno.addEventListener('change', verOrigem);
  if (novo && !v.valor && matchMedia('(hover:hover)').matches) el.valor.focus();
  el.data.addEventListener('change', () => { if (!tocouPago) el.pago.checked = el.data.value <= hoje(); if (novo) el.pago_em.value = el.data.value; tocouFatura = false; verOrigem(); });
  el.pago.addEventListener('change', () => { tocouPago = true; if (el.pago.checked && !v.pago_em && !novo) el.pago_em.value = hoje(); v.pago ||= !novo; verPago(); });
  $('.escolha', forma).addEventListener('click', async () => { const c = await escolherCategoria(valorSeg('tipo'), cat); if (c !== undefined) { cat = c; verCat(); verVai(); $('.escolha', forma).closest('.campo').classList.remove('ruim'); } });
  forma.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mais],[data-menos]');
    if (!b) return;
    const n = b.dataset.mais || b.dataset.menos, i = el[n];
    i.value = Math.max(n === 'parcelas' ? 2 : 1, Math.min(420, (parseInt(i.value) || 0) + (b.dataset.mais ? 1 : -1)));
    verParcelas();
  });
  if (!serie) el.parcelas.addEventListener('input', verParcelas);
  if (VJ.e.espelho) forma.addEventListener('change', verVai);

  const porSeg = (n, x) => { const s = $(`[data-seg="${n}"]`, forma); if (s && s.dataset.valor !== x) $(`[data-v="${x}"]`, s).click(); };
  if (ex.parcelas > 1) { porSeg('repeticao', 'parcelada'); el.parcelas.value = ex.parcelas; verOrigem(); verParcelas(); }
  /* Frase: só mexe no que ela disse; o que deixou de dizer volta como estava. */
  if (el.frase) {
    const era = { tipo: valorSeg('tipo'), valor: el.valor.value, descricao: el.descricao.value, conta: el.conta_id.value, destino: el.conta_destino_id.value, data: el.data.value, pago: el.pago.checked, cat }, disse = new Set();
    const usar = (k, x, f) => { if (x !== undefined && x !== null) { disse.add(k); f(x); } else if (disse.delete(k)) f(era[k]); };
    montarFrase($('.frase', forma), (x, dica) => {
      usar('tipo', x.tipo, (t) => porSeg('tipo', t));
      usar('valor', x.valor && num(x.valor), (t) => { el.valor.value = t; el.valor.dispatchEvent(new Event('input')); });
      usar('descricao', x.descricao === '' ? undefined : dica?.descricao || x.descricao, (t) => { el.descricao.value = t; });
      usar('conta', x.conta, (t) => { if ([...el.conta_id.options].some((o) => o.value === t)) { el.conta_id.value = t; tocouFatura = false; } });
      usar('destino', x.destino && String(x.destino), (t) => { el.conta_destino_id.value = t; });
      usar('data', x.data, (t) => { el.data.value = t; el.pago_em.value = t > hoje() ? hoje() : t; tocouFatura = false; });
      usar('pago', x.pago, (t) => { el.pago.checked = t; });
      usar('repeticao', x.parcelas ? 'parcelada' : x.freq ? 'fixa' : undefined, (t) => porSeg('repeticao', t || 'unica'));
      if (x.parcelas) { el.parcelas.value = x.parcelas; porSeg('valor_modo', x.modo || 'total'); }
      if (x.freq) el.frequencia.value = x.freq;
      const achou = dica?.categoria_id && categoria(dica.categoria_id)?.tipo === valorSeg('tipo') ? dica.categoria_id : undefined;
      if (dica || !x.descricao) usar('cat', achou, (t) => { cat = t || null; verCat(); });
      verOrigem(); verParcelas();
    }, () => valorSeg('tipo'));
  }

  // Descrições já usadas trazem categoria e conta junto.
  const sug = $('.sugestoes', forma);
  let espera, pedidoN = 0;
  el.descricao.addEventListener('input', () => {
    clearTimeout(espera);
    const q = el.descricao.value.trim(), t = valorSeg('tipo');
    if (q.length < 2 || t === 'transferencia') { sug.hidden = true; return; }
    espera = setTimeout(async () => {
      const eu = ++pedidoN;
      try {
        const { lista } = await pedir('sugestoes', { q, tipo: t });
        if (eu !== pedidoN || document.activeElement !== el.descricao) return;
        const boas = lista.filter((x) => x.descricao.toLowerCase() !== q.toLowerCase());
        sug.hidden = !boas.length;
        por(sug, boas.map((x) => { const c = categoria(x.categoria_id); return html`<button type="button">${disco(c?.icone || 'tag', c?.cor || '#7A8699', 'p')}${x.descricao}</button>`; }));
        $$('button', sug).forEach((b, i) => b.addEventListener('click', () => {
          el.descricao.value = boas[i].descricao;
          if (categoria(boas[i].categoria_id) && !categoria(boas[i].categoria_id).arquivada) { cat = boas[i].categoria_id; verCat(); verVai(); }
          const k = cartao(boas[i].cartao_id), o = k ? !k.arquivado && 'c' + k.id : conta(boas[i].conta_id) && !conta(boas[i].conta_id).arquivada && String(boas[i].conta_id);
          if (o && !l.cartao_id) { el.conta_id.value = o; verOrigem(); }
          sug.hidden = true;
        }));
      } catch { /* sugestão é só um atalho */ }
    }, 350);
  });
  el.descricao.addEventListener('blur', () => setTimeout(() => { sug.hidden = true; }, 180));

  ligarForma(forma, async (d) => {
    if (serie) { d.escopo = await perguntar('Aplicar em', ESCOPOS); if (!d.escopo) return; }
    const c = noCartao();
    delete d.frase;
    ultimaConta[VJ.e.perfil] = d.conta_id;
    const { alerta, id } = await mudar('lancamento_salvar', { ...d, importado: ex.importado, ligar: ex.ligar, so_pessoal: VJ.e.espelho ? !el.vai.checked : undefined, ...(divide && valorSeg('tipo') === 'despesa' ? divide.ler() : { divide: undefined }), conta_id: c ? c.conta_id : d.conta_id, cartao_id: c?.id, id: l.id, valor: Math.abs(lerDin(d.valor)), tipo: valorSeg('tipo'), categoria_id: cat, repeticao: valorSeg('repeticao'), valor_modo: valorSeg('valor_modo') });
    const ruim = novo ? await anexos.enviar(id) : 0;
    await f.fechar();
    if (ruim) return avisar('Salvo, mas o comprovante não foi. Tente de novo no lançamento.', { ruim: true, tempo: 6000 });
    const msg = c ? `Salvo na fatura de ${nomeMes(d.fatura).toLowerCase()}` : mesDe(d.data) === VJ.mes ? 'Salvo' : `Salvo em ${nomeMes(mesDe(d.data)).toLowerCase()}`;
    alerta ? avisarOrcamento(alerta, msg) : avisarComSaldo(msg);
  });
  $('[data-apagar]', f.el)?.addEventListener('click', async () => { if (ex.tirar) { await f.fechar(); ex.tirar(); } else if (await apagarLancamento(l)) f.fechar(); });
  return f;
}

async function apagarLancamento(l) {
  const oque = html`${din(Math.abs(l.valor))}, ${curta(l.data)}`, escopo = l.repeticao ? await perguntar(`Apagar ${l.descricao}`, ESCOPOS.map((o) => ({ ...o, cl: 'leve perigo' })), oque)
    : l.parcial ? 'este' : await perguntar(`Apagar ${l.descricao}?`, [{ nome: 'Apagar', valor: 'este', cl: 'leve perigo' }], oque);
  if (!escopo) return false;
  const partes = l.parcial && escopo === 'este' ? await perguntar('Apagar', [{ nome: html`Só o que falta, ${din(l.valor)}`, valor: 'falta', cl: 'leve perigo' }, { nome: 'Tudo, com o que já foi pago', valor: 'tudo', cl: 'leve perigo' }]) : 'falta';
  if (!partes) return false;
  return tirarLancamento(l, escopo, partes);
}
/** Apaga já confirmado e cuida do saldo que tinha sido acertado à mão. */
async function tirarLancamento(l, escopo = 'este', partes = 'falta', dito = '', voltar) {
  try {
    const r = await mudar('lancamento_apagar', { id: l.id, escopo, partes: partes === 'tudo' });
    // O saldo desta conta foi acertado com este lançamento já dentro: sem ele, a diferença apareceria em todos os meses.
    for (const a of r.ajustadas || []) {
      const manter = await perguntar(`Saldo de ${a.nome}`, [{ nome: html`Manter em ${din(a.antes)}`, valor: 'manter', cl: 'cheio' }, { nome: html`Mudar para ${din(a.depois)}`, valor: 'mudar' }]);
      if (manter === 'manter') await mudar('conta_saldo', { id: a.id, saldo: a.antes, lote: r.lote });
    }
    avisarComSaldo(dito || (r.quantos > 1 ? `${r.quantos} lançamentos apagados` : 'Lançamento apagado'), { acao: 'Desfazer', aoTocar: () => mudar('lancamento_desfazer', { lote: r.lote }).then(() => voltar?.()).catch(falhou) });
    return true;
  } catch (e) { falhou(e); return false; }
}

/* ---------- categorias ---------- */
function escolherCategoria(tipo, atual) {
  return new Promise((ok) => {
    let r;
    const f = folha('Categoria', '', { aoFechar: () => ok(r) });
    const ver = () => {
      const pais = VJ.e.categorias.filter((c) => c.tipo === tipo && !c.pai_id && !c.arquivada);
      por($('.rolagem', f.el), html`<div class="grade-cat">${pais.map((c) => html`<button type="button" data-id="${c.id}" aria-pressed="${c.id === atual || categoria(atual)?.pai_id === c.id}">${disco(c.icone, c.cor)}${c.nome}</button>`)}
        <button type="button" data-nova>${disco('plus', '#7A8699')}Nova</button></div>`);
    };
    ver();
    f.el.addEventListener('click', async (e) => {
      if (e.target.closest('[data-nova]')) { const n = VJ.e.categorias.length; await editarCategoria({ tipo }); if (VJ.e.categorias.length > n) { r = VJ.e.categorias.filter((c) => !c.arquivada).reduce((a, b) => b.id > a.id ? b : a).id; f.fechar(); } return; }
      const b = e.target.closest('[data-id]');
      if (!b) return;
      const c = categoria(Number(b.dataset.id)), filhas = VJ.e.categorias.filter((x) => x.pai_id === c.id && !x.arquivada);
      if (!filhas.length || b.closest('.subs')) { r = c.id; f.fechar(); return; }
      const aberta = $('.subs', f.el), mesma = aberta?.dataset.pai === String(c.id);
      aberta?.remove();
      $$('.grade-cat>[data-id]', f.el).forEach((x) => x.setAttribute('aria-pressed', x === b));
      if (mesma) { r = c.id; f.fechar(); return; }
      const cols = getComputedStyle($('.grade-cat', f.el)).gridTemplateColumns.split(' ').length, bts = $$('.grade-cat>button', f.el);
      const s = document.createElement('div');
      s.className = 'subs'; s.dataset.pai = c.id;
      por(s, [c, ...filhas].map((x) => html`<button type="button" class="chip" data-id="${x.id}" aria-pressed="${x.id === atual}">${x === c ? 'Geral' : x.nome}</button>`));
      (bts[Math.min(bts.length - 1, (Math.floor(bts.indexOf(b) / cols) + 1) * cols - 1)]).after(s);
      if (!calmo) gsap.from(s.children, { y: -10, opacity: 0, duration: .3, stagger: .03, ease: 'power2.out' });
    });
  });
}
function editarCategoria(c = {}) {
  return new Promise((ok) => {
    const v = { tipo: 'despesa', icone: 'tag', cor: CORES[0], nome: '', ...c };
    const temFilhas = c.id && VJ.e.categorias.some((x) => x.pai_id === c.id && !x.arquivada);
    const pais = VJ.e.categorias.filter((x) => x.tipo === v.tipo && !x.pai_id && !x.arquivada && x.id !== c.id);
    const f = folha(c.id ? 'Categoria' : 'Nova categoria', html`<form class="forma" autocomplete="off">
      <div style="display:grid;grid-template-columns:auto 1fr;gap:14px;align-items:end"><span class="amostra"></span>${campo('nome', 'Nome', { valor: v.nome, required: true, maxlength: 60 })}</div>
      ${!temFilhas && html`<label class="campo"><span>Dentro de</span><select name="pai_id">${opcao('', 'Nenhuma', !v.pai_id, { ic: 'minus' })}${pais.map((p) => opcao(p.id, p.nome, p.id === v.pai_id, { ic: p.icone, cor: p.cor }))}</select></label>`}
      <div class="p-cor"><span class="rotulo">Cor</span><div class="cores">${CORES.map((x) => html`<button type="button" style="--c:${x}" data-cor="${x}" aria-label="Cor ${x}">${ic('check')}</button>`)}</div></div>
      <div><span class="rotulo">Ícone</span><div class="icones">${ICONES.map((x) => html`<button type="button" data-ic="${x}" aria-label="${x}">${ic(x)}</button>`)}</div></div>
      <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`,
    { aoFechar: ok, botao: c.id && html`<button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
    const forma = $('form', f.el);
    const ver = () => {
      por($('.amostra', forma), disco(v.icone, v.cor)); $('.amostra .disco', forma).style.cssText += 'width:52px;height:52px';
      $$('[data-cor]', forma).forEach((b) => b.setAttribute('aria-pressed', b.dataset.cor === v.cor));
      $$('[data-ic]', forma).forEach((b) => b.setAttribute('aria-pressed', b.dataset.ic === v.icone));
      $('.p-cor', forma).hidden = !!forma.elements.pai_id?.value;
    };
    forma.elements.pai_id?.addEventListener('change', (e) => { const p = categoria(Number(e.target.value)); if (p) { v.cor = p.cor; if (v.icone === 'tag') v.icone = p.icone; } ver(); });
    forma.addEventListener('click', (e) => { const a = e.target.closest('[data-cor]'), b = e.target.closest('[data-ic]'); if (a) v.cor = a.dataset.cor; if (b) v.icone = b.dataset.ic; if (a || b) ver(); });
    ver();
    ligarForma(forma, async (d) => { await mudar('categoria_salvar', { id: c.id, tipo: v.tipo, nome: d.nome, pai_id: d.pai_id, icone: v.icone, cor: v.cor }); await f.fechar(); avisar('Salvo'); });
    $('[data-apagar]', f.el)?.addEventListener('click', async () => {
      if (await perguntar(`Apagar ${c.nome}?`, [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }])) mudar('categoria_apagar', { id: c.id }).then(() => { f.fechar(); avisar('Categoria apagada'); }).catch(falhou);
    });
  });
}

/* ---------- contas ---------- */
function editarConta(c = {}) {
  if (c.espelho) return daFora(c);
  const v = { tipo: 'corrente', cor: CORES[2], nome: '', saldo: 0, no_total: true, ...c };
  const f = folha(c.id ? 'Conta' : 'Nova conta', html`<form class="forma" autocomplete="off">
    <div class="valorzao" style="--cor:var(--tinta)"><span>R$</span><input name="saldo" inputmode="numeric" placeholder="0,00" aria-label="Saldo atual" data-solto="1" value="${v.saldo ? num(v.saldo) : ''}"><button type="button" class="redondo" data-sinal aria-label="Trocar sinal" style="font:500 22px Outfit">±</button></div>${c.id && html`<p class="dif-saldo" hidden></p>`}
    ${campo('nome', 'Nome', { valor: v.nome, required: true, maxlength: 60 })}
    <div class="${osDois() && 'dupla'}"><label class="campo"><span>Tipo</span><select name="tipo">${Object.entries(TIPO_CONTA).map(([k, [n, i]]) => opcao(k, n, k === v.tipo, { ic: i, cor: '#3B6FE0' }))}</select></label>${campoDono(v.dono_id)}</div>
    <div><span class="rotulo">Cor</span><div class="cores">${CORES.map((x) => html`<button type="button" style="--c:${x}" data-cor="${x}" aria-pressed="${x === v.cor}" aria-label="Cor ${x}">${ic('check')}</button>`)}</div></div>
    <label class="marcar"><span>Somar no saldo total</span><input type="checkbox" class="chave" name="no_total" ${v.no_total && new Trecho('checked')}></label>
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`,
  { botao: c.id && html`<button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  const forma = $('form', f.el), i = forma.elements.saldo;
  let mexeu = false;
  ligarDinheiro(i, { negativo: true });
  i.addEventListener('input', () => {
    mexeu = true;
    const x = $('.dif-saldo', forma), d = lerDin(i.value) - v.saldo;
    if (x) { x.hidden = !d; por(x, html`Ajuste de ${comSinal(d)}`); }
  });
  forma.addEventListener('click', (e) => {
    if (e.target.closest('[data-sinal]')) { i.value = /[-−]/.test(i.value) ? i.value.replace(/[-−]/, '') : '−' + (i.value || '0,00'); i.dispatchEvent(new Event('input')); }
    const b = e.target.closest('[data-cor]');
    if (b) { v.cor = b.dataset.cor; $$('[data-cor]', forma).forEach((x) => x.setAttribute('aria-pressed', x === b)); }
  });
  ligarForma(forma, async (d) => { await mudar('conta_salvar', { ...d, id: c.id, saldo: c.id && !mexeu ? undefined : lerDin(d.saldo), cor: v.cor }); await f.fechar(); avisar('Salvo'); });
  $('[data-apagar]', f.el)?.addEventListener('click', async () => {
    if (await perguntar(`Apagar ${c.nome}?`, [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }])) mudar('conta_apagar', { id: c.id }).then(() => { f.fechar(); avisar('Conta apagada'); }).catch(falhou);
  });
}

/* ---------- mês ---------- */
const escolherMes = () => pegarMes(VJ.mes, VJ.irMes);
