'use strict';
/* Comprovantes: foto, imagem ou PDF preso ao lançamento. */
const ANEXO_MAX = 5000000;
/** Abre a galeria, a câmera ou os arquivos. */
function escolherArquivo(accept, varios = false) {
  return new Promise((ok) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = varios;
    i.onchange = () => ok([...i.files]);
    i.oncancel = () => ok([]);
    jaVolto();
    i.click();
  });
}
const lerBase64 = (arq) => new Promise((ok, no) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1] || ''); l.onerror = () => no(new Recusa('Não consegui abrir este arquivo.')); l.readAsDataURL(arq); });
/** A foto sai do aparelho já reduzida, sem perder a leitura; o PDF vai como está. */
async function prepararAnexo(arq) {
  if (arq.type === 'application/pdf' || /\.pdf$/i.test(arq.name)) {
    if (arq.size > ANEXO_MAX) throw new Recusa('Arquivo grande demais. Use até 5 MB.');
    return { nome: arq.name, tipo: 'pdf', arquivo: await lerBase64(arq) };
  }
  // Comprovante de tela é comprido: o limite é pela área, não pelo lado.
  const c = await abrirImagem(arq, (w, h) => Math.min(1, Math.sqrt(2600000 / (w * h)), 4000 / Math.max(w, h)));
  const m = document.createElement('canvas'), l = Math.min(c.width, c.height);
  m.width = m.height = 132;
  m.getContext('2d').drawImage(c, (c.width - l) / 2, 0, l, l, 0, 0, 132, 132);
  return { nome: arq.name || 'Comprovante', tipo: 'jpg', arquivo: c.toDataURL('image/jpeg', .84).split(',')[1], mini: m.toDataURL('image/jpeg', .7).split(',')[1] };
}
/** Bloco de comprovantes da folha de lançamento. No lançamento novo os arquivos esperam o Salvar. */
function montarAnexos(el, l) {
  let lista = [], novos = [], indo = 0;
  const quadro = (a, i, novo) => html`<button type="button" class="anexo ${a.tipo}" data-${new Trecho(novo ? 'novo' : 'ver')}="${novo ? i : a.id}" aria-label="${novo ? 'Tirar' : 'Abrir'} ${a.nome}">${a.mini ? html`<img src="data:image/jpeg;base64,${a.mini}" alt="">` : ic('file-pdf')}${novo && html`<i>${ic('x')}</i>`}</button>`;
  const ver = () => por(el, html`<span class="rotulo">Comprovante</span><div class="anexos">${lista.map((a) => quadro(a))}${novos.map((a, i) => quadro(a, i, true))}${indo > 0 && html`<span class="anexo gira-anexo"></span>`}${lista.length + novos.length < 6 && html`<button type="button" class="anexo mais-anexo" data-add aria-label="Adicionar comprovante">${ic('paperclip')}</button>`}</div>`);
  const receber = async (arqs) => {
    for (const arq of arqs.slice(0, 6 - lista.length - novos.length)) {
      indo++; ver();
      try {
        const a = await prepararAnexo(arq);
        if (l.id) { lista = (await pedir('comprovante_salvar', { id: l.id, nome: a.nome, arquivo: a.arquivo })).lista; l.anexos = lista.length; VJ.cache = {}; VJ.atualizar?.(); } else novos.push(a);
      } catch (e) { falhou(e); } finally { indo--; ver(); }
    }
  };
  ver();
  if (l.id && l.anexos) pedir('comprovantes', { id: l.id }).then((r) => { lista = r.lista; ver(); }).catch(() => {});
  el.addEventListener('click', async (e) => {
    const n = e.target.closest('[data-novo]'), v = e.target.closest('[data-ver]');
    if (e.target.closest('[data-add]')) receber(await escolherArquivo('image/*,application/pdf', true));
    if (n) { novos.splice(Number(n.dataset.novo), 1); ver(); }
    if (v) verAnexo(lista.find((a) => String(a.id) === v.dataset.ver), (nova) => { lista = nova; l.anexos = nova.length; VJ.cache = {}; VJ.atualizar?.(); ver(); });
  });
  return {
    receber,
    /** Depois de salvar o lançamento novo. */
    async enviar(id) {
      while (indo) await new Promise((ok) => setTimeout(ok, 120));
      let ruim = 0;
      for (const a of novos) try { await pedir('comprovante_salvar', { id, nome: a.nome, arquivo: a.arquivo }); } catch { ruim++; }
      if (novos.length) { VJ.cache = {}; VJ.atualizar?.(); }
      novos = [];
      return ruim;
    },
  };
}
async function verAnexo(a, aoMudar) {
  let b;
  const abrir = async () => 'comprovante.php?b=' + (b = (await pedir('comprovante_ver', { id: a.id })).bilhete);
  let ende;
  try { ende = await abrir(); } catch (e) { return falhou(e); }
  const nome = a.nome + (a.tipo === 'pdf' ? '.pdf' : '.jpg');
  const f = folha(a.nome, html`<div class="ver-anexo">${a.tipo === 'pdf' ? html`<a class="folha-pdf" href="${ende}" target="_blank" rel="noopener">${ic('file-pdf')}<b>${a.nome}</b><span>${a.tamanho < 1000000 ? `${Math.max(1, Math.round(a.tamanho / 1000))} KB` : `${(a.tamanho / 1000000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`}</span><span class="bt cheio">Abrir</span></a>` : html`<div class="lente"><img src="${ende}" alt="${a.nome}"></div>`}
    <div class="dupla"><button type="button" class="bt leve" data-mandar>${ic('share-network')}Enviar</button><button type="button" class="bt leve perigo" data-tirar>${ic('trash')}Apagar</button></div></div>`, { classe: 'larga' });
  $('.lente', f.el)?.addEventListener('click', (e) => {
    const c = e.currentTarget, r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, on = c.classList.toggle('perto');
    if (on) c.scrollTo((c.scrollWidth - c.clientWidth) * x, (c.scrollHeight - c.clientHeight) * y);
  });
  $('.folha-pdf', f.el)?.addEventListener('click', (e) => { jaVolto(); const el = e.currentTarget; abrir().then((u) => { el.href = u; }).catch(() => {}); });
  $('[data-mandar]', f.el).addEventListener('click', (e) => comBotao(e.currentTarget, async () => {
    const r = await fetch(await abrir(), { credentials: 'same-origin' });
    if (!r.ok) throw new Recusa('Não consegui abrir o comprovante.');
    const arq = new File([await r.blob()], nome, { type: a.tipo === 'pdf' ? 'application/pdf' : 'image/jpeg' });
    jaVolto();
    if (navigator.canShare?.({ files: [arq] })) await navigator.share({ files: [arq] }).catch(() => {});
    else { const l = document.createElement('a'); l.href = URL.createObjectURL(arq); l.download = nome; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 9000); }
  }));
  $('[data-tirar]', f.el).addEventListener('click', async () => {
    if (!await perguntar('Apagar o comprovante?', [{ nome: 'Apagar', valor: 1, cl: 'leve perigo' }])) return;
    try { const r = await pedir('comprovante_apagar', { id: a.id }); await f.fechar(); aoMudar(r.lista); avisar('Comprovante apagado'); } catch (e) { falhou(e); }
  });
}

/* ---------- arquivo que chegou pelo "Compartilhar" do celular ---------- */
async function pegarRecebidos() {
  if (!window.caches) return [];
  const c = await caches.open('vj-recebido'), r = [];
  for (const k of await c.keys()) {
    const x = await c.match(k), b = await x.blob();
    r.push(new File([b], decodeURIComponent(x.headers.get('X-Nome') || 'arquivo'), { type: x.headers.get('Content-Type') || '' }));
    await c.delete(k);
  }
  return r;
}
async function abrirRecebidos() {
  const arqs = await pegarRecebidos();
  if (!arqs.length) return;
  const extrato = arqs.find((a) => /\.(ofx|csv|txt|qfx)$/i.test(a.name) || /ofx|csv|text\//.test(a.type));
  if (extrato) return abrirExtrato(extrato);
  lancar({}, 'despesa', { anexos: arqs });
}
