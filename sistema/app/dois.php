<?php
declare(strict_types=1);
/*
 * A dois: quem pagou, quanto cabe a cada um e quanto falta acertar.
 * O saldo é sempre refeito a partir das despesas pagas e dos acertos: corrigir uma despesa antiga corrige o saldo.
 * Nas contas, "a" é a pessoa de menor número e "b" a outra. Crédito positivo = b deve para a.
 */

/** As duas pessoas do perfil Conjunto, ou null quando não há dupla. */
function dois_pessoas(int $perfil): ?array
{
    static $c = [];
    if (array_key_exists($perfil, $c)) return $c[$perfil];
    $l = linhas("SELECT u.id, u.nome, u.cor, u.foto FROM perfis p JOIN perfil_membros m ON m.perfil_id=p.id AND m.ativo=1 JOIN usuarios u ON u.id=m.usuario_id WHERE p.id=? AND p.tipo='conjunto' ORDER BY u.id", [$perfil]);
    return $c[$perfil] = count($l) === 2 ? $l : null;
}
function dois_exigir(int $perfil): array { return dois_pessoas($perfil) ?? throw new Aviso('Só no perfil Conjunto, com duas pessoas.'); }

/* ---------- regra: cada uma vale do mês dela em diante ---------- */
function dois_regras(int $perfil): array
{
    $l = [];
    foreach (linhas('SELECT mes, modo, dados FROM divisoes WHERE perfil_id=? ORDER BY mes', [$perfil]) as $r) $l[$r['mes']] = ['mes' => $r['mes'], 'modo' => $r['modo']] + (json_decode($r['dados'], true) ?: []);
    return $l;
}
/** A regra do mês. Antes da primeira, vale a primeira. */
function dois_regra(array $regras, string $mes): ?array
{
    $r = null;
    foreach ($regras as $m => $x) if ($r === null || $m <= $mes) $r = $x;
    return $r;
}
/** Parte de "a", de 0 a 1. Sem renda informada, meio a meio. */
function dois_fracao(?array $r, int $a, int $b, ?string $modo = null): float
{
    $modo ??= $r['modo'] ?? 'meio';
    if ($modo === 'pct') return max(0, min(10000, (int)($r['pct'][$a] ?? 5000))) / 10000;
    if ($modo !== 'renda') return .5;
    $x = (int)($r['renda'][$a] ?? 0);
    $s = $x + (int)($r['renda'][$b] ?? 0);
    return $s > 0 ? $x / $s : .5;
}
/** Quanto do valor cabe a "a" e a "b", ou null quando não divide. A soma é sempre o valor. */
function dois_partes(array $l, ?array $r, int $a, int $b): ?array
{
    if ($l['divide'] === 'nao') return null;
    $f = match ($l['divide']) {
        'meio' => .5,
        'renda' => dois_fracao($r, $a, $b, 'renda'),
        'pct' => (int)$l['parte_id'] === $a ? $l['parte'] / 10000 : 1 - $l['parte'] / 10000,
        default => dois_fracao($r, $a, $b),
    };
    $v = (int)$l['valor'];
    $x = (int)round(abs($v) * $f) * ($v < 0 ? -1 : 1);
    return [$x, $v - $x];
}
/** Quem pagou: o que foi escolhido, o dono da conta, o dono do cartão, quem marcou como pago ou quem lançou. 0 = dinheiro dos dois. */
function dois_pagador(array $l, array $contas, array $cartoes, int $a, int $b): int
{
    $p = (int)($l['pagou_id'] ?? $contas[$l['conta_id']] ?? ($l['cartao_id'] ? $cartoes[$l['cartao_id']] ?? null : null) ?? $l['pago_por'] ?? $l['criado_por']);
    return $p === $a || $p === $b ? $p : 0;
}
function dois_donos(int $perfil): array
{
    return [array_column(linhas('SELECT id, dono_id FROM contas WHERE perfil_id=?', [$perfil]), 'dono_id', 'id'), array_column(linhas('SELECT id, dono_id FROM cartoes WHERE perfil_id=?', [$perfil]), 'dono_id', 'id')];
}
/** De quem é a conta ou o cartão: null = de quem usar, 0 = dos dois. */
function dono_ler(array $d, int $perfil): array
{
    if (!array_key_exists('dono', $d) || !($p = dois_pessoas($perfil))) return [];
    $v = (string)$d['dono'];
    return ['dono_id' => $v === '' ? null : (in_array((int)$v, [0, ...array_column($p, 'id')], true) ? (int)$v : null)];
}
/** Campos da divisão que vêm com um lançamento. Vazio quando a tela não mandou. */
function dois_campos(array $d, int $perfil): array
{
    if (!array_key_exists('divide', $d) || !($p = dois_pessoas($perfil))) return [];
    $ids = array_column($p, 'id');
    $q = $d['pagou'] ?? null;
    $div = in_array($d['divide'], ['', 'meio', 'renda', 'pct', 'nao'], true) ? $d['divide'] : '';
    $de = numero($d, 'parte_id');
    if ($div === 'pct' && !in_array($de, $ids, true)) throw new Aviso('Escolha a divisão.', 'divide');
    return ['pagou_id' => $q === null || $q === '' ? null : (in_array((int)$q, [0, ...$ids], true) ? (int)$q : null), 'divide' => $div,
        'parte_id' => $div === 'pct' ? $de : null, 'parte' => $div === 'pct' ? max(0, min(10000, numero($d, 'parte'))) : null];
}
/** Vai com os cadastros, para a folha de lançamento mostrar a divisão de hoje. */
function dois_resumo(int $perfil): ?array
{
    if (!$p = dois_pessoas($perfil)) return null;
    $r = dois_regra(dois_regras($perfil), date('Y-m'));
    if (!$r) return null;
    [$a, $b] = array_column($p, 'id');
    return ['modo' => $r['modo'], 'parte' => dois_fracao($r, $a, $b), 'renda' => (int)($r['renda'][$a] ?? 0) + (int)($r['renda'][$b] ?? 0) > 0 ? dois_fracao($r, $a, $b, 'renda') : null];
}

