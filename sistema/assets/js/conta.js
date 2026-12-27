'use strict';
/* Da conta de quem usa: suporte, assinatura e avisos no menu. */

/** Bolinhas do menu: novidade do sistema, resposta do suporte e fila da administração. */
function marcarPontos() {
  const liga = (s, v) => $$(s).forEach((a) => a.classList.toggle('aviso-novo', !!v));
  liga('[data-ir=ajustes]', VJ.novidade);
  liga('[data-ir=suporte]', VJ.e.suporte);
  liga('[data-adm]', VJ.e.fila);
  liga('[data-mais-menu]', VJ.novidade || VJ.e.suporte || VJ.e.fila);
}

/* ---------- suporte ---------- */
const COR_ASSUNTO = { Dúvida: ['question', '#2B59C3'], Problema: ['wrench', '#D6456B'], Assinatura: ['crown-simple', '#D9A21B'], Sugestão: ['lightbulb', '#00A96B'] };
TELAS.suporte = async (el, resto, mudou) => {
  if (VJ.e.eu.admin) { location.hash = '#/'; return; }
  // Veio da notificação: abre a conversa direto.
  const id = Number(resto?.[0]);
  if (id) { history.replaceState(history.state, '', '#/suporte'); abrirChamado(id); }
  const ver = (r) => {
    VJ.e.contato = r.contato;
    VJ.e.suporte = r.chamados.filter((c) => c.novo && c.id !== id).length;
    marcarPontos();
    por(el, html`<div class="pagina estreita" style="padding-top:calc(18px + env(safe-area-inset-top))"><section class="bloco"><header><h2 style="font-size:26px">Suporte</h2><button type="button" class="bt texto" data-nova>${ic('plus')}Nova conversa</button></header>
      ${r.chamados.length ? html`<div class="papel">${r.chamados.map((c) => html`<button type="button" class="item" data-c="${c.id}">${disco(...(COR_ASSUNTO[c.assunto] || COR_ASSUNTO.Dúvida))}<span class="meio"><b>${c.assunto}</b><span class="sub"><span>${c.ultima}</span></span></span><span class="fim"><small>${quando(c.mexido_em).split(',')[0]}</small>${c.novo && c.id !== id ? html`<span class="selo cheio">Nova</span>` : c.resolvido || c.andamento ? seloAndamento(c.resolvido ? 2 : c.andamento) : ''}</span></button>`)}</div>`
    : html`<div class="papel vazio">${marca()}<button type="button" class="bt cheio" data-nova>${ic('chat-circle-dots')}Falar com o suporte</button></div>`}</section>
      ${r.contato && html`<a class="bt texto" style="justify-self:center" href="https://wa.me/${r.contato}" target="_blank" rel="noopener">${ic('whatsapp-logo')}WhatsApp</a>`}</div>`);
    $('.pagina', el).onclick = (e) => {
      const c = e.target.closest('[data-c]');
      if (e.target.closest('[data-nova]')) novaConversa();
      if (c) abrirChamado(Number(c.dataset.c));
    };
  };
  if (mudou) el.replaceChildren();
  try { const r = await pedir('suporte'); if (VJ.tela === 'suporte') ver(r); } catch (e) { falhou(e); }
};
async function abrirChamado(id, r) {
  try { r ||= await pedir('suporte_ver', { id }); } catch (e) { return falhou(e); }
  abrirConversa({ titulo: r.assunto, r, meu: false, enviar: (m) => pedir('suporte_enviar', { id: r.id, ...m }), ler: () => pedir('suporte_ver', { id: r.id }), topo: (x) => html`<div class="sobre-chamado">${seloAndamento(x.andamento)}</div>`, aoFechar: () => { if (VJ.tela === 'suporte') VJ.atualizar(); } });
}
/** Com o código de uma falha, a mensagem é opcional: a tela, a hora e o aparelho já vão junto. */
function novaConversa(assunto = 'Dúvida', codigo) {
  const nomeTela = $(`[data-ir="${VJ.tela}"] span:last-child`)?.textContent || '', agora = new Date().toTimeString().slice(0, 5);
  const f = folha(codigo ? 'Avisar o suporte' : 'Nova conversa', html`<form class="forma">${codigo ? html`<div class="vai-junto"><span class="selo atraso">${ic('bug')}${codigo}</span>${nomeTela && html`<span class="selo">${nomeTela}</span>`}<span class="selo n">${agora}</span><span class="selo n">Versão ${VJ.e.v}</span></div>`
    : html`<div class="assuntos">${Object.entries(COR_ASSUNTO).map(([n, [i, c]]) => html`<button type="button" data-a="${n}" aria-pressed="${n === assunto}">${disco(i, c)}${n}</button>`)}</div>`}
    <label class="campo"><span>${codigo ? 'O que você estava fazendo? (opcional)' : 'Mensagem'}</span><textarea name="texto" rows="${codigo ? 3 : 5}" maxlength="2000"></textarea></label>
    <div class="linha-print"><button type="button" class="bt leve" data-anexar>${ic('image')}Print</button><div class="vai-print"></div></div><button class="bt cheio" type="submit">Enviar</button></form>`, { classe: 'pequena' });
  $('.assuntos', f.el)?.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) { assunto = b.dataset.a; $$('[data-a]', f.el).forEach((x) => x.setAttribute('aria-pressed', x === b)); } });
  const print = ligarPrint($('[data-anexar]', f.el), $('.vai-print', f.el), $('textarea', f.el));
  ligarForma($('form', f.el), async (d) => {
    const src = print.src(), r = await pedir('suporte_enviar', { ...d, assunto, falha: codigo || '', ...print.valor() });
    if (src) { const m = r.mensagens.findLast((y) => y.print); if (m) prints.set(m.id, src); }
    avisarOutroLado();
    await f.fechar();
    if (VJ.tela === 'suporte') VJ.atualizar();
    abrirChamado(r.id, r);
  });
}

