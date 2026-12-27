'use strict';
/* Tranca do aplicativo: ao fechar, só volta com o PIN ou a digital, conferidos no servidor. Trancado, a tela não tem dado nenhum. */
const passe = {
  ler() { try { return sessionStorage.vjPasse || ''; } catch { return VJ.passe || ''; } },
  guardar(p) { VJ.passe = p; try { p ? sessionStorage.vjPasse = p : delete sessionStorage.vjPasse; } catch { /* segue */ } },
};

/**
 * Teclado de PIN em tela cheia. Sem teclas, a digital fica no lugar delas.
 * aoCompletar(pin) devolve um valor para terminar, { texto } para pedir de novo, ou lança um erro.
 */
function telaPin({ texto, eu = VJ.e.eu, aoCompletar, esqueci, digital, fixa = false, teclas = true }) {
  return new Promise((ok) => {
    const d = document.createElement('dialog');
    d.className = 'pin' + (fixa ? ' sobre' : '') + (teclas ? '' : ' so-digital');
    d.setAttribute('aria-label', teclas ? 'PIN' : 'Digital');
    const tecla = (t) => html`<button type="button" data-t="${t}">${t}</button>`;
    por(d, html`<div class="pin-topo">${pessoa(eu, 'gg')}<h1>${eu.nome}</h1><p class="pin-texto" role="status">${texto}</p>${teclas && html`<div class="pin-bolas" aria-hidden="true"><i></i><i></i><i></i><i></i></div>`}</div>
      ${!teclas ? digital ? html`<button type="button" class="pin-dedo" data-t="digital" aria-label="Usar digital"><i></i><i></i>${ic('fingerprint')}</button>` : html`<span></span>` : html`<div class="pin-teclas">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(tecla)}
        ${digital ? html`<button type="button" data-t="digital" aria-label="Usar digital">${ic('fingerprint')}</button>` : html`<button type="button" data-t="x" aria-label="${fixa ? 'Limpar' : 'Cancelar'}">${ic('x')}</button>`}${tecla(0)}<button type="button" data-t="apaga" aria-label="Apagar">${ic('backspace')}</button></div>`}
      <div class="pin-pe">${esqueci && html`<button type="button" class="chip" data-t="esqueci">${teclas ? 'Esqueci o PIN' : 'Usar a senha'}</button>`}</div>`);
    let v = '', ocupado = false, fim = false, pediuEm = 0;
    const bolas = $$('.pin-bolas i', d), frase = $('.pin-texto', d);
    const pintar = () => bolas.forEach((b, i) => b.classList.toggle('on', i < v.length));
    const terminar = (r) => {
      if (fim) return;
      fim = true;
      removeEventListener('keydown', teclado, true);
      document.removeEventListener('visibilitychange', pedirSozinho);
      if (calmo) { d.close(); d.remove(); ok(r); return; }
      gsap.to(d, { opacity: 0, scale: 1.04, duration: .26, ease: 'power2.in', onComplete: () => { d.close(); d.remove(); } });
      ok(r);
    };
    const errar = (e) => {
      navigator.vibrate?.(90);
      frase.textContent = e.message; frase.classList.add('despesa');
      if (!calmo) gsap.fromTo($('.pin-bolas, .pin-dedo', d) || frase, { x: -14 }, { x: 0, duration: .55, ease: 'elastic.out(1.1,.25)' });
      v = ''; pintar();
    };
    const tocar = async (t, quieto = false) => {
      if (ocupado || fim) return;
      if (t === 'x') { if (fixa || v) { v = ''; pintar(); } else terminar(null); return; }
      if (t === 'apaga') { v = v.slice(0, -1); pintar(); return; }
      if (t === 'esqueci' || t === 'digital') {
        ocupado = true;
        d.classList.toggle('lendo', t === 'digital');
        frase.classList.remove('despesa');
        try { const r = await (t === 'digital' ? digital() : esqueci()); if (r) terminar(r); } catch (e) { if (!quieto || e.tipo) errar(e); } finally { ocupado = false; pediuEm = Date.now(); d.classList.remove('lendo'); }
        return;
      }
      if (!teclas || v.length > 3) return;
      frase.classList.remove('despesa');
      v += t; pintar();
      if (v.length < 4) return;
      ocupado = true;
      d.classList.add('indo');
      try {
        const [r] = await Promise.all([aoCompletar(v), new Promise((x) => setTimeout(x, 160))]);
        if (r?.texto) { v = ''; frase.textContent = r.texto; pintar(); if (!calmo) gsap.from([frase, $('.pin-bolas', d)], { x: 40, opacity: 0, duration: .32, ease: 'power3.out' }); } else terminar(r);
      } catch (e) { errar(e); } finally { ocupado = false; d.classList.remove('indo'); }
    };
    const teclado = (e) => {
      if ([...document.querySelectorAll('dialog[open]')].at(-1) !== d) return;
      const t = /^\d$/.test(e.key) ? e.key : { Backspace: 'apaga', Escape: 'x' }[e.key];
      if (t) { e.preventDefault(); tocar(t); }
    };
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) tocar(b.dataset.t); });
    addEventListener('keydown', teclado, true);
    d.addEventListener('cancel', (e) => { e.preventDefault(); if (!fixa) terminar(null); });
    // O botão voltar do Android fecha qualquer janela: trancado, ela abre de novo na hora.
    d.addEventListener('close', () => { if (!fim) fixa ? (d.showModal(), d.focus()) : terminar(null); });
    d.tabIndex = -1;
    document.body.append(d);
    d.showModal();
    d.focus();
    /** Com a tela à vista, a digital é pedida sem precisar tocar. Desistiu dela: não insiste até sair e voltar. */
    function pedirSozinho() { if (digital && fixa && !document.hidden) setTimeout(() => { if (!document.hidden && Date.now() - pediuEm > 2500) tocar('digital', true); }, 350); }
    document.addEventListener('visibilitychange', pedirSozinho);
    pedirSozinho();
    if (!calmo && !fixa) gsap.from(d, { opacity: 0, y: 30, duration: .3, ease: 'power3.out', clearProps: 'all' });
  });
}

