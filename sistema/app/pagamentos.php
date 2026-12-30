<?php
declare(strict_types=1);
/*
 * Pagar, receber e o que muda na hora de confirmar.
 *
 * previsto     quanto o lançamento devia custar, quando o valor final ficou diferente. NULL = igual ao valor.
 * valor_antes  valor que estava antes da confirmação; volta se a pessoa desfizer.
 * parte_de     pagamento parcial: aponta para o lançamento que continua pendente com o que falta.
 *
 * O parcial não cria um terceiro estado: a parte paga é um lançamento pago e o que falta continua no lançamento
 * de origem. Assim saldo, fatura, orçamento, relatório e "A dois" seguem somando do mesmo jeito.
 */

/** Soma dos pagamentos parciais já separados deste lançamento. */
function partes_soma(int $id): int { return (int)um('SELECT COALESCE(SUM(valor),0) FROM lancamentos WHERE parte_de=? AND excluido=0', [$id]); }

/** O que gravar em "previsto" quando o valor passa a ser $valor. */
function previsto_novo(array $l, int $valor, string $escopo = 'este'): array
{
    // Devolução no cartão e correção de todos: não é reajuste.
    if ($l['valor'] < 0 || $valor < 0 || $escopo === 'todos') return ['previsto' => null];
    $partes = $l['parte_de'] ? 0 : partes_soma((int)$l['id']);
    $plano = $l['previsto'] ?? $l['valor'] + $partes;
    return ['previsto' => $plano === $valor + $partes ? null : $plano];
}
/** Próximas da série com o valor novo. O que já foi pago fica como está. */
function serie_reajustar(array $l, int $valor): void
{
    alterar('lancamentos', ['valor' => $valor, 'previsto' => null, 'alterado_em' => agora()], 'serie_id=? AND excluido=0 AND pago=0 AND numero>?', [$l['serie_id'], $l['numero']]);
    alterar('series', ['valor' => $valor], 'id=?', [$l['serie_id']]);
}
/** O lançamento de onde a parte saiu, se ele ainda espera o resto. */
function parte_origem(array $l): ?array
{
    return $l['parte_de'] ? linha('SELECT * FROM lancamentos WHERE id=? AND excluido=0 AND pago=0', [$l['parte_de']]) : null;
}
/** Mudou o valor de uma parte paga: o que falta acompanha, para o total continuar o mesmo. */
function parte_acertar(array $l, int $valor): void
{
    if (!$l['pago'] || $valor === $l['valor'] || !($o = parte_origem($l))) return;
    $falta = $o['valor'] + $l['valor'] - $valor;
    if ($falta <= 0) throw new Aviso('Isso passa do que falta. Desfaça este pagamento e confirme de novo.', 'valor');
    alterar('lancamentos', ['valor' => $falta, 'alterado_em' => agora()], 'id=?', [$o['id']]);
}

