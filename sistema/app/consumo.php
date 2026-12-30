<?php
declare(strict_types=1);
/* Consumo: o que energia e combustível têm em comum. Um talão ou um abastecimento pode virar despesa nova ou atualizar uma que já existe.
   A ligação fica no talão ou no abastecimento; o lançamento continua sendo um lançamento como qualquer outro. */
const CONSUMO_DE = ['talao' => 'medidor_contas', 'abastecimento' => 'abastecimentos'];
const CONSUMO_PALAVRAS = ['talao' => ['energia', 'luz', 'eletric'], 'abastecimento' => ['combusti', 'gasolina', 'etanol', 'alcool', 'diesel', 'gnv', 'posto', 'abastec']];

/** Minúsculas e sem acento, para comparar nomes. */
function consumo_nome(string $s): string { return strtr(mb_strtolower($s), ['á' => 'a', 'à' => 'a', 'â' => 'a', 'ã' => 'a', 'é' => 'e', 'ê' => 'e', 'í' => 'i', 'ó' => 'o', 'ô' => 'o', 'õ' => 'o', 'ú' => 'u', 'ü' => 'u', 'ç' => 'c']); }
function consumo_fala(string $nome, array $palavras): bool
{
    // Palavra curta só vale inteira: "luz" não é "Luzia".
    foreach ($palavras as $p) if ($p !== '' && preg_match('/\b' . preg_quote($p, '/') . (strlen($p) < 5 ? '\b' : '') . '/', consumo_nome($nome))) return true;
    return false;
}
/** Os lançamentos ligados: [número => dados]. Apagado não conta; pagamento parcial entra somado. */
function consumo_despesas(int $perfil, array $ids): array
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));
    $r = [];
    foreach ($ids ? linhas('SELECT l.id, l.descricao, l.valor, l.data, l.pago, l.pago_em, l.conta_id, l.cartao_id, l.fatura, l.categoria_id, l.espelho_id IS NOT NULL espelho, (SELECT SUM(p.valor) FROM lancamentos p WHERE p.parte_de=l.id AND p.excluido=0) partes FROM lancamentos l WHERE l.perfil_id=? AND l.excluido=0 AND l.id IN (' . implode(',', $ids) . ')', [$perfil]) : [] as $l)
        $r[$l['id']] = ['valor' => $l['valor'] + (int)$l['partes'], 'espelho' => (bool)$l['espelho']] + array_diff_key($l, ['partes' => 1]);
    return $r;
}
/** O que vai para as despesas: valor, data e como se chama. */
function consumo_item(int $perfil, array $d): array
{
    $de = (string)($d['de'] ?? '');
    $id = numero($d, 'id');
    if ($de === 'talao') {
        $c = linha('SELECT c.*, m.nome medidor, m.empresa FROM medidor_contas c JOIN medidores m ON m.id=c.medidor_id WHERE c.id=? AND c.perfil_id=?', [$id, $perfil]) ?? throw new Aviso('Este talão não existe mais.');
        if (!$c['total']) throw new Aviso('Falta o total deste talão.');
        return consumo_de_energia($perfil, $c['medidor_id'], $c['medidor'], $c['empresa']) + ['de' => $de, 'id' => $c['id'], 'mes' => $c['mes'], 'valor' => $c['total'], 'data' => $c['vence'], 'perto' => $c['vence'] ?? $c['ate'] ?? $c['mes'] . '-20', 'lancamento_id' => $c['lancamento_id']];
    }
    if ($de === 'previsao') {   // a conta que ainda não chegou
        [$m, $ls, $cs, $ts] = luz_carregar(medidor_do_perfil($perfil, $id));
        $c = luz_ciclos($m, $cs, $ls)[0];
        $p = luz_previsao(luz_serie($ls, $cs), $cs, $c);
        $total = $p['previsto'] === null ? 0 : luz_custo($m, $ts, $p['previsto'], $c['cobra'], $c['ate'])['total'] ?? 0;
        if ($total <= 0) throw new Aviso('Ainda não há previsão.');
        $u = array_values(array_filter(array_reverse($cs), fn($x) => $x['vence'] && $x['ate'] && $x['vence'] >= $x['ate']))[0] ?? null;
        $prazo = $u ? (int)round((strtotime($u['vence']) - strtotime($u['ate'])) / 86400) : 10;
        $vence = date('Y-m-d', strtotime($c['ate'] . " +$prazo days"));
        return consumo_de_energia($perfil, $m['id'], $m['nome'], $m['empresa']) + ['de' => $de, 'id' => $m['id'], 'mes' => $c['mes'], 'valor' => $total, 'data' => $vence, 'perto' => $vence, 'lancamento_id' => null];
    }
    if ($de === 'abastecimento') {
        if ($id) $a = linha('SELECT * FROM abastecimentos WHERE id=? AND perfil_id=? AND litros>0', [$id, $perfil]) ?? throw new Aviso('Este abastecimento não existe mais.');
        else $a = ['id' => 0, 'veiculo_id' => veiculo_do_perfil($perfil, $d['veiculo'] ?? 0)['id'], 'total' => numero($d, 'valor'), 'data' => data_ok($d['data'] ?? ''), 'posto' => '', 'lancamento_id' => null];
        return ['de' => $de, 'id' => $a['id'], 'dono' => 'veiculo_id=' . (int)$a['veiculo_id'], 'valor' => $a['total'], 'data' => $a['data'], 'perto' => $a['data'], 'nome' => $a['posto'] !== '' ? $a['posto'] : 'Combustível', 'palavras' => array_filter([...CONSUMO_PALAVRAS['abastecimento'], consumo_nome($a['posto'])]), 'lancamento_id' => $a['lancamento_id']];
    }
    throw new Aviso('Pedido inválido.');
}
function consumo_de_energia(int $perfil, int $medidor, string $nome, string $empresa): array
{
    $varios = (int)um("SELECT COUNT(*) FROM medidores WHERE perfil_id=? AND tipo='energia'", [$perfil]) > 1;
    $e = consumo_nome(explode(' ', trim($empresa))[0]);
    return ['dono' => 'medidor_id=' . $medidor, 'nome' => $varios ? "Energia, $nome" : 'Energia', 'palavras' => [...CONSUMO_PALAVRAS['talao'], mb_strlen($e) > 2 ? $e : '']];
}
/** A categoria usada da última vez; sem ela, a que tem o nome certo. */
function consumo_categoria(int $perfil, array $x): ?int
{
    $t = CONSUMO_DE[$x['de'] === 'previsao' ? 'talao' : $x['de']];
    $id = um("SELECT l.categoria_id FROM `$t` c JOIN lancamentos l ON l.id=c.lancamento_id AND l.excluido=0 JOIN categorias k ON k.id=l.categoria_id AND k.arquivada=0 WHERE c.perfil_id=? AND c.{$x['dono']} ORDER BY l.data DESC LIMIT 1", [$perfil]);
    if ($id) return (int)$id;
    $palavras = CONSUMO_PALAVRAS[$x['de'] === 'abastecimento' ? 'abastecimento' : 'talao'];
    $cs = linhas("SELECT id, nome FROM categorias WHERE perfil_id=? AND tipo='despesa' AND arquivada=0 ORDER BY pai_id IS NULL, id", [$perfil]);
    foreach ([$palavras, $x['de'] === 'abastecimento' ? ['transporte', 'carro', 'veiculo'] : ['moradia', 'casa', 'contas']] as $quais) foreach ($cs as $c) if (consumo_fala($c['nome'], $quais)) return $c['id'];
    return null;
}
/** Serve para receber o valor: despesa comum, daqui, que não é parte de outra nem devolução. */
function consumo_serve(array $l): void
{
    acerto_travar($l);
    if ($l['tipo'] !== 'despesa' || $l['especie'] !== '' || $l['parte_de'] || $l['valor'] <= 0) throw new Aviso('Este lançamento não pode ser usado.');
}
/** Os lançamentos que parecem ser este gasto, do mais provável ao menos, e o resto do mês para escolher à mão. */
function r_despesa_opcoes(array $d, array $u, int $perfil): array
{
    $x = consumo_item($perfil, $d);
    $abast = $x['de'] === 'abastecimento';
    $t = strtotime($x['perto']);
    $folga = $abast ? 4 : 40;
    [$de, $ate] = [date('Y-m-d', $t - $folga * 86400), date('Y-m-d', $t + $folga * 86400)];
    series_garantir($perfil, $ate);
    $livre = '';
    foreach (CONSUMO_DE as $k => $tab) $livre .= " AND NOT EXISTS (SELECT 1 FROM `$tab` z WHERE z.lancamento_id=l.id" . ($k === $x['de'] ? ' AND z.id<>' . (int)$x['id'] : '') . ')';
    $ls = linhas(LANC_SELECT . " AND l.tipo='despesa' AND l.especie='' AND (l.espelho_id IS NULL OR EXISTS (SELECT 1 FROM espelhos e WHERE e.id=l.espelho_id AND e.usuario_id=?)) AND l.parte_de IS NULL AND l.valor>0 AND l.data BETWEEN ? AND ?$livre ORDER BY l.data, l.id LIMIT 400", [$perfil, $u['id'], $de, $ate]);
    $tab = CONSUMO_DE[$abast ? 'abastecimento' : 'talao'];
    $series = array_column(linhas("SELECT DISTINCT l.serie_id FROM `$tab` c JOIN lancamentos l ON l.id=c.lancamento_id WHERE c.perfil_id=? AND c.{$x['dono']} AND l.serie_id IS NOT NULL", [$perfil]), 'serie_id');
    $minhas = $ls && $series ? array_column(linhas('SELECT id FROM lancamentos WHERE perfil_id=? AND serie_id IN (' . implode(',', array_map('intval', $series)) . ')', [$perfil]), 'id') : [];
    $cats = array_column(array_filter(linhas("SELECT id, nome FROM categorias WHERE perfil_id=? AND tipo='despesa'", [$perfil]), fn($c) => consumo_fala($c['nome'], CONSUMO_PALAVRAS[$abast ? 'abastecimento' : 'talao'])), 'id');
    $bons = $resto = [];
    foreach ($ls as $l) {
        $dias = abs(strtotime($l['data']) - $t) / 86400;
        $igual = $l['valor'] + (int)$l['parcial'] === $x['valor'];
        $n = (in_array($l['id'], $minhas, true) ? 8 : 0) + (in_array($l['categoria_id'], $cats, true) || consumo_fala($l['descricao'], $x['palavras']) ? 5 : 0) + ($igual ? 5 : 0);
        if ($n) $bons[] = $l + ['pontos' => $n + ($l['pago'] ? 0 : 1) + ($dias <= 3 ? 3 : ($dias <= 12 ? 2 : ($dias <= 20 ? 1 : 0))) - $dias / 100, 'igual' => $igual];
        elseif ($abast || substr($l['data'], 0, 7) === substr($x['perto'], 0, 7)) $resto[] = $l;
    }
    usort($bons, fn($a, $b) => $b['pontos'] <=> $a['pontos']);
    return ['item' => ['de' => $x['de'], 'id' => $x['id'], 'mes' => $x['mes'] ?? null, 'valor' => $x['valor'], 'data' => $x['data'], 'nome' => $x['nome'], 'categoria_id' => consumo_categoria($perfil, $x), 'lancamento_id' => $x['lancamento_id']],
        'lista' => array_slice($bons, 0, 5), 'outros' => array_slice([...array_slice($bons, 5), ...$resto], 0, 60)];
}
/** Passa o valor para o lançamento; a data só muda no que ainda não foi pago. O que já saiu em partes é descontado. */
function consumo_levar(int $perfil, array $u, array $l, int $valor, ?string $data = null): array
{
    consumo_serve($l);
    if ($l['espelho_id']) {   // veio do Pessoal de quem está mexendo: muda lá, e a cópia acompanha
        $o = espelho_origem($l, $u);
        $r = consumo_levar($o['perfil_id'], $u, $o, $valor, $data);
        espelho_ajustar((int)$l['espelho_id']);
        return cadastro($perfil) + ['alerta' => $r['alerta'] ?? null];
    }
    $falta = $valor - partes_soma((int)$l['id']);
    if ($falta <= 0) throw new Aviso('Já foi pago mais que isso neste lançamento.');
    if ($data && !$l['pago'] && !$l['cartao_id'] && $data !== $l['data']) alterar('lancamentos', ['data' => $data, 'ref' => $data, 'alterado_em' => agora()], 'id=?', [$l['id']]);
    return $falta === $l['valor'] ? cadastro($perfil) + ['alerta' => null] : r_lancamento_valor(['id' => $l['id'], 'valor' => $falta], $u, $perfil);
}
/** Cada lançamento responde por um só talão ou abastecimento. */
function consumo_ligar(int $perfil, string $de, int $id, int $lanc): void
{
    if (!isset(CONSUMO_DE[$de]) || !$id) return;
    foreach (CONSUMO_DE as $t) alterar($t, ['lancamento_id' => null], 'perfil_id=? AND lancamento_id=?', [$perfil, $lanc]);
    alterar(CONSUMO_DE[$de], ['lancamento_id' => $lanc], 'id=? AND perfil_id=?', [$id, $perfil]);
}
function r_despesa_ligar(array $d, array $u, int $perfil): array
{
    $x = consumo_item($perfil, $d);
    $l = lanc_do_perfil($perfil, $d['lancamento'] ?? 0);
    return transacao(function () use ($d, $u, $perfil, $x, $l) {
        $r = consumo_levar($perfil, $u, $l, $x['valor'], !empty($d['data']) ? $x['data'] : null);
        consumo_ligar($perfil, $x['de'], $x['id'], $l['id']);
        return $r + ['valor' => $x['valor']];
    });
}
function r_despesa_soltar(array $d, array $u, int $perfil): array
{
    if ($t = CONSUMO_DE[(string)($d['de'] ?? '')] ?? null) alterar($t, ['lancamento_id' => null], 'id=? AND perfil_id=?', [numero($d, 'id'), $perfil]);
    return [];
}
/** Corrigiu o talão ou o abastecimento: a despesa ligada acompanha, se ainda estava com o valor de antes. */
function consumo_acompanhar(int $perfil, array $u, ?int $lanc, ?int $antes, ?int $valor, ?string $dataAntes = null, ?string $data = null): bool
{
    if (!$lanc || !$antes || !$valor || ($antes === $valor && $dataAntes === $data)) return false;
    $l = linha('SELECT * FROM lancamentos WHERE id=? AND perfil_id=? AND excluido=0', [$lanc, $perfil]);
    if (!$l || $l['valor'] + partes_soma((int)$l['id']) !== $antes) return false;
    try { consumo_levar($perfil, $u, $l, $valor, $dataAntes === $l['data'] ? $data : null); } catch (Aviso) { return false; }
    // Pago no dia do abastecimento: o dia do pagamento vai junto.
    if ($data && $l['pago'] && !$l['espelho_id'] && !$l['cartao_id'] && $l['data'] === $dataAntes && $l['pago_em'] === $dataAntes) alterar('lancamentos', ['data' => $data, 'pago_em' => $data, 'ref' => $data, 'alterado_em' => agora()], 'id=?', [$l['id']]);
    return true;
}
/** Ao abrir um lançamento: de que talão ou abastecimento ele é. */
function consumo_do_lancamento(int $perfil, int $id): ?array
{
    if ($c = linha('SELECT c.id, c.medidor_id dono, c.mes, c.consumo FROM medidor_contas c WHERE c.perfil_id=? AND c.lancamento_id=?', [$perfil, $id])) return ['de' => 'talao'] + $c;
    $a = linha('SELECT a.id, a.veiculo_id dono, a.litros, a.combustivel, a.preco, v.nome FROM abastecimentos a JOIN veiculos v ON v.id=a.veiculo_id WHERE a.perfil_id=? AND a.lancamento_id=?', [$perfil, $id]);
    return $a ? ['de' => 'abastecimento'] + $a : null;
}
/** O que dá para escolher na área de consumo. */
function consumo_lista(int $perfil): array
{
    return ['medidores' => linhas("SELECT id, nome FROM medidores WHERE perfil_id=? AND tipo='energia' ORDER BY id", [$perfil]), 'veiculos' => linhas('SELECT id, nome, tipo FROM veiculos WHERE perfil_id=? ORDER BY id', [$perfil])];
}
