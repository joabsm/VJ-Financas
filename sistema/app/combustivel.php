<?php
declare(strict_types=1);
/* Combustível: quilometragem, abastecimentos e quanto o veículo faz por litro. Litros em mililitros (GNV em milésimos de m³), preço do litro em milésimos de real.
   Uma linha sem litros é só uma anotação da quilometragem. */
const VEICULOS_MAX = 8;
const ABASTECIMENTOS_MAX = 4000;
/** O que cada veículo aceita. */
const COMB_USA = ['flex' => ['gasolina', 'aditivada', 'etanol'], 'gasolina' => ['gasolina', 'aditivada'], 'etanol' => ['etanol'], 'diesel' => ['diesel'], 'gnv' => ['gnv', 'gasolina', 'etanol']];
const COMB_TIPOS = ['gasolina', 'aditivada', 'etanol', 'diesel', 'gnv'];
const VEICULO_TIPOS = ['carro', 'moto', 'outro'];

function veiculo_do_perfil(int $perfil, mixed $id): array
{
    return linha('SELECT * FROM veiculos WHERE id=? AND perfil_id=?', [(int)$id, $perfil]) ?? throw new Aviso('Este veículo não existe mais.');
}
function comb_linhas(int $veiculo): array
{
    return linhas('SELECT id, data, km, litros, total, preco, combustivel, cheio, pulou, posto, obs, lancamento_id, criado_por FROM abastecimentos WHERE veiculo_id=? ORDER BY data, km IS NULL, km, id', [$veiculo]);
}
/** Rendimento igual para gasolina comum e aditivada. */
function comb_classe(string $c): string { return $c === 'aditivada' ? 'gasolina' : $c; }

/** De um tanque cheio até o próximo: o que coube no fim é o que foi gasto no caminho. Quem usa dois combustíveis tem mistura no tanque,
    e o rendimento e o custo são do que estava dentro, não do que entrou depois. $agora recebe o que está no tanque hoje. */
