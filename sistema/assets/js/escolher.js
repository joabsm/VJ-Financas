'use strict';
/* Seletor do VJ: veste todo <select> que aparece na página.
   O <select> continua lá, escondido, guardando o valor, o nome e o "change"; quem usa a tela só vê o botão e a lista. */

/** Enfeites de uma opção: ic (ícone), cor, sub (linha de baixo), din (centavos na linha de baixo), pe (pessoa), nivel, lista (nome só dentro da lista). */
const enfeite = (o) => new Trecho(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false).map(([k, v]) => ` data-${k}="${escapar(v)}"`).join(''));
const opcao = (valor, nome, sim, o = {}) => html`<option value="${valor}" ${sim && new Trecho('selected')}${enfeite(o)}>${nome}</option>`;

const valorDoSelect = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
const comMouse = matchMedia('(hover:hover) and (pointer:fine)');
const achavel = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const frenteDe = (d) => {
  if (d.pe === '0') return html`<span class="pessoas">${osDois().map((m) => pessoa(m))}</span>`;
  if (d.pe) return pessoa(osDois().find((m) => String(m.id) === d.pe));
  return d.ic ? disco(d.ic, d.cor || '#7A8699', 'p') : '';
};

function vestir(s) {
  if (s.dataset.vestido || s.multiple) return;
  s.dataset.vestido = '1';
  s.tabIndex = -1;
  s.setAttribute('aria-hidden', 'true');
  const b = document.createElement('button'), nome = s.getAttribute('aria-label');
  b.type = 'button';
  b.className = 'escolha vestida';
  b.setAttribute('aria-haspopup', 'listbox');
  b.setAttribute('aria-expanded', 'false');
  s.before(b);
  const ver = () => {
    const o = s.options[s.selectedIndex];
    b.disabled = s.disabled;
    por(b, html`${o && frenteDe(o.dataset)}<span class="tx">${o ? o.text.trim() : ''}</span>${ic('caret-down')}`);
    if (nome) b.setAttribute('aria-label', `${nome}: ${o ? o.text.trim() : ''}`);
  };
  Object.defineProperty(s, 'value', { configurable: true, get() { return valorDoSelect.get.call(s); }, set(v) { valorDoSelect.set.call(s, v); ver(); } });
  s.focus = (op) => b.focus(op);
  s.addEventListener('change', ver);
  new MutationObserver(ver).observe(s, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'selected'] });
  b.addEventListener('click', (e) => { e.preventDefault(); if (Date.now() - (b.saiu || 0) > 250) abrirLista(s, b); });
  b.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); abrirLista(s, b); } });
  ver();
}
new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.tagName === 'SELECT') vestir(n); else n.querySelectorAll('select').forEach(vestir); } }).observe(document.documentElement, { childList: true, subtree: true });

