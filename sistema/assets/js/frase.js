'use strict';
/* Lançar numa frase: "mercado 120 no nubank ontem". Tudo é lido aqui no aparelho; o servidor só sugere a categoria. */
const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const EXTENSO = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900 };
const NUM_EXT = `(?:${Object.keys(EXTENSO).join('|')}|mil)`;
/** "mil e duzentos" vira 1200. */
function porExtenso(t) {
  let total = 0, parte = 0;
  for (const p of t.split(/\s+(?:e\s+)?/)) { if (p === 'mil') { total += (parte || 1) * 1000; parte = 0; } else if (/^\d/.test(p)) parte += parseFloat(p); else parte += EXTENSO[p] || 0; }
  return total + parte;
}
const SEM_FRASE = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const MESES_F = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** Nome curto que identifica a conta ou o cartão: tira as palavras que servem para todos. */
const chavesDe = (nome) => {
  const ws = semAcento(nome).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !/^(do|da|de|meu|minha)$/.test(w));
  const boas = ws.filter((w) => !/^(conta|cartao|banco|principal|conjunta|corrente|poupanca|credito|debito)$/.test(w)), medias = ws.filter((w) => !/^(conta|cartao|banco)$/.test(w));
  return boas.length ? boas : medias.length ? medias : ws;   // "Conta principal" se reconhece por "principal"
};

