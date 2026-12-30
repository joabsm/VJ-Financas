'use strict';
/* Abertura animada, entrada, convite e recuperação de senha. */
const url = new URL(location.href);
const convite = url.searchParams.get('convite');
const acesso = url.searchParams.get('acesso');

/** V cai, o verde sobe, o J fecha a curva e a seta dispara. */
function abertura(alvo, ritmo = 1) {
  const a = $('#abertura');
  let ja = false;
  try { ja = !!sessionStorage.vjAberto; sessionStorage.vjAberto = '1'; } catch { /* segue */ }
  let acabou;
  const fimDela = new Promise((ok) => { acabou = ok; });
  const sair = () => {
    acabou();
    const r = alvo()?.getBoundingClientRect();
    const fim = () => a.remove();
    if (!r || calmo) return gsap.to(a, { opacity: 0, duration: .25, onComplete: fim });
    // O fundo da abertura encolhe até virar o topo da tela.
    gsap.timeline({ onComplete: fim })
      .to($$('svg,.nome,.lema', a), { opacity: 0, y: -30, duration: .25, stagger: .03, ease: 'power2.in' })
      .to(a, { clipPath: `inset(${Math.max(0, r.top)}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px round ${getComputedStyle(alvo()).borderTopLeftRadius})`, duration: .6, ease: 'expo.inOut' }, '-=.08')
      .to(a, { opacity: 0, duration: .2 }, '-=.1');
  };
  if (calmo || ja) { gsap.delayedCall(calmo ? .3 : .15, sair); return fimDela; }
  const inteiro = 'polygon(0% 0%,100% 0%,100% 100%,0% 100%)';
  gsap.timeline({ onComplete: sair })
    .fromTo('.abertura .v1', { clipPath: 'polygon(0% 0%,100% 0%,100% 0%,0% 0%)' }, { clipPath: inteiro, duration: .38, ease: 'power2.in' }, .1)
    .fromTo('.abertura .v2', { clipPath: 'polygon(0% 100%,100% 100%,100% 100%,0% 100%)' }, { clipPath: inteiro, duration: .4, ease: 'power3.out' })
    .fromTo('.abertura .j', { clipPath: 'polygon(0% 100%,0% 100%,0% 100%,0% 100%)' }, { clipPath: 'polygon(0% 100%,0% -140%,240% 100%,100% 100%)', duration: .5, ease: 'power2.inOut' }, '-=.28')
    .fromTo('.abertura .seta', { x: -230, y: 245, opacity: 0, scale: .55, transformOrigin: '0% 100%' }, { x: 0, y: 0, opacity: 1, scale: 1, duration: .62, ease: 'back.out(1.7)' }, '-=.16')
    .fromTo('.abertura .nome span', { yPercent: 115 }, { yPercent: 0, duration: .5, ease: 'power3.out' }, '-=.42')
    .fromTo('.abertura .lema', { opacity: 0 }, { opacity: .85, duration: .35 }, '-=.15')
    .to({}, { duration: .45 })
    .timeScale(ritmo);
  return fimDela;
}

