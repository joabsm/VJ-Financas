'use strict';
/* Pessoal no Conjunto: ajustes do envio, chave na folha de lançamento e a folha do que veio do Pessoal. */
const contasLivres = () => contasAtivas().filter((c) => !c.espelho);
const cartoesLivres = () => cartoesAtivos().filter((c) => !c.espelho);
const meuPessoal = () => VJ.e.perfis.find((p) => p.tipo === 'pessoal');
const membro = (id) => perfilAtual().membros.find((m) => m.id === id);
const donoDaqui = (id) => id === VJ.e.eu.id;
const nomeConta = (c) => { const d = c.espelho && membro(c.dono_id); return d ? `${c.nome} (${primeiro(d)})` : c.nome; };
const irAoPessoal = (id, editar) => abrirDoAviso({ id, p: meuPessoal().id, editar });

/** Este lançamento segue para o Conjunto pelas regras escolhidas? */
function segue({ tipo, conta_id, conta_destino_id, cartao_id, categoria_id, mes }) {
  const e = VJ.e.espelho;
  if (!e || (e.desde && mes < e.desde)) return false;
  if (tipo === 'transferencia') return e.receitas && e.despesas && ![conta_id, conta_destino_id].some((c) => e.sem_contas.includes(c));
  if (!(tipo === 'receita' ? e.receitas : e.despesas) || e.fica.includes(categoria_id)) return false;
  return cartao_id ? !e.sem_cartoes.includes(cartao_id) && !e.sem_contas.includes(cartao(cartao_id)?.conta_id) : !e.sem_contas.includes(conta_id);
}
const seloFica = (l) => VJ.e.espelho && l.so_pessoal ? html`<span class="selo" title="Só no Pessoal">${ic('lock-key')}</span>` : '';

/** Conta ou cartão que veio do Pessoal: quem é dono abre por lá. */
async function daFora(c, id) {
  const d = membro(c.dono_id);
  if (!donoDaqui(c.dono_id)) return avisar(`${c.nome} é do Pessoal${d ? ' de ' + primeiro(d) : ''}`);
  if (await perguntar(`${c.nome} é do Pessoal`, [{ nome: 'Abrir no Pessoal', valor: 1, cl: 'cheio' }])) id ? irAoPessoal(id) : entrarPerfil(await pedir('perfil_trocar', { id: meuPessoal().id }));
}
function abrirCopia(l) {
  const d = membro(l.espelho), c = categoria(l.categoria_id), k = l.cartao_id && cartao(l.cartao_id), ct = conta(l.conta_id), para = conta(l.conta_destino_id), meu = donoDaqui(l.espelho), t = l.tipo === 'transferencia', divide = l.tipo === 'despesa' && !l.especie && osDois() && VJ.e.divisao;
  const f = folha(l.descricao, html`<form class="forma"><div class="total-grupo">${l.valor < 0 ? html`<span class="n receita"><span class="rs">R$</span>+${num(-l.valor)}</span>` : din(l.valor, l.tipo)}<small>${curta(l.data)}${l.repeticao === 'parcelada' && html`, parcela ${l.numero} de ${l.total}`}</small></div>
    ${d && html`<div class="veio">${pessoa(d)}<span>Pessoal de ${primeiro(d)}</span></div>`}
    <div class="papel fina">${!t && html`<div class="item">${disco(c?.icone || 'tag', c?.cor || '#7A8699', 'p')}<span class="meio"><b>${c?.nome || 'Sem categoria'}</b></span></div>`}
      <div class="item">${disco(k ? 'credit-card' : t ? 'arrows-left-right' : TIPO_CONTA[ct?.tipo]?.[1] || 'bank', (k || ct)?.cor || '#7A8699', 'p')}<span class="meio"><b>${k ? k.nome : ct?.nome}${t && html` ${new Trecho('&rsaquo;')} ${para?.nome}`}</b>${k && html`<span class="sub">Fatura de ${nomeMes(l.fatura).toLowerCase()}</span>`}</span></div>
      ${l.obs && html`<div class="item">${disco('note-pencil', '#64748B', 'p')}<span class="meio obs">${l.obs}</span></div>`}</div>
    ${divide && html`<div class="forma dividir"></div>`}
    ${divide && html`<button class="bt cheio largo" type="submit">Salvar</button>`}
    ${meu && html`<div class="dupla"><button type="button" class="bt leve" data-la>${ic('pencil-simple')}Editar</button><button type="button" class="bt leve" data-fica>${ic('lock-key')}Tirar daqui</button></div>`}</form>`, { classe: 'pequena' });
  const forma = $('form', f.el), m = divide && montarDividir($('.dividir', forma), l, { valor: () => Math.abs(l.valor), auto: () => pagador({ ...l, pagou_id: null }) });
  ligarForma(forma, async () => {
    const escopo = l.repeticao ? await perguntar('Aplicar em', ESCOPOS) : 'este';
    if (!escopo) return;
    await mudar('dois_item', { id: l.id, escopo, ...m.ler() });
    await f.fechar(); avisar('Salvo');
  });
  $('[data-la]', forma)?.addEventListener('click', async () => { await f.fechar(); irAoPessoal('l' + l.espelho_de, true); });
  $('[data-fica]', forma)?.addEventListener('click', async () => {
    const escopo = l.repeticao ? await perguntar('Tirar do Conjunto', ESCOPOS) : 'este';
    if (!escopo) return;
    try { await mudar('espelho_ficar', { id: l.id, escopo }); await f.fechar(); avisar('Ficou só no Pessoal'); } catch (e) { falhou(e); }
  });
}

