'use strict';
/* Lembretes de vencimento: a permissão é pedida na tela inicial; a agenda fica no aparelho para avisar com o aplicativo fechado. */
const Lembretes = {
  pode: () => isSecureContext && 'Notification' in window && 'serviceWorker' in navigator && 'showNotification' in ServiceWorkerRegistration.prototype,
  /** Ligado neste aparelho, para esta pessoa. */
  ligado: () => { try { return Notification.permission === 'granted' && localStorage.vjLembretes === String(VJ.e.eu.id); } catch { return false; } },
  /** '0' = desligou de propósito: não liga sozinho na próxima abertura. */
  marcar(v) { try { localStorage.vjLembretes = v ? String(VJ.e.eu.id) : '0'; } catch { /* segue */ } },
  instalado: () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  registro: () => Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Recusa('Feche e abra o aplicativo para ativar.')), 9000))]),
  async falar(m) { (await this.registro()).active?.postMessage(m); },
  async ligar() {
    if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') return false;
    this.marcar(true);
    await this.guardar();
    return true;
  },
  async desligar() {
    this.marcar(false);
    try {
      const reg = await this.registro();
      reg.active?.postMessage({ tipo: 'limpar' });
      await reg.periodicSync?.unregister('lembretes');
      const s = await reg.pushManager?.getSubscription();
      if (s) { await s.unsubscribe(); await pedir('aviso_desligar'); }
      delete localStorage.vjAviso;
    } catch { /* o que importa é a marca deste aparelho */ }
  },
  /** Ao sair da conta: limpa tudo, e quem entrar depois escolhe de novo. */
  async sair() { await this.desligar(); try { delete localStorage.vjLembretes; } catch { /* segue */ } },
  /** Busca o que vence nos próximos dias e deixa com o aparelho. */
  async guardar(r) {
    if (!this.pode() || !this.ligado()) return;
    r ||= await pedir('lembretes');
    const reg = await this.registro();
    reg.active?.postMessage({ tipo: 'agenda', itens: r.itens, config: r.config });
    try { if (reg.periodicSync) await reg.periodicSync.register('lembretes', { minInterval: 6 * 3600000 }); } catch { /* só com o aplicativo instalado */ }
    this.assinar(reg, r.chave).catch(() => {});
  },
  /** Segundo caminho: o servidor avisa este aparelho quando outra pessoa abre o aplicativo. */
  async assinar(reg, chave) {
    if (!reg.pushManager || !chave) return;
    const pub = Uint8Array.from(atob(chave.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    let s = await reg.pushManager.getSubscription();
    const igual = (a) => a && a.byteLength === pub.length && new Uint8Array(a).every((x, i) => x === pub[i]);
    if (s && !igual(s.options.applicationServerKey)) { await s.unsubscribe(); s = null; }
    s ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pub });
    const j = s.toJSON(), marca = VJ.e.eu.id + j.endpoint;
    let ja; try { ja = localStorage.vjAviso; } catch { /* segue */ }
    if (ja === marca) return;
    await pedir('aviso_ligar', { endereco: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
    try { localStorage.vjAviso = marca; } catch { /* segue */ }
  },
  /** Ao abrir: atualiza a agenda, avisa os outros aparelhos ou pede a permissão. */
  async abrir(antes) {
    if (!this.pode()) return;
    let quis; try { quis = localStorage.vjLembretes; } catch { /* segue */ }
    // A agenda guardada é de outra pessoa que usou este aparelho: sai antes de qualquer aviso.
    if (quis && quis !== '0' && quis !== String(VJ.e.eu.id)) { quis = ''; try { (await this.registro()).active?.postMessage({ tipo: 'limpar' }); delete localStorage.vjAviso; } catch { /* segue */ } }
    if (Notification.permission === 'granted' && !quis) this.marcar(true);
    if (this.ligado()) { try { await this.guardar(); } catch { /* fica a agenda anterior */ } }
    pedir('avisos_enviar').catch(() => {});
    if (Notification.permission === 'default') { await antes; this.convidar(); }
  },
  /** A prévia mostra o próximo vencimento de verdade; sem nenhum, diz que é um exemplo. */
  async convidar() {
    let v = {}; try { v = JSON.parse(localStorage.vjConvite || '{}'); } catch { /* segue */ }
    if (v.n >= 3 || (v.em && Date.now() - v.em < 7 * 86400000) || pilha.length || document.querySelector('dialog[open]')) return;
    let prox; try { prox = (await pedir('lembretes')).itens.find((i) => i.d >= hoje() && /^[lf]/.test(i.id) && i.t !== 'receita'); } catch { /* fica o exemplo */ }
    if (pilha.length || document.querySelector('dialog[open]')) return;
    const f = folha('Lembretes', html`<div class="forma convite-aviso"><div class="sino">${ic('bell-ringing-cheio')}</div>
      <div class="previa" aria-hidden="true">${marca()}<span><b>${prox ? `${prox.n} vence ${prox.d === hoje() ? 'hoje' : prox.d === somaDia(hoje(), 1) ? 'amanhã' : `em ${curta(prox.d)}`}` : 'Aviso de vencimento'}</b><small>${prox?.v ? din(prox.v) : prox ? '' : 'Exemplo'}</small></span></div>
      <h2>Avisar dos vencimentos?</h2><button type="button" class="bt cheio" data-sim>${ic('bell')}Permitir notificações</button><button type="button" class="bt texto" data-fechar style="justify-self:center">Agora não</button></div>`,
    { classe: 'pequena', aoFechar: () => { if (!this.ligado()) try { localStorage.vjConvite = JSON.stringify({ n: (v.n || 0) + 1, em: Date.now() }); } catch { /* segue */ } } });
    if (!calmo) {
      gsap.fromTo($('.sino .ic', f.el), { rotation: -22 }, { rotation: 0, duration: 1.5, delay: .45, ease: 'elastic.out(1.4,.18)', transformOrigin: '50% 8%' });
      gsap.from($('.previa', f.el), { y: -26, opacity: 0, scale: .94, duration: .55, delay: .5, ease: 'back.out(1.7)', clearProps: 'all' });
    }
    $('[data-sim]', f.el).addEventListener('click', (e) => comBotao(e.currentTarget, async () => {
      const ok = await this.ligar();
      await f.fechar();
      avisar(ok ? 'Lembretes ativados' : 'As notificações ficaram bloqueadas', { ruim: !ok });
    }));
  },
};
let agendaT;
/** Pagou, lançou ou apagou: a agenda do aparelho acompanha. */
function agendaMudou() { if (!Lembretes.pode() || !Lembretes.ligado()) return; clearTimeout(agendaT); agendaT = setTimeout(() => Lembretes.guardar().catch(() => {}), 2500); }

addEventListener('beforeinstallprompt', (e) => { VJ.instalar = e; });
addEventListener('appinstalled', () => { VJ.instalar = null; if (VJ.e.dentro) Lembretes.guardar().catch(() => {}); });

const ANTES = [[0, 'Só no dia'], [1, '1 dia antes'], [2, '2 dias antes'], [3, '3 dias antes'], [5, '5 dias antes'], [7, '7 dias antes']];
async function abrirLembretes() {
  let r;
  try { r = await pedir('lembretes'); } catch (e) { return falhou(e); }
  const f = folha('Lembretes', '');
  const ver = () => {
    const pode = Lembretes.pode(), on = pode && Lembretes.ligado(), preso = pode && Notification.permission === 'denied', c = r.config, prox = r.itens.filter((i) => i.d >= hoje()).slice(0, 5);
    por($('.rolagem', f.el), html`<div class="forma" style="gap:20px">
      <div class="papel" style="box-shadow:0 0 0 1px var(--traco)"><label class="item" style="cursor:pointer">${disco('bell', '#E8743B', 'p')}<span class="meio"><b>Neste aparelho</b>${(preso || !pode) && html`<span class="sub"><span>${preso ? 'Bloqueadas no navegador' : 'Este navegador não avisa'}</span></span>`}</span><input type="checkbox" class="chave" data-liga ${on && new Trecho('checked')} ${(preso || !pode) && new Trecho('disabled')}></label>
        ${on && !Lembretes.instalado() && VJ.instalar && html`<button type="button" class="item" data-instalar>${disco('device-mobile', '#00A96B', 'p')}<span class="meio"><b>Instalar aplicativo</b></span>${ic('caret-right')}</button>`}
        ${on && html`<button type="button" class="item" data-teste>${disco('bell-ringing', '#64748B', 'p')}<span class="meio"><b>Testar</b></span>${ic('caret-right')}</button>`}</div>
      <div class="papel" style="box-shadow:0 0 0 1px var(--traco)"><label class="item" style="cursor:pointer">${disco('clock', '#3B6FE0', 'p')}<span class="meio"><b>Pendentes ao abrir</b></span><input type="checkbox" class="chave" data-op="abrir" ${c.abrir && new Trecho('checked')}></label></div>
      <label class="campo"><span>Avisar</span><select data-antes>${ANTES.map(([v, n]) => html`<option value="${v}" ${v === c.antes && new Trecho('selected')}>${n}</option>`)}</select></label>
      <div><label class="marcar"><span>Mostrar o valor</span><input type="checkbox" class="chave" data-op="valores" ${c.valores && new Trecho('checked')}></label><label class="marcar"><span>Receitas a receber</span><input type="checkbox" class="chave" data-op="receitas" ${c.receitas && new Trecho('checked')}></label>${dupla() && html`<label class="marcar"><span>Quando ${primeiro(dupla().membros.find((m) => m.id !== VJ.e.eu.id))} lançar</span><input type="checkbox" class="chave" data-op="outra" ${c.outra && new Trecho('checked')}></label><label class="marcar"><span>Orçamento do Conjunto acabando</span><input type="checkbox" class="chave" data-op="orcamento" ${c.orcamento && new Trecho('checked')}></label>`}</div>
      ${prox.length > 0 && html`<section class="bloco"><header><h2>Próximos</h2></header><div class="papel" style="box-shadow:0 0 0 1px var(--traco)">${prox.map((i) => html`<div class="item">${disco(...({ fatura: ['credit-card', '#1F3F8F'], receita: ['hand-coins', '#00A96B'], assinatura: ['crown-simple', '#D9A21B'], teste: ['crown-simple', '#D9A21B'] }[i.t] || ['calendar-blank', '#E8743B']), 'p')}<span class="meio"><b>${i.n}</b><span class="sub"><span class="fixo">${i.d <= somaDia(hoje(), 1) ? nomeDia(i.d) : curta(i.d)}</span>${i.c && html`<span>${i.c}</span>`}</span></span><span class="fim">${i.v > 0 && din(i.v)}</span></div>`)}</div></section>`}</div>`);
  };
  ver();
  f.el.addEventListener('change', async (e) => {
    const t = e.target;
    try {
      if (t.matches('[data-liga]')) { const ok = t.checked ? await Lembretes.ligar() : (await Lembretes.desligar(), true); avisar(!ok ? 'As notificações ficaram bloqueadas' : t.checked ? 'Lembretes ativados' : 'Lembretes desativados', { ruim: !ok }); ver(); if (VJ.tela === 'ajustes') TELAS.ajustes($('#tela')); }
      if (t.matches('[data-antes]') || t.matches('[data-op]')) {
        const op = (n) => $(`[data-op=${n}]`, f.el).checked;
        r = await pedir('lembretes_salvar', { antes: Number($('[data-antes]', f.el).value), valores: op('valores'), receitas: op('receitas'), abrir: op('abrir'), ...(dupla() && { outra: op('outra'), orcamento: op('orcamento') }) });
        ver(); await Lembretes.guardar(r);
      }
    } catch (x) { falhou(x); ver(); }
  });
  f.el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-teste]')) Lembretes.falar({ tipo: 'testar', itens: r.itens.filter((i) => i.d >= hoje() && i.id !== 'a').slice(0, 1), config: r.config }).catch(falhou);
    if (e.target.closest('[data-instalar]') && VJ.instalar) { const p = VJ.instalar; VJ.instalar = null; await p.prompt(); ver(); }
  });
}

