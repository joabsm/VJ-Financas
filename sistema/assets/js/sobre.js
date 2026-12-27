'use strict';
/* Sobre: versão e histórico. O aplicativo e a Administração têm cada um o seu. */
function abrirSobre() {
  const linhaS = (icone, cor, nome, href) => html`<a class="item" href="${href}">${disco(icone, cor, 'p')}<span class="meio"><b>${nome}</b></span>${ic('caret-right')}</a>`;
  const f = folha('Sobre', html`<div class="sobre"><div class="logo-s">${marca()}<b><i>VJ</i> Finanças</b>${BASE && html`<span>Administração</span>`}</div><button type="button" class="chip" data-historico>${VJ.e.versao || VJ.e.v}</button>
    <div class="papel" style="box-shadow:0 0 0 1px var(--traco)"><button type="button" class="item" data-historico>${disco('clock-counter-clockwise', '#3B6FE0', 'p')}<span class="meio"><b>Histórico de alterações</b></span>${ic('caret-right')}</button>
      ${!BASE && html`${linhaS('file-text', '#64748B', 'Termos de uso', 'termos.php')}${linhaS('lock-key', '#6B4BD8', 'Privacidade', 'privacidade.php')}`}</div>
    <small>© ${VJ.e.hoje?.slice(0, 4) || new Date().getFullYear()} VJ Finanças</small></div>`, { classe: 'pequena' });
  f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-historico]'); if (b) comBotao(b, abrirHistorico); });
}
async function abrirHistorico() {
  const r = await pedir('historico');
  folha('Histórico de alterações', html`<div class="historico">${r.lista.map((v) => html`<section><h3>Versão ${v.versao}${v.versao === r.versao && html`<span class="selo">Atual</span>`}</h3><small>${v.data.split('-').reverse().join('/')}</small><ul>${v.itens.map((i) => html`<li>${i}</li>`)}</ul></section>`)}</div>
    <div class="pe"><button type="button" class="bt cheio largo" data-fechar>OK</button></div>`, { classe: 'pequena centro' });
}
