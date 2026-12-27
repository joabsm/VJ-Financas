<?php
declare(strict_types=1);
/*
 * Próximos meses: o saldo de hoje mais tudo o que já está marcado (fixos, parcelas, faturas e o resto pendente).
 * "Dia a dia" soma a média do que se gasta sem estar marcado. A simulação põe uma compra por cima, sem gravar nada.
 */
const PREV_MESES = [6, 12];

function r_previsao(array $d, array $u, int $perfil): array
{
    $n = in_array(numero($d, 'meses'), PREV_MESES, true) ? numero($d, 'meses') : 6;
    $atual = date('Y-m');
    $hoje = hoje();
    $ate = date('Y-m-t', strtotime(mes_mais($atual, $n) . '-01'));
    series_garantir($perfil, $ate);
    $cs = array_map('intval', array_column(linhas('SELECT id FROM contas WHERE perfil_id=? AND no_total=1', [$perfil]), 'id'));
    $in = $cs ? implode(',', $cs) : '0';
    $tem = array_flip($cs);
    $saldo = 0;
    foreach (cadastro($perfil)['contas'] as $c) if ($c['no_total']) $saldo += $c['saldo'];

    $meses = [];
    for ($i = 0; $i <= $n; $i++) $meses[mes_mais($atual, $i)] = ['entra' => 0, 'fixas' => 0, 'parcelas' => 0, 'faturas' => 0, 'outras' => 0, 'transf' => 0, 'diario' => 0, 'atrasado' => 0];
    $dias = $livre = [];
    foreach (linhas("SELECT l.tipo, l.valor, l.ref, l.conta_id, l.conta_destino_id, l.cartao_id, s.repeticao FROM lancamentos l LEFT JOIN series s ON s.id=COALESCE(l.serie_id, l.espelho_serie)
        WHERE l.perfil_id=? AND l.excluido=0 AND l.pago=0 AND l.ref<=? AND (l.conta_id IN ($in) OR l.conta_destino_id IN ($in))", [$perfil, $ate]) as $l) {
        $v = (int)$l['valor'];
        $dia = max($l['ref'], $hoje);   // atrasado: conta como se fosse sair hoje
        $m = substr($dia, 0, 7);
        if ($l['tipo'] === 'transferencia') { $e = (isset($tem[$l['conta_destino_id']]) ? $v : 0) - (isset($tem[$l['conta_id']]) ? $v : 0); $k = 'transf'; }
        elseif ($l['tipo'] === 'receita') { $e = $v; $k = 'entra'; }
        else {
            $e = -$v;
            $k = $l['cartao_id'] ? 'faturas' : (['fixa' => 'fixas', 'parcelada' => 'parcelas'][$l['repeticao'] ?? ''] ?? 'outras');
            if (!$l['repeticao']) $livre[$m] = ($livre[$m] ?? 0) + $v;
            if ($l['ref'] < $hoje) $meses[$m]['atrasado'] += $v;
        }
        if (!$e) continue;
        $meses[$m][$k] += $e;
        $dias[$dia] = ($dias[$dia] ?? 0) + $e;
    }

    $media = previsao_media($perfil, $in);
    $usa = $media && !empty($d['diario']);
    $compra = previsao_compra(is_array($d['compra'] ?? null) ? $d['compra'] : [], $perfil);
    $r = [];
    $a = $b = $saldo;
    foreach ($meses as $m => $x) {
        $ult = (int)date('t', (int)strtotime("$m-01"));
        $de = $m === $atual ? (int)substr($hoje, 8) : 1;
        $faltam = $ult - $de + ($m === $atual ? 0 : 1);
        // O que já está marcado sem repetição entra na média, para não contar duas vezes.
        $extra = $usa && $faltam > 0 ? max(0, (int)round($media * $faltam / $ult) - max(0, $livre[$m] ?? 0)) : 0;
        $x['diario'] = -$extra;
        $li = ['mes' => $m, 'inicial' => $a] + $x;
        $menorA = $menorB = null;
        $gasto = 0;
        for ($i = $de; $i <= $ult; $i++) {
            $dia = $m . '-' . str_pad((string)$i, 2, '0', STR_PAD_LEFT);
            $v = $dias[$dia] ?? 0;
            if ($extra && !($m === $atual && $i === $de)) { $k = $i - $de + ($m === $atual ? 0 : 1); $novo = intdiv($extra * $k, $faltam); $v -= $novo - $gasto; $gasto = $novo; }
            $a += $v;
            $b += $v - ($compra['dias'][$dia] ?? 0);
            if ($menorA === null || $a < $menorA[0]) $menorA = [$a, $dia];
            if ($menorB === null || $b < $menorB[0]) $menorB = [$b, $dia];
        }
        $r[] = $li + ['fim' => $a, 'menor' => $menorA[0], 'menor_dia' => $menorA[1], 'com' => $compra ? ['fim' => $b, 'menor' => $menorB[0], 'menor_dia' => $menorB[1]] : null];
    }
    return ['meses' => $r, 'saldo' => $saldo, 'media' => $media, 'diario' => $usa, 'compra' => $compra ? array_diff_key($compra, ['dias' => 1]) : null, 'parcelas' => previsao_parcelas($perfil)];
}
/** Média mensal do que se gasta fora de fixos e parcelas: até 3 meses fechados, ou o mês atual depois de uma semana de uso. */
function previsao_media(int $perfil, string $in): int
{
    $q = "FROM lancamentos WHERE perfil_id=? AND excluido=0 AND tipo='despesa' AND especie='' AND serie_id IS NULL AND espelho_serie IS NULL AND NOT EXISTS (SELECT 1 FROM lancamentos o WHERE o.id=lancamentos.parte_de AND (o.serie_id IS NOT NULL OR o.espelho_serie IS NOT NULL)) AND conta_id IN ($in)";
    $primeiro = (string)um("SELECT MIN(data) FROM lancamentos WHERE perfil_id=? AND excluido=0 AND tipo<>'transferencia'", [$perfil]);
    if ($primeiro === '') return 0;
    $atual = date('Y-m');
    $de = max(mes_mais($atual, -3), substr($primeiro, 8) <= '05' ? substr($primeiro, 0, 7) : mes_mais(substr($primeiro, 0, 7), 1));
    $n = meses_entre($de, $atual);
    // Compra no cartão conta no dia em que foi feita: aqui interessa o ritmo de gasto.
    if ($n > 0) return max(0, intdiv((int)um("SELECT COALESCE(SUM(valor),0) $q AND data>=? AND data<?", [$perfil, "$de-01", "$atual-01"]), $n));
    $dias = (int)floor((strtotime(hoje()) - strtotime(max($primeiro, "$atual-01"))) / 86400) + 1;
    return $dias < 7 ? 0 : max(0, (int)round((int)um("SELECT COALESCE(SUM(valor),0) $q AND data BETWEEN ? AND ?", [$perfil, max($primeiro, "$atual-01"), hoje()]) / $dias * 30.4));
}
/** Em que dia cada parcela da compra sairia do bolso. */
function previsao_compra(array $c, int $perfil): ?array
{
    $total = numero($c, 'valor');
    if ($total <= 0) return null;
    if ($total > 99_999_999_999) throw new Aviso('Valor alto demais.', 'valor');
    $n = max(1, min(120, numero($c, 'parcelas') ?: 1));
    $o = (string)($c['origem'] ?? '');
    $k = str_starts_with($o, 'c') ? cartao_do_perfil($perfil, substr($o, 1)) : null;
    $conta = (int)($k ? $k['conta_id'] : conta_do_perfil($perfil, $o)['id']);
    $conta_no_total = (bool)um('SELECT no_total FROM contas WHERE id=?', [$conta]);
    $hoje = hoje();
    $fat = $k ? fatura_da_compra($k, $hoje) : null;
    $dias = [];
    $ult = '';
    for ($i = 0; $i < $n; $i++) {
        $dia = $k ? fatura_vence($k, mes_mais($fat, $i)) : data_na_serie($hoje, 'mensal', $i);
        if ($conta_no_total) $dias[$dia] = ($dias[$dia] ?? 0) + intdiv($total, $n) + ($i < $total % $n ? 1 : 0);
        $ult = $dia;
    }
    return ['dias' => $dias, 'parcela' => intdiv($total, $n), 'parcelas' => $n, 'primeira' => $k ? fatura_vence($k, $fat) : $hoje, 'ultima' => $ult];
}
/** Parcelamentos que ainda não acabaram, do que termina antes para o que termina depois. */
function previsao_parcelas(int $perfil): array
{
    return linhas("SELECT s.descricao, s.total, MIN(l.numero) numero, COUNT(*) faltam, MAX(l.ref) ultima, SUM(l.valor) resta, MAX(l.valor) valor, MAX(l.cartao_id) cartao_id, MAX(l.conta_id) conta_id, MAX(l.categoria_id) categoria_id
        FROM lancamentos l JOIN series s ON s.id=COALESCE(l.serie_id, l.espelho_serie) WHERE l.perfil_id=? AND l.excluido=0 AND l.pago=0 AND l.tipo='despesa' AND s.repeticao='parcelada' GROUP BY s.id, s.descricao, s.total ORDER BY ultima, resta LIMIT 60", [$perfil]);
}