/* ---------- toque na notificação ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.tipo === 'abrir') abrirDoAviso(e.data); if (e.data?.tipo === 'ir') irDoAviso(e.data.hash); });
/** Resposta do suporte: vai para a conversa, depois do PIN se estiver trancado. */
async function irDoAviso(hash) { if (destrancando) await destrancando; if (VJ.e.dentro && hash) location.hash = hash; }
/** Leva ao que venceu; "Já paguei" marca como pago com opção de desfazer. */
async function abrirDoAviso({ id = '', p, pagar: quer, editar }) {
  if (destrancando) await destrancando;
  if (!VJ.e.dentro) return;
  p = Number(p);
  try {
    if (p && p !== VJ.e.perfil && VJ.e.perfis.some((x) => x.id === p)) entrarPerfil(await pedir('perfil_trocar', { id: p }));
    if (id === 'a') { if (VJ.e.assinatura) abrirAssinatura(); return; }
    if (id[0] === 'f') { location.hash = '#/cartoes/' + id.slice(1); return; }
    if (id[0] === 'c') { location.hash = '#/fechamento/' + id.slice(1); return; }
    if (id[0] !== 'l') { location.hash = '#/' + ({ m: 'lancamentos', d: 'dois', o: 'orcamentos' }[id] || ''); return; }
    const n = Number(id.slice(1)), l = (await pedir('lancamento', { id: n })).lancamento;
    if (quer && !l.pago) {
      await mudar('lancamento_pagar', { id: n, pago: true });
      return avisar(`${l.descricao}: ${l.tipo === 'receita' ? 'recebido' : 'pago'}`, { acao: 'Desfazer', aoTocar: () => mudar('lancamento_pagar', { id: n, pago: false }).catch(falhou) });
    }
    editar ? lancar(l) : abrirLancamento(l);
  } catch (e) { falhou(e); }
}
