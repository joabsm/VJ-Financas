'use strict';
/* A dois: quem pagou, a parte de cada um e o acerto. */
const NOME_REGRA = { renda: 'Pela renda', meio: 'Meio a meio', pct: 'Porcentagem' };
const dupla = () => VJ.e.perfis.find((p) => p.tipo === 'conjunto' && p.membros.length === 2);
/** As duas pessoas, quando o perfil aberto é o dos dois. */
const osDois = () => { const p = perfilAtual(); return p.tipo === 'conjunto' && p.membros.length === 2 ? p.membros : null; };
const primeiro = (p) => p.nome.trim().split(/\s+/)[0];
/** Duas cores que não se confundem, mesmo que as duas pessoas usem a mesma. */
const coresDois = () => { const [a, b] = osDois(); return [a.cor, b.cor.toLowerCase() === a.cor.toLowerCase() ? '#E8912B' : b.cor]; };
/** Quem pagou: o que foi escolhido, o dono da conta, o dono do cartão, quem marcou como pago ou quem lançou. 0 = os dois. */
function pagador(l) {
  const p = l.pagou_id ?? conta(l.conta_id)?.dono_id ?? (l.cartao_id ? cartao(l.cartao_id)?.dono_id : null) ?? l.pago_por ?? l.criado_por;
  return perfilAtual().membros.some((m) => m.id === p) ? p : 0;
}
/** Foto pequena na lista: quem pagou a despesa ou quem lançou o resto. */
function quemDe(l) {
  const ms = perfilAtual().membros;
  if (ms.length < 2) return '';
  const id = l.tipo === 'despesa' && VJ.e.divisao ? pagador(l) : l.criado_por, m = ms.find((x) => x.id === id);
  return m ? pessoa(m) : id === 0 ? html`<span class="pessoas">${ms.map((x) => pessoa(x))}</span>` : '';
}
const donoDe = (c) => { const ms = osDois(); return !ms || c.dono_id == null ? '' : c.dono_id ? pessoa(ms.find((m) => m.id === c.dono_id) || ms[0]) : html`<span class="pessoas">${ms.map((x) => pessoa(x))}</span>`; };
const campoDono = (v) => osDois() && html`<label class="campo"><span>De quem é</span><select name="dono"><option value="">De quem usar</option>${osDois().map((m) => html`<option value="${m.id}" ${v === m.id && new Trecho('selected')}>${primeiro(m)}</option>`)}<option value="0" ${v === 0 && new Trecho('selected')}>Nós dois</option></select></label>`;

/* ---------- barra das partes: mostra a divisão e, quando é livre, vira o controle ---------- */
const barraPartes = () => { const [a, b] = osDois(), [ca, cb] = coresDois(); return html`<div class="partes" style="--ca:${ca};--cb:${cb}"><div class="p-lado">${pessoa(a)}<span><b class="pa"></b><span class="n va"></span></span></div><div class="p-lado fim">${pessoa(b)}<span><b class="pb"></b><span class="n vb"></span></span></div><input type="range" name="parte_a" min="0" max="100" aria-label="Parte de ${primeiro(a)}"></div>`; };
function ligarPartes(el, ao) {
  const r = $('input', el);
  let tecla = false;
  r.addEventListener('keydown', () => { tecla = true; });
  r.addEventListener('pointerdown', () => { tecla = false; });
  r.addEventListener('input', () => {
    let v = Number(r.value);
    if (!tecla) { const c = Math.round(v / 5) * 5; if (Math.abs(v - c) < 2) v = r.value = c; }
    ao(v / 100);
  });
  /** f = parte da primeira pessoa, de 0 a 1. */
  return (f, valor, livre) => {
    const pc = Math.round(f * 100), va = Math.round(Math.abs(valor || 0) * f), vb = Math.abs(valor || 0) - va;
    el.style.setProperty('--f', f);
    el.classList.toggle('livre', !!livre);
    r.disabled = !livre;
    if (Number(r.value) !== pc) r.value = pc;
    r.setAttribute('aria-valuetext', `${pc}%`);
    $('.pa', el).textContent = pc + '%'; $('.pb', el).textContent = 100 - pc + '%';
    $('.va', el).textContent = valor ? num(va) : ''; $('.vb', el).textContent = valor ? num(vb) : '';
  };
}

