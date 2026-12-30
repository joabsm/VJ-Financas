'use strict';
/* Combustível: quilometragem, abastecimentos, rendimento por tanque, autonomia, preço do litro e postos.
   Litros em ml, preço do litro em milésimos de real, dinheiro em centavos. */
const comb = { veiculo: 0, volta: 0, perfil: 0, ver: 'rs', r: null };
const VEICULO = { carro: ['Carro', 'car'], moto: ['Moto', 'motorcycle'], outro: ['Outro', 'truck'] };
const COMBUSTIVEL = { gasolina: ['Gasolina', '--c-gas'], aditivada: ['Aditivada', '--c-adi'], etanol: ['Etanol', '--c-eta'], diesel: ['Diesel', '--c-die'], gnv: ['GNV', '--c-adi'], mistura: ['Mistura', '--c-mix'] };
const COMB_USA = { flex: ['Flex', ['gasolina', 'aditivada', 'etanol']], gasolina: ['Gasolina', ['gasolina', 'aditivada']], etanol: ['Etanol', ['etanol']], diesel: ['Diesel', ['diesel']], gnv: ['GNV e líquido', ['gnv', 'gasolina', 'etanol']] };
const corComb = (c) => `var(${COMBUSTIVEL[c][1]})`;
const inteiro = (n) => Math.round(n).toLocaleString('pt-BR');
const kmTx = (n, cl = '') => html`<span class="n livre ${cl}">${inteiro(n)}<span class="un">km</span></span>`;
const numLitros = (ml, casas = 1) => (ml / 1000).toLocaleString('pt-BR', { maximumFractionDigits: casas });
const unLitros = (c) => c === 'gnv' ? 'm³' : 'L';
const precoLitro = (m) => (m / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const unKml = (v) => v.usa === 'gnv' ? 'km/m³' : 'km/l';
const kmlTx = (n, v, aprox) => html`<span class="n livre">${aprox && html`<span class="un">≈ </span>`}${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}<span class="un">${unKml(v)}</span></span>`;
const porKm = (c) => html`<span class="n"><span class="rs">R$</span>${(c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>`;

/* ---------- tela ---------- */
let pedidoComb = 0;
async function telaComb(el, acao, mudou) {
  if (comb.perfil !== VJ.e.perfil) Object.assign(comb, { perfil: VJ.e.perfil, veiculo: 0, volta: 0, r: null });
  if (mudou) { comb.volta = 0; comb.r = null; }
  if (mudou || !$('.hero-luz', el)) cenaConsumo(el, 'Veículo', tocarComb);
  const eu = ++pedidoComb;
  let r;
  try { r = await buscar('comb' + comb.veiculo, 'combustivel', { veiculo: comb.veiculo }); } catch (e) { if (eu === pedidoComb && noConsumo('combustivel')) semDados(e); return; }
  if (eu !== pedidoComb || !noConsumo('combustivel')) return;
  const velho = comb.r;
  comb.r = r;
  desenharComb(el, r, velho);
  if (acao === 'abastecer') r.v ? abastecer(r) : editarVeiculo();
}
function tocarComb(e) {
  const x = (s) => e.target.closest(s), r = comb.r;
  let b;
  if (x('[data-novo-veiculo]')) return editarVeiculo();
  if (x('[data-novo-medidor]')) return editarMedidor();
  if (r && x('[data-medidores]')) return escolherConsumo(r);
  if (!r?.v) return;
  if (x('[data-abastecer]')) abastecer(r);
  else if (x('[data-km]')) anotarKm(r);
  else if (x('[data-acertos]') || x('[data-tanque]')) editarVeiculo(r.v);
  else if ((b = x('[data-volta]'))) { comb.volta = Number(b.dataset.volta); desenharComb($('#tela'), r, r); }
  else if (x('[data-qual-comb]')) etanolOuGasolina(r);
  else if (x('[data-todos-ab]')) abrirAbastecimentos(r);
  else if ((b = x('[data-ab]'))) abrirRegistro(r, r.lista.find((k) => k.id === Number(b.dataset.ab)));
}
const mesVazio = (mes) => ({ mes, gasto: 0, litros: 0, vezes: 0, km: null, kml: null });
function desenharComb(el, r, velho) {
  const cena = $('.cena-luz', el), corpo = $('#corpo-luz', el);
  $('[data-acertos]', el).hidden = !r.v;
  if (!r.v) return consumoVazio(cena, corpo, r, 'combustivel');
  corpo.hidden = false; corpo.className = 'pagina duas de-comb';
  const ha = r.meses.length, m = r.meses[ha - 1 - comb.volta] || mesVazio(mesDe(hoje())), antes = $('.mostrador', cena)?.dataset.n, media = m.kml ?? (comb.volta ? null : r.media?.kml), aprox = m.kml === null && r.media?.aprox;
  por(cena, html`<div class="topo-luz"><button type="button" class="nome-luz" data-medidores><h2>${r.veiculos.length > 1 ? r.v.nome : 'Combustível'}</h2>${ic('caret-down')}</button>
      <div class="ciclo-luz"><button type="button" class="redondo ${comb.volta + 1 >= ha && 'some'}" data-volta="${comb.volta + 1}" aria-label="Mês anterior">${ic('caret-left')}</button><span>${nomeMes(m.mes)}</span><button type="button" class="redondo ${!comb.volta && 'some'}" data-volta="${comb.volta - 1}" aria-label="Próximo mês">${ic('caret-right')}</button></div></div>
    <div class="trio trio-luz"><div><small>Rodados</small>${m.km === null ? html`<span class="n livre">–</span>` : kmTx(m.km)}</div><div class="g"><small>Gasto</small>${din(m.gasto)}</div><div><small>Média</small>${media == null ? html`<span class="n livre">–</span>` : kmlTx(media, r.v, aprox)}</div></div>
    ${!comb.volta && html`<div class="anota-luz"><button type="button" class="ver-relogio" data-km aria-label="Anotar quilometragem">${mostrador(r.km ? r.km.km * 1000 : null, { un: 'km' })}<span class="un-m">km</span></button><div class="sob-luz"><small>${r.km ? nomeDia(r.km.data) + (r.km.data < somaDia(hoje(), -6) ? '/' + r.km.data.slice(5, 7) : '') : 'Sem registro'}</small><button type="button" class="bt nova-luz de-comb" data-abastecer>${ic('gas-pump')}Abastecer</button></div></div>`}`);
  const q = $('.mostrador', cena);
  if (q && velho?.v?.id === r.v.id) girar(q, antes);
  corpoComb(corpo, r, m);
}
/** O ponteiro do painel: quanto deve ter no tanque. */
function ponteiro(t) {
  const f = Math.max(0, Math.min(1, t.litros / t.cabe)), baixo = f <= .125, arco = 'M16 100A84 84 0 0 1 184 100', risco = (k) => { const a = Math.PI * (1 - k), c = Math.cos(a), s = Math.sin(a), d = k % .5 ? 66 : 62; return `M${(100 + 71 * c).toFixed(1)} ${(100 - 71 * s).toFixed(1)}L${(100 + d * c).toFixed(1)} ${(100 - d * s).toFixed(1)}`; };
  return html`<svg class="ponteiro ${baixo && 'baixo'}" viewBox="0 0 200 122" role="img" aria-label="Cerca de ${numLitros(t.litros, 0)} de ${numLitros(t.cabe, 0)} litros"><path d="${arco}" class="fundo-p" pathLength="100"/><path d="${arco}" class="reserva-p" pathLength="100" stroke-dasharray="12.5 100"/>${f > .015 && html`<path d="${arco}" class="cheio-p" pathLength="100" stroke-dasharray="${(f * 100).toFixed(1)} 101"/>`}
    <path d="${[0, .25, .5, .75, 1].map(risco).join('')}" class="riscos-p"/><g class="agulha" data-g="${(f * 180 - 90).toFixed(1)}" transform="rotate(${(f * 180 - 90).toFixed(1)} 100 100)"><path d="M100 34L104.500 100H95.500Z"/></g><circle cx="100" cy="100" r="9" class="eixo-p"/><text x="16" y="120" text-anchor="middle">0</text><text x="100" y="52" text-anchor="middle" class="meio-p">½</text><text x="184" y="120" text-anchor="middle">1</text></svg>`;
}
/** Até que preço o etanol compensa: pelo rendimento do próprio carro, ou pelos 70% de costume. */
const razaoEtanol = (r) => r.por.etanol && r.por.gasolina ? { v: r.por.etanol.kml / r.por.gasolina.kml, meu: true } : { v: .7, meu: false };
const gasolinaDe = (p) => [p.gasolina, p.aditivada].filter(Boolean).sort((a, b) => a.data < b.data ? 1 : -1)[0];
function corpoComb(el, r, m) {
  const ab = r.lista.filter((l) => l.litros), v = r.v, atual = !comb.volta, ha = r.meses.length, i = ha - 1 - comb.volta, ant = r.meses[i - 1], t = atual && r.tanque;
  const cheios = r.meses.slice(Math.max(0, i - 6), Math.max(0, i)).filter((k) => k.vezes), medio = cheios.length > 1 && { km: cheios.reduce((s, k) => s + (k.km || 0), 0) / cheios.length, gasto: cheios.reduce((s, k) => s + k.gasto, 0) / cheios.length };
  const base = atual && r.previsto ? r.previsto.gasto : m.gasto, comp = (nome, k, com = true) => html`<div class="lc"><span>${nome}</span>${k.km == null ? html`<span></span>` : kmTx(k.km)}<span class="v">${din(k.gasto)}</span>${(com && varia(base, k.gasto, -1)) || html`<span></span>`}</div>`;
  const pe = r.precos.etanol, pg = gasolinaDe(r.precos), flex = COMB_USA[v.usa][1].includes('etanol') && COMB_USA[v.usa][1].includes('gasolina'), rz = razaoEtanol(r), linhasPor = Object.entries(r.por);
  const falta = [[!r.km, 'data-km', 'gauge', 'Quilometragem de agora'], [!ab.length, 'data-abastecer', 'gas-pump', 'Primeiro abastecimento'], [!v.tanque, 'data-tanque', 'drop', 'Tamanho do tanque']];
  const barato = r.postos.map((p) => ({ p, x: gasolinaDe(p.precos) || Object.values(p.precos)[0] })).filter(({ x }) => x.data >= somaDia(hoje(), -45)).sort((a, b) => a.x.preco - b.x.preco);
  const precos = ab.filter((l) => l.preco).length > 1;
  por(el, html`<div class="folga">
    ${atual && falta.slice(0, 2).some(([f]) => f) && html`<section class="papel comecar-luz">${falta.map(([f, at, icone, nome]) => html`<button type="button" class="item ${!f && 'feito'}" ${new Trecho(at)}>${f ? disco(icone, '#0082A8', 'p') : html`<span class="ok-luz">${ic('check')}</span>`}<span class="meio"><b>${nome}</b></span>${ic('caret-right')}</button>`)}</section>`}
    ${atual && ab.length > 0 && html`<section class="bloco o-1"><header><h2>Tanque</h2></header><div class="papel">${t ? html`<div class="tanque-c"><div>${ponteiro(t)}</div><div class="anda-c"><span class="alcance">${kmTx(t.km)}</span><small>de autonomia</small><b>${numLitros(t.litros, 0)} de ${numLitros(t.cabe, 0)} ${unLitros(v.usa)}</b>${t.quando && html`<span class="${t.quando <= somaDia(hoje(), 1) && 'despesa'}">${t.quando <= hoje() ? 'Hora de abastecer' : `Abastecer até ${Number(t.quando.slice(8))} ${mesCurto(t.quando)}`}</span>`}</div></div>` : !v.tanque ? html`<button type="button" class="item" data-tanque>${disco('drop', '#0082A8', 'p')}<span class="meio"><b>Tamanho do tanque</b></span>${ic('caret-right')}</button>` : html`<div class="espera-luz">${ic('gas-pump')}<span>${r.media ? 'Falta um tanque cheio' : 'Falta o segundo tanque cheio'}</span></div>`}
      ${flex && html`<button type="button" class="item linha-luz" data-qual-comb>${disco('scales', '#7F9A10', 'p')}<span class="meio"><b>Etanol ou gasolina</b></span>${pe && pg && html`<span class="selo certo">${pe.preco / pg.preco <= rz.v ? 'Etanol' : 'Gasolina'}</span>`}${ic('caret-right')}</button>`}</div></section>`}
    ${(r.trechos.length > 0 || r.media) && html`<section class="bloco o-2"><header><h2>Rendimento</h2></header><div class="papel">
      ${r.trechos.length > 1 && html`<div class="graf" data-g-kml></div>`}<div class="rende-c">${(linhasPor.length ? linhasPor : [['', r.media]]).map(([c, x]) => html`<div>${c ? html`<i style="background:${corComb(c)}"></i><span>${COMBUSTIVEL[c][0]}</span>` : html`<i class="nada-c"></i><span>Média</span>`}${kmlTx(x.kml, v, x.aprox)}<span class="v">${porKm(x.por_km)}<small>por km</small></span></div>`)}</div></div></section>`}
    ${ab.length > 0 && html`<section class="bloco o-3"><header><h2>${nomeMes(m.mes)}</h2></header><div class="papel"><div class="compara-luz so-c"><div class="lc agora"><span>${atual ? 'Até agora' : 'No mês'}</span>${m.km === null ? html`<span></span>` : kmTx(m.km)}<span class="v">${din(m.gasto)}</span><span></span></div>${atual && r.previsto && comp('Previsto', r.previsto, false)}${ant && comp(nomeMes(ant.mes), ant)}${medio && comp('Média', medio)}</div>
      ${m.litros > 0 && html`<div class="fatos-luz fatos-c"><div><small>Abastecimentos</small><b>${m.vezes}</b></div><div><small>${v.usa === 'gnv' ? 'Volume' : 'Litros'}</small><b>${numLitros(m.litros)}</b></div><div><small>Preço médio</small><b><span class="n">R$ ${precoLitro(Math.round(m.gasto * 10000 / m.litros / 10) * 10)}</span></b></div></div>`}</div></section>`}
    ${r.meses.filter((k) => k.vezes).length > 1 && html`<section class="bloco o-5"><header><h2>Por mês</h2>${seg('comb-mes', [['rs', 'R$'], ['km', 'km'], ['l', unLitros(v.usa)]], comb.ver, 'mini')}</header><div class="papel graf" data-g-meses></div></section>`}
  </div><div class="folga">
    ${precos && html`<section class="bloco o-4"><header><h2>Preço do ${v.usa === 'gnv' ? 'combustível' : 'litro'}</h2></header><div class="papel"><div class="graf" data-g-precos></div><div class="legenda precos-c">${Object.entries(r.precos).map(([c, x]) => html`<div style="--c:${corComb(c)}">${COMBUSTIVEL[c][0]} <b class="n">${precoLitro(x.preco)}</b></div>`)}</div></div></section>`}
    ${r.postos.length > 0 && html`<section class="bloco o-7"><header><h2>Postos</h2></header><div class="papel">${r.postos.slice(0, 6).map((p) => { const [c, x] = Object.entries(p.precos).sort((a, b) => a[1].data < b[1].data ? 1 : -1)[0]; return html`<div class="item">${disco('storefront', '#0082A8', 'p')}<span class="meio"><b>${p.nome}</b><span class="sub"><span class="fixo">${curta(x.data)}</span>${barato.length > 1 && barato[0].p === p && html`<span class="selo certo">Menor preço</span>`}${p.kml && html`<span>${p.kml.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${unKml(v)}</span>`}</span></span><span class="fim"><span class="n"><span class="rs">R$</span>${precoLitro(x.preco)}</span><small>${COMBUSTIVEL[c][0]}</small></span></div>`; })}</div></section>`}
    ${r.lista.length > 0 && html`<section class="bloco o-6"><header><h2>Abastecimentos</h2>${r.lista.length > 6 && html`<button type="button" class="bt texto" data-todos-ab>Ver todos</button>`}</header><div class="papel">${r.lista.slice(0, 6).map((l) => linhaRegistro(l, v))}</div></section>`}
  </div>`);
  const g = (n) => $(`[data-g-${n}]`, el);
  if (g('kml')) {
    const l = r.trechos.slice(-14), md = r.media.kml * 100;
    graficoColunas(g('kml'), l.map((k, j) => ({ k, v: Math.round(k.kml * 100), cor: corComb(k.comb), rotulo: (l.length - 1 - j) % (l.length < 8 ? 1 : innerWidth < 380 ? 3 : 2) === 0 ? k.data.slice(8) + '/' + k.data.slice(5, 7) : '' })), { alto: 190, titulo: 'Rendimento de cada tanque', f: eixoKwh, media: md, largura: 26,
      dica: ({ k }) => html`<b>${curta(k.de)} a ${curta(k.data)}</b><div style="--c:${corComb(k.comb)}"><span>${COMBUSTIVEL[k.comb][0]}</span>${kmlTx(k.kml, v)}</div><div class="sem"><span>${inteiro(k.km)} km com ${numLitros(k.litros)} ${unLitros(v.usa)}</span></div><div class="sem"><span>Por km</span>${porKm(k.custo / k.km)}</div>` });
  }
  const dosMeses = () => {
    const c = comb.ver, l = r.meses.slice(-13), val = (k) => c === 'rs' ? k.gasto : c === 'km' ? k.km : k.litros / 1000, alvo = g('meses'), novo = alvo.cloneNode(false), com = l.slice(0, -1).filter((k) => val(k));
    alvo.replaceWith(novo);
    graficoColunas(novo, l.map((k) => ({ k, v: val(k), forte: k.mes === m.mes, rotulo: l.length > 9 && innerWidth < 480 ? mesCurto(k.mes)[0].toUpperCase() : mesCurto(k.mes) })), { alto: 190, titulo: 'Combustível por mês', f: c === 'rs' ? curtoN : (x) => inteiro(x), cl: c === 'rs' ? '' : 'livre', media: com.length > 2 ? com.reduce((s, k) => s + val(k), 0) / com.length : 0,
      dica: ({ k }) => html`<b>${nomeMes(k.mes)}</b><div style="--c:var(--luz)"><span>Gasto</span>${din(k.gasto)}</div>${k.km !== null && html`<div class="sem"><span>Rodados</span>${kmTx(k.km)}</div>`}<div class="sem"><span>${v.usa === 'gnv' ? 'Volume' : 'Litros'}</span><span class="n livre">${numLitros(k.litros)}</span></div>${k.kml && html`<div class="sem"><span>Média</span>${kmlTx(k.kml, v)}</div>`}` });
  };
  if (g('meses')) { dosMeses(); ligarSeg($('.seg', el), (x) => { comb.ver = x; dosMeses(); }); }
  if (g('precos')) graficoPrecos(g('precos'), ab.filter((l) => l.preco).slice(0, 40).reverse());
  const ag = $('.agulha', el);
  if (ag && !calmo && el.dataset.agulha !== ag.dataset.g) gsap.fromTo(ag, { attr: { transform: `rotate(${el.dataset.agulha || -90} 100 100)` } }, { attr: { transform: `rotate(${ag.dataset.g} 100 100)` }, duration: 1.1, ease: 'back.out(1.1)' });
  if (ag) el.dataset.agulha = ag.dataset.g;
}
/** O preço de cada combustível no tempo, com um ponto por abastecimento. */
function graficoPrecos(el, l) {
  const dias = [...new Set(l.map((k) => k.data))], t = (d) => dataLocal(d).getTime(), t0 = t(dias[0]), t1 = Math.max(t0 + 864e5, t(dias.at(-1))), cs = [...new Set(l.map((k) => k.combustivel))], vs = l.map((k) => k.preco / 10), lo = Math.min(...vs), hi = Math.max(...vs), folga = Math.max(8, (hi - lo) * .15), marcas = marcasEixo(Math.max(0, lo - folga), hi + folga), f = (x) => (x / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  quadroGrafico(el, 196, (svg, L, A, entra) => {
    const esq = margemLuz(marcas, f), topo = 16, pe = A - 30, a = marcas[0], b = marcas.at(-1), Y = (x) => pe - (x - a) / (b - a) * (pe - topo), X = (d) => esq + 12 + (t(d) - t0) / (t1 - t0) * (L - 14 - esq - 24), vao = Math.max(52, (L - esq) / (L < 420 ? 4 : 6) * .8);
    svg.setAttribute('aria-label', 'Preço do litro');
    let fim = 1e9;
    const rot = [...dias].reverse().filter((d) => { const x = X(d); if (fim - x < vao) return false; fim = x; return true; });
    svg.innerHTML = juntar(html`${marcas.map((m) => html`<path d="M${esq} ${Y(m).toFixed(1)}H${L - 14}" stroke="var(--traco)"/><text class="n" x="${esq - 8}" y="${(Y(m) + 4).toFixed(1)}" text-anchor="end">${f(m)}</text>`)}<g class="guia"></g>
      ${cs.map((c) => { const p = l.filter((k) => k.combustivel === c).map((k) => [X(k.data), Y(k.preco / 10)]); return html`${p.length > 1 && html`<path class="l" d="M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}" fill="none" stroke="${corComb(c)}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" pathLength="1"/>`}${p.map(([x, y]) => html`<circle class="p" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.500" fill="${corComb(c)}" stroke="var(--papel)" stroke-width="2"/>`)}`; })}
      ${rot.map((d) => html`<text x="${X(d).toFixed(1)}" y="${A - 9}" text-anchor="middle">${d.slice(8)}/${d.slice(5, 7)}</text>`)}`);
    if (entra) { gsap.fromTo($$('.l', svg), { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: .8, ease: 'power2.inOut', clearProps: 'all' }); gsap.from($$('.p', svg), { opacity: 0, delay: .3, duration: .3, stagger: .02 }); }
    return { n: dias.length, x: (j) => X(dias[j]), topo, pe, pontos: (j) => l.filter((k) => k.data === dias[j]).map((k) => [Y(k.preco / 10), corComb(k.combustivel)]),
      dica: (j) => html`<b>${curta(dias[j])}</b>${l.filter((k) => k.data === dias[j]).map((k) => html`<div style="--c:${corComb(k.combustivel)}"><span>${COMBUSTIVEL[k.combustivel][0]}</span><span class="n"><span class="rs">R$</span>${precoLitro(k.preco)}</span></div>${k.posto && html`<div class="sem"><span>${k.posto}</span></div>`}`)}` };
  });
}
/** Uma linha do histórico: abastecimento ou só a quilometragem. */
const linhaRegistro = (l, v) => l.litros ? html`<div class="item"><button type="button" class="abrir" data-ab="${l.id}" aria-label="Abastecimento de ${curta(l.data)}"></button><span class="disco p" style="--c:${corComb(l.combustivel)}">${ic('gas-pump')}</span><span class="meio"><b>${l.posto || COMBUSTIVEL[l.combustivel][0]}</b><span class="sub"><span class="fixo">${curta(l.data)}</span><span class="fixo">${numLitros(l.litros)} ${unLitros(l.combustivel)}</span>${l.km !== null && html`<span class="n livre km-c">${inteiro(l.km)} km</span>`}</span></span><span class="fim">${din(l.total)}${l.kml && html`<small>${kmlTx(l.kml, v)}</small>`}</span></div>`
  : html`<div class="item"><button type="button" class="abrir" data-ab="${l.id}" aria-label="Quilometragem de ${curta(l.data)}"></button>${disco('gauge', '#64748B', 'p')}<span class="meio"><b class="n livre">${inteiro(l.km)} km</b><span class="sub"><span class="fixo">${curta(l.data)}</span>${l.obs && html`<span>${l.obs}</span>`}</span></span><span class="fim">${l.dif > 0 && html`<span class="n livre">+${inteiro(l.dif)}<span class="un">km</span></span>`}</span></div>`;
function abrirAbastecimentos(r) {
  const meses = new Map();
  r.lista.forEach((l) => { const m = mesDe(l.data); if (!meses.has(m)) meses.set(m, []); meses.get(m).push(l); });
  const f = folha('Abastecimentos', html`<div class="dias">${[...meses].map(([m, ls]) => html`<section><div class="dia"><span>${nomeMes(m)}</span>${ls.some((l) => l.total) && din(ls.reduce((s, l) => s + l.total, 0))}</div><div class="papel fina">${ls.map((l) => linhaRegistro(l, r.v))}</div></section>`)}</div>`);
  f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-ab]'); if (b) f.fechar().then(() => abrirRegistro(r, r.lista.find((k) => k.id === Number(b.dataset.ab)))); });
}
const soRegistro = (r, k) => ({ veiculo: r.v.id, so_km: !k.litros, ...Object.fromEntries(['data', 'km', 'litros', 'total', 'preco', 'combustivel', 'cheio', 'pulou', 'posto', 'obs'].map((c) => [c, k[c]])) });
function abrirRegistro(r, k) {
  if (!k.litros) return anotarKm(r, k);
  const v = r.v, fato = (n, x) => html`<div><small>${n}</small><b>${x}</b></div>`;
  const f = folha(k.posto || 'Abastecimento', html`<div class="forma"><div class="total-grupo">${din(k.total)}<small>${numLitros(k.litros, 3)} ${unLitros(k.combustivel)} de ${COMBUSTIVEL[k.combustivel][0].toLowerCase()}</small></div>
    <div class="fatos-luz">${fato('Data', curta(k.data))}${fato(k.combustivel === 'gnv' ? 'Preço do m³' : 'Preço do litro', html`<span class="n">R$ ${precoLitro(k.preco)}</span>`)}${k.km !== null && fato('Quilometragem', html`<span class="n livre">${inteiro(k.km)}</span>`)}${k.dif > 0 && fato('Desde o anterior', kmTx(k.dif))}${k.kml && fato('Rendimento', kmlTx(k.kml, v))}${fato('Tanque', k.cheio ? 'Completou' : 'Parcial')}</div>
    ${k.obs && html`<p>${k.obs}</p>`}<section class="bloco"><header><h2>Nas despesas</h2></header>${despesaDe(k.despesa, k.total)}</section></div>`,
  { classe: 'pequena', botao: html`<button type="button" class="redondo" data-editar aria-label="Editar">${ic('pencil-simple')}</button><button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  ligarDespesa(f, 'abastecimento', k);
  f.el.addEventListener('click', (e) => {
    if (e.target.closest('[data-editar]')) f.fechar().then(() => abastecer(r, k));
    if (e.target.closest('[data-apagar]')) apagarComDespesa(f, `Apagar o abastecimento de ${curta(k.data)}?`, 'abastecer_apagar', k, 'Abastecimento apagado', () => mudar('abastecer_salvar', { ...soRegistro(r, k), certo: true, lancamento: k.despesa?.id, so_ligar: true }));
  });
}

/* ---------- anotar ---------- */
/** O registro de quilometragem logo antes de um dia, sem contar o que está aberto. */
const kmAntes = (r, dia, id) => r.lista.find((l) => l.id !== id && l.km !== null && l.data <= dia);
/** Salva e, se um número parece trocado, confere com a pessoa. Devolve null se ela quis corrigir. */
async function salvarRegistro(d) {
  for (let certo = false, pulou = d.pulou; ;) {
    try { return await mudar('abastecer_salvar', { ...d, certo, pulou }); } catch (e) {
      if (!(e instanceof Recusa) || !String(e.tipo).startsWith('confere')) throw e;
      const s = await perguntar('Confere?', [{ nome: 'Está certo', valor: 1 }, ...(e.tipo === 'confere_litros' ? [{ nome: 'Faltou anotar um abastecimento', valor: 2 }] : []), { nome: 'Corrigir', valor: 0, cl: 'texto' }], e.message);
      if (!s) return null;
      certo = true;
      if (s === 2) pulou = true;
    }
  }
}
/** Só a quilometragem, no teclado grande. */
function anotarKm(r, k = null) {
  let txt = k ? String(k.km) : '', novo = !!k;
  const f = folha(k ? 'Editar quilometragem' : 'Quilometragem', html`<form class="forma leitura-luz de-comb"><div class="visor-luz"><div class="m"></div><div class="dif-luz" role="status" aria-live="polite"></div></div>
    <div class="quando-luz"><button type="button" class="chip" data-dia>${ic('calendar-blank')}<span></span></button></div><div class="campos-luz"><label class="campo" hidden><span>Data</span><input type="date" name="data" value="${k?.data || hoje()}" max="${hoje()}" min="2000-01-01" required></label></div>
    ${tecladoLuz(false)}<button class="bt cheio largo" type="submit">Salvar</button></form>`, { classe: 'pequena de-leitura', botao: k && html`<button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  const forma = $('form', f.el), dia = forma.elements.data, caixa = dia.closest('.campo');
  const ver = () => {
    const b = kmAntes(r, dia.value || hoje(), k?.id), { v, herda } = completarLeitura(txt, k || !b ? null : b.km * 1000);
    por($('.m', f.el), mostrador(v ?? (b && !k ? b.km * 1000 : null), { herda: v === null ? 9 : herda, cl: 'g', un: 'km' }));
    por($('.dif-luz', f.el), v === null ? b ? html`<span>${inteiro(b.km)} km em ${curta(b.data)}</span>` : html`<span>O número que está no painel</span>` : !b ? html`<span>Primeiro registro</span>` : v / 1000 < b.km ? html`<span class="despesa">Menor que ${inteiro(b.km)} km, de ${curta(b.data)}</span>` : html`<b class="n livre">+${inteiro(v / 1000 - b.km)}<span class="un">km</span></b><span>desde ${curta(b.data)}</span>`);
    $('[data-dia] span', f.el).textContent = nomeDia(dia.value || hoje());
    $('[data-dia]', f.el).setAttribute('aria-pressed', !caixa.hidden);
    return v === null ? null : v / 1000;
  };
  const apertar = (t) => { if (novo) { if (t !== 'Backspace') txt = ''; novo = false; } txt = t === 'Backspace' ? txt.slice(0, -1) : txt.length < 7 ? txt + t : txt; navigator.vibrate?.(8); ver(); };
  f.el.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-k]');
    if (t) apertar(t.dataset.k);
    if (e.target.closest('[data-dia]')) { caixa.hidden = !caixa.hidden; ver(); }
    if (e.target.closest('[data-apagar]')) apagarComDespesa(f, 'Apagar a quilometragem?', 'abastecer_apagar', k, 'Quilometragem apagada', () => mudar('abastecer_salvar', { ...soRegistro(r, k), certo: true }));
  });
  dia.addEventListener('input', ver);
  f.el.addEventListener('keydown', (e) => {
    if (e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^([0-9]|Backspace)$/.test(e.key)) { e.preventDefault(); apertar(e.key); }
    if (e.key === 'Enter' && !e.target.closest('button')) { e.preventDefault(); forma.requestSubmit(); }
  });
  ver();
  ligarForma(forma, async () => {
    const km = ver(), b = kmAntes(r, dia.value, k?.id);
    if (km === null) throw new Recusa('Digite a quilometragem.');
    const x = await salvarRegistro({ veiculo: r.v.id, id: k?.id, so_km: true, data: dia.value, km, obs: k?.obs || '' });
    if (!x) return;
    navigator.vibrate?.(18);
    await f.fechar();
    avisar(b && !k ? `Salvo: ${inteiro(km - b.km)} km` : 'Salvo');
  });
}
/** Abastecer: com dois dos três números da bomba, o outro sai da conta. */
function abastecer(r, k = null) {
  const v = r.v, tipos = COMB_USA[v.usa][1], u = r.ultimo, precoDe = (c) => r.precos[c]?.preco;
  let tipo = k?.combustivel || (tipos.includes(u?.combustivel) ? u.combustivel : tipos[0]), mexeuPreco = !!k, usar = null, mexeuDesp = false;
  let ordem = k ? ['preco', 'total'] : precoDe(tipo) ? ['preco'] : [];
  if (k && !tipos.includes(tipo)) tipos.push(tipo);
  const postos = r.postos.map((p) => p.nome), origem = u && r.lista.some((l) => l.litros) ? u.origem : ultimaConta[VJ.e.perfil] || String(contasLivres()[0]?.id || '');
  const f = folha(k ? 'Editar abastecimento' : 'Abastecer', html`<form class="forma abastece" autocomplete="off"><div class="visor-luz"><div class="m"></div><div class="dif-luz" role="status" aria-live="polite"></div></div>
    <div class="dupla">${campo('km', 'Quilometragem', { valor: k?.km ?? '', inputmode: 'numeric', maxlength: 9 })}${campo('data', 'Data', { tipo: 'date', valor: k?.data || hoje(), max: hoje(), min: '2000-01-01', required: true })}</div>
    ${tipos.length > 1 && html`<div>${seg('comb', tipos.map((c) => [c, COMBUSTIVEL[c][0]]), tipo)}</div>`}
    <div class="bomba">${campo('total', 'Total R$', { valor: k ? deCent(k.total) : '', inputmode: 'numeric', placeholder: '0,00' })}${campoNum('preco', '', '', { placeholder: '0,00' })}${campoNum('litros', '', k ? numLitros(k.litros, 3).replace(/\./g, '') : '', { placeholder: '0,0' })}</div>
    <label class="marcar"><span>Completou o tanque</span><input type="checkbox" class="chave" name="cheio" ${(k ? k.cheio : u?.cheio ?? 1) && new Trecho('checked')}></label>
    ${!!k?.pulou && html`<label class="marcar"><span>Faltou anotar o anterior</span><input type="checkbox" class="chave" name="pulou" checked></label>`}
    ${campo('posto', 'Posto', { valor: k?.posto || '', maxlength: 60, list: 'postos-c' })}<datalist id="postos-c">${postos.map((p) => html`<option value="${p}"></option>`)}</datalist>
    ${!k && html`<label class="campo"><span>Nas despesas</span><select name="origem">${opcao('', 'Não lançar', !origem, { ic: 'x', cor: '#7A8699' })}${opcao('ja', 'Já está lançado', false, { ic: 'link', cor: '#7A8699' })}${opcoesOrigem('despesa', origem)}</select></label>`}
    ${campo('obs', 'Observação', { valor: k?.obs || '', maxlength: 80 })}
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`);
  const forma = $('form', f.el), e = forma.elements, caixaDe = (n) => e[n].closest('.campo');
  const ler = { total: () => lerDin(e.total.value) || 0, preco: () => Math.round((lerNum(e.preco.value) || 0) * 1000), litros: () => Math.round((lerNum(e.litros.value) || 0) * 1000) };
  const por3 = { total: (x) => { e.total.value = x ? deCent(x) : ''; }, preco: (x) => { e.preco.value = x ? precoLitro(x) : ''; }, litros: (x) => { e.litros.value = x ? numLitros(x, 2).replace(/\./g, '') : ''; } };
  const conta = { total: () => Math.round(ler.preco() * ler.litros() / 10000), preco: () => Math.round(ler.total() * 10000 / ler.litros()), litros: () => Math.round(ler.total() * 10000 / ler.preco()) };
  const calcular = () => {
    // O total é o que foi pago: digitado, não muda. Dos outros dois, sai da conta o que foi mexido há mais tempo.
    const dois = ordem.filter((n) => n !== 'total'), tem = ordem.includes('total'), alvo = !tem ? dois.length > 1 && 'total' : !dois.length ? '' : dois.length > 1 ? dois[0] : dois[0] === 'preco' ? 'litros' : 'preco';
    const vale = alvo && ['total', 'preco', 'litros'].every((n) => n === alvo || ler[n]() > 0);
    for (const n of ['total', 'preco', 'litros']) caixaDe(n).classList.toggle('calculado', vale && n === alvo);
    if (vale) por3[alvo](conta[alvo]());
    // Sem dois números, o que tinha saído da conta não vale mais.
    else for (const n of ['total', 'preco', 'litros']) if (!ordem.includes(n)) por3[n](0);
  };
  const tocou = (n) => { ordem = ordem.filter((x) => x !== n); if (e[n].value !== '') ordem.push(n); calcular(); };
  const verTipo = () => { const un = tipo === 'gnv' ? 'm³' : 'litro'; $('span', caixaDe('preco')).textContent = `Preço do ${un}`; $('span', caixaDe('litros')).textContent = tipo === 'gnv' ? 'm³' : 'Litros'; };
  const base = () => kmAntes(r, e.data.value || hoje(), k?.id);
  const verKm = () => {
    const b = base(), { v: x, herda } = completarLeitura(e.km.value.replace(/\D/g, ''), k || !b ? null : b.km * 1000);
    por($('.m', f.el), mostrador(x ?? (b && !k ? b.km * 1000 : null), { herda: x === null ? 9 : herda, cl: 'g', un: 'km' }));
    por($('.dif-luz', f.el), x === null ? b ? html`<span>${inteiro(b.km)} km em ${curta(b.data)}</span>` : '' : !b ? '' : x / 1000 < b.km ? html`<span class="despesa">Menor que ${inteiro(b.km)} km, de ${curta(b.data)}</span>` : html`<b class="n livre">+${inteiro(x / 1000 - b.km)}<span class="un">km</span></b><span>desde ${curta(b.data)}</span>`);
    return x === null ? null : x / 1000;
  };
  ligarDinheiro(e.total);
  if (k) por3.preco(k.preco); else if (precoDe(tipo)) por3.preco(precoDe(tipo));
  verTipo(); verKm();
  e.km.addEventListener('input', () => { e.km.value = e.km.value.replace(/\D/g, ''); verKm(); });
  for (const n of ['total', 'preco', 'litros']) e[n].addEventListener('input', () => { if (n === 'preco') mexeuPreco = true; tocou(n); });
  $$('.seg', forma).forEach((s) => ligarSeg(s, (c) => { tipo = c; verTipo(); if (!mexeuPreco) { por3.preco(precoDe(c) || 0); ordem = ordem.filter((x) => x !== 'preco'); if (precoDe(c)) ordem.unshift('preco'); calcular(); } }));
  // Registro antigo entra só no histórico, a não ser que a pessoa escolha uma conta.
  e.data.addEventListener('input', () => { verKm(); if (e.origem && !mexeuDesp) e.origem.value = e.data.value && e.data.value < somaDia(hoje(), -5) ? '' : origem; });
  e.origem?.addEventListener('change', async () => {
    mexeuDesp = true;
    if (e.origem.value !== 'ja') { usar = null; return; }
    const l = await acharLancado();
    if (!l) { e.origem.value = ''; return; }
    marcarUsado(l);
  });
  const marcarUsado = (l) => { usar = l; $('option[value=ja]', e.origem).textContent = `${l.descricao}, R$ ${num(l.valor)}`; e.origem.value = 'ja'; };
  /** Escolhe, entre as despesas daqueles dias, a que já é este abastecimento. */
  const acharLancado = async (so) => {
    let q;
    try { q = await pedir('despesa_opcoes', { de: 'abastecimento', veiculo: v.id, valor: ler.total(), data: e.data.value || hoje() }); } catch (x) { falhou(x); return null; }
    const l = so ? q.lista.filter((x) => x.igual) : [...q.lista, ...q.outros];
    if (so) return l[0] || null;
    if (!l.length) { avisar('Nada lançado nesses dias', { ruim: true }); return null; }
    return new Promise((ok) => {
      let s = null;
      const g = folha('Já está lançado', html`<div class="papel fina">${l.map((x) => html`<button type="button" class="item" data-l="${x.id}">${discoDe(x, 'p')}<span class="meio"><b>${x.descricao}</b><span class="sub"><span>${curta(x.data)}</span></span></span><span class="fim">${din(x.valor)}</span></button>`)}</div>`, { classe: 'pequena', aoFechar: () => ok(s) });
      g.el.addEventListener('click', (y) => { const b = y.target.closest('[data-l]'); if (b) { s = l.find((x) => x.id === Number(b.dataset.l)); g.fechar(); } });
    });
  };
  ligarForma(forma, async (d) => {
    calcular();
    const km = verKm();
    if (!ler.total() && !ler.litros()) { e.total.focus(); throw new Recusa('Informe o total.', 'total'); }
    if (!ler.litros()) throw new Recusa(ler.preco() ? 'Informe os litros.' : 'Informe os litros ou o preço.', 'litros');
    if (km === null && !await perguntar('Sem a quilometragem?', [{ nome: 'Salvar assim', valor: 1 }, { nome: 'Informar', valor: 0, cl: 'texto' }])) return void e.km.focus();
    let conta1 = k || d.origem === 'ja' ? '' : d.origem;
    // A mesma compra pode ter entrado por outro caminho: pela frase, pelo extrato ou à mão.
    if (conta1) {
      const ja = await acharLancado(true);
      if (ja) {
        const s = await perguntar('Já está lançado?', [{ nome: html`Usar ${ja.descricao}, ${din(ja.valor)}`, valor: 1, cl: 'cheio' }, { nome: 'Lançar outro', valor: 2 }], `${ja.descricao} tem o mesmo valor, em ${curta(ja.data)}.`);
        if (!s) return;
        if (s === 1) { usar = ja; conta1 = ''; }
      }
    }
    const x = await salvarRegistro({ veiculo: v.id, id: k?.id, data: d.data, km, total: ler.total(), preco: ler.preco(), litros: ler.litros(), combustivel: tipo, cheio: !!d.cheio, pulou: !!d.pulou, posto: d.posto.trim(), obs: d.obs.trim(), origem: conta1, lancamento: conta1 ? undefined : usar?.id });
    if (!x) return;
    if (conta1) ultimaConta[VJ.e.perfil] = conta1;
    navigator.vibrate?.(18);
    await f.fechar();
    const msg = x.kml ? html`Salvo: ${x.kml.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${unKml(v)}` : x.despesa === 'nova' ? 'Salvo, também nas despesas' : x.despesa === 'mudou' ? 'Salvo, e a despesa acompanhou' : 'Salvo';
    x.alerta ? avisarOrcamento(x.alerta, 'Salvo') : x.despesa ? avisarComSaldo(msg) : avisar(msg);
  });
}
async function abastecerDe(id) { try { abastecer(await pedir('combustivel', { veiculo: id })); } catch (e) { falhou(e); } }

/* ---------- etanol ou gasolina ---------- */
function etanolOuGasolina(r) {
  const rz = razaoEtanol(r), pe = r.precos.etanol?.preco, pg = gasolinaDe(r.precos)?.preco, km = r.por.gasolina?.kml || r.media?.kml;
  const f = folha('Etanol ou gasolina', html`<div class="forma"><div class="dupla">${campoNum('e', 'Etanol', pe ? precoLitro(pe) : '', { placeholder: '0,00' })}${campoNum('g', 'Gasolina', pg ? precoLitro(pg) : '', { placeholder: '0,00' })}</div><div class="qual-comb" aria-live="polite"></div></div>`, { classe: 'pequena' });
  const [ie, ig] = $$('input', f.el), alvo = $('.qual-comb', f.el);
  const ver = () => {
    const a = lerNum(ie.value), b = lerNum(ig.value);
    if (!a || !b) return por(alvo, '');
    const p = a / b, eta = p <= rz.v, x = Math.min(1, Math.max(0, (p - .5) / .5)), lim = (rz.v - .5) / .5, dif = km ? Math.abs(a / (km * rz.v) - b / km) * 100 : 0;
    por(alvo, html`<div class="vence-c" style="--c:${corComb(eta ? 'etanol' : 'gasolina')}"><b>${eta ? 'Etanol' : 'Gasolina'}</b>${dif >= .5 && html`<span>${porKm(dif)} a menos por km</span>`}</div>
      <div class="regua-c" role="img" aria-label="O etanol custa ${Math.round(p * 100)}% da gasolina e compensa até ${Math.round(rz.v * 100)}%"><i style="width:${lim * 100}%"></i><em style="left:${x * 100}%"></em></div>
      <div class="pes-c"><span>Etanol a <b>${Math.round(p * 100)}%</b> da gasolina</span><span>Compensa até <b>${Math.round(rz.v * 100)}%</b>${rz.meu && ', pelo seu rendimento'}</span></div>`);
  };
  ie.addEventListener('input', ver); ig.addEventListener('input', ver);
  ver();
}

/* ---------- veículo ---------- */
function editarVeiculo(v = {}) {
  const f = folha(v.id ? 'Veículo' : 'Novo veículo', html`<form class="forma">${campo('nome', 'Nome', { valor: v.nome || '', maxlength: 40, required: true, autocomplete: 'off', placeholder: 'Onix, Fan, Strada' })}
    <div>${seg('tipo', Object.entries(VEICULO).map(([k, [n]]) => [k, n]), v.tipo || 'carro')}</div>
    <label class="campo"><span>Combustível</span><select name="usa">${Object.entries(COMB_USA).map(([k, [n]]) => opcao(k, n, k === (v.usa || 'flex'), { ic: 'gas-pump', cor: '#0082A8' }))}</select></label>
    <div class="dupla">${campoNum('tanque', 'Tanque (litros)', v.tanque ? numLitros(v.tanque) : '', { placeholder: '50' })}${!v.id && campo('km', 'Quilometragem', { inputmode: 'numeric', autocomplete: 'off', maxlength: 9 })}</div>
    ${v.id && html`<label class="marcar"><span>Mostrar no Resumo</span><input type="checkbox" class="chave" name="no_resumo" ${v.no_resumo && new Trecho('checked')}></label>`}
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>`, { classe: 'pequena', botao: v.id && html`<button type="button" class="redondo despesa" data-apagar aria-label="Apagar">${ic('trash')}</button>` });
  const forma = $('form', f.el), e = forma.elements, unir = () => { $('span', e.tanque.closest('.campo')).textContent = e.usa.value === 'gnv' ? 'Cilindro (m³)' : 'Tanque (litros)'; };
  ligarSeg($('.seg', f.el), () => {});
  e.usa.addEventListener('change', unir); unir();
  e.km?.addEventListener('input', () => { e.km.value = e.km.value.replace(/\D/g, ''); });
  $('[data-apagar]', f.el)?.addEventListener('click', async () => {
    if (!await perguntar(`Apagar ${v.nome}?`, [{ nome: 'Apagar tudo deste veículo', valor: 1, cl: 'leve perigo' }], 'Abastecimentos e quilometragem saem juntos. Não tem volta. O que está nas despesas fica.')) return;
    try { comb.veiculo = 0; comb.volta = 0; await mudar('veiculo_apagar', { id: v.id }); await f.fechar(); avisar('Veículo apagado'); } catch (x) { falhou(x); }
  });
  ligarForma(forma, async (d) => {
    const x = await pedir('veiculo_salvar', { id: v.id, nome: d.nome, tipo: $('[data-seg=tipo]', f.el).dataset.valor, usa: d.usa, tanque: Math.round((lerNum(d.tanque) || 0) * 1000), km: d.km, no_resumo: !!d.no_resumo });
    if (!v.id) { comb.veiculo = x.id; comb.volta = 0; comb.r = null; comb.perfil = VJ.e.perfil; }
    esquecer();
    if (consumo.tipo === 'combustivel') VJ.atualizar(); else trocarConsumo('combustivel');
    await f.fechar();
    avisar('Salvo');
  });
}

/* ---------- Resumo ---------- */
const resumoComb = (x) => x && html`<section class="papel item luz-r"><button type="button" class="abrir" data-ir-para="consumo/combustivel" aria-label="Combustível"></button>${disco(VEICULO[x.tipo][1], '#0082A8')}<span class="meio"><b>${x.nome}</b><span class="sub">${x.km !== null ? html`<span class="n livre">${inteiro(x.km)} km no tanque</span>` : x.kml !== null ? html`<span class="n livre">${x.aprox ? '≈ ' : ''}${x.kml.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${unKml(x)}</span>` : html`<span>${curta(x.ultimo)}</span>`}</span></span><span class="fim">${din(x.gasto)}<small>no mês</small></span><button type="button" class="redondo" data-abastece-de="${x.id}" aria-label="Abastecer">${ic('plus')}</button></section>`;
document.addEventListener('click', (e) => { const b = e.target.closest('[data-abastece-de]'); if (b) abastecerDe(Number(b.dataset.abasteceDe)); });
