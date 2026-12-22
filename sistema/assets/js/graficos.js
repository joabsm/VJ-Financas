'use strict';
/* Gráficos em SVG: linha do mês, rosca de recorrência e fluxo de 6 meses. */

/** Curva suave que não passa do ponto (monotônica). */
function curva(p) {
  if (p.length < 2) return '';
  const n = p.length, m = [], d = [];
  for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  m.push(d[0]);
  for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  m.push(d[n - 2]);
  let s = `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    s += `C${(p[i][0] + h).toFixed(1)} ${(p[i][1] + m[i] * h).toFixed(1)} ${(p[i + 1][0] - h).toFixed(1)} ${(p[i + 1][1] - m[i + 1] * h).toFixed(1)} ${p[i + 1][0].toFixed(1)} ${p[i + 1][1].toFixed(1)}`;
  }
  return s;
}

/** Linha do mês: cheia até hoje, tracejada no que está previsto, terminando na seta da marca. */
class LinhaMes {
  constructor(el) {
    this.el = el;
    por(el, new Trecho('<svg aria-hidden="true"><path class="z" fill="none" stroke="#fff" stroke-opacity=".28" stroke-dasharray="2 5"/><path class="p" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="1 7"/><path class="r" fill="none" stroke-width="3" stroke-linecap="round"/><line class="g" stroke="#fff" stroke-opacity=".5"/><path class="s"/><circle class="h" r="5.500" stroke-width="3"/><circle class="o" r="5" fill="#fff" opacity="0"/><g class="x" fill="#fff" fill-opacity=".8" font-size="13" font-weight="500"></g></svg><div class="dica"></div>'));
    this.svg = $('svg', el);
    this.dica = $('.dica', el);
    this.v = null;
    new ResizeObserver(() => { if (this.v) this.desenhar(this.v); }).observe(el);
    el.addEventListener('pointermove', (e) => this.tocar(e));
    el.addEventListener('pointerdown', (e) => this.tocar(e));
    el.addEventListener('pointerleave', () => this.soltar());
  }
  mostrar(r) {
    const novo = { l: [r.totais.inicial, ...r.linha], corte: r.corte, mes: r.mes, hoje: r.mes === mesDe(hoje()) };
    const antes = this.v;
    this.soltar();
    gsap.killTweensOf(this);
    if (calmo) { this.k = 1; return this.desenhar(novo); }
    if (!antes) {
      this.k = 0;
      gsap.to(this, { k: 1, duration: 1.1, delay: .1, ease: 'power2.inOut', onUpdate: () => this.desenhar(novo) });
      return this.desenhar(novo);
    }
    // De um mês para o outro a linha se transforma, não some.
    const n = novo.l.length, de = Array.from({ length: n }, (_, i) => antes.l[Math.round(i * (antes.l.length - 1) / (n - 1))]);
    const c0 = antes.corte / (antes.l.length - 1) * (n - 1);
    this.t = 0; this.k = 1;
    gsap.to(this, { t: 1, duration: .6, ease: 'power3.inOut', onUpdate: () => this.desenhar({ ...novo, l: novo.l.map((v, i) => de[i] + (v - de[i]) * this.t), corte: Math.round(c0 + (novo.corte - c0) * this.t) }), onComplete: () => this.desenhar(novo) });
  }
  desenhar(v) {
    this.v = v;
    const L = this.el.clientWidth, A = this.el.clientHeight, n = v.l.length - 1;
    if (!L || !A) return;
    this.svg.setAttribute('viewBox', `0 0 ${L} ${A}`);
    const esq = 20, dir = 30, topo = 20, pe = 34;
    let min = Math.min(...v.l), max = Math.max(...v.l);
    if (max - min < 1) { max += 1; min -= 1; }
    const X = (i) => esq + i / n * (L - esq - dir), Y = (c) => topo + (max - c) / (max - min) * (A - topo - pe);
    const pts = v.l.map((c, i) => [X(i), Y(c)]);
    this.pts = pts;
    const cor = getComputedStyle(raiz).getPropertyValue('--hero-linha').trim(), fundo = getComputedStyle(this.el.closest('.hero')).backgroundColor;
    const q = (c) => $('.' + c, this.svg);
    const ate = (this.k ?? 1) * n;
    const corta = (de, fim) => { const p = pts.filter((_, i) => i >= de && i <= fim); const f = Math.floor(fim); if (fim > f && f + 1 <= n && fim > de) { const t = fim - f; p.push([pts[f][0] + (pts[f + 1][0] - pts[f][0]) * t, pts[f][1] + (pts[f + 1][1] - pts[f][1]) * t]); } return p; };
    q('r').setAttribute('d', curva(corta(0, Math.min(v.corte, ate)))); q('r').setAttribute('stroke', cor);
    const resto = ate > v.corte ? corta(v.corte, ate) : [];
    q('p').setAttribute('d', curva(resto)); q('p').setAttribute('stroke', cor);
    const vis = corta(0, ate), fim = vis.at(-1), atras = vis.at(-Math.min(vis.length, 4));
    const ang = Math.max(-62, Math.min(62, Math.atan2(fim[1] - atras[1], Math.max(1, fim[0] - atras[0])) * 180 / Math.PI));
    q('s').setAttribute('d', 'M15 0 -8 -11 -3 0 -8 11Z'); q('s').setAttribute('fill', cor);
    q('s').setAttribute('transform', `translate(${fim[0].toFixed(1)} ${fim[1].toFixed(1)}) rotate(${ang.toFixed(1)})`);
    const ph = v.hoje && ate >= v.corte && v.corte < n ? pts[v.corte] : null;
    q('h').setAttribute('opacity', ph ? 1 : 0);
    if (ph) { q('h').setAttribute('cx', ph[0]); q('h').setAttribute('cy', ph[1]); q('h').setAttribute('fill', fundo); q('h').setAttribute('stroke', cor); }
    q('z').setAttribute('d', min < 0 && max > 0 ? `M${esq} ${Y(0)}H${L - dir}` : '');
    const marcas = [1, v.hoje ? v.corte : 15, n].filter((x, i, a) => a.indexOf(x) === i && (i !== 1 || (X(x) - X(1) > 34 && X(n) - X(x) > 34)));
    por(q('x'), marcas.map((i) => html`<text x="${X(i)}" y="${A - 9}" text-anchor="middle">${i}</text>`));
  }
  tocar(e) {
    if (!this.v || this.k < 1) return;
    const r = this.el.getBoundingClientRect(), x = e.clientX - r.left;
    let i = 1;
    this.pts.forEach((p, k) => { if (k && Math.abs(p[0] - x) < Math.abs(this.pts[i][0] - x)) i = k; });
    const [px, py] = this.pts[i], g = $('.g', this.svg), o = $('.o', this.svg);
    g.setAttribute('x1', px); g.setAttribute('x2', px); g.setAttribute('y1', py); g.setAttribute('y2', r.height - 28); g.setAttribute('opacity', 1);
    o.setAttribute('cx', px); o.setAttribute('cy', py); o.setAttribute('opacity', 1);
    por(this.dica, html`<span>${i} ${MESES[this.v.mes.slice(5) - 1].slice(0, 3)}</span>${din(this.v.l[i])}`);
    const w = this.dica.offsetWidth;
    this.dica.style.transform = `translate(${Math.max(6, Math.min(r.width - w - 6, px - w / 2))}px,${py > 56 ? py - 48 : py + 16}px)`;
    this.dica.style.opacity = 1;
  }
  soltar() { this.dica.style.opacity = 0; $('.g', this.svg).setAttribute('opacity', 0); $('.o', this.svg).setAttribute('opacity', 0); }
}

const RECORRENCIA = { fixa: ['Fixas', '--g1'], parcelada: ['Parceladas', '--g2'], variavel: ['Variáveis', '--g3'] };
function rosca(dados, chave) {
  const itens = ['fixa', 'parcelada', 'variavel'].map((t) => ({ t, v: dados.find((x) => x.tipo === t)?.[chave] || 0 })).filter((x) => x.v);
  const total = itens.reduce((a, b) => a + b.v, 0), R = 50, C = 2 * Math.PI * R, vao = itens.length > 1 ? 3 : 0;
  let s = 0;
  return html`<div class="rosca"><svg viewBox="0 0 120 120" aria-hidden="true">${itens.map((x) => { const f = x.v / total * C, o = s; s += f; return html`<circle cx="60" cy="60" r="${R}" stroke="var(${RECORRENCIA[x.t][1]})" stroke-dasharray="${Math.max(1, f - vao).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-o).toFixed(2)}"/>`; })}</svg>
    <div class="legenda">${itens.map((x) => html`<div style="--c:var(${RECORRENCIA[x.t][1]})">${RECORRENCIA[x.t][0]}${din(x.v)}</div>`)}</div></div>`;
}

/** Receitas para cima, despesas para baixo, um par por mês. */
function fluxo(el, meses, atual) {
  const L = 340, A = 176, meio = 80, alto = 68, pas = L / 6, w = 24;
  const max = Math.max(1, ...meses.flatMap((m) => [m.receitas, m.despesas]));
  const barra = (x, v, cima, cor) => { const h = v ? Math.max(3, v / max * alto) : 0, r = Math.min(5, h); return !h ? '' : cima
    ? html`<path fill="${cor}" d="M${x} ${meio - 1}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`
    : html`<path fill="${cor}" d="M${x} ${meio + 1}v${h - r}q0 ${r} ${r} ${r}h${w - 2 * r}q${r} 0 ${r} ${-r}v${-(h - r)}z"/>`; };
  por(el, html`<svg viewBox="0 0 ${L} ${A}" role="img" aria-label="Receitas e despesas dos últimos 6 meses"><path d="M0 ${meio}H${L}" stroke="var(--traco)"/>${meses.map((m, i) => { const x = i * pas + pas / 2; return html`<g role="button" tabindex="0" data-i="${i}" class="${m.mes === atual && 'sel'}" aria-label="${nomeMes(m.mes)}: receitas ${num(m.receitas)}, despesas ${num(m.despesas)}"><rect x="${i * pas}" width="${pas}" height="${A}" fill="transparent"/><g class="bs">${barra(x - w / 2, m.receitas, true, 'var(--g-receita)')}${barra(x - w / 2, m.despesas, false, 'var(--g-despesa)')}</g><text x="${x}" y="${A - 6}" text-anchor="middle">${MESES[m.mes.slice(5) - 1].slice(0, 3)}</text></g>`; })}</svg>
    <div class="legenda"><div style="--c:var(--g-receita)">Receitas</div><div style="--c:var(--g-despesa)">Despesas</div></div><div class="dica"></div>`);
  const dica = $('.dica', el);
  const ver = (g) => {
    const m = meses[g.dataset.i], a = g.getBoundingClientRect(), b = el.getBoundingClientRect();
    por(dica, html`<div><span>Receitas</span>${din(m.receitas)}</div><div><span>Despesas</span>${din(m.despesas)}</div><div><span>Balanço</span>${din(m.receitas - m.despesas)}</div>`);
    dica.style.transform = `translate(${Math.max(8, Math.min(b.width - dica.offsetWidth - 8, a.left - b.left + a.width / 2 - dica.offsetWidth / 2))}px,-14px)`;
    dica.style.opacity = 1;
  };
  $$('g[role=button]', el).forEach((g) => {
    g.addEventListener('pointerenter', () => ver(g)); g.addEventListener('focus', () => ver(g));
    g.addEventListener('pointerleave', () => { dica.style.opacity = 0; }); g.addEventListener('blur', () => { dica.style.opacity = 0; });
    const ir = () => VJ.irMes(meses[g.dataset.i].mes);
    g.addEventListener('click', ir); g.addEventListener('keydown', (e) => { if (e.key === 'Enter') ir(); });
  });
}
