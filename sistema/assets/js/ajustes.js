'use strict';
/* Ajustes: conta, vínculo, segurança, aparência e atualização do sistema. */
const linhaAj = (icone, nome, at, fim, cor = '#3B6FE0', cl = '') => html`<button type="button" class="item ${cl}" data-aj="${at}">${disco(icone, cor, 'p')}<span class="meio"><b>${nome}</b></span>${fim}${ic('caret-right')}</button>`;

TELAS.ajustes = (el) => {
  const eu = VJ.e.eu, par = VJ.e.perfis.find((p) => p.tipo === 'conjunto' && p.membros.length > 1)?.membros.find((m) => m.id !== eu.id);
  por(el, html`<div class="pagina estreita" style="padding-top:calc(18px + env(safe-area-inset-top))"><header><h2 style="font-size:26px">Ajustes</h2></header>
    <button type="button" class="papel cartao-eu" data-aj="eu">${pessoa(eu, 'g')}<span><b>${eu.nome}</b><small>${eu.email}</small></span>${ic('pencil-simple')}</button>
    ${VJ.e.assinatura && html`<div class="papel">${linhaAj('crown-simple', 'Assinatura', 'assinatura', seloAssinatura(VJ.e.assinatura), '#D9A21B')}</div>`}
    <div class="papel">${linhaAj('link', par ? 'Vínculo' : 'Vincular pessoa', 'vinculo', par && html`<span style="display:flex;align-items:center;gap:8px;font-weight:500">${pessoa(par)}${par.nome.split(' ')[0]}</span>`, '#00A96B')}${VJ.e.perfis.some((p) => p.tipo === 'conjunto') && linhaAj('copy', 'Pessoal no Conjunto', 'espelho', !VJ.e.envia && html`<span style="color:var(--tinta2)">Desligado</span>`, '#3B6FE0')}</div>
    <div class="papel">${linhaAj('bell', 'Lembretes', 'lembretes', Lembretes.pode() && Lembretes.ligado() ? '' : html`<span style="color:var(--tinta2)">Desligados</span>`, '#E8743B')}${linhaAj('lock-key', 'Segurança', 'seguranca', '', '#6B4BD8')}
      <div class="item">${disco('circle-half', '#64748B', 'p')}<span class="meio"><b>Tema</b></span>${seg('tema', [['auto', 'Auto'], ['claro', 'Claro'], ['escuro', 'Escuro']], eu.tema, 'mini')}</div></div>
    ${eu.admin && html`<div class="papel">${linhaAj('cloud-arrow-down', 'Atualização', 'sistema', VJ.novidade ? html`<span class="selo" style="background:var(--alerta-fundo);color:var(--alerta)">${VJ.novidade}</span>` : html`<span style="color:var(--tinta2)">${VJ.e.versao}</span>`, '#0F8A7E')}
      ${linhaAj('shield-check', 'Administração', 'painel', VJ.e.fila > 0 && html`<span class="selo cheio">${VJ.e.fila}</span>`, '#6B4BD8')}</div>`}
    <div class="papel">${linhaAj('info', 'Sobre', 'sobre', html`<span style="color:var(--tinta2)">${VJ.e.versao}</span>`, '#64748B')}</div>
    <button type="button" class="bt texto perigo" data-aj="sair" style="justify-self:center">${ic('sign-out')}Sair</button></div>`);
  ligarSeg($('.seg', el), (t) => { aplicarTema(t); eu.tema = t; pedir('eu_salvar', { tema: t }).catch(falhou); });
  $('.pagina', el).addEventListener('click', async (e) => {
    const b = e.target.closest('[data-aj]');
    if (!b) return;
    const f = { eu: abrirEu, lembretes: abrirLembretes, vinculo: abrirVinculo, espelho: abrirEspelho, seguranca: abrirSeguranca, sistema: abrirSistema, assinatura: abrirAssinatura, painel: abrirPainel, sobre: abrirSobre,
      sair: async () => { if (await perguntar('Sair?', [{ nome: 'Sair', valor: 1, cl: 'leve perigo' }])) { try { await Promise.race([Lembretes.sair(), new Promise((ok) => setTimeout(ok, 2500))]); await pedir('sair'); location.href = 'index.php'; } catch (x) { falhou(x); } } } }[b.dataset.aj];
    f();
  });
};