/** No celular a lista sobe em uma folha; com mouse, abre colada no campo. */
function abrirLista(s, b) {
  const ops = [...s.options].map((o, i) => ({ i, o, grupo: o.parentNode.tagName === 'OPTGROUP' ? o.parentNode.label : '' })).filter((x) => !x.o.disabled && !x.o.hidden);
  if (!ops.length) return;
  const dias = s.dataset.modo === 'dias', busca = !dias && ops.length > 9;
  const titulo = s.getAttribute('aria-label') || s.closest('.campo')?.querySelector(':scope>span')?.textContent.trim() || 'Escolher';
  const linha = ({ i, o }) => {
    const d = o.dataset;
    return html`<button type="button" role="option" class="op ${d.nivel && 'dentro'}" data-i="${i}" aria-selected="${String(i === s.selectedIndex)}">${frenteDe(d)}<span class="tx">${d.lista || o.text.trim()}${(d.sub || d.din) && html`<small>${d.sub}${d.sub && d.din && ' '}${d.din && din(Number(d.din), d.din < 0 && 'despesa')}</small>`}</span>${!dias && ic('check')}</button>`;
  };
  let antes = '';
  const corpo = html`${busca && html`<label class="acha">${ic('magnifying-glass')}<input type="search" placeholder="Buscar" aria-label="Buscar" autocomplete="off" enterkeyhint="done"></label>`}
    <div class="ops ${dias && 'em-dias'}" role="listbox" aria-label="${titulo}">${ops.map((x) => { const g = x.grupo && x.grupo !== antes && html`<div class="g-op">${x.grupo}</div>`; antes = x.grupo; return html`${g}${linha(x)}`; })}</div>`;

  let caixa, sair;
  const usar = async (i) => {
    await sair();
    if (i === s.selectedIndex) return;
    s.selectedIndex = i;
    s.dispatchEvent(new Event('input', { bubbles: true }));
    s.dispatchEvent(new Event('change', { bubbles: true }));
  };
  b.setAttribute('aria-expanded', 'true');
  if (comMouse.matches && b.showPopover) {
    caixa = document.createElement('div');
    caixa.className = 'lista-solta';
    caixa.popover = 'auto';
    por(caixa, corpo);
    (b.closest('dialog') || document.body).append(caixa);
    caixa.showPopover();
    const r = b.getBoundingClientRect(), larg = Math.max(r.width, dias || ops.some((x) => x.o.dataset.din) ? 300 : busca ? 280 : 200), baixo = innerHeight - r.bottom - 16, cima = r.top - 16, sobe = baixo < Math.min(caixa.scrollHeight, 300) && cima > baixo;
    Object.assign(caixa.style, { width: larg + 'px', left: Math.max(8, Math.min(r.left, innerWidth - larg - 8)) + 'px', maxHeight: Math.min(380, sobe ? cima : baixo) + 'px', ...(sobe ? { bottom: innerHeight - r.top + 6 + 'px' } : { top: r.bottom + 6 + 'px' }) });
    if (!calmo) gsap.from(caixa, { opacity: 0, y: sobe ? 8 : -8, duration: .18, ease: 'power2.out', clearProps: 'transform,opacity' });
    const rolou = (e) => { if (!caixa.contains(e.target)) caixa.hidePopover(); }, fim = () => caixa.hidePopover();
    document.addEventListener('scroll', rolou, true);
    addEventListener('resize', fim);
    caixa.addEventListener('toggle', (e) => {
      if (e.newState !== 'closed') return;
      document.removeEventListener('scroll', rolou, true); removeEventListener('resize', fim);
      b.setAttribute('aria-expanded', 'false'); b.saiu = Date.now(); caixa.remove();
    });
    caixa.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); caixa.hidePopover(); b.focus(); } if (e.key === 'Tab') caixa.hidePopover(); });
    sair = async () => { caixa.hidePopover(); b.focus({ preventScroll: true }); };
  } else {
    const f = folha(titulo, corpo, { classe: 'pequena com-lista', aoFechar: () => { b.setAttribute('aria-expanded', 'false'); b.saiu = 0; } });
    caixa = f.el;
    sair = () => f.fechar();
  }
  const lista = $('.ops', caixa), acha = $('.acha input', caixa), vis = () => $$('.op', lista).filter((x) => !x.hidden), sel = $('[aria-selected=true]', lista);
  sel?.scrollIntoView({ block: 'center' });
  if (comMouse.matches) (acha || sel || $('.op', lista)).focus({ preventScroll: true });
  acha?.addEventListener('input', () => {
    const q = achavel(acha.value.trim());
    $$('.op', lista).forEach((x) => { x.hidden = !!q && !achavel(x.textContent).includes(q); });
    $$('.g-op', lista).forEach((g) => { let n = g.nextElementSibling, tem = false; while (n && !n.matches('.g-op')) { tem ||= !n.hidden; n = n.nextElementSibling; } g.hidden = !tem; });
    $('.nada-op', lista)?.remove();
    if (!vis().length) lista.insertAdjacentHTML('beforeend', '<div class="nada-op">Nada encontrado</div>');
  });
  lista.addEventListener('click', (e) => { const x = e.target.closest('.op'); if (x) usar(Number(x.dataset.i)); });
  caixa.addEventListener('keydown', (e) => {
    const v = vis(), a = v.indexOf(document.activeElement), ir = (n) => { e.preventDefault(); v[Math.max(0, Math.min(v.length - 1, n))]?.focus(); };
    if (e.key === 'ArrowDown') ir(a + (dias && a >= 0 ? 7 : 1));
    else if (e.key === 'ArrowUp') a <= 0 && acha ? acha.focus() : ir(a - (dias ? 7 : 1));
    else if (dias && e.key === 'ArrowRight') ir(a + 1);
    else if (dias && e.key === 'ArrowLeft') ir(a - 1);
    else if (e.key === 'Home' && e.target !== acha) ir(0);
    else if (e.key === 'End' && e.target !== acha) ir(v.length - 1);
    else if (e.key === 'Enter' && e.target === acha) { e.preventDefault(); if (v[0]) usar(Number(v[0].dataset.i)); }
    else if (!acha && e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) { const q = achavel(e.key), x = [...v.slice(a + 1), ...v].find((y) => achavel(y.textContent.trim()).startsWith(q)); if (x) { e.preventDefault(); x.focus(); } }
  });
}
