<?php
declare(strict_types=1);
/*
 * Importar extrato: lê OFX e CSV, guarda o que falta decidir em "importados" e transforma em lançamento.
 * Valor negativo = dinheiro saindo. A chave de cada linha impede que o mesmo extrato entre duas vezes.
 */
const EXTRATO_MAX = 3_000_000;
const ACENTOS = ['á' => 'a', 'à' => 'a', 'â' => 'a', 'ã' => 'a', 'ä' => 'a', 'é' => 'e', 'ê' => 'e', 'è' => 'e', 'ë' => 'e', 'í' => 'i', 'ì' => 'i', 'î' => 'i', 'ï' => 'i', 'ó' => 'o', 'ò' => 'o', 'ô' => 'o', 'õ' => 'o', 'ö' => 'o', 'ú' => 'u', 'ù' => 'u', 'û' => 'u', 'ü' => 'u', 'ç' => 'c', 'ñ' => 'n', 'º' => '', 'ª' => ''];

/* ---------- textos, valores e datas ---------- */
function ex_norm(string $s): string { return trim((string)preg_replace('/[^a-z0-9]+/', ' ', strtr(mb_strtolower($s), ACENTOS))); }
function ex_texto(string $b): string
{
    if (str_starts_with($b, "\xEF\xBB\xBF")) $b = substr($b, 3);
    elseif (str_starts_with($b, "\xFF\xFE")) $b = (string)mb_convert_encoding(substr($b, 2), 'UTF-8', 'UTF-16LE');
    elseif (str_starts_with($b, "\xFE\xFF")) $b = (string)mb_convert_encoding(substr($b, 2), 'UTF-8', 'UTF-16BE');
    return mb_check_encoding($b, 'UTF-8') ? $b : (string)mb_convert_encoding($b, 'UTF-8', 'Windows-1252');
}
/** Centavos com sinal, ou null. Entende 1.234,56  1,234.56  -45.9  (45,90)  45,90 D */
function ex_dinheiro(string $s, bool $ponto = false): ?int
{
    $s = str_replace(["\u{a0}", "\u{202f}", ' ', 'R$', 'r$', 'BRL', '$', "'"], '', strtr(trim($s), ['−' => '-', '–' => '-']));
    $neg = false;
    if (preg_match('/^\((.+)\)$/', $s, $m)) { $neg = true; $s = $m[1]; }
    if (preg_match('/^(.*\d)(DB|CR|D|C)$/i', $s, $m)) { $neg = $neg || strtoupper($m[2][0]) === 'D'; $s = $m[1]; }
    if (!preg_match('/^([+-]?)([\d.,]*\d)([+-]?)$/', $s, $m)) return null;
    $neg = $neg || $m[1] === '-' || $m[3] === '-';
    $n = $m[2];
    $v = strrpos($n, ',');
    $p = strrpos($n, '.');
    $corte = null;
    if ($v !== false && $p !== false) $corte = max($v, $p);
    elseif (($u = $v !== false ? $v : $p) !== false && substr_count($n, $n[$u]) === 1 && ($ponto || strlen($n) - $u - 1 !== 3)) $corte = $u;
    $int = preg_replace('/\D/', '', $corte === null ? $n : substr($n, 0, $corte)) ?: '0';
    if (strlen($int) > 9) return null;
    $c = (int)$int * 100 + ($corte === null ? 0 : (int)round((float)('0.' . (substr($n, $corte + 1) ?: '0')) * 100));
    return $neg ? -$c : $c;
}
/** Data em AAAA-MM-DD. Sem ano, vale o mais recente que não passa muito de hoje. */
function ex_data(string $s, bool $mesAntes = false): ?string
{
    $s = trim($s);
    $a = $m = $d = 0;
    if (preg_match('/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/', $s, $x)) [, $a, $m, $d] = array_map('intval', $x);
    elseif (preg_match('/^(\d{4})(\d{2})(\d{2})(?:\d{4}|\d{6})?(?!\d)/', $s, $x) && (int)$x[1] > 1990 && (int)$x[2] <= 12) [, $a, $m, $d] = array_map('intval', $x);
    elseif (preg_match('/^(\d{1,2})[-\/.](\d{1,2})(?:[-\/.](\d{4}|\d{2}))?(?!\d)/', $s, $x)) {
        [$d, $m] = $mesAntes ? [(int)$x[2], (int)$x[1]] : [(int)$x[1], (int)$x[2]];
        $a = isset($x[3]) ? (int)$x[3] : 0;
    } elseif (preg_match('/^(\d{1,2})\s*(?:de |[-\/ ])\s*([a-zç]{3,9})\.?(?:\s*(?:de |[-\/ ])\s*(\d{4}|\d{2}))?/iu', $s, $x)) {
        $i = array_search(substr(ex_norm($x[2]), 0, 3), ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'], true);
        if ($i === false) return null;
        [$d, $m, $a] = [(int)$x[1], $i + 1, (int)($x[3] ?? 0)];
    }
    if ($a > 0 && $a < 100) $a += 2000;
    if (!$a && $m >= 1 && $m <= 12) {
        $a = (int)date('Y');
        if (sprintf('%04d-%02d-%02d', $a, $m, $d) > date('Y-m-d', strtotime('+45 days'))) $a--;
    }
    return $a >= 2000 && $a <= 2100 && checkdate($m, $d, $a) ? sprintf('%04d-%02d-%02d', $a, $m, $d) : null;
}

/* ---------- leitura do arquivo ---------- */
/** Devolve itens [data, valor, descricao, id], ou "colunas" e "amostra" quando a pessoa precisa dizer o que é cada coluna. */
function ex_ler(string $bin, ?array $mapa = null): array
{
    if (str_starts_with($bin, '%PDF') || str_starts_with($bin, "PK\x03\x04") || str_starts_with($bin, "\xD0\xCF\x11\xE0")) throw new Aviso('Exporte o extrato em OFX ou CSV no banco.');
    $t = ex_texto($bin);
    if (str_contains(substr($t, 0, 4000), "\0")) throw new Aviso('Não consegui ler este arquivo. Use OFX ou CSV.');
    return preg_match('/<OFX>|OFXHEADER/i', substr($t, 0, 4000)) ? ex_ofx($t) : ex_csv($t, $mapa);
}
function ex_ofx(string $t): array
{
    $t = (string)preg_replace_callback('/<!\[CDATA\[(.*?)\]\]>/s', fn($m) => htmlspecialchars($m[1]), $t);
    $tag = fn(string $b, string $n) => preg_match("/<$n>\\s*([^<\\r\\n]*)/i", $b, $m) ? trim(html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8')) : '';
    $itens = [];
    $sinal = false;
    foreach (array_slice(preg_split('/<STMTTRN>/i', $t) ?: [], 1) as $b) {
        $b = (string)preg_split('/<\/STMTTRN>|<\/BANKTRANLIST>/i', $b)[0];
        $data = ex_data($tag($b, 'DTPOSTED')) ?? ex_data($tag($b, 'DTUSER'));
        $v = ex_dinheiro($tag($b, 'TRNAMT'), true);
        if (!$data || !$v) continue;
        $nome = $tag($b, 'NAME');
        $memo = $tag($b, 'MEMO');
        $sinal = $sinal || $v < 0;
        $itens[] = ['data' => $data, 'valor' => $v, 'descricao' => $memo === '' ? $nome : ($nome === '' || stripos($memo, $nome) !== false ? $memo : (stripos($nome, $memo) !== false ? $nome : "$nome $memo")), 'id' => $tag($b, 'FITID'), 't' => strtoupper($tag($b, 'TRNTYPE'))];
    }
    // Há bancos que mandam tudo positivo e dizem no tipo o que é saída.
    if (!$sinal) foreach ($itens as &$i) if (in_array($i['t'], ['DEBIT', 'PAYMENT', 'CHECK', 'ATM', 'POS', 'FEE', 'SRVCHG', 'DIRECTDEBIT', 'REPEATPMT'], true)) $i['valor'] = -$i['valor'];
    unset($i);
    $cartao = (bool)preg_match('/<CCSTMTRS>|<CREDITCARDMSGSRSV1>/i', $t);
    $saldo = preg_match('/<LEDGERBAL>(.*?)(<\/LEDGERBAL>|<AVAILBAL>|<\/STMTRS>|$)/is', $t, $m) ? ex_dinheiro($tag($m[1], 'BALAMT'), true) : null;
    return ['formato' => 'OFX', 'cartao' => $cartao, 'banco' => $tag($t, 'ORG') . ' ' . $tag($t, 'BANKID') . ' ' . $tag($t, 'FID'), 'itens' => $itens,
        'saldo' => $cartao ? null : ($saldo ?: null), 'saldo_em' => isset($m[1]) ? ex_data($tag($m[1], 'DTASOF')) : null];
}
function ex_linhas(string $t): array
{
    $ls = array_slice(array_values(array_filter(preg_split('/\r\n|\r|\n/', $t) ?: [], fn($l) => trim($l) !== '')), 0, 60);
    $melhor = [';', 0];
    foreach ([';', "\t", ',', '|'] as $s) {
        $n = array_count_values(array_map(fn($l) => count(str_getcsv($l, $s, '"', '')), $ls));
        unset($n[1]);
        if (!$n) continue;
        arsort($n);
        $p = current($n) * 100 + min(20, key($n));
        if ($p > $melhor[1]) $melhor = [$s, $p];
    }
    $f = fopen('php://temp', 'r+b');
    fwrite($f, $t);
    rewind($f);
    $r = [];
    while (($l = fgetcsv($f, 0, $melhor[0], '"', '')) !== false && count($r) < 6000) {
        $l = array_map(fn($c) => trim((string)$c), $l);
        if (implode('', $l) !== '') $r[] = $l;
    }
    fclose($f);
    return $r;
}
function ex_coluna(array $cab, array $nomes, array $menos = []): ?int
{
    foreach ($nomes as $n) foreach ($cab as $i => $c) if ($c === $n && !in_array($i, $menos, true)) return $i;
    foreach ($nomes as $n) foreach ($cab as $i => $c) if (strlen($n) > 3 && str_starts_with($c, $n) && !in_array($i, $menos, true)) return $i;
    return null;
}
function ex_csv(string $t, ?array $mapa): array
{
    $ls = ex_linhas($t);
    $c = ['data' => null, 'valor' => null, 'entra' => null, 'sai' => null, 'desc' => [], 'tipo' => null, 'id' => null, 'parcela' => null];
    $inicio = 0;
    foreach (array_slice($ls, 0, 30) as $n => $l) {
        $cab = array_map('ex_norm', $l);
        $data = ex_coluna($cab, ['data', 'date', 'data lancamento', 'data do lancamento', 'data da compra', 'data compra', 'data de compra', 'data mov', 'data movimento', 'data movimentacao', 'data da transacao', 'data transacao', 'dt lancamento', 'data hora', 'data e hora']);
        if ($data === null) continue;
        $valor = ex_coluna($cab, ['valor', 'amount', 'valor r', 'valor em r', 'valor em reais', 'valor brl', 'valor da transacao', 'valor do lancamento', 'quantia', 'montante']);
        $entra = ex_coluna($cab, ['credito', 'credito r', 'creditos', 'entrada', 'entradas', 'entrada r', 'valor credito']);
        $sai = ex_coluna($cab, ['debito', 'debito r', 'debitos', 'saida', 'saidas', 'saida r', 'valor debito']);
        if ($valor === null && ($entra === null || $sai === null)) continue;
        $usadas = array_values(array_filter([$data, $valor, $entra, $sai], 'is_int'));
        $tipo = ex_coluna($cab, ['tipo', 'tipo transacao', 'tipo da transacao', 'tipo de transacao', 'tipo lancamento', 'natureza', 'd c', 'dc', 'debito credito', 'entrada saida'], $usadas);
        $h = ex_coluna($cab, ['historico', 'titulo', 'lancamento', 'transacao', 'movimentacao'], [...$usadas, ...($tipo === null ? [] : [$tipo])]);
        $d = ex_coluna($cab, ['descricao', 'title', 'estabelecimento', 'description', 'memo', 'detalhes', 'detalhe', 'nome', 'favorecido', 'complemento', 'observacao'], [...$usadas, ...($h === null ? [] : [$h])]);
        $c = ['data' => $data, 'valor' => $valor, 'entra' => $valor === null ? $entra : null, 'sai' => $valor === null ? $sai : null, 'desc' => array_values(array_filter([$h, $d], 'is_int')), 'tipo' => $tipo,
            'id' => ex_coluna($cab, ['identificador', 'id', 'id da transacao', 'codigo da transacao', 'numero do documento', 'documento', 'docto'], $usadas), 'parcela' => ex_coluna($cab, ['parcela', 'parcelas'], $usadas)];
        $inicio = $n + 1;
        break;
    }
    if ($mapa) $c = ['data' => (int)($mapa['data'] ?? 0), 'valor' => (int)($mapa['valor'] ?? 1), 'desc' => [(int)($mapa['descricao'] ?? 2)]] + ['entra' => null, 'sai' => null, 'tipo' => null, 'id' => null, 'parcela' => null];
    elseif ($c['data'] === null) $c = ex_adivinhar($ls) ?? $c;
    if ($c['data'] === null) {
        $largas = array_values(array_filter($ls, fn($l) => count($l) >= 3));
        if (count($largas) < 2) throw new Aviso('Não consegui ler este arquivo. Use OFX ou CSV.');
        return ['colunas' => array_map(fn($i) => implode(' ', array_filter(array_map(fn($l) => mb_substr($l[$i] ?? '', 0, 24), array_slice($largas, 0, 2)))) ?: 'Coluna ' . ($i + 1), array_keys($largas[0])), 'itens' => []];
    }
    $cel = fn(array $l, ?int $i) => $i === null ? '' : (string)($l[$i] ?? '');
    $corpo = array_slice($ls, $inicio);
    // Dia e mês trocados só quando os números provam.
    $mesAntes = false;
    foreach ($corpo as $l) if (preg_match('/^(\d{1,2})[\/-](\d{1,2})[\/-]\d{2,4}/', $cel($l, $c['data']), $m)) { if ((int)$m[1] > 12) { $mesAntes = false; break; } if ((int)$m[2] > 12) $mesAntes = true; }
    $itens = [];
    $sinal = false;
    foreach ($corpo as $l) {
        $data = ex_data($cel($l, $c['data']), $mesAntes);
        if (!$data) continue;
        if ($c['valor'] !== null) $v = ex_dinheiro($cel($l, $c['valor']));
        else { $e = abs(ex_dinheiro($cel($l, $c['entra'])) ?? 0); $s = abs(ex_dinheiro($cel($l, $c['sai'])) ?? 0); $v = $e - $s; $sinal = true; }
        $desc = '';
        foreach ($c['desc'] as $i) { $x = $cel($l, $i); if ($x !== '' && stripos($desc, $x) === false) $desc = stripos($x, $desc) === 0 ? $x : trim("$desc $x"); }
        if (!$v || preg_match('/^(s ?a ?l ?d ?o)( |$)/', ex_norm($desc))) continue;
        $par = $cel($l, $c['parcela']);
        if (preg_match('/(\d{1,3})\D+(\d{1,3})/', $par, $m) && (int)$m[2] > 1) $desc .= " $m[1]/$m[2]";
        $sinal = $sinal || $v < 0;
        $itens[] = ['data' => $data, 'valor' => $v, 'descricao' => $desc, 'id' => $cel($l, $c['id']), 't' => ex_norm($cel($l, $c['tipo']))];
    }
    if (!$sinal && $c['tipo'] !== null) {
        foreach ($itens as &$i) if (preg_match('/^(d|debito|saida|saidas|despesa|pagamento|compra)\b/', $i['t'])) $i['valor'] = -$i['valor'];
        unset($i);
    }
    if (($mapa['positivo'] ?? '') === 'saida') foreach ($itens as $k => $i) $itens[$k]['valor'] = -$i['valor'];
    return ['formato' => 'CSV', 'cartao' => false, 'banco' => '', 'itens' => $itens, 'saldo' => null, 'saldo_em' => null];
}
/** Arquivo sem cabeçalho: descobre as colunas pelo conteúdo. */
function ex_adivinhar(array $ls): ?array
{
    $am = array_slice($ls, 0, 40);
    $n = count($am);
    $cols = max(array_map('count', $am) ?: [0]);
    $data = $valor = $desc = null;
    $maior = 0;
    for ($i = 0; $i < $cols; $i++) {
        $x = array_map(fn($l) => (string)($l[$i] ?? ''), $am);
        if ($data === null && count(array_filter($x, fn($s) => ex_data($s) !== null && preg_match('/[\/-]|^\d{8}$/', $s))) >= $n * .8) { $data = $i; continue; }
        if ($valor === null && count(array_filter($x, fn($s) => preg_match('/[.,]\d{2}\D*$/', $s) && ex_dinheiro($s) !== null)) >= $n * .8) { $valor = $i; continue; }
        $t = array_sum(array_map(fn($s) => strlen((string)preg_replace('/[^\p{L}]/u', '', $s)), $x));
        if ($t > $maior) { $maior = $t; $desc = $i; }
    }
    return $data === null || $valor === null || $desc === null ? null : ['data' => $data, 'valor' => $valor, 'desc' => [$desc], 'entra' => null, 'sai' => null, 'tipo' => null, 'id' => null, 'parcela' => null];
}
/** Em fatura de cartão, compra é saída: acerta o sinal pelo pagamento da fatura ou pela maioria. */
function ex_sinais_cartao(array $itens): array
{
    $pag = $mais = 0;
    foreach ($itens as $i) {
        if (ex_pagamento($i['descricao'])) $pag += $i['valor'] <=> 0;
        else $mais += $i['valor'] <=> 0;
    }
    if ($mais > 0 || ($mais === 0 && $pag < 0)) foreach ($itens as $k => $i) $itens[$k]['valor'] = -$i['valor'];
    return $itens;
}
function ex_pagamento(string $d): bool { return (bool)preg_match('/\b(pagamento|pagto|pgto|pag)\b.*\b(fatura|recebido|cartao|efetuado)\b|\bfatura paga\b|^pagamento$/', ex_norm($d)); }

/* ---------- nomes ---------- */
/** "Compra no débito - MERCADO CENTRAL LTDA" vira "Mercado Central". */
function ex_nome(string $s): string
{
    $par = preg_match('/\bparcela\s*(\d{1,3})\s*(?:\/|de)\s*(\d{1,3})/iu', $s, $m) ? " $m[1]/$m[2]" : '';
    $s = trim((string)preg_replace('/\s*\*\s*(?=\p{L})|\s+/u', ' ', $s));
    $pre = '';
    if (preg_match('/^(?:(?:transfer[êe]ncia|transf\.?)\s*(?:enviada|enviado)(?:\s*(?:pelo|via))?(?:\s*pix)?|pix\s*(?:enviado|transf\w*|emitido)|envio\s*(?:de\s*)?pix)\s*[-:.]*\s*(.+)$/iu', $s, $m)) { $pre = 'Pix para '; $s = $m[1]; }
    elseif (preg_match('/^(?:(?:transfer[êe]ncia|transf\.?)\s*(?:recebida|recebido)(?:\s*(?:pelo|via))?(?:\s*pix)?|pix\s*recebido|recebimento\s*(?:de\s*)?pix)\s*[-:.]*\s*(.+)$/iu', $s, $m)) { $pre = 'Pix de '; $s = $m[1]; }
    elseif (preg_match('/^(?:compra\s*(?:no|com|de|em)?\s*(?:cart[ãa]o)?\s*(?:de|no)?\s*(?:d[ée]bito|cr[ée]dito)?(?:\s*via\s*nupay)?|compra\s*(?:elo|visa|mastercard|cart[ãa]o)|pagamento\s*(?:de\s*boleto|efetuado|de\s*conta)|pag\s*boleto|d[ée]bito\s*autom[áa]tico|deb\s*aut\w*)\s*[-:.]*\s*(.{3,})$/iu', $s, $m)) $s = $m[1];
    $s = trim((string)preg_replace('/^(?:para|de)\s*:?\s+/iu', '', $s), " -:\"");
    $s = trim(explode(' - ', $s)[0]);
    $s = trim((string)preg_replace(['/[•*]{2,}[\d.•*\/-]*/u', '/\b\d{2}\/\d{2}(\/\d{2,4})?(\s+\d{2}:\d{2})?$/', '/\s+(?:ltda|eireli|s\/?a|me|epp)\.?$/iu', '/\s+/'], ['', '', '', ' '], $s), ' -:"');
    if ($s === '') return $pre !== '' ? 'Pix' : 'Sem descrição';
    if (!preg_match('/\p{Ll}/u', $s)) {
        $s = mb_convert_case(mb_strtolower($s), MB_CASE_TITLE);
        $s = (string)preg_replace_callback('/(?<=\s)(Da|De|Do|Das|Dos|E|Em|No|Na)(?=\s)/u', fn($m) => mb_strtolower($m[1]), $s);
    }
    return mb_substr($pre . $s, 0, 80) . $par;
}
/** O que se repete no nome de um lugar, sem números nem o tipo da operação. */
function ex_raiz(string $s): string
{
    $s = ' ' . ex_norm(ex_nome($s)) . ' ';
    $s = (string)preg_replace('/\b(pix (para|de)|parcela|loja|filial|sao|br|bra|com|www)\b|\b\w*\d\w*\b/', ' ', $s);
    return implode(' ', array_slice(preg_split('/\s+/', trim($s), -1, PREG_SPLIT_NO_EMPTY) ?: [], 0, 4));
}
const EX_COMUNS = '/^(super\w*|mercad\w*|loja\w*|posto|auto\w*|casa|centro|comercial|restaurante|padaria|farmacia|drogaria|banco|pagamento|pagto|conta|compra|para|santa|santo|jose|joao|maria|ana|francisc[oa]|antonio|paulo|pedro|carlos|luiz|nova|novo|grupo|shopping)$/';
const EX_CATEGORIAS = [
    'despesa' => [
        '/\bmercado ?(pago|livre)\b|\bmercadolivre\b|\bpagseguro\b|\bpicpay\b/' => [],
        '/\b(ifood|rappi|ze delivery|delivery|aiqfome)\b/' => ['Delivery', 'Alimentação'],
        '/\b(uber|99 ?(app|pop|taxi|food|tecnologia)|99app|cabify|indrive|indriver)\b/' => ['Aplicativo', 'Transporte'],
        '/\b(posto|autoposto|combustive\w*|shell|ipiranga|petrobras|gasolina)\b/' => ['Combustível', 'Transporte'],
        '/\b(farmacia\w*|drogaria\w*|drogasil|drogaraia|raia|pague menos|extrafarma)\b/' => ['Farmácia', 'Saúde'],
        '/\b(super ?mercado\w*|mercad\w+|atacad\w+|assai|mateus|carrefour|hortifruti|feira|acougue|padaria|panificadora|mercearia)\b/' => ['Mercado'],
        '/\b(netflix|spotify|disney\w*|hbo\w*|prime video|amazon prime|youtube|globoplay|deezer|google one|icloud|apple|paramount|crunchyroll|canva)\b/' => ['Assinaturas'],
        '/\b(restaurante|lanchonete|lanches?|pizza\w*|burg\w+|churrasc\w+|acai|sorvet\w+|bar|cafe\w*|mc ?donald\w*|bobs|subway|habibs|sushi|espetinho)\b/' => ['Restaurante', 'Alimentação'],
        '/\b(equatorial|enel|cemig|cemar|coelba|celpe|cosern|copel|energisa|energia|eletric\w+)\b/' => ['Energia', 'Moradia'],
        '/\b(caema|sabesp|cagece|compesa|copasa|embasa|saneamento|agua)\b/' => ['Água', 'Moradia'],
        '/\b(vivo|claro|tim|internet|fibra|telecom\w*)\b/' => ['Internet', 'Moradia'],
        '/\b(aluguel|condominio|imobiliaria)\b/' => ['Aluguel', 'Moradia'],
        '/\b(hospital|clinica|laborat\w+|odonto\w*|unimed|hapvida|dentista|medic\w+)\b/' => ['Consulta', 'Saúde'],
        '/\b(escola|colegio|faculdade|universidade|curso\w*|udemy|alura|livraria|papelaria)\b/' => ['Educação'],
        '/\b(cinema|cinepolis|ingresso\w*|steam|steamgames|playstation|xbox|teatro)\b/' => ['Lazer'],
        '/\b(renner|riachuelo|cea|shein|zara|marisa|calcados|modas|boutique|centauro|netshoes)\b/' => ['Vestuário'],
        '/\b(iptu|ipva|darf|detran|imposto|inss|das|iof|tarifa|anuidade|juros|multa)\b/' => ['Impostos'],
    ],
    'receita' => [
        '/\b(salario\w*|proventos|folha|remuneracao|vencimentos)\b/' => ['Salário'],
        '/\b(rendimento\w*|rend|juros|cdb|resgate|dividendo\w*)\b/' => ['Rendimentos'],
    ],
];

/* ---------- lista "Para importar" ---------- */
/** De onde é o extrato: "12" = conta, "c3" = cartão. */
function ex_origem(int $perfil, mixed $o): array
{
    $o = is_scalar($o) ? (string)$o : '';
    return ($o[0] ?? '') === 'c' ? ['origem' => $o = 'c' . ($k = cartao_do_perfil($perfil, substr($o, 1)))['id'], 'cartao' => $k, 'conta' => null] : ['origem' => (string)($c = conta_do_perfil($perfil, $o))['id'], 'cartao' => null, 'conta' => $c];
}
function r_extrato_ler(array $d, array $u, int $perfil): array
{
    $b = (string)(is_string($d['arquivo'] ?? null) ? $d['arquivo'] : '');
    $bin = strlen($b) <= EXTRATO_MAX * 1.4 ? base64_decode($b, true) : false;
    if (!$bin || strlen($bin) > EXTRATO_MAX) throw new Aviso('Não consegui ler este arquivo. Use OFX ou CSV.');
    $x = ex_ler($bin, is_array($d['mapa'] ?? null) ? $d['mapa'] : null);
    if (isset($x['colunas'])) return ['colunas' => $x['colunas']];
    $lim = date('Y-m-d', strtotime('+400 days'));
    $itens = array_slice(array_values(array_filter($x['itens'], fn($i) => $i['data'] <= $lim)), 0, 3000);
    if (!$itens) throw new Aviso('Nenhum lançamento neste arquivo.');
    $datas = array_column($itens, 'data');
    if (empty($d['origem'])) return ['formato' => $x['formato'], 'cartao' => $x['cartao'], 'banco' => $x['banco'], 'quantos' => count($itens), 'de' => min($datas), 'ate' => max($datas)];

    $o = ex_origem($perfil, $d['origem']);
    $fat = null;
    if ($o['cartao']) {
        $itens = ex_sinais_cartao($itens);
        $fat = fatura_ok($d['fatura'] ?? null) ?? fatura_da_compra($o['cartao'], max($datas));
    }
    $novos = transacao(function () use ($perfil, $u, $d, $x, $o, $fat, $itens) {
        $lote = inserir('importacoes', ['perfil_id' => $perfil, 'origem' => $o['origem'], 'arquivo' => txt($d, 'nome', 120), 'quantos' => count($itens), 'saldo' => $o['conta'] ? $x['saldo'] : null, 'saldo_em' => $x['saldo_em'] ?? null, 'criado_por' => $u['id'], 'criado_em' => agora()]);
        $vistos = $vals = [];
        foreach ($itens as $i) {
            $base = implode('|', [$i['id'], $i['data'], $i['valor'], $i['id'] === '' ? ex_norm($i['descricao']) : '']);
            $vistos[$base] = ($vistos[$base] ?? 0) + 1;
            $vals[] = [$perfil, $lote, $o['origem'], $fat, sha1("$base|$vistos[$base]"), $i['data'], $i['valor'], mb_substr($i['descricao'], 0, 200)];
        }
        $n = 0;
        foreach (array_chunk($vals, 100) as $p) $n += q('INSERT IGNORE INTO importados (perfil_id, importacao_id, origem, fatura, chave, data, valor, descricao) VALUES ' . implode(',', array_fill(0, count($p), '(?,?,?,?,?,?,?,?)')), array_merge(...$p))->rowCount();
        if (!$n) q('DELETE FROM importacoes WHERE id=?', [$lote]);
        return $n;
    });
    return ['novos' => $novos, 'repetidos' => count($itens) - $novos] + cadastro($perfil);
}
function ex_quantos(int $perfil): int { return (int)um("SELECT COUNT(*) FROM importados WHERE perfil_id=? AND situacao='novo'", [$perfil]); }

function r_extrato(array $d, array $u, int $perfil): array
{
    $ls = linhas("SELECT id, importacao_id, origem, fatura, data, valor, descricao FROM importados WHERE perfil_id=? AND situacao='novo' ORDER BY data DESC, id LIMIT 300", [$perfil]);
    if ($ls) series_garantir($perfil, date('Y-m-t', strtotime('+1 month')));
    $ult = array_map(fn($i) => $i + ['falta' => (int)um("SELECT COUNT(*) FROM importados WHERE importacao_id=? AND situacao='novo'", [$i['id']])],
        linhas('SELECT id, origem, arquivo, quantos, saldo, saldo_em, criado_em FROM importacoes WHERE perfil_id=? ORDER BY id DESC LIMIT 6', [$perfil]));
    // O saldo do banco só é comparado quando aquele extrato terminou de entrar.
    $viu = [];
    foreach ($ult as &$i) {
        $i['dif'] = null;
        if ($i['saldo'] !== null && $i['saldo_em'] && !$i['falta'] && !isset($viu[$i['origem']]) && ($v = ex_saldo_em($perfil, (int)$i['origem'], $i['saldo_em'])) !== null) $i['dif'] = $i['saldo'] - $v;
        $viu[$i['origem']] = true;
    }
    unset($i);
    return ['itens' => ex_sugerir($perfil, $ls), 'total' => ex_quantos($perfil), 'ultimos' => $ult];
}
function ex_saldo_em(int $perfil, int $conta, string $dia): ?int
{
    $c = linha('SELECT saldo_inicial FROM contas WHERE id=? AND perfil_id=?', [$conta, $perfil]);
    return $c ? $c['saldo_inicial'] + (int)um("SELECT COALESCE(SUM(CASE WHEN conta_destino_id=? THEN valor WHEN tipo='receita' THEN valor ELSE -valor END),0) FROM lancamentos WHERE perfil_id=? AND (conta_id=? OR conta_destino_id=?) AND excluido=0 AND pago=1 AND ref<=?", [$conta, $perfil, $conta, $conta, $dia]) : null;
}
/** A diferença com o banco vai para o saldo inicial da conta. */
function r_extrato_saldo(array $d, array $u, int $perfil): array
{
    $i = linha('SELECT * FROM importacoes WHERE id=? AND perfil_id=?', [numero($d, 'id'), $perfil]);
    if (!$i || $i['saldo'] === null || !$i['saldo_em'] || $i['origem'][0] === 'c') throw new Aviso('Este extrato não traz o saldo.');
    $c = conta_do_perfil($perfil, $i['origem']);
    transacao(fn() => conta_ajustar($c, saldo_da_conta((int)$c['id']) + $i['saldo'] - ex_saldo_em($perfil, (int)$c['id'], $i['saldo_em']), (int)$u['id'], 'extrato'));
    return cadastro($perfil);
}

/** Para cada linha: já existe, paga um pendente, paga uma fatura ou é novo; com nome e categoria prontos. */
function ex_sugerir(int $perfil, array $ls): array
{
    if (!$ls) return [];
    $datas = array_column($ls, 'data');
    $de = date('Y-m-d', strtotime(min($datas) . ' -40 days'));
    $ate = date('Y-m-d', strtotime(max($datas) . ' +40 days'));
    $usados = array_flip(array_column(linhas("SELECT lancamento_id, origem FROM importados WHERE perfil_id=? AND situacao='feito' AND lancamento_id IS NOT NULL AND data BETWEEN ? AND ?", [$perfil, $de, $ate]), 'lancamento_id'));
    $transf = [];   // a transferência aparece nos dois extratos: só está usada quando os dois lados casaram
    foreach (linhas("SELECT i.lancamento_id l, i.origem o FROM importados i JOIN lancamentos t ON t.id=i.lancamento_id AND t.tipo='transferencia' WHERE i.perfil_id=? AND i.situacao='feito' AND i.data BETWEEN ? AND ?", [$perfil, $de, $ate]) as $t) $transf[$t['l']][$t['o']] = true;
    $porValor = [];
    foreach (linhas("SELECT id, tipo, descricao, valor, data, ref, pago, conta_id, conta_destino_id, cartao_id, fatura FROM lancamentos WHERE perfil_id=? AND excluido=0 AND (espelho_id IS NULL OR pago=1) AND especie<>'pagamento' AND ((cartao_id IS NULL AND ref BETWEEN ? AND ?) OR (cartao_id IS NOT NULL AND fatura BETWEEN ? AND ?))",
        [$perfil, $de, $ate, substr($de, 0, 7), mes_mais(substr($ate, 0, 7), 1)]) as $l) $porValor[abs($l['valor'])][] = $l;
    $cats = linhas('SELECT id, nome, tipo FROM categorias WHERE perfil_id=? AND arquivada=0', [$perfil]);
    $porNome = [];
    foreach ($cats as $c) $porNome[$c['tipo']][ex_norm($c['nome'])] ??= $c['id'];
    $vale = array_flip(array_column($cats, 'id'));
    // O que a pessoa já escolheu para o mesmo lugar vale mais que qualquer palpite.
    $antes = [];
    foreach (linhas("SELECT i.descricao o, l.descricao d, l.categoria_id c, l.tipo t FROM importados i JOIN lancamentos l ON l.id=i.lancamento_id AND l.excluido=0 WHERE i.perfil_id=? AND i.criou=1 ORDER BY i.id DESC LIMIT 1500", [$perfil]) as $r) if (($k = ex_raiz($r['o'])) !== '') $antes[$r['t']][$k] ??= $r;
    $meus = [];
    foreach (linhas("SELECT descricao d, categoria_id c, tipo t FROM lancamentos WHERE id IN (SELECT MAX(id) FROM lancamentos WHERE perfil_id=? AND excluido=0 AND categoria_id IS NOT NULL GROUP BY descricao, tipo) ORDER BY id DESC LIMIT 800", [$perfil]) as $r) if (strlen($k = ex_raiz($r['d'])) > 3) $meus[$r['t']][$k] ??= $r;
    $faturas = [];
    foreach (linhas("SELECT l.cartao_id c, l.fatura f, SUM(l.valor) v, k.nome n FROM lancamentos l JOIN cartoes k ON k.id=l.cartao_id WHERE l.perfil_id=? AND l.excluido=0 AND l.pago=0 AND l.espelho_id IS NULL AND l.fatura BETWEEN ? AND ? GROUP BY l.cartao_id, l.fatura, k.nome HAVING v>0", [$perfil, substr($de, 0, 7), substr($ate, 0, 7)]) as $f) $faturas[(int)$f['v']][] = $f;

    // Primeiro os que têm uma única explicação no mesmo dia, depois os mais distantes.
    $casou = [];
    foreach ([0, 3, 20] as $folga) foreach ($ls as $i) {
        if (isset($casou[$i['id']])) continue;
        $melhor = null;
        foreach ($porValor[abs($i['valor'])] ?? [] as $l) {
            if (isset($usados[$l['id']]) && ($l['tipo'] !== 'transferencia' || isset($transf[$l['id']][$i['origem']]))) continue;
            if ($i['origem'][0] === 'c') {
                if ((string)$l['cartao_id'] !== substr($i['origem'], 1) || $l['fatura'] !== $i['fatura'] || $l['valor'] !== -$i['valor']) continue;
                $dist = abs((int)((strtotime($l['data']) - strtotime($i['data'])) / 86400));
                if ($dist > $folga && $folga < 20) continue;
            } else {
                if ($l['cartao_id']) continue;
                $c = (int)$i['origem'];
                $sai = $i['valor'] < 0;
                $serve = $l['tipo'] === 'transferencia' ? ($sai ? $l['conta_id'] : $l['conta_destino_id']) === $c : $l['tipo'] === ($sai ? 'despesa' : 'receita') && (!$l['pago'] || $l['conta_id'] === $c);
                $dist = abs((int)round((strtotime($l['ref']) - strtotime($i['data'])) / 86400));
                if (!$serve || $dist > ($l['pago'] ? min($folga, 3) : $folga)) continue;
                if ($l['conta_id'] !== $c && $l['tipo'] !== 'transferencia') $dist += 5;
            }
            // Empate de valor e dia: ganha o nome parecido.
            $dist = $dist * 10 - (int)(similar_text(ex_norm($l['descricao']), ex_norm($i['descricao'])) > 5 ? 5 : 0);
            if (!$melhor || $dist < $melhor[0]) $melhor = [$dist, $l];
        }
        if (!$melhor) continue;
        $casou[$i['id']] = $melhor[1];
        if ($melhor[1]['tipo'] === 'transferencia') $transf[$melhor[1]['id']][$i['origem']] = true;
        $usados[$melhor[1]['id']] = true;
    }
    return array_map(function (array $i) use ($casou, $porNome, $vale, $antes, $meus, &$faturas): array {
        $cartao = $i['origem'][0] === 'c';
        $tipo = $cartao || $i['valor'] < 0 ? 'despesa' : 'receita';
        $raiz = ex_raiz($i['descricao']);
        $r = ['id' => $i['id'], 'data' => $i['data'], 'valor' => $i['valor'], 'origem' => $i['origem'], 'fatura' => $i['fatura'], 'nome' => ex_nome($i['descricao']), 'texto' => $i['descricao'], 'raiz' => $raiz, 'tipo' => $tipo, 'categoria_id' => null, 'acao' => 'criar', 'alvo' => null];
        if ($l = $casou[$i['id']] ?? null) return ['acao' => $l['pago'] || $l['cartao_id'] ? 'casar' : 'quitar', 'alvo' => ['id' => $l['id'], 'nome' => $l['descricao'], 'data' => $l['cartao_id'] ? $l['data'] : $l['ref']]] + $r;
        if (ex_pagamento($i['descricao'])) {
            if ($cartao) return ['acao' => 'ignorar'] + $r;
            if ($i['valor'] < 0 && ($f = array_shift($faturas[-$i['valor']]) ?? null)) return ['acao' => 'fatura', 'alvo' => ['cartao_id' => $f['c'], 'fatura' => $f['f'], 'nome' => $f['n']]] + $r;
        }
        $x = $antes[$tipo][$raiz] ?? null;
        if ($x) $r['nome'] = $x['d'];
        $cat = $x['c'] ?? null;
        if (!$cat && strlen($raiz) > 3) {
            $cat = $meus[$tipo][$raiz]['c'] ?? null;
            if (!$cat) foreach ($meus[$tipo] ?? [] as $k => $m) if (preg_match('/\b' . preg_quote($k, '/') . '\b/', $raiz)) { $cat = $m['c']; break; }
            // Mesmo primeiro nome ("Uber para casa" e "Uber Trip"), se não for uma palavra que serve para tudo.
            $um = strtok($raiz, ' ');
            if (!$cat && strlen($um) > 3 && !preg_match(EX_COMUNS, $um)) foreach ($meus[$tipo] ?? [] as $k => $m) if (strtok($k, ' ') === $um) { $cat = $m['c']; break; }
        }
        if (!$cat) foreach (EX_CATEGORIAS[$tipo] as $er => $nomes) if (preg_match($er, ex_norm($i['descricao']))) { foreach ($nomes as $n) if ($cat = $porNome[$tipo][ex_norm($n)] ?? null) break; break; }
        $r['categoria_id'] = $cat && isset($vale[$cat]) ? $cat : null;
        return $r;
    }, $ls);
}

/** Um lançamento criado pela folha completa também tira a linha da lista. */
function ex_marcar(int $perfil, int $id, int $lanc): void { alterar('importados', ['situacao' => 'feito', 'lancamento_id' => $lanc, 'criou' => 1, 'antes' => null], "id=? AND perfil_id=? AND situacao='novo'", [$id, $perfil]); }

function r_extrato_salvar(array $d, array $u, int $perfil): array
{
    $feitos = $falhas = [];
    foreach (array_slice(is_array($d['itens'] ?? null) ? $d['itens'] : [], 0, 60) as $x) {
        if (!is_array($x)) continue;
        try {
            transacao(function () use ($x, $u, $perfil, &$feitos) {
                $i = linha("SELECT * FROM importados WHERE id=? AND perfil_id=? AND situacao='novo' FOR UPDATE", [numero($x, 'id'), $perfil]);
                if (!$i) return;
                ex_aplicar($i, $x, $u, $perfil);
                $feitos[] = $i['id'];
            });
        } catch (Aviso $e) {
            $falhas[] = ['id' => numero($x, 'id'), 'erro' => $e->getMessage()];
        }
    }
    if ($feitos && $n = (int)um('SELECT COUNT(*) FROM importados WHERE perfil_id=? AND criou=1 AND id IN (' . implode(',', array_map('intval', $feitos)) . ')', [$perfil])) novidade($perfil, (int)$u['id'], 'import', (string)max($feitos), ['n' => $n]);
    return ['feitos' => $feitos, 'falhas' => $falhas] + cadastro($perfil);
}
function ex_aplicar(array $i, array $x, array $u, int $perfil): void
{
    $fim = ['situacao' => 'feito', 'criou' => 0, 'antes' => null];
    $v = abs($i['valor']);
    $o = ex_origem($perfil, $i['origem']);
    switch ($x['acao'] ?? '') {
        case 'ignorar':
            $fim['situacao'] = 'ignorado';
            break;
        case 'casar':
        case 'quitar':
            $l = lanc_do_perfil($perfil, $x['alvo'] ?? 0);
            $sai = $i['valor'] < 0;
            $serve = $o['cartao'] ? $l['cartao_id'] === $o['cartao']['id'] : !$l['cartao_id'] && ($l['tipo'] === 'transferencia' ? $l[$sai ? 'conta_id' : 'conta_destino_id'] === $o['conta']['id'] : $l['tipo'] === ($sai ? 'despesa' : 'receita'));
            if (!$serve) throw new Aviso('Este lançamento é de outro tipo.');
            if (!$l['pago']) espelho_travar($l);
            $fim['lancamento_id'] = $l['id'];
            if (!$l['pago'] && !$l['cartao_id']) {
                $fim['antes'] = json_encode(['lanc' => array_intersect_key($l, array_flip(['valor', 'pago', 'pago_em', 'ref', 'conta_id', 'pago_por']))]);
                alterar('lancamentos', pagamento(['pago' => true, 'pago_em' => $i['data']], $l['data']) + ['valor' => $v, 'pago_por' => $u['id'], 'alterado_em' => agora()] + ($l['tipo'] === 'transferencia' ? [] : ['conta_id' => $o['conta']['id']]), 'id=?', [$l['id']]);
            }
            break;
        case 'fatura':
            if (!$o['conta'] || $i['valor'] >= 0) throw new Aviso('Só um débito em conta paga a fatura.');
            $c = cartao_do_perfil($perfil, $x['cartao_id'] ?? 0);
            $fat = fatura_ok($x['fatura'] ?? null) ?? throw new Aviso('Fatura inválida.');
            if (fatura_somas($c['id'], $fat)[1] !== $v) throw new Aviso('O valor da fatura mudou.');
            $fim['antes'] = json_encode(['fatura' => array_column(linhas('SELECT id FROM lancamentos WHERE cartao_id=? AND fatura=? AND excluido=0 AND pago=0', [$c['id'], $fat]), 'id'), 'cartao' => $c['id'], 'mes' => $fat]);
            r_fatura_pagar(['cartao_id' => $c['id'], 'fatura' => $fat, 'valor' => $v, 'conta_id' => $o['conta']['id'], 'data' => min($i['data'], hoje())], $u, $perfil);
            break;
        default:
            $tr = ($x['tipo'] ?? '') === 'transferencia' && $o['conta'];
            $l = ['descricao' => txt($x, 'descricao') ?: ex_nome($i['descricao']), 'valor' => $v, 'data' => $i['data'], 'categoria_id' => $tr ? null : numero($x, 'categoria_id')];
            if ($o['cartao']) $l += ['tipo' => 'despesa', 'cartao_id' => $o['cartao']['id'], 'fatura' => $i['fatura'], 'estorno' => $i['valor'] > 0];
            else {
                $l += ['tipo' => $tr ? 'transferencia' : ($i['valor'] < 0 ? 'despesa' : 'receita'), 'pago' => $i['data'] <= hoje(), 'pago_em' => $i['data']];
                $l += $tr && $i['valor'] > 0 ? ['conta_id' => $x['outra'] ?? 0, 'conta_destino_id' => $o['conta']['id']] : ['conta_id' => $o['conta']['id'], 'conta_destino_id' => $x['outra'] ?? 0];
            }
            $id = null;
            lanc_salvar($l, $u, $perfil, [], $id);
            $fim = ['lancamento_id' => $id, 'criou' => 1] + $fim;
    }
    alterar('importados', $fim, 'id=?', [$i['id']]);
}
function r_extrato_desfazer(array $d, array $u, int $perfil): array
{
    $ids = array_slice(array_map('intval', is_array($d['ids'] ?? null) ? array_filter($d['ids'], 'is_numeric') : []), 0, 400);
    transacao(function () use ($ids, $perfil) {
        foreach ($ids as $id) {
            $i = linha("SELECT * FROM importados WHERE id=? AND perfil_id=? AND situacao<>'novo' FOR UPDATE", [$id, $perfil]);
            if (!$i) continue;
            if ($i['criou'] && $i['lancamento_id']) alterar('lancamentos', ['excluido' => 1, 'alterado_em' => agora()], 'id=? AND perfil_id=?', [$i['lancamento_id'], $perfil]);
            $a = json_decode((string)$i['antes'], true) ?: [];
            if (!empty($a['lanc'])) alterar('lancamentos', $a['lanc'] + ['alterado_em' => agora()], 'id=? AND perfil_id=?', [$i['lancamento_id'], $perfil]);
            if (!empty($a['fatura']) && ($c = linha('SELECT * FROM cartoes WHERE id=? AND perfil_id=?', [$a['cartao'], $perfil])))
                alterar('lancamentos', ['pago' => 0, 'pago_em' => null, 'pago_por' => null, 'ref' => fatura_vence($c, $a['mes']), 'conta_id' => $c['conta_id'], 'alterado_em' => agora()], 'id IN (' . implode(',', array_map('intval', $a['fatura'])) . ') AND cartao_id=?', [$c['id']]);
            alterar('importados', ['situacao' => 'novo', 'lancamento_id' => null, 'criou' => 0, 'antes' => null], 'id=?', [$i['id']]);
        }
    });
    return cadastro($perfil);
}
