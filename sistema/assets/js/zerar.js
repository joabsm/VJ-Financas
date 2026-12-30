'use strict';
/* Começar do zero: aceite, senha e código por notificação. A conta de acesso continua. */
async function comecarDoZero() {
  let r;
  try { r = await pedir('zerar_ver'); } catch (e) { return falhou(e); }
  const conj = r.perfis.find((p) => p.tipo === 'conjunto');
  const quantos = (p) => [[p.lancamentos, 'lançamento', 'lançamentos'], [p.cartoes, 'cartão', 'cartões'], [p.objetivos, 'objetivo', 'objetivos'], [p.notas, 'nota', 'notas'], [p.leituras, 'leitura de energia', 'leituras de energia'], [p.abastecimentos, 'abastecimento', 'abastecimentos']].filter(([n]) => n).slice(0, 3).map(([n, um, varios]) => `${n} ${n > 1 ? varios : um}`).join(', ') || 'Vazio';
  const lista = (cl, nome, itens) => html`<section class="vai-fica ${cl}"><h3>${nome}</h3><ul>${itens.map((t) => html`<li>${ic(cl === 'vai' ? 'x' : 'check')}<span>${t}</span></li>`)}</ul></section>`;
  const f = folha('Começar do zero', html`<form class="forma"><div class="papel" style="box-shadow:0 0 0 1px var(--traco)">${r.perfis.map((p) => html`<label class="item chave-linha">${disco(p.tipo === 'conjunto' ? 'users' : 'user', p.tipo === 'conjunto' ? '#00805C' : '#1F3F8F', 'p')}<span class="meio"><b>${p.nome}</b><span class="sub"><span>${quantos(p)}</span></span></span><input type="checkbox" class="chave" name="${p.tipo}" ${p.tipo === 'pessoal' && new Trecho('checked')}></label>`)}</div>
    <div class="recado" data-par hidden>${ic('users')}<span>${conj?.par} também recebe um código. Sem ele, o Conjunto fica como está.</span></div>
    <div class="recado" data-copia hidden>${ic('copy')}<span>O que você enviou para o Conjunto sai de lá também.</span></div>
    ${lista('vai', 'Apaga', ['Lançamentos, contas e cartões', 'Categorias, orçamentos e objetivos', 'Notas, consumo, comprovantes e extratos'])}
    ${lista('fica', 'Continua', ['Sua conta, foto, senha e PIN', 'Vínculo, assinatura e suporte'])}
    <button type="button" class="bt leve" data-planilha>${ic('download-simple')}Baixar uma planilha antes</button>
    <label class="aceite"><input type="checkbox" name="aceito" required><span>Li e aceito os <a href="termos.php" target="_blank">Termos de uso</a>. Sei que some na hora e não volta.</span></label>
    <input type="email" autocomplete="username" value="${VJ.e.eu.email}" hidden>${senhaCampo('senha', 'Senha', 'current-password')}<button class="bt cheio" type="submit">Receber código</button></form>`, { classe: 'pequena' });
  const forma = $('form', f.el), marcados = () => r.perfis.filter((p) => forma.elements[p.tipo].checked);
  const ver = () => {
    const m = marcados().map((p) => p.tipo);
    $('[data-par]', f.el).hidden = !(conj?.par && m.includes('conjunto'));
    $('[data-copia]', f.el).hidden = !(r.envia && m.includes('pessoal') && !m.includes('conjunto'));
    $('[type=submit]', forma).disabled = $('[data-planilha]', f.el).disabled = !m.length;
  };
  ver();
  forma.addEventListener('change', ver);
  $('[data-planilha]', f.el).addEventListener('click', (e) => comBotao(e.currentTarget, async () => {
    // O relatório aceita dois anos: um ano e meio para trás e o que já está lançado para a frente.
    const de = somaMes(mesDe(hoje()), -18) + '-01', ate = somaDia(somaMes(mesDe(hoje()), 7) + '-01', -1);
    for (const p of marcados()) {
      const x = await pedir('relatorio_exportar', { perfil: p.id, de, ate, formato: 'xlsx' });
      const url = URL.createObjectURL(new File([Uint8Array.from(atob(x.dados), (c) => c.charCodeAt(0))], x.nome, { type: x.tipo })), a = document.createElement('a');
      a.href = url; a.download = `${p.tipo}-${x.nome}`; f.el.append(a); jaVolto(); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 9000);
    }
    avisar('Planilha salva');
  }));
  ligarForma(forma, async (d) => {
    const pode = await prepararCodigo(), dados = { senha: d.senha, aceito: d.aceito, pessoal: !!d.pessoal, conjunto: !!d.conjunto };
    const mandar = () => pedirCodigo('zerar_codigo', { ...dados, mostra: pode }, 'Para começar do zero no VJ Finanças. Vale por 10 minutos.');
    digitarCodigo(f, { pode, r: await mandar(), mandar, botao: 'Apagar e começar do zero', fazer: async (c) => {
      await pedir('zerar', { ...dados, ...c });
      try { sessionStorage.vjAviso = 'Pronto. Começou do zero.'; } catch { /* segue */ }
      jaVolto();
      location.replace('index.php?r=' + Date.now());
    } });
  });
}