let destrancando = null;
/** Mostra a tela trancada e só resolve quando abrir. Várias chamadas esperam a mesma tela. */
function destrancar() {
  return destrancando ||= (async () => {
    raiz.dataset.trancado = '1';
    document.activeElement?.blur?.();
    const eu = VJ.e.eu, antiga = Digital.antiga(), teclas = eu.pin || !eu.digital;
    const r = await telaPin({
      texto: teclas ? 'Informe o PIN' : 'Use a digital', fixa: true, teclas,
      aoCompletar: (pin) => pedir('pin_abrir', { pin }),
      digital: Digital.ligada() && isSecureContext && window.PublicKeyCredential ? () => Digital.entrar(antiga) : null,
      esqueci: () => abrirComSenha(teclas),
    });
    delete raiz.dataset.trancado;
    destrancando = null;
    return r;
  })();
}
/** A senha da conta abre o aplicativo. O PIN esquecido é desativado; a digital continua ligada. */
function abrirComSenha(pin) {
  return new Promise((ok) => {
    let r = null;
    const f = folha(pin ? 'Esqueci o PIN' : 'Entrar com a senha', html`<form class="forma"><input type="email" autocomplete="username" hidden>${senhaCampo('senha', 'Senha da conta', 'current-password')}<button class="bt cheio" type="submit">Entrar</button><button type="button" class="bt texto" data-fora>Esqueci a senha</button></form>`, { classe: 'pequena sobre', aoFechar: () => ok(r) });
    ligarForma($('form', f.el), async (d) => { r = await pedir('pin_esqueci', d); if (pin) setTimeout(() => avisar('PIN desativado'), 700); await f.fechar(); });
    $('[data-fora]', f.el).addEventListener('click', (e) => comBotao(e.currentTarget, async () => { await pedir('sair'); location.href = 'index.php'; }));
  });
}

/* ---------- trancar ao sair ---------- */
/** Abrir a galeria ou compartilhar também tira o aplicativo da frente: não conta como fechar.
    Vale só se ele sair nos próximos segundos, e por até 3 minutos fora. */
const jaVolto = () => { VJ.voltaAte = Date.now() + 5000; };
const naoSaiu = () => { VJ.voltaAte = 0; };
// Ler os termos também não conta como fechar.
document.addEventListener('click', (e) => { if (e.target.closest('a[href="termos.php"],a[href="privacidade.php"]')) jaVolto(); });
let saiuEm = 0;
const celular = matchMedia('(pointer: coarse)').matches;
function trancar() {
  if (!(VJ.e.eu?.pin || Digital.ligada()) || !VJ.e.dentro || destrancando) return;
  const p = passe.ler();
  passe.guardar('');
  fetch('api.php?r=trancar', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-VJ': '1', 'X-VJ-Passe': p }, body: '{}' }).catch(() => {});
  destrancar().then((r) => { if (!r) return; receberInicio(r); VJ.cache = {}; VJ.atualizar?.(); });
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    saiuEm = Date.now();
    if (celular && !(VJ.voltaAte > Date.now())) trancar();
  } else {
    // No computador trocar de aba é normal: tranca depois de 5 minutos fora.
    if (saiuEm && Date.now() - saiuEm > (celular ? 180000 : 300000)) trancar();
    naoSaiu();
  }
});

/* ---------- ajustes do PIN ---------- */
async function criarPin(atual) {
  let primeiro = '';
  return telaPin({ texto: 'Crie um PIN', aoCompletar: async (pin) => {
    if (!primeiro) { primeiro = pin; return { texto: 'Repita o PIN' }; }
    if (pin !== primeiro) { primeiro = ''; throw new Recusa('Não conferem. Crie de novo.'); }
    return pedir('pin_salvar', { pin, atual });
  } });
}
async function trocarPin() {
  let atual;
  const certo = await telaPin({ texto: 'PIN atual', aoCompletar: async (pin) => { await pedir('pin_abrir', { pin }); atual = pin; return true; } });
  return certo && criarPin(atual);
}
const desligarPin = () => telaPin({ texto: 'PIN atual', aoCompletar: (pin) => pedir('pin_remover', { atual: pin }) });