/* ---------- ajustes ---------- */
async function abrirEspelho() {
  let r;
  try { r = await pedir('espelho'); } catch (e) { return falhou(e); }
  const o = r.opcoes, fica = new Set(o.fica), marca_ = (n, rotulo, sim, icone, cor) => html`<label class="item chave-linha">${disco(icone, cor, 'p')}<span class="meio"><b>${rotulo}</b></span><input type="checkbox" class="chave" name="${n}" ${sim && new Trecho('checked')}></label>`;
  const meses = [];
  for (let m = somaMes(mesDe(hoje()), 1); m >= r.primeiro && meses.length < 26; m = somaMes(m, -1)) meses.push(m);
  if (o.desde && !meses.includes(o.desde)) meses.push(o.desde);
  const cats = (t) => r.categorias.filter((c) => c.tipo === t).map((c) => html`<button type="button" class="chip" data-cat="${c.id}" aria-pressed="${fica.has(c.id)}">${ic(c.icone)}${c.nome}</button>`);
  const f = folha('Pessoal no Conjunto', html`<form class="forma envio" autocomplete="off"><div class="papel fina">${marca_('ligado', 'Enviar lançamentos', r.ligado, 'copy', '#00A96B')}</div>
    <div class="abre"><div class="forma">
      <div class="papel fina">${marca_('despesas', 'Despesas', o.despesas, 'arrow-down', '#C8323E')}${marca_('receitas', 'Receitas', o.receitas, 'arrow-up', '#00A96B')}${marca_('saldo', 'Saldo das contas', o.saldo, 'wallet', '#1F3F8F')}</div>
      <label class="campo"><span>A partir de</span><select name="desde">${meses.map((m) => html`<option value="${m}" ${m === o.desde && new Trecho('selected')}>${nomeMes(m)}</option>`)}<option value="" ${!o.desde && new Trecho('selected')}>Tudo</option></select></label>
      <div><span class="rotulo">Divisão em A dois</span>${seg('divide', [['nao', 'Só minhas'], ['regra', 'Dividir']], o.divide === '' ? 'regra' : 'nao')}</div>
      <section class="bloco"><header><h2>Contas</h2></header><div class="papel fina">${r.contas.map((c) => html`<label class="item">${disco(TIPO_CONTA[c.tipo][1], c.cor, 'p')}<span class="meio"><b>${c.nome}</b></span><select data-conta="${c.id}" aria-label="${c.nome}">${opcao('', 'Conta igual', o.contas[c.id] == null, { ic: 'copy', cor: '#00A96B' })}${r.conjunto.map((x) => opcao(x.id, `Em ${x.nome}`, o.contas[c.id] === x.id, caraConta(x)))}${opcao(0, 'Não enviar', o.contas[c.id] === 0, { ic: 'prohibit' })}</select></label>`)}</div></section>
      ${r.cartoes.length > 0 && html`<section class="bloco so-despesas"><header><h2>Cartões</h2></header><div class="papel fina">${r.cartoes.map((c) => html`<label class="item chave-linha" data-da-conta="${c.conta_id}">${disco('credit-card', c.cor, 'p')}<span class="meio"><b>${c.nome}</b></span><input type="checkbox" class="chave" data-cartao="${c.id}" ${!o.sem_cartoes.includes(c.id) && new Trecho('checked')}></label>`)}</div></section>`}
      <section class="bloco"><header><h2>Ficam só no Pessoal</h2></header><div class="fichas so-despesas">${cats('despesa')}</div><div class="fichas so-receitas">${cats('receita')}</div></section></div></div>
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`);
  const forma = $('form', f.el), el = forma.elements;
  const ver = () => {
    $('.abre', forma).classList.toggle('on', el.ligado.checked);
    $('.abre', forma).inert = !el.ligado.checked;
    $$('.so-despesas', forma).forEach((x) => { x.hidden = !el.despesas.checked; });
    $$('.so-receitas', forma).forEach((x) => { x.hidden = !el.receitas.checked; });
    // O cartão segue a conta que paga a fatura.
    $$('[data-da-conta]', forma).forEach((x) => { const nao = $(`[data-conta="${x.dataset.daConta}"]`, forma)?.value === '0'; x.style.opacity = nao ? .45 : ''; $('input', x).disabled = nao; });
  };
  ver();
  $$('.seg', forma).forEach((s) => ligarSeg(s, () => {}));
  forma.addEventListener('change', ver);
  forma.addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; const id = Number(b.dataset.cat); fica.has(id) ? fica.delete(id) : fica.add(id); b.setAttribute('aria-pressed', fica.has(id)); });
  ligarForma(forma, async () => {
    if (!el.ligado.checked) {
      if (!r.ligado) return f.fechar();
      const q = await perguntar('O que já foi enviado', [{ nome: 'Manter no Conjunto', valor: 'manter' }, { nome: 'Tirar do Conjunto', valor: 'tirar', cl: 'leve perigo' }]);
      if (!q) return;
      entrarPerfil(await pedir('espelho_desligar', { manter: q === 'manter' }));
      await f.fechar();
      return avisar('Envio desligado');
    }
    const contas = {};
    $$('[data-conta]', forma).forEach((s) => { if (s.value !== '') contas[s.dataset.conta] = Number(s.value); });
    const opcoes = { despesas: el.despesas.checked, receitas: el.receitas.checked, saldo: el.saldo.checked, desde: el.desde.value, divide: $('[data-seg=divide]', forma).dataset.valor === 'regra' ? '' : 'nao', contas,
      sem_cartoes: $$('[data-cartao]', forma).filter((x) => !x.checked).map((x) => Number(x.dataset.cartao)), fica: [...fica] };
    let x = await pedir('espelho_salvar', { opcoes });
    if (x.repetidos) {
      const n = x.repetidos, repetidos = await perguntar(n > 1 ? `${n} já estão no Conjunto` : '1 já está no Conjunto', [{ nome: 'Não enviar de novo', valor: 'pular', cl: 'cheio' }, { nome: 'Enviar mesmo assim', valor: 'enviar' }]);
      if (!repetidos) return;
      x = await pedir('espelho_salvar', { opcoes, repetidos });
    }
    entrarPerfil(x);
    await f.fechar();
    avisar(`${x.enviados} ${x.enviados === 1 ? 'lançamento' : 'lançamentos'} no Conjunto`);
  });
}