function r_lancamento_pagar(array $d, array $u, int $perfil): array
{
    $l = lanc_do_perfil($perfil, $d['id'] ?? 0);
    acerto_travar($l);
    if ($l['espelho_id']) {   // o dono marca pelo Conjunto e vale no Pessoal
        $o = espelho_origem($l, $u);
        $r = r_lancamento_pagar(['id' => $o['id']] + $d, $u, $o['perfil_id']);
        espelho_ajustar((int)$l['espelho_id']);
        return cadastro($perfil) + ['alerta' => $r['alerta'] ?? null];
    }
    if ($l['cartao_id']) throw new Aviso('Compra no cartão é paga pela fatura.');
    if (empty($d['pago'])) { lanc_voltar($l); return cadastro($perfil); }

    $valor = isset($d['valor']) ? valor_ok(numero($d, 'valor')) : $l['valor'];
    $parcial = !empty($d['parcial']);
    if ($l['pago'] && ($parcial || $valor !== $l['valor'])) throw new Aviso('Este já foi marcado. Abra de novo para conferir.');
    if ($parcial && $valor >= $l['valor']) throw new Aviso('No parcial, o valor precisa ser menor que o total.', 'valor');
    $pg = pagamento(['pago' => true, 'pago_em' => $d['pago_em'] ?? hoje()], $l['data']) + ['pago_por' => $u['id'], 'alterado_em' => agora()];
    transacao(function () use ($l, $d, $u, $valor, $parcial, $pg) {
        if ($parcial) {
            $copia = array_intersect_key($l, array_flip(['perfil_id', 'tipo', 'descricao', 'conta_id', 'conta_destino_id', 'categoria_id', 'objetivo_id', 'objetivo_sinal', 'data', 'pagou_id', 'divide', 'parte_id', 'parte', 'so_pessoal']));
            inserir('lancamentos', $pg + $copia + ['valor' => $valor, 'parte_de' => $l['parte_de'] ?? $l['id'], 'criado_por' => $u['id'], 'criado_em' => agora()]);
            $resto = !empty($d['resto_em']) ? data_ok($d['resto_em'], 'resto_em') : $l['data'];
            alterar('lancamentos', ['valor' => $l['valor'] - $valor, 'data' => $resto, 'ref' => $resto, 'alterado_em' => agora()], 'id=?', [$l['id']]);
            return;
        }
        alterar('lancamentos', $pg + ($valor === $l['valor'] ? [] : ['valor' => $valor, 'valor_antes' => $l['valor']] + previsto_novo($l, $valor)), 'id=?', [$l['id']]);
        if ($valor !== $l['valor'] && $l['serie_id'] && ($d['escopo'] ?? '') === 'proximos') serie_reajustar($l, $valor);
    });
    $alerta = null;
    if ($valor > $l['valor'] && $l['tipo'] === 'despesa' && $l['categoria_id']) {
        $mes = substr($pg['ref'], 0, 7);
        novidade_orcamento($perfil, (int)$u['id'], $alerta = orcamento_alerta($perfil, (int)$l['categoria_id'], $mes), $mes);
    }
    return cadastro($perfil) + ['alerta' => $alerta];
}
/** Volta para pendente. A parte paga volta a somar no que falta; o valor mudado na confirmação volta ao que era. */
function lanc_voltar(array $l): void
{
    transacao(function () use ($l) {
        if ($l['pago'] && ($o = parte_origem($l))) {
            alterar('lancamentos', ['valor' => $o['valor'] + ($l['valor_antes'] ?? $l['valor']), 'alterado_em' => agora()], 'id=?', [$o['id']]);
            foreach (['comprovantes', 'importados'] as $t) alterar($t, ['lancamento_id' => $o['id']], 'lancamento_id=?', [$l['id']]);
            q('DELETE FROM lancamentos WHERE id=?', [$l['id']]);
            return;
        }
        $volta = $l['valor_antes'] === null ? [] : ['valor' => $l['valor_antes'], 'valor_antes' => null] + previsto_novo($l, $l['valor_antes']);
        alterar('lancamentos', pagamento(['pago' => false], $l['data']) + ['pago_por' => null, 'alterado_em' => agora()] + $volta, 'id=?', [$l['id']]);
    });
}