function comb_trechos(array $v, array $ls, ?string &$agora = null): array
{
    $gas = $v['usa'] === 'gnv';
    $cabe = $v['tanque'] ?: max([1, ...array_column($ls, 'litros')]);
    $r = [];
    $ini = null; $et = null; $vale = 0.0; $lit = 0; $vales = []; $suja = $parcial = false; $min = $max = 0.0;
    $nome = fn(float $a, float $b, string $c) => $gas ? 'gnv' : (in_array($c, ['gasolina', 'etanol'], true) ? ($a >= .8 ? 'etanol' : ($b <= .2 ? 'gasolina' : 'mistura')) : $c);
    foreach ($ls as $l) {
        if (!$l['litros']) continue;
        $c = comb_classe($l['combustivel']);
        if ($gas && $c !== 'gnv') { $suja = true; continue; }   // rodou um tanto no líquido: este trecho não mede o gás
        if ($l['pulou']) $ini = null;
        if ($ini) $lit += $l['litros'];
        $fim = $l['cheio'] && $l['km'] !== null;
        if ($fim && $ini && $l['km'] > $ini['km'] && $lit > 0 && !$suja) {
            $km = $l['km'] - $ini['km'];
            $r[] = ['ini' => $ini['id'], 'id' => $l['id'], 'de' => $ini['data'], 'data' => $l['data'], 'km' => $km, 'litros' => $lit, 'custo' => (int)round($lit * array_sum($vales) / count($vales) / 10000), 'kml' => round($km * 1000 / $lit, 2), 'comb' => $nome($min, $max, $c), 'posto' => $parcial || $ini['litros'] < $cabe * .5 ? '' : $ini['posto']];
        }
        $e = $c === 'etanol' ? 1.0 : 0.0;
        $dentro = $l['cheio'] ? max(0, $cabe - $l['litros']) : max(0, min($cabe - $l['litros'], $cabe * .3));
        $zero = $et === null || $l['pulou'];
        $vale = $zero ? $l['preco'] : ($vale * $dentro + $l['preco'] * $l['litros']) / ($dentro + $l['litros']);   // preço médio do que está no tanque
        $et = $zero ? $e : ($et * $dentro + $e * $l['litros']) / ($dentro + $l['litros']);
        if ($fim) { $ini = $l; $lit = 0; $vales = [$vale]; $suja = $parcial = false; $min = $max = $et; }
        else { $parcial = true; $vales[] = $vale; $min = min($min, $et); $max = max($max, $et); }
        $agora = $nome($et, $et, $c);
    }
    return $r;
}
/** Média dos últimos trechos, ponderada pelos litros. */
function comb_media(array $ts, ?string $comb = null, int $n = 6): ?array
{
    $ts = array_slice(array_values(array_filter($ts, fn($t) => $comb === null || $t['comb'] === $comb)), -$n);
    if (!$ts) return null;
    $km = array_sum(array_column($ts, 'km')); $l = array_sum(array_column($ts, 'litros')); $c = array_sum(array_column($ts, 'custo'));
    return ['kml' => round($km * 1000 / $l, 2), 'por_km' => round($c / $km, 2), 'n' => count($ts), 'aprox' => false];
}
/** Quem nunca completa o tanque: a conta da ponta a ponta erra pouco quando são vários abastecimentos. */
function comb_estimada(array $v, array $ls): ?array
{
    $a = array_values(array_filter($ls, fn($l) => $l['litros'] > 0));
    foreach ($a as $i => $l) if ($l['pulou']) $corte = $i;
    $a = array_slice($a, $corte ?? 0);
    if ($v['usa'] === 'gnv' && array_filter($a, fn($l) => $l['combustivel'] !== 'gnv')) return null;
    while ($a && $a[0]['km'] === null) array_shift($a);
    while ($a && end($a)['km'] === null) array_pop($a);
    if (count($a) < 3) return null;
    $a = array_slice($a, -12);
    while ($a[0]['km'] === null) array_shift($a);
    $km = end($a)['km'] - $a[0]['km']; $m = array_slice($a, 0, -1); $l = array_sum(array_column($m, 'litros'));
    return $km > 0 && count($m) > 1 ? ['kml' => round($km * 1000 / $l, 2), 'por_km' => round(array_sum(array_column($m, 'total')) / $km, 2), 'n' => count($m), 'aprox' => true] : null;
}
/** Quilometragem ao longo do tempo: um ponto por dia, ao meio-dia. */
function comb_pontos(array $ls): array
{
    $p = [];
    foreach ($ls as $l) if ($l['km'] !== null) $p[$l['data']] = max($p[$l['data']] ?? 0, $l['km']);
    return array_map(fn($d, $k) => [strtotime("$d 12:00"), $k], array_keys($p), $p);
}
function comb_em(array $ps, int $t): float
{
    if ($t <= $ps[0][0]) return $ps[0][1];
    foreach ($ps as $i => [$x, $k]) if ($x >= $t) return $ps[$i - 1][1] + ($k - $ps[$i - 1][1]) * ($t - $ps[$i - 1][0]) / ($x - $ps[$i - 1][0]);
    return end($ps)[1];
}
/** Quilômetros por dia nos últimos dois meses. */
function comb_ritmo(array $ps): ?float
{
    if (count($ps) < 2) return null;
    $f = end($ps); $de = max($ps[0][0], $f[0] - 60 * 86400);
    $dias = ($f[0] - $de) / 86400;
    return $dias < 2.5 ? null : ($f[1] - comb_em($ps, $de)) / $dias;
}
/** Mês a mês, do primeiro registro até agora: gasto, litros, quilômetros e rendimento dos tanques fechados no mês. */
function comb_meses(array $ls, array $ps, array $ts): array
{
    if (!$ls) return [];
    $r = [];
    $atual = substr(hoje(), 0, 7);
    for ($m = max(substr($ls[0]['data'], 0, 7), date('Y-m', strtotime("$atual-01 -35 months"))); $m <= $atual; $m = date('Y-m', strtotime("$m-01 +1 month"))) {
        $a = strtotime("$m-01"); $b = strtotime("$m-01 +1 month");
        $km = count($ps) > 1 && $ps[0][0] < $b && end($ps)[0] > $a ? (int)(round(comb_em($ps, $b)) - round(comb_em($ps, $a))) : null;
        $r[$m] = ['mes' => $m, 'gasto' => 0, 'litros' => 0, 'vezes' => 0, 'km' => $km, 'kml' => comb_media(array_values(array_filter($ts, fn($t) => substr($t['data'], 0, 7) === $m)), null, 99)['kml'] ?? null];
    }
    foreach ($ls as $l) if ($l['litros'] && isset($r[$m = substr($l['data'], 0, 7)])) { $r[$m]['gasto'] += $l['total']; $r[$m]['litros'] += $l['litros']; $r[$m]['vezes']++; }
    return array_values($r);
}
/** Quanto deve ter no tanque agora e até onde dá para ir. */
function comb_tanque(array $v, array $ls, array $ps, ?float $kml, ?float $ritmo): ?array
{
    if (!$v['tanque'] || !$kml || !$ps) return null;
    $ab = array_values(array_filter($ls, fn($l) => $l['litros'] > 0 && ($v['usa'] !== 'gnv' || $l['combustivel'] === 'gnv')));
    $nivel = null; $km = 0;
    foreach ($ab as $l) {
        $aqui = $l['km'] ?? comb_em($ps, strtotime($l['data'] . ' 12:00'));
        if ($l['pulou']) $nivel = null;
        if ($l['cheio']) $nivel = $v['tanque'];
        elseif ($nivel !== null) $nivel = min($v['tanque'], max(0, $nivel - ($aqui - $km) / $kml * 1000) + $l['litros']);
        $km = $aqui;
    }
    if ($nivel === null) return null;
    $f = end($ps);
    // Conta por dia inteiro: quem acabou de completar vê o tanque cheio.
    $dias = max(0, round((strtotime(hoje()) - strtotime(date('Y-m-d', $f[0]))) / 86400));
    $kmHoje = $f[1] + ($ritmo ?? 0) * min(45, $dias);
    $nivel = max(0, $nivel - max(0, $kmHoje - $km) / $kml * 1000);
    $anda = $nivel / 1000 * $kml;
    // A luz da reserva costuma acender perto de um décimo do tanque.
    $ate = $ritmo > 0 ? (int)floor(max(0, $nivel - $v['tanque'] * .1) / 1000 * $kml / $ritmo) : null;
    return ['litros' => (int)round($nivel), 'cabe' => $v['tanque'], 'km' => (int)round($anda), 'quando' => $ate === null || $ate > 90 ? null : date('Y-m-d', time() + $ate * 86400), 'estimado' => $dias > 1];
}
/** Por posto: último preço de cada combustível e quanto rende o que sai de lá. */
function comb_postos(array $ls, array $ts): array
{
    $r = [];
    foreach ($ls as $l) {
        if (!$l['litros'] || $l['posto'] === '') continue;
        $k = consumo_nome($l['posto']);
        $r[$k] ??= ['nome' => '', 'vezes' => 0, 'precos' => []];
        $r[$k] = ['nome' => $l['posto'], 'vezes' => $r[$k]['vezes'] + 1, 'precos' => [$l['combustivel'] => ['preco' => $l['preco'], 'data' => $l['data']]] + $r[$k]['precos'], 'data' => $l['data']];
    }
    foreach ($r as $k => &$p) {
        $dele = array_filter($ts, fn($t) => $t['posto'] !== '' && consumo_nome($t['posto']) === $k);
        $p['kml'] = null;
        if (count($dele) > 1 && count(array_unique(array_column($dele, 'comb'))) === 1) $p['kml'] = comb_media(array_values($dele), null, 99)['kml'];
    }
    unset($p);
    usort($r, fn($a, $b) => $b['data'] <=> $a['data']);
    return array_slice($r, 0, 30);
}
function comb_publico(array $v): array { unset($v['perfil_id'], $v['criado_em']); return $v; }