/* ---------- saldo ---------- */
function dois_desde(int $perfil): string { return (string)um('SELECT acerto_desde FROM perfis WHERE id=?', [$perfil]); }
/** Percorre as despesas da data de início até $fim, chamando $f(linha, partes, pagador, crédito de "a"). */
function dois_percorrer(int $perfil, string $de, string $fim, callable $f, string $colunas = 'id, valor, ref, pago, conta_id, cartao_id, pagou_id, pago_por, criado_por, divide, parte_id, parte'): void
{
    [$a, $b] = array_column(dois_exigir($perfil), 'id');
    $regras = dois_regras($perfil);
    [$contas, $cartoes] = dois_donos($perfil);
    $mes = $r = null;
    foreach (linhas("SELECT $colunas FROM lancamentos WHERE perfil_id=? AND excluido=0 AND tipo='despesa' AND ref BETWEEN ? AND ? ORDER BY ref, id", [$perfil, $de, $fim]) as $l) {
        if ($mes !== substr($l['ref'], 0, 7)) $r = dois_regra($regras, $mes = substr($l['ref'], 0, 7));
        $p = dois_partes($l, $r, $a, $b);
        $q = dois_pagador($l, $contas, $cartoes, $a, $b);
        $f($l, $p, $q, !$p || !$q ? 0 : ($q === $a ? $p[1] : -$p[0]));
    }
}
/** Só os acertos do período contado. */
function dois_acertos(int $perfil): array { return linhas('SELECT id, de_id, para_id, valor, data, lancamento_id FROM acertos WHERE perfil_id=? AND data>=? ORDER BY data DESC, id DESC', [$perfil, dois_desde($perfil) . '-01']); }
/** O lançamento que nasceu de um acerto só muda por lá. */
function acerto_travar(array $l): void { if ($l['especie'] === 'acerto') throw new Aviso('Este é um acerto. Mude em A dois.'); }
/** Quanto falta acertar agora. */
function dois_saldo(int $perfil): int
{
    [$a] = array_column(dois_exigir($perfil), 'id');
    $s = 0;
    dois_percorrer($perfil, dois_desde($perfil) . '-01', '2100-12-31', function ($l, $p, $q, $c) use (&$s) { if ($l['pago']) $s += $c; });
    foreach (dois_acertos($perfil) as $x) $s += $x['de_id'] === $a ? $x['valor'] : -$x['valor'];
    return $s;
}
function r_dois(array $d, array $u, int $perfil): array
{
    $p = dois_exigir($perfil);
    [$a, $b] = array_column($p, 'id');
    [$m, $ini, $fim] = mes_limites($d);
    $regras = dois_regras($perfil);
    $r = dois_regra($regras, $m);
    if (!$r) return ['mes' => $m, 'pessoas' => $p, 'regra' => null];
    series_garantir($perfil, $fim);
    $desde = dois_desde($perfil) ?: array_key_first($regras);
    $antes = $doMes = $agora = $pendente = $junto = $fora = 0;
    $pagou = $parte = [$a => 0, $b => 0];
    $calc = [];
    dois_percorrer($perfil, "$desde-01", max($fim, hoje()), function ($l, $pt, $q, $c) use (&$antes, &$doMes, &$agora, &$pendente, &$junto, &$fora, &$pagou, &$parte, &$calc, $ini, $fim, $a, $b) {
        $v = (int)$l['valor'];
        if ($l['pago']) $agora += $c;
        if ($l['ref'] > $fim) return;
        if (!$l['pago']) { $pendente += $c; if ($l['ref'] < $ini) return; }
        elseif ($l['ref'] < $ini) { $antes += $c; return; }
        $calc[$l['id']] = ['pagador' => $q, 'a' => $pt[0] ?? null, 'b' => $pt[1] ?? null];
        if (!$l['pago']) return;
        $doMes += $c;
        if (!$pt) { $fora += $v; return; }
        if (!$q) { $junto += $v; return; }
        $pagou[$q] += $v;
        $parte[$a] += $pt[0];
        $parte[$b] += $pt[1];
    });
    $lista = $m < $desde ? [] : linhas(LANC_SELECT . " AND l.tipo='despesa' AND l.ref BETWEEN ? AND ? ORDER BY l.ref DESC, l.id DESC", [$perfil, $ini, $fim]);
    $ac = dois_acertos($perfil);
    $aAntes = $aMes = $aTudo = 0;
    foreach ($ac as $x) {
        $v = $x['de_id'] === $a ? $x['valor'] : -$x['valor'];
        $aTudo += $v;
        if ($x['data'] < $ini) $aAntes += $v; elseif ($x['data'] <= $fim) $aMes += $v;
    }
    return ['mes' => $m, 'pessoas' => $p, 'desde' => $desde, 'regra' => $r + ['parte' => dois_fracao($r, $a, $b), 'renda_parte' => dois_fracao($r, $a, $b, 'renda')],
        'regras' => array_map(fn($x) => ['mes' => $x['mes'], 'modo' => $x['modo'], 'parte' => dois_fracao($x, $a, $b)], array_values(array_reverse($regras))),
        'pagou' => $pagou, 'parte' => $parte, 'junto' => $junto, 'fora' => $fora, 'antes' => $antes + $aAntes, 'do_mes' => $doMes, 'acertos_mes' => $aMes, 'saldo' => $antes + $aAntes + $doMes + $aMes, 'agora' => $agora + $aTudo,
        'pendente' => $pendente, 'lista' => array_map(fn($l) => $l + $calc[$l['id']], $lista), 'acertos' => array_slice($ac, 0, 60)];
}