/** A administração é outro aplicativo: com o VJ instalado, ela abre fora dele. */
function abrirPainel() { if (Lembretes.instalado()) open('painel/', '_blank'); else location.href = 'painel/'; }

/* ---------- sobre ---------- */
function abrirSobre() {
  const f = folha('Sobre', html`<div class="sobre"><div class="logo-s">${marca()}<b><i>VJ</i> Finanças</b></div><button type="button" class="chip" data-historico>${VJ.e.versao}</button>
    <div class="papel" style="box-shadow:0 0 0 1px var(--traco)"><button type="button" class="item" data-historico>${disco('clock-counter-clockwise', '#3B6FE0', 'p')}<span class="meio"><b>Histórico de alterações</b></span>${ic('caret-right')}</button>
      <a class="item" href="termos.php">${disco('file-text', '#64748B', 'p')}<span class="meio"><b>Termos de uso</b></span>${ic('caret-right')}</a><a class="item" href="privacidade.php">${disco('lock-key', '#6B4BD8', 'p')}<span class="meio"><b>Privacidade</b></span>${ic('caret-right')}</a></div>
    <small>© ${hoje().slice(0, 4)} VJ Finanças</small></div>`, { classe: 'pequena' });
  f.el.addEventListener('click', (e) => { const b = e.target.closest('[data-historico]'); if (b) comBotao(b, abrirHistorico); });
}
async function abrirHistorico() {
  const r = await pedir('historico');
  folha('Histórico de alterações', html`<div class="historico">${r.lista.map((v) => html`<section><h3>Versão ${v.versao}${v.versao === r.versao && html`<span class="selo">Atual</span>`}</h3><small>${v.data.split('-').reverse().join('/')}</small><ul>${v.itens.map((i) => html`<li>${i}</li>`)}</ul></section>`)}</div>
    <div class="pe"><button type="button" class="bt cheio largo" data-fechar>OK</button></div>`, { classe: 'pequena centro' });
}

function abrirEu() {
  const eu = VJ.e.eu;
  let cor = eu.cor;
  const f = folha('Seus dados', html`<div class="minha-foto"></div><form class="forma">${campo('nome', 'Nome', { valor: eu.nome, required: true, maxlength: 80, autocomplete: 'name' })}${campo('email', 'E-mail', { tipo: 'email', valor: eu.email, required: true, autocomplete: 'email' })}
    <div><span class="rotulo">Cor</span><div class="cores">${CORES.map((x) => html`<button type="button" style="--c:${x}" data-cor="${x}" aria-pressed="${x === cor}" aria-label="Cor ${x}">${ic('check')}</button>`)}</div></div>
    <div class="pe"><button class="bt cheio largo" type="submit">Salvar</button></div></form>${!eu.admin && html`<button type="button" class="bt texto perigo" data-apagar-conta style="margin:14px auto 0;display:flex">Apagar minha conta</button>`}`);
  $('[data-apagar-conta]', f.el)?.addEventListener('click', apagarMinhaConta);
  const forma = $('form', f.el), mf = $('.minha-foto', f.el);
  const verFoto = () => por(mf, html`<button type="button" class="troca-foto" data-foto aria-label="Trocar foto">${pessoa({ ...VJ.e.eu, cor }, 'gg')}<span>${ic('camera')}</span></button>${VJ.e.eu.foto && html`<button type="button" class="bt texto perigo" data-sem-foto>Remover foto</button>`}`);
  verFoto();
  mf.addEventListener('click', async (e) => {
    try {
      const r = e.target.closest('[data-foto]') ? await trocarFoto() : e.target.closest('[data-sem-foto]') ? await pedir('foto_apagar') : null;
      if (!r) return;
      entrarPerfil(r); verFoto();
      avisar(r.eu.foto ? 'Foto salva' : 'Foto removida');
    } catch (x) { falhou(x); }
  });
  forma.addEventListener('click', (e) => { const b = e.target.closest('[data-cor]'); if (b) { cor = b.dataset.cor; if (!VJ.e.eu.foto) verFoto(); $$('[data-cor]', forma).forEach((x) => x.setAttribute('aria-pressed', x === b)); } });
  ligarForma(forma, async (d) => {
    const n = await (d.email.trim().toLowerCase() === eu.email ? pedir('eu_salvar', { ...d, cor }) : comSenha('Trocar e-mail', (senha) => pedir('eu_salvar', { ...d, cor, senha })));
    if (!n) return;
    entrarPerfil(n); await f.fechar(); avisar('Salvo');
  });
}