/* ---------- ver ---------- */
function r_combustivel(array $d, array $u, int $perfil): array
{
    $ha = consumo_lista($perfil);
    $todos = linhas('SELECT * FROM veiculos WHERE perfil_id=? ORDER BY id', [$perfil]);
    if (!$todos) return $ha + ['v' => null];
    $id = numero($d, 'veiculo');
    $v = array_values(array_filter($todos, fn($x) => $x['id'] === $id))[0] ?? $todos[0];
    $ls = comb_linhas($v['id']);
    $agora = null;
    $ts = comb_trechos($v, $ls, $agora);
    $ps = comb_pontos($ls);
    $media = comb_media($ts) ?? comb_estimada($v, $ls);
    $ritmo = comb_ritmo($ps);
    $por = [];
    foreach (['gasolina', 'etanol', 'mistura', 'diesel', 'gnv'] as $c) if ($x = comb_media($ts, $c)) $por[$c] = $x;
    $ab = array_values(array_filter($ls, fn($l) => $l['litros'] > 0));
    $precos = [];
    foreach ($ab as $l) $precos[$l['combustivel']] = ['preco' => $l['preco'], 'data' => $l['data']];
    $kmDe = array_column($ts, null, 'id');
    $desp = consumo_despesas($perfil, array_column($ls, 'lancamento_id'));
    $lista = []; $ant = null;
    foreach ($ls as $l) {
        $l['dif'] = $l['km'] !== null && $ant !== null ? $l['km'] - $ant : null;
        $ant = $l['km'] ?? $ant;
        $l['kml'] = $kmDe[$l['id']]['kml'] ?? null;
        $l['despesa'] = $desp[$l['lancamento_id'] ?? 0] ?? null;
        unset($l['lancamento_id']);
        $lista[] = $l;
    }
    $meses = comb_meses($ls, $ps, $ts);
    $previsto = null;
    if ($ritmo && $media && $meses) {
        $km = (float)(end($meses)['km'] ?? 0); $fim = strtotime(date('Y-m-01') . ' +1 month');
        $de = max(end($ps)[0], strtotime(date('Y-m-01')));
        $km += $ritmo * max(0, $fim - $de) / 86400;
        $previsto = ['km' => (int)round($km), 'gasto' => (int)round($km * $media['por_km'])];
    }
    $ult = $ab ? end($ab) : null; $u2 = $ult ? $desp[$ult['lancamento_id'] ?? 0] ?? null : null;
    return $ha + ['v' => comb_publico($v), 'km' => $ps ? ['km' => end($ps)[1], 'data' => date('Y-m-d', end($ps)[0])] : null, 'ritmo' => $ritmo === null ? null : round($ritmo, 1),
        'media' => $media, 'por' => (object)$por, 'dentro' => $agora, 'tanque' => comb_tanque($v, $ls, $ps, ($por[$agora] ?? $media)['kml'] ?? null, $ritmo), 'previsto' => $previsto,
        'trechos' => array_slice($ts, -24), 'meses' => $meses, 'precos' => (object)$precos, 'postos' => comb_postos($ls, $ts), 'lista' => array_reverse(array_slice($lista, -400)),
        'ultimo' => $ult ? ['combustivel' => $ult['combustivel'], 'cheio' => $ult['cheio'], 'posto' => $ult['posto'], 'origem' => $u2 ? ($u2['cartao_id'] ? 'c' . $u2['cartao_id'] : (string)$u2['conta_id']) : ''] : null];
}
/** Cartão do Resumo: o primeiro veículo marcado, se ele está em uso. */
function comb_no_resumo(int $perfil): ?array
{
    $v = linha('SELECT * FROM veiculos WHERE perfil_id=? AND no_resumo=1 ORDER BY id LIMIT 1', [$perfil]);
    if (!$v || !($ls = comb_linhas($v['id'])) || end($ls)['data'] < date('Y-m-d', time() - 90 * 86400)) return null;
    $agora = null;
    $ts = comb_trechos($v, $ls, $agora);
    $ps = comb_pontos($ls);
    $m = comb_media($ts) ?? comb_estimada($v, $ls);
    $t = comb_tanque($v, $ls, $ps, (comb_media($ts, $agora) ?? $m)['kml'] ?? null, comb_ritmo($ps));
    $gasto = 0;
    foreach ($ls as $l) if (substr($l['data'], 0, 7) === substr(hoje(), 0, 7)) $gasto += $l['total'];
    return ['id' => $v['id'], 'nome' => $v['nome'], 'tipo' => $v['tipo'], 'usa' => $v['usa'], 'gasto' => $gasto, 'km' => $t['km'] ?? null, 'kml' => $m['kml'] ?? null, 'aprox' => $m['aprox'] ?? false, 'ultimo' => end($ls)['data']];
}

