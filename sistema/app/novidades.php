<?php
declare(strict_types=1);
/*
 * O que a outra pessoa precisa saber: lançou, importou, acertou, conferiu o mês ou passou do orçamento.
 * Quem lança só deixa anotado; o envio roda depois, em segundo plano, e junta o que veio em sequência.
 */
const NOVIDADE_VALE = 86400;

/** Anota, se houver alguém para saber. A mesma chave no mesmo perfil entra uma vez só. */
function novidade(int $perfil, int $quem, string $tipo, string $chave, array $dados = []): void
{
    try {
        if (!dois_pessoas($perfil) && !($tipo === 'lanc' && espelhos('de', $perfil))) return;
        q('INSERT IGNORE INTO novidades (perfil_id, usuario_id, tipo, chave, dados, quando) VALUES (?, ?, ?, ?, ?, ?)', [$perfil, $quem, $tipo, mb_substr($chave, 0, 40), json_encode($dados, JSON_UNESCAPED_UNICODE), agora()]);
    } catch (Throwable $e) { registrar_falha($e); }   // aviso não pode derrubar o que a pessoa salvou
}
function novidades_enviar(): void
{
    if (!function_exists('curl_exec')) return;
    q('DELETE FROM novidades WHERE feito=1 AND quando < ? AND tipo<>?', [date('Y-m-d H:i:s', time() - 7 * 86400), 'orc']);
    q('DELETE FROM novidades WHERE quando < ?', [date('Y-m-d H:i:s', time() - 100 * 86400)]);
    $grupos = [];
    foreach (linhas('SELECT * FROM novidades WHERE feito=0 AND quando > ? ORDER BY id LIMIT 200', [date('Y-m-d H:i:s', time() - NOVIDADE_VALE)]) as $n) {
        // Quem marca é quem envia: dois pedidos juntos não mandam duas vezes.
        if (q('UPDATE novidades SET feito=1 WHERE id=? AND feito=0', [$n['id']])->rowCount() !== 1) continue;
        $n['dados'] = json_decode($n['dados'], true) ?: [];
        $perfil = (int)$n['perfil_id'];
        if ($n['tipo'] === 'lanc') {
            // Lançou no Pessoal: só conta o que foi para o Conjunto, e vale a cópia de lá.
            $l = dois_pessoas($perfil) ? linha('SELECT * FROM lancamentos WHERE id=? AND excluido=0', [(int)$n['chave']]) : linha('SELECT * FROM lancamentos WHERE espelho_de=? AND excluido=0', [(int)$n['chave']]);
            if (!$l) continue;
            $n['lanc'] = $l;
            $perfil = (int)$l['perfil_id'];
        }
        $grupos["$perfil|$n[usuario_id]|" . (in_array($n['tipo'], ['lanc', 'import'], true) ? $n['tipo'] : $n['id'])][] = $n;
    }
    foreach ($grupos as $k => $ns) {
        [$perfil, $quem] = array_map('intval', explode('|', $k));
        $pessoas = array_column(dois_pessoas($perfil) ?? [], null, 'id');
        if (!isset($pessoas[$quem])) continue;
        foreach (array_keys($pessoas) as $para) {
            if ($para === $quem) continue;
            $u = linha("SELECT * FROM usuarios WHERE id=? AND situacao='ativo'", [$para]);
            $c = $u ? lembretes_config($u) : null;
            if (!$c || !$c[$ns[0]['tipo'] === 'orc' ? 'orcamento' : 'outra']) continue;
            $msg = novidade_texto($ns, explode(' ', trim($pessoas[$quem]['nome']))[0], $c['valores'], $perfil);
            if ($msg) aviso_mandar($para, $msg + ['tag' => 'vj-n' . end($ns)['id'], 'p' => $perfil], NOVIDADE_VALE);
        }
    }
}
function novidade_texto(array $ns, string $nome, bool $valores, int $perfil): ?array
{
    $n = $ns[0];
    $din = fn(int $v) => 'R$ ' . number_format(abs($v) / 100, 2, ',', '.');
    if ($n['tipo'] === 'lanc') {
        if (count($ns) > 1) {
            $nomes = array_values(array_unique(array_map(fn($x) => $x['lanc']['descricao'], $ns)));
            $texto = implode(', ', array_slice($nomes, 0, 3)) . (count($nomes) > 3 ? ' e mais ' . (count($nomes) - 3) : '');
            return ['titulo' => "$nome lançou " . count($ns) . ' itens', 'texto' => $texto, 'id' => 'm'];
        }
        $l = $n['lanc'];
        $onde = um($l['cartao_id'] ? 'SELECT nome FROM cartoes WHERE id=?' : 'SELECT nome FROM contas WHERE id=?', [$l['cartao_id'] ?: $l['conta_id']]);
        $x = $n['dados']['parcelas'] ?? 0;
        return ['titulo' => "$nome lançou: $l[descricao]", 'texto' => implode(', ', array_filter([$valores ? ($x > 1 ? "{$x}x de " : '') . $din((int)$l['valor']) : '', ['receita' => 'receita', 'transferencia' => 'transferência'][$l['tipo']] ?? '', $onde])), 'id' => 'l' . $l['id']];
    }
    if ($n['tipo'] === 'import') { $q = array_sum(array_map(fn($x) => (int)($x['dados']['n'] ?? 0), $ns)); return $q ? ['titulo' => "$nome importou o extrato", 'texto' => $q > 1 ? "$q lançamentos novos" : '1 lançamento novo', 'id' => 'm'] : null; }
    if ($n['tipo'] === 'acerto') return ['titulo' => "$nome registrou um acerto", 'texto' => $valores ? $din((int)($n['dados']['v'] ?? 0)) : 'A dois', 'id' => 'd'];
    if ($n['tipo'] === 'fecho') return ['titulo' => "$nome conferiu " . mes_nome($n['chave']), 'texto' => 'Fechamento do mês', 'id' => 'c' . substr($n['chave'], 0, 7)];
    if ($n['tipo'] === 'orc') {
        $c = um('SELECT nome FROM categorias WHERE id=?', [(int)($n['dados']['c'] ?? 0)]);
        $r = (int)($n['dados']['resta'] ?? 0);
        return $c ? ['titulo' => $r < 0 ? "Orçamento de $c passou" : "Orçamento de $c está acabando", 'texto' => $valores ? ($r < 0 ? 'Passou ' : 'Resta ') . $din($r) : 'Orçamentos', 'id' => 'o'] : null;
    }
    return null;
}
function mes_nome(string $m): string { return ['', 'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][(int)substr($m, 5, 2)] ?? $m; }
function r_avisos_novos(array $d, array $u): array { novidades_enviar(); return []; }
/** Passou de 80% ou de 100% agora: uma vez por mês em cada nível. */
function novidade_orcamento(int $perfil, int $quem, ?array $alerta, string $mes): void
{
    if (!$alerta || !dois_pessoas($perfil)) return;
    $o = current(array_filter(orcamento_mes($perfil, $mes)['itens'], fn($i) => $i['categoria_id'] === $alerta['categoria_id']));
    if ($o) novidade($perfil, $quem, 'orc', "$mes|$o[categoria_id]|" . ($o['total'] > $o['valor'] ? 100 : 80), ['c' => $o['categoria_id'], 'resta' => $o['valor'] - $o['total']]);
}
