'use strict';
/* Consumo: a mesma tela mostra a energia ou o combustível. Aqui fica o que os dois usam: a troca entre eles e a ida para as despesas. */
const consumo = { tipo: 'energia', perfil: 0, escolhido: false };
const noConsumo = (t) => VJ.tela === 'consumo' && consumo.tipo === t;
/** Lembra, neste aparelho, o que a pessoa olhou por último em cada perfil. */
function lembrarConsumo(t) { consumo.tipo = t; consumo.escolhido = true; try { localStorage['vjConsumo' + VJ.e.perfil] = t; } catch { /* segue */ } }
TELAS.consumo = (el, resto, mudou) => {
  if (consumo.perfil !== VJ.e.perfil) {
    let t = ''; try { t = localStorage['vjConsumo' + VJ.e.perfil] || ''; } catch { /* segue */ }
    Object.assign(consumo, { perfil: VJ.e.perfil, tipo: t === 'combustivel' ? t : 'energia', escolhido: !!t });
  }
  const acao = resto?.[0], para = { energia: 'energia', nova: 'energia', combustivel: 'combustivel', abastecer: 'combustivel' }[acao];
  if (para) lembrarConsumo(para);
  if (acao) history.replaceState(history.state, '', '#/consumo');
  const troca = mudou || el.dataset.consumo !== consumo.tipo;
  el.dataset.consumo = consumo.tipo;
  return (consumo.tipo === 'combustivel' ? telaComb : telaLuz)(el, acao, troca);
};
/** Troca o que aparece. Sem escolha da pessoa, não vira preferência. */
function trocarConsumo(t, lembrar = true) { lembrar ? lembrarConsumo(t) : consumo.tipo = t; VJ.tela === 'consumo' ? VJ.atualizar(false) : location.hash = '#/consumo'; }
/** Do lançamento para o talão ou abastecimento de onde ele veio. */
function irConsumo(c) {
  if (c.de === 'talao') Object.assign(luz, { perfil: VJ.e.perfil, medidor: c.dono, volta: 0 }); else Object.assign(comb, { perfil: VJ.e.perfil, veiculo: c.dono, volta: 0 });
  trocarConsumo(c.de === 'talao' ? 'energia' : 'combustivel');
}
/** O topo e o corpo, iguais nos dois. */
function cenaConsumo(el, ajuste, tocar) {
  const p = perfilAtual();
  por(el, html`<section class="hero hero-luz"><div class="linha1"><button type="button" class="trocar" data-perfis><span class="pessoas">${p.membros.map((m) => pessoa(m))}</span>${p.nome}${ic('caret-down')}</button><span class="fim-luz"><button type="button" class="redondo" data-olho aria-label="Esconder valores" aria-pressed="${VJ.oculto}">${ic(VJ.oculto ? 'eye-slash' : 'eye')}</button><button type="button" class="redondo" data-acertos aria-label="${ajuste}" hidden>${ic('sliders-horizontal')}</button></span></div><div class="cena-luz"></div></section><div class="pagina duas" id="corpo-luz"></div>`);
  el.onclick = null;
  $('.hero-luz', el).addEventListener('click', tocar);
  $('#corpo-luz', el).addEventListener('click', tocar);
}
/** Ainda não há medidor (ou veículo): começa por aqui. */
function consumoVazio(cena, corpo, r, tipo) {
  const nada = !r.medidores.length && !r.veiculos.length, bt = (at, icone, nome) => html`<button type="button" class="bt nova-luz" ${new Trecho(at)}>${ic(icone)}${nome}</button>`;
  por(cena, html`${nada ? html`<div class="titulo-n"><h2>Consumo</h2></div>` : html`<div class="topo-luz"><button type="button" class="nome-luz" data-medidores><h2>${tipo === 'energia' ? 'Energia' : 'Combustível'}</h2>${ic('caret-down')}</button></div>`}${mostrador(null)}
    <div class="comeca-c">${(nada || tipo === 'energia') && bt('data-novo-medidor', 'lightning-cheio', nada ? 'Energia' : 'Adicionar medidor')}${(nada || tipo !== 'energia') && bt('data-novo-veiculo', 'gas-pump', nada ? 'Combustível' : 'Adicionar veículo')}</div>`);
  por(corpo, ''); corpo.hidden = true;
}
function escolherConsumo(r) {
  const sel = consumo.tipo === 'energia' ? 'm' + r.m?.id : 'v' + r.v?.id;
  const linha = (at, d, nome, marca) => html`<button type="button" class="item" ${new Trecho(at)}>${d}<span class="meio"><b>${nome}</b></span>${marca && ic('check', 'receita')}</button>`;
  const f = folha('Consumo', html`<div>${r.medidores.map((m) => linha(`data-m="${m.id}"`, disco('lightning', '#C77700', 'p'), m.nome, sel === 'm' + m.id))}${r.veiculos.map((v) => linha(`data-v="${v.id}"`, disco(VEICULO[v.tipo][1], '#0082A8', 'p'), v.nome, sel === 'v' + v.id))}
    ${linha('data-novo="medidor"', disco('plus', '#64748B', 'p'), r.medidores.length ? 'Outro medidor' : 'Energia')}${linha('data-novo="veiculo"', disco('plus', '#64748B', 'p'), r.veiculos.length ? 'Outro veículo' : 'Combustível')}</div>`, { classe: 'pequena' });
  f.el.addEventListener('click', (e) => {
    const m = e.target.closest('[data-m]'), v = e.target.closest('[data-v]'), n = e.target.closest('[data-novo]');
    if (m) f.fechar().then(() => { luz.medidor = Number(m.dataset.m); luz.volta = 0; trocarConsumo('energia'); });
    if (v) f.fechar().then(() => { comb.veiculo = Number(v.dataset.v); comb.volta = 0; trocarConsumo('combustivel'); });
    if (n) f.fechar().then(() => n.dataset.novo === 'medidor' ? editarMedidor() : editarVeiculo());
  });
}