function telaEntrada(miolo, topo) {
  por($('#app'), html`<div class="entrada"><div class="lado"><svg class="traco" viewBox="0 0 400 400" preserveAspectRatio="none" aria-hidden="true"><path fill="none" stroke="#22D699" stroke-width="2" vector-effect="non-scaling-stroke" d="M-10 390C60 388 100 366 170 368S290 352 330 286 378 130 420 50"/></svg>
    ${topo || html`${marca()}<div class="nome"><b>VJ</b> Finanças</div>`}</div><main class="painel"><div>${miolo}</div></main></div>`);
  const t = $('.traco path');
  if (!calmo) { const c = t.getTotalLength() * 4; gsap.fromTo(t, { strokeDasharray: c, strokeDashoffset: c }, { strokeDashoffset: 0, duration: 2.6, delay: .4, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' }); }
}
const trocarPainel = (m) => { const p = $('.painel>div'); por(p, m); if (!calmo) gsap.from(p.children, { y: 16, opacity: 0, duration: .4, stagger: .05, ease: 'power3.out', clearProps: 'all' }); };

const aceite = () => html`<label class="aceite"><input type="checkbox" name="aceite" required><span>Li e aceito os <a href="termos.php" target="_blank">Termos de uso</a> e a <a href="privacidade.php" target="_blank">Privacidade</a></span></label>`;
const falarCom = () => VJ.e.contato && html`<a class="bt texto" href="https://wa.me/${VJ.e.contato}" target="_blank" rel="noopener">${ic('whatsapp-logo')}Suporte</a>`;

async function depoisDeEntrar(r) {
  if (r.espera) {
    await mostrarCodigo(r.codigo);
    history.replaceState(null, '', location.pathname);
    return trocarPainel(html`<h1>Conta criada</h1><div class="forma"><p style="font-weight:500">Falta a liberação do acesso.</p><button type="button" class="bt cheio" data-ir-para="entrar">Entrar</button></div><div class="rodape">${falarCom()}</div>`);
  }
  const { codigo, ...d } = r;
  VJ.cache = {}; VJ.antes = {}; VJ.indo = {};
  guardarResumo(d);
  history.replaceState(null, '', location.pathname);
  if (convite && !d.perfis.some((p) => p.membros.length > 1) && !codigo) { Object.assign(VJ.e, d, { dentro: true }); return aceitarConvite(); }
  Object.assign(VJ.e, d, { dentro: true });
  aplicarTema(d.eu.tema);
  raiz.dataset.perfil = perfilAtual().tipo;
  corBarra();
  if (codigo) await mostrarCodigo(codigo);
  montarQuadro();
  if (!calmo) gsap.from('#tela', { opacity: 0, y: 14, duration: .45, ease: 'power3.out', clearProps: 'all' });
  aoAbrir();
}

function miEntrar() {
  let salvo = '';
  try { salvo = localStorage.vjEmail || ''; } catch { /* segue */ }
  return html`<h1>Entrar</h1><form class="forma" data-f="entrar">${campo('email', 'E-mail', { tipo: 'email', valor: salvo, autocomplete: 'username', required: true, inputmode: 'email' })}${senhaCampo('senha', 'Senha', 'current-password')}
    <label class="marcar"><input type="checkbox" class="chave" name="lembrar" checked><span>Lembrar</span></label>
    <div class="entrar-linha"><button class="bt cheio" type="submit">Entrar</button><button type="button" class="digital" data-digital aria-label="Entrar com digital" hidden>${ic('fingerprint')}</button></div></form>
    <div class="rodape"><button type="button" class="bt texto" data-ir-para="recuperar">Esqueci a senha</button>${VJ.e.aberto && html`<button type="button" class="bt texto" data-ir-para="criar">Criar conta</button>`}</div><div class="rodape legais"><a href="termos.php">Termos de uso</a><a href="privacidade.php">Privacidade</a></div>`;
}
const miRecuperar = () => html`<h1>Nova senha</h1><form class="forma" data-f="recuperar">${campo('email', 'E-mail', { tipo: 'email', autocomplete: 'username', required: true })}
  ${campo('codigo', 'Código de recuperação', { required: true, autocomplete: 'off', autocapitalize: 'characters', placeholder: 'XXXX-XXXX-XXXX-XXXX' })}${senhaCampo('senha', 'Nova senha', 'new-password')}<button class="bt cheio" type="submit">Salvar e entrar</button></form>
  <div class="rodape"><button type="button" class="bt texto" data-ir-para="entrar">Voltar</button>${falarCom()}</div>`;
const miCriar = () => html`<h1>Criar conta</h1><form class="forma" data-f="criar">${campo('nome', 'Seu nome', { required: true, maxlength: 80, autocomplete: 'name' })}${campo('email', 'E-mail', { tipo: 'email', autocomplete: 'username', required: true })}${senhaCampo('senha', 'Senha', 'new-password')}
  ${aceite()}<input name="site" tabindex="-1" autocomplete="off" aria-hidden="true" class="so-leitor"><button class="bt cheio" type="submit">Criar conta</button></form><div class="rodape"><button type="button" class="bt texto" data-ir-para="entrar">Já tenho conta</button></div>`;
const miConvite = (c) => html`<h1>${c.nome.split(' ')[0]} convidou você</h1><form class="forma" data-f="convite">${campo('nome', 'Seu nome', { required: true, maxlength: 80, autocomplete: 'name' })}${campo('email', 'E-mail', { tipo: 'email', autocomplete: 'username', required: true })}${senhaCampo('senha', 'Senha', 'new-password')}
  ${aceite()}<button class="bt cheio" type="submit">Criar conta</button></form><div class="rodape"><button type="button" class="bt texto" data-ir-para="entrar">Já tenho conta</button></div>`;

function ligarEntrada() {
  const p = $('.painel');
  const ligar = async () => {
    const f = $('form', p);
    if (!f) return;
    ligarForma(f, async (d) => {
      if (f.dataset.f === 'entrar') {
        const r = await pedir('entrar', d);
        try { d.lembrar ? localStorage.vjEmail = d.email : localStorage.removeItem('vjEmail'); } catch { /* segue */ }
        return depoisDeEntrar(r);
      }
      return depoisDeEntrar(await pedir({ recuperar: 'recuperar', criar: 'criar_conta' }[f.dataset.f] || 'convite_criar_conta', { ...d, convite, acesso: acesso || '' }));
    });
    const b = $('[data-digital]', p);
    if (b && Digital.tem() && await Digital.pode()) b.hidden = false;
  };
  p.addEventListener('click', (e) => {
    const v = e.target.closest('[data-ir-para]'), d = e.target.closest('[data-digital]');
    if (v) { trocarPainel({ recuperar: miRecuperar, criar: miCriar }[v.dataset.irPara]?.() || miEntrar()); ligar(); }
    if (d) comBotao(d, async () => depoisDeEntrar(await Digital.entrar(!!Digital.ler('vjTrava'))));
  });
  ligar();
}

async function aceitarConvite() {
  try {
    const c = await pedir('convite_ver', { convite });
    const r = await perguntar(`Vincular com ${c.nome.split(' ')[0]}?`, [{ nome: 'Vincular', valor: 1, cl: 'cheio' }]);
    if (r) { Object.assign(VJ.e, await pedir('convite_aceitar', { convite })); }
    raiz.dataset.perfil = perfilAtual().tipo; corBarra();
    montarQuadro(); aoAbrir();
    if (r) avisar(`Vinculado com ${c.nome.split(' ')[0]}`);
  } catch (e) { montarQuadro(); aoAbrir(); falhou(e); }
}

/* O aplicativo pode ficar aberto de um dia para o outro: ao voltar, confere a data. */
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !VJ.e.dentro || new Date().toLocaleDateString('sv') === hoje()) return;
  try { const r = await pedir('inicio'); if (r.hoje !== hoje()) { VJ.e.hoje = r.hoje; esquecer(); receberInicio(r); VJ.atualizar(); } } catch { /* tenta na próxima volta */ }
});

