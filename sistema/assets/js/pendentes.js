'use strict';
/* Pendentes do dia: ao abrir o VJ, o que vence hoje ou já venceu, com pagar, lembrar depois e não mostrar mais. */
const Pendentes = {
  em: 0, dia: '',
  /** Volta quando a pessoa fecha (ou na hora, se não há nada). */
  async ver() {
    if (destrancando) await destrancando;
    if (!VJ.e.dentro || pilha.length || $('dialog[open]')) return;
    this.em = Date.now(); this.dia = hoje();
    let r;
    try { r = await pedir('pendentes'); } catch { return; }
    if (r.itens.length && !pilha.length) await this.abrir(r);
  },
  abrir(r) {
    return new Promise((ok) => {
      let itens = r.itens;
      const esconder = (chaves, como) => pedir('pendentes_ocultar', { chaves, como });
      // Fechar sem resolver é o mesmo que lembrar depois.
      const f = folha('Pendentes', '', { classe: 'pequena centro pendentes', aoFechar: () => { if (itens.length) esconder(itens.map((x) => x.chave), 'depois').catch(() => {}); ok(); } });
      const valor = (x) => x.l ? x.l.valor : x.valor, tipo = (x) => x.l?.tipo || 'despesa';
      const cartao1 = (x) => {
        const n = Math.round((dataLocal(hoje()) - dataLocal(x.d)) / 86400000), nome = x.l ? x.l.descricao : x.nome;
        return html`<div class="cartao-pend" data-c="${x.chave}"><div class="topo-p">${disco(...x.disco)}<span class="meio"><b>${nome}</b><span class="sub">${n > 0 && html`<span class="selo atraso">${ic('warning-circle')}${n === 1 ? 'Ontem' : `${n} dias`}</span>`}<span>${[x.conta?.nome, x.perfil].filter(Boolean).join(', ')}</span></span></span>${din(valor(x), tipo(x))}</div>
          <div class="acoes-p"><button type="button" class="bt cheio" data-pagar aria-label="${x.l ? tipo(x) === 'receita' ? 'Receber' : 'Pagar' : 'Ver'} ${nome}">${ic(x.l ? 'check' : 'credit-card')}${x.l ? tipo(x) === 'receita' ? 'Receber' : 'Pagar' : 'Ver'}</button><button type="button" class="bt leve" data-depois aria-label="Lembrar depois ${nome}">${ic('clock')}Depois</button><button type="button" class="bt leve" data-nunca aria-label="Não mostrar mais ${nome}">${ic('bell-slash')}Não mostrar</button></div></div>`;
      };
      const ver = () => {
        const hj = itens.filter((x) => x.d === hoje()), antes = itens.filter((x) => x.d < hoje());
        por($('.rolagem', f.el), html`${hj.length > 0 && html`<h3>Hoje</h3>${hj.map(cartao1)}`}${antes.length > 0 && html`<h3>Atrasados</h3>${antes.map(cartao1)}`}
          <div class="pe"><button type="button" class="bt leve largo" data-todos>${ic('clock')}Lembrar depois</button></div>`);
      };
      const tirar = async (x) => {
        itens = itens.filter((y) => y !== x);
        const el = $(`[data-c="${x.chave}"]`, f.el);
        if (el && !calmo) await new Promise((k) => gsap.to(el, { height: 0, opacity: 0, paddingBlock: 0, marginBlock: 0, duration: .28, ease: 'power2.inOut', onComplete: k }));
        itens.length ? ver() : f.fechar();
      };
      ver();
      document.activeElement?.blur();   // abriu sozinho: sem contorno de foco no X
      f.el.addEventListener('click', async (e) => {
        const c = e.target.closest('[data-c]')?.dataset.c, x = itens.find((y) => y.chave === c), b = e.target.closest('button');
        if (e.target.closest('[data-todos]')) return f.fechar();
        if (!x || !b || f.saindo) return;
        try {
          if (b.matches('[data-depois]')) { await esconder([c], 'depois'); await tirar(x); }
          else if (b.matches('[data-nunca]')) {
            await esconder([c], 'nunca'); await tirar(x);
            avisar('Não aparece mais aqui', { acao: 'Desfazer', aoTocar: () => esconder([c], 'voltar').then(() => { if (!f.saindo) { itens = [...itens, x].sort((p, q) => q.d.localeCompare(p.d)); ver(); } }).catch(falhou) });
          } else if (b.matches('[data-pagar]')) {
            if (!x.l) { await f.fechar(); return abrirDoAviso({ id: x.chave, p: x.p }); }
            const l = { ...x.l, disco: x.disco }, o = await confirmarPago(l, x.conta);
            if (!o) return;
            await this.pagar(x, l, o);
            if (!o.parcial) return tirar(x);
            // Pagou uma parte: o que falta só continua aqui se ainda vence hoje.
            itens = (await pedir('pendentes')).itens.filter((y) => y.chave === c || itens.some((z) => z.chave === y.chave));
            itens.length ? ver() : f.fechar();
          }
        } catch (er) { falhou(er); }
      });
    });
  },
  /** De outro perfil, os cadastros que voltam não são os desta tela. */
  async pagar(x, l, o) {
    const dados = { perfil: x.p, id: l.id, pago: true, ...o };
    if (x.p === VJ.e.perfil) return contarPago(l, o, await mudar('lancamento_pagar', dados));
    const r = await pedir('lancamento_pagar', dados);
    VJ.negativou = null; esquecer(); VJ.atualizar?.(); agendaMudou();
    contarPago(l, { ...o, parcial: o.parcial }, { ...r, alerta: null });
  },
};
/* O aplicativo fica aberto por dias: ao voltar para ele, confere de novo se virou o dia ou passaram 3 horas. */
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !Pendentes.em || (Pendentes.dia === hoje() && Date.now() - Pendentes.em < 3 * 3600000)) return;
  setTimeout(() => { if (!document.hidden) Pendentes.ver(); }, 900);
});
