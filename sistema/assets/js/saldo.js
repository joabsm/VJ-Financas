'use strict';
/* De onde vem o saldo: abertura, ajustes, meses, o mês e cada movimento com o saldo depois dele. */
const mesRotulo = (m) => nomeMes(m).toLowerCase();
const efeitoEm = (l, S) => l.tipo === 'receita' ? l.valor : l.tipo === 'despesa' ? -l.valor : (S.has(l.conta_destino_id) ? l.valor : 0) - (S.has(l.conta_id) ? l.valor : 0);
const comSinal = (v, cl = '') => html`<span class="n ${cl || (v < 0 ? 'despesa' : 'receita')}">${v < 0 ? '−' : '+'}${num(Math.abs(v))}</span>`;

async function abrirSaldo({ conta_id: cid = 0, mes: m = VJ.mes || mesDe(hoje()) } = {}) {
  let r, todos = false;
  const buscar = async () => { r = await pedir('saldo', { mes: m, conta_id: cid }); };
  try { await buscar(); } catch (e) { return falhou(e); }
  const f = folha('Saldo', '', { classe: 'tela-saldo', botao: html`<button type="button" class="redondo" data-editar aria-label="Editar conta">${ic('pencil-simple')}</button>`, aoFechar: () => removeEventListener('vj-mudou', refazer) });
  const refazer = async () => { try { await buscar(); if (!f.saindo) ver(); } catch (e) { falhou(e); } };
  const ver = () => {
    const S = new Set(r.contas), so = cid && conta(cid), ng = r.negativo, mv = r.mov, meses = Object.entries(r.antes), aberto = Object.entries(r.aberto);
    $('[data-editar]', f.el).hidden = !so || so.espelho;
    // Os seis meses mais perto aparecem um a um; os outros, somados.
    const perto = meses.slice(-6), longe = meses.slice(0, -6).reduce((s, [, v]) => s + v, 0), aj = r.ajustes.slice(0, 4), ajResto = r.ajustes_soma - aj.reduce((s, a) => s + a.depois - a.antes, 0);
    const passo = (nome, v, { sub = '', mes = '', cl = '' } = {}) => html`<${new Trecho(mes ? 'button type="button"' : 'div')} class="degrau ${cl}" ${mes && new Trecho(`data-mes-saldo="${mes}"`)}><span><b>${nome}</b>${sub && html`<small>${sub}</small>`}</span>${comSinal(v)}</${new Trecho(mes ? 'button' : 'div')}>`;
    const total = (nome, v) => html`<div class="degrau total"><span><b>${nome}</b></span>${din(v, v < 0 && 'despesa')}</div>`;
    const ORIGEM_AJ = { mao: 'Saldo alterado', extrato: 'Saldo do extrato', apagar: 'Saldo mantido' };

    let s = r.inicial;
    const mexe = (ls) => agruparFaturas(ls).map((l) => ({ ...l, ef: efeitoEm(l, S) })).filter((l) => l.ef);
    const pagos = mexe(r.lista.filter((l) => l.pago)).map((l) => ({ ...l, s: s += l.ef })), pend = mexe([...r.atrasados, ...r.lista.filter((l) => !l.pago)]).map((l) => ({ ...l, s: s += l.ef }));
    if (r.futuro) { s = r.inicial; pend.forEach((l) => { l.s = s += l.ef; }); }
    const linha = (l) => { const k = l.grupo ? { icone: 'credit-card', cor: cartao(l.cartao_id)?.cor || '#7A8699' } : l.tipo === 'transferencia' ? { icone: l.especie === 'acerto' ? 'handshake' : 'arrows-left-right', cor: '#2B59C3' } : categoria(l.categoria_id) || { icone: 'tag', cor: '#7A8699' }; return html`<button type="button" class="item mov" data-mov="${l.id}">${disco(k.icone, k.cor, 'p')}<span class="meio"><b>${l.grupo ? `Fatura ${cartao(l.cartao_id)?.nome}` : l.descricao}</b><span class="sub"><span class="fixo">${curta(l.ref)}</span>${!cid && r.contas.length > 1 && html`<span>${conta(l.conta_id)?.nome}</span>`}</span></span><span class="fim">${comSinal(l.ef)}<small class="n ${l.s < 0 && 'despesa'}">${num(l.s)}</small></span></button>`; };
    const lista = [...pagos].reverse(), corte = 25;

    por($('.rolagem', f.el), html`<div class="forma" style="gap:20px">
      <div class="linha-saldo"><label class="campo"><span class="so-leitor">Conta</span><select data-conta-saldo>${opcao(0, 'Todas as contas', !cid, { ic: 'stack', cor: '#00A96B' })}${VJ.e.contas.filter((c) => !c.arquivada || c.id === cid).map((c) => opcao(c.id, c.nome, c.id === cid, { ...caraConta(c), din: c.saldo }))}</select></label>
        <div class="mes"><button type="button" class="redondo" data-anda="-1" aria-label="Mês anterior">${ic('caret-left')}</button><b>${nomeMes(m)}</b><button type="button" class="redondo" data-anda="1" aria-label="Próximo mês">${ic('caret-right')}</button></div></div>
      ${ng && html`<section class="por-que"><div class="cab-por">${ic('warning-circle')}<span><b>${ng.quando ? html`${ng.previsto ? 'Vai ficar negativo' : 'Ficou negativo'} em ${curta(ng.quando)}` : 'Já começou negativo'}</b><small>${ng.quando ? html`De ${din(ng.antes)} para ${din(ng.depois)}` : html`Abertura de ${din(ng.abertura)}`}</small></span></div>
        ${ng.itens.map((l) => html`<button type="button" class="item" data-mov="${l.id}">${disco(...((c) => l.tipo === 'transferencia' ? ['arrows-left-right', '#2B59C3'] : [c?.icone || 'tag', c?.cor || '#7A8699'])(categoria(l.categoria_id)), 'p')}<span class="meio"><b>${l.descricao}</b>${l.cartao_id && html`<span class="sub"><span>Fatura ${cartao(l.cartao_id)?.nome}</span></span>`}</span><span class="fim">${comSinal(-l.valor)}</span></button>`)}
        ${(ng.abertura < 0 ? r.aberturas.filter((a) => a.valor < 0) : []).map((a) => html`<div class="item">${disco('wallet', conta(a.id)?.cor || '#64748B', 'p')}<span class="meio"><b>${conta(a.id)?.nome}</b><span class="sub"><span>Abertura <span class="n">${num(a.valor)}</span></span></span></span>${conta(a.id) && !conta(a.id).espelho && html`<button type="button" class="bt leve curto" data-acertar="${a.id}">Acertar</button>`}</div>`)}</section>`}
      <div class="papel escada">
        ${(r.abertura !== 0 || (!meses.length && !aj.length)) && passo('Abertura', r.abertura)}
        ${ajResto !== 0 && passo('Outros ajustes', ajResto)}${[...aj].reverse().map((a) => passo(ORIGEM_AJ[a.origem] || 'Ajuste', a.depois - a.antes, { cl: 'ajuste', sub: html`${curta(a.quando.slice(0, 10))}${a.nome && `, ${a.nome.split(' ')[0]}`}${!cid && r.contas.length > 1 && `, ${conta(a.conta_id)?.nome || ''}`}: de <span class="n">${num(a.antes)}</span> para <span class="n">${num(a.depois)}</span>` }))}
        ${longe !== 0 && passo('Meses anteriores', longe)}${perto.map(([k, v]) => passo(nomeMes(k), v, { mes: k }))}
        ${r.futuro && aberto.map(([k, v]) => passo(`Pendente de ${mesRotulo(k)}`, v, { mes: k }))}
        ${total('Inicial', r.inicial)}
        ${mv.rec !== 0 && passo('Receitas', mv.rec)}${mv.des !== 0 && passo('Despesas', mv.des)}${mv.tra !== 0 && passo('Transferências', mv.tra)}
        ${!r.futuro && total('Saldo', r.saldo)}
        ${!r.futuro && aberto.length > 0 && passo('Atrasados', aberto.reduce((x, [, v]) => x + v, 0))}${mv.rec_p !== 0 && passo('A receber', mv.rec_p)}${mv.des_p !== 0 && passo('A pagar', mv.des_p)}${mv.tra_p !== 0 && passo('Transferências a fazer', mv.tra_p)}
        ${(r.futuro || r.previsto !== r.saldo) && total('Previsto', r.previsto)}</div>
      ${pend.length > 0 && html`<section class="bloco"><header><h2>Pendentes</h2></header><div class="papel">${pend.map(linha)}</div></section>`}
      ${lista.length > 0 && html`<section class="bloco"><header><h2>Movimentos</h2>${lista.length > corte && !todos && html`<button type="button" class="bt texto" data-todos>Ver ${lista.length}</button>`}</header><div class="papel">${(todos ? lista : lista.slice(0, corte)).map(linha)}</div></section>`}</div>`);
    f.linhas = [...pagos, ...pend, ...(ng?.itens || [])];
  };
  ver();
  const ir = async (novo) => { m = novo; todos = false; await refazer(); f.el.querySelector('.rolagem').scrollTop = 0; };
  addEventListener('vj-mudou', refazer);
  f.el.addEventListener('change', (e) => { if (e.target.matches('[data-conta-saldo]')) { cid = Number(e.target.value); ir(m); } });
  f.el.addEventListener('click', (e) => {
    const x = (q) => e.target.closest(q), mv = x('[data-mov]'), a = x('[data-anda]'), k = x('[data-mes-saldo]'), c = x('[data-acertar]');
    if (a) ir(somaMes(m, Number(a.dataset.anda)));
    else if (k) ir(k.dataset.mesSaldo);
    else if (c) editarConta(conta(Number(c.dataset.acertar)));
    else if (x('[data-editar]')) editarConta(conta(cid));
    else if (x('[data-todos]')) { todos = true; ver(); }
    else if (mv) {
      const l = f.linhas.find((y) => String(y.id) === mv.dataset.mov);
      if (l.grupo) f.fechar().then(() => { location.hash = `#/cartoes/${l.cartao_id}/${l.fatura}`; });
      else if (l.especie === 'acerto') f.fechar().then(() => { location.hash = '#/dois'; });
      else abrirLancamento(l);
    }
  });
  return f;
}
/** Ficou negativo agora: a conta aparece na mesma mensagem, com o caminho para entender. */
function avisarComSaldo(msg, op = {}) {
  const c = VJ.negativou;
  VJ.negativou = null;
  if (!c) return avisar(msg, op);
  avisar(html`${msg}<small>${c.nome} ficou em ${din(c.saldo)}</small>`, { acao: 'Ver', aoTocar: () => abrirSaldo({ conta_id: c.id, mes: mesDe(hoje()) }), tempo: 8000, ...op });
}
document.addEventListener('click', (e) => { if (e.target.closest('.trio [data-saldo]')) abrirSaldo({ mes: VJ.mes }); });
