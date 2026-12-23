'use strict';
/* Conversa do suporte: a mesma no aplicativo e na administração. */
function baloes(lista, meu) {
  let dia = '';
  return lista.map((m) => {
    const d = m.criado_em.slice(0, 10), novo = d !== dia;
    dia = d;
    return html`${novo && html`<p class="fala-dia">${nomeDia(d)}</p>`}<div class="fala ${!!m.suporte === meu ? 'minha' : ''}"><span>${m.texto}</span><time>${m.criado_em.slice(11, 16)}</time></div>`;
  });
}
/**
 * Abre a conversa em uma folha.
 * meu: true quando quem está lendo é o suporte. ler() busca de novo sem contar como uso.
 */
function abrirConversa({ titulo, r, meu, enviar, ler, topo, aoFechar }) {
  let vivo = true, n = -1;
  const f = folha(titulo, html`<div class="conversa"><div class="topo-conversa"></div><div class="falas" aria-live="polite"></div></div>`, { classe: 'com-escrita', aoFechar: () => { vivo = false; clearInterval(t); aoFechar?.(); } });
  $('.folha-corpo', f.el).insertAdjacentHTML('beforeend', juntar(html`<form class="escrever"><label class="so-leitor" for="fala">Mensagem</label><textarea id="fala" name="texto" rows="1" maxlength="2000" placeholder="Mensagem"></textarea><button type="submit" class="enviar" aria-label="Enviar">${ic('paper-plane-right')}</button></form>`));
  const rol = $('.rolagem', f.el), forma = $('.escrever', f.el), cx = $('textarea', forma), b = $('button', forma);
  const ver = (novo) => {
    r = novo;
    if (topo) por($('.topo-conversa', f.el), topo(r, ver));
    if (r.mensagens.length === n) return;
    const antes = n;
    n = r.mensagens.length;
    por($('.falas', f.el), baloes(r.mensagens, meu));
    rol.scrollTop = rol.scrollHeight;
    if (antes >= 0 && !calmo) gsap.from($$('.fala', f.el).slice(antes - n), { y: 18, opacity: 0, scale: .96, duration: .3, ease: 'power3.out', clearProps: 'all' });
  };
  ver(r);
  requestAnimationFrame(() => { rol.scrollTop = rol.scrollHeight; });
  const crescer = () => { cx.style.height = 'auto'; cx.style.height = Math.min(140, cx.scrollHeight + 3) + 'px'; };
  cx.addEventListener('input', crescer);
  cx.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && largo()) { e.preventDefault(); forma.requestSubmit(); } });
  forma.addEventListener('submit', async (e) => {
    e.preventDefault();
    const texto = cx.value.trim();
    if (!texto || forma.dataset.indo) return;
    forma.dataset.indo = 1; b.classList.add('gira');
    try { const x = await enviar(texto, r); cx.value = ''; crescer(); ver(x); } catch (x) { falhou(x); } finally { delete forma.dataset.indo; b.classList.remove('gira'); cx.focus(); }
  });
  const t = setInterval(async () => { if (document.hidden || forma.dataset.indo) return; try { const x = await ler(r); if (vivo && !forma.dataset.indo) ver(x); } catch { /* tenta na próxima */ } }, 20000);
  return Object.assign(f, { ver });
}
