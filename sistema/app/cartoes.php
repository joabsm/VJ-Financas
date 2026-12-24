<?php
declare(strict_types=1);
/*
 * Cartões de crédito.
 * A compra guarda a data em que foi feita (data) e o mês em que a fatura vence (fatura, AAAA-MM).
 * Enquanto a fatura não é paga, a compra pesa no dia do vencimento; paga, pesa no dia do pagamento.
 * Assim o saldo das contas só muda quando a fatura é paga, e o previsto já conta com ela.
 */

/* ---------- calendário da fatura ---------- */
function mes_mais(string $mes, int $n): string
{
    [$a, $m] = array_map('intval', explode('-', $mes));
    $t = $a * 12 + $m - 1 + $n;
    return sprintf('%04d-%02d', intdiv($t, 12), $t % 12 + 1);
}
function meses_entre(string $de, string $ate): int
{
    [$a, $m] = array_map('intval', explode('-', $de));
    [$b, $n] = array_map('intval', explode('-', $ate));
    return ($b * 12 + $n) - ($a * 12 + $m);
}
function dia_no_mes(string $mes, int $dia): string
{
    return $mes . '-' . str_pad((string)min($dia, (int)date('t', (int)strtotime("$mes-01"))), 2, '0', STR_PAD_LEFT);
}
/** Compra no dia do fechamento já entra na fatura seguinte. */
function fatura_da_compra(array $c, string $data): string
{
    $mes = substr($data, 0, 7);
    if ($data >= dia_no_mes($mes, $c['fechamento'])) $mes = mes_mais($mes, 1);
    return $c['vencimento'] > $c['fechamento'] ? $mes : mes_mais($mes, 1);
}
function fatura_fecha(array $c, string $fat): string { return dia_no_mes($c['vencimento'] > $c['fechamento'] ? $fat : mes_mais($fat, -1), $c['fechamento']); }
function fatura_vence(array $c, string $fat): string { return dia_no_mes($fat, $c['vencimento']); }
function fatura_ok(mixed $v): ?string { return is_string($v) && preg_match('/^20\d\d-(0[1-9]|1[0-2])$/', $v) ? $v : null; }

function fatura_dados(array $c, string $fat, int $total, int $falta): array
{
    $aberta = fatura_da_compra($c, hoje());
    $fecha = fatura_fecha($c, $fat);
    $vence = fatura_vence($c, $fat);
    $estado = match (true) {
        $fat > $aberta => 'futura',
        $fat === $aberta => 'aberta',
        $falta <= 0 => $total > 0 ? 'paga' : 'vazia',
        hoje() > $vence => 'atrasada',
        default => 'fechada',
    };
    return ['mes' => $fat, 'total' => $total, 'falta' => $falta, 'fecha' => $fecha, 'vence' => $vence, 'estado' => $estado];
}