/* ---------- vínculo ---------- */
async function abrirVinculo() {
  let r;
  try { r = await pedir('vinculo'); if (!r.pessoa && !r.convite) r = await pedir('vinculo_convidar'); } catch (e) { return falhou(e); }
  const eu = VJ.e.eu;
  if (r.pessoa) {
    const f = folha('Vínculo', html`<div class="forma"><div class="par" style="margin:10px 0 0">${pessoa(eu, 'g')}${pessoa(r.pessoa, 'g')}</div><h2 style="text-align:center">${eu.nome.split(' ')[0]} e ${r.pessoa.nome.split(' ')[0]}</h2>
      <button type="button" class="bt texto perigo" data-x style="justify-self:center">${ic('link-break')}Desvincular</button></div>`, { classe: 'pequena' });
    $('[data-x]', f.el).addEventListener('click', async () => {
      if (!await perguntar(`Desvincular de ${r.pessoa.nome.split(' ')[0]}?`, [{ nome: 'Desvincular', valor: 1, cl: 'leve perigo' }], `O perfil Conjunto fica com ${r.pessoa.dono ? 'você' : r.pessoa.nome.split(' ')[0]}.`)) return;
      try { entrarPerfil(await pedir('vinculo_desfazer')); await f.fechar(); avisar('Vínculo desfeito'); } catch (e) { falhou(e); }
    });
    return;
  }
  const f = folha('Convite', '', { classe: 'pequena' });
  const ver = () => {
    const q = qrcode(0, 'M');
    q.addData(r.convite.link); q.make();
    por($('.rolagem', f.el), html`<div class="forma"><div class="qr">${new Trecho(q.createSvgTag({ scalable: true, margin: 0 }))}</div>
      <p style="text-align:center;color:var(--tinta2);font-weight:500">Vale até ${curta(r.convite.expira.slice(0, 10))}</p>
      <button type="button" class="bt cheio" data-enviar>${ic('share-network')}Enviar convite</button><button type="button" class="bt leve" data-copiar>${ic('copy')}Copiar link</button>
      <button type="button" class="bt texto" data-novo style="justify-self:center">Gerar outro</button></div>`);
  };
  ver();
  f.el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-copiar]')) copiar(r.convite.link);
    if (e.target.closest('[data-enviar]')) {
      const texto = `${eu.nome.split(' ')[0]} convidou você para o VJ Finanças`;
      jaVolto();
      if (navigator.share) navigator.share({ title: 'VJ Finanças', text: texto, url: r.convite.link }).catch(() => {});
      else open('https://wa.me/?text=' + encodeURIComponent(`${texto}: ${r.convite.link}`), '_blank', 'noopener');
    }
    const n = e.target.closest('[data-novo]');
    if (n) comBotao(n, async () => { r = await pedir('vinculo_convidar'); ver(); avisar('Novo convite criado'); });
  });
}

