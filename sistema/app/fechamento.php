<?php
declare(strict_types=1);
/*
 * Fechamento do mês: quanto entrou e sobrou, quem pagou o quê, o que subiu e o que passou do orçado.
 * Conferir não tranca nada: guarda quem viu e com que números, para avisar se o mês mudar depois.
 */
function r_fechamento(array $d, array $u, int $perfil): array
{
    [$m, $ini, $fim] = mes_limites($d);
    series_garantir($perfil, $fim);
    $t = fechamento_totais($perfil, $m);
    $ant = fechamento_totais($perfil, mes_mais($m, -1));

    // Compara com a média dos 3 meses antes, só com os meses que já tinham uso.
    $de = mes_mais($m, -3);
    $usados = (int)um("SELECT COUNT(DISTINCT LEFT(ref,7)) FROM lancamentos WHERE perfil_id=? AND excluido=0 AND especie='' AND tipo='despesa' AND ref BETWEEN ? AND ?", [$perfil, "$de-01", date('Y-m-t', strtotime(mes_mais($m, -1) . '-01'))]);
    $sql = "SELECT COALESCE(c.pai_id, c.id, 0) id, SUM(l.valor) v FROM lancamentos l LEFT JOIN categorias c ON c.id=l.categoria_id WHERE l.perfil_id=? AND l.excluido=0 AND l.especie='' AND l.tipo='despesa' AND l.ref BETWEEN ? AND ? GROUP BY COALESCE(c.pai_id, c.id, 0)";
    $agora = array_map('intval', array_column(linhas($sql, [$perfil, $ini, $fim]), 'v', 'id'));
    $media = $usados ? array_map(fn($v) => intdiv((int)$v, $usados), array_column(linhas($sql, [$perfil, "$de-01", date('Y-m-t', strtotime(mes_mais($m, -1) . '-01'))]), 'v', 'id')) : [];
    $mudou = [];
    if ($usados) foreach ($agora + $media as $c => $_) {
        $a = $agora[$c] ?? 0;
        $b = $media[$c] ?? 0;
        // Diferença pequena não é notícia: pelo menos R$ 20 e 15%.
        if (abs($a - $b) >= 2000 && abs($a - $b) >= $b * .15) $mudou[] = ['id' => $c, 'agora' => $a, 'media' => $b, 'dif' => $a - $b];
    }
    usort($mudou, fn($a, $b) => abs($b['dif']) <=> abs($a['dif']));

    $r = ['mes' => $m, 'aberto' => $m >= date('Y-m'), 'futuro' => $m > date('Y-m'), 'totais' => $t, 'antes' => $ant, 'meses' => $usados,
        'subiu' => array_slice(array_values(array_filter($mudou, fn($x) => $x['dif'] > 0)), 0, 5), 'desceu' => array_slice(array_values(array_filter($mudou, fn($x) => $x['dif'] < 0)), 0, 3),
        'maiores' => linhas(LANC_SELECT . " AND l.tipo='despesa' AND l.especie='' AND l.valor>0 AND l.ref BETWEEN ? AND ? ORDER BY l.valor DESC, l.id LIMIT 3", [$perfil, $ini, $fim]),
        'orcamento' => array_values(array_map(fn($o) => ['categoria_id' => $o['categoria_id'], 'valor' => $o['valor'], 'total' => $o['total']], array_filter(orcamento_mes($perfil, $m)['itens'], fn($o) => $o['total'] > $o['valor']))),
        'guardado' => (int)um("SELECT COALESCE(SUM(valor*objetivo_sinal),0) FROM lancamentos WHERE perfil_id=? AND excluido=0 AND pago=1 AND objetivo_id IS NOT NULL AND tipo='transferencia' AND ref BETWEEN ? AND ?", [$perfil, $ini, $fim]) + (int)um('SELECT COALESCE(SUM(valor),0) FROM reservas WHERE perfil_id=? AND data BETWEEN ? AND ?', [$perfil, $ini, $fim]),
        'conferido' => array_map(fn($x) => ['id' => $x['usuario_id'], 'quando' => $x['quando'], 'mudou' => (int)$x['entrou'] !== $t['entrou'] || (int)$x['saiu'] !== $t['saiu']], linhas('SELECT * FROM fechamentos WHERE perfil_id=? AND mes=? ORDER BY quando', [$perfil, $m])), 'dois' => null];
    if ($p = dois_pessoas($perfil)) $r['dois'] = fechamento_dois($perfil, $p, $ini, $fim);
    return $r;
}
function fechamento_totais(int $perfil, string $m): array
{
    return array_map('intval', linha("SELECT COALESCE(SUM(CASE WHEN tipo='receita' AND pago=1 THEN valor END),0) entrou, COALESCE(SUM(CASE WHEN tipo='despesa' AND pago=1 THEN valor END),0) saiu,
        COALESCE(SUM(CASE WHEN tipo='receita' AND pago=0 THEN valor END),0) a_receber, COALESCE(SUM(CASE WHEN tipo='despesa' AND pago=0 THEN valor END),0) a_pagar
        FROM lancamentos WHERE perfil_id=? AND excluido=0 AND ref BETWEEN ? AND ?", [$perfil, "$m-01", date('Y-m-t', strtotime("$m-01"))]));
}
/** Quem pagou o quê, com as categorias que mais pesaram para cada um. */
function fechamento_dois(int $perfil, array $p, string $ini, string $fim): array
{
    $pai = array_map('intval', array_column(linhas('SELECT id, COALESCE(pai_id, id) p FROM categorias WHERE perfil_id=?', [$perfil]), 'p', 'id'));
    $pagou = array_fill_keys(array_column($p, 'id'), 0) + [0 => 0];
    $cats = array_fill_keys(array_keys($pagou), []);
    dois_percorrer($perfil, $ini, $fim, function ($l, $pt, $q) use (&$pagou, &$cats, $pai) {
        if (!$l['pago']) return;
        $v = (int)$l['valor'];
        $pagou[$q] += $v;
        $c = $l['especie'] === 'pagamento' ? -1 : ($pai[$l['categoria_id'] ?? 0] ?? 0);
        $cats[$q][$c] = ($cats[$q][$c] ?? 0) + $v;
    }, 'id, valor, ref, pago, conta_id, cartao_id, pagou_id, pago_por, criado_por, divide, parte_id, parte, categoria_id, especie');
    foreach ($cats as &$c) { arsort($c); $c = array_map(fn($k) => ['id' => $k, 'v' => $c[$k]], array_slice(array_keys(array_filter($c, fn($v) => $v > 0)), 0, 4)); }
    return ['pagou' => $pagou, 'cats' => $cats, 'saldo' => dois_regras($perfil) ? dois_saldo($perfil) : null];
}
function r_fechamento_conferir(array $d, array $u, int $perfil): array
{
    [$m] = mes_limites($d);
    if ($m > date('Y-m')) throw new Aviso('Este mês ainda não chegou.');
    if (!empty($d['desfazer'])) q('DELETE FROM fechamentos WHERE perfil_id=? AND mes=? AND usuario_id=?', [$perfil, $m, $u['id']]);
    else {
        $t = fechamento_totais($perfil, $m);
        q('REPLACE INTO fechamentos (perfil_id, mes, usuario_id, quando, entrou, saiu) VALUES (?, ?, ?, ?, ?, ?)', [$perfil, $m, $u['id'], agora(), $t['entrou'], $t['saiu']]);
        novidade($perfil, (int)$u['id'], 'fecho', "$m|$u[id]");
    }
    return r_fechamento(['mes' => $m], $u, $perfil);
}
/** No começo do mês, lembra na tela inicial do mês que acabou e a pessoa ainda não conferiu. */
function fechamento_lembrar(int $perfil, int $quem): ?string
{
    if ((int)date('j') > 10) return null;
    $m = mes_mais(date('Y-m'), -1);
    return um('SELECT 1 FROM fechamentos WHERE perfil_id=? AND mes=? AND usuario_id=?', [$perfil, $m, $quem]) || !um("SELECT 1 FROM lancamentos WHERE perfil_id=? AND excluido=0 AND ref BETWEEN ? AND ? LIMIT 1", [$perfil, "$m-01", date('Y-m-t', strtotime("$m-01"))]) ? null : $m;
}

/* ---------- lançar numa frase ---------- */
/** O celular entende valor, data e conta; a categoria vem do que a pessoa já usou, do nome dela ou da lista de lugares. */
function r_frase(array $d, array $u, int $perfil): array
{
    $t = txt($d, 'texto', 80);
    $tipo = ($d['tipo'] ?? '') === 'receita' ? 'receita' : 'despesa';
    if (mb_strlen($t) < 2) return ['categoria_id' => null, 'descricao' => null];
    $n = ex_norm($t);
    $vale = [];
    foreach (linhas('SELECT id, nome FROM categorias WHERE perfil_id=? AND arquivada=0 AND tipo=? ORDER BY pai_id IS NULL DESC, id', [$perfil, $tipo]) as $c) $vale[(int)$c['id']] = ex_norm($c['nome']);
    $igual = $parte = null;
    foreach (linhas("SELECT descricao, categoria_id FROM lancamentos WHERE id IN (SELECT MAX(id) FROM lancamentos WHERE perfil_id=? AND excluido=0 AND especie='' AND tipo=? AND categoria_id IS NOT NULL GROUP BY descricao) ORDER BY id DESC LIMIT 600", [$perfil, $tipo]) as $l) {
        if (!isset($vale[(int)$l['categoria_id']])) continue;
        $k = ex_norm($l['descricao']);
        if ($k === $n) { $igual = $l; break; }
        if (!$parte && strlen($k) > 3 && preg_match('/\b' . preg_quote($k, '/') . '\b/', $n)) $parte = $l;
    }
    if ($igual) return ['categoria_id' => (int)$igual['categoria_id'], 'descricao' => $igual['descricao']];
    foreach ($vale as $id => $nome) if ($nome === $n || (strlen($nome) > 3 && preg_match('/\b' . preg_quote($nome, '/') . '\b/', $n))) return ['categoria_id' => $id, 'descricao' => null];
    if ($parte) return ['categoria_id' => (int)$parte['categoria_id'], 'descricao' => null];
    $porNome = array_flip(array_reverse($vale, true));
    foreach (EX_CATEGORIAS[$tipo] as $er => $nomes) if (preg_match($er, $n)) { foreach ($nomes as $x) if (isset($porNome[ex_norm($x)])) return ['categoria_id' => $porNome[ex_norm($x)], 'descricao' => null]; break; }
    return ['categoria_id' => null, 'descricao' => null];
}
