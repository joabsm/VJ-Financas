<?php
declare(strict_types=1);
/*
 * Relatórios. A data que vale é a mesma do resumo (ref): dia do pagamento, ou vencimento do que está pendente.
 * base 'pago' conta só o que já saiu ou entrou; 'tudo' soma também o pendente.
 */
const ADIANTADO = -1;   // parte da fatura paga antes: sai em um mês e desconta do outro, então precisa aparecer para a conta fechar

/* ---------- período ---------- */
function rel_periodo(array $d, string $de = 'de', string $ate = 'ate'): array
{
    $a = data_ok($d[$de] ?? '', $de);
    $b = data_ok($d[$ate] ?? '', $ate);
    if ($a > $b) [$a, $b] = [$b, $a];
    if (meses_entre(substr($a, 0, 7), substr($b, 0, 7)) > 24) throw new Aviso('Escolha até 2 anos.', $ate);
    return [$a, $b];
}
function meses_cheios(string $de, string $ate): bool { return str_ends_with($de, '-01') && $ate === date('Y-m-t', (int)strtotime($ate)); }
/** O período de mesmo tamanho logo antes. */
function rel_anterior(string $de, string $ate): array
{
    if (meses_cheios($de, $ate)) {
        $n = meses_entre(substr($de, 0, 7), substr($ate, 0, 7)) + 1;
        return [mes_mais(substr($de, 0, 7), -$n) . '-01', date('Y-m-t', (int)strtotime(mes_mais(substr($ate, 0, 7), -$n) . '-01'))];
    }
    $n = (int)(new DateTimeImmutable($de))->diff(new DateTimeImmutable($ate))->days + 1;
    return [somar_dias($de, -$n), somar_dias($de, -1)];
}
const MESES_NOME = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
function rel_titulo(string $de, string $ate): string
{
    if (!meses_cheios($de, $ate)) return implode('/', array_reverse(explode('-', $de))) . ' a ' . implode('/', array_reverse(explode('-', $ate)));
    [$a, $m] = explode('-', $de);
    [$b, $n] = explode('-', $ate);
    if ($a === $b && $m === '01' && $n === '12') return $a;
    $x = MESES_NOME[$m - 1];
    $y = MESES_NOME[$n - 1];
    return "$a-$m" === "$b-$n" ? "$x de $a" : ($a === $b ? "$x a " . mb_strtolower($y) . " de $a" : "$x de $a a " . mb_strtolower($y) . " de $b");
}

