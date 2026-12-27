<?php
declare(strict_types=1);
/*
 * Pessoal no Conjunto: cada lançamento do Pessoal ganha uma cópia no perfil Conjunto.
 * Quem manda é o Pessoal. A cópia só guarda de próprio quem pagou e a divisão do "A dois".
 * Depois de qualquer mudança, espelho_ajustar() compara os dois lados e acerta só a diferença:
 * serve para lançar, editar, pagar, apagar, desfazer, importar extrato e para as fixas que nascem com o tempo.
 */

/* ---------- quais estão ligados ---------- */
function &espelho_guardado(): array { static $c = []; return $c; }
/** Os envios ligados: 'de' = que saem deste perfil; 'para' = que chegam nele. */
function espelhos(string $lado, int $perfil): array
{
    $c = &espelho_guardado();
    return $c[$lado][$perfil] ??= linhas("SELECT e.* FROM espelhos e JOIN perfil_membros a ON a.perfil_id=e.de_perfil AND a.usuario_id=e.usuario_id AND a.ativo=1
        JOIN perfil_membros b ON b.perfil_id=e.para_perfil AND b.usuario_id=e.usuario_id AND b.ativo=1 WHERE e.ligado=1 AND e.{$lado}_perfil=? ORDER BY e.id", [$perfil]);
}
/** Depois de mexer no Pessoal. Um problema aqui não pode derrubar o que a pessoa acabou de salvar. */
function espelho_depois(int $perfil): void
{
    try { foreach (espelhos('de', $perfil) as $e) espelho_ajustar($e['id']); } catch (Throwable $x) { registrar_falha($x); }
}
/** Cópia não muda pelo Conjunto: só no Pessoal de quem lançou. */
function espelho_travar(array $l): void
{
    if (!empty($l['espelho_id'])) throw new Aviso('Este vem do Pessoal' . espelho_nome((int)$l['espelho_id']) . '. Mude por lá.');
}
function espelho_nome(int $id): string
{
    $n = um('SELECT u.nome FROM espelhos e JOIN usuarios u ON u.id=e.usuario_id WHERE e.id=?', [$id]);
    return $n ? ' de ' . explode(' ', trim($n))[0] : '';
}

/* ---------- escolhas da pessoa ---------- */
function espelho_opcoes(?string $json): array
{
    $o = json_decode((string)$json, true) ?: [];
    $n = fn($v) => array_values(array_unique(array_map('intval', is_array($v) ? array_filter($v, 'is_numeric') : [])));
    $contas = [];
    foreach (is_array($o['contas'] ?? null) ? $o['contas'] : [] as $k => $v) if (is_numeric($v)) $contas[(int)$k] = (int)$v;   // 0 = não vai; número = conta do Conjunto
    return ['despesas' => (bool)($o['despesas'] ?? true), 'receitas' => (bool)($o['receitas'] ?? true), 'saldo' => (bool)($o['saldo'] ?? true), 'desde' => fatura_ok($o['desde'] ?? null) ?? '',
        'contas' => $contas, 'sem_cartoes' => $n($o['sem_cartoes'] ?? []), 'fica' => $n($o['fica'] ?? []), 'divide' => ($o['divide'] ?? 'nao') === '' ? '' : 'nao',
        'cats' => array_map('intval', is_array($o['cats'] ?? null) ? $o['cats'] : []), 'series' => is_array($o['series'] ?? null) ? $o['series'] : []];
}
/** Categorias que ficam só no Pessoal, com as subcategorias delas. */
function espelho_fica(int $de, array $o): array
{
    if (!$o['fica']) return [];
    $in = implode(',', $o['fica']);
    return array_column(linhas("SELECT id FROM categorias WHERE perfil_id=? AND (id IN ($in) OR pai_id IN ($in))", [$de]), 'id');
}
/** Quais lançamentos do Pessoal vão. "s" é o lançamento de lá. */
function espelho_onde(int $de, array $o, array $contas, array $cartoes): string
{
    $in = fn(array $x) => $x ? implode(',', array_map('intval', $x)) : '0';
    $c = $in($contas);
    $t = ['0'];
    if ($o['receitas']) $t[] = "s.tipo='receita' AND s.conta_id IN ($c)";
    if ($o['despesas']) array_push($t, "s.tipo='despesa' AND s.cartao_id IS NULL AND s.conta_id IN ($c)", "s.tipo='despesa' AND s.cartao_id IN ({$in($cartoes)})");
    if ($o['receitas'] && $o['despesas']) $t[] = "s.tipo='transferencia' AND s.conta_id IN ($c) AND s.conta_destino_id IN ($c)";
    $fica = espelho_fica($de, $o);
    return "s.perfil_id=$de AND s.excluido=0 AND s.so_pessoal=0 AND s.especie IN ('','pagamento') AND s.ref>='" . ($o['desde'] ?: '2000-01') . "-01' AND ((" . implode(') OR (', $t) . '))'
        . ($fica ? " AND (s.categoria_id IS NULL OR s.categoria_id NOT IN ({$in($fica)}))" : '');
}
function espelho_caso(string $coluna, array $mapa, string $senao = 'NULL'): string
{
    $s = '';
    foreach ($mapa as $k => $v) $s .= ' WHEN ' . (int)$k . ' THEN ' . (int)$v;
    return $s === '' ? $senao : "CASE $coluna$s ELSE $senao END";
}
function conta_saldo(array $c): int
{
    return $c['saldo_inicial'] + (int)um("SELECT COALESCE(SUM(CASE WHEN conta_destino_id=? THEN valor WHEN tipo='receita' THEN valor ELSE -valor END),0) FROM lancamentos
        WHERE (conta_id=? OR conta_destino_id=?) AND excluido=0 AND pago=1", [$c['id'], $c['id'], $c['id']]);
}

/* ---------- acertar os dois lados ---------- */
function espelho_ajustar(int $id): void
{
    static $dentro = false;
    if ($dentro) return;
    $dentro = true;
    try {
        transacao(function () use ($id) {
            // Um de cada vez: dois aparelhos salvando juntos não criam cópia dobrada.
            $e = linha('SELECT * FROM espelhos WHERE id=? AND ligado=1 FOR UPDATE', [$id]);
            if (!$e) return;
            $de = (int)$e['de_perfil'];
            $para = (int)$e['para_perfil'];
            $o = espelho_opcoes($e['opcoes']);
            $desde = ($o['desde'] ?: '2000-01') . '-01';

            // Contas e cartões: cada um do Pessoal aponta para o seu par no Conjunto, criado na primeira vez que faz falta.
            $origem = linhas('SELECT * FROM contas WHERE perfil_id=? ORDER BY ordem, id', [$de]);
            $cartoes = array_filter(linhas('SELECT * FROM cartoes WHERE perfil_id=? ORDER BY ordem, id', [$de]), fn($k) => $o['despesas'] && !in_array($k['id'], $o['sem_cartoes'], true) && ($o['contas'][$k['conta_id']] ?? null) !== 0);
            $usadas = array_flip(array_column(linhas('SELECT conta_id c FROM lancamentos WHERE perfil_id=? AND excluido=0 AND ref>=? UNION SELECT conta_destino_id FROM lancamentos WHERE perfil_id=? AND excluido=0 AND ref>=? AND conta_destino_id IS NOT NULL', [$de, $desde, $de, $desde]), 'c'));
            $comCompra = array_flip(array_column(linhas('SELECT DISTINCT cartao_id c FROM lancamentos WHERE perfil_id=? AND excluido=0 AND ref>=? AND cartao_id IS NOT NULL', [$de, $desde]), 'c'));
            $cartoes = array_filter($cartoes, fn($k) => isset($comCompra[$k['id']]));
            foreach ($cartoes as $k) $usadas[$k['conta_id']] = 1;
            $daqui = array_column(linhas('SELECT id FROM contas WHERE perfil_id=? AND espelho_de IS NULL', [$para]), 'id', 'id');
            $gemeas = array_column(linhas('SELECT * FROM contas WHERE perfil_id=? AND espelho_de IS NOT NULL', [$para]), null, 'espelho_de');
            $mc = $saldos = [];
            foreach ($origem as $c) {
                $vai = $o['contas'][$c['id']] ?? null;
                if ($vai === 0) continue;
                if ($vai && isset($daqui[$vai])) { $mc[$c['id']] = $vai; continue; }
                $g = $gemeas[$c['id']] ?? null;
                $saldo = $o['saldo'] ? conta_saldo($c) : 0;
                if (!$g && !isset($usadas[$c['id']]) && ($c['arquivada'] || !$saldo)) continue;
                $campos = ['nome' => $c['nome'], 'tipo' => $c['tipo'], 'cor' => $c['cor'], 'arquivada' => $c['arquivada'], 'no_total' => $o['saldo'] ? $c['no_total'] : 0];
                if (!$g) $mc[$c['id']] = inserir('contas', $campos + ['perfil_id' => $para, 'espelho_de' => $c['id'], 'dono_id' => $e['usuario_id'], 'criado_em' => agora(), 'ordem' => (int)um('SELECT COALESCE(MAX(ordem),0)+1 FROM contas WHERE perfil_id=?', [$para])]);
                else { $mc[$c['id']] = $g['id']; if (array_diff_assoc(array_map('strval', $campos), array_map('strval', array_intersect_key($g, $campos)))) alterar('contas', $campos, 'id=?', [$g['id']]); }
                $saldos[$mc[$c['id']]] = $saldo;
            }
            $gemeos = array_column(linhas('SELECT * FROM cartoes WHERE perfil_id=? AND espelho_de IS NOT NULL', [$para]), null, 'espelho_de');
            $mk = $contaDoCartao = [];
            foreach ($cartoes as $k) {
                $campos = ['nome' => $k['nome'], 'cor' => $k['cor'], 'limite' => $k['limite'], 'fechamento' => $k['fechamento'], 'vencimento' => $k['vencimento'], 'conta_id' => $mc[$k['conta_id']], 'arquivado' => $k['arquivado']];
                $g = $gemeos[$k['id']] ?? null;
                if (!$g) $mk[$k['id']] = inserir('cartoes', $campos + ['perfil_id' => $para, 'espelho_de' => $k['id'], 'dono_id' => $e['usuario_id'], 'criado_em' => agora(), 'ordem' => (int)um('SELECT COALESCE(MAX(ordem),0)+1 FROM cartoes WHERE perfil_id=?', [$para])]);
                else { $mk[$k['id']] = $g['id']; if (array_diff_assoc(array_map('strval', $campos), array_map('strval', array_intersect_key($g, $campos)))) alterar('cartoes', $campos, 'id=?', [$g['id']]); }
                $contaDoCartao[$k['id']] = $mc[$k['conta_id']];
            }

            $conta = espelho_caso('s.conta_id', $mc, espelho_caso('s.cartao_id', $contaDoCartao));
            $destino = "CASE WHEN s.tipo='transferencia' THEN " . espelho_caso('s.conta_destino_id', $mc) . ' END';
            // Duas contas que viraram uma só: a transferência entre elas não existe no Conjunto.
            $onde = espelho_onde($de, $o, array_keys($mc), array_keys($mk)) . " AND (s.tipo<>'transferencia' OR $conta<>$destino)";

            // Categorias: a mesma pelo nome, ou uma nova igual. A escolha fica guardada, então renomear de um lado não separa.
            $cats = array_filter($o['cats'], fn($v) => (bool)um('SELECT 1 FROM categorias WHERE id=? AND perfil_id=?', [$v, $para]));
            foreach (linhas("SELECT DISTINCT c.id, c.pai_id, c.tipo, c.nome, c.icone, c.cor, p.nome pai, p.icone pai_icone, p.cor pai_cor FROM lancamentos s JOIN categorias c ON c.id=s.categoria_id LEFT JOIN categorias p ON p.id=c.pai_id WHERE $onde") as $c)
                if (!isset($cats[$c['id']])) $cats[$c['id']] = espelho_categoria($para, $c, $cats);
            if ($cats != $o['cats']) espelho_guardar($id, ['cats' => (object)$cats]);

            $cartao = espelho_caso('s.cartao_id', $mk);
            $cat = espelho_caso('s.categoria_id', $cats);
            $iguais = ['tipo' => 's.tipo', 'descricao' => 's.descricao', 'valor' => 's.valor', 'data' => 's.data', 'pago' => 's.pago', 'pago_em' => 's.pago_em', 'ref' => 's.ref', 'conta_id' => $conta, 'conta_destino_id' => $destino,
                'categoria_id' => $cat, 'cartao_id' => $cartao, 'fatura' => 's.fatura', 'especie' => 's.especie', 'numero' => 's.numero', 'obs' => 's.obs', 'pago_por' => 's.pago_por', 'espelho_serie' => 's.serie_id', 'previsto' => 's.previsto'];
            $difere = 'm.excluido=1';
            foreach ($iguais as $k => $v) $difere .= in_array($k, ['descricao', 'obs'], true) ? " OR BINARY m.$k<>BINARY $v" : " OR NOT (m.$k<=>$v)";
            $agora = agora();
            // Saiu do Pessoal (ou deixou de ir): some daqui, mas volta igual se a pessoa desfizer.
            q("UPDATE lancamentos m LEFT JOIN lancamentos s ON s.id=m.espelho_de AND $onde SET m.excluido=1, m.alterado_em='$agora' WHERE m.espelho_id=? AND m.excluido=0 AND s.id IS NULL", [$id]);
            q("UPDATE lancamentos m JOIN lancamentos s ON s.id=m.espelho_de SET " . implode(', ', array_map(fn($k, $v) => "m.$k=$v", array_keys($iguais), $iguais)) . ", m.excluido=0, m.alterado_em='$agora' WHERE m.espelho_id=? AND $onde AND ($difere)", [$id]);
            $div = ['pagou_id' => [], 'divide' => [], 'parte_id' => [], 'parte' => []];
            foreach ($o['series'] as $s => $x) foreach ($div as $k => $_) if (isset($x[$k])) $div[$k][(int)$s] = $k === 'divide' ? $x[$k] : (int)$x[$k];
            $txtDivide = "'{$o['divide']}'";
            if ($div['divide']) $txtDivide = 'CASE s.serie_id' . implode('', array_map(fn($s, $v) => " WHEN $s THEN " . db()->quote((string)$v), array_keys($div['divide']), $div['divide'])) . " ELSE $txtDivide END";
            q('INSERT IGNORE INTO lancamentos (perfil_id, espelho_id, espelho_de, criado_por, criado_em, alterado_em, ' . implode(', ', array_keys($iguais)) . ", divide, pagou_id, parte_id, parte)
                SELECT $para, $id, s.id, s.criado_por, s.criado_em, '$agora', " . implode(', ', $iguais) . ", CASE WHEN mr.id IS NOT NULL THEN mr.divide WHEN s.tipo='despesa' THEN $txtDivide ELSE '' END, " . implode(', ', array_map(fn($k) => "CASE WHEN mr.id IS NOT NULL THEN mr.$k ELSE " . espelho_caso('s.serie_id', $div[$k]) . ' END', ['pagou_id', 'parte_id', 'parte'])) . "
                FROM lancamentos s LEFT JOIN lancamentos m ON m.perfil_id=$para AND m.espelho_de=s.id LEFT JOIN lancamentos mr ON mr.perfil_id=$para AND mr.espelho_de=s.parte_de WHERE m.id IS NULL AND $onde ORDER BY s.id");
            // Pagamento parcial: a cópia da parte aponta para a cópia do lançamento de origem e segue a divisão dela.
            q('UPDATE lancamentos m JOIN lancamentos s ON s.id=m.espelho_de LEFT JOIN lancamentos mr ON mr.perfil_id=m.perfil_id AND mr.espelho_de=s.parte_de SET m.parte_de=mr.id WHERE m.espelho_id=? AND NOT (m.parte_de<=>mr.id)', [$id]);

            // Saldo igual ao do Pessoal, mesmo quando uma parte dos lançamentos não vai.
            foreach ($saldos as $g => $saldo) {
                $c = linha('SELECT * FROM contas WHERE id=?', [$g]);
                $ini = $o['saldo'] ? $saldo - (conta_saldo($c) - $c['saldo_inicial']) : 0;
                if ($ini !== (int)$c['saldo_inicial']) alterar('contas', ['saldo_inicial' => $ini], 'id=?', [$g]);
            }
            espelho_limpar($de, $para, $mc, $mk);
        });
    } finally { $dentro = false; }
}
/** Guarda uma parte das opções sem mexer no resto. */
function espelho_guardar(int $id, array $novo): void
{
    $o = json_decode((string)um('SELECT opcoes FROM espelhos WHERE id=?', [$id]), true) ?: [];
    alterar('espelhos', ['opcoes' => json_encode($novo + $o, JSON_UNESCAPED_UNICODE)], 'id=?', [$id]);
}
function espelho_categoria(int $para, array $c, array &$cats): int
{
    $achar = fn(string $nome, ?int $pai) => um('SELECT id FROM categorias WHERE perfil_id=? AND tipo=? AND nome=? AND ' . ($pai ? 'pai_id=' . $pai : 'pai_id IS NULL') . ' ORDER BY arquivada, id LIMIT 1', [$para, $c['tipo'], $nome]);
    $pai = null;
    if ($c['pai_id']) $pai = $cats[$c['pai_id']] ??= (int)($achar($c['pai'], null) ?? inserir('categorias', ['perfil_id' => $para, 'tipo' => $c['tipo'], 'nome' => $c['pai'], 'icone' => $c['pai_icone'], 'cor' => $c['pai_cor']]));
    // Se lá a principal já está dentro de outra, a cópia fica nela mesma: subcategoria não tem filha.
    if ($pai && um('SELECT pai_id FROM categorias WHERE id=?', [$pai])) return $pai;
    return (int)($achar($c['nome'], $pai) ?? inserir('categorias', ['perfil_id' => $para, 'tipo' => $c['tipo'], 'nome' => $c['nome'], 'icone' => $c['icone'], 'cor' => $c['cor'], 'pai_id' => $pai]));
}
/** Pares que não são mais usados e não têm nenhum lançamento. */
function espelho_limpar(int $de, int $para, array $mc, array $mk): void
{
    $fora = fn(array $m) => $m ? ' AND g.id NOT IN (' . implode(',', array_map('intval', $m)) . ')' : '';
    // De quem é o par: a conta de origem ainda está neste Pessoal, ou já foi apagada de vez.
    q("DELETE g FROM cartoes g LEFT JOIN cartoes o ON o.id=g.espelho_de WHERE g.perfil_id=? AND g.espelho_de IS NOT NULL AND (o.id IS NULL OR o.perfil_id=?){$fora($mk)} AND NOT EXISTS (SELECT 1 FROM lancamentos l WHERE l.cartao_id=g.id AND l.excluido=0)", [$para, $de]);
    q("DELETE g FROM contas g LEFT JOIN contas o ON o.id=g.espelho_de WHERE g.perfil_id=? AND g.espelho_de IS NOT NULL AND (o.id IS NULL OR o.perfil_id=?){$fora($mc)} AND NOT EXISTS (SELECT 1 FROM lancamentos l WHERE (l.conta_id=g.id OR l.conta_destino_id=g.id) AND l.excluido=0)
        AND NOT EXISTS (SELECT 1 FROM cartoes k WHERE k.conta_id=g.id)", [$para, $de]);
}
/** Desliga. Manter: o que já aconteceu vira lançamento comum do Conjunto. Senão, tudo o que foi enviado sai de lá. */
function espelho_tirar(array $e, bool $manter): void
{
    transacao(function () use ($e, $manter) {
        um('SELECT id FROM espelhos WHERE id=? FOR UPDATE', [$e['id']]);
        if ($manter) {
            q('DELETE FROM lancamentos WHERE espelho_id=? AND (excluido=1 OR data>?)', [$e['id'], hoje()]);
            q('UPDATE lancamentos SET espelho_id=NULL, espelho_de=NULL, espelho_serie=NULL WHERE espelho_id=?', [$e['id']]);
        } else q('DELETE FROM lancamentos WHERE espelho_id=?', [$e['id']]);
        espelho_limpar((int)$e['de_perfil'], (int)$e['para_perfil'], [], []);
        foreach (['cartoes', 'contas'] as $t) q("UPDATE `$t` g JOIN `$t` o ON o.id=g.espelho_de SET g.espelho_de=NULL WHERE g.perfil_id=? AND o.perfil_id=?", [$e['para_perfil'], $e['de_perfil']]);
        alterar('espelhos', ['ligado' => 0], 'id=?', [$e['id']]);
        espelho_guardar($e['id'], ['series' => (object)[]]);
    });
    $c = &espelho_guardado();
    $c = [];
}
/** Divisão escolhida para as próximas de uma série que veio do Pessoal. */
function espelho_divisao(int $id, int $serie, array $c): void
{
    $o = espelho_opcoes(um('SELECT opcoes FROM espelhos WHERE id=?', [$id]));
    $o['series'][$serie] = array_filter($c, fn($v) => $v !== null);
    espelho_guardar($id, ['series' => (object)$o['series']]);
}

/* ---------- telas ---------- */
/** O Pessoal da pessoa e o Conjunto em que ela está. */
function espelho_par(array $u): array
{
    $de = um("SELECT p.id FROM perfis p JOIN perfil_membros m ON m.perfil_id=p.id AND m.usuario_id=? AND m.ativo=1 WHERE p.tipo='pessoal' ORDER BY p.id LIMIT 1", [$u['id']]);
    $para = um("SELECT p.id FROM perfis p JOIN perfil_membros m ON m.perfil_id=p.id AND m.usuario_id=? AND m.ativo=1 WHERE p.tipo='conjunto' ORDER BY p.id LIMIT 1", [$u['id']]);
    if (!$de || !$para) throw new Aviso('Precisa do perfil Conjunto. Vincule uma pessoa antes.');
    return [(int)$de, (int)$para];
}
/** Vai com os cadastros do Pessoal, para a folha de lançamento saber o que segue para o Conjunto. */
function espelho_resumo(int $perfil): ?array
{
    if (!$e = espelhos('de', $perfil)[0] ?? null) return null;
    $o = espelho_opcoes($e['opcoes']);
    return ['despesas' => $o['despesas'], 'receitas' => $o['receitas'], 'desde' => $o['desde'], 'sem_contas' => array_keys($o['contas'], 0, true), 'sem_cartoes' => $o['sem_cartoes'], 'fica' => espelho_fica($perfil, $o)];
}
function r_espelho(array $d, array $u): array
{
    [$de, $para] = espelho_par($u);
    $e = linha('SELECT * FROM espelhos WHERE de_perfil=? AND para_perfil=?', [$de, $para]);
    $o = espelho_opcoes($e['opcoes'] ?? null);
    if (!$e) $o['desde'] = date('Y-m');
    unset($o['cats'], $o['series']);
    $contas = linhas('SELECT id, nome, tipo, cor FROM contas WHERE perfil_id=? AND arquivada=0 ORDER BY ordem, id', [$de]);
    $daqui = linhas('SELECT id, nome, tipo, cor, dono_id FROM contas WHERE perfil_id=? AND arquivada=0 AND espelho_de IS NULL ORDER BY ordem, id', [$para]);
    // Na primeira vez, a conta que já existe lá com o mesmo nome e é da pessoa recebe os lançamentos.
    foreach ($e ? [] : $contas as $c) foreach ($daqui as $x) if ((int)$x['dono_id'] === (int)$u['id'] && mb_strtolower($x['nome']) === mb_strtolower($c['nome'])) $o['contas'][$c['id']] = $x['id'];
    return ['ligado' => (bool)($e['ligado'] ?? false), 'opcoes' => ['contas' => (object)$o['contas']] + $o, 'contas' => $contas, 'conjunto' => $daqui,
        'cartoes' => linhas('SELECT id, nome, cor, conta_id FROM cartoes WHERE perfil_id=? AND arquivado=0 ORDER BY ordem, id', [$de]),
        'categorias' => linhas('SELECT id, tipo, nome, icone, cor FROM categorias WHERE perfil_id=? AND pai_id IS NULL AND arquivada=0 ORDER BY tipo, id', [$de]),
        'primeiro' => substr((string)(um('SELECT MIN(ref) FROM lancamentos WHERE perfil_id=? AND excluido=0', [$de]) ?? hoje()), 0, 7), 'divisao' => dois_resumo($para) !== null];
}
/** O que a pessoa já tinha lançado à mão nos dois perfis: mesmo tipo, valor e dia. */
function espelho_repetidos(int $de, int $para, array $o): array
{
    $contas = array_diff(array_column(linhas('SELECT id FROM contas WHERE perfil_id=?', [$de]), 'id'), array_keys($o['contas'], 0, true));
    $cartoes = array_diff(array_column(linhas('SELECT id FROM cartoes WHERE perfil_id=?', [$de]), 'id'), $o['sem_cartoes']);
    $la = [];
    foreach (linhas("SELECT l.tipo, l.valor, l.data, s.repeticao FROM lancamentos l LEFT JOIN series s ON s.id=l.serie_id WHERE l.perfil_id=? AND l.excluido=0 AND l.especie='' AND l.tipo<>'transferencia' AND l.espelho_id IS NULL AND l.ref>=?", [$para, ($o['desde'] ?: '2000-01') . '-01']) as $l) $la["{$l['tipo']}/{$l['valor']}/{$l['data']}"][] = $l['repeticao'] === 'fixa';
    $r = ['ids' => [], 'series' => []];
    foreach (linhas("SELECT s.id, s.tipo, s.valor, s.data, s.serie_id, x.repeticao FROM lancamentos s LEFT JOIN series x ON x.id=s.serie_id WHERE " . espelho_onde($de, $o, $contas, $cartoes) . " AND s.especie='' AND s.tipo<>'transferencia' ORDER BY s.id") as $l) {
        $k = "{$l['tipo']}/{$l['valor']}/{$l['data']}";
        if (empty($la[$k])) continue;
        $fixa = array_pop($la[$k]);
        $r['ids'][] = $l['id'];
        if ($fixa && $l['repeticao'] === 'fixa') $r['series'][$l['serie_id']] = $l['serie_id'];   // fixa dos dois lados: as próximas também seriam dobradas
    }
    return $r;
}
function r_espelho_salvar(array $d, array $u): array
{
    if (assinatura_de($u)['situacao'] === 'vencida') throw new Aviso('Sua assinatura venceu.', tipo: 'assinatura');
    [$de, $para] = espelho_par($u);
    $e = linha('SELECT * FROM espelhos WHERE de_perfil=? AND para_perfil=?', [$de, $para]);
    $antes = espelho_opcoes($e['opcoes'] ?? null);
    $o = espelho_opcoes(json_encode(is_array($d['opcoes'] ?? null) ? $d['opcoes'] : []));
    $daqui = array_column(linhas('SELECT id FROM contas WHERE perfil_id=? AND espelho_de IS NULL', [$para]), 'id');
    foreach ($o['contas'] as $k => $v) if ($v && !in_array($v, $daqui, true)) unset($o['contas'][$k]);
    if (!$o['despesas'] && !$o['receitas']) throw new Aviso('Escolha despesas ou receitas.');
    $o = ['cats' => (object)$antes['cats'], 'series' => (object)$antes['series'], 'contas' => (object)$o['contas']] + $o;
    if (empty($e['ligado'])) {
        $rep = espelho_repetidos($de, $para, ['contas' => (array)$o['contas']] + $o);
        $q = $d['repetidos'] ?? null;
        if ($rep['ids'] && !in_array($q, ['pular', 'enviar'], true)) return ['repetidos' => count($rep['ids'])];
    }
    transacao(function () use (&$e, $de, $para, $u, $o, $antes, $d) {
        $novo = ['ligado' => 1, 'opcoes' => json_encode($o, JSON_UNESCAPED_UNICODE)];
        if (empty($e['ligado']) && ($d['repetidos'] ?? '') === 'pular') {
            $rep = espelho_repetidos($de, $para, ['contas' => (array)$o['contas']] + $o);
            $in = fn(array $x) => implode(',', array_map('intval', $x));
            if ($rep['ids']) q("UPDATE lancamentos SET so_pessoal=1 WHERE perfil_id=? AND id IN ({$in($rep['ids'])})", [$de]);
            if ($rep['series']) { q("UPDATE series SET so_pessoal=1 WHERE perfil_id=? AND id IN ({$in($rep['series'])})", [$de]); q("UPDATE lancamentos SET so_pessoal=1 WHERE perfil_id=? AND serie_id IN ({$in($rep['series'])})", [$de]); }
        }
        if ($e) alterar('espelhos', $novo, 'id=?', [$e['id']]);
        else $e = ['id' => inserir('espelhos', $novo + ['de_perfil' => $de, 'para_perfil' => $para, 'usuario_id' => $u['id'], 'criado_em' => agora()]), 'ligado' => 0];
        // Trocou a divisão padrão: vale também para o que já foi e ninguém mudou à mão.
        if ($e['ligado'] && $antes['divide'] !== $o['divide']) q("UPDATE lancamentos SET divide=? WHERE espelho_id=? AND tipo='despesa' AND divide=? AND pagou_id IS NULL", [$o['divide'], $e['id'], $antes['divide']]);
        $c = &espelho_guardado();
        $c = [];
        espelho_ajustar($e['id']);
    });
    return inicio($u) + ['enviados' => (int)um("SELECT COUNT(*) FROM lancamentos WHERE espelho_id=? AND excluido=0 AND especie=''", [$e['id']])];
}
function r_espelho_desligar(array $d, array $u): array
{
    [$de, $para] = espelho_par($u);
    if ($e = linha('SELECT * FROM espelhos WHERE de_perfil=? AND para_perfil=? AND ligado=1', [$de, $para])) espelho_tirar($e, !empty($d['manter']));
    return inicio($u);
}
/** Tira do Conjunto um lançamento que veio do Pessoal. Só quem lançou. */
function r_espelho_ficar(array $d, array $u, int $perfil): array
{
    $l = lanc_do_perfil($perfil, $d['id'] ?? 0);
    $o = espelho_origem($l, $u);
    $escopo = $o['serie_id'] && in_array($d['escopo'] ?? '', ['proximos', 'todos'], true) ? $d['escopo'] : 'este';
    transacao(function () use ($o, $escopo) {
        alterar('lancamentos', ['so_pessoal' => 1, 'alterado_em' => agora()], 'id=?', [$o['id']]);
        if ($escopo === 'este') return;
        alterar('lancamentos', ['so_pessoal' => 1, 'alterado_em' => agora()], 'serie_id=? AND excluido=0' . ($escopo === 'proximos' ? ' AND numero>=' . (int)$o['numero'] : ''), [$o['serie_id']]);
        alterar('series', ['so_pessoal' => 1], 'id=?', [$o['serie_id']]);
    });
    espelho_ajustar((int)$l['espelho_id']);
    return cadastro($perfil);
}
/** O lançamento do Pessoal que deu origem à cópia, só para o dono dele. */
function espelho_origem(array $l, array $u): array
{
    $o = $l['espelho_id'] ? linha('SELECT s.* FROM lancamentos s JOIN espelhos e ON e.id=? AND e.de_perfil=s.perfil_id AND e.usuario_id=? WHERE s.id=? AND s.excluido=0', [$l['espelho_id'], $u['id'], $l['espelho_de']]) : null;
    if (!$o) espelho_travar($l + ['espelho_id' => 0]);
    return $o ?? throw new Aviso('Este lançamento não existe mais.');
}
