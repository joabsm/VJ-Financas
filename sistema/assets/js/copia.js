'use strict';
/* Cópia de segurança: um zip que a pessoa guarda onde quiser e que o VJ sabe restaurar. O zip é montado e lido no aparelho. */
const Zip = {
  tabela: null,
  crc(b) {
    const t = this.tabela ||= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    let c = 0xFFFFFFFF;
    for (let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  },
  /** itens: [{ nome, dados: Uint8Array }]. Guarda sem comprimir: fotos e PDFs já vêm comprimidos. */
  montar(itens) {
    const partes = [], indice = [], agora = new Date();
    const hora = agora.getHours() << 11 | agora.getMinutes() << 5 | agora.getSeconds() >> 1, dia = (agora.getFullYear() - 1980) << 9 | (agora.getMonth() + 1) << 5 | agora.getDate();
    let pos = 0;
    for (const { nome, dados } of itens) {
      const n = new TextEncoder().encode(nome), crc = this.crc(dados);
      const cab = (central) => {
        const v = new DataView(new ArrayBuffer(central ? 46 : 30)), o = central ? 2 : 0;
        v.setUint32(0, central ? 0x02014B50 : 0x04034B50, true);
        if (central) v.setUint16(4, 20, true);
        v.setUint16(4 + o, 20, true); v.setUint16(6 + o, 0x0800, true); v.setUint16(10 + o, hora, true); v.setUint16(12 + o, dia, true);
        v.setUint32(14 + o, crc, true); v.setUint32(18 + o, dados.length, true); v.setUint32(22 + o, dados.length, true); v.setUint16(26 + o, n.length, true);
        if (central) v.setUint32(42, pos, true);
        return v.buffer;
      };
      indice.push(cab(true), n);
      partes.push(cab(false), n, dados);
      pos += 30 + n.length + dados.length;
    }
    const tam = indice.reduce((s, x) => s + x.byteLength, 0), fim = new DataView(new ArrayBuffer(22));
    fim.setUint32(0, 0x06054B50, true); fim.setUint16(8, itens.length, true); fim.setUint16(10, itens.length, true); fim.setUint32(12, tam, true); fim.setUint32(16, pos, true);
    return new Blob([...partes, ...indice, fim.buffer], { type: 'application/zip' });
  },
  /** Lê o índice e devolve um leitor por nome: só abre da memória o que for pedido. */
  async abrir(arq) {
    const ler = async (a, b) => new DataView(await arq.slice(a, b).arrayBuffer()), ruim = () => { throw new Recusa('Este arquivo não é uma cópia do VJ.'); };
    const ini = Math.max(0, arq.size - 65557), f = await ler(ini, arq.size);
    let p = f.byteLength - 22;
    while (p >= 0 && f.getUint32(p, true) !== 0x06054B50) p--;
    if (p < 0) ruim();
    const n = f.getUint16(p + 10, true), de = f.getUint32(p + 16, true), v = await ler(de, de + f.getUint32(p + 12, true)), itens = new Map();
    for (let i = 0, o = 0; i < n; i++) {
      if (o + 46 > v.byteLength || v.getUint32(o, true) !== 0x02014B50) ruim();
      const ln = v.getUint16(o + 28, true);
      itens.set(new TextDecoder().decode(new Uint8Array(v.buffer, v.byteOffset + o + 46, ln)), { modo: v.getUint16(o + 10, true), tam: v.getUint32(o + 20, true), onde: v.getUint32(o + 42, true) });
      o += 46 + ln + v.getUint16(o + 30, true) + v.getUint16(o + 32, true);
    }
    return { tem: (x) => itens.has(x), async ler(x) {
      const i = itens.get(x) || ruim(), c = await ler(i.onde, i.onde + 30), a = i.onde + 30 + c.getUint16(26, true) + c.getUint16(28, true), b = arq.slice(a, a + i.tam);
      return new Uint8Array(await (i.modo === 8 ? new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))) : b).arrayBuffer());
    } };
  },
};
const em64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const de64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const tamanhoDe = (b) => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.ceil(b / 1024)) + ' KB';
const quantosTem = (p) => [[p.lancamentos, 'lançamento', 'lançamentos'], [p.notas, 'nota', 'notas'], [p.leituras, 'leitura de energia', 'leituras de energia'], [p.abastecimentos, 'abastecimento', 'abastecimentos'], [p.arquivos, 'arquivo', 'arquivos']].filter(([n]) => n).map(([n, um, varios]) => `${n} ${n > 1 ? varios : um}`).join(', ') || 'Vazio';
const discoPerfil = (t) => disco(t === 'conjunto' ? 'users' : 'user', t === 'conjunto' ? '#00805C' : '#1F3F8F', 'p');

