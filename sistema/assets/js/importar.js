'use strict';
/* Importar extrato: escolher o arquivo, conferir a lista e transformar em lançamentos. */
const BANCOS = [[/nu pagamentos|nubank|\b0?260\b/i, /nu ?bank|roxinho|\bnu\b/i], [/inter\b|\b0?77\b/i, /inter/i], [/ita[uú]|\b0?341\b/i, /ita[uú]/i], [/bradesco|\b0?237\b/i, /bradesco|next/i], [/banco do brasil|\b0*1\b/i, /brasil|\bbb\b/i], [/caixa|\b0?104\b/i, /caixa/i], [/santander|\b0?33\b/i, /santander/i], [/c6|\b0?336\b/i, /c6/i], [/mercado ?pago|\b0?323\b/i, /mercado ?pago/i], [/picpay|\b0?380\b/i, /picpay/i], [/pagseguro|pagbank|\b0?290\b/i, /pagbank|pagseguro/i], [/sicoob|\b0?756\b/i, /sicoob/i], [/sicredi|\b0?748\b/i, /sicredi/i], [/neon|\b0?655\b/i, /neon/i]];
/** O que a pessoa mudou na lista antes de importar. */
let mexido = {}, abertosJa = false;
const nomeOrigem = (o) => (o[0] === 'c' ? cartao(Number(o.slice(1))) : conta(Number(o)))?.nome || 'Conta apagada';

async function abrirExtrato(arq) {
  arq ||= (await escolherArquivo('.ofx,.csv,.txt,.qfx,text/csv,application/x-ofx,application/vnd.ms-excel,text/plain,application/octet-stream'))[0];
  if (!arq) return;
  if (arq.size > 3000000) return avisar('Arquivo grande demais. Use até 3 MB.', { ruim: true });
  let arquivo, p;
  try { arquivo = await lerBase64(arq); p = await pedir('extrato_ler', { arquivo, nome: arq.name }); } catch (e) { return falhou(e); }
  const cs = contasLivres(), ks = cartoesLivres(), casa = BANCOS.find(([b]) => b.test(p.banco || arq.name) || b.test(arq.name));
  const parece = (l) => casa && l.find((x) => casa[1].test(x.nome));
  const alvo = p.cartao || (!p.banco && /fatura|card|cart[aã]o/i.test(arq.name)) ? parece(ks) || ks[0] : null;
  const origem = alvo ? 'c' + alvo.id : String((parece(cs) || cs.find((c) => String(c.id) === String(ultimaConta[VJ.e.perfil])) || cs[0]).id);
  const f = folha('Extrato', html`<form class="forma" autocomplete="off">
    <div class="arq">${ic('file-text')}<span><b>${arq.name}</b>${p.quantos && html`<small>${p.quantos} ${p.quantos > 1 ? 'lançamentos' : 'lançamento'}, ${p.de === p.ate ? curta(p.de) : `${curta(p.de)} a ${curta(p.ate)}`}</small>`}</span></div>
    ${p.colunas && html`<div class="colunas">${[['data', 'Data', 0], ['descricao', 'Descrição', 1], ['valor', 'Valor', 2]].map(([n, r, i]) => html`<label class="campo"><span>${r}</span><select name="m_${n}">${p.colunas.map((c, j) => html`<option value="${j}" ${j === i && new Trecho('selected')}>${c}</option>`)}</select></label>`)}
      <div><span class="rotulo">Valor positivo é</span>${seg('positivo', [['entrada', 'Entrada'], ['saida', 'Saída']], 'entrada')}</div></div>`}
    <div class="dupla de-onde"><label class="campo"><span>De onde é</span><select name="origem">${opcoesOrigem('despesa', origem)}</select></label><label class="campo so-fatura"><span>Fatura</span><select name="fatura"></select></label></div>
    <div class="pe"><button class="bt cheio largo" type="submit">Continuar</button></div></form>`, { classe: 'pequena' });
  const forma = $('form', f.el), el = forma.elements;
  const ver = () => {
    const c = el.origem.value[0] === 'c' && cartao(Number(el.origem.value.slice(1)));
    $('.so-fatura', forma).hidden = !c; el.fatura.disabled = !c;
    if (!c) return;
    const sel = p.ate ? faturaDe(c, p.ate) : somaMes(faturaDe(c, hoje()), -1), m0 = somaMes(sel, -4);
    por(el.fatura, Array.from({ length: 7 }, (_, i) => somaMes(m0, i)).map((m) => html`<option value="${m}" ${m === sel && new Trecho('selected')}>${nomeMes(m)}</option>`));
  };
  el.origem.addEventListener('change', ver); ver();
  $$('.seg', forma).forEach((s) => ligarSeg(s));
  ligarForma(forma, async (d) => {
    const mapa = p.colunas && { data: Number(d.m_data), descricao: Number(d.m_descricao), valor: Number(d.m_valor), positivo: $('[data-seg=positivo]', forma).dataset.valor };
    const r = await mudar('extrato_ler', { arquivo, nome: arq.name, origem: d.origem, fatura: d.fatura, mapa });
    if (r.colunas) throw new Recusa('Confira as colunas.', 'm_data');
    await f.fechar();
    if (!r.novos) avisar('Este extrato já tinha entrado');
    if (VJ.tela !== 'importar') location.hash = '#/importar';
  });
}

