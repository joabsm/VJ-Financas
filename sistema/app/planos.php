<?php
declare(strict_types=1);
/*
 * Orçamentos e objetivos.
 * Orçamento: um valor por categoria que vale do mês em que foi criado em diante; "só este mês" é uma exceção.
 * Objetivo: o dinheiro guardado é a soma das transferências ligadas a ele e das reservas feitas na própria conta.
 */

/* ---------- orçamento ---------- */
/** Valor que vale em cada categoria no mês pedido. */
function orcamentos_valendo(int $perfil, string $mes): array
{
    $sempre = $so = [];
    foreach (linhas('SELECT categoria_id, mes, valor, so_este FROM orcamentos WHERE perfil_id=? AND mes<=? ORDER BY mes', [$perfil, $mes]) as $o) {
        if (!$o['so_este']) $sempre[$o['categoria_id']] = $o['valor'];
        elseif ($o['mes'] === $mes) $so[$o['categoria_id']] = $o['valor'];
    }
    $r = [];
    foreach ($so + $sempre as $id => $v) if ($v > 0) $r[$id] = ['valor' => $v, 'so_este' => isset($so[$id])];
    return $r;
}
/** Gasto do mês por categoria: [pago, total]. A chave 0 é o que está sem categoria. */
function gasto_por_categoria(int $perfil, string $ini, string $fim): array
{
    $r = [];
    foreach (linhas("SELECT COALESCE(categoria_id,0) c, SUM(CASE WHEN pago=1 THEN valor ELSE 0 END) p, SUM(valor) t FROM lancamentos
        WHERE perfil_id=? AND excluido=0 AND especie='' AND tipo='despesa' AND ref BETWEEN ? AND ? GROUP BY COALESCE(categoria_id,0)", [$perfil, $ini, $fim]) as $x) $r[$x['c']] = [(int)$x['p'], (int)$x['t']];
    return $r;
}
function orcamento_mes(int $perfil, string $mes): array
{
    $pai = [];
    foreach (linhas("SELECT id, pai_id FROM categorias WHERE perfil_id=? AND tipo='despesa'", [$perfil]) as $c) $pai[$c['id']] = $c['pai_id'];
    $vale = array_intersect_key(orcamentos_valendo($perfil, $mes), $pai);
    $gasto = gasto_por_categoria($perfil, "$mes-01", date('Y-m-t', (int)strtotime("$mes-01")));
    // A categoria principal soma o que está nas subcategorias.
    $soma = function (int $id) use ($pai, $gasto): array {
        [$p, $t] = $gasto[$id] ?? [0, 0];
        foreach ($pai as $f => $q) if ($q === $id) { $p += $gasto[$f][0] ?? 0; $t += $gasto[$f][1] ?? 0; }
        return [$p, $t];
    };
    $itens = [];
    $tot = ['orcado' => 0, 'pago' => 0, 'total' => 0];
    foreach ($vale as $id => $o) {
        [$p, $t] = $soma($id);
        $itens[] = ['categoria_id' => $id, 'valor' => $o['valor'], 'so_este' => $o['so_este'], 'pago' => $p, 'total' => $t];
        // Subcategoria dentro de uma principal que já tem orçamento não conta duas vezes.
        if ($pai[$id] && isset($vale[$pai[$id]])) continue;
        $tot['orcado'] += $o['valor'];
        $tot['pago'] += $p;
        $tot['total'] += $t;
    }
    $sem = [];
    foreach ($pai as $id => $q) {
        if ($q || isset($vale[$id])) continue;
        [, $t] = $soma($id);
        foreach ($pai as $f => $x) if ($x === $id && isset($vale[$f])) $t -= $gasto[$f][1] ?? 0;
        if ($t > 0) $sem[] = ['categoria_id' => $id, 'total' => $t];
    }
    if (($gasto[0][1] ?? 0) > 0) $sem[] = ['categoria_id' => null, 'total' => $gasto[0][1]];
    usort($itens, fn($a, $b) => $b['total'] / $b['valor'] <=> $a['total'] / $a['valor']);
    usort($sem, fn($a, $b) => $b['total'] <=> $a['total']);
    return ['totais' => $tot, 'itens' => $itens, 'sem' => $sem];
}
/** Média por categoria nos 3 meses fechados antes do pedido, contando só os que têm despesa. */
function orcamento_medias(int $perfil, string $mes): array
{
    $ate = min($mes, date('Y-m'));
    $ini = mes_mais($ate, -3) . '-01';
    $fim = date('Y-m-t', (int)strtotime(mes_mais($ate, -1) . '-01'));
    $n = max(1, (int)um("SELECT COUNT(DISTINCT LEFT(ref,7)) FROM lancamentos WHERE perfil_id=? AND excluido=0 AND especie='' AND tipo='despesa' AND ref BETWEEN ? AND ?", [$perfil, $ini, $fim]));
    $g = gasto_por_categoria($perfil, $ini, $fim);
    $r = [];
    foreach (linhas("SELECT id, pai_id FROM categorias WHERE perfil_id=? AND tipo='despesa'", [$perfil]) as $c) {
        $v = $g[$c['id']][1] ?? 0;
        if (!$v) continue;
        $r[$c['id']] = ($r[$c['id']] ?? 0) + $v;
        if ($c['pai_id']) $r[$c['pai_id']] = ($r[$c['pai_id']] ?? 0) + $v;
    }
    return array_filter(array_map(fn($v) => (int)round($v / $n), $r), fn($v) => $v > 0);
}
function r_orcamentos(array $d, array $u, int $perfil): array
{
    [$m, , $fim] = mes_limites($d);
    series_garantir($perfil, $fim);
    return ['mes' => $m] + orcamento_mes($perfil, $m) + ['medias' => (object)orcamento_medias($perfil, $m)];
}
function orcamento_categoria(array $d, int $perfil): int
{
    return um("SELECT id FROM categorias WHERE id=? AND perfil_id=? AND tipo='despesa'", [numero($d, 'categoria_id'), $perfil]) ?? throw new Aviso('Escolha a categoria.', 'categoria_id');
}
function r_orcamento_salvar(array $d, array $u, int $perfil): array
{
    $cat = orcamento_categoria($d, $perfil);
    $mes = fatura_ok($d['mes'] ?? null) ?? throw new Aviso('Mês inválido.');
    $valor = numero($d, 'valor');
    if ($valor <= 0) throw new Aviso('Informe o valor.', 'valor');
    if ($valor > 99_999_999_999) throw new Aviso('Valor alto demais.', 'valor');
    orcamento_gravar($perfil, $cat, $mes, $valor, !empty($d['so_este']));
    return cadastro($perfil);
}
/** Vários de uma vez, valendo do mês em diante. */
function r_orcamentos_montar(array $d, array $u, int $perfil): array
{
    $mes = fatura_ok($d['mes'] ?? null) ?? throw new Aviso('Mês inválido.');
    $itens = $d['itens'] ?? null;
    if (!is_array($itens) || !$itens || count($itens) > 200) throw new Aviso('Informe pelo menos um valor.');
    $certos = [];
    foreach ($itens as $i) {
        if (!is_array($i)) throw new Aviso('Pedido inválido.');
        $valor = numero($i, 'valor');
        if ($valor <= 0) throw new Aviso('Informe o valor.');
        if ($valor > 99_999_999_999) throw new Aviso('Valor alto demais.');
        $certos[orcamento_categoria($i, $perfil)] = $valor;
    }
    transacao(function () use ($certos, $perfil, $mes) { foreach ($certos as $cat => $valor) orcamento_gravar($perfil, $cat, $mes, $valor, false); });
    return cadastro($perfil);
}
function r_orcamento_apagar(array $d, array $u, int $perfil): array
{
    orcamento_gravar($perfil, orcamento_categoria($d, $perfil), fatura_ok($d['mes'] ?? null) ?? throw new Aviso('Mês inválido.'), 0, !empty($d['so_este']));
    return cadastro($perfil);
}
/** Zero quer dizer "sem orçamento" daquele mês em diante, ou só naquele mês. */
function orcamento_gravar(int $perfil, int $cat, string $mes, int $valor, bool $soEste): void
{
    transacao(function () use ($perfil, $cat, $mes, $valor, $soEste) {
        q('DELETE FROM orcamentos WHERE perfil_id=? AND categoria_id=? AND ' . ($soEste ? 'so_este=1 AND mes=?' : '((so_este=0 AND mes>=?) OR (so_este=1 AND mes=?))'), $soEste ? [$perfil, $cat, $mes] : [$perfil, $cat, $mes, $mes]);
        inserir('orcamentos', ['perfil_id' => $perfil, 'categoria_id' => $cat, 'mes' => $mes, 'so_este' => (int)$soEste, 'valor' => $valor]);
    });
}
/** Depois de lançar: avisa se a categoria (ou a principal dela) chegou a 80% do orçamento. */
function orcamento_alerta(int $perfil, ?int $cat, string $mes): ?array
{
    if (!$cat) return null;
    $pai = um('SELECT pai_id FROM categorias WHERE id=?', [$cat]);
    $pior = null;
    foreach (orcamento_mes($perfil, $mes)['itens'] as $o) {
        if ($o['categoria_id'] !== $cat && $o['categoria_id'] !== $pai) continue;
        $pct = (int)floor($o['total'] * 100 / $o['valor']);
        if ($pct >= 80 && (!$pior || $pct > $pior['pct'])) $pior = ['categoria_id' => $o['categoria_id'], 'pct' => $pct, 'passou' => max(0, $o['total'] - $o['valor'])];
    }
    return $pior;
}

/* ---------- objetivos ---------- */
function objetivo_do_perfil(int $perfil, mixed $id): array
{
    return linha('SELECT * FROM objetivos WHERE id=? AND perfil_id=?', [(int)$id, $perfil]) ?? throw new Aviso('Este objetivo não existe mais.');
}
const GUARDADO = "(COALESCE((SELECT SUM(r.valor) FROM reservas r WHERE r.objetivo_id=o.id),0) +
    COALESCE((SELECT SUM(l.valor*l.objetivo_sinal) FROM lancamentos l WHERE l.objetivo_id=o.id AND l.excluido=0 AND l.pago=1 AND l.tipo='transferencia'),0))";
function objetivo_guardado(int $id): int { return (int)um('SELECT ' . GUARDADO . ' FROM objetivos o WHERE o.id=?', [$id]); }
function objetivos_de(int $perfil): array
{
    return array_map(fn($o) => ['id' => $o['id'], 'nome' => $o['nome'], 'icone' => $o['icone'], 'cor' => $o['cor'], 'valor' => $o['valor'], 'prazo' => $o['prazo'], 'conta_id' => $o['conta_id'],
        'arquivado' => (bool)$o['arquivado'], 'guardado' => (int)$o['guardado'], 'todo_mes' => (int)$o['todo_mes']],
        linhas('SELECT o.*, ' . GUARDADO . " guardado, COALESCE((SELECT SUM(s.valor) FROM series s WHERE s.objetivo_id=o.id AND s.proxima IS NOT NULL),0) todo_mes
            FROM objetivos o WHERE o.perfil_id=? ORDER BY o.arquivado, o.id", [$perfil]));
}
function r_objetivo_salvar(array $d, array $u, int $perfil): array
{
    $o = ['nome' => txt($d, 'nome', 60, true, 'Nome'), 'icone' => icone_ok($d['icone'] ?? null, 'target'), 'cor' => cor_ok($d['cor'] ?? null), 'valor' => numero($d, 'valor'),
        'prazo' => !empty($d['prazo']) ? data_ok($d['prazo'], 'prazo') : null, 'conta_id' => conta_do_perfil($perfil, $d['conta_id'] ?? 0)['id']];
    if ($o['valor'] <= 0) throw new Aviso('Informe o valor.', 'valor');
    if ($o['valor'] > 99_999_999_999) throw new Aviso('Valor alto demais.', 'valor');
    if (!empty($d['id'])) {
        alterar('objetivos', $o, 'id=?', [objetivo_do_perfil($perfil, $d['id'])['id']]);
        return cadastro($perfil);
    }
    $ja = max(0, min(99_999_999_999, numero($d, 'inicial')));
    $id = transacao(function () use ($o, $ja, $u, $perfil) {
        $id = inserir('objetivos', $o + ['perfil_id' => $perfil, 'criado_por' => $u['id'], 'criado_em' => agora()]);
        if ($ja) reservar($perfil, $id, $ja, hoje(), $u);
        return $id;
    });
    return cadastro($perfil) + ['id' => $id];
}
function reservar(int $perfil, int $objetivo, int $valor, string $data, array $u): void
{
    inserir('reservas', ['perfil_id' => $perfil, 'objetivo_id' => $objetivo, 'valor' => $valor, 'data' => $data, 'criado_por' => $u['id'], 'criado_em' => agora()]);
}
/** Guardar ou retirar. Se o dinheiro muda de conta, vira transferência; se já está na conta do objetivo, só reserva. */
function r_objetivo_mover(array $d, array $u, int $perfil): array
{
    $o = objetivo_do_perfil($perfil, $d['id'] ?? 0);
    $tirar = ($d['sentido'] ?? '') === 'retirar';
    $valor = numero($d, 'valor');
    $conta = conta_do_perfil($perfil, $d['conta_id'] ?? 0)['id'];
    $data = data_ok($d['data'] ?? '');
    $antes = objetivo_guardado($o['id']);
    if ($valor <= 0) throw new Aviso('Informe o valor.', 'valor');
    if ($valor > 99_999_999_999) throw new Aviso('Valor alto demais.', 'valor');
    if ($data > hoje()) throw new Aviso('Use a data de hoje ou anterior.', 'data');
    if ($tirar && $valor > $antes) throw new Aviso('Passa do que está guardado.', 'valor');
    if ($conta === $o['conta_id']) reservar($perfil, $o['id'], $tirar ? -$valor : $valor, $data, $u);
    else lanc_salvar(['tipo' => 'transferencia', 'valor' => $valor, 'descricao' => $o['nome'], 'data' => $data, 'pago' => true, 'conta_id' => $tirar ? $o['conta_id'] : $conta, 'conta_destino_id' => $tirar ? $conta : $o['conta_id'],
        'repeticao' => !$tirar && !empty($d['todo_mes']) ? 'fixa' : 'unica', 'frequencia' => 'mensal'], $u, $perfil, ['objetivo_id' => $o['id'], 'objetivo_sinal' => $tirar ? -1 : 1]);
    return cadastro($perfil) + ['concluiu' => !$tirar && $antes < $o['valor'] && $antes + $valor >= $o['valor']];
}
function r_objetivo(array $d, array $u, int $perfil): array
{
    $o = objetivo_do_perfil($perfil, $d['id'] ?? 0);
    $l = [...linhas("SELECT 'r' tipo, id, valor, data, criado_por, NULL conta_id, criado_em FROM reservas WHERE objetivo_id=?", [$o['id']]),
        ...linhas("SELECT 'l' tipo, id, valor*objetivo_sinal valor, ref data, criado_por, CASE WHEN objetivo_sinal<0 THEN conta_destino_id ELSE conta_id END conta_id, criado_em
            FROM lancamentos WHERE objetivo_id=? AND excluido=0 AND pago=1 AND tipo='transferencia'", [$o['id']])];
    usort($l, fn($a, $b) => [$b['data'], $b['criado_em']] <=> [$a['data'], $a['criado_em']]);
    foreach ($l as &$x) $x['valor'] = (int)$x['valor'];
    return ['lista' => array_slice($l, 0, 200), 'series' => linhas('SELECT id, valor, proxima, conta_id FROM series WHERE objetivo_id=? AND proxima IS NOT NULL ORDER BY id', [$o['id']])];
}
function r_objetivo_mov_apagar(array $d, array $u, int $perfil): array
{
    $o = objetivo_do_perfil($perfil, $d['id'] ?? 0);
    $mov = numero($d, 'mov');
    $valor = ($d['tipo'] ?? '') === 'r' ? um('SELECT valor FROM reservas WHERE id=? AND objetivo_id=?', [$mov, $o['id']])
        : um('SELECT valor*objetivo_sinal FROM lancamentos WHERE id=? AND objetivo_id=? AND excluido=0', [$mov, $o['id']]);
    if ($valor === null) throw new Aviso('Este registro não existe mais.');
    if (objetivo_guardado($o['id']) - (int)$valor < 0) throw new Aviso('Apague antes a retirada que usou este valor.');
    if (($d['tipo'] ?? '') === 'r') q('DELETE FROM reservas WHERE id=?', [$mov]);
    else alterar('lancamentos', ['excluido' => 1, 'alterado_em' => agora()], 'id=?', [$mov]);
    return cadastro($perfil);
}
/** Para de guardar todo mês: o que já foi guardado fica. */
function objetivo_parar(int $id): void
{
    q('UPDATE lancamentos SET excluido=1 WHERE pago=0 AND serie_id IN (SELECT id FROM series WHERE objetivo_id=?)', [$id]);
    alterar('series', ['proxima' => null], 'objetivo_id=?', [$id]);
}
function r_objetivo_parar(array $d, array $u, int $perfil): array
{
    objetivo_parar(objetivo_do_perfil($perfil, $d['id'] ?? 0)['id']);
    return cadastro($perfil);
}
function r_objetivo_arquivar(array $d, array $u, int $perfil): array
{
    $o = objetivo_do_perfil($perfil, $d['id'] ?? 0);
    $sim = !empty($d['arquivar']);
    if ($sim) objetivo_parar($o['id']);
    alterar('objetivos', ['arquivado' => (int)$sim], 'id=?', [$o['id']]);
    return cadastro($perfil);
}
/** As transferências continuam nas contas; só perdem a ligação com o objetivo. */
function r_objetivo_apagar(array $d, array $u, int $perfil): array
{
    $o = objetivo_do_perfil($perfil, $d['id'] ?? 0);
    transacao(function () use ($o) {
        objetivo_parar($o['id']);
        q('DELETE FROM reservas WHERE objetivo_id=?', [$o['id']]);
        alterar('lancamentos', ['objetivo_id' => null], 'objetivo_id=?', [$o['id']]);
        alterar('series', ['objetivo_id' => null], 'objetivo_id=?', [$o['id']]);
        q('DELETE FROM objetivos WHERE id=?', [$o['id']]);
    });
    return cadastro($perfil);
}