function aoAbrir() {
  const novo = url.searchParams.get('novo');
  try { if (sessionStorage.vjAviso) { avisar(sessionStorage.vjAviso, { tempo: 6000 }); delete sessionStorage.vjAviso; } } catch { /* segue */ }
  if (novo === 'leitura') location.hash = '#/consumo/nova';
  else if (novo === 'abastecer') location.hash = '#/consumo/abastecer';
  else if (novo) setTimeout(() => lancar({}, novo === 'receita' ? 'receita' : 'despesa'), 500);
  if (url.searchParams.has('recebido')) setTimeout(() => abrirRecebidos().catch(falhou), 500);
  if (url.searchParams.has('aviso')) setTimeout(() => abrirDoAviso({ id: url.searchParams.get('aviso'), p: url.searchParams.get('p'), pagar: url.searchParams.has('pagar') }), 400);
  const calma = novo || url.searchParams.has('recebido') || url.searchParams.has('aviso');
  // Veio de uma notificação ou de um compartilhamento: vai direto ao assunto, e os pendentes ficam para a próxima.
  if (calma) { Pendentes.em = Date.now(); Pendentes.dia = hoje(); }
  setTimeout(async () => { if (!pilha.length) await pedirAceite(); Lembretes.abrir(calma ? null : Pendentes.ver()).catch(() => {}); }, calma ? 9000 : VJ.e.aceitar ? 900 : 1500);
  setTimeout(conferirPixAberto, 1200);
  Digital.voltar().catch(() => {});
  setTimeout(buscarEmSilencio, 2500);
}