async function abrirSeguro() {
  let r;
  try { r = await pedir('zerar_ver'); } catch (e) { return falhou(e); }
  let ultima = ''; try { ultima = localStorage['vjCopia' + VJ.e.eu.id] || ''; } catch { /* segue */ }
  const arqs = r.perfis.reduce((s, p) => s + p.arquivos, 0), fina = new Trecho('style="box-shadow:0 0 0 1px var(--traco)"');
  const f = folha('Cópia de segurança', html`<form class="forma"><div class="papel" ${fina}>${r.perfis.map((p) => html`<label class="item chave-linha">${discoPerfil(p.tipo)}<span class="meio"><b>${p.nome}</b><span class="sub"><span>${quantosTem(p)}</span></span></span><input type="checkbox" class="chave" name="p${p.id}" checked></label>`)}
      ${arqs > 0 && html`<label class="item chave-linha">${disco('paperclip', '#64748B', 'p')}<span class="meio"><b>Fotos e PDFs</b></span><input type="checkbox" class="chave" name="arquivos" checked></label>`}</div>
    <button class="bt cheio" type="submit">${ic('download-simple')}Baixar cópia</button>
    <small class="quem-n ultima">${ultima && `Última: ${quando(ultima)}`}</small>
    <div class="pronto"></div>
    <button type="button" class="bt leve" data-restaurar>${ic('arrow-counter-clockwise')}Restaurar uma cópia</button></form>`, { classe: 'pequena' });
  let url;
  ligarForma($('form', f.el), async (d) => {
    const perfis = r.perfis.filter((p) => d['p' + p.id]).map((p) => p.id), bt = $('[type=submit]', f.el);
    const { copia } = await pedir('copia', { perfis }), todos = d.arquivos ? copia.perfis.flatMap((p) => p.arquivos) : [], itens = [];
    const nome = (a) => `arquivos/${a.id}.${a.tipo === 'pdf' ? 'pdf' : 'jpg'}`;
    for (let i = 0; i < todos.length;) {
      // Até 20 por vez, sem passar de uns 4 MB: a hospedagem recusa respostas grandes.
      let n = 1, s = todos[i].tamanho;
      while (n < 20 && todos[i + n] && s + todos[i + n].tamanho < 3800000) s += todos[i + n++].tamanho;
      const lote = todos.slice(i, i + n), { lista } = await pedir('copia_arquivos', { ids: lote.map((a) => a.id) });
      lista.forEach((x) => itens.push({ nome: nome(lote.find((a) => a.id === x.id)), dados: de64(x.dados) }));
      i += n;
      bt.dataset.andou = `${Math.round(i * 100 / todos.length)}%`;
    }
    delete bt.dataset.andou;
    if (!d.arquivos) copia.perfis.forEach((p) => { p.arquivos = []; });
    const arq = new File([Zip.montar([{ nome: 'dados.json', dados: new TextEncoder().encode(JSON.stringify(copia)) }, ...itens])], `vj-financas-copia-${copia.quando.slice(0, 10)}.zip`, { type: 'application/zip' });
    try { localStorage['vjCopia' + VJ.e.eu.id] = copia.quando; } catch { /* segue */ }
    $('.ultima', f.el).textContent = `Última: ${quando(copia.quando)}`;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(arq);
    const salvar = () => { jaVolto(); const a = document.createElement('a'); a.href = url; a.download = arq.name; f.el.append(a); a.click(); a.remove(); };
    if (!celular) { salvar(); return avisar('Cópia salva'); }
    const envia = navigator.canShare?.({ files: [arq] });
    por($('.pronto', f.el), html`<div class="forma" style="gap:12px"><div class="recado">${ic('check-circle-cheio')}<span><b>${arq.name}</b>${tamanhoDe(arq.size)}</span></div><div class="${envia && 'dupla'}"><button type="button" class="bt cheio largo" data-salva>${ic('download-simple')}Salvar</button>${envia && html`<button type="button" class="bt leve largo" data-envia>${ic('share-network')}Enviar</button>`}</div></div>`);
    $('[data-salva]', f.el).onclick = salvar;
    if (envia) $('[data-envia]', f.el).onclick = () => { jaVolto(); navigator.share({ files: [arq] }).catch(() => {}); };
    bt.hidden = true;
    $('.pronto', f.el).scrollIntoView({ block: 'nearest', behavior: calmo ? 'auto' : 'smooth' });
  });
  $('form', f.el).addEventListener('change', () => { $('[type=submit]', f.el).hidden = false; por($('.pronto', f.el), ''); });
  $('[data-restaurar]', f.el).addEventListener('click', async () => {
    const [arq] = await escolherArquivo('.zip,application/zip,application/x-zip-compressed');
    naoSaiu();
    if (arq) try { await abrirRestauro(arq, r); } catch (e) { falhou(e instanceof Recusa ? e : new Recusa('Este arquivo não é uma cópia do VJ.')); }
  });
}