/** contas: [{id, nome, tipo}], cartoes: [{id, nome}]. Devolve só o que a frase disse. */
function lerFrase(texto, { contas = [], cartoes = [], hj = hoje() } = {}) {
  const r = {}, limpo = texto.replace(/\s+/g, ' ').trim();
  // A mesma posição em t e em limpo: dá para cortar a frase original sem perder acento.
  let t = ' ' + [...limpo.normalize('NFC')].map((c) => semAcento(c)[0] || ' ').join('') + ' ', orig = ' ' + limpo.normalize('NFC') + ' ';
  const tira = (re, f) => { const m = t.match(re); if (!m) return null; const x = f ? f(m) : true; if (x === false) return null; const n = m[0].length; t = t.slice(0, m.index) + ' '.repeat(n) + t.slice(m.index + n); orig = orig.slice(0, m.index) + ' '.repeat(n) + orig.slice(m.index + n); return m; };
  const din2 = (s) => { s = s.replace(/\s/g, ''); if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return Math.round(parseFloat(s) * 100); };
  const dia = (d) => { const [a, m, n] = d; const x = new Date(a, m - 1, n); return x.getMonth() === m - 1 ? `${a}-${String(m).padStart(2, '0')}-${String(n).padStart(2, '0')}` : null; };
  const [ha, hm, hd] = hj.split('-').map(Number);

  /* parcelas */
  tira(/ (?:em |parcelad[oa] em |dividid[oa] em )?(\d{1,3}) ?(?:x|vezes|parcelas)(?= )/, (m) => { const n = Number(m[1]); if (n < 2 || n > 420) return n === 1; r.parcelas = n; });
  if (!r.parcelas) tira(new RegExp(` (?:em |parcelad[oa] em )(${NUM_EXT}(?: e ${NUM_EXT})?) (?:vezes|parcelas)(?= )`), (m) => { const n = porExtenso(m[1]); if (n < 2) return false; r.parcelas = n; });

  /* datas */
  const futuro = / (?:vence|vencimento|pagar|a pagar|receber|a receber|vai cair|pendente)(?= )/.test(t);
  const mais = (n) => { r.data = somaDia(hj, n); };
  tira(/ anteontem(?= )/, () => mais(-2)) || tira(/ ontem(?= )/, () => mais(-1)) || tira(/ hoje(?= )/, () => mais(0)) || tira(/ depois de amanha(?= )/, () => mais(2)) || tira(/ amanha(?= )/, () => mais(1))
    || tira(/ (?:no |em |dia )*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?= )/, (m) => { let a = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : ha; const x = dia([a, Number(m[2]), Number(m[1])]); if (!x) return false; r.data = x; if (!m[3] && !futuro && x > somaDia(hj, 180)) r.data = dia([a - 1, Number(m[2]), Number(m[1])]); })
    || tira(new RegExp(` (?:no |em )?(?:dia )?(\\d{1,2}) de (${MESES_F.join('|')})(?: de (20\\d\\d))?(?= )`), (m) => { const x = dia([Number(m[3] || ha), MESES_F.indexOf(m[2]) + 1, Number(m[1])]); if (!x) return false; r.data = x; if (!m[3] && !futuro && x > somaDia(hj, 180)) r.data = dia([ha - 1, MESES_F.indexOf(m[2]) + 1, Number(m[1])]); })
    || tira(/ (?:no |todo )?dia (\d{1,2})(?= )/, (m) => { const n = Number(m[1]); let x = dia([ha, hm, n]); if (!x) return false; if (futuro && n < hd) { const p = somaMes(hj.slice(0, 7), 1).split('-').map(Number); x = dia([p[0], p[1], n]) || x; } r.data = x; if (/todo/.test(m[0])) r.freq = 'mensal'; })
    || tira(new RegExp(` (?:na |no |nessa |nesse |essa |esse )?(?:ultim[oa] )?(${SEM_FRASE.join('|')})(?: ?-? ?feira)?(?: passad[oa])?(?= )`), (m) => { const alvo = SEM_FRASE.indexOf(m[1]), agora = dataLocal(hj).getDay(); r.data = somaDia(hj, futuro ? ((alvo - agora + 7) % 7 || 7) : -((agora - alvo + 7) % 7 || 7)); });

  /* repetição */
  if (tira(/ (?:todo mes|todos os meses|mensal|mensalmente|por mes|fixo|fixa)(?= )/)) r.freq = 'mensal'; else if (tira(/ (?:toda semana|semanal|por semana)(?= )/)) r.freq = 'semanal'; else if (tira(/ (?:todo ano|anual|por ano)(?= )/)) r.freq = 'anual';

  /* valor */
  const pega = (m, c, mil) => { const v = mil ? Math.round(parseFloat(m.replace(/\./g, '').replace(',', '.')) * 100000) : din2(m); if (!(v > 0)) return false; r.valor = v + (c ? Number(c) : 0); };
  const N = '(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)';
  tira(new RegExp(` (?:de |por |r\\$ ?)*${N} mil(?: reais)?(?= )`), (m) => pega(m[1], 0, true))
    || tira(new RegExp(` (?:de |por )?r\\$ ?${N}(?: reais)?(?= )`), (m) => pega(m[1]))
    || tira(new RegExp(` (?:de |por )?${N} (?:reais|real|conto|contos|pila)(?: e (\\d{1,2})(?: centavos)?)?(?= )`), (m) => pega(m[1], m[2]))
    || tira(new RegExp(` (?:de |por )?(${NUM_EXT}(?: (?:e )?${NUM_EXT})*) (?:reais|real)(?: e (${NUM_EXT}(?: e ${NUM_EXT})?|\\d{1,2}) centavos)?(?= )`), (m) => { const v = porExtenso(m[1]); if (!v) return false; r.valor = v * 100 + (m[2] ? porExtenso(m[2]) : 0); })
    // Sem "R$" nem "reais": vale o número com centavos e, sem ele, o último ("2 litros 9,50", "99 pop 23").
    || tira(new RegExp(` (?:de |por )?(\\d{1,3}(?:\\.\\d{3})*,\\d{1,2}|\\d+,\\d{1,2})(?= )`), (m) => pega(m[1]))
    || tira(new RegExp(` (?:de |por )?${N}(?= )(?!.* \\d+(?:[.,]\\d+)? )`), (m) => pega(m[1]))
    || tira(new RegExp(` (?:de |por )?(${NUM_EXT}(?: (?:e )?${NUM_EXT})+|cem|mil|${Object.keys(EXTENSO).filter((k) => EXTENSO[k] >= 10).join('|')})(?= )`), (m) => { r.valor = porExtenso(m[1]) * 100; });
  // "10x de 50": o valor dito é o de cada parcela.
  if (r.parcelas && r.valor && /(?:x|vezes|parcelas) de (?:r\$ ?)?[\d]/.test(semAcento(limpo))) r.modo = 'parcela';

  /* tipo */
  if (tira(/ (?:transferi|transferir|transferencia|passei|mandei)(?= )/, (m) => / (?:para|pra|pro) /.test(t) && (/transf/.test(m[0]) || / d[aoe] .* (?:para|pra|pro) /.test(t)))) r.tipo = 'transferencia';
  else if (tira(/ (?:recebi|receber|a receber|ganhei|entrou|caiu|vai cair|vendi|reembolso de|recebimento de|recebimento)(?= )/) || / (?:salario|decimo terceiro|13o|ferias|rendimento|freela)(?= )/.test(t)) r.tipo = 'receita';
  else if (tira(/ (?:gastei|paguei|comprei|pagar|a pagar|gasto|compra de|compra|paguei a|debitou)(?= )/)) r.tipo = 'despesa';

  /* conta ou cartão */
  const noCartao = / (?:cartao|credito)(?= )/.test(t) || !!r.parcelas, naConta = / (?:conta|debito|pix)(?= )/.test(t);
  const achar = (lista, onde = t) => lista.map((c) => { const ks = chavesDe(c.nome), n = ks.filter((k) => new RegExp(`(?<![a-z0-9])${k}(?![a-z0-9])`).test(onde)); return { c, n: n.length, k: n, tudo: n.length === ks.length }; }).filter((x) => x.n).sort((a, b) => b.n - a.n || b.tudo - a.tudo)[0];
  const cortar = (ks, liga) => ks.forEach((k) => tira(new RegExp(` (?:(?:${liga}) )?(?:o |a )?(?:(?:conta|cartao|banco)(?: d[aoe])? )?${k}(?= )`)));
  if (r.tipo === 'transferencia') {
    const [a, b] = t.split(/ (?:para|pra|pro) (?:a |o )?/), de = achar(contas, a + ' '), para = achar(contas, ' ' + (b || '') + ' ');
    if (de) r.conta = String(de.c.id);
    if (para && para.c.id !== de?.c.id) r.destino = para.c.id;
    r.descricao = '';
  } else {
    const k = r.tipo === 'receita' || naConta && !noCartao ? null : achar(cartoes), c = achar(contas);
    const fica = k && (!c || noCartao || k.n >= c.n) ? { o: 'c' + k.c.id, k: k.k } : c ? { o: String(c.c.id), k: c.k } : null;
    if (fica) { r.conta = fica.o; cortar(fica.k, 'n[oa]|em|com|pel[oa]|d[oa]|via|pra|para'); }
    else if (/ (?:em |no )?(?:dinheiro|especie)(?= )/.test(t)) { const d = contas.find((x) => x.tipo === 'carteira'); if (d) r.conta = String(d.id); }
    else if (noCartao && cartoes.length === 1 && / (?:cartao|credito)(?= )/.test(t)) r.conta = 'c' + cartoes[0].id;
    else if (naConta && contas[0]) r.conta = String(contas[0].id);
    tira(/ (?:n[oa] |em |com |pel[oa] |via |de )?(?:cartao(?: de credito)?|credito|debito|pix|dinheiro|especie|conta)(?= )/);
  }
  /* pago */
  if (tira(/ (?:pendente|vence|vencimento|ainda nao paguei|nao pago|nao paga)(?= )/) || (r.data && r.data > hj) || (futuro && !r.data)) r.pago = false;
  else if (r.data) r.pago = true;

  /* o que sobra é a descrição */
  if (r.descricao === undefined) {
    let d = orig.replace(/\s+/g, ' ').trim(), antes;
    const liga = /^(?:e|de|do|da|dos|das|no|na|nos|nas|em|com|por|para|pra|pro|o|a|os|as|um|uma|ao|à|,|-|:)\s+|\s+(?:e|de|do|da|dos|das|no|na|nos|nas|em|com|por|para|pra|pro|o|a|os|as|um|uma|ao|à|,|-|:)$|^[,.\-:;]+|[,.\-:;]+$/i;
    do { antes = d; d = d.replace(liga, '').trim(); } while (d !== antes);
    if (/^(?:e|de|do|da|no|na|em|com|por|para|pra|o|a|um|uma)$/i.test(d)) d = '';
    if (d) r.descricao = maiusc(d).slice(0, 120); else delete r.descricao;
  }
  return r;
}

/** Campo no alto da folha de lançamento. aplicar(lido, categoria) preenche a folha. */
function montarFrase(el, aplicar, tipoAtual) {
  const i = $('input', el);
  let t, n = 0, dica = null, dito = '';
  const ler = () => {
    const x = lerFrase(i.value, { contas: contasLivres(), cartoes: cartoesLivres() });
    aplicar(x, dica && dito === (x.descricao || '') ? dica : null);
    if ((x.descricao || '') === dito) return;
    dito = x.descricao || ''; dica = null;
    clearTimeout(t);
    if (dito.length < 2 || x.tipo === 'transferencia') return;
    t = setTimeout(async () => {
      const eu = ++n, tipo = x.tipo || tipoAtual();
      try { const r = await pedir('frase', { texto: dito, tipo }); if (eu === n && el.isConnected) { dica = r; ler(); } } catch { /* a categoria fica para a pessoa escolher */ }
    }, 350);
  };
  i.addEventListener('input', ler);
  // O teclado sai e a folha preenchida aparece; Salvar já fica à mão.
  i.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); ler(); i.blur(); $('[type=submit]', i.form).focus({ preventScroll: true }); });
}