(async () => {
  document.body.classList.toggle('privado', VJ.oculto);
  corBarra();
  if (url.search) history.replaceState(null, '', convite && !VJ.e.dentro ? location.pathname + '?convite=' + encodeURIComponent(convite) : acesso && !VJ.e.dentro ? location.pathname + '?acesso=' + encodeURIComponent(acesso) : location.pathname + location.hash);
  if (VJ.e.erro) { telaEntrada(html`<h1>Fora do ar</h1><p style="margin-bottom:20px;font-weight:500">${VJ.e.erro}</p><button type="button" class="bt cheio largo" id="denovo">Tentar de novo</button>`); $('#denovo').onclick = () => location.reload(); abertura(() => $('.lado')); return; }
  if (VJ.e.trancado) {
    const abriu = abertura(() => null, 1.45);
    let r;
    // Recarregou a página sem fechar: o passe desta aba ainda vale.
    if (passe.ler()) { try { r = await pedir('inicio'); } catch { /* cai no PIN */ } } else { await abriu; r = await destrancar(); }
    if (!r) return location.reload();
    delete VJ.e.trancado;
    guardarResumo(r);
    Object.assign(VJ.e, r, { dentro: true });
    raiz.dataset.perfil = perfilAtual().tipo;
    corBarra();
    if (convite) aceitarConvite();
    else { montarQuadro(); if (!calmo) gsap.from('#tela', { opacity: 0, y: 14, duration: .4, ease: 'power3.out', clearProps: 'all' }); aoAbrir(); }
  } else if (VJ.e.dentro && !convite) { montarQuadro(); abertura(() => $('.hero')); aoAbrir(); }
  else if (VJ.e.dentro) { abertura(() => null); aceitarConvite(); }
  else {
    // Ninguém entrou neste aparelho: a agenda de quem saiu não fica.
    window.caches?.delete('vj-lembretes').catch(() => {});
    let c;
    let vale = false;
    if (convite) try { c = await pedir('convite_ver', { convite }); } catch (e) { setTimeout(() => falhou(e), 2600); }
    else if (acesso) try { vale = (await pedir('acesso_ver', { acesso })).vale; } catch (e) { setTimeout(() => falhou(e), 2600); }
    telaEntrada(c ? miConvite(c) : vale ? miCriar() : miEntrar(), c && html`<div class="par" style="margin:0;--papel:#021346">${pessoa(c, 'g')}<span class="pessoa g vaga">${ic('plus')}</span></div><div class="nome"><b>VJ</b> Finanças</div>`);
    ligarEntrada();
    abertura(() => $('.lado'));
    let recado;
    try { recado = sessionStorage.vjAviso; delete sessionStorage.vjAviso; } catch { /* segue */ }
    if (recado) setTimeout(() => avisar(recado, { ruim: recado !== 'Conta apagada', tempo: 6000 }), 900);
  }
  if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