/** Mostra o que tem no arquivo antes de trocar qualquer coisa. */
async function abrirRestauro(arq, aqui) {
  const z = await Zip.abrir(arq), copia = JSON.parse(new TextDecoder().decode(await z.ler('dados.json')));
  if (copia?.vj !== 1 || !Array.isArray(copia.perfis)) throw new Recusa(copia?.vj > 1 ? 'Esta cópia é de um VJ mais novo. Atualize antes.' : 'Este arquivo não é uma cópia do VJ.');
  const linhas = copia.perfis.map((p) => ({ p, d: aqui.perfis.find((x) => x.tipo === p.tipo), tem: { lancamentos: p.tabelas?.lancamentos?.length || 0, notas: p.tabelas?.notas?.length || 0, leituras: (p.tabelas?.medidor_leituras?.length || 0) + (p.tabelas?.medidor_contas?.length || 0), arquivos: (p.arquivos || []).filter((a) => z.tem(`arquivos/${Number(a.id)}.${a.tipo === 'pdf' ? 'pdf' : 'jpg'}`)).length } })).filter((x) => x.d);
  if (!linhas.length) throw new Recusa('Esta cópia é do Conjunto, e você ainda não tem um.');
  const preso = (x) => !!x.d.par && x.d.lancamentos > 0, fina = new Trecho('style="box-shadow:0 0 0 1px var(--traco)"');
  const f = folha('Restaurar cópia', html`<form class="forma"><div class="recado">${ic('clock-counter-clockwise')}<span><b>${quando(String(copia.quando || '').slice(0, 19))}</b>${arq.name}</span></div>
    <div class="papel" ${fina}>${linhas.map((x, i) => html`<label class="item chave-linha">${discoPerfil(x.p.tipo)}<span class="meio"><b>${x.d.nome}</b><span class="sub"><span>${quantosTem(x.tem)}</span></span></span><input type="checkbox" class="chave" name="r${i}" ${!preso(x) && x.tem.lancamentos + x.tem.notas + x.tem.leituras > 0 && new Trecho('checked')} ${preso(x) && new Trecho('disabled')}></label>`)}</div>
    ${linhas.some(preso) && html`<div class="recado">${ic('users')}<span>O Conjunto tem lançamentos de vocês dois. Para restaurar, comece ele do zero antes.</span></div>`}
    <div class="recado troca" hidden>${ic('warning-circle')}<span></span></div>
    <input type="email" autocomplete="username" value="${VJ.e.eu.email}" hidden>${senhaCampo('senha', 'Senha', 'current-password')}<button class="bt cheio" type="submit">Restaurar</button></form>`, { classe: 'pequena' });
  const forma = $('form', f.el), marcadas = () => linhas.filter((_, i) => forma.elements['r' + i].checked);
  const ver = () => {
    const some = marcadas().filter((x) => x.d.lancamentos + x.d.notas + x.d.leituras > 0), a = $('.troca', f.el);
    a.hidden = !some.length;
    $('span', a).textContent = some.length ? `O que está aqui agora sai: ${some.map((x) => `${quantosTem(x.d)} no ${x.d.nome}`).join('; ')}.` : '';
    $('[type=submit]', forma).disabled = !marcadas().length;
  };
  ver();
  forma.addEventListener('change', ver);
  ligarForma(forma, async (d) => {
    const bt = $('[type=submit]', forma);
    let ruins = 0;
    for (const { p, d: alvo } of marcadas()) {
      const r = await pedir('restaurar', { perfil: alvo.id, senha: d.senha, tipo: p.tipo, copia: { vj: copia.vj, pessoas: copia.pessoas }, tabelas: p.tabelas, arquivos: (p.arquivos || []).map(({ id, lancamento_id, nota_id }) => ({ id, lancamento_id, nota_id })) });
      for (const [i, a] of r.arquivos.entries()) {
        const o = p.arquivos.find((x) => x.id === a.id), n = `arquivos/${Number(a.id)}.${o.tipo === 'pdf' ? 'pdf' : 'jpg'}`;
        bt.dataset.andou = `${Math.round(i * 100 / r.arquivos.length)}%`;
        if (z.tem(n)) try { await pedir('comprovante_salvar', { perfil: alvo.id, ...(a.nota ? { nota: a.nota } : { id: a.lancamento }), nome: `${o.nome}.${o.tipo}`, arquivo: em64(await z.ler(n)) }); } catch (e) { if (e.tipo === 'rede') throw e; ruins++; }
      }
      delete bt.dataset.andou;
    }
    try { sessionStorage.vjAviso = ruins ? `Cópia restaurada. ${ruins > 1 ? ruins + ' arquivos não voltaram' : 'Um arquivo não voltou'}.` : 'Cópia restaurada'; } catch { /* segue */ }
    jaVolto();
    location.replace('index.php?r=' + Date.now());
  });
}