/* ---------- ver um lançamento ---------- */
function r_lancamento(array $d, array $u, int $perfil): array
{
    $l = linha(LANC_SELECT . ' AND l.id=?', [$perfil, numero($d, 'id')]) ?? throw new Aviso('Este lançamento não existe mais.');
    $raiz = $l['parte_de'] ?: $l['id'];
    if ($l['parte_de'] || $l['parcial']) $l['partes'] = linhas('SELECT id, valor, pago, pago_em, data, parte_de FROM lancamentos WHERE perfil_id=? AND excluido=0 AND (id=? OR parte_de=?) ORDER BY pago DESC, COALESCE(pago_em, data), id', [$perfil, $raiz, $raiz]);
    if ($l['repeticao'] === 'fixa') $l['valores'] = serie_valores($perfil, $l);
    if ($l['tipo'] === 'despesa') $l['consumo'] = consumo_do_lancamento($perfil, $l['id']);
    return ['lancamento' => $l];
}
/** As últimas 12 vezes de uma conta fixa, até esta, com os pagamentos parciais somados. */
function serie_valores(int $perfil, array $l): array
{
    $s = (int)um('SELECT COALESCE(serie_id, espelho_serie) FROM lancamentos WHERE id=?', [$l['id']]);
    if (!$s) return [];
    return array_reverse(linhas('SELECT l.id, l.data, l.pago, CAST(l.valor + COALESCE((SELECT SUM(p.valor) FROM lancamentos p WHERE p.parte_de=l.id AND p.excluido=0),0) AS SIGNED) AS valor
        FROM lancamentos l WHERE l.perfil_id=? AND l.excluido=0 AND (l.serie_id=? OR l.espelho_serie=?) AND l.numero<=? ORDER BY l.numero DESC LIMIT 12', [$perfil, $s, $s, $l['numero']]));
}

/* ---------- previsto x realizado ---------- */
/** Quanto estava previsto, quanto saiu de fato, o que falta e o que ficou mais caro ou mais barato. */
function realizado(int $perfil, string $de, string $ate): array
{
    $partes = 'LEFT JOIN (SELECT parte_de, SUM(valor) v FROM lancamentos WHERE perfil_id=? AND excluido=0 AND parte_de IS NOT NULL GROUP BY parte_de) p ON p.parte_de=l.id';
    $plano = 'CASE WHEN l.previsto IS NULL THEN l.valor ELSE l.previsto - COALESCE(p.v,0) END';
    $onde = "l.perfil_id=? AND l.excluido=0 AND l.especie='' AND l.tipo<>'transferencia' AND l.ref BETWEEN ? AND ?";
    $r = [];
    foreach (['despesa', 'receita'] as $t) $r[$t] = ['previsto' => 0, 'feito' => 0, 'falta' => 0, 'subiu' => 0, 'baixou' => 0];
    foreach (linhas("SELECT l.tipo, SUM($plano) previsto, SUM(CASE WHEN l.pago=1 THEN l.valor ELSE 0 END) feito, SUM(CASE WHEN l.pago=0 THEN l.valor ELSE 0 END) falta,
            SUM(GREATEST(l.valor - ($plano), 0)) subiu, SUM(GREATEST(($plano) - l.valor, 0)) baixou FROM lancamentos l $partes WHERE $onde GROUP BY l.tipo", [$perfil, $perfil, $de, $ate]) as $x)
        $r[$x['tipo']] = array_map('intval', array_diff_key($x, ['tipo' => 1]));
    $ids = array_column(linhas("SELECT l.id, l.valor - ($plano) dif FROM lancamentos l $partes WHERE $onde AND l.previsto IS NOT NULL HAVING dif<>0 ORDER BY ABS(dif) DESC, l.id DESC LIMIT 100", [$perfil, $perfil, $de, $ate]), 'dif', 'id');
    $mudou = [];
    if ($ids) {
        foreach (linhas(LANC_SELECT . ' AND l.id IN (' . implode(',', array_map('intval', array_keys($ids))) . ')', [$perfil]) as $l) $mudou[$l['id']] = $l + ['dif' => (int)$ids[$l['id']]];
        $mudou = array_values(array_filter(array_map(fn($i) => $mudou[$i] ?? null, array_keys($ids))));
    }
    return $r + ['mudou' => $mudou, 'fixas' => realizado_fixas($perfil, $de, $ate)];
}
/** Contas fixas que mudaram de valor: a última vez no período contra a primeira dele ou, se só houve uma, contra a anterior. */
function realizado_fixas(int $perfil, string $de, string $ate): array
{
    $vezes = [];
    foreach (linhas("SELECT s.id s, l.id, l.data, l.ref, l.tipo, l.descricao, l.categoria_id, l.valor + COALESCE(p.v,0) valor
        FROM lancamentos l JOIN series s ON s.id=COALESCE(l.serie_id, l.espelho_serie) AND s.repeticao='fixa'
        LEFT JOIN (SELECT parte_de, SUM(valor) v FROM lancamentos WHERE perfil_id=? AND excluido=0 AND parte_de IS NOT NULL GROUP BY parte_de) p ON p.parte_de=l.id
        WHERE l.perfil_id=? AND l.excluido=0 AND l.tipo<>'transferencia' AND l.data BETWEEN ? AND ? ORDER BY s.id, l.data, l.id", [$perfil, $perfil, date('Y-m-d', (int)strtotime("$de -13 months")), $ate]) as $x) $vezes[$x['s']][] = $x;
    $r = [];
    foreach ($vezes as $l) {
        $fim = end($l);
        if ($fim['data'] < $de) continue;
        $dentro = array_values(array_filter($l, fn($x) => $x['data'] >= $de));
        $ini = count($dentro) > 1 ? $dentro[0] : ($l[count($l) - 2] ?? null);
        if (!$ini || (int)$ini['valor'] === (int)$fim['valor']) continue;
        $r[] = ['id' => $fim['id'], 'tipo' => $fim['tipo'], 'descricao' => $fim['descricao'], 'categoria_id' => $fim['categoria_id'], 'antes' => (int)$ini['valor'], 'antes_em' => $ini['data'], 'valor' => (int)$fim['valor'], 'em' => $fim['data']];
    }
    usort($r, fn($a, $b) => abs($b['valor'] - $b['antes']) <=> abs($a['valor'] - $a['antes']));
    return array_slice($r, 0, 60);
}

/* ---------- pendentes ao abrir ---------- */
/** O que vence hoje ou já venceu, em todos os perfis, menos o que a pessoa mandou lembrar depois ou não mostrar. */
function r_pendentes(array $d, array $u): array
{
    if (!lembretes_config($u)['abrir']) return ['itens' => []];
    $fora = array_flip(array_column(linhas('SELECT chave FROM pendentes_ocultos WHERE usuario_id=? AND (ate IS NULL OR ate>?)', [$u['id'], agora()]), 'chave'));
    $r = [];
    foreach (perfis_de((int)$u['id']) as $p) {
        series_garantir($p['id'], hoje());
        $cats = array_column(linhas('SELECT id, icone, cor FROM categorias WHERE perfil_id=?', [$p['id']]), null, 'id');
        $contas = null;
        foreach (linhas(LANC_SELECT . " AND l.pago=0 AND l.espelho_id IS NULL AND l.cartao_id IS NULL AND l.tipo IN ('despesa','receita') AND l.ref<=? ORDER BY l.ref DESC, l.id LIMIT 60", [$p['id'], hoje()]) as $l) {
            if (isset($fora['l' . $l['id']])) continue;
            $contas ??= array_column(cadastro($p['id'])['contas'], null, 'id');
            $c = $contas[$l['conta_id']] ?? null;
            $r[] = ['chave' => 'l' . $l['id'], 'p' => $p['id'], 'perfil' => $p['tipo'] === 'conjunto' ? $p['nome'] : '', 'd' => $l['ref'], 'l' => $l, 'disco' => [$cats[$l['categoria_id']]['icone'] ?? 'tag', $cats[$l['categoria_id']]['cor'] ?? '#7A8699'],
                'conta' => $c ? array_intersect_key($c, ['id' => 1, 'nome' => 1, 'tipo' => 1, 'cor' => 1, 'saldo' => 1, 'espelho' => 1]) : null];
        }
        foreach (linhas('SELECT l.cartao_id, l.fatura, k.nome, k.cor, k.fechamento, k.vencimento, SUM(l.valor) v FROM lancamentos l JOIN cartoes k ON k.id=l.cartao_id
            WHERE l.perfil_id=? AND l.excluido=0 AND l.pago=0 AND l.espelho_id IS NULL AND l.fatura<=? GROUP BY l.cartao_id, l.fatura, k.nome, k.cor, k.fechamento, k.vencimento HAVING v>0', [$p['id'], date('Y-m')]) as $f) {
            $em = fatura_vence($f, $f['fatura']);
            $chave = 'f' . $f['cartao_id'] . '/' . $f['fatura'];
            if ($em > hoje() || isset($fora[$chave])) continue;
            $r[] = ['chave' => $chave, 'p' => $p['id'], 'perfil' => $p['tipo'] === 'conjunto' ? $p['nome'] : '', 'd' => $em, 'nome' => 'Fatura ' . $f['nome'], 'valor' => (int)$f['v'], 'disco' => ['credit-card', $f['cor']]];
        }
    }
    // O de hoje primeiro; depois os atrasados, do mais recente para o mais antigo.
    usort($r, fn($a, $b) => $b['d'] <=> $a['d']);
    return ['itens' => array_slice($r, 0, 30), 'mais' => max(0, count($r) - 30)];
}
/** Lembrar depois (daqui a 3 horas), não mostrar mais ou voltar a mostrar. */
function r_pendentes_ocultar(array $d, array $u): array
{
    $chaves = array_slice(array_filter(is_array($d['chaves'] ?? null) ? $d['chaves'] : [], fn($c) => is_string($c) && preg_match('#^(l\d{1,10}|f\d{1,10}/\d{4}-\d\d)$#', $c)), 0, 60);
    $como = $d['como'] ?? '';
    foreach ($chaves as $c) {
        if ($como === 'voltar') q('DELETE FROM pendentes_ocultos WHERE usuario_id=? AND chave=?', [$u['id'], $c]);
        else q('REPLACE INTO pendentes_ocultos (usuario_id, chave, ate) VALUES (?,?,?)', [$u['id'], $c, $como === 'nunca' ? null : date('Y-m-d H:i:s', time() + 3 * 3600)]);
    }
    q('DELETE FROM pendentes_ocultos WHERE usuario_id=? AND ate IS NOT NULL AND ate<?', [$u['id'], date('Y-m-d H:i:s', time() - 86400)]);
    return [];
}

/* ---------- histórico de versões ---------- */
/** O que é da Administração aparece só no Sobre dela, e o resto só no do aplicativo. */
function historico(bool $adm): array
{
    $marca = 'Administração: ';
    $r = [];
    foreach (json_decode((string)@file_get_contents(__DIR__ . '/historico.json'), true) ?: [] as $v) {
        $i = array_filter($v['itens'], fn($t) => str_starts_with($t, $marca) === $adm);
        if ($adm) $i = array_map(fn($t) => mb_strtoupper(mb_substr($t, mb_strlen($marca), 1)) . mb_substr($t, mb_strlen($marca) + 1), $i);
        if ($i) $r[] = ['versao' => $v['versao'], 'data' => $v['data'], 'itens' => array_values($i)];
    }
    return ['lista' => $r, 'versao' => versao_info()['versao']];
}
function r_historico(array $d, array $u): array { return historico(false); }
