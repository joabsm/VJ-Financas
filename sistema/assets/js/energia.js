'use strict';
/* Energia: leituras do relógio, talões, tarifas, horas de mais consumo e a conta que vem. Só acompanhamento: nada vira lançamento.
   Leitura e consumo andam em Wh; o preço do kWh, em milionésimos de real. */
const luz = { medidor: 0, volta: 0, perfil: 0, dia: 'kwh', mes: 'kwh', r: null };
const numWh = (w, casas = Math.abs(w) >= 100000 ? 0 : 1) => (w / 1000).toLocaleString('pt-BR', { maximumFractionDigits: casas });
const kwh = (w, cl = '') => html`<span class="n livre ${cl}">${numWh(w)}<span class="un">kWh</span></span>`;
const precoKwh = (m) => (m / 1e6).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
/** "1.234,5" vira número; vazio vira null. */
const lerNum = (s) => { const t = String(s ?? '').trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); return t === '' || !Number.isFinite(Number(t)) ? null : Number(t); };
const lerWh = (s) => { const n = lerNum(s); return n === null ? null : Math.round(n * 1000); };
const BANDEIRA = { verde: ['Verde', '#00A96B'], amarela: ['Amarela', '#D9A21B'], vermelha1: ['Vermelha 1', '#D6453F'], vermelha2: ['Vermelha 2', '#A3202B'] };
const bandeirinha = (c) => html`<span class="flamula" style="--c:${BANDEIRA[c][1]}">${ic('flag-cheio')}</span>`;
const LIGACAO = [[30, 'Monofásica'], [50, 'Bifásica'], [100, 'Trifásica']];
const EMPRESAS_LUZ = ['Equatorial', 'Neoenergia', 'Enel', 'Energisa', 'CPFL', 'Cemig', 'Copel', 'Celesc', 'Light', 'EDP', 'Amazonas Energia', 'Roraima Energia'];
const PARTES_DIA = [['Madrugada', 'moon-stars', '0h às 6h'], ['Manhã', 'sun-horizon', '6h às 12h'], ['Tarde', 'sun', '12h às 18h'], ['Noite', 'moon', '18h às 24h']];
const chaveLuz = () => `luz${luz.medidor}/${luz.volta}`;
const relogioDe = (wh) => Math.floor(wh / 1000).toLocaleString('pt-BR') + (wh % 1000 ? ',' + String(wh % 1000).padStart(3, '0').replace(/0+$/, '') : '');

/* ---------- mostrador: os números do relógio, como na parede ---------- */
/** herda: quantos algarismos da frente vieram da leitura anterior. */
function mostrador(wh, { herda = 0, casas = '', cl = '' } = {}) {
  const t = wh === null ? '-----' : String(Math.floor(wh / 1000)).padStart(5, '0');
  return html`<span class="mostrador ${cl}" role="img" aria-label="${wh === null ? 'Sem leitura' : relogioDe(wh) + ' kWh'}" data-n="${t}">${[...t].map((d, i) => html`<i class="${i < herda && 'herda'} ${wh === null && 'nada'}"><b>${d}</b></i>`)}${casas !== '' && html`<i class="casa"><b>${casas || new Trecho('&nbsp;')}</b></i>`}</span>`;
}
/** Os algarismos giram até a leitura nova, como no relógio. */
function girar(el, de) {
  if (calmo || !de || de === el.dataset.n || de.length !== el.dataset.n.length || de[0] === '-') return;
  $$('i:not(.casa)', el).forEach((c, i) => {
    const a = Number(de[i]), b = Number(el.dataset.n[i]);
    if (a === b) return;
    const n = (b - a + 10) % 10, tira = document.createElement('span');
    tira.className = 'tira-m';
    por(tira, Array.from({ length: n + 1 }, (_, k) => html`<b>${(a + k) % 10}</b>`));
    c.replaceChildren(tira);
    gsap.fromTo(tira, { yPercent: 0 }, { yPercent: -100 * n / (n + 1), duration: .5 + n * .09, delay: .15 + (el.dataset.n.length - i) * .04, ease: 'power3.inOut', onComplete: () => por(c, html`<b>${b}</b>`) });
  });
}