/* ---------- veículo ---------- */
function r_veiculo_salvar(array $d, array $u, int $perfil): array
{
    $n = ['nome' => txt($d, 'nome', 40, true, 'O nome'), 'tipo' => in_array($d['tipo'] ?? '', VEICULO_TIPOS, true) ? $d['tipo'] : 'carro', 'usa' => isset(COMB_USA[$d['usa'] ?? '']) ? $d['usa'] : 'flex', 'tanque' => numero($d, 'tanque') ?: null];
    if ($n['tanque'] !== null && ($n['tanque'] < 1000 || $n['tanque'] > 2000000)) throw new Aviso('Confira o tamanho do tanque.', 'tanque');
    if ($id = numero($d, 'id')) {
        veiculo_do_perfil($perfil, $id);
        alterar('veiculos', $n + ['no_resumo' => (int)!empty($d['no_resumo'])], 'id=?', [$id]);
        return ['id' => $id];
    }
    if ((int)um('SELECT COUNT(*) FROM veiculos WHERE perfil_id=?', [$perfil]) >= VEICULOS_MAX) throw new Aviso('Cabem ' . VEICULOS_MAX . ' veículos.');
    return transacao(function () use ($n, $d, $u, $perfil) {
        $id = inserir('veiculos', $n + ['perfil_id' => $perfil, 'criado_em' => agora()]);
        if (($d['km'] ?? '') !== '' && $d['km'] !== null) inserir('abastecimentos', comb_so_km($d, hoje()) + ['perfil_id' => $perfil, 'veiculo_id' => $id, 'criado_por' => $u['id'], 'criado_em' => agora()]);
        return ['id' => $id];
    });
}
function r_veiculo_apagar(array $d, array $u, int $perfil): array
{
    $v = veiculo_do_perfil($perfil, $d['id'] ?? 0);
    transacao(function () use ($v) {
        q('DELETE FROM abastecimentos WHERE veiculo_id=?', [$v['id']]);
        q('DELETE FROM veiculos WHERE id=?', [$v['id']]);
    });
    return [];
}