/** Quem pagou e como divide. auto() diz quem paga quando ninguém escolhe. Devolve { ler, ver }. */
function montarDividir(el, l, { valor, auto, g = VJ.e.divisao }) {
  const ms = osDois(), [a, b] = ms;
  const v = { pagou: l.pagou_id ?? null, parte: l.divide === 'pct' ? (l.parte_id === a.id ? l.parte : 10000 - l.parte) / 10000 : g.parte };
  const jeito = l.divide === 'pct' ? (v.parte === 1 ? 'a' : v.parte === 0 ? 'b' : 'pct') : l.divide || '';
  const pc = (f) => `${Math.round(f * 100)}/${100 - Math.round(f * 100)}`;
  const nomes = [['', g.modo === 'renda' ? `Pela renda, ${pc(g.parte)}` : g.modo === 'pct' ? `Combinado, ${pc(g.parte)}` : 'Meio a meio'],
    g.modo !== 'renda' && (g.renda !== null || jeito === 'renda') && ['renda', `Pela renda, ${pc(g.renda ?? .5)}`], g.modo !== 'meio' && ['meio', 'Meio a meio'],
    ['a', `Só de ${primeiro(a)}`], ['b', `Só de ${primeiro(b)}`], ['pct', 'Escolher a porcentagem'], ['nao', 'Fora da divisão']].filter(Boolean);
  const sel = jeito === g.modo ? '' : jeito;
  por(el, html`<div><span class="rotulo">Quem pagou</span><div class="pagadores" role="group" aria-label="Quem pagou">${ms.map((m) => html`<button type="button" data-p="${m.id}">${pessoa(m)}<span>${primeiro(m)}</span></button>`)}<button type="button" data-p="0"><span class="pessoas">${pessoa(a)}${pessoa(b)}</span><span>Nós dois</span></button></div></div>
    <div class="abre sem-topo"><div><label class="campo"><span>Divisão</span><select name="divide">${nomes.map(([k, n]) => html`<option value="${k}" ${k === sel && new Trecho('selected')}>${n}</option>`)}</select></label><div class="abre so-partes"><div>${barraPartes()}</div></div></div></div>`);
  const s = $('select', el), verPartes = ligarPartes($('.partes', el), (f) => { v.parte = f; ver(); });
  const fracao = () => ({ '': g.parte, renda: g.renda ?? .5, meio: .5, a: 1, b: 0, pct: v.parte })[s.value] ?? .5;
  const ver = () => {
    const q = v.pagou ?? auto();
    $$('[data-p]', el).forEach((x) => x.setAttribute('aria-pressed', Number(x.dataset.p) === q));
    $('.abre', el).classList.toggle('on', q !== 0);
    $('.so-partes', el).classList.toggle('on', s.value !== 'nao');
    verPartes(fracao(), valor(), s.value === 'pct');
  };
  s.addEventListener('change', () => { if (s.value === 'pct' && (v.parte === 0 || v.parte === 1)) v.parte = .5; ver(); });
  $('.pagadores', el).addEventListener('click', (e) => {
    const x = e.target.closest('[data-p]');
    if (!x) return;
    const q = Number(x.dataset.p);
    v.pagou = q === auto() ? null : q;
    ver();
    if (!calmo) gsap.fromTo(x.firstElementChild, { scale: .8 }, { scale: 1, duration: .5, ease: 'elastic.out(1.1,.45)', clearProps: 'transform' });
  });
  ver();
  return { ver, ler: () => { const k = s.value, pct = k === 'a' || k === 'b' || k === 'pct'; return { pagou: v.pagou, divide: pct ? 'pct' : k, parte_id: pct ? a.id : null, parte: pct ? Math.round(fracao() * 10000) : null }; } };
}