/* ---------- mudar ---------- */
function mes_ok(mixed $v, string $padrao): string { return is_string($v) && preg_match('/^20\d\d-(0[1-9]|1[0-2])$/', $v) ? $v : $padrao; }
function r_dois_regra(array $d, array $u, int $perfil): array
{
    [$a, $b] = array_column(dois_exigir($perfil), 'id');
    $modo = in_array($d['modo'] ?? '', ['renda', 'meio', 'pct'], true) ? $d['modo'] : 'renda';
    $novo = !dois_regras($perfil);
    $renda = [];
    foreach ([$a, $b] as $i) $renda[$i] = max(0, min(99_999_999_999, (int)($d['renda'][$i] ?? 0)));
    if ($modo === 'renda' && !array_sum($renda)) throw new Aviso('Informe a renda de cada um.', "renda_$a");
    $pa = max(0, min(10000, (int)($d['pct'] ?? 5000)));
    $desde = mes_ok($d['desde'] ?? null, dois_desde($perfil) ?: date('Y-m'));
    $mes = $novo ? $desde : mes_ok($d['mes'] ?? null, date('Y-m'));
    transacao(function () use ($perfil, $mes, $modo, $renda, $pa, $a, $b, $desde) {
        q('REPLACE INTO divisoes (perfil_id, mes, modo, dados) VALUES (?, ?, ?, ?)', [$perfil, $mes, $modo, json_encode(['renda' => $renda, 'pct' => [$a => $pa, $b => 10000 - $pa]])]);
        alterar('perfis', ['acerto_desde' => $desde], 'id=?', [$perfil]);
    });
    return cadastro($perfil);
}
/** Tira uma mudança de regra: o período volta para a anterior. */
function r_dois_regra_apagar(array $d, array $u, int $perfil): array
{
    dois_exigir($perfil);
    if (count(dois_regras($perfil)) < 2) throw new Aviso('É a única divisão. Mude em vez de apagar.');
    q('DELETE FROM divisoes WHERE perfil_id=? AND mes=?', [$perfil, mes_ok($d['mes'] ?? null, '')]);
    return cadastro($perfil);
}
/** Troca quem pagou e a divisão de uma despesa, sem mexer no resto. */
function r_dois_item(array $d, array $u, int $perfil): array
{
    dois_exigir($perfil);
    $l = lanc_do_perfil($perfil, $d['id'] ?? 0);
    if ($l['tipo'] !== 'despesa') throw new Aviso('Só despesa entra na divisão.');
    $c = dois_campos($d + ['divide' => ''], $perfil);
    $coluna = $l['espelho_serie'] ? 'espelho_serie' : 'serie_id';   // veio do Pessoal: a série é de lá, a divisão é daqui
    $escopo = $l[$coluna] && in_array($d['escopo'] ?? '', ['proximos', 'todos'], true) ? $d['escopo'] : 'este';
    transacao(function () use ($l, $c, $escopo, $coluna, $perfil) {
        alterar('lancamentos', $c + ['alterado_em' => agora()], 'id=?', [$l['id']]);
        if ($escopo === 'este') return;
        $onde = "perfil_id=$perfil AND $coluna=? AND excluido=0 AND id<>?" . ($escopo === 'proximos' ? ' AND numero>' . (int)$l['numero'] : '');
        // Quem já pagou, pagou: nas outras pagas muda só a divisão.
        alterar('lancamentos', $c + ['alterado_em' => agora()], "$onde AND pago=0", [$l[$coluna], $l['id']]);
        alterar('lancamentos', array_diff_key($c, ['pagou_id' => 1]) + ['alterado_em' => agora()], "$onde AND pago=1", [$l[$coluna], $l['id']]);
        if ($l['espelho_serie']) espelho_divisao((int)$l['espelho_id'], (int)$l['espelho_serie'], $c);
        else alterar('series', $c, 'id=?', [$l['serie_id']]);
    });
    return cadastro($perfil);
}
function r_dois_acertar(array $d, array $u, int $perfil): array
{
    $p = array_column(dois_exigir($perfil), null, 'id');
    [$a, $b] = array_keys($p);
    if (!dois_regras($perfil)) throw new Aviso('Escolha antes a divisão.');
    $valor = numero($d, 'valor');
    $data = data_ok($d['data'] ?? '');
    if ($valor <= 0) throw new Aviso('Informe o valor.', 'valor');
    if ($data > hoje()) throw new Aviso('Use a data de hoje ou anterior.', 'data');
    if ($data < dois_desde($perfil) . '-01') throw new Aviso('A divisão começa depois desta data.', 'data');
    transacao(function () use ($perfil, $p, $a, $b, $valor, $data, $d, $u) {
        um('SELECT id FROM perfis WHERE id=? FOR UPDATE', [$perfil]);   // dois toques ao mesmo tempo não acertam duas vezes
        $s = dois_saldo($perfil);
        if (!$s) throw new Aviso('Não há nada para acertar.');
        if ($valor > abs($s)) throw new Aviso('Passa do que falta acertar.', 'valor');
        [$de, $para] = $s > 0 ? [$b, $a] : [$a, $b];
        $lanc = null;
        if (!empty($d['mover'])) {
            $c1 = conta_do_perfil($perfil, $d['conta_de'] ?? 0, 'conta_de')['id'];
            $c2 = conta_do_perfil($perfil, $d['conta_para'] ?? 0, 'conta_para')['id'];
            if ($c1 === $c2) throw new Aviso('Escolha contas diferentes.', 'conta_para');
            $lanc = inserir('lancamentos', ['perfil_id' => $perfil, 'tipo' => 'transferencia', 'especie' => 'acerto', 'descricao' => 'Acerto: ' . explode(' ', $p[$de]['nome'])[0] . ' e ' . explode(' ', $p[$para]['nome'])[0], 'valor' => $valor, 'data' => $data, 'pago' => 1, 'pago_em' => $data, 'ref' => $data,
                'conta_id' => $c1, 'conta_destino_id' => $c2, 'pago_por' => $u['id'], 'criado_por' => $u['id'], 'criado_em' => agora(), 'alterado_em' => agora()]);
        }
        $x = inserir('acertos', ['perfil_id' => $perfil, 'de_id' => $de, 'para_id' => $para, 'valor' => $valor, 'data' => $data, 'lancamento_id' => $lanc, 'criado_por' => $u['id'], 'criado_em' => agora()]);
        novidade($perfil, (int)$u['id'], 'acerto', (string)$x, ['v' => $valor]);
    });
    return cadastro($perfil);
}
function r_dois_acerto_apagar(array $d, array $u, int $perfil): array
{
    transacao(function () use ($d, $perfil) {
        $x = linha('SELECT * FROM acertos WHERE id=? AND perfil_id=? FOR UPDATE', [numero($d, 'id'), $perfil]) ?? throw new Aviso('Este acerto não existe mais.');
        if ($x['lancamento_id']) alterar('lancamentos', ['excluido' => 1, 'alterado_em' => agora()], 'id=? AND perfil_id=?', [$x['lancamento_id'], $perfil]);
        q('DELETE FROM acertos WHERE id=?', [$x['id']]);
    });
    return cadastro($perfil);
}