/* ---------- abastecer e anotar a quilometragem ---------- */
function comb_km(array $d): int
{
    $k = numero($d, 'km');
    if ($k < 0 || $k > 9999999) throw new Aviso('Confira a quilometragem.', 'km');
    return $k;
}
function comb_so_km(array $d, string $data): array { return ['data' => $data, 'km' => comb_km($d), 'litros' => 0, 'total' => 0, 'preco' => 0, 'combustivel' => '', 'cheio' => 0, 'pulou' => 0, 'posto' => '', 'obs' => txt($d, 'obs', 80)]; }
function comb_ler(array $d, array $v): array
{
    $data = data_ok($d['data'] ?? '');
    if ($data > hoje()) throw new Aviso('A data ainda não chegou.', 'data');
    if (!empty($d['so_km'])) return comb_so_km($d, $data);
    $lit = numero($d, 'litros'); $total = numero($d, 'total');
    if ($total <= 0) throw new Aviso('Informe o total.', 'total');
    if ($total > 100000000) throw new Aviso('Confira o total.', 'total');
    if ($lit < 10 || $lit > 2000000) throw new Aviso($lit ? 'Confira os litros.' : 'Informe os litros.', 'litros');
    // O preço da bomba vale quando fecha com o total; senão, sai da conta.
    $preco = numero($d, 'preco'); $conta = (int)round($total * 10000 / $lit);
    if (!$preco || abs($preco * $lit / 10000 - $total) > max(2, $total * .015)) $preco = $conta;
    if ($preco < 300 || $preco > 40000) throw new Aviso('O litro sai a R$ ' . comb_preco_escrito($preco) . '. Confira.', 'preco');
    $c = in_array($d['combustivel'] ?? '', COMB_TIPOS, true) ? $d['combustivel'] : COMB_USA[$v['usa']][0];
    return ['data' => $data, 'km' => ($d['km'] ?? '') === '' || $d['km'] === null ? null : comb_km($d), 'litros' => $lit, 'total' => $total, 'preco' => $preco, 'combustivel' => $c, 'cheio' => (int)!empty($d['cheio']), 'pulou' => (int)!empty($d['pulou']), 'posto' => txt($d, 'posto', 60), 'obs' => txt($d, 'obs', 80)];
}
function comb_dia(string $d): string { return date(substr($d, 0, 4) === date('Y') ? 'd/m' : 'd/m/Y', strtotime($d)); }
function comb_preco_escrito(int $p): string { return number_format($p / 1000, $p % 10 ? 3 : 2, ',', '.'); }
function comb_escrito(int $km): string { return number_format($km, 0, ',', '.'); }
/** O painel não volta: a quilometragem tem de caber entre o registro de antes e o de depois. */
function comb_conferir_km(int $veiculo, array $n, int $id, bool $certo): void
{
    if ($n['km'] === null) return;
    $a = linha('SELECT data, km FROM abastecimentos WHERE veiculo_id=? AND id<>? AND km IS NOT NULL AND data<? ORDER BY km DESC LIMIT 1', [$veiculo, $id, $n['data']]);
    if ($a && $n['km'] < $a['km']) throw new Aviso('Menor que os ' . comb_escrito($a['km']) . ' km de ' . comb_dia($a['data']) . '.', 'km');
    $b = linha('SELECT data, km FROM abastecimentos WHERE veiculo_id=? AND id<>? AND km IS NOT NULL AND data>? ORDER BY km LIMIT 1', [$veiculo, $id, $n['data']]);
    if ($b && $n['km'] > $b['km']) throw new Aviso('Maior que os ' . comb_escrito($b['km']) . ' km de ' . comb_dia($b['data']) . '.', 'km');
    if ($a && !$certo && ($n['km'] - $a['km']) / max(1, round((strtotime($n['data']) - strtotime($a['data'])) / 86400)) > 1500) throw new Aviso(comb_escrito($n['km'] - $a['km']) . ' km desde ' . comb_dia($a['data']), 'km', 'confere_km');
}
/** Um número trocado aparece no rendimento: confere antes de estragar a média. */
function comb_conferir_trecho(array $v, int $id): void
{
    $ts = comb_trechos($v, comb_linhas($v['id']));
    $eu = array_values(array_filter($ts, fn($t) => $t['id'] === $id || $t['ini'] === $id));
    $m = comb_media(array_values(array_filter($ts, fn($t) => $t['id'] !== $id && $t['ini'] !== $id)));
    foreach ($eu as $t) {
        $teto = $v['tipo'] === 'moto' ? 90 : 35;
        if ($t['kml'] > $teto || $t['kml'] < 1 || ($m && $m['n'] > 1 && ($t['kml'] > $m['kml'] * 1.75 || $t['kml'] < $m['kml'] * .5)))
            throw new Aviso(number_format($t['kml'], 1, ',', '.') . ($v['usa'] === 'gnv' ? ' km por m³' : ' km por litro') . ' em ' . comb_escrito($t['km']) . ' km', 'litros', $t['id'] === $id ? 'confere_litros' : 'confere_depois');
    }
}
function r_abastecer_salvar(array $d, array $u, int $perfil): array
{
    $v = veiculo_do_perfil($perfil, $d['veiculo'] ?? 0);
    $n = comb_ler($d, $v);
    $id = numero($d, 'id');
    $certo = !empty($d['certo']);
    return transacao(function () use ($d, $u, $perfil, $v, $n, $id, $certo) {
        um('SELECT id FROM veiculos WHERE id=? FOR UPDATE', [$v['id']]);
        $antes = $id ? linha('SELECT * FROM abastecimentos WHERE id=? AND veiculo_id=?', [$id, $v['id']]) ?? throw new Aviso('Este registro não existe mais.') : null;
        if (!$id && (int)um('SELECT COUNT(*) FROM abastecimentos WHERE veiculo_id=?', [$v['id']]) >= ABASTECIMENTOS_MAX) throw new Aviso('Este veículo chegou ao limite de registros.');
        comb_conferir_km($v['id'], $n, $id, $certo);
        if ($id) alterar('abastecimentos', $n, 'id=?', [$id]);
        else $id = inserir('abastecimentos', $n + ['perfil_id' => $perfil, 'veiculo_id' => $v['id'], 'criado_por' => $u['id'], 'criado_em' => agora()]);
        $mexeu = !$antes || array_filter(['data', 'km', 'litros', 'cheio', 'pulou'], fn($k) => $antes[$k] !== $n[$k]);
        if ($n['litros'] && !$certo && $mexeu) comb_conferir_trecho($v, $id);
        $r = ['despesa' => ''];
        if ($antes && $n['litros'] && consumo_acompanhar($perfil, $u, $antes['lancamento_id'], $antes['total'], $n['total'], $antes['data'], $n['data'])) $r = ['despesa' => 'mudou'] + cadastro($perfil);
        elseif (!$antes && $n['litros'] && ($x = comb_lancar($d, $u, $perfil, $v, $n, $id))) $r = $x;
        $kml = null;
        foreach (comb_trechos($v, comb_linhas($v['id'])) as $t) if ($t['id'] === $id) $kml = $t['kml'];
        return ['id' => $id, 'kml' => $kml] + $r;
    });
}
/** O abastecimento novo já entra nas despesas: em um lançamento novo ou em um que já existe. */
function comb_lancar(array $d, array $u, int $perfil, array $v, array $n, int $id): ?array
{
    if ($usar = numero($d, 'lancamento')) {
        $l = lanc_do_perfil($perfil, $usar);
        $r = empty($d['so_ligar']) ? consumo_levar($perfil, $u, $l, $n['total']) : [];
        consumo_ligar($perfil, 'abastecimento', $id, $l['id']);
        return $r + ['despesa' => 'usou'];
    }
    $o = (string)($d['origem'] ?? '');
    if (!preg_match('/^c?\d+$/D', $o)) return null;
    $cartao = $o[0] === 'c';
    $x = consumo_item($perfil, ['de' => 'abastecimento', 'id' => $id]);
    $nomes = ['gasolina' => 'gasolina', 'aditivada' => 'gasolina aditivada', 'etanol' => 'etanol', 'diesel' => 'diesel', 'gnv' => 'GNV'];
    $r = r_lancamento_salvar(['tipo' => 'despesa', 'valor' => $n['total'], 'data' => $n['data'], 'pago' => true, 'conta_id' => $cartao ? 0 : (int)$o, 'cartao_id' => $cartao ? (int)substr($o, 1) : 0, 'categoria_id' => consumo_categoria($perfil, $x),
        'descricao' => $x['nome'], 'obs' => rtrim(rtrim(number_format($n['litros'] / 1000, 3, ',', '.'), '0'), ',') . ($n['combustivel'] === 'gnv' ? ' m³ de ' : ' litros de ') . $nomes[$n['combustivel']] . ' a R$ ' . comb_preco_escrito($n['preco']) . ($n['km'] !== null ? ', ' . comb_escrito($n['km']) . ' km' : ''), 'ligar' => ['de' => 'abastecimento', 'id' => $id]], $u, $perfil);
    return ['despesa' => 'nova', 'id_despesa' => $r['id']] + array_diff_key($r, ['id' => 1]);
}
function r_abastecer_apagar(array $d, array $u, int $perfil): array
{
    q('DELETE FROM abastecimentos WHERE id=? AND perfil_id=?', [numero($d, 'id'), $perfil]);
    return [];
}