/* ---------- cadastro ---------- */
function cartao_do_perfil(int $perfil, mixed $id, bool $ver = false): array
{
    $c = linha('SELECT * FROM cartoes WHERE id=? AND perfil_id=?', [(int)$id, $perfil]) ?? throw new Aviso('Escolha o cartão.', 'conta_id');
    if ($c['espelho_de'] && !$ver) throw new Aviso('Este cartão vem do Pessoal. Use por lá.', 'conta_id');
    return $c;
}
function cartoes_de(int $perfil): array
{
    $cs = linhas('SELECT * FROM cartoes WHERE perfil_id=? ORDER BY arquivado, ordem, id', [$perfil]);
    if (!$cs) return [];
    series_garantir($perfil, date('Y-m-t'));
    $por = [];
    foreach (linhas('SELECT cartao_id c, fatura f, SUM(valor) t, SUM(CASE WHEN pago=0 THEN valor ELSE 0 END) p FROM lancamentos WHERE perfil_id=? AND excluido=0 AND cartao_id IS NOT NULL GROUP BY cartao_id, fatura ORDER BY fatura', [$perfil]) as $r) $por[$r['c']][$r['f']] = [(int)$r['t'], (int)$r['p']];
    // Parcelas futuras ocupam o limite; assinaturas que ainda não aconteceram, não.
    $usado = array_column(linhas("SELECT l.cartao_id c, SUM(l.valor) v FROM lancamentos l LEFT JOIN series s ON s.id=COALESCE(l.serie_id, l.espelho_serie)
        WHERE l.perfil_id=? AND l.excluido=0 AND l.pago=0 AND l.cartao_id IS NOT NULL AND (COALESCE(s.repeticao,'')<>'fixa' OR l.data<=?) GROUP BY l.cartao_id", [$perfil, hoje()]), 'v', 'c');
    return array_map(function (array $c) use ($por, $usado): array {
        $fat = $aberta = fatura_da_compra($c, hoje());
        foreach ($por[$c['id']] ?? [] as $f => [, $falta]) if ($f < $aberta && $falta > 0) { $fat = $f; break; }
        [$t, $p] = $por[$c['id']][$fat] ?? [0, 0];
        $aberto = 0; // tudo o que falta pagar até a fatura atual
        foreach ($por[$c['id']] ?? [] as $f => [, $falta]) if ($f <= $aberta) $aberto += max(0, $falta);
        return ['id' => $c['id'], 'nome' => $c['nome'], 'cor' => $c['cor'], 'limite' => $c['limite'], 'fechamento' => $c['fechamento'], 'vencimento' => $c['vencimento'], 'conta_id' => $c['conta_id'], 'dono_id' => $c['dono_id'], 'espelho' => $c['espelho_de'],
            'arquivado' => (bool)$c['arquivado'], 'usado' => (int)($usado[$c['id']] ?? 0), 'aberto' => $aberto, 'fatura' => fatura_dados($c, $fat, $t, $p)];
    }, $cs);
}
function r_cartao_salvar(array $d, array $u, int $perfil): array
{
    $c = ['nome' => txt($d, 'nome', 40, true, 'Nome'), 'cor' => cor_ok($d['cor'] ?? null, '#1F3F8F'), 'limite' => max(0, min(99_999_999_999, numero($d, 'limite'))),
        'fechamento' => numero($d, 'fechamento'), 'vencimento' => numero($d, 'vencimento'), 'conta_id' => conta_do_perfil($perfil, $d['conta_id'] ?? 0)['id']] + dono_ler($d, $perfil);
    foreach (['fechamento', 'vencimento'] as $k) if ($c[$k] < 1 || $c[$k] > 31) throw new Aviso('Use um dia de 1 a 31.', $k);
    transacao(function () use ($c, $d, $perfil) {
        if (empty($d['id'])) {
            inserir('cartoes', $c + ['perfil_id' => $perfil, 'criado_em' => agora(), 'ordem' => (int)um('SELECT COALESCE(MAX(ordem),0)+1 FROM cartoes WHERE perfil_id=?', [$perfil])]);
            return;
        }
        $a = cartao_do_perfil($perfil, $d['id']);
        alterar('cartoes', $c, 'id=?', [$a['id']]);
        alterar('series', ['conta_id' => $c['conta_id']], 'cartao_id=?', [$a['id']]);
        // Faturas em aberto passam a vencer no dia novo e a sair da conta nova.
        foreach (linhas('SELECT DISTINCT fatura FROM lancamentos WHERE cartao_id=? AND pago=0', [$a['id']]) as $f)
            alterar('lancamentos', ['ref' => fatura_vence($c, $f['fatura']), 'conta_id' => $c['conta_id']], 'cartao_id=? AND fatura=? AND pago=0', [$a['id'], $f['fatura']]);
    });
    return cadastro($perfil);
}
function r_cartao_apagar(array $d, array $u, int $perfil): array
{
    $c = cartao_do_perfil($perfil, $d['id'] ?? 0);
    if (um('SELECT 1 FROM lancamentos WHERE cartao_id=? LIMIT 1', [$c['id']])) {
        alterar('cartoes', ['arquivado' => 1], 'id=?', [$c['id']]);
        alterar('series', ['proxima' => null], "cartao_id=? AND repeticao='fixa'", [$c['id']]);
    } else q('DELETE FROM cartoes WHERE id=?', [$c['id']]);
    return cadastro($perfil);
}
function r_cartao_reativar(array $d, array $u, int $perfil): array
{
    alterar('cartoes', ['arquivado' => 0], 'espelho_de IS NULL AND id=? AND perfil_id=?', [numero($d, 'id'), $perfil]);
    return cadastro($perfil);
}

/* ---------- fatura ---------- */
function fatura_somas(int $cartao, string $fat): array
{
    $r = linha('SELECT COALESCE(SUM(valor),0) t, COALESCE(SUM(CASE WHEN pago=0 THEN valor ELSE 0 END),0) p FROM lancamentos WHERE cartao_id=? AND fatura=? AND excluido=0', [$cartao, $fat]);
    return [(int)$r['t'], (int)$r['p']];
}
function r_fatura(array $d, array $u, int $perfil): array
{
    $c = cartao_do_perfil($perfil, $d['cartao_id'] ?? 0, true);
    $aberta = fatura_da_compra($c, hoje());
    $fat = fatura_ok($d['fatura'] ?? null) ?? $aberta;
    $de = min(mes_mais($aberta, -3), mes_mais($fat, -1));
    $ate = max(mes_mais($aberta, 6), mes_mais($fat, 1));
    series_garantir($perfil, date('Y-m-t', (int)strtotime("$ate-01")));
    $somas = [];
    foreach (linhas('SELECT fatura f, SUM(valor) t, SUM(CASE WHEN pago=0 THEN valor ELSE 0 END) p FROM lancamentos WHERE cartao_id=? AND excluido=0 AND fatura BETWEEN ? AND ? GROUP BY fatura', [$c['id'], $de, $ate]) as $r) $somas[$r['f']] = [(int)$r['t'], (int)$r['p']];
    $barras = [];
    for ($m = $de; $m <= $ate; $m = mes_mais($m, 1)) {
        $x = fatura_dados($c, $m, ...($somas[$m] ?? [0, 0]));
        $barras[] = ['mes' => $m, 'total' => $x['total'], 'estado' => $x['estado']];
    }
    return ['cartao_id' => $c['id'], 'fatura' => fatura_dados($c, $fat, ...($somas[$fat] ?? [0, 0])), 'barras' => $barras,
        'adiantado' => (int)um("SELECT COALESCE(SUM(valor),0) FROM lancamentos WHERE cartao_id=? AND fatura=? AND excluido=0 AND especie='pagamento' AND valor>0", [$c['id'], $fat]),
        'lista' => linhas(LANC_SELECT . " AND l.cartao_id=? AND l.fatura=? AND l.especie='' ORDER BY l.data DESC, l.id DESC", [$perfil, $c['id'], $fat])];
}
function r_fatura_pagar(array $d, array $u, int $perfil): array
{
    $c = cartao_do_perfil($perfil, $d['cartao_id'] ?? 0);
    $fat = fatura_ok($d['fatura'] ?? null) ?? throw new Aviso('Fatura inválida.');
    $conta = conta_do_perfil($perfil, $d['conta_id'] ?? 0)['id'];
    $em = data_ok($d['data'] ?? '');
    if ($em > hoje()) throw new Aviso('Use a data de hoje ou anterior.', 'data');
    transacao(function () use ($c, $fat, $conta, $em, $d, $u, $perfil) {
        [, $falta] = fatura_somas($c['id'], $fat);
        $valor = numero($d, 'valor');
        if ($falta <= 0) throw new Aviso('Esta fatura já está paga.');
        if ($valor <= 0) throw new Aviso('Informe o valor.', 'valor');
        if ($valor > $falta) throw new Aviso('Passa do que falta pagar.', 'valor');
        if ($valor === $falta) {
            alterar('lancamentos', ['pago' => 1, 'pago_em' => $em, 'ref' => $em, 'conta_id' => $conta, 'pago_por' => $u['id'], 'alterado_em' => agora()], 'cartao_id=? AND fatura=? AND excluido=0 AND pago=0', [$c['id'], $fat]);
            return;
        }
        // Parte: sai da conta hoje e desconta do que vence depois. A soma da fatura não muda.
        $b = ['perfil_id' => $perfil, 'tipo' => 'despesa', 'descricao' => 'Pagamento de ' . $c['nome'], 'cartao_id' => $c['id'], 'fatura' => $fat, 'especie' => 'pagamento', 'criado_por' => $u['id'], 'criado_em' => agora(), 'alterado_em' => agora()];
        inserir('lancamentos', $b + ['valor' => $valor, 'data' => $em, 'pago' => 1, 'pago_em' => $em, 'ref' => $em, 'conta_id' => $conta, 'pago_por' => $u['id']]);
        inserir('lancamentos', $b + ['valor' => -$valor, 'data' => $em, 'pago' => 0, 'pago_em' => null, 'ref' => fatura_vence($c, $fat), 'conta_id' => $c['conta_id']]);
    });
    return cadastro($perfil);
}
function r_fatura_reabrir(array $d, array $u, int $perfil): array
{
    $c = cartao_do_perfil($perfil, $d['cartao_id'] ?? 0);
    $fat = fatura_ok($d['fatura'] ?? null) ?? throw new Aviso('Fatura inválida.');
    transacao(function () use ($c, $fat) {
        q("DELETE FROM lancamentos WHERE cartao_id=? AND fatura=? AND especie='pagamento'", [$c['id'], $fat]);
        alterar('lancamentos', ['pago' => 0, 'pago_em' => null, 'pago_por' => null, 'ref' => fatura_vence($c, $fat), 'conta_id' => $c['conta_id'], 'alterado_em' => agora()], 'cartao_id=? AND fatura=? AND pago=1', [$c['id'], $fat]);
    });
    return cadastro($perfil);
}
