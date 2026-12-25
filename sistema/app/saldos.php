<?php
declare(strict_types=1);
/*
 * De onde vem o saldo: abertura das contas, ajustes, meses anteriores e o mês, sempre fechando com o resumo.
 * Mudar o saldo de uma conta mexe na abertura dela. Desde a 1.11 toda mudança dessas fica anotada em `saldos`.
 */

/** Todo movimento do perfil, um por conta: a transferência vira saída de uma e entrada na outra. */
const SALDO_MOV = "SELECT conta_id c, tipo t, CASE WHEN tipo='receita' THEN valor ELSE -valor END v, pago, ref FROM lancamentos WHERE perfil_id=? AND excluido=0
    UNION ALL SELECT conta_destino_id, 'entrada', valor, pago, ref FROM lancamentos WHERE perfil_id=? AND excluido=0 AND tipo='transferencia'";

function saldo_da_conta(int $id): int
{
    return (int)um("SELECT saldo_inicial + COALESCE((SELECT SUM(CASE WHEN tipo='receita' THEN valor ELSE -valor END) FROM lancamentos l WHERE l.conta_id=c.id AND l.excluido=0 AND l.pago=1),0) +
        COALESCE((SELECT SUM(valor) FROM lancamentos t WHERE t.conta_destino_id=c.id AND t.excluido=0 AND t.pago=1),0) FROM contas c WHERE id=?", [$id]);
}
/** Faz o saldo da conta valer $saldo agora e anota a mudança. */
function conta_ajustar(array $c, int $saldo, ?int $quem, string $origem = 'mao'): int
{
    $antes = saldo_da_conta((int)$c['id']);
    if ($antes === $saldo) return 0;
    if (abs($saldo) > 99_999_999_999) throw new Aviso('Valor alto demais.', 'saldo');
    q('UPDATE contas SET saldo_inicial=saldo_inicial+? WHERE id=?', [$saldo - $antes, $c['id']]);
    return inserir('saldos', ['perfil_id' => $c['perfil_id'], 'conta_id' => $c['id'], 'usuario_id' => $quem, 'quando' => agora(), 'antes' => $antes, 'depois' => $saldo, 'origem' => $origem]);
}
/** Mantém o saldo depois de apagar um lançamento que veio antes do ajuste. Vai junto se a pessoa desfizer. */
function r_conta_saldo(array $d, array $u, int $perfil): array
{
    transacao(function () use ($d, $u, $perfil) {
        $c = conta_do_perfil($perfil, $d['id'] ?? 0, 'id');
        $a = conta_ajustar($c, numero($d, 'saldo'), (int)$u['id'], 'apagar');
        $r = $a ? linha('SELECT * FROM desfazer WHERE id=? AND perfil_id=?', [(string)($d['lote'] ?? ''), $perfil]) : null;
        if ($r) alterar('desfazer', ['dados' => json_encode((json_decode($r['dados'], true) ?: []) + ['saldo' => $a])], 'id=?', [$r['id']]);
    });
    return cadastro($perfil);
}
function saldo_desfazer(int $perfil, int $id): void
{
    if (!$s = linha('SELECT * FROM saldos WHERE id=? AND perfil_id=?', [$id, $perfil])) return;
    q('UPDATE contas SET saldo_inicial=saldo_inicial-? WHERE id=? AND perfil_id=?', [$s['depois'] - $s['antes'], $s['conta_id'], $perfil]);
    q('DELETE FROM saldos WHERE id=?', [$id]);
}
/** Contas que tiveram o saldo ajustado depois que estes lançamentos pagos já existiam: apagar abre um buraco nelas. */
function saldo_apagados(int $perfil, array $ids): array
{
    $in = implode(',', array_map('intval', $ids));
    $r = [];
    foreach (linhas("SELECT m.c, SUM(m.v) v FROM (SELECT conta_id c, criado_em, CASE WHEN tipo='receita' THEN valor ELSE -valor END v FROM lancamentos WHERE id IN ($in) AND pago=1
        UNION ALL SELECT conta_destino_id, criado_em, valor FROM lancamentos WHERE id IN ($in) AND pago=1 AND tipo='transferencia') m
        WHERE EXISTS(SELECT 1 FROM saldos s WHERE s.conta_id=m.c AND s.quando>=m.criado_em) GROUP BY m.c") as $x) {
        $c = linha('SELECT id, nome FROM contas WHERE id=? AND perfil_id=? AND espelho_de IS NULL', [$x['c'], $perfil]);
        $s = $c ? saldo_da_conta((int)$c['id']) : 0;
        if ($c && (int)$x['v']) $r[] = ['id' => $c['id'], 'nome' => $c['nome'], 'antes' => $s + (int)$x['v'], 'depois' => $s];
    }
    return $r;
}

/* ---------- explicação ---------- */
function r_saldo(array $d, array $u, int $perfil): array
{
    [$m, $ini, $fim] = mes_limites($d);
    series_garantir($perfil, $fim);
    $todas = array_column(linhas('SELECT id, nome, tipo, cor, no_total, arquivada, saldo_inicial, espelho_de FROM contas WHERE perfil_id=? ORDER BY arquivada, ordem, id', [$perfil]), null, 'id');
    $so = numero($d, 'conta_id');
    if ($so && !isset($todas[$so])) throw new Aviso('Esta conta não existe mais.');
    $cs = $so ? [$so => $todas[$so]] : array_filter($todas, fn($c) => $c['no_total']);
    $in = $cs ? implode(',', array_map('intval', array_keys($cs))) : '0';
    $mov = 'FROM (' . SALDO_MOV . ") x WHERE c IN ($in)";
    $p = [$perfil, $perfil];
    $futuro = $m > date('Y-m');

    $abertura = array_sum(array_column($cs, 'saldo_inicial'));
    $antes = $aberto = [];
    foreach (linhas("SELECT LEFT(ref,7) m, pago, SUM(v) v $mov AND ref<'$ini' GROUP BY LEFT(ref,7), pago ORDER BY m", $p) as $x) if ((int)$x['v']) $x['pago'] ? $antes[$x['m']] = (int)$x['v'] : $aberto[$x['m']] = (int)$x['v'];
    $no = ['rec' => 0, 'des' => 0, 'tra' => 0, 'rec_p' => 0, 'des_p' => 0, 'tra_p' => 0];
    foreach (linhas("SELECT t, pago, SUM(v) v $mov AND ref BETWEEN '$ini' AND '$fim' GROUP BY t, pago", $p) as $x) $no[(['receita' => 'rec', 'despesa' => 'des'][$x['t']] ?? 'tra') . ($x['pago'] ? '' : '_p')] += (int)$x['v'];

    $inicial = $abertura + array_sum($antes) + ($futuro ? array_sum($aberto) : 0);
    $saldo = $inicial + $no['rec'] + $no['des'] + $no['tra'];
    $previsto = $saldo + $no['rec_p'] + $no['des_p'] + $no['tra_p'] + ($futuro ? 0 : array_sum($aberto));

    // Cada ajuste anotado sai da abertura e aparece com data e nome.
    $aj = linhas("SELECT s.id, s.conta_id, s.quando, s.antes, s.depois, s.origem, u.nome FROM saldos s LEFT JOIN usuarios u ON u.id=s.usuario_id WHERE s.perfil_id=? AND s.conta_id IN ($in) ORDER BY s.id DESC LIMIT 60", [$perfil]);
    $somaAj = (int)um("SELECT COALESCE(SUM(depois-antes),0) FROM saldos WHERE perfil_id=? AND conta_id IN ($in)", [$perfil]);
    return ['mes' => $m, 'futuro' => $futuro, 'conta_id' => $so ?: null, 'inicial' => $inicial, 'saldo' => $saldo, 'previsto' => $previsto,
        'abertura' => $abertura - $somaAj, 'ajustes' => $aj, 'ajustes_soma' => $somaAj,
        'aberturas' => array_values(array_map(fn($c) => ['id' => $c['id'], 'valor' => (int)$c['saldo_inicial']], array_filter($cs, fn($c) => (int)$c['saldo_inicial'] !== 0))),
        'antes' => $antes, 'aberto' => $aberto, 'mov' => $no, 'contas' => array_map('intval', array_keys($cs)),
        'negativo' => saldo_negativo($perfil, $in, $abertura, $fim, $previsto),
        'lista' => linhas(LANC_SELECT . " AND l.ref BETWEEN ? AND ? AND (l.conta_id IN ($in) OR l.conta_destino_id IN ($in)) ORDER BY l.ref, l.id", [$perfil, $ini, $fim]),
        'atrasados' => $futuro ? [] : linhas(LANC_SELECT . " AND l.pago=0 AND l.ref < ? AND (l.conta_id IN ($in) OR l.conta_destino_id IN ($in)) ORDER BY l.ref, l.id", [$perfil, $ini])];
}
/** O dia em que o saldo passou de positivo para negativo e não voltou, com o que mais pesou nele. */
function saldo_negativo(int $perfil, string $in, int $abertura, string $fim, int $previsto): ?array
{
    $hoje = hoje();
    $p = [$perfil, $perfil];
    $dias = linhas('SELECT ref, SUM(v) v FROM (' . SALDO_MOV . ") x WHERE c IN ($in) AND pago=1 AND ref<=? GROUP BY ref ORDER BY ref", [...$p, $fim]);
    $s = $abertura;
    $q = $s < 0 ? ['quando' => null, 'antes' => 0, 'depois' => $s] : null;
    foreach ($dias as $x) {
        $a = $s;
        $s += (int)$x['v'];
        if ($s >= 0) $q = null;
        elseif ($a >= 0) $q = ['quando' => $x['ref'], 'antes' => $a, 'depois' => $s];
    }
    $prev = false;
    if (!$q && $previsto < 0) {
        $prev = true;
        foreach (linhas('SELECT GREATEST(ref, ?) dia, SUM(v) v FROM (' . SALDO_MOV . ") x WHERE c IN ($in) AND pago=0 AND ref<=? GROUP BY GREATEST(ref, ?) ORDER BY dia", [$hoje, ...$p, $fim, $hoje]) as $x) {
            $a = $s;
            $s += (int)$x['v'];
            if ($s >= 0) $q = null;
            elseif ($a >= 0) $q = ['quando' => $x['dia'], 'antes' => $a, 'depois' => $s];
        }
    }
    if (!$q) return null;
    $itens = [];
    if ($q['quando']) {
        $onde = $prev ? ($q['quando'] === $hoje ? 'l.pago=0 AND l.ref<=?' : 'l.pago=0 AND l.ref=?') : 'l.pago=1 AND l.ref=?';
        $itens = linhas(LANC_SELECT . " AND $onde AND ((l.tipo<>'receita' AND l.conta_id IN ($in) AND (l.conta_destino_id IS NULL OR l.conta_destino_id NOT IN ($in)))) ORDER BY l.valor DESC LIMIT 3", [$perfil, $q['quando']]);
    }
    return $q + ['previsto' => $prev, 'abertura' => $abertura, 'itens' => $itens];
}