/* ---------- página ---------- */
let doisAberto = null, listaInteira = false;
TELAS.dois = async (el, _, mudou) => {
  const d = dupla();
  if (!d) { location.hash = '#/'; return; }
  if (VJ.e.perfil !== d.id) { try { entrarPerfil(await pedir('perfil_trocar', { id: d.id })); } catch (e) { falhou(e); } return; }
  if (mudou || !$('.hero-dois', el)) { doisAberto = null; listaInteira = false; por(el, html`<section class="hero hero-dois">${topo1()}<div class="cena"></div></section><div class="pagina duas" id="corpo-dois"></div>`); }
  const eu = ++pedidoAtual, chave = 'dois' + VJ.mes;
  let r = VJ.cache[chave];
  if (!r) {
    try { r = VJ.cache[chave] = await pedir('dois', { mes: VJ.mes }); } catch (e) { if (eu === pedidoAtual) falhou(e); return; }
    if (eu !== pedidoAtual || VJ.tela !== 'dois') return;
  }
  cenaDois($('.cena', el), r);
  r.regra ? corpoDois($('#corpo-dois', el), r) : comecarDois($('#corpo-dois', el));
  doisAberto = r;
};
/** O topo: de quem para quem, e quanto. */
function cenaDois(el, r) {
  const [a, b] = osDois(), s = r.regra ? r.saldo : 0, [de, para] = s > 0 ? [b, a] : [a, b], atual = VJ.mes === mesDe(hoje());
  const estado = !r.regra ? 'novo' : s ? `${de.id}` : 'certo', mudou = el.dataset.estado !== estado;
  if (mudou) {
    el.dataset.estado = estado;
    por(el, html`<div class="ponte ${!s && 'junta'}"><span class="p-de">${pessoa(de, 'g')}</span>${s ? html`<svg viewBox="0 0 200 64" aria-hidden="true"><path class="arco" d="M6 54Q100-24 192 48"/><path class="seta-arco" d="M176 45l17 4 3-17"/></svg>` : ''}<span class="p-para">${pessoa(para, 'g')}</span>${estado === 'certo' && html`<span class="ok">${ic('check')}</span>`}</div>
      ${s ? html`<div class="deve">${contador(0, 'v-deve')}</div><p>${primeiro(de)} paga a ${primeiro(para)}</p>` : html`<p class="grande">${r.regra ? 'Tudo certo entre vocês' : 'Como vocês dividem?'}</p>`}<div class="acao-dois"></div>`);
    if (!calmo) {
      if (s) {
        const arco = $('.arco', el), n = arco.getTotalLength();
        gsap.fromTo(arco, { strokeDasharray: n, strokeDashoffset: n }, { strokeDashoffset: 0, duration: .7, ease: 'power2.inOut', onComplete: () => { arco.removeAttribute('style'); arco.classList.add('corre'); } });
        gsap.from($('.seta-arco', el), { opacity: 0, duration: .25, delay: .6 });
      } else if (estado === 'certo') {
        gsap.from($('.p-de', el), { x: -70, duration: .7, ease: 'back.out(1.5)', clearProps: 'transform' });
        gsap.from($('.p-para', el), { x: 70, duration: .7, ease: 'back.out(1.5)', clearProps: 'transform' });
        gsap.from($('.ok', el), { scale: 0, duration: .5, delay: .4, ease: 'back.out(2.4)', clearProps: 'transform' });
      }
    } else $('.arco', el)?.classList.add('corre');
  }
  if (s) correr($('.v-deve', el), Math.abs(s), .8);
  por($('.acao-dois', el), s && atual ? html`<button type="button" class="bt" data-acertar>${ic('handshake')}Acertar</button>` : '');
  el.onclick = (e) => { if (e.target.closest('[data-acertar]')) acertar(r); };
}
function comecarDois(el) {
  por(el, html`<form class="forma papel pad come-dois" autocomplete="off"></form>`);
  montarRegra($('form', el), null, { modo: 'renda', renda: {}, parte: .5, renda_parte: .5 }, true);
}
function corpoDois(el, r) {
  const ms = osDois(), [a, b] = ms, cores = coresDois(), s = r.saldo, sinal = Math.sign(s || r.do_mes || r.antes) || 1;
  const de = sinal > 0 ? b : a, para = sinal > 0 ? a : b, max = Math.max(1, ...ms.flatMap((m) => [r.pagou[m.id], r.parte[m.id]])), tot = r.pagou[a.id] + r.pagou[b.id];
  const f = r.regra.parte, cd = s + r.pendente, some = (v) => html`<span class="n ${v * sinal < 0 ? 'receita' : ''}">${v * sinal < 0 ? '−' : '+'}${num(Math.abs(v))}</span>`;
  const l = r.lista, corte = 10, ve = listaInteira ? l : l.slice(0, corte);
  por(el, html`<div class="folga">
    <section class="bloco"><header><h2>${NOME_REGRA[r.regra.modo]}</h2><button type="button" class="bt texto" data-regra>${ic('gear-six')}Mudar</button></header>
      <div class="papel quadro-dois">${ms.map((m, i) => html`<div class="um"><div class="cab-um">${pessoa(m)}<b>${primeiro(m)}</b><span class="selo">${Math.round((i ? 1 - f : f) * 100)}%</span></div>
        <div class="medidas"><span>Pagou</span><i style="--c:${cores[i]}"><u style="width:${Math.max(0, r.pagou[m.id]) / max * 100}%"></u></i>${din(r.pagou[m.id])}<span>Parte</span><i style="--c:var(--cinza)"><u style="width:${Math.max(0, r.parte[m.id]) / max * 100}%"></u></i>${din(r.parte[m.id])}</div></div>`)}
        ${(r.junto !== 0 || r.fora !== 0) && html`<div class="outros">${r.junto !== 0 && html`<div><span>Pago pelos dois</span>${din(r.junto)}</div>`}${r.fora !== 0 && html`<div><span>Fora da divisão</span>${din(r.fora)}</div>`}</div>`}</div></section>
    ${l.length > 0 && html`<section class="bloco"><header><h2>Despesas</h2>${l.length > corte && html`<button type="button" class="bt texto" data-todas>${listaInteira ? 'Ver menos' : `Ver ${l.length}`}</button>`}</header><div class="papel lista-dois">${ve.map((x) => linhaDois(x, r))}</div></section>`}
    ${!l.length && html`<section class="papel vazio">${marca()}<span>${VJ.mes < r.desde ? `A divisão começa em ${nomeMes(r.desde).toLowerCase()}` : `Nenhuma despesa em ${nomeMes(VJ.mes).toLowerCase()}`}</span>${VJ.mes >= r.desde && html`<button type="button" class="bt cheio" data-lancar>${ic('plus')}Lançar</button>`}</section>`}</div>
  <div class="folga">
    ${(r.antes !== 0 || r.do_mes !== 0 || r.acertos_mes !== 0 || r.pendente !== 0) && html`<section class="bloco"><header><h2>${s ? `${primeiro(de)} deve a ${primeiro(para)}` : nomeMes(VJ.mes)}</h2></header><div class="papel soma-dois">
      ${r.antes !== 0 && html`<div><span>Meses anteriores</span>${some(r.antes)}</div>`}${r.do_mes !== 0 && html`<div><span>${nomeMes(VJ.mes)}</span>${some(r.do_mes)}</div>`}${r.acertos_mes !== 0 && html`<div><span>Acertos</span>${some(r.acertos_mes)}</div>`}
      <div class="total"><span>${VJ.mes < mesDe(hoje()) ? `Fim de ${nomeMes(VJ.mes).toLowerCase()}` : 'Agora'}</span>${din(Math.abs(s))}</div>
      ${r.pendente !== 0 && html`<div class="com-pend"><span>${!cd || Math.sign(cd) === sinal ? 'Quando pagar os pendentes' : `Quando pagar os pendentes, ${primeiro(cd > 0 ? b : a)} deve`}</span>${din(Math.abs(cd))}</div>`}</div></section>`}
    <a class="papel item" href="#/fechamento">${disco('calendar-check', '#00A96B')}<span class="meio"><b>Fechamento de ${mesRotulo(VJ.mes)}</b></span>${ic('caret-right')}</a>
    ${r.acertos.length > 0 && html`<section class="bloco"><header><h2>Acertos</h2></header><div class="papel">${r.acertos.map((x) => { const p = ms.find((m) => m.id === x.de_id), q = ms.find((m) => m.id === x.para_id); return html`<button type="button" class="item" data-acerto="${x.id}"><span class="pessoas">${pessoa(p)}${pessoa(q)}</span><span class="meio"><b>${primeiro(p)} pagou a ${primeiro(q)}</b><span class="sub"><span class="fixo">${curta(x.data)}</span>${x.lancamento_id !== null && html`<span class="selo">${ic('arrows-left-right')}Contas</span>`}</span></span><span class="fim">${din(x.valor)}</span></button>`; })}</div></section>`}</div>`);
  if (!calmo && doisAberto?.mes !== r.mes) gsap.from($$('.medidas u', el), { scaleX: 0, transformOrigin: 'left', duration: .7, stagger: .05, ease: 'power3.out', clearProps: 'transform' });
  el.onclick = async (e) => {
    const i = e.target.closest('[data-l]'), x = e.target.closest('[data-acerto]');
    if (e.target.closest('[data-regra]')) abrirRegra(r);
    else if (e.target.closest('[data-todas]')) { listaInteira = !listaInteira; corpoDois(el, r); }
    else if (i) abrirDivisao(l.find((y) => String(y.id) === i.dataset.l), r);
    else if (x) {
      const ac = r.acertos.find((y) => String(y.id) === x.dataset.acerto);
      if (await perguntar(`Acerto de ${curta(ac.data)}`, [{ nome: 'Desfazer', valor: 1, cl: 'leve perigo' }])) mudar('dois_acerto_apagar', { id: ac.id }).then(() => avisar('Acerto desfeito')).catch(falhou);
    }
  };
}
function linhaDois(l, r) {
  const ms = osDois(), cores = coresDois(), c = l.especie ? { icone: 'credit-card', cor: '#7A8699' } : categoria(l.categoria_id), q = ms.find((m) => m.id === l.pagador);
  return html`<div class="item ${!l.pago && 'falta-pagar'}" data-l="${l.id}"><span class="com-quem">${disco(c?.icone || 'tag', c?.cor || '#7A8699')}${q ? pessoa(q) : html`<span class="pessoas">${ms.map((m) => pessoa(m))}</span>`}</span>
    <span class="meio"><b>${l.descricao}</b><span class="sub"><span class="fixo">${curta(l.ref)}</span>${!l.pago && html`<span class="selo">${ic('clock')}<span>Pendente</span></span>`}${l.a === null ? html`<span class="selo">Fora</span>` : l.divide && html`<span class="selo pc">${l.valor ? Math.round(l.a / l.valor * 100) : 0}/${l.valor ? 100 - Math.round(l.a / l.valor * 100) : 0}</span>`}</span></span>
    <span class="fim">${l.valor < 0 ? html`<span class="n receita"><span class="rs">R$</span>+${num(-l.valor)}</span>` : din(l.valor)}${l.a !== null && l.pagador !== 0 && html`<small class="cotas"><span class="n" style="--c:${cores[0]}">${num(l.a)}</span><span class="n" style="--c:${cores[1]}">${num(l.b)}</span></small>`}</span><button type="button" class="abrir" aria-label="Divisão de ${l.descricao}"></button></div>`;
}