/* ---------- segurança ---------- */
function mostrarCodigo(codigo) {
  return new Promise((ok) => {
    const f = folha('Código de recuperação', html`<div class="forma"><div class="codigo">${codigo}</div><p style="text-align:center;font-weight:500">Guarde em local seguro</p>
      <button type="button" class="bt leve" data-c>${ic('copy')}Copiar</button><button type="button" class="bt cheio" data-fechar>Já guardei</button></div>`, { classe: 'pequena', aoFechar: ok });
    $('[data-c]', f.el).addEventListener('click', () => copiar(codigo));
  });
}
async function abrirSeguranca() {
  let r;
  try { r = await pedir('seguranca'); } catch (e) { return falhou(e); }
  const pode = await Digital.pode();
  const f = folha('Segurança', '');
  const ver = () => por($('.rolagem', f.el), html`<div class="forma" style="gap:22px">
    <div class="papel" style="box-shadow:0 0 0 1px var(--traco)"><label class="item" style="cursor:pointer">${disco('password', '#00A96B', 'p')}<span class="meio"><b>PIN ao abrir</b></span><input type="checkbox" class="chave" data-pin ${VJ.e.eu.pin && new Trecho('checked')}></label>${VJ.e.eu.pin && linhaAj('password', 'Trocar PIN', 'pin', '', '#00A96B')}${linhaAj('key', 'Trocar senha', 'senha', '', '#6B4BD8')}${linhaAj('note-pencil', 'Novo código de recuperação', 'codigo', '', '#E8743B')}</div>
    ${(pode || r.digitais.length > 0) && html`<section class="bloco"><header><h2>Digital</h2>${pode && html`<button type="button" class="bt texto" data-digital>${ic('plus')}Adicionar</button>`}</header>${r.digitais.length > 0 && html`<div class="papel" style="box-shadow:0 0 0 1px var(--traco)">${r.digitais.map((d) => html`<div class="item">${disco('fingerprint', '#00A96B', 'p')}<span class="meio"><b>${d.nome}</b><span class="sub">${quando(d.criado_em)}</span></span><button type="button" class="redondo" data-xd="${d.id}" aria-label="Remover">${ic('trash')}</button></div>`)}</div>`}</section>`}
    <section class="bloco"><header><h2>Aparelhos</h2></header><div class="papel" style="box-shadow:0 0 0 1px var(--traco)">${r.aparelhos.map((a) => html`<div class="item">${disco('devices', a.atual ? '#00A96B' : '#64748B', 'p')}<span class="meio"><b>${a.nome}</b><span class="sub">${a.atual ? 'Este aparelho' : quando(a.visto)}</span></span>${!a.atual && html`<button type="button" class="redondo" data-xa="${a.id}" aria-label="Desconectar">${ic('sign-out')}</button>`}</div>`)}</div></section></div>`);
  ver();
  f.el.addEventListener('change', (e) => { if (e.target.matches('[data-pin]')) ligarPin(e.target, ver); });
  f.el.addEventListener('click', async (e) => {
    const aj = e.target.closest('[data-aj]')?.dataset.aj, dg = e.target.closest('[data-digital]'), xd = e.target.closest('[data-xd]'), xa = e.target.closest('[data-xa]');
    try {
      if (aj === 'pin') { const n = await trocarPin(); if (n) { receberInicio(n); avisar('PIN trocado'); } }
      if (aj === 'senha') trocarSenha();
      if (aj === 'codigo') { const n = await comSenha('Novo código', (senha) => pedir('codigo_novo', { senha })); if (n) mostrarCodigo(n.codigo); }
      if (dg) await comBotao(dg, async () => { r = await Digital.cadastrar(); ver(); avisar('Digital cadastrada'); });
      if (xd) { r = await pedir('digital_apagar', { id: Number(xd.dataset.xd) }); ver(); }
      if (xa) { r = await pedir('aparelho_sair', { id: xa.dataset.xa }); ver(); }
    } catch (x) { falhou(x); }
  });
}
async function ligarPin(c, ver) {
  const querer = c.checked;
  try {
    const r = await (querer ? criarPin() : desligarPin());
    if (r) { receberInicio(r); avisar(querer ? 'PIN ativado' : 'PIN desativado'); }
  } catch (x) { falhou(x); }
  ver();
}
/** Pede a senha da conta, só fecha quando ela estiver certa e devolve a resposta. Desistir devolve null. */
function comSenha(titulo, fazer) {
  return new Promise((ok) => {
    let r = null;
    const f = folha(titulo, html`<form class="forma"><input type="email" autocomplete="username" value="${VJ.e.eu.email}" hidden>${senhaCampo('senha', 'Senha', 'current-password')}<button class="bt cheio" type="submit">Continuar</button></form>`, { classe: 'pequena', aoFechar: () => ok(r) });
    ligarForma($('form', f.el), async (d) => { r = await fazer(d.senha); await f.fechar(); });
  });
}
function trocarSenha() {
  const f = folha('Trocar senha', html`<form class="forma"><input type="email" autocomplete="username" value="${VJ.e.eu.email}" hidden>${senhaCampo('atual', 'Senha atual', 'current-password')}${senhaCampo('senha', 'Nova senha', 'new-password')}<button class="bt cheio" type="submit">Salvar</button></form>`, { classe: 'pequena' });
  ligarForma($('form', f.el), async (d) => { await pedir('senha_trocar', d); await f.fechar(); avisar('Senha trocada'); });
}