/* ---------- nas despesas ---------- */
/** Em que pé está a despesa ligada. */
const situDespesa = (d) => d.cartao_id ? html`<span>Fatura de ${nomeMes(d.fatura).toLowerCase()}</span>` : d.pago ? html`<span class="selo certo">Pago</span><span>${curta(d.pago_em || d.data)}</span>` : d.data < hoje() ? html`<span class="selo atraso">${ic('warning-circle')}${curta(d.data)}</span>` : html`<span>Vence ${curta(d.data)}</span>`;
/** Dentro do talão ou do abastecimento: a despesa ligada, ou o botão para levar até lá. */
const despesaDe = (d, valor) => d ? html`<div class="papel fina"><div class="item"><button type="button" class="abrir" data-ver-desp aria-label="Abrir ${d.descricao}"></button>${discoDe({ tipo: 'despesa', ...d }, 'p')}<span class="meio"><b>${d.descricao}</b><span class="sub">${situDespesa(d)}</span></span><span class="fim">${din(d.valor)}</span><button type="button" class="redondo" data-solta-desp aria-label="Desligar desta despesa">${ic('link-break')}</button></div></div>
  ${d.valor !== valor && html`<button type="button" class="bt leve largo iguala" data-iguala-desp>Atualizar para ${din(valor)}</button>`}` : html`<button type="button" class="bt leve largo" data-leva-desp>${ic('list-plus')}Lançar nas despesas</button>`;