/* ---------- folhas ---------- */
/** Troca rápida de quem pagou e da divisão de uma despesa. */
function abrirDivisao(l, r) {
  const g = { modo: r.regra.modo, parte: r.regra.parte, renda: Object.values(r.regra.renda || {}).some((x) => x > 0) ? r.regra.renda_parte : null };
  const f = folha(l.descricao, html`<form class="forma"><div class="total-grupo">${din(Math.abs(l.valor))}<small>${curta(l.ref)}</small></div><div class="forma dividir"></div><div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`,
    { classe: 'pequena', botao: !l.especie && html`<button type="button" class="redondo" data-lanc aria-label="Abrir lançamento">${ic('pencil-simple')}</button>` });
  const d = montarDividir($('.dividir', f.el), l, { valor: () => l.valor, g, auto: () => pagador({ ...l, pagou_id: null }) });
  $('[data-lanc]', f.el)?.addEventListener('click', async () => { await f.fechar(); lancar(l); });
  ligarForma($('form', f.el), async () => {
    const escopo = l.repeticao ? await perguntar('Aplicar em', ESCOPOS) : 'este';
    if (!escopo) return;
    await mudar('dois_item', { id: l.id, escopo, ...d.ler() });
    await f.fechar(); avisar('Salvo');
  });
}
function acertar(r) {
  const s = r.agora, [a, b] = osDois(), [de, para] = s > 0 ? [b, a] : [a, b], cs = contasLivres();
  const daPessoa = (p) => cs.find((c) => c.dono_id === p.id), c1 = daPessoa(de), c2 = daPessoa(para), pode = cs.length > 1;
  const f = folha('Acertar', html`<form class="forma" autocomplete="off"><div class="quem-acerta">${pessoa(de)}<b>${primeiro(de)}</b>${ic('arrow-right')}${pessoa(para)}<b>${primeiro(para)}</b></div>
    <div class="valorzao" style="--cor:var(--tinta)"><span>R$</span><input name="valor" inputmode="numeric" aria-label="Valor" data-solto="1" value="${num(Math.abs(s))}"></div>
    ${campo('data', 'Data', { tipo: 'date', valor: hoje(), required: true, min: r.desde + '-01', max: hoje() })}
    ${pode && html`<div><label class="marcar"><span>Mover entre contas</span><input type="checkbox" class="chave" name="mover" ${c1 && c2 && new Trecho('checked')}></label>
      <div class="abre"><div><div class="dupla"><label class="campo"><span>De</span><select name="conta_de">${opcoesConta(c1?.id)}</select></label><label class="campo"><span>Para</span><select name="conta_para">${opcoesConta(c2?.id || cs.find((c) => c.id !== (c1 || cs[0]).id).id)}</select></label></div></div></div></div>`}
    <div class="pe"><button class="bt cheio largo" type="submit">Acertar</button></div></form>`, { classe: 'pequena' });
  const forma = $('form', f.el), m = forma.elements.mover, ver = () => $('.abre', forma)?.classList.toggle('on', m.checked);
  ligarDinheiro(forma.elements.valor);
  m?.addEventListener('change', ver); if (m) ver();
  ligarForma(forma, async (d) => {
    await mudar('dois_acertar', { ...d, valor: Math.abs(lerDin(d.valor)) });
    await f.fechar(); avisar('Acerto salvo');
  });
}
function abrirRegra(r) {
  const f = folha('Divisão', html`<form class="forma" autocomplete="off"></form>`);
  montarRegra($('form', f.el), f, r.regra, false, r);
}
/** Formulário da regra: na primeira vez aparece na própria página. */
function montarRegra(forma, f, g, nova, r) {
  const [a, b] = osDois(), v = { modo: g.modo, parte: g.modo === 'pct' ? g.parte : .5, mes: VJ.mes > mesDe(hoje()) || (r && VJ.mes < r.desde) ? mesDe(hoje()) : VJ.mes, desde: r?.desde || mesDe(hoje()) };
  if (g.pct) v.parte = (g.pct[a.id] ?? 5000) / 10000;
  por(forma, html`${seg('modo', Object.entries(NOME_REGRA), v.modo)}
    <div class="abre sem-topo so-renda"><div><div class="dupla">${[a, b].map((m) => html`<label class="campo"><span>Renda de ${primeiro(m)}</span><input name="renda_${m.id}" inputmode="numeric" placeholder="0,00" value="${g.renda?.[m.id] ? num(g.renda[m.id]) : ''}"></label>`)}</div></div></div>
    ${barraPartes()}
    <div class="${!nova && 'dupla'}">${!nova && html`<div class="campo"><span>Vale a partir de</span><button type="button" class="escolha so-texto" data-mm="mes"></button></div>`}<div class="campo"><span>Contar desde</span><button type="button" class="escolha so-texto" data-mm="desde"></button></div></div>
    ${r?.regras.length > 1 && html`<div><span class="rotulo">Mudanças</span><div class="papel regras">${r.regras.map((x) => html`<div class="item"><span class="meio"><b>${NOME_REGRA[x.modo]}${x.modo !== 'meio' && html`, ${Math.round(x.parte * 100)}/${100 - Math.round(x.parte * 100)}`}</b><span class="sub"><span>Desde ${nomeMes(x.mes).toLowerCase()}</span></span></span><button type="button" class="redondo despesa" data-tira="${x.mes}" aria-label="Apagar">${ic('trash')}</button></div>`)}</div></div>`}
    <div class="${!nova && 'pe'}"><button class="bt cheio largo" type="submit">${nova ? 'Começar' : 'Salvar'}</button></div>`);
  const el = forma.elements, ra = el['renda_' + a.id], rb = el['renda_' + b.id], verPartes = ligarPartes($('.partes', forma), (x) => { v.parte = x; ver(); });
  const ver = () => {
    const x = Math.abs(lerDin(ra.value)), y = Math.abs(lerDin(rb.value));
    $('.so-renda', forma).classList.toggle('on', v.modo === 'renda');
    verPartes(v.modo === 'renda' ? (x + y ? x / (x + y) : .5) : v.modo === 'meio' ? .5 : v.parte, 0, v.modo === 'pct');
    $$('[data-mm]', forma).forEach((q) => por(q, html`<span>${nomeMes(v[q.dataset.mm])}</span>`));
  };
  ligarSeg($('.seg', forma), (m) => { v.modo = m; ver(); });
  [ra, rb].forEach((i) => ligarDinheiro(i, { ao: ver }));
  forma.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-mm]'), t = e.target.closest('[data-tira]');
    if (m) pegarMes(v[m.dataset.mm], (x) => { v[m.dataset.mm] = x; ver(); });
    if (t && await perguntar(`Apagar a mudança de ${nomeMes(t.dataset.tira).toLowerCase()}?`, [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }])) mudar('dois_regra_apagar', { mes: t.dataset.tira }).then(() => f.fechar()).then(() => avisar('Mudança apagada')).catch(falhou);
  });
  ver();
  ligarForma(forma, async () => {
    await mudar('dois_regra', { modo: v.modo, renda: { [a.id]: Math.abs(lerDin(ra.value)), [b.id]: Math.abs(lerDin(rb.value)) }, pct: Math.round(v.parte * 10000), mes: v.mes, desde: v.desde });
    await f?.fechar(); avisar('Salvo');
  });
}
/** Linha do Resumo: quem deve a quem agora. */
function resumoDois(r) {
  const ms = osDois();
  if (!ms || r.mes !== mesDe(hoje())) return '';
  const s = r.dois, [de, para] = s > 0 ? [ms[1], ms[0]] : ms;
  return html`<section class="bloco"><header><h2>A dois</h2></header><button type="button" class="papel item" data-ir-para="dois"><span class="pessoas">${pessoa(de)}${pessoa(para)}</span><span class="meio"><b>${s === null ? 'Dividir as despesas' : s ? `${primeiro(de)} paga a ${primeiro(para)}` : 'Tudo certo'}</b></span>${s ? html`<span class="fim">${din(Math.abs(s))}</span>` : ''}${ic('caret-right')}</button></section>`;
}