/* ---------- atualização ---------- */
/** Uma vez a cada 12 horas, em silêncio, para acender o aviso no menu. */
async function buscarEmSilencio() {
  if (!VJ.e.eu.admin) return;
  try { const s = await pedir('sistema_buscar', { automatico: true }); marcarNovidade(s.nova?.versao); } catch { /* tenta de novo depois */ }
}
function marcarNovidade(v) {
  VJ.novidade = v || '';
  marcarPontos();
  if (VJ.tela === 'ajustes' && !pilha.length) TELAS.ajustes($('#tela'));
}
async function abrirSistema() {
  let s;
  try { s = await pedir('sistema'); } catch (e) { return falhou(e); }
  const f = folha('Atualização', html`<div class="forma" style="gap:20px"><div class="versao">${marca()}<span class="n livre">${s.versao}</span><small></small></div><div class="acao forma"></div></div>`);
  const cx = $('.versao', f.el), sub = $('small', cx), acao = $('.acao', f.el);
  const ver = () => {
    if (s.nova) {
      por($('.n', cx), html`${s.versao} <span style="opacity:.45">${new Trecho('&rsaquo;')}</span> <span class="receita">${s.nova.versao}</span>`);
      sub.textContent = '';
      por(acao, html`${s.nova.novidades.length > 0 && html`<ul class="novidades">${s.nova.novidades.map((n) => html`<li>${ic('check')}<span>${n}</span></li>`)}</ul>`}<button type="button" class="bt cheio" data-atualizar>${ic('cloud-arrow-down')}Atualizar</button>`);
    } else {
      por($('.n', cx), html`${s.versao}`);
      sub.textContent = s.buscado_em ? `Última busca: ${quando(s.buscado_em).toLowerCase()}` : '';
      por(acao, html`<button type="button" class="bt cheio" data-buscar>${ic('magnifying-glass')}Buscar atualização</button>`);
    }
  };
  ver();
  f.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-buscar]'), a = e.target.closest('[data-atualizar]');
    if (b) {
      cx.classList.add('busca');
      await comBotao(b, async () => { const [r] = await Promise.all([pedir('sistema_buscar'), new Promise((ok) => setTimeout(ok, 1000))]); s = r; marcarNovidade(s.nova?.versao); ver(); if (!s.nova) sub.textContent = 'Você está na versão mais nova'; });
      cx.classList.remove('busca');
    }
    if (a) atualizarSistema(f, s, cx, acao, ver);
  });
}
function recarregar() { jaVolto(); location.replace('index.php?r=' + Date.now() + location.hash); }

async function atualizarSistema(f, s, cx, acao, ver) {
  const passos = [['Baixar', 'sistema_baixar'], ['Guardar cópia', 'sistema_copiar'], ['Instalar', 'sistema_instalar'], ['Ajustar banco', 'sistema_concluir']];
  por(acao, html`<ol class="etapas">${passos.map(([n]) => html`<li>${n}</li>`)}</ol>`);
  cx.classList.add('busca');
  const li = $$('.etapas li', acao);
  const segurar = (e) => e.preventDefault();
  addEventListener('beforeunload', segurar);
  let copia, chave, i = 0;
  try {
    for (; i < passos.length; i++) {
      li[i].className = 'vai';
      const [r] = await Promise.all([pedir(passos[i][1], { copia }), new Promise((ok) => setTimeout(ok, 450))]);
      copia = r.copia || copia; chave = r.chave || chave;
      li[i].className = 'foi';
    }
    removeEventListener('beforeunload', segurar);
    cx.classList.remove('busca');
    por($('.n', cx), html`${s.nova.versao}`);
    $('small', cx).textContent = 'Atualizado';
    if (!calmo) await gsap.to($('.seta', cx), { x: 420, y: -450, duration: .7, delay: .35, ease: 'power3.in' });
    recarregar();
  } catch (e) {
    removeEventListener('beforeunload', segurar);
    cx.classList.remove('busca');
    // Depois de trocar os arquivos, qualquer falha devolve a versão que funcionava.
    if (chave) {
      let ok = false;
      try { ok = (await (await fetch('restaurar.php', { method: 'POST', body: JSON.stringify({ chave }) })).json()).ok; } catch { /* sem resposta */ }
      try { sessionStorage.vjAviso = ok ? `A atualização falhou. A versão ${s.versao} voltou.` : 'A atualização falhou.'; } catch { /* segue */ }
      recarregar();
      return;
    }
    falhou(e);
    ver();
  }
}