TELAS.importar = async (el, _, mudou) => {
  if (mudou || !$('.hero-imp', el)) {
    por(el, html`<section class="hero hero-imp"><div class="linha1"><button type="button" class="trocar" data-perfis><span class="pessoas">${perfilAtual().membros.map((m) => pessoa(m))}</span>${perfilAtual().nome}${ic('caret-down')}</button><button type="button" class="redondo" data-olho aria-label="Esconder valores" aria-pressed="${VJ.oculto}">${ic(VJ.oculto ? 'eye-slash' : 'eye')}</button></div>
      <button type="button" class="soltar" data-extrato><span class="papelzinho" aria-hidden="true"><i></i><i></i><i></i><i></i></span><b>Escolher extrato</b><span class="tipos"><em>OFX</em><em>CSV</em></span></button></section><div class="pagina estreita com-acao" id="corpo-imp"></div>`);
    mexido = {}; abertosJa = false;
    if (!calmo) gsap.from($$('.papelzinho i', el), { scaleX: 0, transformOrigin: 'left', duration: .5, stagger: .09, delay: .15, ease: 'power3.out', clearProps: 'transform' });
    const s = $('.soltar', el);
    s.addEventListener('click', () => abrirExtrato());
    ['dragover', 'dragleave', 'drop'].forEach((n) => s.addEventListener(n, (e) => { e.preventDefault(); s.classList.toggle('em-cima', n === 'dragover'); if (n === 'drop' && e.dataTransfer.files[0]) abrirExtrato(e.dataTransfer.files[0]); }));
  }
  const eu = ++pedidoAtual;
  let r = VJ.cache.imp;
  if (!r) {
    try { r = VJ.cache.imp = await pedir('extrato'); } catch (e) { if (eu === pedidoAtual) falhou(e); return; }
    if (eu !== pedidoAtual || VJ.tela !== 'importar') return;
  }
  corpoImportar($('#corpo-imp', el), r);
};
const comMexido = (i) => { const m = mexido[i.id] || {}, x = { ...i, ...m }; x.sel = m.sel ?? !(i.acao === 'ignorar' && !m.acao); return x; };
function corpoImportar(el, r) {
  const todos = r.itens.map(comMexido), ja = todos.filter((i) => i.acao === 'casar'), lista = todos.filter((i) => i.acao !== 'casar'), sel = lista.filter((i) => i.sel);
  const grupos = [...new Set(lista.map((i) => i.origem + '|' + (i.fatura || '')))];
  const linha = (i) => {
    const c = categoria(i.categoria_id), ent = i.valor > 0, d = i.acao === 'quitar' ? disco('calendar-check', '#0F8A7E') : i.acao === 'fatura' ? disco('credit-card', '#1F3F8F') : i.acao === 'ignorar' ? disco('credit-card', '#7A8699') : disco(c?.icone || 'tag', c?.cor || '#7A8699');
    return html`<div class="item imp ${!i.sel && 'fora'}" data-i="${i.id}"><button type="button" class="ck" data-sel aria-pressed="${i.sel}" aria-label="Importar ${i.nome}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l5 5L19 7"/></svg></button>
      <button type="button" class="dc" data-cat aria-label="Categoria de ${i.nome}" ${i.acao !== 'criar' && new Trecho('disabled')}>${d}</button>
      <span class="meio"><b>${i.acao === 'quitar' ? i.alvo.nome : i.nome}</b><span class="sub"><span class="fixo">${curta(i.data)}</span>${i.acao === 'quitar' ? html`<span class="selo certo">${ic('check')}Paga o pendente</span>` : i.acao === 'fatura' ? html`<span class="selo certo">${ic('check')}Fatura ${i.alvo.nome}</span>` : i.acao === 'ignorar' ? html`<span class="selo">Fatura</span>` : html`<span>${c?.nome || 'Sem categoria'}</span>`}</span></span>
      <span class="fim">${i.origem[0] === 'c' ? ent ? html`<span class="n receita"><span class="rs">R$</span>+${num(i.valor)}</span>` : din(-i.valor, 'despesa') : din(Math.abs(i.valor), ent ? 'receita' : 'despesa')}</span><button type="button" class="abrir" data-abrir aria-label="Abrir ${i.nome}"></button></div>`;
  };
  por(el, html`${grupos.map((g) => { const [o, fat] = g.split('|'), ls = lista.filter((i) => i.origem === o && (i.fatura || '') === fat); return html`<section class="bloco"><header><h2>${nomeOrigem(o)}${fat && html` <small>${nomeMes(fat)}</small>`}</h2><button type="button" class="bt texto" data-todos="${g}">${ls.every((i) => i.sel) ? 'Desmarcar' : 'Marcar'} ${ls.length}</button></header><div class="papel">${ls.map(linha)}</div></section>`; })}
    ${ja.length > 0 && html`<section class="bloco"><header><h2>Já lançados</h2><button type="button" class="bt texto" data-ja>${abertosJa ? 'Esconder' : `Ver ${ja.length}`}</button></header>${abertosJa && html`<div class="papel">${ja.map((i) => html`<div class="item imp" data-i="${i.id}">${disco('check-circle', '#00A96B')}<span class="meio"><b>${i.alvo.nome}</b><span class="sub"><span class="fixo">${curta(i.data)}</span><span>${i.nome}</span></span></span><span class="fim">${din(Math.abs(i.valor))}</span><button type="button" class="abrir" data-abrir aria-label="Abrir ${i.nome}"></button></div>`)}</div>`}</section>`}
    ${r.total > r.itens.length && html`<p class="resto">Mais ${r.total - r.itens.length} depois destes</p>`}
    ${r.ultimos.length > 0 && html`<section class="bloco"><header><h2>Últimos extratos</h2></header><div class="papel">${r.ultimos.map((u) => html`<div class="item">${disco(u.origem[0] === 'c' ? 'credit-card' : 'bank', u.falta ? '#D9A21B' : '#64748B', 'p')}<span class="meio"><b>${nomeOrigem(u.origem)}</b><span class="sub"><span class="fixo">${curta(u.criado_em.slice(0, 10))}</span><span>${u.quantos} ${u.quantos > 1 ? 'lançamentos' : 'lançamento'}</span></span></span>
      ${u.dif === 0 && html`<span class="selo certo">${ic('check')}Saldo confere</span>`}</div>${u.dif ? html`<div class="dif"><div><small>No banco</small>${din(u.saldo)}</div><div><small>Diferença</small>${din(u.dif, 'despesa')}</div><button type="button" class="bt leve curto" data-saldo="${u.id}">Ajustar</button></div>` : ''}`)}</div></section>`}
    ${r.itens.length > 0 && html`<div class="acao-fixa"><button type="button" class="redondo" data-limpar aria-label="Tirar da lista">${ic('trash')}</button><button type="button" class="bt cheio" data-importar ${!sel.length && !ja.length && new Trecho('disabled')}>${sel.length ? html`${ic('tray-arrow-down')}Importar ${sel.length}` : 'Concluir'}</button></div>`}`);
  const h = $('.hero-imp');
  h.classList.toggle('com-lista', r.itens.length > 0);
  $('.soltar b', h).textContent = r.itens.length ? 'Outro extrato' : 'Escolher extrato';
  const redesenhar = () => { const y = scrollY; corpoImportar(el, r); scrollTo(0, y); };
  const achar = (e) => { const x = e.target.closest('[data-i]'); return x && todos.find((i) => String(i.id) === x.dataset.i); };
  el.onclick = async (e) => {
    const q = (s) => e.target.closest(s), i = achar(e), g = q('[data-todos]'), s = q('[data-saldo]');
    if (q('[data-sel]')) { mexido[i.id] = { ...mexido[i.id], sel: !i.sel }; return redesenhar(); }
    if (q('[data-cat]')) return trocarCategoria(i, todos, redesenhar);
    if (q('[data-abrir]')) return abrirImportado(i, redesenhar);
    if (g) { const ls = lista.filter((x) => x.origem + '|' + (x.fatura || '') === g.dataset.todos), v = !ls.every((x) => x.sel); ls.forEach((x) => { mexido[x.id] = { ...mexido[x.id], sel: v }; }); return redesenhar(); }
    if (q('[data-ja]')) { abertosJa = !abertosJa; return redesenhar(); }
    if (s) return comBotao(s, async () => { await mudar('extrato_saldo', { id: Number(s.dataset.saldo) }); avisar('Saldo ajustado'); });
    if (q('[data-importar]')) return importarTudo(q('[data-importar]'), sel, ja);
    if (q('[data-limpar]')) {
      const fora = lista.filter((x) => !x.sel), op = [fora.length && fora.length < lista.length && { nome: fora.length > 1 ? `Os ${fora.length} desmarcados` : 'O desmarcado', valor: fora, cl: 'leve perigo' }, { nome: todos.length > 1 ? `Todos os ${todos.length}` : 'Tirar', valor: todos, cl: 'leve perigo' }].filter(Boolean);
      const ls = await perguntar('Tirar da lista', op);
      if (ls) enviarLista(ls.map((x) => ({ id: x.id, acao: 'ignorar' })), () => `${ls.length} ${ls.length > 1 ? 'tirados' : 'tirado'} da lista`);
    }
  };
}
async function trocarCategoria(i, todos, redesenhar) {
  const c = await escolherCategoria(i.tipo, i.categoria_id);
  if (c === undefined) return;
  // O mesmo lugar repetido na lista recebe a mesma categoria.
  const iguais = todos.filter((x) => x.id === i.id || (i.raiz && x.raiz === i.raiz && x.tipo === i.tipo && x.acao === 'criar'));
  iguais.forEach((x) => { mexido[x.id] = { ...mexido[x.id], categoria_id: c }; });
  redesenhar();
  if (iguais.length > 1) avisar(`${categoria(c).nome} em ${iguais.length}`);
}
async function abrirImportado(i, redesenhar) {
  const tirar = () => enviarLista([{ id: i.id, acao: 'ignorar' }], () => 'Tirado da lista');
  if (i.acao !== 'criar') {
    const r = await perguntar(i.acao === 'ignorar' ? i.nome : `${i.nome}, ${curta(i.data)}`, [{ nome: 'Lançar como novo', valor: 'novo' }, { nome: 'Tirar da lista', valor: 'tirar', cl: 'leve perigo' }], i.alvo && i.acao !== 'fatura' ? `${i.alvo.nome}, ${curta(i.alvo.data)}` : '');
    if (r === 'novo') { mexido[i.id] = { ...mexido[i.id], acao: 'criar', sel: true }; redesenhar(); }
    if (r === 'tirar') tirar();
    return;
  }
  const k = i.origem[0] === 'c' ? Number(i.origem.slice(1)) : null;
  const l = { descricao: i.nome, valor: k ? -i.valor : Math.abs(i.valor), data: i.data, pago: i.data <= hoje(), pago_em: i.data, categoria_id: i.categoria_id, obs: '' };
  lancar(k ? { ...l, cartao_id: k, conta_id: cartao(k)?.conta_id, fatura: i.fatura } : { ...l, conta_id: Number(i.origem) }, i.tipo, { importado: i.id, tirar });
}
/** Manda em partes, para uma lista grande não passar do tempo da hospedagem. */
async function enviarLista(itens, dizer, botao) {
  const feitos = [];
  let falhas = [], r;
  try {
    for (let n = 0; n < itens.length; n += 40) {
      if (botao && itens.length > 40) botao.lastChild.textContent = `Importando ${n} de ${itens.length}`;
      r = await pedir('extrato_salvar', { itens: itens.slice(n, n + 40) });
      feitos.push(...r.feitos); falhas = falhas.concat(r.falhas);
    }
  } catch (e) { falhou(e); }
  if (r?.contas) receberCadastro(r);
  VJ.cache = {};
  VJ.atualizar();
  agendaMudou();
  if (falhas.length) return avisar(`${falhas.length} não ${falhas.length > 1 ? 'entraram' : 'entrou'}. ${falhas[0].erro}`, { ruim: true, tempo: 6000 });
  if (feitos.length) avisar(dizer(feitos.length), { acao: 'Desfazer', tempo: 9000, aoTocar: () => mudar('extrato_desfazer', { ids: feitos }).then(() => avisar('Desfeito')).catch(falhou) });
}
function importarTudo(botao, sel, ja) {
  const itens = [...sel, ...ja].map((i) => ({ id: i.id, acao: i.acao === 'ignorar' ? 'criar' : i.acao, alvo: i.alvo?.id, cartao_id: i.alvo?.cartao_id, fatura: i.alvo?.fatura, tipo: i.tipo, descricao: i.nome, categoria_id: i.categoria_id }));
  if (!itens.length) return;
  botao.disabled = true;
  if (!calmo) gsap.to($$('.item.imp:not(.fora)').slice(0, 14), { x: 60, opacity: 0, duration: .3, stagger: .03, ease: 'power2.in' });
  return enviarLista(itens, () => sel.length ? `${sel.length} ${sel.length > 1 ? 'importados' : 'importado'}` : 'Lista concluída', botao);
}
/** Linha do Resumo: há extrato esperando conferência. */
const resumoImportar = () => VJ.e.importar > 0 && html`<button type="button" class="papel item chama" data-ir-para="importar">${disco('tray-arrow-down', '#2B59C3')}<span class="meio"><b>${VJ.e.importar} para importar</b></span>${ic('caret-right')}</button>`;