/* ---------- assinatura ---------- */
const NOME_SIT = { cortesia: ['Cortesia', 'paga'], ativa: ['Ativa', 'paga'], teste: ['Teste', 'aberta'], tolerancia: ['Vencida', 'fechada'], vencida: ['Vencida', 'atrasada'] };
const seloAssinatura = (a) => { const [n, c] = NOME_SIT[a.situacao] || ['Livre', '']; return html`<span class="selo estado ${c}">${n}</span>`; };
const diasAte = (d) => Math.round((dataLocal(d) - dataLocal(hoje())) / 86400000);
/** Só aparece quando falta pouco ou já venceu. */
function faixaAssinatura() {
  const a = VJ.e.assinatura;
  if (!a || a.por || a.situacao === 'cortesia') return '';
  const n = diasAte(a.ate), fora = a.situacao === 'vencida' || a.situacao === 'tolerancia';
  if (a.pix && fora) return html`<button type="button" class="faixa-ass" data-assinatura>${ic('pix-logo')}<span>Pix esperando o pagamento</span><b>Abrir</b></button>`;
  if (a.conferindo) return fora ? html`<button type="button" class="faixa-ass" data-assinatura>${ic('hourglass-medium')}<span>Pagamento em conferência</span></button>` : '';
  if (!fora && n > (a.situacao === 'teste' ? 7 : 5)) return '';
  const em = n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`;
  return html`<button type="button" class="faixa-ass ${fora && 'fora'}" data-assinatura>${ic(fora ? 'warning-circle' : 'hourglass-medium')}<span>${a.situacao === 'vencida' ? 'Assinatura vencida: só leitura' : fora ? `Assinatura venceu em ${curta(a.ate)}` : a.situacao === 'teste' ? `O teste termina ${em}` : `A assinatura vence ${em}`}</span><b>${fora || a.situacao === 'teste' ? 'Assinar' : 'Renovar'}</b></button>`;
}
const PERIODO = { 1: 'por mês', 3: 'por trimestre', 6: 'por semestre', 12: 'por ano' };
const desenharQr = (t) => { const q = qrcode(0, 'M'); q.addData(t); q.make(); return new Trecho(q.createSvgTag({ scalable: true, margin: 0 })); };
const relogio = (s) => s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor(s % 3600 / 60)).padStart(2, '0')} min` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
let assinando = false;
async function abrirAssinatura() {
  if (assinando) return;
  assinando = true;
  let r;
  try { r = await pedir('assinatura'); } catch (e) { assinando = false; return falhou(e); }
  let esc = r.planos.find((p) => p.id === r.atual)?.id || r.planos[0]?.id;
  let pix = r.pix, fim = 0, t1 = 0, t2 = 0, vezes = 0, foi = false;
  const f = folha('Assinatura', '', { aoFechar: () => { assinando = false; clearInterval(t1); clearTimeout(t2); document.removeEventListener('visibilitychange', voltou); if (foi) VJ.atualizar?.(); } });
  const receber = (n) => { r = n; pix = n.pix; if (VJ.e.assinatura !== undefined) VJ.e.assinatura = n.assinatura; };

  /* Com o Pix na tela: conta o tempo e pergunta se já caiu. */
  const parar = () => { clearInterval(t1); clearTimeout(t2); };
  const acompanhar = () => {
    parar();
    fim = Date.now() + pix.resta * 1000;
    vezes = 0;
    const tique = () => { const s = Math.max(0, Math.round((fim - Date.now()) / 1000)), el = $('[data-resta]', f.el); if (el) el.textContent = relogio(s); if (!s) { parar(); conferir(); } };
    tique();
    t1 = setInterval(tique, 1000);
    t2 = setTimeout(conferir, 5000);
  };
  const conferir = async () => {
    clearTimeout(t2);
    if (!pix || foi || f.saindo) return;
    // Trancado pelo PIN ou fora da tela, espera voltar.
    if (!document.hidden && !raiz.dataset.trancado) {
      try {
        const n = await pedir('pix_ver', { id: pix.id });
        if (n.pix.situacao === 'pago') return pago(n);
        if (n.pix.situacao !== 'aguardando') { parar(); pix = null; ver(); return avisar(n.pix.situacao === 'vencido' ? 'Este Pix venceu' : 'Este Pix foi cancelado', { ruim: true }); }
      } catch { /* sem conexão: tenta de novo */ }
    }
    if (pix && !foi && !f.saindo) t2 = setTimeout(conferir, ++vezes < 60 ? 5000 : 15000);
  };
  const voltou = () => { if (!document.hidden && pix && !foi) { clearTimeout(t2); t2 = setTimeout(conferir, 700); } };
  document.addEventListener('visibilitychange', voltou);
  const pago = (n) => {
    parar();
    foi = true;
    const p = n.pix;
    receber({ ...n, pix: null });
    agendaMudou();
    navigator.vibrate?.(60);
    por($('.rolagem', f.el), html`<div class="forma pix-pago"><div class="ok">${ic('check')}</div><h2>Pagamento confirmado</h2><p>${din(p.valor, 'livre')}</p><small>Vale até ${curta(r.assinatura?.ate || r.pagos[0].ate)}</small><button type="button" class="bt cheio largo" data-fechar>Continuar</button></div>`);
    if (!calmo) gsap.timeline().from($('.ok', f.el), { scale: 0, duration: .6, ease: 'back.out(2)' }).from($('.ok .ic', f.el), { scale: 0, rotation: -40, duration: .45, ease: 'back.out(2.4)' }, '-=.3').from($$('.pix-pago>:not(.ok)', f.el), { y: 14, opacity: 0, duration: .35, stagger: .06, ease: 'power3.out', clearProps: 'all' }, '-=.3');
  };

  const linhasPagas = () => r.pagos.length > 0 && html`<section class="bloco"><header><h2>Pagamentos</h2></header><div class="papel" style="box-shadow:0 0 0 1px var(--traco)">${r.pagos.map((x) => html`<div class="item">${disco('receipt', '#00A96B', 'p')}<span class="meio"><b>${x.plano}</b><span class="sub">${curta(x.data)}</span></span><span class="fim">${din(x.valor, 'livre')}<small>até ${curta(x.ate)}</small></span></div>`)}</div></section>`;
  const ver = () => {
    const a = r.assinatura, p = r.planos.find((x) => x.id === esc), livre = !a || a.situacao === 'cortesia' || a.por;
    if (VJ.e.assinatura !== undefined) VJ.e.assinatura = a;
    if (pix && !livre) {
      por($('.rolagem', f.el), html`<div class="forma" style="gap:18px"><div class="pagar-pix"><p>${din(pix.valor, 'livre')}<small>${pix.plano}</small></p><div class="qr">${desenharQr(pix.codigo)}</div>
        <div class="esperando" role="status"><i></i><span>Esperando o pagamento</span><b class="n" data-resta></b></div>
        <button type="button" class="bt cheio largo" data-copia>${ic('pix-logo')}Copiar código Pix</button><button type="button" class="bt texto" data-outro>Trocar plano</button></div>${linhasPagas()}</div>`);
      return acompanhar();
    }
    parar();
    por($('.rolagem', f.el), html`<div class="forma" style="gap:20px">
      ${a && html`<div class="estado-ass">${seloAssinatura(a)}<b>${a.ate ? html`${a.situacao === 'vencida' || a.situacao === 'tolerancia' ? 'Venceu em' : 'Vale até'} ${curta(a.ate)}` : 'Sem vencimento'}</b>${a.por && html`<small>Pela assinatura de ${a.por.split(' ')[0]}</small>`}</div>`}
      ${r.conferir ? html`<div class="recado">${ic('hourglass-medium')}<span><b>Pagamento em conferência</b>${r.conferir.plano}, ${din(r.conferir.valor, 'livre')}</span></div>` : !livre && r.planos.length > 0 && html`
      <div class="escolher-plano">${r.planos.map((x) => html`<button type="button" data-p="${x.id}" aria-pressed="${x.id === esc}"><span><b>${x.nome}</b><small>${PERIODO[x.meses]}</small></span>${din(x.valor, 'livre')}</button>`)}</div>
      ${r.modo === 'mp' && html`<button type="button" class="bt cheio largo" data-gerar>${ic('pix-logo')}Pagar com Pix</button>`}
      ${p.pix && html`<div class="pagar-pix"><div class="qr">${desenharQr(p.pix)}</div><p>${din(p.valor, 'livre')}<small>${r.recebedor}</small></p>
        <button type="button" class="bt leve largo" data-copia>${ic('pix-logo')}Copiar código Pix</button><button type="button" class="bt cheio largo" data-paguei>Já paguei</button></div>`}`}
      ${linhasPagas()}
      <div class="pe-links"><button type="button" class="bt texto" data-ajuda>${ic('chat-circle-dots')}Falar com o suporte</button><a class="bt texto" href="termos.php">Termos de uso</a></div></div>`);
  };
  ver();
  f.el.addEventListener('click', async (e) => {
    const p = e.target.closest('[data-p]'), g = e.target.closest('[data-paguei]'), n = e.target.closest('[data-gerar]');
    if (p) { esc = Number(p.dataset.p); ver(); }
    if (e.target.closest('[data-copia]')) copiar(pix ? pix.codigo : r.planos.find((x) => x.id === esc).pix);
    if (e.target.closest('[data-outro]')) { esc = pix.plano_id; pix = null; ver(); }
    if (e.target.closest('[data-ajuda]')) { await f.fechar(); novaConversa('Assinatura'); }
    if (n) comBotao(n, async () => {
      const x = await pedir('pix_gerar', { plano_id: esc });
      receber(x);
      // Trocou de plano, mas o Pix anterior já tinha sido pago.
      if (!pix) return pago({ ...x, pix: { valor: x.pagos[0].valor } });
      ver();
      $('.rolagem', f.el).scrollTo(0, 0);
      if (!calmo && pix) gsap.from($('.pagar-pix .qr', f.el), { scale: .86, opacity: 0, duration: .5, ease: 'back.out(1.7)', clearProps: 'all' });
    });
    if (g) comBotao(g, async () => { receber(await pedir('assinatura_avisar', { plano_id: esc })); ver(); avisar('Aviso enviado'); VJ.atualizar?.(); });
  });
}
/** Ao abrir: se ficou um Pix sem resposta, descobre se já caiu. */
async function conferirPixAberto() {
  const id = VJ.e.assinatura?.pix;
  if (!id || assinando) return;
  try {
    const n = await pedir('pix_ver', { id });
    if (n.pix.situacao !== 'pago') return;
    VJ.e.assinatura = n.assinatura;
    VJ.atualizar?.();
    agendaMudou();
    avisar(`Pagamento confirmado${n.assinatura?.ate ? `. Vale até ${curta(n.assinatura.ate)}` : ''}`, { tempo: 6000 });
  } catch { /* confere na próxima vez */ }
}

/* ---------- termos ---------- */
/** Conta que já existia ou termos novos: pede o aceite uma vez. */
function pedirAceite() {
  return new Promise((ok) => {
    if (!VJ.e.aceitar) return ok();
    const f = folha('Termos e privacidade', html`<div class="forma"><div class="papel" style="box-shadow:0 0 0 1px var(--traco)"><a class="item" href="termos.php">${disco('file-text', '#2B59C3', 'p')}<span class="meio"><b>Termos de uso</b></span>${ic('caret-right')}</a><a class="item" href="privacidade.php">${disco('shield-check', '#00A96B', 'p')}<span class="meio"><b>Privacidade</b></span>${ic('caret-right')}</a></div>
      <button type="button" class="bt cheio" data-sim>Li e aceito</button></div>`, { classe: 'pequena', aoFechar: ok });
    $('[data-sim]', f.el).addEventListener('click', (e) => comBotao(e.currentTarget, async () => { await pedir('termos_aceitar'); VJ.e.aceitar = false; await f.fechar(); }));
  });
}

/* ---------- apagar a própria conta ---------- */
function apagarMinhaConta() {
  const eu = VJ.e.eu, a = VJ.e.assinatura, par = VJ.e.perfis.find((p) => p.tipo === 'conjunto' && p.membros.length > 1)?.membros.find((m) => m.id !== eu.id);
  const some = [['wallet', 'Contas, cartões e lançamentos'], ['paperclip', 'Comprovantes e extratos'], ['target', 'Orçamentos e objetivos'], ['user', 'Nome, e-mail, foto e acessos']];
  const f = folha('Apagar conta', html`<form class="forma"><ul class="vai-sumir">${some.map(([i, n]) => html`<li>${ic(i)}<span>${n}</span></li>`)}</ul>
    ${a && !a.por && a.situacao === 'ativa' && html`<div class="recado">${ic('crown-simple')}<span>A assinatura até ${curta(a.ate)} será perdida.</span></div>`}
    <p style="font-weight:500">Some na hora e não volta.${par && ` O perfil Conjunto fica com ${par.nome.split(' ')[0]}.`}</p>
    <input type="email" autocomplete="username" value="${eu.email}" hidden>${senhaCampo('senha', 'Senha', 'current-password')}<button class="bt cheio" type="submit">Receber código</button></form>`, { classe: 'pequena' });
  ligarForma($('form', f.el), async (d) => {
    const pode = await prepararCodigo();
    const mandar = () => pedirCodigo('apagar_codigo', { senha: d.senha, mostra: pode }, 'Para apagar sua conta do VJ Finanças. Vale por 10 minutos.');
    digitarCodigo(f, { pode, r: await mandar(), mandar, botao: 'Apagar para sempre', fazer: async (c) => {
      await pedir('eu_apagar', { senha: d.senha, ...c });
      await limparAparelho();
      VJ.e.dentro = false;
      location.replace('index.php');
    } });
  });
}
/** O pedido de permissão precisa nascer do toque no botão. Diz se este aparelho mostra notificação. */
async function prepararCodigo() {
  let pode = Lembretes.pode() && Notification.permission === 'granted';
  if (Lembretes.pode() && Notification.permission === 'default') pode = await Notification.requestPermission() === 'granted';
  if (pode) try { const reg = await Lembretes.registro(); await Promise.race([Lembretes.assinar(reg, (await pedir('lembretes')).chave), new Promise((ok) => setTimeout(ok, 5000))]); } catch { /* o próprio aparelho mostra */ }
  return pode;
}
async function pedirCodigo(rota, dados, texto) {
  const r = await pedir(rota, dados);
  if (r.codigo) await Lembretes.falar({ tipo: 'recado', msg: { titulo: `Código: ${r.codigo.slice(0, 3)} ${r.codigo.slice(3)}`, texto, tag: 'vj-codigo' } });
  delete r.codigo;
  return r;
}
/** Segunda parte: digitar o código que chegou. Com r.par, a outra pessoa também passa o dela. */
function digitarCodigo(f, { pode, r, mandar, botao, fazer }) {
  const veio = pode || r.outros;
  const ver = () => {
    por($('.rolagem', f.el), html`<form class="forma"><div class="recado">${ic(veio ? 'bell-ringing' : 'key')}<span><b>${veio ? 'Veja a notificação' : 'Notificações bloqueadas'}</b>${veio ? (pode ? 'O código chegou neste aparelho.' : 'O código foi para o seu outro aparelho.') : 'Use o código de recuperação da conta.'}</span></div>
      ${campo('codigo', veio ? 'Código' : 'Código de recuperação', { required: true, autocomplete: 'one-time-code', inputmode: veio ? 'numeric' : 'text', autocapitalize: 'characters', maxlength: veio ? 7 : 19, placeholder: veio ? '000 000' : 'XXXX-XXXX-XXXX-XXXX', class: veio ? 'numeros' : '' })}
      ${r.par && campo('codigo2', `Código de ${r.par}`, { required: true, autocomplete: 'off', inputmode: 'numeric', maxlength: 7, placeholder: '000 000', class: 'numeros' })}
      <button class="bt cheio" style="background:var(--g-despesa);color:#fff" type="submit">${botao}</button>${veio && html`<button type="button" class="bt texto" data-de-novo style="justify-self:center">Enviar outro código</button>`}</form>`);
    ligarForma($('form', f.el), fazer);
    $('[data-de-novo]', f.el)?.addEventListener('click', (e) => comBotao(e.currentTarget, async () => { await mandar(); avisar('Código enviado'); }));
    if (veio) setTimeout(() => $('[name=codigo]', f.el)?.focus(), 350);
  };
  ver();
}
/** Nada da conta apagada fica neste aparelho. */
async function limparAparelho() {
  try {
    const reg = await Lembretes.registro();
    for (const n of await reg.getNotifications()) n.close();
    await (await reg.pushManager?.getSubscription())?.unsubscribe();
    await reg.periodicSync?.unregister('lembretes');
  } catch { /* segue */ }
  try { await Promise.all(['vj-lembretes', 'vj-recebido'].map((n) => caches.delete(n))); } catch { /* segue */ }
  try { const tema = localStorage.vjTema; localStorage.clear(); sessionStorage.clear(); if (tema) localStorage.vjTema = tema; sessionStorage.vjAviso = 'Conta apagada'; } catch { /* segue */ }
}