function ligarDespesa(f, de, k) {
  f.el.addEventListener('click', (e) => {
    const b = (s) => e.target.closest(s);
    if (b('[data-ver-desp]')) f.fechar().then(() => abrirPorId(k.despesa.id));
    else if (b('[data-leva-desp]')) comBotao(b('[data-leva-desp]'), () => levarDespesa(de, k.id, f));
    else if (b('[data-iguala-desp]')) comBotao(b('[data-iguala-desp]'), async () => { const x = await mudar('despesa_ligar', { de, id: k.id, lancamento: k.despesa.id }); await f.fechar(); contarDespesa(x, k.despesa.descricao); });
    else if (b('[data-solta-desp]')) comBotao(b('[data-solta-desp]'), async () => { await mudar('despesa_soltar', { de, id: k.id }); await f.fechar(); avisar('Desligado da despesa', { acao: 'Desfazer', aoTocar: () => mudar('despesa_ligar', { de, id: k.id, lancamento: k.despesa.id }).catch(falhou) }); });
  });
}
const contarDespesa = (x, nome) => { const m = html`${nome}: ${din(x.valor)}`; x.alerta ? avisarOrcamento(x.alerta, 'Despesa atualizada') : avisarComSaldo(m); };
/** Linha para escolher um lançamento: o valor de agora e o que vai ficar. */
const linhaEscolha = (l, valor, marcado) => html`<label class="item qual-d"><input type="radio" name="qual" value="${l.id}" ${marcado && new Trecho('checked')}>${discoDe(l, 'p')}<span class="meio"><b>${l.descricao}</b><span class="sub"><span class="fixo">${curta(l.data)}</span>${l.pago ? html`<span class="selo certo">Pago</span>` : ''}${l.repeticao === 'fixa' && html`<span class="selo" title="Fixa">${ic('repeat')}</span>`}${l.repeticao === 'parcelada' && html`<span class="selo">${l.numero}/${l.total}</span>`}</span></span><span class="fim">${valor === null || l.valor + (l.parcial || 0) === valor ? din(l.valor + (l.parcial || 0)) : html`${din(valor)}<small>era ${din(l.valor + (l.parcial || 0))}</small>`}</span><i></i></label>`;
/** Atualiza um lançamento que já existe ou cria um novo com o valor do talão. antes: a folha que chamou, para sair dela. */
async function levarDespesa(de, id, antes) {
  let r;
  try { r = await pedir('despesa_opcoes', { de, id }); } catch (e) { return falhou(e); }
  if (antes) await antes.fechar();
  const x = r.item, todos = [...r.lista, ...r.outros], titulo = de === 'talao' ? `Talão de ${nomeMes(x.mes).toLowerCase()}` : de === 'previsao' ? 'Conta prevista' : 'Abastecimento';
  const f = folha('Nas despesas', html`<form class="forma leva-d"><div class="total-grupo">${din(x.valor)}<small>${titulo}${x.data && de !== 'abastecimento' ? `, vence ${curta(x.data)}` : ''}</small></div>
    <div class="papel fina">${r.lista.map((l, i) => linhaEscolha(l, x.valor, !i))}<label class="item qual-d"><input type="radio" name="qual" value="0" ${!r.lista.length && new Trecho('checked')}>${disco('plus', '#64748B', 'p')}<span class="meio"><b>Novo lançamento</b></span><i></i></label></div>
    ${r.outros.length > 0 && html`<div class="abre outros-d"><div><div class="papel fina"></div></div></div><button type="button" class="bt texto" data-outros>Outro lançamento</button>`}
    <label class="marcar muda-venc" hidden><span></span><input type="checkbox" class="chave" name="venc"></label>
    <div class="pe"><button class="bt cheio largo" type="submit"></button></div></form>`, { classe: 'pequena' });
  const forma = $('form', f.el), venc = $('.muda-venc', forma), qual = () => todos.find((l) => String(l.id) === forma.elements.qual.value);
  let visto = null;
  const ver = () => {
    const l = qual(), igual = l && l.valor + (l.parcial || 0) === x.valor, muda = l && de !== 'abastecimento' && x.data && !l.pago && !l.cartao_id && l.data !== x.data;
    venc.hidden = !muda;
    // Outro mês não muda sozinho: a conta trocaria de lugar no extrato do mês.
    if (muda && visto !== l.id) forma.elements.venc.checked = mesDe(l.data) === mesDe(x.data);
    if (muda) $('span', venc).textContent = `Vencimento em ${curta(x.data)}`;
    visto = l?.id ?? 0;
    por($('[type=submit]', forma), l ? igual && !(muda && forma.elements.venc.checked) ? 'Usar este' : 'Atualizar' : html`${ic('plus')}Novo lançamento`);
  };
  forma.addEventListener('change', ver);
  ver();
  $('[data-outros]', forma)?.addEventListener('click', (e) => { por($('.outros-d .papel', forma), r.outros.map((l) => linhaEscolha(l, x.valor))); $('.outros-d', forma).classList.add('on'); e.currentTarget.remove(); });
  ligarForma(forma, async () => {
    const l = qual();
    if (!l) {
      await f.fechar();
      const data = x.data || hoje();
      return void lancar({ valor: x.valor, descricao: x.nome, categoria_id: x.categoria_id, data, pago: data <= hoje() }, 'despesa', { ligar: { de, id: x.id } });
    }
    const y = await mudar('despesa_ligar', { de, id: x.id, lancamento: l.id, data: !venc.hidden && forma.elements.venc.checked });
    await f.fechar();
    contarDespesa(y, l.descricao);
  });
}
/** Apagar o talão ou o abastecimento; se há despesa ligada, pergunta se ela vai junto. */
async function apagarComDespesa(f, pergunta, rota, k, feito, voltar) {
  const d = k.despesa, s = await perguntar(pergunta, d && !d.espelho ? [{ nome: 'Apagar e manter a despesa', valor: 1, cl: 'leve perigo' }, { nome: html`Apagar com a despesa, ${din(d.valor)}`, valor: 2, cl: 'leve perigo' }] : [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }]);
  if (!s) return;
  try {
    await mudar(rota, { id: k.id });
    await f.fechar();
    if (s === 2) await tirarLancamento(d, 'este', 'tudo', 'Apagado com a despesa', voltar);
    else avisar(feito, { acao: 'Desfazer', aoTocar: () => voltar().catch(falhou) });
  } catch (e) { falhou(e); }
}