/* ---------- gráficos ---------- */
const eixoLuz = (m, Y, esq, L, f, cl) => m.map((v) => html`<path d="M${esq} ${Y(v).toFixed(1)}H${L - 14}" stroke="${v === 0 ? 'var(--tinta2)' : 'var(--traco)'}" ${v === 0 && new Trecho('stroke-opacity=".6"')}/><text class="${cl}" x="${esq - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${f(v)}</text>`);
const margemLuz = (m, f) => { regua.font = '500 12.5px Figtree'; return Math.ceil(Math.max(...m.map((v) => regua.measureText(f(v)).width))) + 22; };
/** Rótulo do eixo em kWh: os valores entram em centésimos. */
const eixoKwh = (v) => (v / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
/** Colunas. itens: { v, claro, forte, rotulo }. v em centésimos de kWh ou centavos. */
function graficoColunas(el, itens, { alto = 206, f = eixoKwh, cl = 'livre', titulo, dica, media, largura = 24, aoTocar }) {
  const marcas = marcasEixo(0, Math.max(1, ...itens.map((x) => x.v || 0))), n = itens.length;
  quadroGrafico(el, alto, (svg, L, A, entra) => {
    const esq = margemLuz(marcas, f), topo = 16, pe = A - 30, hi = marcas.at(-1), Y = (v) => pe - v / hi * (pe - topo), passo = (L - 14 - esq) / n, b = Math.min(largura, Math.max(3, passo - Math.max(2, passo * .26))), X = (i) => esq + passo * (i + .5);
    const barra = (x, i) => { const h = x.v > 0 ? Math.max(2, pe - Y(x.v)) : 0, r = Math.min(4, h, b / 2), e = X(i) - b / 2; return h ? html`<path class="b" fill="var(--luz)" ${x.claro ? new Trecho('fill-opacity=".34"') : x.fraco && new Trecho('fill-opacity=".55"')} d="M${e.toFixed(1)} ${pe}v${-(h - r)}q0 ${-r} ${r} ${-r}h${b - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>` : ''; };
    svg.setAttribute('aria-label', titulo);
    svg.innerHTML = juntar(html`${eixoLuz(marcas, Y, esq, L, f, 'n ' + cl)}<g class="guia"></g>${itens.map(barra)}${media > 0 && html`<path d="M${esq} ${Y(media).toFixed(1)}H${L - 14}" stroke="var(--tinta)" stroke-width="1.5" stroke-dasharray="4 4" stroke-opacity=".6"/>`}${itens.map((x, i) => x.rotulo !== undefined && x.rotulo !== '' && html`<text x="${X(i).toFixed(1)}" y="${A - 9}" text-anchor="middle" ${x.forte && new Trecho('class="sel"')}>${x.rotulo}</text>`)}`);
    if (entra) gsap.from($$('.b', svg), { scaleY: 0, transformOrigin: '50% 100%', duration: .55, stagger: .012, ease: 'power3.out' });
    return { n, x: X, topo, pe, dica: (i) => dica(itens[i], i) };
  });
  if (aoTocar) $('svg', el).addEventListener('click', (e) => { const r = $('svg', el).getBoundingClientRect(), m = margemLuz(marcas, f), i = Math.floor((e.clientX - r.left - m) / ((r.width - 14 - m) / n)); if (itens[i]) aoTocar(itens[i]); });
}
/** Valor de uma linha de pontos [dia, Wh] em um dia qualquer. */
function naLinha(ps, x) {
  if (!ps.length || x < ps[0][0] || x > ps.at(-1)[0]) return null;
  const i = ps.findIndex((p) => p[0] >= x), b = ps[i], a = ps[i - 1] || b;
  return b[0] === a[0] ? b[1] : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
}
/** Consumo somado do ciclo: cheio até a última leitura, tracejado até o fim, com o ciclo anterior ao fundo. */
function graficoCiclo(el, r) {
  const c = r.ciclo, N = c.dias, ini = c.linha[0]?.[0] || 0, falta = ini > .3 ? Math.round((c.ritmo || c.media || 0) * ini) : 0;
  const feito = c.linha.map(([x, v]) => [x, v + falta]), fim = feito.at(-1) || [0, 0], alvo = c.aberto && c.previsto ? c.previsto : null, meta = r.m.meta && r.m.meta_tipo === 'kwh' && c.aberto ? r.m.meta : 0;
  const atras = c.antes ? c.antes.linha.map(([x, v]) => [x * N / c.antes.dias, v]) : [], teto = Math.max(1000, fim[1], alvo || 0, meta, ...atras.map((p) => p[1])) / 10;
  const marcas = marcasEixo(0, teto), nomeA = c.antes ? maiusc(MESES[c.antes.mes.slice(5) - 1]) : '';
  const vem = (x) => alvo === null || x < fim[0] ? null : fim[1] + (alvo - fim[1]) * (x - fim[0]) / Math.max(.01, N - fim[0]);
  quadroGrafico(el, 218, (svg, L, A, entra) => {
    const esq = margemLuz(marcas, eixoKwh), topo = 18, pe = A - 30, dir = 18, hi = marcas.at(-1) * 10, Y = (w) => pe - w / hi * (pe - topo), X = (x) => esq + 6 + x / N * (L - dir - esq - 6);
    const d = (ps) => ps.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(''), dia = (i) => somaDia(c.de, i), cada = Math.max(1, Math.round(N / (L < 420 ? 4 : 7))), quais = Array.from({ length: N + 1 }, (_, i) => i).filter((i) => i === N || (i % cada === 0 && N - i > cada * .55));
    svg.setAttribute('aria-label', 'Consumo somado do ciclo');
    svg.innerHTML = juntar(html`${eixoLuz(marcas, (v) => Y(v * 10), esq, L, eixoKwh, 'livre')}
      ${atras.length > 1 && html`<path class="l" d="${d(atras)}" fill="none" stroke="var(--cinza)" stroke-width="2" stroke-linejoin="round" pathLength="1"/>`}
      ${meta > 0 && html`<path d="M${esq} ${Y(meta).toFixed(1)}H${L - 14}" stroke="var(--acao)" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${esq + 8}" y="${(Y(meta) - 6).toFixed(1)}" style="fill:var(--acao);font-weight:600">Meta</text>`}
      ${falta > 0 && html`<path d="M${X(0)} ${pe}L${X(ini).toFixed(1)} ${Y(falta).toFixed(1)}" stroke="var(--luz)" stroke-width="2.5" stroke-dasharray="1 6" stroke-linecap="round" fill="none"/>`}
      ${feito.length > 1 && html`<path d="${d(feito)}L${X(fim[0]).toFixed(1)} ${pe}L${X(ini).toFixed(1)} ${pe}Z" fill="var(--luz)" fill-opacity=".12"/><path class="l" d="${d(feito)}" fill="none" stroke="var(--luz)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/>`}
      ${alvo !== null && html`<path class="v" d="M${X(fim[0]).toFixed(1)} ${Y(fim[1]).toFixed(1)}L${X(N).toFixed(1)} ${Y(alvo).toFixed(1)}" stroke="var(--luz)" stroke-width="2.5" stroke-dasharray="1 7" stroke-linecap="round" fill="none"/><circle class="v" cx="${X(N).toFixed(1)}" cy="${Y(alvo).toFixed(1)}" r="5" fill="var(--papel)" stroke="var(--luz)" stroke-width="2.5"/>`}
      <g class="guia"></g>${feito.length > 1 && html`<circle class="fim-l" cx="${X(fim[0]).toFixed(1)}" cy="${Y(fim[1]).toFixed(1)}" r="5.500" fill="var(--luz)" stroke="var(--papel)" stroke-width="2.500"/>`}
      ${quais.map((i) => html`<text x="${X(i).toFixed(1)}" y="${A - 9}" text-anchor="${i === N ? 'end' : i ? 'middle' : 'start'}" ${i === N && new Trecho(`dx="8"`)}>${dia(i).slice(8)}/${dia(i).slice(5, 7)}</text>`)}`);
    if (entra) { gsap.fromTo($$('.l', svg), { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .8, ease: 'power2.inOut', clearProps: 'all' }); gsap.from($$('.v,.fim-l', svg), { opacity: 0, delay: .65, duration: .35 }); }
    const em = (i) => naLinha(feito, i) ?? vem(i);
    return { n: N + 1, x: X, topo, pe, pontos: (i) => [[naLinha(atras, i), 'var(--cinza)'], [em(i), 'var(--luz)']].filter(([v]) => v !== null).map(([v, cor]) => [Y(v), cor]),
      dica: (i) => html`<b>${curta(dia(i))}</b>${em(i) !== null && html`<div style="--c:var(--luz)"><span>${naLinha(feito, i) === null ? 'Previsto' : 'Este ciclo'}</span>${kwh(em(i))}</div>`}${atras.length > 1 && naLinha(atras, i) !== null && html`<div style="--c:var(--cinza)"><span>${nomeA}</span>${kwh(naLinha(atras, i))}</div>`}` };
  });
}

/* ---------- tela ---------- */
let pedidoLuz = 0;
TELAS.energia = async (el, resto, mudou) => {
  if (luz.perfil !== VJ.e.perfil) Object.assign(luz, { perfil: VJ.e.perfil, medidor: 0, volta: 0, r: null });
  if (mudou) { luz.volta = 0; luz.r = null; }
  if (mudou || !$('.hero-luz', el)) {
    const p = perfilAtual();
    por(el, html`<section class="hero hero-luz"><div class="linha1"><button type="button" class="trocar" data-perfis><span class="pessoas">${p.membros.map((m) => pessoa(m))}</span>${p.nome}${ic('caret-down')}</button><span class="fim-luz"><button type="button" class="redondo" data-olho aria-label="Esconder valores" aria-pressed="${VJ.oculto}">${ic(VJ.oculto ? 'eye-slash' : 'eye')}</button><button type="button" class="redondo" data-acertos aria-label="Medidor e tarifas" hidden>${ic('sliders-horizontal')}</button></span></div><div class="cena-luz"></div></section><div class="pagina duas" id="corpo-luz"></div>`);
    el.onclick = null;
    $('.hero-luz', el).addEventListener('click', tocarLuz);
    $('#corpo-luz', el).addEventListener('click', tocarLuz);
  }
  const eu = ++pedidoLuz;
  let r;
  try { r = await buscar(chaveLuz(), 'energia', { medidor: luz.medidor, volta: luz.volta }); } catch (e) { if (eu === pedidoLuz && VJ.tela === 'energia') semDados(e); return; }
  if (eu !== pedidoLuz || VJ.tela !== 'energia') return;
  const velho = luz.r;
  luz.r = r;
  desenharLuz(el, r, velho);
  if (resto?.[0] === 'nova') { history.replaceState(history.state, '', '#/energia'); r.m ? anotar(r) : editarMedidor(); }
};
function tocarLuz(e) {
  const x = (s) => e.target.closest(s), r = luz.r;
  let b;
  if (x('[data-novo-medidor]')) return editarMedidor();
  if (!r?.m) return;
  if (x('[data-anotar]')) anotar(r);
  else if (x('[data-acertos]')) abrirAcertos(r);
  else if (x('[data-medidores]')) escolherMedidor(r);
  else if ((b = x('[data-volta]'))) { luz.volta = Number(b.dataset.volta); VJ.atualizar(false); }
  else if (x('[data-conta-prev]')) abrirContaPrevista(r);
  else if (x('[data-bandeiras]')) abrirBandeiras(r);
  else if (x('[data-tarifas]')) editarTarifa(r, r.tarifa || {});
  else if ((b = x('[data-falta]'))) editarTalao(r, { ...r.faltam.find((f) => f.mes === b.dataset.falta) });
  else if (x('[data-novo-talao]')) editarTalao(r, { ...r.faltam.at(-1) });
  else if (x('[data-meses-antes]')) mesesAnteriores(r);
  else if (x('[data-taloes]')) abrirTaloes(r);
  else if ((b = x('[data-talao]'))) abrirTalao(r, r.contas.find((c) => c.id === Number(b.dataset.talao)));
  else if (x('[data-leituras]')) abrirLeituras(r);
  else if ((b = x('[data-leitura]'))) anotar(r, r.leituras.find((l) => l.id === Number(b.dataset.leitura)));
}
const rotuloCiclo = (c) => `${Number(c.de.slice(8))} ${mesCurto(c.de)} a ${Number(c.ate.slice(8))} ${mesCurto(c.ate)}`;
function desenharLuz(el, r, velho) {
  const cena = $('.cena-luz', el), corpo = $('#corpo-luz', el);
  $('[data-acertos]', el).hidden = !r.m;
  if (!r.m) {
    por(cena, html`<div class="titulo-n"><h2>Energia</h2></div>${mostrador(null)}<button type="button" class="bt nova-luz" data-novo-medidor>${ic('plus')}Adicionar medidor</button>`);
    por(corpo, ''); corpo.hidden = true;
    return;
  }
  corpo.hidden = false;
  const lido = lidasNoTalao(r)[0], c = r.ciclo, custo = c.custo, antes = $('.mostrador', cena)?.dataset.n, u = r.ultima, prev = c.aberto ? c.previsto : c.custo?.faturado && (r.contas.find((k) => k.id === c.conta)?.consumo ?? c.consumo);
  const total = c.conta ? r.contas.find((k) => k.id === c.conta)?.total ?? custo?.total : custo?.total;
  por(cena, html`<div class="topo-luz"><button type="button" class="nome-luz" data-medidores><h2>${r.medidores.length > 1 ? r.m.nome : 'Energia'}</h2>${ic('caret-down')}</button>
      <div class="ciclo-luz"><button type="button" class="redondo ${c.volta + 1 >= c.ha && 'some'}" data-volta="${c.volta + 1}" aria-label="Ciclo anterior">${ic('caret-left')}</button><span>${rotuloCiclo(c)}</span><button type="button" class="redondo ${!c.volta && 'some'}" data-volta="${c.volta - 1}" aria-label="Próximo ciclo">${ic('caret-right')}</button></div></div>
    <div class="trio trio-luz"><div><small>${c.aberto ? 'Até agora' : 'Por dia'}</small>${c.aberto ? c.consumo === null ? html`<span class="n livre">–</span>` : kwh(c.consumo) : kwh(Math.round((prev || 0) / c.dias))}</div><button type="button" class="g" data-conta-prev ${total == null && new Trecho('disabled')}><small>${c.aberto ? 'Conta prevista' : 'Conta'}${total != null && ic('question')}</small>${total == null ? html`<span class="n">–</span>` : din(total)}</button><div><small>${c.aberto ? 'Previsto' : 'Consumo'}</small>${prev ? kwh(prev) : html`<span class="n livre">–</span>`}</div></div>
    ${!c.volta && html`<div class="anota-luz"><button type="button" class="ver-relogio" data-anotar aria-label="Anotar leitura">${mostrador(u ? u.valor : lido ? lido.valor : null, { herda: u ? 0 : 9 })}<span class="un-m">kWh</span></button><div class="sob-luz"><small>${u ? quando(u.quando) : lido ? `Talão, ${curta(lido.quando.slice(0, 10))}` : 'Sem leitura'}</small><button type="button" class="bt nova-luz" data-anotar>${ic('lightning-cheio')}Anotar leitura</button></div></div>`}`);
  const m = $('.mostrador', cena);
  if (m && velho?.m?.id === r.m.id) girar(m, antes);
  corpoLuz(corpo, r);
}
/** Diferença em %: gastar menos é bom. */
const variaLuz = (v, a) => varia(v, a, -1);
function corpoLuz(el, r) {
  const c = r.ciclo, tem = r.leituras.length > 1, falta = [[!r.leituras.length, 'data-anotar', 'lightning', 'Leitura de agora'], [!r.contas.length, 'data-novo-talao', 'receipt', 'Último talão'], [!r.tarifa, 'data-tarifas', 'coins', 'Tarifa e iluminação pública'], [r.contas.length < 3, 'data-meses-antes', 'chart-bar', 'Meses anteriores']];
  const comecar = !c.volta && (falta[0][0] || falta[1][0] || falta[2][0]);
  const dias = c.por_dia.filter((d) => d.w !== null), h = r.horas, comPreco = !!r.tarifa;
  const linhaComp = (nome, k) => k && html`<div class="lc"><span>${nome}</span>${kwh(k.consumo)}<span class="v">${k.total != null ? din(k.total) : ''}</span>${variaLuz(c.aberto ? c.previsto : c.custo?.faturado ?? 0, k.consumo) || html`<span></span>`}</div>`;
  const temCiclo = c.linha.length > 1 || c.previsto || c.antes;
  por(el, html`<div class="folga">
    ${r.faltam.length > 0 && !c.volta && html`<section class="papel item chama-luz"><button type="button" class="abrir" data-falta="${r.faltam[0].mes}" aria-label="Registrar talão"></button>${disco('receipt', '#C77700')}<span class="meio"><b>Chegou o talão de ${nomeMes(r.faltam[0].mes).toLowerCase()}?</b></span><span class="bt cheio curto">Registrar</span></section>`}
    ${comecar && html`<section class="papel comecar-luz">${falta.map(([f, at, icone, nome]) => html`<button type="button" class="item ${!f && 'feito'}" ${new Trecho(at)}>${f ? disco(icone, '#C77700', 'p') : html`<span class="ok-luz">${ic('check')}</span>`}<span class="meio"><b>${nome}</b></span>${ic('caret-right')}</button>`)}</section>`}
    ${temCiclo && html`<section class="bloco o-1"><header><h2>${c.aberto ? 'Previsão' : 'Consumo'}</h2><div class="legenda lado"><div style="--c:var(--luz)">${c.aberto ? 'Este ciclo' : maiusc(MESES[c.mes.slice(5) - 1])}</div>${c.antes && html`<div style="--c:var(--cinza)">${maiusc(MESES[c.antes.mes.slice(5) - 1])}</div>`}</div></header>
      <div class="papel"><div class="graf" data-g-ciclo></div>${metaLuz(r)}
      ${(r.mes_antes || r.ano_antes) && html`<div class="compara-luz"><div class="lc agora"><span>${c.aberto ? 'Previsto' : nomeMes(c.mes)}</span>${kwh(c.aberto ? c.previsto || 0 : r.contas.find((k) => k.id === c.conta)?.consumo ?? c.consumo ?? 0)}<span class="v">${c.custo ? din(c.conta ? r.contas.find((k) => k.id === c.conta)?.total ?? c.custo.total : c.custo.total) : ''}</span><span></span></div>${linhaComp(nomeMes(r.mes_antes?.mes || c.mes), r.mes_antes)}${linhaComp(r.ano_antes && `${maiusc(MESES[r.ano_antes.mes.slice(5) - 1])} ${r.ano_antes.mes.slice(0, 4)}`, r.ano_antes)}</div>`}
      ${c.aberto && html`<button type="button" class="item linha-luz" data-bandeiras>${bandeirinha(r.bandeira.cor)}<span class="meio"><b>Bandeira ${BANDEIRA[r.bandeira.cor][0].toLowerCase()}</b></span><small>${maiusc(MESES[r.bandeira.mes.slice(5) - 1])}</small>${ic('caret-right')}</button>`}</div></section>`}
    ${dias.length > 0 && html`<section class="bloco o-2"><header><h2>Por dia</h2>${comPreco && seg('luz-dia', [['kwh', 'kWh'], ['rs', 'R$']], luz.dia, 'mini')}</header><div class="papel graf" data-g-dias></div></section>`}
    ${(r.contas.length > 0 || tem) && html`<section class="bloco o-5"><header><h2>Talões</h2><button type="button" class="bt texto" data-novo-talao>${ic('plus')}Talão</button></header>
      <div class="papel">${r.contas.length > 1 && html`<div class="cab-graf">${r.contas.some((k) => k.total) ? seg('luz-mes', [['kwh', 'kWh'], ['rs', 'R$']], luz.mes, 'mini') : html`<span></span>`}<button type="button" class="bt texto" data-meses-antes>Meses anteriores</button></div><div class="graf" data-g-meses></div>`}
        ${r.contas.slice(0, 3).map(linhaTalao)}${r.contas.length > 3 && html`<button type="button" class="item linha-luz" data-taloes><span class="meio"><b>Ver todos</b></span>${ic('caret-right')}</button>`}${r.contas.length < 2 && html`<button type="button" class="item linha-luz" data-meses-antes>${disco('chart-bar', '#C77700', 'p')}<span class="meio"><b>Meses anteriores</b></span>${ic('caret-right')}</button>`}</div></section>`}
  </div><div class="folga">
    ${tem && html`<section class="bloco o-3"><header><h2>Horas de mais consumo</h2></header><div class="papel">${h ? html`${h.pico && html`<div class="pico-luz"><b>${h.pico.h}h às ${(h.pico.h + 3) % 24 || 24}h</b><span><b class="n livre">${numWh(h.pico.w, 2)}</b> kWh por hora</span>${r.preco && html`<span class="v">${din(Math.round(h.pico.w * (r.preco[0] + r.preco[1]) / 1e7))} por hora</span>`}</div>`}${h.fino && html`<div class="graf" data-g-horas></div>`}
        <div class="partes-luz">${PARTES_DIA.map(([n, icone, qd], i) => { const t = h.partes.reduce((s, x) => s + (x || 0), 0), v = h.partes[i], p = v === null || !t ? null : Math.round(v / t * 100); return html`<div class="${v !== null && v === Math.max(...h.partes) && 'mais-luz'}">${ic(icone)}<b>${p === null ? '–' : p + '%'}</b><span>${n}</span><small>${qd}</small></div>`; })}</div>` : html`<div class="espera-luz">${ic('clock')}<span>Faltam leituras em horas diferentes do dia</span></div>`}</div></section>`}
    ${r.semana && html`<section class="bloco o-4"><header><h2>Dias da semana</h2></header><div class="papel graf" data-g-semana></div></section>`}
    ${r.leituras.length > 0 && html`<section class="bloco o-6"><header><h2>Leituras</h2>${r.leituras.length > 6 && html`<button type="button" class="bt texto" data-leituras>Ver todas</button>`}</header>${diasLeituras([...r.leituras.slice(0, 7), ...lidasNoTalao(r).filter((t) => r.leituras.length < 7 && t.quando < r.leituras.at(-1).quando && t.valor <= r.leituras.at(-1).valor).slice(0, 1)], Math.min(6, r.leituras.length))}</section>`}
  </div>`);
  const g = (n) => $(`[data-g-${n}]`, el);
  if (g('ciclo')) graficoCiclo(g('ciclo'), r);
  const dosDias = () => {
    const rs = luz.dia === 'rs' && comPreco, l = c.por_dia, inteiros = l.filter((d) => d.w !== null && !d.meio), v = (d) => d.w === null ? null : rs ? d.c : d.w / 10, md = inteiros.length > 1 ? inteiros.reduce((s, d) => s + v(d), 0) / inteiros.length : 0, cada = Math.ceil(l.length / 8);
    const alvo = g('dias'), novo = alvo.cloneNode(false); alvo.replaceWith(novo);
    graficoColunas(novo, l.map((d, i) => ({ d, v: v(d), claro: d.est || d.meio, rotulo: i % cada === 0 ? String(Number(d.d.slice(8))) : '' })), { titulo: 'Consumo por dia', f: rs ? curtoN : eixoKwh, cl: rs ? '' : 'livre', media: md,
      dica: ({ d }) => html`<b>${nomeDia(d.d)}${d.d.slice(5) !== hoje().slice(5) && html`/${d.d.slice(5, 7)}`}</b>${d.w === null ? html`<div class="sem"><span>Sem leitura</span></div>` : html`<div style="--c:var(--luz)"><span>${d.est ? 'Média' : d.meio ? 'Parcial' : 'Consumo'}</span>${kwh(d.w)}</div>${d.c != null && html`<div class="sem"><span>Custo</span>${din(d.c)}</div>`}`}` });
  };
  const dosMeses = () => {
    const rs = luz.mes === 'rs', mapa = new Map(r.contas.map((k) => [k.mes, k])), agora = luz.volta ? null : c.aberto && c.previsto ? { mes: c.mes, consumo: c.previsto, total: c.custo?.total, prev: true } : null, ult = agora && !mapa.has(agora.mes) ? agora.mes : r.contas[0].mes, prim = r.contas.at(-1).mes;
    const lista = []; for (let k = ult; k >= prim && lista.length < 13; k = somaMes(k, -1)) lista.unshift(mapa.get(k) || (agora?.mes === k ? agora : { mes: k }));
    const v = (k) => k.consumo === undefined ? null : rs ? k.total : k.consumo / 10, com = lista.filter((k) => !k.prev && v(k)), alvo = g('meses'), novo = alvo.cloneNode(false);
    alvo.replaceWith(novo);
    graficoColunas(novo, lista.map((k) => ({ k, v: v(k), claro: k.prev, rotulo: lista.length > 9 && innerWidth < 480 ? mesCurto(k.mes)[0].toUpperCase() : mesCurto(k.mes) })), { alto: 190, titulo: 'Consumo por mês', f: rs ? curtoN : eixoKwh, cl: rs ? '' : 'livre', media: com.length > 2 ? com.reduce((s, k) => s + v(k), 0) / com.length : 0,
      dica: ({ k }) => html`<b>${nomeMes(k.mes)}</b>${k.consumo === undefined ? html`<div class="sem"><span>Sem talão</span></div>` : html`<div style="--c:var(--luz)"><span>${k.prev ? 'Previsto' : 'Consumo'}</span>${kwh(k.consumo)}</div>${k.total != null && html`<div class="sem"><span>Conta</span>${din(k.total)}</div>`}`}` });
  };
  if (g('dias')) dosDias();
  if (g('meses')) dosMeses();
  if (g('horas')) graficoColunas(g('horas'), h.horas.map((w, i) => ({ i, v: w === null ? null : w / 10, fraco: !(h.pico && (i - h.pico.h + 24) % 24 < 3), rotulo: i % 4 === 0 ? i + 'h' : '' })), { alto: 168, titulo: 'Consumo por hora do dia', largura: 18, dica: ({ i, v }) => html`<b>${i}h às ${i + 1}h</b>${v === null ? html`<div class="sem"><span>Sem leitura</span></div>` : html`<div style="--c:var(--luz)"><span>Média</span>${html`<span class="n livre">${numWh(v * 10, 2)}<span class="un">kWh</span></span>`}</div>`}` });
  if (g('semana')) { const s = r.semana, max = Math.max(...s.map((x) => x || 0)); graficoColunas(g('semana'), [1, 2, 3, 4, 5, 6, 0].map((i) => ({ i, v: s[i] === null ? null : s[i] / 10, fraco: s[i] !== max, forte: s[i] === max, rotulo: SEMANA[i].slice(0, 3) })), { alto: 168, titulo: 'Média por dia da semana', largura: 30, dica: ({ i }) => html`<b>${SEMANA[i]}</b>${s[i] === null ? html`<div class="sem"><span>Sem leitura</span></div>` : html`<div style="--c:var(--luz)"><span>Média</span>${kwh(s[i])}</div>`}` }); }
  $$('.seg', el).forEach((s) => ligarSeg(s, (v) => { if (s.dataset.seg === 'luz-dia') { luz.dia = v; dosDias(); } else { luz.mes = v; dosMeses(); } }));
}
/** Barra da meta: o que já foi, onde deve chegar e quanto dá para gastar por dia. */
function metaLuz(r) {
  const c = r.ciclo, m = r.m;
  if (!m.meta || !c.aberto || !c.previsto) return '';
  const rs = m.meta_tipo === 'rs', chega = rs ? c.custo?.total : c.previsto;
  if (rs && !c.custo) return '';
  // Em reais, a iluminação de valor fixo entra inteira no fim: a barra cheia mostra só o que cresce com o consumo.
  const fixo = rs && c.custo.ilum_kwh === null ? c.custo.ilum : 0, porWh = rs ? (c.custo.total - fixo) / Math.max(1, c.custo.faturado) : 1;
  const foi = Math.round((c.consumo || 0) * porWh), topo = Math.max(m.meta, chega), v = (x) => rs ? din(x) : kwh(x), dif = chega - m.meta;
  const sobra = (m.meta - fixo - foi) / Math.max(1e-9, porWh), dias = Math.max(1, c.dias - (c.linha.at(-1)?.[0] || c.passou));
  return html`<div class="meta-luz ${dif > 0 && 'passa'}"><div class="lm"><span>Meta ${v(m.meta)}</span><b>${v(Math.abs(dif))} ${dif > 0 ? 'acima' : 'abaixo'}</b></div><div class="trilho-luz"><i class="vai" style="width:${chega / topo * 100}%"></i><i style="width:${Math.min(100, foi / topo * 100)}%"></i><em style="left:${m.meta / topo * 100}%"></em></div>${sobra > 0 ? html`<small>Até ${kwh(sobra / dias)} por dia para ficar na meta</small>` : html`<small>A meta já passou</small>`}</div>`;
}
const linhaTalao = (k) => { const d = Math.abs(k.folga || 0) >= 3000; return html`<div class="item"><button type="button" class="abrir" data-talao="${k.id}" aria-label="Talão de ${nomeMes(k.mes)}"></button>${disco('receipt', '#C77700', 'p')}<span class="meio"><b>${nomeMes(k.mes)}</b><span class="sub">${k.de && k.ate ? html`<span>${curta(k.de)} a ${curta(k.ate)}</span>` : k.preco && k.ilum != null && html`<span>R$ ${precoKwh(k.preco)} por kWh</span>`}${d && html`<span class="selo atraso">Conferir</span>`}</span></span><span class="fim">${kwh(k.consumo)}${k.total != null && html`<small>${din(k.total)}</small>`}</span></div>`; };

/** Leituras agrupadas por dia, com a diferença para a anterior. A última da lista só serve de base. */
function diasLeituras(ls, max = 60) {
  const grupos = new Map(), ms = osDois();
  ls.slice(0, max).forEach((l, i) => { const a = ls[i + 1], d = l.quando.slice(0, 10); if (!grupos.has(d)) grupos.set(d, []); grupos.get(d).push({ l, dif: a && !l.troca ? l.valor - a.valor : null, h: a ? (tempoLuz(l.quando) - tempoLuz(a.quando)) / 3600000 : 0 }); });
  return html`<div class="dias leituras-luz">${[...grupos].map(([d, xs]) => html`<section><div class="dia"><span>${nomeDia(d)}${d < somaDia(hoje(), -6) && html`/${d.slice(5, 7)}`}</span></div><div class="papel">${xs.map(({ l, dif, h }) => { const q = ms?.find((m) => m.id === l.criado_por); return html`<div class="item"><button type="button" class="abrir" data-leitura="${l.id}" aria-label="Editar leitura das ${l.quando.slice(11, 16)}"></button><span class="hora-luz n livre">${l.quando.slice(11, 16)}</span><span class="meio"><b class="n livre">${relogioDe(l.valor)}</b>${(l.obs || l.troca > 0 || q) && html`<span class="sub">${q && pessoa(q)}${l.troca > 0 && html`<span class="selo">${l.troca === 1 ? 'Relógio novo' : 'Virou'}</span>`}${l.obs && html`<span>${l.obs}</span>`}</span>`}</span><span class="fim">${dif !== null && html`<span class="n livre">+${numWh(dif)}<span class="un">kWh</span></span>${h > 0 && dif > 0 && html`<small>${h < 24 ? html`em ${h < 1 ? Math.round(h * 60) + ' min' : Math.round(h) + 'h'}` : html`em ${Math.round(h / 24)} ${Math.round(h / 24) > 1 ? 'dias' : 'dia'}`}</small>`}`}</span></div>`; })}</div></section>`)}</div>`;
}
const tempoLuz = (q) => { const [a, m, d, h, n] = q.split(/[- :T]/).map(Number); return new Date(a, m - 1, d, h, n).getTime(); };
const agoraLuz = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/* ---------- anotar a leitura ---------- */
/** Basta o final do número: o começo vem da última leitura. Quem digita tudo também acerta. */
function completarLeitura(txt, base) {
  const [int, dec = ''] = txt.split(','), casas = Number(dec.padEnd(3, '0') || 0);
  if (!int) return { v: null, herda: 0 };
  if (base === null) return { v: Number(int) * 1000 + casas, herda: 0 };
  const b = Math.floor(base / 1000), tam = Math.max(5, String(b).length);
  if (int.length >= tam) return { v: Number(int) * 1000 + casas, herda: 0 };
  const pot = 10 ** int.length;
  let k = Math.floor(b / pot) * pot + Number(int);
  if (k * 1000 + casas < base) k += pot;
  return { v: k * 1000 + casas, herda: Math.max(5, String(k).length) - int.length };
}
/** A leitura do talão também serve de base: a hora da visita não vem, então vale o meio-dia. */
const lidasNoTalao = (r) => r.contas.filter((c) => c.ate && c.leitura_ate != null).map((c) => ({ id: 0, quando: `${c.ate} 12:00:00`, valor: c.leitura_ate, talao: true }));
function anotar(r, l = null) {
  let txt = l ? String(Math.floor(l.valor / 1000)).padStart(5, '0') + (l.valor % 1000 ? ',' + String(l.valor % 1000).padStart(3, '0').replace(/0+$/, '') : '') : '', novo = !!l;
  const tecla = (k, x, nome) => html`<button type="button" data-k="${k}" ${nome && new Trecho(`aria-label="${nome}"`)}>${x}</button>`, inicio = l ? l.quando.slice(0, 16).replace(' ', 'T') : agoraLuz();
  const f = folha(l ? 'Editar leitura' : 'Leitura', html`<form class="forma leitura-luz"><div class="visor-luz"><div class="m"></div><div class="dif-luz" role="status" aria-live="polite"></div></div>
    <div class="quando-luz"><button type="button" class="chip" data-hora>${ic('clock')}<span></span></button><button type="button" class="chip" data-obs>${ic('note-pencil')}<span>Observação</span></button></div>
    <div class="campos-luz"><label class="campo" data-c-hora hidden><span>Dia e hora</span><input type="datetime-local" name="quando" value="${inicio}" max="${agoraLuz()}" min="2000-01-01T00:00" required></label>${campo('obs', 'Observação', { valor: l?.obs || '', maxlength: 80, autocomplete: 'off', placeholder: 'Ar ligado, visita em casa' })}</div>
    <div class="teclas-luz">${['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => tecla(k, k))}${tecla(',', ',', 'Vírgula')}${tecla('0', '0')}${tecla('Backspace', ic('backspace'), 'Apagar número')}</div>
    <button class="bt cheio largo" type="submit">Salvar</button></form>`, { classe: 'pequena de-leitura', botao: l && html`<button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  const forma = $('form', f.el), obs = forma.elements.obs.closest('.campo'), hora = $('[data-c-hora]', f.el), el = forma.elements;
  obs.hidden = !l?.obs;
  let mexeu = !!l;
  const quandoE = () => mexeu ? el.quando.value : agoraLuz();
  /** A leitura logo antes da hora escolhida, sem contar a que está aberta. */
  const base = () => { const q = quandoE().replace('T', ' ') + ':00'; const a = r.leituras.find((x) => x.id !== l?.id && x.quando <= q), t = lidasNoTalao(r).find((x) => x.quando <= q); return a && t ? (t.quando > a.quando && t.valor >= a.valor ? t : a) : a || t || null; };
  const ver = () => {
    const b = base(), { v, herda } = completarLeitura(txt, l ? null : b ? b.valor : null), dec = txt.includes(',') ? txt.split(',')[1] : '';
    por($('.m', f.el), mostrador(v === null ? (b && !l ? b.valor : null) : v, { herda: v === null ? 9 : herda, casas: txt.includes(',') ? dec || ' ' : '', cl: 'g' }));
    const d = $('.dif-luz', f.el);
    if (v === null) por(d, b ? html`<span>${b.talao ? 'Talão' : 'Última'} ${relogioDe(b.valor)}</span><span>${b.talao ? curta(b.quando.slice(0, 10)) : quando(b.quando)}</span>` : html`<span>O número que está no relógio</span>`);
    else if (!b) por(d, html`<span>Primeira leitura</span>`);
    else if (v < b.valor) por(d, html`<span class="despesa">Menor que ${b.talao ? 'o talão' : 'a última'}, ${relogioDe(b.valor)}</span>`);
    else { const w = v - b.valor, p = r.preco && Math.round(w * (r.preco[0] + r.preco[1]) / 1e7); por(d, html`<b class="n livre">+${numWh(w)}<span class="un">kWh</span></b>${p > 0 && html`<b>${din(p)}</b>`}<span>desde ${b.talao ? html`o talão, ${curta(b.quando.slice(0, 10))}` : quando(b.quando).toLowerCase()}</span>`); }
    $('[data-hora] span', f.el).textContent = mexeu ? quando(el.quando.value.replace('T', ' ')) : 'Agora';
    $('[data-hora]', f.el).setAttribute('aria-pressed', !hora.hidden);
    $('[data-obs]', f.el).hidden = !obs.hidden;
    return { v, b };
  };
  const apertar = (k) => {
    if (novo) { if (k !== 'Backspace') txt = ''; novo = false; }
    if (k === 'Backspace') txt = txt.slice(0, -1);
    else if (k === ',') { if (txt && !txt.includes(',')) txt += ','; } else { const [i, d] = txt.split(','); if (d !== undefined ? d.length < 3 : i.length < 8) txt += k; }
    navigator.vibrate?.(8);
    ver();
  };
  f.el.addEventListener('click', async (e) => {
    const k = e.target.closest('[data-k]');
    if (k) apertar(k.dataset.k);
    if (e.target.closest('[data-hora]')) { hora.hidden = !hora.hidden; if (!mexeu) el.quando.value = agoraLuz(); ver(); }
    if (e.target.closest('[data-obs]')) { obs.hidden = false; el.obs.focus(); ver(); }
    if (e.target.closest('[data-apagar]')) {
      if (!await perguntar('Apagar a leitura?', [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }], html`${relogioDe(l.valor)} kWh, ${quando(l.quando).toLowerCase()}`)) return;
      try { await mudar('leitura_apagar', { id: l.id }); await f.fechar(); avisar('Leitura apagada', { acao: 'Desfazer', aoTocar: () => mudar('leitura_salvar', { medidor: r.m.id, quando: l.quando.slice(0, 16), valor: l.valor, troca: l.troca, obs: l.obs }).catch(falhou) }); } catch (x) { falhou(x); }
    }
  });
  el.quando.addEventListener('input', () => { mexeu = true; ver(); });
  f.el.addEventListener('keydown', (e) => {
    if (e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key === '.' ? ',' : e.key;
    if (/^([0-9,]|Backspace)$/.test(k)) { e.preventDefault(); apertar(k); }
    if (k === 'Enter' && !e.target.closest('button')) { e.preventDefault(); forma.requestSubmit(); }
  });
  ver();
  ligarForma(forma, async () => {
    const { v, b } = ver();
    let troca = l?.troca || 0;
    if (v === null) throw new Recusa('Digite o que está no relógio.');
    if (b && !b.talao && v < b.valor && !troca) {
      const perto = b.valor > .9 * 10 ** Math.max(5, String(Math.floor(b.valor / 1000)).length) * 1000;
      troca = await perguntar('Menor que a última', [...(perto ? [{ nome: 'O relógio virou', valor: 2 }] : []), { nome: 'Relógio novo', valor: 1 }, { nome: 'Corrigir', valor: 0, cl: 'texto' }], html`${relogioDe(b.valor)} em ${curta(b.quando.slice(0, 10))}, às ${b.quando.slice(11, 16)}`);
      if (!troca) return;
    } else if (b && !troca) {
      // Um algarismo trocado vira um consumo impossível: confere antes de estragar os gráficos.
      const h = Math.max(.1, (tempoLuz(quandoE()) - tempoLuz(b.quando)) / 3600000), w = v - b.valor;
      if (w > 20000 && w / 1000 / h > 12) {
        const s = await perguntar('Confere?', [{ nome: 'Está certo', valor: 9 }, { nome: 'Relógio novo', valor: 1 }, { nome: 'Corrigir', valor: 0, cl: 'texto' }], html`${numWh(w)} kWh desde ${b.talao ? curta(b.quando.slice(0, 10)) : quando(b.quando).toLowerCase()}`);
        if (!s) return;
        troca = s === 1 ? 1 : 0;
      }
    }
    await mudar('leitura_salvar', { medidor: r.m.id, id: l?.id, quando: quandoE(), valor: v, troca, obs: el.obs.value.trim() });
    navigator.vibrate?.(18);
    await f.fechar();
    avisar(b && !troca && !l && v >= b.valor ? `Salvo: ${numWh(v - b.valor)} kWh` : 'Salvo');
  });
}
/** Do Resumo ou do atalho do celular. */
async function anotarDe(medidor) { try { const r = await pedir('energia', { medidor, volta: 0 }); anotar(r); } catch (e) { falhou(e); } }

function abrirLeituras(r) {
  const f = folha('Leituras', '');
  let ls = r.leituras.slice();
  const alvo = $('.rolagem', f.el), ver = (fim) => por(alvo, html`${diasLeituras(ls, ls.length > 60 && !fim ? ls.length - 1 : ls.length)}${!fim && ls.length > 60 && html`<button type="button" class="bt leve largo" data-mais-l style="margin-top:16px">Mais antigas</button>`}`);
  ver(ls.length < 61);
  f.el.addEventListener('click', (e) => {
    const l = e.target.closest('[data-leitura]'), m = e.target.closest('[data-mais-l]');
    if (l) { const x = ls.find((y) => y.id === Number(l.dataset.leitura)); f.fechar().then(() => anotar({ ...r, leituras: ls }, x)); }
    if (m) comBotao(m, async () => { const { lista } = await pedir('energia_leituras', { medidor: r.m.id, antes: ls.at(-1).quando }); ls = [...ls.slice(0, -1), ...lista]; ver(lista.length < 61); });
  });
}

/* ---------- contas: prevista e do talão ---------- */
const linhasConta = (r, x) => html`<div class="conta-luz"><div><span>Energia<small>${numWh(x.faturado)} kWh a R$ ${precoKwh(x.preco)}${x.minimo ? ', mínimo da ligação' : ''}</small></span>${din(x.energia)}</div>
  ${x.cores.some((c) => c !== 'verde') ? html`<div><span>Bandeira<small>${x.cores.map((c) => BANDEIRA[c][0].toLowerCase()).join(' e ')}</small></span>${din(x.adicional)}</div>` : html`<div><span>Bandeira<small>verde</small></span>${din(0)}</div>`}
  <div><span>Iluminação pública${x.ilum_kwh !== null && html`<small>R$ ${precoKwh(x.ilum_kwh)} por kWh</small>`}</span>${din(x.ilum)}</div><div class="total"><span>Total</span>${din(x.total)}</div></div>`;
function abrirContaPrevista(r) {
  const c = r.ciclo, k = r.contas.find((x) => x.id === c.conta);
  if (k) return abrirTalao(r, k);
  const f = folha(c.aberto ? 'Conta prevista' : 'Conta calculada', html`<div class="forma">${linhasConta(r, c.custo)}
    ${c.aberto && html`<div class="fatos-luz"><div><small>Fecha em</small><b>${curta(c.ate)}</b></div><div><small>Ritmo</small><b>${kwh(c.ritmo || 0)} por dia</b></div>${c.desde && html`<div><small>Lido desde</small><b>${curta(c.desde)}</b></div>`}</div>`}
    <button type="button" class="bt leve" data-t>${ic('coins')}Tarifa e iluminação</button></div>`, { classe: 'pequena' });
  $('[data-t]', f.el).addEventListener('click', () => f.fechar().then(() => editarTarifa(r, r.tarifa || {})));
}
function abrirTalao(r, k) {
  const fol = k.folga !== undefined, dc = k.calculado !== undefined && k.total != null ? k.total - k.calculado : null, dias = k.de && k.ate ? Math.round((dataLocal(k.ate) - dataLocal(k.de)) / 86400000) : 0;
  const parte = (n, v, s) => v != null && html`<div><span>${n}${s && html`<small>${s}</small>`}</span>${din(v)}</div>`, energia = k.total != null ? k.total - (k.ilum || 0) - (k.bandeira || 0) - (k.outros || 0) : null;
  const f = folha(nomeMes(k.mes), html`<div class="forma"><div class="total-grupo">${kwh(k.consumo)}${k.total != null && html`<small>${din(k.total)}</small>`}</div>
    ${k.total != null && (k.ilum != null || k.bandeira != null || k.outros != null) && html`<div class="conta-luz">${parte('Energia', energia, k.preco && `R$ ${precoKwh(k.preco)} por kWh`)}${parte('Bandeira', k.bandeira)}${parte('Iluminação pública', k.ilum)}${parte('Outros', k.outros)}<div class="total"><span>Total</span>${din(k.total)}</div></div>`}
    <div class="fatos-luz">${k.de && k.ate && html`<div><small>Período</small><b>${curta(k.de)} a ${curta(k.ate)}</b></div><div><small>Por dia</small><b>${kwh(k.consumo / Math.max(1, dias))}</b></div>`}${k.leitura_ate != null && html`<div><small>Leituras</small><b class="n livre">${k.leitura_de != null && html`${relogioDe(k.leitura_de)} a `}${relogioDe(k.leitura_ate)}</b></div>`}${k.vence && html`<div><small>Vencimento</small><b>${curta(k.vence)}</b></div>`}</div>
    ${(fol || (dc !== null && Math.abs(dc) > 0)) && html`<section class="bloco confere-luz"><header><h2>Conferência</h2></header><div class="papel fina">
      ${fol && html`<div class="item">${Math.abs(k.folga) < 3000 ? html`<span class="ok-luz">${ic('check')}</span>` : disco('warning-circle', '#C2293A', 'p')}<span class="meio"><b>${Math.abs(k.folga) < 3000 ? 'Leitura confere' : `${numWh(Math.abs(k.folga))} kWh a ${k.folga > 0 ? 'mais' : 'menos'} no talão`}</b><span class="sub"><span class="n livre">Talão ${relogioDe(k.leitura_ate)}</span><span class="n livre">Você ${numWh(k.relogio, 0)}</span></span></span></div>`}
      ${dc !== null && html`<div class="item">${Math.abs(dc) <= Math.max(100, k.total * .02) ? html`<span class="ok-luz">${ic('check')}</span>` : disco('warning-circle', '#D9A21B', 'p')}<span class="meio"><b>${Math.abs(dc) <= Math.max(100, k.total * .02) ? 'Valor confere' : html`${din(Math.abs(dc))} a ${dc > 0 ? 'mais' : 'menos'} que a sua tarifa`}</b><span class="sub"><span>Calculado ${din(k.calculado)}</span></span></span></div>`}</div></section>`}</div>`,
  { classe: 'pequena', botao: html`<button type="button" class="redondo" data-editar aria-label="Editar">${ic('pencil-simple')}</button><button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  f.el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-editar]')) f.fechar().then(() => editarTalao(r, k));
    if (e.target.closest('[data-apagar]')) {
      if (!await perguntar(`Apagar o talão de ${nomeMes(k.mes).toLowerCase()}?`, [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }])) return;
      try { await mudar('talao_apagar', { id: k.id }); await f.fechar(); avisar('Talão apagado', { acao: 'Desfazer', aoTocar: () => mudar('talao_salvar', { medidor: r.m.id, ...soTalao(k) }).catch(falhou) }); } catch (x) { falhou(x); }
    }
  });
}
const soTalao = (k) => Object.fromEntries(['mes', 'de', 'ate', 'leitura_de', 'leitura_ate', 'consumo', 'total', 'ilum', 'bandeira', 'outros', 'vence', 'proxima'].map((c) => [c, k[c]]));
function abrirTaloes(r) {
  const com = r.contas.slice(0, 12), t = com.reduce((s, k) => s + k.consumo, 0), rs = com.filter((k) => k.total != null), maior = com.reduce((a, b) => b.consumo > a.consumo ? b : a), menor = com.reduce((a, b) => b.consumo < a.consumo ? b : a);
  const f = folha('Talões', html`<div class="forma"><div class="fatos-luz"><div><small>${com.length} meses</small><b>${kwh(t)}</b></div>${rs.length > 0 && html`<div><small>Pago</small><b>${din(rs.reduce((s, k) => s + k.total, 0))}</b></div>`}<div><small>Média</small><b>${kwh(t / com.length)}</b></div><div><small>Maior</small><b>${maiusc(mesCurto(maior.mes, true))}, ${numWh(maior.consumo)}</b></div><div><small>Menor</small><b>${maiusc(mesCurto(menor.mes, true))}, ${numWh(menor.consumo)}</b></div></div><div class="papel fina">${r.contas.map(linhaTalao)}</div></div>`);
  f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-talao]'); if (b) f.fechar().then(() => abrirTalao(r, r.contas.find((c) => c.id === Number(b.dataset.talao)))); });
}
/** Números digitados com vírgula, no teclado do celular. */
const campoNum = (nome, rotulo, valor, extra = {}) => campo(nome, rotulo, { valor, inputmode: 'decimal', autocomplete: 'off', ...extra });
const deWh = (w) => w == null ? '' : (w / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 3, useGrouping: false });
const deCent = (c) => c == null ? '' : nf.format(c / 100);
const opcoesMes = (de, n, escolhido) => { const l = Array.from({ length: n }, (_, i) => somaMes(de, -i)); if (escolhido && !l.includes(escolhido)) l.push(escolhido); return l.map((m) => html`<option value="${m}" ${m === escolhido && new Trecho('selected')}>${nomeMes(m)}</option>`); };
function editarTalao(r, k = {}) {
  const ult = r.contas.find((c) => c.ate && c.id !== k.id && (!k.mes || c.mes < k.mes)), mes = k.mes || (r.contas.length ? somaMes(r.contas[0].mes, 1) : mesDe(hoje())), limite = somaMes(mesDe(hoje()), 1);
  const v = { de: k.de || ult?.ate || '', leitura_de: k.leitura_de ?? (!k.id && ult && (!k.de || k.de === ult.ate) ? ult.leitura_ate : null), ate: k.id ? k.ate || '' : k.ate && k.ate <= hoje() ? k.ate : '' };
  const novoM = !k.id || k.mes === r.contas[0]?.mes, usar = novoM && (!r.tarifa || r.tarifa.modo === 'cheio');
  const f = folha(k.id ? 'Editar talão' : 'Talão', html`<form class="forma"><label class="campo"><span>Mês</span><select name="mes">${opcoesMes(limite, 26, mes > limite ? limite : mes)}</select></label>
    <div class="dupla">${campo('de', 'Leitura anterior', { tipo: 'date', valor: v.de, max: hoje() })}${campoNum('leitura_de', 'No relógio', deWh(v.leitura_de))}</div>
    <div class="dupla">${campo('ate', 'Leitura atual', { tipo: 'date', valor: v.ate, max: hoje() })}${campoNum('leitura_ate', 'No relógio', deWh(k.leitura_ate))}</div>
    <div class="dupla">${campoNum('consumo', 'Consumo (kWh)', deWh(k.consumo), { required: true })}${campo('proxima', 'Próxima leitura', { tipo: 'date', valor: k.proxima || '' })}</div>
    <div class="dupla">${campo('total', 'Total a pagar', { valor: deCent(k.total), inputmode: 'numeric', autocomplete: 'off' })}${campo('ilum', 'Iluminação pública', { valor: deCent(k.ilum), inputmode: 'numeric', autocomplete: 'off' })}</div>
    <div class="dupla">${campo('bandeira', 'Bandeira', { valor: deCent(k.bandeira), inputmode: 'numeric', autocomplete: 'off' })}${campo('outros', 'Outros, multa, juros', { valor: deCent(k.outros), inputmode: 'numeric', autocomplete: 'off' })}</div>
    ${campo('vence', 'Vencimento', { tipo: 'date', valor: k.vence || '' })}
    <div class="preco-luz" hidden><span></span></div>
    ${novoM && html`<label class="marcar usa-luz" hidden><span>Usar este preço na previsão</span><input type="checkbox" class="chave" name="usar" ${usar && new Trecho('checked')}></label>`}
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`);
  const forma = $('form', f.el), e = forma.elements;
  let feito = !!k.id;
  for (const n of ['total', 'ilum', 'bandeira', 'outros']) ligarDinheiro(e[n], { negativo: n === 'outros', ao: () => ver() });
  const cent = (n) => e[n].value === '' ? null : lerDin(e[n].value);
  const ver = () => {
    const a = lerWh(e.leitura_de.value), b = lerWh(e.leitura_ate.value);
    if (!feito && a !== null && b !== null && b >= a) e.consumo.value = deWh(b - a);
    const w = lerWh(e.consumo.value), t = cent('total'), p = w && t ? Math.round((t - (cent('ilum') || 0) - (cent('bandeira') || 0) - (cent('outros') || 0)) * 1e7 / Math.max(w, r.m.minimo * 1000)) : 0;
    $('.preco-luz', f.el).hidden = !(p > 0);
    if (p > 0) por($('.preco-luz span', f.el), html`R$ <b class="n">${precoKwh(p)}</b> por kWh`);
    const us = $('.usa-luz', f.el); if (us) us.hidden = !(p > 0);
  };
  e.consumo.addEventListener('input', () => { feito = e.consumo.value !== ''; });
  forma.addEventListener('input', ver);
  // A próxima leitura costuma vir um mês depois.
  e.ate.addEventListener('change', () => { if (e.ate.value && !e.proxima.value) e.proxima.value = somaDia(e.ate.value, 30); });
  ver();
  ligarForma(forma, async (d) => {
    const x = await mudar('talao_salvar', { medidor: r.m.id, id: k.id, mes: d.mes, de: d.de, ate: d.ate, proxima: d.proxima, vence: d.vence, leitura_de: lerWh(d.leitura_de), leitura_ate: lerWh(d.leitura_ate), consumo: lerWh(d.consumo), total: cent('total'), ilum: cent('ilum'), bandeira: cent('bandeira'), outros: cent('outros'), usar: !!d.usar && !$('.usa-luz', f.el)?.hidden });
    await f.fechar();
    avisar(x.tarifa ? 'Salvo, com o preço do kWh' : 'Salvo');
  });
}
/** O histórico que vem no talão: um campo de consumo e um de valor para cada mês. */
function mesesAnteriores(r) {
  const base = somaMes(mesDe(hoje()), -1), meses = Array.from({ length: 12 }, (_, i) => somaMes(base, -i)), tem = new Map(r.contas.map((c) => [c.mes, c]));
  const f = folha('Meses anteriores', html`<form class="forma"><div class="meses-luz"><div class="cab"><span></span><span>kWh</span><span>Total R$</span></div>${meses.map((m) => html`<div data-m="${m}"><span>${maiusc(mesCurto(m, true))}</span><input name="c${m}" inputmode="numeric" autocomplete="off" value="${deWh(tem.get(m)?.consumo)}" aria-label="Consumo de ${nomeMes(m)}" enterkeyhint="next"><input name="t${m}" inputmode="numeric" autocomplete="off" value="${deCent(tem.get(m)?.total)}" aria-label="Total de ${nomeMes(m)}" enterkeyhint="next"></div>`)}</div>
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`, { classe: 'pequena' });
  const forma = $('form', f.el);
  meses.forEach((m) => ligarDinheiro(forma.elements['t' + m]));
  forma.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || !e.target.matches('.meses-luz input')) return; e.preventDefault(); const l = $$('.meses-luz input', forma), n = l[l.indexOf(e.target) + 1]; n ? n.focus() : e.target.blur(); });
  ligarForma(forma, async (d) => {
    const x = await mudar('taloes_salvar', { medidor: r.m.id, meses: meses.map((m) => ({ mes: m, consumo: lerWh(d['c' + m]), total: d['t' + m] === '' ? null : lerDin(d['t' + m]) })) });
    await f.fechar();
    avisar(x.quantos ? `${x.quantos} ${x.quantos > 1 ? 'meses salvos' : 'mês salvo'}` : 'Nada mudou');
  });
}

/* ---------- medidor, tarifa e bandeira ---------- */
function escolherMedidor(r) {
  const f = folha('Medidor', html`<div>${r.medidores.map((m) => html`<button type="button" class="item" data-m="${m.id}">${disco('gauge', '#C77700', 'p')}<span class="meio"><b>${m.nome}</b></span>${m.id === r.m.id && ic('check', 'receita')}</button>`)}<button type="button" class="item" data-novo>${disco('plus', '#64748B', 'p')}<span class="meio"><b>Outro medidor</b></span></button></div>`, { classe: 'pequena' });
  f.el.addEventListener('click', (e) => {
    const m = e.target.closest('[data-m]');
    if (m) f.fechar().then(() => { luz.medidor = Number(m.dataset.m); luz.volta = 0; VJ.atualizar(false); });
    if (e.target.closest('[data-novo]')) f.fechar().then(() => editarMedidor());
  });
}
function abrirAcertos(r) {
  const linha = (d, icone, cor, nome, sub) => html`<button type="button" class="item" data-${new Trecho(d)}>${disco(icone, cor, 'p')}<span class="meio"><b>${nome}</b>${sub && html`<span class="sub"><span>${sub}</span></span>`}</span>${ic('caret-right')}</button>`;
  const f = folha('Medidor e tarifas', html`<div class="forma"><div class="papel fina">${linha('med', 'gauge', '#C77700', r.m.nome, r.m.empresa)}${linha('tar', 'coins', '#00845A', 'Tarifa e iluminação', r.tarifa && `R$ ${precoKwh(r.tarifa.preco)} por kWh`)}${linha('ban', 'flag', BANDEIRA[r.bandeira.cor][1], 'Bandeiras', BANDEIRA[r.bandeira.cor][0])}${linha('ant', 'chart-bar', '#3B6FE0', 'Meses anteriores')}</div></div>`, { classe: 'pequena' });
  const vai = { med: () => editarMedidor(r.m), tar: () => abrirTarifas(r), ban: () => abrirBandeiras(r), ant: () => mesesAnteriores(r) };
  f.el.addEventListener('click', (e) => { for (const k in vai) if (e.target.closest(`[data-${k}]`)) f.fechar().then(vai[k]); });
}
function editarMedidor(m = {}) {
  let meta = m.meta_tipo || 'kwh';
  const f = folha(m.id ? 'Medidor' : 'Novo medidor', html`<form class="forma">${campo('nome', 'Nome', { valor: m.nome || (luz.r?.m ? '' : 'Casa'), maxlength: 40, required: true, autocomplete: 'off' })}
    ${campo('empresa', 'Concessionária', { valor: m.empresa || '', maxlength: 60, autocomplete: 'off', list: 'empresas-luz' })}<datalist id="empresas-luz">${EMPRESAS_LUZ.map((e) => html`<option value="${e}"></option>`)}</datalist>
    <div><span class="rotulo">Ligação</span>${seg('minimo', LIGACAO.map(([v, n]) => [String(v), n]), String(m.minimo || 30))}</div>
    <label class="campo"><span>Dia da leitura</span><select name="dia" data-modo="dias"><option value="0">Pelo talão</option>${Array.from({ length: 31 }, (_, i) => html`<option value="${i + 1}" ${m.dia === i + 1 && new Trecho('selected')}>${i + 1}</option>`)}</select></label>
    ${m.id && html`<div><span class="rotulo">Meta do mês</span><div class="meta-campo">${seg('meta', [['kwh', 'kWh'], ['rs', 'R$']], meta, 'mini')}<label class="campo"><span class="so-leitor">Meta</span><input name="meta" autocomplete="off" inputmode="numeric" value="${meta === 'rs' ? deCent(m.meta) : deWh(m.meta)}" placeholder="Sem meta"></label></div></div>
      <label class="marcar"><span>Mostrar no Resumo</span><input type="checkbox" class="chave" name="no_resumo" ${m.no_resumo && new Trecho('checked')}></label>`}
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`, { classe: 'pequena', botao: m.id && html`<button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  const forma = $('form', f.el), i = forma.elements.meta;
  $$('.seg', f.el).forEach((s) => ligarSeg(s, (v) => { if (s.dataset.seg === 'meta') { meta = v; i.value = ''; i.focus(); } }));
  i?.addEventListener('input', () => { if (meta === 'rs') { const v = lerDin(i.value); i.value = v ? nf.format(v / 100) : ''; } });
  $('[data-apagar]', f.el)?.addEventListener('click', async () => {
    if (!await perguntar(`Apagar ${m.nome}?`, [{ nome: 'Apagar tudo deste medidor', valor: 1, cl: 'leve perigo' }], 'Leituras, talões e tarifas saem juntos. Não tem volta.')) return;
    try { luz.medidor = 0; luz.volta = 0; await mudar('medidor_apagar', { id: m.id }); await f.fechar(); avisar('Medidor apagado'); } catch (e) { falhou(e); }
  });
  ligarForma(forma, async (d) => {
    const x = await pedir('medidor_salvar', { id: m.id, nome: d.nome, empresa: d.empresa, minimo: Number($('[data-seg=minimo]', f.el).dataset.valor), dia: Number(d.dia), no_resumo: !!d.no_resumo, meta_tipo: meta, meta: d.meta ? (meta === 'rs' ? lerDin(d.meta) : lerWh(d.meta)) : null });
    if (!m.id) { luz.medidor = x.id; luz.volta = 0; luz.r = null; }
    esquecer(); VJ.atualizar();
    await f.fechar();
    avisar('Salvo');
  });
}
function abrirTarifas(r) {
  if (!r.tarifas.length) return editarTarifa(r, {});
  const f = folha('Tarifas', html`<div class="forma"><div class="papel fina">${r.tarifas.map((t) => html`<button type="button" class="item" data-t="${t.id}">${disco('coins', '#00845A', 'p')}<span class="meio"><b>R$ ${precoKwh(t.preco)} por kWh</b><span class="sub"><span>Desde ${curta(t.desde)}</span></span></span>${t.id === r.tarifa.id && html`<span class="selo certo">Atual</span>`}${ic('caret-right')}</button>`)}</div><button type="button" class="bt leve" data-nova>${ic('plus')}Nova tarifa</button></div>`, { classe: 'pequena' });
  f.el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-t]');
    if (t) f.fechar().then(() => editarTarifa(r, r.tarifas.find((x) => x.id === Number(t.dataset.t))));
    if (e.target.closest('[data-nova]')) f.fechar().then(() => editarTarifa(r, { ...r.tarifa, id: 0, desde: hoje() }));
  });
}
/** As taxas da concessionária, como vêm no talão. */
function editarTarifa(r, t) {
  const pct = (v) => v ? (v / 1e4).toLocaleString('pt-BR', { maximumFractionDigits: 4 }) : '', mi = (v) => v ? (v / 1e6).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 6 }) : '', cem = (v) => (v / 1e4).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  const doTalao = r.contas.find((c) => c.preco && c.ilum != null), modo0 = t.modo || 'cheio', ilum0 = t.ilum_modo || 'fixo';
  const faixa = ([ate, v] = []) => html`<div class="faixa-luz"><input name="fa" inputmode="numeric" autocomplete="off" value="${ate || ''}" aria-label="Até quantos kWh"><span>kWh</span><input name="fv" inputmode="numeric" autocomplete="off" value="${v == null ? '' : nf.format(v / 100)}" aria-label="Valor da faixa"><button type="button" class="redondo" data-tira aria-label="Tirar faixa">${ic('x')}</button></div>`;
  const f = folha(t.id ? 'Tarifa' : 'Nova tarifa', html`<form class="forma">${campo('desde', 'Vale desde', { tipo: 'date', valor: t.desde || somaDia(hoje(), -30), required: true })}
    <div>${seg('modo', [['cheio', 'Preço com impostos'], ['partes', 'Tarifa e impostos']], modo0)}
      <div class="abre so-cheio ${modo0 === 'cheio' && 'on'}"><div>${campoNum('preco', 'Preço do kWh', modo0 === 'cheio' ? mi(t.preco) : '', { placeholder: '0,00' })}${doTalao && html`<button type="button" class="chip" data-usa="${doTalao.preco}">Do talão de ${nomeMes(doTalao.mes).toLowerCase()}: R$ ${precoKwh(doTalao.preco)}</button>`}</div></div>
      <div class="abre so-partes-luz ${modo0 === 'partes' && 'on'}"><div><div class="dupla">${campoNum('tusd', 'Tarifa ou TUSD', mi(t.tusd), { placeholder: '0,00' })}${campoNum('te', 'TE, se vier separada', mi(t.te))}</div><div class="tres-luz">${campoNum('icms', 'ICMS %', pct(t.icms))}${campoNum('pis', 'PIS %', pct(t.pis))}${campoNum('cofins', 'COFINS %', pct(t.cofins))}</div><div class="preco-luz"><span></span></div></div></div></div>
    <div><span class="rotulo">Iluminação pública</span>${seg('ilum', [['fixo', 'Valor fixo'], ['kwh', 'Por kWh'], ['faixas', 'Por faixa']], ilum0)}
      <div class="abre so-fixo ${ilum0 === 'fixo' && 'on'}"><div><label class="campo"><span class="so-leitor">Valor da iluminação</span><input name="ilum" inputmode="numeric" autocomplete="off" value="${ilum0 === 'fixo' && t.id !== undefined ? deCent(t.ilum) : ''}" placeholder="0,00"></label></div></div>
      <div class="abre so-ikwh ${ilum0 === 'kwh' && 'on'}"><div>${campoNum('ilum_kwh', 'Iluminação por kWh', ilum0 === 'kwh' ? mi(t.ilum) : '', { placeholder: '0,00' })}${r.ilum_kwh && html`<button type="button" class="chip" data-usa-i="${r.ilum_kwh}">Dos talões: R$ ${precoKwh(r.ilum_kwh)}</button>`}</div></div>
      <div class="abre so-faixas ${ilum0 === 'faixas' && 'on'}"><div><div class="faixas-luz"><div class="cab"><span>Até</span><span>R$</span></div><div class="lista-f">${(t.faixas?.length ? t.faixas : [[], []]).map(faixa)}</div></div><button type="button" class="bt texto" data-mais-f>${ic('plus')}Faixa</button></div></div></div>
    <div><span class="rotulo">Bandeira, por 100 kWh</span><div class="tres-luz">${campoNum('amarela', 'Amarela', cem(t.amarela ?? 18850))}${campoNum('vermelha1', 'Vermelha 1', cem(t.vermelha1 ?? 44630))}${campoNum('vermelha2', 'Vermelha 2', cem(t.vermelha2 ?? 78770))}</div></div>
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`, { botao: t.id > 0 && r.tarifas.length > 1 && html`<button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  const forma = $('form', f.el), e = forma.elements, valor = (n) => $(`[data-seg=${n}]`, f.el).dataset.valor, M = (n) => Math.round((lerNum(e[n].value) || 0) * 1e6), P = (n) => Math.round((lerNum(e[n].value) || 0) * 1e4);
  ligarDinheiro(e.ilum);
  const faixas = $('.lista-f', f.el), ligarFaixas = () => $$('[name=fv]', faixas).forEach((i) => { if (!i.dataset.on) { i.dataset.on = 1; ligarDinheiro(i); } });
  ligarFaixas();
  const ver = () => { const k = (1 - P('icms') / 1e6) * (1 - (P('pis') + P('cofins')) / 1e6), v = k > .1 ? (M('tusd') + M('te')) / k : 0; por($('.so-partes-luz .preco-luz span', f.el), v > 0 ? html`R$ <b class="n">${precoKwh(v)}</b> por kWh` : ''); };
  ver();
  forma.addEventListener('input', ver);
  $$('.seg', f.el).forEach((s) => ligarSeg(s, (v) => { if (s.dataset.seg === 'modo') { $('.so-cheio', f.el).classList.toggle('on', v === 'cheio'); $('.so-partes-luz', f.el).classList.toggle('on', v === 'partes'); } else { $('.so-fixo', f.el).classList.toggle('on', v === 'fixo'); $('.so-ikwh', f.el).classList.toggle('on', v === 'kwh'); $('.so-faixas', f.el).classList.toggle('on', v === 'faixas'); } }));
  f.el.addEventListener('click', async (x) => {
    const u = x.target.closest('[data-usa]'), tira = x.target.closest('[data-tira]');
    if (u) e.preco.value = mi(Number(u.dataset.usa));
    const ui = x.target.closest('[data-usa-i]');
    if (ui) e.ilum_kwh.value = mi(Number(ui.dataset.usaI));
    if (tira) tira.closest('.faixa-luz').remove();
    if (x.target.closest('[data-mais-f]')) { const m = document.createElement('div'); por(m, faixa()); faixas.append(m.firstElementChild); ligarFaixas(); $$('[name=fa]', faixas).at(-1).focus(); }
    if (x.target.closest('[data-apagar]') && await perguntar('Apagar esta tarifa?', [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }])) try { await mudar('tarifa_apagar', { id: t.id }); await f.fechar(); avisar('Tarifa apagada'); } catch (y) { falhou(y); }
  });
  ligarForma(forma, async (d) => {
    await mudar('tarifa_salvar', { medidor: r.m.id, id: t.id || undefined, desde: d.desde, modo: valor('modo'), preco: M('preco'), tusd: M('tusd'), te: M('te'), icms: P('icms'), pis: P('pis'), cofins: P('cofins'), ilum_modo: valor('ilum'), ilum: d.ilum === '' ? 0 : lerDin(d.ilum), ilum_kwh: M('ilum_kwh'),
      faixas: $$('.faixa-luz', faixas).map((l) => [Math.round(lerNum($('[name=fa]', l).value) || 0), lerDin($('[name=fv]', l).value)]).filter(([a]) => a > 0), amarela: Math.round((lerNum(d.amarela) || 0) * 1e4), vermelha1: Math.round((lerNum(d.vermelha1) || 0) * 1e4), vermelha2: Math.round((lerNum(d.vermelha2) || 0) * 1e4) });
    await f.fechar();
    avisar('Salvo');
  });
}
function abrirBandeiras(r) {
  const f = folha('Bandeiras', html`<div class="papel fina bandeiras-luz">${r.bandeiras.map((b) => html`<label class="item">${bandeirinha(b.cor)}<span class="meio"><b>${nomeMes(b.mes)}</b></span><select data-mes-b="${b.mes}" aria-label="Bandeira de ${nomeMes(b.mes)}">${Object.entries(BANDEIRA).map(([k, [n]]) => html`<option value="${k}" ${k === b.cor && new Trecho('selected')}>${n}</option>`)}</select></label>`)}</div>`, { classe: 'pequena' });
  f.el.addEventListener('change', async (e) => {
    const s = e.target.closest('[data-mes-b]');
    if (!s) return;
    try { await mudar('bandeira_salvar', { medidor: r.m.id, mes: s.dataset.mesB, cor: s.value }); $('.flamula', s.closest('.item')).style.setProperty('--c', BANDEIRA[s.value][1]); avisar('Salvo'); } catch (x) { falhou(x); }
  });
}

/* ---------- Resumo ---------- */
const resumoLuz = (x) => x && html`<section class="papel item luz-r"><button type="button" class="abrir" data-ir-para="energia" aria-label="Energia"></button>${disco('lightning', '#C77700')}<span class="meio"><b>${x.nome === 'Casa' ? 'Energia' : `Energia, ${x.nome}`}</b><span class="sub"><span>${x.ultima?.slice(0, 10) === hoje() ? x.hoje ? html`Hoje ${numWh(x.hoje)} kWh` : `Lido às ${x.ultima.slice(11, 16)}` : 'Sem leitura hoje'}</span></span></span><span class="fim">${x.total != null ? html`${din(x.total)}<small>previsto</small>` : x.previsto ? html`${kwh(x.previsto)}<small>previsto</small>` : ''}</span><button type="button" class="redondo" data-anotar-luz="${x.id}" aria-label="Anotar leitura">${ic('plus')}</button></section>`;
document.addEventListener('click', (e) => { const b = e.target.closest('[data-anotar-luz]'); if (b) anotarDe(Number(b.dataset.anotarLuz)); });