/* ---------- somas ---------- */
/** [tipo => [categoria principal => ['valor', 'n', 'subs' => [categoria => valor]]]] */
function rel_categorias(int $perfil, string $de, string $ate, bool $pago): array
{
    $r = ['receita' => [], 'despesa' => []];
    foreach (linhas("SELECT l.tipo, CASE WHEN l.especie='pagamento' THEN " . ADIANTADO . " ELSE COALESCE(c.pai_id, c.id, 0) END g, CASE WHEN l.especie='pagamento' THEN " . ADIANTADO . " ELSE COALESCE(c.id, 0) END c, SUM(l.valor) v, COUNT(*) n
        FROM lancamentos l LEFT JOIN categorias c ON c.id=l.categoria_id WHERE l.perfil_id=? AND l.excluido=0 AND l.tipo<>'transferencia' AND l.ref BETWEEN ? AND ?" . ($pago ? ' AND l.pago=1' : '') . ' GROUP BY 1, 2, 3', [$perfil, $de, $ate]) as $x) {
        $g = &$r[$x['tipo']][(int)$x['g']];
        $g ??= ['valor' => 0, 'n' => 0, 'subs' => []];
        $g['valor'] += (int)$x['v'];
        $g['n'] += (int)$x['n'];
        $g['subs'][(int)$x['c']] = (int)$x['v'];
        unset($g);
    }
    return $r;
}
/** Junta o período com o anterior, na ordem do maior valor. */
function rel_juntar(array $agora, array $antes): array
{
    $l = [];
    foreach (array_unique([...array_keys($agora), ...array_keys($antes)]) as $id) {
        $a = $agora[$id] ?? ['valor' => 0, 'n' => 0, 'subs' => []];
        $b = $antes[$id] ?? ['valor' => 0, 'n' => 0, 'subs' => []];
        if (!$a['valor'] && !$b['valor'] && !$a['n']) continue;
        if ($id === ADIANTADO && !$a['valor'] && !$b['valor']) continue;
        $subs = [];
        foreach (array_unique([...array_keys($a['subs']), ...array_keys($b['subs'])]) as $s) $subs[] = ['id' => $s, 'valor' => $a['subs'][$s] ?? 0, 'antes' => $b['subs'][$s] ?? 0];
        usort($subs, fn($x, $y) => [$y['valor'], $y['antes']] <=> [$x['valor'], $x['antes']]);
        $l[] = ['id' => $id, 'valor' => $a['valor'], 'antes' => $b['valor'], 'n' => $a['n'], 'subs' => count($subs) > 1 || ($subs && $subs[0]['id'] !== $id) ? $subs : []];
    }
    usort($l, fn($x, $y) => [$y['valor'], $y['antes']] <=> [$x['valor'], $x['antes']]);
    return $l;
}
/** Saldo das contas que entram no total, no fim de cada data pedida (em ordem). */
function rel_saldos(int $perfil, array $datas, bool $pago): array
{
    $s = (int)um('SELECT COALESCE(SUM(saldo_inicial), 0) FROM contas WHERE perfil_id=? AND no_total=1', [$perfil]);
    $mov = [];
    $p = $pago ? ' AND l.pago=1' : '';
    foreach (linhas("SELECT ref, SUM(v) v FROM (
            SELECT l.ref, CASE WHEN l.tipo='receita' THEN l.valor ELSE -l.valor END v FROM lancamentos l JOIN contas c ON c.id=l.conta_id AND c.no_total=1 WHERE l.perfil_id=? AND l.excluido=0$p
            UNION ALL SELECT l.ref, l.valor FROM lancamentos l JOIN contas c ON c.id=l.conta_destino_id AND c.no_total=1 WHERE l.perfil_id=? AND l.excluido=0 AND l.tipo='transferencia'$p) x
        WHERE ref<=? GROUP BY ref ORDER BY ref", [$perfil, $perfil, end($datas)]) as $x) $mov[] = [$x['ref'], (int)$x['v']];
    $i = 0;
    $r = [];
    foreach ($datas as $d) {
        for (; $i < count($mov) && $mov[$i][0] <= $d; $i++) $s += $mov[$i][1];
        $r[] = $s;
    }
    return $r;
}
/** Despesa acumulada dia a dia. */
function rel_acumulado(int $perfil, string $de, string $ate, bool $pago): array
{
    $v = array_column(linhas("SELECT ref, SUM(valor) v FROM lancamentos WHERE perfil_id=? AND excluido=0 AND tipo='despesa' AND ref BETWEEN ? AND ?" . ($pago ? ' AND pago=1' : '') . ' GROUP BY ref', [$perfil, $de, $ate]), 'v', 'ref');
    $s = 0;
    $r = [];
    for ($d = $de; $d <= $ate; $d = somar_dias($d, 1)) $r[] = $s += (int)($v[$d] ?? 0);
    return $r;
}

function r_relatorio(array $d, array $u, int $perfil): array
{
    [$de, $ate] = rel_periodo($d);
    [$ade, $aate] = !empty($d['contra_de']) ? rel_periodo($d, 'contra_de', 'contra_ate') : rel_anterior($de, $ate);
    $pago = ($d['base'] ?? '') === 'pago';
    series_garantir($perfil, max($ate, $aate));
    $cat = rel_categorias($perfil, $de, $ate, $pago);
    $ant = rel_categorias($perfil, $ade, $aate, $pago);
    $soma = fn(array $c, string $t) => array_sum(array_column($c[$t], 'valor'));
    $filtro = "l.perfil_id=? AND l.excluido=0 AND l.ref BETWEEN ? AND ?" . ($pago ? ' AND l.pago=1' : '');

    $m1 = substr($de, 0, 7);
    $n = meses_entre($m1, substr($ate, 0, 7)) + 1;
    $por = array_column(linhas("SELECT LEFT(l.ref, 7) m, SUM(CASE WHEN l.tipo='receita' THEN l.valor ELSE 0 END) r, SUM(CASE WHEN l.tipo='despesa' THEN l.valor ELSE 0 END) d FROM lancamentos l WHERE $filtro GROUP BY LEFT(l.ref, 7)", [$perfil, $de, $ate]), null, 'm');
    $fins = [somar_dias($de, -1)];
    for ($i = 0; $i < $n; $i++) $fins[] = min($ate, date('Y-m-t', (int)strtotime(mes_mais($m1, $i) . '-01')));
    $saldos = rel_saldos($perfil, $fins, $pago);
    $meses = [];
    for ($i = 0; $i < $n; $i++) $meses[] = ['mes' => $m = mes_mais($m1, $i), 'receitas' => (int)($por[$m]['r'] ?? 0), 'despesas' => (int)($por[$m]['d'] ?? 0), 'saldo' => $saldos[$i + 1]];

    // Período anterior pela metade (a pessoa ainda não usava) não serve para dizer quanto subiu ou caiu.
    $primeiro = (string)um('SELECT MIN(ref) FROM lancamentos WHERE perfil_id=? AND excluido=0', [$perfil]);
    $compara = !empty($d['contra_de']) || ($primeiro !== '' && substr($primeiro, 0, 7) <= substr($ade, 0, 7));

    return ['compara' => $compara, 'de' => $de, 'ate' => $ate, 'antes_de' => $ade, 'antes_ate' => $aate, 'titulo' => rel_titulo($de, $ate), 'titulo_antes' => rel_titulo($ade, $aate), 'base' => $pago ? 'pago' : 'tudo',
        'totais' => ['receitas' => $soma($cat, 'receita'), 'despesas' => $soma($cat, 'despesa'), 'saldo_inicial' => $saldos[0], 'saldo' => end($saldos)],
        'antes' => ['receitas' => $soma($ant, 'receita'), 'despesas' => $soma($ant, 'despesa')],
        'meses' => $meses,
        'realizado' => realizado($perfil, $de, $ate),
        // Um mês só: a curva do gasto contra a do período de comparação.
        'dias' => $n === 1 ? ['agora' => rel_acumulado($perfil, $de, $pago ? max($de, min($ate, hoje())) : $ate, $pago), 'antes' => rel_acumulado($perfil, $ade, $aate, $pago)] : null,
        'categorias' => ['despesa' => rel_juntar($cat['despesa'], $ant['despesa']), 'receita' => rel_juntar($cat['receita'], $ant['receita'])],
        'origens' => array_map(fn($x) => ['cartao_id' => $x['cartao_id'], 'conta_id' => $x['c'], 'valor' => (int)$x['v']],
            linhas("SELECT l.cartao_id, CASE WHEN l.cartao_id IS NULL THEN l.conta_id END c, SUM(l.valor) v FROM lancamentos l WHERE $filtro AND l.tipo='despesa' GROUP BY 1, 2 HAVING v<>0 ORDER BY v DESC", [$perfil, $de, $ate])),
        'maiores' => linhas(LANC_SELECT . " AND l.tipo='despesa' AND l.especie='' AND l.valor>0 AND l.ref BETWEEN ? AND ?" . ($pago ? ' AND l.pago=1' : '') . ' ORDER BY l.valor DESC, l.ref DESC, l.id DESC LIMIT 5', [$perfil, $de, $ate])];
}
/** O que forma uma linha do relatório. */
function r_relatorio_itens(array $d, array $u, int $perfil): array
{
    [$de, $ate] = rel_periodo($d);
    $cat = (int)($d['categoria_id'] ?? 0);
    $tipo = ($d['tipo'] ?? '') === 'receita' ? 'receita' : 'despesa';
    $onde = $cat === ADIANTADO ? " AND l.especie='pagamento'" : ($cat === 0 ? " AND l.especie='' AND l.categoria_id IS NULL" : " AND l.especie='' AND l.categoria_id IN (SELECT id FROM categorias WHERE perfil_id=? AND (id=? OR pai_id=?))");
    return ['lista' => linhas(LANC_SELECT . " AND l.tipo=? AND l.ref BETWEEN ? AND ?" . (($d['base'] ?? '') === 'pago' ? ' AND l.pago=1' : '') . $onde . ' ORDER BY l.ref DESC, l.id DESC LIMIT 300',
        [$perfil, $tipo, $de, $ate, ...($cat > 0 ? [$perfil, $cat, $cat] : [])])];
}

/* ---------- exportar ---------- */
function rel_nomes(int $perfil): array
{
    $c = array_column(linhas('SELECT id, pai_id, nome, cor FROM categorias WHERE perfil_id=?', [$perfil]), null, 'id');
    $c[0] = ['id' => 0, 'pai_id' => null, 'nome' => 'Sem categoria', 'cor' => '#7A8699'];
    $c[ADIANTADO] = ['id' => ADIANTADO, 'pai_id' => null, 'nome' => 'Adiantamento de fatura', 'cor' => '#7A8699'];
    return ['categorias' => $c, 'contas' => array_column(linhas('SELECT id, nome, cor FROM contas WHERE perfil_id=?', [$perfil]), null, 'id'), 'cartoes' => array_column(linhas('SELECT id, nome, cor FROM cartoes WHERE perfil_id=?', [$perfil]), null, 'id')];
}
function r_relatorio_exportar(array $d, array $u, int $perfil): array
{
    $xlsx = ($d['formato'] ?? '') === 'xlsx';
    $r = r_relatorio($d, $u, $perfil);
    $max = $xlsx ? 20000 : 2000;
    $lista = $xlsx || !empty($d['lista']) ? linhas(LANC_SELECT . ' AND l.ref BETWEEN ? AND ?' . ($r['base'] === 'pago' ? ' AND l.pago=1' : '') . ($xlsx ? '' : " AND l.tipo<>'transferencia'") . ' ORDER BY l.ref, l.id LIMIT ' . ($max + 1), [$perfil, $r['de'], $r['ate']]) : [];
    if (count($lista) > $max) throw new Aviso($xlsx ? 'São lançamentos demais. Escolha um período menor.' : 'São lançamentos demais para o PDF. Use o Excel ou desligue a lista.');
    $p = linha('SELECT nome, tipo FROM perfis WHERE id=?', [$perfil]);
    $x = ['perfil' => $p['nome'], 'conjunto' => $p['tipo'] === 'conjunto', 'por' => explode(' ', $u['nome'])[0], 'nomes' => rel_nomes($perfil)];
    $x['dois'] = null;
    if ($xlsx && dois_resumo($perfil)) {
        $x['dois'] = ['pessoas' => dois_pessoas($perfil), 'linhas' => []];
        dois_percorrer($perfil, $r['de'], $r['ate'], function ($l, $pt, $q) use (&$x) { $x['dois']['linhas'][$l['id']] = [$q, $pt]; });
    }
    @set_time_limit(60);
    $nome = 'vj-financas-' . (meses_cheios($r['de'], $r['ate']) ? implode('-a-', array_unique([substr($r['de'], 0, 7), substr($r['ate'], 0, 7)])) : "{$r['de']}-a-{$r['ate']}");
    return $xlsx
        ? ['nome' => "$nome.xlsx", 'tipo' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'dados' => base64_encode(relatorio_planilha($r, $x, $lista))]
        : ['nome' => "$nome.pdf", 'tipo' => 'application/pdf', 'dados' => base64_encode(relatorio_pdf($r, $x, $lista))];
}
