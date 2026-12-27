'use strict';
/* Calculadora de valores: abre em cima da tela, sem o teclado do celular.
   A conta é uma lista: número, sinal, número. O "n" na frente de um número é o menos dele, para não confundir com o sinal da conta. */
const SINAL_CALC = { '+': '+', '-': '−', '*': '×', '/': '÷' };
const lerCalc = (s) => Number(s.replace(',', '.').replace('n', '-')) || 0;
const escreverCalc = (v) => { const c = Math.round(Number((v * 100).toPrecision(13))); return (c % 100 ? (c / 100).toFixed(2).replace('.', ',') : String(c / 100)).replace('-', 'n'); };
/** Conta com × e ÷ antes de + e −. Devolve null quando não dá (divisão por zero). */
function resolverCalc(t) {
  t = t.filter((x, i) => x !== '' || i === 0);
  if (t.at(-1) in SINAL_CALC) t = t.slice(0, -1);
  const n = [lerCalc(t[0] || '0')], op = [];
  for (let i = 1; i < t.length; i += 2) {
    const v = lerCalc(t[i + 1]);
    if (t[i] === '*') n.push(n.pop() * v);
    else if (t[i] === '/') { if (!v) return null; n.push(n.pop() / v); } else { op.push(t[i]); n.push(v); }
  }
  return op.reduce((a, o, i) => o === '+' ? a + n[i + 1] : a - n[i + 1], n[0]);
}
/** Devolve o valor em centavos, ou null se a pessoa fechar sem confirmar. */
function calculadora({ titulo = 'Valor', valor = 0, cor = 'var(--tinta)', negativo = false, zero = false } = {}) {
  return new Promise((ok) => {
    let r = null, t = [valor ? escreverCalc(valor / 100) : ''], novo = !!valor;
    const tecla = (k, x, cl, nome) => html`<button type="button" class="${cl}" data-k="${k}" ${nome && new Trecho(`aria-label="${nome}"`)}>${x}</button>`, d = (k) => tecla(k, k, '');
    const f = folha(titulo, html`<div class="calc" style="--cor:${cor}"><div class="visor" role="status" aria-live="polite"><div class="conta-c"></div><div class="res-c"></div></div>
      <div class="teclas-c">${tecla('C', 'C', 'fn duas', 'Limpar')}${tecla('Backspace', ic('backspace'), 'fn', 'Apagar')}${tecla('/', '÷', 'op-c', 'Dividir')}
        ${['7', '8', '9'].map(d)}${tecla('*', '×', 'op-c', 'Vezes')}${['4', '5', '6'].map(d)}${tecla('-', '−', 'op-c', 'Menos')}${['1', '2', '3'].map(d)}${tecla('+', '+', 'op-c', 'Mais')}${tecla('00', '00', '')}${d('0')}${tecla(',', ',', '', 'Vírgula')}<button type="button" class="ok-c" data-k="Enter"></button></div></div>`,
    { classe: 'pequena centro de-calc', aoFechar: () => ok(r) });
    const conta = $('.conta-c', f.el), res = $('.res-c', f.el), fim = $('.ok-c', f.el);
    const mostrar = (x) => { if (x in SINAL_CALC) return html`<i>${SINAL_CALC[x]}</i>`; const [a, b] = x.replace('n', '').split(','); return `${x[0] === 'n' ? '−' : ''}${a ? Number(a).toLocaleString('pt-BR') : ''}${b === undefined ? '' : ',' + b}`; };
    const temConta = () => t.some((x) => x in SINAL_CALC);
    const ver = () => {
      const v = temConta() && t.at(-1) !== '' && !(t.at(-1) in SINAL_CALC) ? resolverCalc(t) : null, tam = t.join('').length;
      por(conta, t.length === 1 && t[0] === '' ? '0' : html`${t.map(mostrar)}`);
      conta.classList.toggle('marcado', novo);
      conta.style.fontSize = tam > 20 ? '20px' : tam > 13 ? '26px' : tam > 9 ? '32px' : '';
      por(res, v === null ? '' : html`${v < 0 ? '−' : ''}R$ ${nf.format(Math.abs(Math.round(Number((v * 100).toPrecision(13)))) / 100)}`);
      por(fim, temConta() ? '=' : ic('check'));
      fim.setAttribute('aria-label', temConta() ? 'Igual' : 'Confirmar');
    };
    const negar = () => { if (!calmo) gsap.fromTo(conta.parentNode, { x: -7 }, { x: 0, duration: .5, ease: 'elastic.out(1.2,.3)', clearProps: 'x' }); };
    const apertar = (k) => {
      const i = t.length - 1, u = t[i];
      if (k === 'C') { t = ['']; novo = false; }
      else if (k === 'Backspace') { novo = false; if (u in SINAL_CALC) t.pop(); else t[i] = u.slice(0, -1); if (t.length > 1 && t.at(-1) === '') t.pop(); }
      else if (k in SINAL_CALC) {
        if (u in SINAL_CALC) t[i] = k;
        else if (u === '' || u === 'n') { if (k !== '-' || !negativo) return; t[0] = 'n'; } else t.push(k);
        novo = false;
      } else if (k === 'Enter') {
        const v = resolverCalc(t), c = v === null ? 0 : Math.round(Number((v * 100).toPrecision(13)));
        if (v === null || Math.abs(c) > 99999999999) return negar();
        if (temConta()) { t = [escreverCalc(v)]; novo = true; }
        else if ((c < 0 && !negativo) || (c === 0 && !zero)) return negar();
        else { r = c; f.fechar(); return; }
      } else {
        if (u in SINAL_CALC) t.push('');
        else if (novo) t = [''];
        novo = false;
        const j = t.length - 1, a = t[j];
        if (k === ',') t[j] = a.includes(',') ? a : (/\d/.test(a) ? a : a + '0') + ',';
        else for (const x of k) { const b = t[j], [int, dec] = b.replace('n', '').split(','); if (dec !== undefined ? dec.length < 2 : int.length < 9) t[j] = b === '0' || b === 'n0' ? b.slice(0, -1) + x : b + x; }
      }
      ver();
    };
    f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) apertar(b.dataset.k); });
    f.el.addEventListener('keydown', (e) => {
      const k = { '.': ',', x: '*', X: '*', '=': 'Enter', Delete: 'C' }[e.key] || e.key;
      if (e.ctrlKey || e.metaKey || e.altKey || !/^([0-9,+\-*/]|Enter|Backspace|C)$/.test(k)) return;
      if (k === 'Enter' && e.target.closest('[data-fechar]')) return;
      e.preventDefault(); apertar(k);
    });
    ver();
    if (comMouse.matches) fim.focus({ preventScroll: true });
  });
}
/** Campo grande de valor: no toque, abre a calculadora no lugar do teclado. */
const soToque = matchMedia('(pointer:coarse)');
function comCalculadora(i, { negativo }) {
  if (!soToque.matches) return;
  i.inputMode = 'none';
  i.addEventListener('click', async () => {
    const r = await calculadora({ titulo: i.getAttribute('aria-label') || 'Valor', valor: lerDin(i.value), cor: getComputedStyle(i).color, negativo, zero: true });
    if (r === null) return;
    i.value = r ? num(r) : '';
    i.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
