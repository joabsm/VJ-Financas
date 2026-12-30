<?php
declare(strict_types=1);
/* Consumo de energia: leituras do relógio, talões, tarifas e a previsão da conta. É só acompanhamento: nada aqui vira lançamento.
   Unidades: leitura em Wh, dinheiro em centavos, preço do kWh em milionésimos de real, imposto em décimos de milésimo de % (23% = 230000). */
const MEDIDORES_MAX = 6;
const LEITURAS_MAX = 4000;
const LUZ_CORES = ['verde', 'amarela', 'vermelha1', 'vermelha2'];
/** Bandeira de cada mês, como a Aneel divulgou. O que vier depois a pessoa escolhe, ou chega na atualização. */
const LUZ_BANDEIRAS = ['2025-01' => 'verde', '2025-05' => 'amarela', '2025-06' => 'vermelha1', '2025-08' => 'vermelha2', '2025-10' => 'vermelha1', '2025-12' => 'amarela', '2026-01' => 'verde', '2026-05' => 'amarela', '2026-10' => 'verde', '2027-01' => 'verde'];
/** Adicional sem impostos, por kWh. */
const LUZ_ADICIONAL = ['amarela' => 18850, 'vermelha1' => 44630, 'vermelha2' => 78770];

function medidor_do_perfil(int $perfil, mixed $id): array
{
    return linha("SELECT * FROM medidores WHERE id=? AND perfil_id=? AND tipo='energia'", [(int)$id, $perfil]) ?? throw new Aviso('Este medidor não existe mais.');
}
/** Leitura ou consumo em Wh, ou nulo quando não veio. */
function luz_wh(array $d, string $k): ?int
{
    if (!isset($d[$k]) || $d[$k] === '') return null;
    if (!is_int($d[$k]) || $d[$k] < 0 || $d[$k] > 99999999999) throw new Aviso('Valor inválido.', $k);
    return $d[$k];
}
function luz_din(array $d, string $k, int $de = 0): ?int
{
    if (!isset($d[$k]) || $d[$k] === '') return null;
    if (!is_int($d[$k]) || $d[$k] < $de || $d[$k] > 9999999999) throw new Aviso('Valor inválido.', $k);
    return $d[$k];
}
function luz_dia(array $d, string $k): ?string { return empty($d[$k]) ? null : data_ok($d[$k], $k); }
function luz_mes(mixed $v, string $campo = 'mes'): string
{
    if (!is_string($v) || !preg_match('/^20\d\d-(0[1-9]|1[0-2])$/D', $v) || $v > date('Y-m', strtotime('first day of +2 months'))) throw new Aviso('Mês inválido.', $campo);
    return $v;
}

/* ---------- bandeira e tarifa ---------- */
function luz_bandeiras(array $m): array
{
    $minhas = [];
    foreach ((array)json_decode((string)$m['bandeiras'], true) as $mes => $cor) if (preg_match('/^20\d\d-\d\d$/D', (string)$mes) && in_array($cor, LUZ_CORES, true)) $minhas[$mes] = $cor;
    return $minhas;
}
/** A escolhida pela pessoa vale só para aquele mês; sem escolha, vale a última divulgada. */
function luz_bandeira(array $minhas, string $mes): string
{
    if (isset($minhas[$mes])) return $minhas[$mes];
    $r = 'verde';
    foreach (LUZ_BANDEIRAS as $de => $cor) if ($de <= $mes) $r = $cor;
    return $r;
}
/** Preço com impostos. O PIS e a COFINS não incidem sobre o ICMS: um é calculado depois do outro. */
function luz_com_imposto(int $v, array $t): int
{
    $f = (1 - $t['icms'] / 1e6) * (1 - ($t['pis'] + $t['cofins']) / 1e6);
    return $f > 0.1 ? (int)round($v / $f) : $v;
}
function luz_faixas(string $json): array
{
    $r = [];
    foreach ((array)json_decode($json, true) as $f) if (is_array($f) && is_int($f[0] ?? null) && is_int($f[1] ?? null) && $f[0] >= 0 && $f[1] >= 0) $r[] = [$f[0], $f[1]];
    return $r;
}
/** Tarifa de um dia: a última que começou até ali; antes da primeira, a primeira. */
function luz_tarifa(array $ts, string $dia): ?array
{
    $r = $ts[0] ?? null;
    foreach ($ts as $t) if ($t['desde'] <= $dia) $r = $t;
    return $r;
}
/** Preço do kWh no dia: [energia, adicional da bandeira], em milionésimos. */
function luz_preco(array $m, array $ts, string $dia): ?array
{
    if (!$t = luz_tarifa($ts, $dia)) return null;
    $cor = luz_bandeira($m['minhas'], substr($dia, 0, 7));
    return [$t['preco'], $cor === 'verde' ? 0 : ($t['modo'] === 'partes' ? luz_com_imposto($t[$cor], $t) : $t[$cor])];
}
/** Quanto sai a conta de um período. Tarifa e bandeira que mudam no meio entram pela quantidade de dias. */
function luz_custo(array $m, array $ts, int $wh, string $de, string $ate): ?array
{
    if (!$ts) return null;
    $preco = $extra = $n = 0;
    $cores = [];
    for ($d = $de; $d <= $ate && $n < 120; $d = date('Y-m-d', strtotime("$d +1 day")), $n++) {
        [$p, $x] = luz_preco($m, $ts, $d);
        $preco += $p;
        $extra += $x;
        $cores[luz_bandeira($m['minhas'], substr($d, 0, 7))] = true;
    }
    if (!$n) return null;
    $t = luz_tarifa($ts, $ate);
    $faturado = max($wh, $m['minimo'] * 1000);
    $ilum = $t['ilum'];
    if ($t['ilum_modo'] === 'faixas') {
        $fs = luz_faixas($t['faixas']);
        // A última faixa vale também para o que passa dela.
        $ilum = $fs ? $fs[array_key_last($fs)][1] : 0;
        foreach ($fs as [$teto, $v]) if ($wh <= $teto * 1000) { $ilum = $v; break; }
    } elseif ($t['ilum_modo'] === 'kwh') $ilum = (int)round($wh * $t['ilum'] / 1e7);
    $energia = (int)round($faturado * ($preco / $n) / 1e7);
    $adicional = (int)round($faturado * ($extra / $n) / 1e7);
    return ['energia' => $energia, 'adicional' => $adicional, 'ilum' => $ilum, 'total' => $energia + $adicional + $ilum, 'preco' => (int)round($preco / $n), 'faturado' => $faturado, 'minimo' => $faturado > $wh, 'cores' => array_keys($cores), 'ilum_kwh' => $t['ilum_modo'] === 'kwh' ? $t['ilum'] : null];
}
/**
 * Em muitas cidades a iluminação pública é uma parte do consumo, não um valor fixo. Dois talões de consumo diferente mostram isso:
 * se o valor por kWh é o mesmo nos dois, devolve quanto é, em milionésimos de real. Vale o último da lista contra o anterior mais perto.
 */
function luz_ilum_kwh(array $contas): ?int
{
    $cs = array_values(array_filter($contas, fn($c) => $c['ilum'] > 0 && $c['consumo'] > 0));
    usort($cs, fn($a, $b) => $a['mes'] <=> $b['mes']);
    if (!$u = array_pop($cs)) return null;
    foreach (array_slice(array_reverse($cs), 0, 5) as $c) {
        if (abs($c['consumo'] / $u['consumo'] - 1) < .05) continue;
        return abs($c['ilum'] / $c['consumo'] / ($u['ilum'] / $u['consumo']) - 1) < .015 ? (int)round(($c['ilum'] + $u['ilum']) * 1e7 / ($c['consumo'] + $u['consumo'])) : null;
    }
    return null;
}

/* ---------- a linha do relógio ---------- */
/** Volta do relógio: 99999 e recomeça. */
function luz_volta(int $wh): int { return 10 ** max(5, strlen((string)intdiv($wh, 1000))) * 1000; }
/**
 * Junta as leituras da pessoa e as do talão em uma linha só, com o consumo acumulado (a).
 * O talão não traz a hora: ele entra ao meio-dia, ou onde couber entre as leituras daquele dia. Se não couber, fica de fora e aparece na conferência.
 */
function luz_serie(array $ls, array $contas): array
{
    $ps = array_map(fn($l) => ['t' => strtotime($l['quando']), 'v' => $l['valor'], 'troca' => $l['troca'], 'meu' => true], $ls);
    $doTalao = [];
    foreach ($contas as $c) foreach ([['de', 'leitura_de'], ['ate', 'leitura_ate']] as [$dia, $v]) if ($c[$dia] && $c[$v] !== null && ($v === 'leitura_ate' || !isset($doTalao[$c[$dia]]))) $doTalao[$c[$dia]] = $c[$v];
    ksort($doTalao);
    foreach ($doTalao as $dia => $v) {
        $a = strtotime($dia); $b = $a + 86399; $onde = null;
        for ($i = 0, $n = count($ps); $i <= $n; $i++) {
            $x = $ps[$i - 1] ?? null; $y = $ps[$i] ?? null;
            if ($y && $y['t'] < $a) continue;
            if ($x && $x['t'] > $b) break;
            if (($x && $x['v'] > $v) || ($y && !$y['troca'] && $y['v'] < $v)) continue;
            $t = max($x ? $x['t'] + 1 : $a, $a); $fim = min($y ? $y['t'] - 1 : $b, $b);
            if ($t <= $fim) { $onde = [$i, max($t, min($fim, $a + 43200))]; break; }
        }
        if ($onde) array_splice($ps, $onde[0], 0, [['t' => $onde[1], 'v' => $v, 'troca' => 0, 'meu' => false]]);
    }
    $a = 0;
    foreach ($ps as $i => &$p) {
        if ($i) $a += match ($p['troca']) { 1 => 0, 2 => luz_volta($ps[$i - 1]['v']) - $ps[$i - 1]['v'] + $p['v'], default => max(0, $p['v'] - $ps[$i - 1]['v']) };
        $p['a'] = $a;
    }
    return $ps;
}
/** Consumo acumulado em um instante, em linha reta entre duas leituras. Nulo fora delas. */
function luz_em(array $ps, int $t): ?float
{
    $n = count($ps);
    if (!$n || $t < $ps[0]['t'] || $t > $ps[$n - 1]['t']) return null;
    $lo = 0; $hi = $n - 1;
    while ($hi - $lo > 1) { $k = ($lo + $hi) >> 1; $ps[$k]['t'] <= $t ? $lo = $k : $hi = $k; }
    if ($t >= $ps[$hi]['t']) return (float)$ps[$hi]['a'];
    $x = $ps[$lo]; $y = $ps[$hi];
    return $x['a'] + ($y['a'] - $x['a']) * ($t - $x['t']) / max(1, $y['t'] - $x['t']);
}
/** Consumo entre dois instantes, só no pedaço que tem leitura. Devolve [Wh, de, até] ou nulo. */
function luz_entre(array $ps, int $de, int $ate): ?array
{
    if (!$ps) return null;
    $de = max($de, $ps[0]['t']); $ate = min($ate, $ps[count($ps) - 1]['t']);
    return $ate > $de ? [luz_em($ps, $ate) - luz_em($ps, $de), $de, $ate] : null;
}

/* ---------- ciclos ---------- */
/** Próxima leitura depois de $de: a que veio no talão, o dia de costume, ou 30 dias. */
function luz_proxima(string $de, ?string $dita, int $dia): string
{
    if ($dita && $dita > $de && $dita <= date('Y-m-d', strtotime("$de +50 days"))) return $dita;
    if ($dia) for ($i = 0; $i < 3; $i++) {
        $m = date('Y-m', strtotime(substr($de, 0, 7) . "-01 +$i months"));
        $x = $m . '-' . str_pad((string)min($dia, (int)date('t', strtotime("$m-01"))), 2, '0', STR_PAD_LEFT);
        if ($x >= date('Y-m-d', strtotime("$de +20 days"))) return $x;
    }
    return date('Y-m-d', strtotime("$de +30 days"));
}
/** Do atual para trás. de e até são os dias das leituras da concessionária; o consumo vai de uma à outra. */
function luz_ciclos(array $m, array $contas, array $ls): array
{
    $hoje = hoje();
    $r = [];
    $datadas = array_values(array_filter($contas, fn($c) => $c['de'] && $c['ate']));
    usort($datadas, fn($a, $b) => $a['ate'] <=> $b['ate']);
    if ($datadas) {
        foreach ($datadas as $c) $r[] = ['de' => $c['de'], 'ate' => $c['ate'], 'mes' => $c['mes'], 'conta' => $c, 'meio' => true];
        $u = end($datadas);
        for ($i = 0, $de = $u['ate'], $dita = $u['proxima'], $mes = $u['mes']; $i < 13; $i++) {
            $ate = luz_proxima($de, $dita, $m['dia']);
            $mes = date('Y-m', strtotime("$mes-01 +1 month"));
            $r[] = ['de' => $de, 'ate' => $ate, 'mes' => $mes, 'conta' => null, 'meio' => true];
            if ($ate >= $hoje) break;
            $de = $ate; $dita = null;
        }
    } else {
        // Sem nenhum talão com data: o dia de costume ou o mês do calendário.
        $ini = substr($ls[0]['quando'] ?? $hoje, 0, 10);
        if ($m['dia']) {
            $x = substr($hoje, 0, 7) . '-' . str_pad((string)min($m['dia'], (int)date('t')), 2, '0', STR_PAD_LEFT);
            $de = $x < $hoje ? $x : date('Y-m-', strtotime(substr($hoje, 0, 7) . '-01 -1 month')) . str_pad((string)min($m['dia'], (int)date('t', strtotime(substr($hoje, 0, 7) . '-01 -1 month'))), 2, '0', STR_PAD_LEFT);
        } else $de = substr($hoje, 0, 7) . '-01';
        for ($i = 0; $i < 13; $i++) {
            $ate = $m['dia'] ? luz_proxima($de, null, $m['dia']) : date('Y-m-t', strtotime($de));
            array_unshift($r, ['de' => $de, 'ate' => $ate, 'mes' => substr($ate, 0, 7), 'conta' => null, 'meio' => (bool)$m['dia']]);
            if ($de <= $ini) break;
            $k = date('Y-m', strtotime(substr($de, 0, 7) . '-01 -1 month'));
            $de = $k . '-' . ($m['dia'] ? str_pad((string)min($m['dia'], (int)date('t', strtotime("$k-01"))), 2, '0', STR_PAD_LEFT) : '01');
        }
    }
    foreach ($r as &$c) {
        $c['t0'] = strtotime($c['de']) + ($c['meio'] ? 43200 : 0);
        $c['t1'] = strtotime($c['ate']) + ($c['meio'] ? 43200 : 86400);
        // Primeiro dia que a concessionária cobra: o seguinte ao da leitura anterior.
        $c['cobra'] = $c['meio'] ? date('Y-m-d', strtotime($c['de'] . ' +1 day')) : $c['de'];
        $c['dias'] = max(1, (int)round(($c['t1'] - $c['t0']) / 86400));
        if ($c['t1'] <= time()) foreach ($contas as $x) if (!$c['conta'] && $x['mes'] === $c['mes']) $c['conta'] = $x;
    }
    return array_reverse($r);
}

/* ---------- as contas ---------- */
function luz_carregar(array $m): array
{
    $m['minhas'] = luz_bandeiras($m);
    $ls = array_reverse(linhas('SELECT id, quando, valor, troca, obs, criado_por FROM medidor_leituras WHERE medidor_id=? ORDER BY quando DESC LIMIT ' . LEITURAS_MAX, [$m['id']]));
    $cs = linhas('SELECT id, mes, de, ate, leitura_de, leitura_ate, consumo, total, ilum, bandeira, outros, vence, proxima, lancamento_id FROM medidor_contas WHERE medidor_id=? ORDER BY mes', [$m['id']]);
    $ts = linhas('SELECT * FROM medidor_tarifas WHERE medidor_id=? ORDER BY desde', [$m['id']]);
    return [$m, $ls, $cs, $ts];
}
/** Média por dia dos últimos talões, em Wh. */
function luz_media_contas(array $contas, int $n = 3): ?float
{
    $wh = $dias = 0;
    foreach (array_slice(array_reverse($contas), 0, $n) as $c) { $wh += $c['consumo']; $dias += $c['de'] && $c['ate'] ? max(1, (int)round((strtotime($c['ate']) - strtotime($c['de'])) / 86400)) : 30.4; }
    return $dias ? $wh / $dias : null;
}
/** Consumo por dia do ciclo. est: o dia ficou no meio de um intervalo longo, então é a média dele. */
function luz_dias(array $m, array $ts, array $ps, array $c): array
{
    $r = [];
    $fim = min($c['t1'], time());
    for ($d = date('Y-m-d', $c['t0']); ($a = strtotime($d)) < $fim; $d = date('Y-m-d', strtotime("$d +1 day"))) {
        $x = luz_entre($ps, max($a, $c['t0']), min($a + 86400, $c['t1']));
        if (!$x) { $r[] = ['d' => $d, 'w' => null]; continue; }
        $vao = 0;
        foreach ($ps as $i => $p) if ($i && $p['t'] > $x[1] && $ps[$i - 1]['t'] < $x[2]) $vao = max($vao, $p['t'] - $ps[$i - 1]['t']);
        $preco = luz_preco($m, $ts, $d);
        $r[] = ['d' => $d, 'w' => (int)round($x[0]), 'c' => $preco ? (int)round($x[0] * array_sum($preco) / 1e7) : null, 'est' => $vao > 129600, 'meio' => $x[2] - $x[1] < 82800];
    }
    return $r;
}
/** Acumulado do ciclo em pontos [dia, Wh], um por dia, só no pedaço que tem leitura. */
function luz_linha(array $ps, array $c): array
{
    if (!$x = luz_entre($ps, $c['t0'], $c['t1'])) return [];
    [, $de, $ate] = $x;
    $zero = luz_em($ps, $de);
    $r = [[round(($de - $c['t0']) / 86400, 2), 0]];
    for ($i = (int)floor(($de - $c['t0']) / 86400) + 1; ($t = $c['t0'] + $i * 86400) < $ate; $i++) $r[] = [$i, (int)round(luz_em($ps, $t) - $zero)];
    $r[] = [round(($ate - $c['t0']) / 86400, 2), (int)round($x[0])];
    return $r;
}
/** Em que horas gasta mais: o consumo de cada intervalo de até 12 horas é espalhado pelas horas que ele cobre, e os intervalos curtos pesam mais. */
function luz_horas(array $ls, int $dias = 60): ?array
{
    $desde = time() - $dias * 86400;
    $soma = $peso = array_fill(0, 24, 0.0);
    $curtos = 0;
    foreach ($ls as $i => $l) {
        if (!$i || $l['troca'] || ($t = strtotime($ls[$i - 1]['quando'])) < $desde) continue;
        $f = strtotime($l['quando']);
        $vao = $f - $t;
        if ($vao > 43200 || $vao < 600) continue;
        $curtos += $vao <= 25200;
        $w = ($l['valor'] - $ls[$i - 1]['valor']) / ($vao / 3600);
        for ($k = $t; $k < $f; $k = $prox) {
            $prox = min($f, $k - $k % 3600 + 3600);
            $h = (int)date('G', $k);
            $p = ($prox - $k) / max(3600, $vao);
            $soma[$h] += $w * $p;
            $peso[$h] += $p;
        }
    }
    $r = array_map(fn($s, $p) => $p > 0 ? (int)round($s / $p) : null, $soma, $peso);
    $tem = array_filter($r, fn($x) => $x !== null);
    if (count($tem) < 12) return null;
    $melhor = null;
    for ($h = 0; $h < 24; $h++) {
        $s = 0;
        for ($k = 0; $k < 3; $k++) { $v = $r[($h + $k) % 24]; if ($v === null) continue 2; $s += $v; }
        if ($melhor === null || $s > $melhor[1]) $melhor = [$h, $s];
    }
    $partes = [];
    foreach ([0, 6, 12, 18] as $h) { $v = array_filter(array_slice($r, $h, 6), fn($x) => $x !== null); $partes[] = $v ? (int)round(array_sum($v) / count($v) * 6) : null; }
    // Uma leitura de manhã e outra à noite dizem dia e noite, não horas.
    return ['fino' => $curtos >= 3, 'horas' => $r, 'pico' => $melhor && $curtos >= 3 ? ['h' => $melhor[0], 'w' => (int)round($melhor[1] / 3)] : null, 'partes' => $partes];
}
/** Média de cada dia da semana, de domingo a sábado, só com dias inteiros medidos. */
function luz_semana(array $m, array $ts, array $ps): ?array
{
    if (!$ps) return null;
    $s = $n = array_fill(0, 7, 0);
    $de = date('Y-m-d', max(time() - 56 * 86400, $ps[0]['t']));
    foreach (luz_dias($m, $ts, $ps, ['t0' => strtotime($de), 't1' => strtotime(hoje())]) as $d) {
        if ($d['w'] === null || $d['est'] || $d['meio']) continue;
        $k = (int)date('w', strtotime($d['d']));
        $s[$k] += $d['w'];
        $n[$k]++;
    }
    return count(array_filter($n)) >= 4 ? array_map(fn($a, $b) => $b ? (int)round($a / $b) : null, $s, $n) : null;
}
/** Quanto o ciclo já gastou e onde deve chegar. */
function luz_previsao(array $ps, array $contas, array $c): array
{
    $x = luz_entre($ps, $c['t0'], $c['t1']);
    $u = $ps ? end($ps) : null;
    $gasto = $x ? $x[0] : 0.0;
    $r = ['consumo' => $x ? (int)round($gasto) : null, 'desde' => $x && $x[1] - $c['t0'] > 43200 ? date('Y-m-d', $x[1]) : null, 'media' => $x && $x[2] - $x[1] >= 64800 ? (int)round($gasto / (($x[2] - $x[1]) / 86400)) : null, 'previsto' => null];
    if ($c['t1'] <= time()) return $r;
    $hist = luz_media_contas($contas);
    $ritmo = $hist;
    if ($u && $u['t'] > $c['t0'] - 86400 * 3) {
        // O ritmo dos últimos 14 dias manda; com poucos dias medidos, os talões ajudam a completar.
        $w = luz_entre($ps, max($ps[0]['t'], $u['t'] - 14 * 86400), $u['t']);
        $dias = $w ? ($w[2] - $w[1]) / 86400 : 0;
        if ($dias >= .9) { $peso = $hist === null ? 1 : min(1, $dias / 7); $ritmo = $w[0] / $dias * $peso + ($hist ?? 0) * (1 - $peso); }
    }
    if ($ritmo === null) return $r;
    $medido = $x ? ($x[2] - $x[1]) / 86400 : 0;
    $r['ritmo'] = (int)round($ritmo);
    $r['previsto'] = (int)round($gasto + $ritmo * max(0, ($c['t1'] - $c['t0']) / 86400 - $medido));
    return $r;
}
/** O talão contra o relógio e contra a tarifa cadastrada. */
function luz_conferir(array $m, array $ts, array $meus, array $c): array
{
    $r = [];
    if ($c['ate'] && $c['leitura_ate'] !== null && $meus) {
        $t = strtotime($c['ate']) + 43200;
        $antes = $depois = null;
        foreach ($meus as $i => $p) { if ($p['t'] <= $t) $antes = $i; elseif ($depois === null) $depois = $i; }
        // Só compara quando há leitura perto, dos dois lados e sem troca de relógio no meio.
        if ($antes !== null && $depois !== null && !$meus[$depois]['troca'] && $meus[$depois]['t'] - $meus[$antes]['t'] <= 3 * 86400) {
            $r['relogio'] = $meus[$antes]['v'] + (int)round(luz_em($meus, $t) - $meus[$antes]['a']);
            // Sem saber a hora da visita, vale tudo o que o relógio marcou naquele dia.
            $dia = [luz_em($meus, max($meus[0]['t'], $t - 43200)), luz_em($meus, min(end($meus)['t'], $t + 43199))];
            $v = $meus[$antes]['a'] + $c['leitura_ate'] - $meus[$antes]['v'];
            $r['folga'] = (int)round($v > $dia[1] + 1000 ? $v - $dia[1] : ($v < $dia[0] - 1000 ? $v - $dia[0] : 0));
            if ($r['folga']) $r['relogio'] = $c['leitura_ate'] - $r['folga'];
        }
    }
    if ($c['total'] !== null && $ts) {
        $de = $c['de'] ? date('Y-m-d', strtotime($c['de'] . ' +1 day')) : $c['mes'] . '-01';
        $x = luz_custo($m, $ts, $c['consumo'], $de, $c['ate'] ?: date('Y-m-t', strtotime($c['mes'] . '-01')));
        $r['calculado'] = $x['total'] + ($c['outros'] ?? 0);
    }
    return $r;
}
/** O que o talão cobrou por kWh, já com impostos. */
function luz_preco_conta(array $m, array $c): ?int
{
    $kwh = max($c['consumo'], $m['minimo'] * 1000);
    if ($c['total'] === null || !$c['consumo']) return null;
    $e = $c['total'] - ($c['ilum'] ?? 0) - ($c['bandeira'] ?? 0) - ($c['outros'] ?? 0);
    return $e > 0 ? (int)round($e * 1e7 / $kwh) : null;
}
function luz_medidor_publico(array $m): array
{
    return ['id' => $m['id'], 'nome' => $m['nome'], 'empresa' => $m['empresa'], 'minimo' => $m['minimo'], 'dia' => $m['dia'], 'meta' => $m['meta'], 'meta_tipo' => $m['meta_tipo'], 'no_resumo' => (bool)$m['no_resumo']];
}
function luz_tarifa_publica(array $t): array { unset($t['perfil_id'], $t['medidor_id']); return ['faixas' => luz_faixas($t['faixas'])] + $t; }

/** Tudo da tela. volta: 0 é o ciclo atual, 1 o anterior. */
function r_energia(array $d, array $u, int $perfil): array
{
    $todos = linhas("SELECT * FROM medidores WHERE perfil_id=? AND tipo='energia' ORDER BY id", [$perfil]);
    if (!$todos) return consumo_lista($perfil) + ['m' => null];
    $id = numero($d, 'medidor');
    $m = array_values(array_filter($todos, fn($x) => $x['id'] === $id))[0] ?? $todos[0];
    [$m, $ls, $cs, $ts] = luz_carregar($m);
    $ps = luz_serie($ls, $cs);
    $ciclos = luz_ciclos($m, $cs, $ls);
    $n = max(0, min(count($ciclos) - 1, numero($d, 'volta')));
    $c = $ciclos[$n];
    $antes = $ciclos[$n + 1] ?? null;
    $prev = luz_previsao($ps, $cs, $c);
    $porMes = array_column($cs, null, 'mes');
    $final = $c['conta'] ? $c['conta']['consumo'] : ($prev['previsto'] ?? $prev['consumo']);
    $ciclo = ['volta' => $n, 'ha' => count($ciclos), 'de' => $c['de'], 'ate' => $c['ate'], 'mes' => $c['mes'], 'dias' => $c['dias'], 'passou' => max(0, min($c['dias'], (int)floor((time() - $c['t0']) / 86400))), 'aberto' => $c['t1'] > time(), 'conta' => $c['conta']['id'] ?? null,
        'por_dia' => luz_dias($m, $ts, $ps, $c), 'linha' => luz_linha($ps, $c), 'custo' => $final === null ? null : luz_custo($m, $ts, $final, $c['cobra'], $c['ate'])] + $prev;
    if ($antes) {
        $x = luz_entre($ps, $antes['t0'], $antes['t1']);
        $inteiro = $x && $x[2] - $x[1] > ($antes['t1'] - $antes['t0']) * .9;
        $wh = $antes['conta']['consumo'] ?? ($inteiro ? (int)round($x[0]) : null);
        // Sem leituras do ciclo anterior, a comparação é uma reta até o consumo do talão.
        if ($wh !== null) $ciclo['antes'] = ['mes' => $antes['mes'], 'consumo' => $wh, 'dias' => $antes['dias'], 'reta' => !$inteiro, 'linha' => $inteiro ? luz_linha($ps, $antes) : [[0, 0], [$antes['dias'], $wh]]];
    }
    $mesA = date('Y-m', strtotime($c['mes'] . '-01 -1 month')); $anoA = date('Y-m', strtotime($c['mes'] . '-01 -1 year'));
    $ult = $ls ? end($ls) : null;
    $meus = luz_serie($ls, []);
    $hoje = luz_entre($ps, strtotime(hoje()), time());
    $desp = consumo_despesas($perfil, array_column($cs, 'lancamento_id'));
    return consumo_lista($perfil) + [
        'm' => luz_medidor_publico($m),
        'tarifa' => ($t = luz_tarifa($ts, hoje())) ? luz_tarifa_publica($t) : null, 'tarifas' => array_map('luz_tarifa_publica', array_reverse($ts)), 'preco' => luz_preco($m, $ts, hoje()),
        'bandeira' => ['mes' => substr(hoje(), 0, 7), 'cor' => luz_bandeira($m['minhas'], substr(hoje(), 0, 7))],
        'bandeiras' => array_map(fn($i) => ($x = date('Y-m', strtotime(substr(hoje(), 0, 7) . "-01 $i month"))) ? ['mes' => $x, 'cor' => luz_bandeira($m['minhas'], $x), 'minha' => isset($m['minhas'][$x])] : null, ['+1', '+0', '-1', '-2', '-3', '-4', '-5']),
        'ultima' => $ult, 'ilum_kwh' => luz_ilum_kwh($cs), 'hoje' => $hoje ? (int)round($hoje[0]) : null,
        'ciclo' => $ciclo, 'mes_antes' => $porMes[$mesA] ?? null, 'ano_antes' => $porMes[$anoA] ?? null,
        'horas' => luz_horas($ls), 'semana' => luz_semana($m, $ts, $ps),
        'contas' => array_map(fn($x) => $x + ['despesa' => $desp[$x['lancamento_id'] ?? 0] ?? null, 'preco' => luz_preco_conta($m, $x)] + luz_conferir($m, $ts, $meus, $x), array_reverse($cs)),
        'faltam' => array_values(array_map(fn($x) => ['mes' => $x['mes'], 'de' => $x['de'], 'ate' => $x['ate']], array_filter($ciclos, fn($x) => $x['meio'] && $cs && !$x['conta'] && $x['t1'] <= time()))),
        'leituras' => array_reverse(array_slice($ls, -61)),
    ];
}
/** Leituras mais antigas, de 60 em 60. A última da lista vem só para calcular a diferença. */
function r_energia_leituras(array $d, array $u, int $perfil): array
{
    $m = medidor_do_perfil($perfil, $d['medidor'] ?? 0);
    $antes = is_string($d['antes'] ?? null) && preg_match('/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/D', $d['antes']) ? $d['antes'] : agora();
    return ['lista' => linhas('SELECT id, quando, valor, troca, obs, criado_por FROM medidor_leituras WHERE medidor_id=? AND quando <= ? ORDER BY quando DESC LIMIT 61', [$m['id'], $antes])];
}
/** Cartão do Resumo: o primeiro medidor marcado para aparecer. */
function luz_no_resumo(int $perfil): ?array
{
    $m = linha("SELECT * FROM medidores WHERE perfil_id=? AND tipo='energia' AND no_resumo=1 ORDER BY id LIMIT 1", [$perfil]);
    if (!$m) return null;
    [$m, $ls, $cs, $ts] = luz_carregar($m);
    if (!$ls && !$cs) return null;
    $ps = luz_serie($ls, $cs);
    $c = luz_ciclos($m, $cs, $ls)[0];
    $p = luz_previsao($ps, $cs, $c);
    $h = luz_entre($ps, strtotime(hoje()), time());
    return ['id' => $m['id'], 'nome' => $m['nome'], 'hoje' => $h ? (int)round($h[0]) : null, 'ultima' => $ls ? end($ls)['quando'] : null, 'previsto' => $p['previsto'], 'total' => $p['previsto'] === null ? null : (luz_custo($m, $ts, $p['previsto'], $c['cobra'], $c['ate'])['total'] ?? null)];
}

/* ---------- cadastro ---------- */
function r_medidor_salvar(array $d, array $u, int $perfil): array
{
    $n = ['nome' => txt($d, 'nome', 40, true, 'O nome'), 'empresa' => txt($d, 'empresa', 60), 'minimo' => in_array(numero($d, 'minimo'), [30, 50, 100], true) ? numero($d, 'minimo') : 30, 'dia' => max(0, min(31, numero($d, 'dia')))];
    if ($id = numero($d, 'id')) {
        medidor_do_perfil($perfil, $id);
        $n += ['meta_tipo' => ($d['meta_tipo'] ?? '') === 'rs' ? 'rs' : 'kwh', 'no_resumo' => (int)!empty($d['no_resumo'])];
        $n['meta'] = $n['meta_tipo'] === 'rs' ? luz_din($d, 'meta') : luz_wh($d, 'meta');
        if (!$n['meta']) $n['meta'] = null;
        alterar('medidores', $n, 'id=?', [$id]);
    } else {
        if ((int)um('SELECT COUNT(*) FROM medidores WHERE perfil_id=?', [$perfil]) >= MEDIDORES_MAX) throw new Aviso('Cabem ' . MEDIDORES_MAX . ' medidores.');
        $id = inserir('medidores', $n + ['perfil_id' => $perfil, 'criado_em' => agora()]);
    }
    return ['id' => $id];
}
function r_medidor_apagar(array $d, array $u, int $perfil): array
{
    $m = medidor_do_perfil($perfil, $d['id'] ?? 0);
    transacao(function () use ($m) {
        foreach (['medidor_leituras', 'medidor_contas', 'medidor_tarifas'] as $t) q("DELETE FROM `$t` WHERE medidor_id=?", [$m['id']]);
        q('DELETE FROM medidores WHERE id=?', [$m['id']]);
    });
    return [];
}
function r_bandeira_salvar(array $d, array $u, int $perfil): array
{
    $m = medidor_do_perfil($perfil, $d['medidor'] ?? 0);
    $mes = luz_mes($d['mes'] ?? '');
    $minhas = luz_bandeiras($m);
    unset($minhas[$mes]);
    if (!in_array($d['cor'] ?? '', LUZ_CORES, true)) throw new Aviso('Escolha a bandeira.');
    if ($d['cor'] !== luz_bandeira($minhas, $mes)) $minhas[$mes] = $d['cor'];
    ksort($minhas);
    alterar('medidores', ['bandeiras' => (string)json_encode(array_slice($minhas, -40, null, true))], 'id=?', [$m['id']]);
    return [];
}

/* ---------- leituras ---------- */
function luz_hora(string $q): string { return date(substr($q, 0, 4) === date('Y') ? 'd/m, H:i' : 'd/m/Y, H:i', strtotime($q)); }
function luz_escrito(int $wh): string { return number_format($wh / 1000, $wh % 1000 ? 1 : 0, ',', '.'); }
function r_leitura_salvar(array $d, array $u, int $perfil): array
{
    $m = medidor_do_perfil($perfil, $d['medidor'] ?? 0);
    $id = numero($d, 'id');
    if ($id && !um('SELECT 1 FROM medidor_leituras WHERE id=? AND medidor_id=?', [$id, $m['id']])) throw new Aviso('Esta leitura não existe mais.');
    $v = luz_wh($d, 'valor') ?? throw new Aviso('Digite o que está no relógio.', 'valor');
    $q = is_string($d['quando'] ?? null) && preg_match('/^(20\d\d-\d\d-\d\d)[T ](([01]\d|2[0-3]):[0-5]\d)$/D', $d['quando'], $x) ? data_ok($x[1], 'quando') . " $x[2]:00" : throw new Aviso('Data inválida.', 'quando');
    if ($q > date('Y-m-d H:i:s', time() + 300)) throw new Aviso('Esta hora ainda não chegou.', 'quando');
    $troca = in_array($d['troca'] ?? 0, [1, 2], true) ? $d['troca'] : 0;
    return transacao(function () use ($m, $id, $v, $q, $troca, $d, $u, $perfil) {
        um('SELECT id FROM medidores WHERE id=? FOR UPDATE', [$m['id']]);
        if (um('SELECT 1 FROM medidor_leituras WHERE medidor_id=? AND quando=? AND id<>?', [$m['id'], $q, $id])) throw new Aviso('Já tem uma leitura neste horário.', 'quando');
        $antes = linha('SELECT quando, valor FROM medidor_leituras WHERE medidor_id=? AND quando<? AND id<>? ORDER BY quando DESC LIMIT 1', [$m['id'], $q, $id]);
        $depois = linha('SELECT quando, valor, troca FROM medidor_leituras WHERE medidor_id=? AND quando>? AND id<>? ORDER BY quando LIMIT 1', [$m['id'], $q, $id]);
        if (!$antes) $troca = 0;
        if ($antes && !$troca && $v < $antes['valor']) throw new Aviso('Menor que a leitura de ' . luz_hora($antes['quando']) . ': ' . luz_escrito($antes['valor']) . '.', 'valor', 'menor');
        if ($troca === 2 && $v >= $antes['valor']) $troca = 0;
        if ($depois && !$depois['troca'] && $v > $depois['valor']) throw new Aviso('Maior que a leitura de ' . luz_hora($depois['quando']) . ': ' . luz_escrito($depois['valor']) . '.', 'valor');
        $n = ['quando' => $q, 'valor' => $v, 'troca' => $troca, 'obs' => txt($d, 'obs', 80)];
        if ($id) alterar('medidor_leituras', $n, 'id=?', [$id]);
        else {
            if ((int)um('SELECT COUNT(*) FROM medidor_leituras WHERE medidor_id=?', [$m['id']]) >= 20000) throw new Aviso('Este medidor está cheio. Crie outro.');
            $id = inserir('medidor_leituras', $n + ['perfil_id' => $perfil, 'medidor_id' => $m['id'], 'criado_por' => $u['id'], 'criado_em' => agora()]);
        }
        return ['id' => $id];
    });
}
function r_leitura_apagar(array $d, array $u, int $perfil): array
{
    q('DELETE FROM medidor_leituras WHERE id=? AND perfil_id=?', [numero($d, 'id'), $perfil]);
    return [];
}

/* ---------- talões ---------- */
function luz_conta_ler(array $d): array
{
    $n = ['mes' => luz_mes($d['mes'] ?? ''), 'de' => luz_dia($d, 'de'), 'ate' => luz_dia($d, 'ate'), 'leitura_de' => luz_wh($d, 'leitura_de'), 'leitura_ate' => luz_wh($d, 'leitura_ate'), 'consumo' => luz_wh($d, 'consumo'),
        'total' => luz_din($d, 'total'), 'ilum' => luz_din($d, 'ilum'), 'bandeira' => luz_din($d, 'bandeira'), 'outros' => luz_din($d, 'outros', -9999999999), 'vence' => luz_dia($d, 'vence'), 'proxima' => luz_dia($d, 'proxima')];
    if ($n['ate'] && $n['ate'] > hoje()) throw new Aviso('Esta data ainda não chegou.', 'ate');
    if ($n['de'] && $n['ate'] && ($n['de'] >= $n['ate'] || strtotime($n['ate']) - strtotime($n['de']) > 100 * 86400)) throw new Aviso('Confira as datas das leituras.', 'de');
    if ($n['proxima'] && $n['ate'] && $n['proxima'] <= $n['ate']) throw new Aviso('A próxima leitura vem depois da atual.', 'proxima');
    if ($n['consumo'] === null) {
        if ($n['leitura_de'] === null || $n['leitura_ate'] === null) throw new Aviso('Falta o consumo.', 'consumo');
        $n['consumo'] = $n['leitura_ate'] >= $n['leitura_de'] ? $n['leitura_ate'] - $n['leitura_de'] : luz_volta($n['leitura_de']) - $n['leitura_de'] + $n['leitura_ate'];
    }
    if ($n['consumo'] > 100000000) throw new Aviso('Confira o consumo.', 'consumo');
    if ($n['total'] !== null && $n['total'] < ($n['ilum'] ?? 0) + ($n['bandeira'] ?? 0)) throw new Aviso('O total é menor que as taxas.', 'total');
    return $n;
}
function r_talao_salvar(array $d, array $u, int $perfil): array
{
    $m = medidor_do_perfil($perfil, $d['medidor'] ?? 0);
    $n = luz_conta_ler($d);
    return transacao(function () use ($m, $n, $d, $u, $perfil) {
        um('SELECT id FROM medidores WHERE id=? FOR UPDATE', [$m['id']]);
        $id = numero($d, 'id');
        $ja = um('SELECT id FROM medidor_contas WHERE medidor_id=? AND mes=?', [$m['id'], $n['mes']]);
        if ($id && !um('SELECT 1 FROM medidor_contas WHERE id=? AND medidor_id=?', [$id, $m['id']])) throw new Aviso('Este talão não existe mais.');
        // O mesmo mês que já tinha só o consumo é completado; dois talões diferentes no mesmo mês, não.
        if ($id && $ja && $ja !== $id) throw new Aviso('Este mês já tem um talão.', 'mes');
        $antes = ($id ?: $ja) ? linha('SELECT total, lancamento_id FROM medidor_contas WHERE id=?', [$id ?: $ja]) : null;
        if ($antes) alterar('medidor_contas', $n, 'id=?', [$id = $id ?: $ja]);
        else $id = inserir('medidor_contas', $n + ['perfil_id' => $perfil, 'medidor_id' => $m['id'], 'criado_por' => $u['id'], 'criado_em' => agora()]);
        if (!$antes && ($l = numero($d, 'lancamento')) && consumo_despesas($perfil, [$l])) consumo_ligar($perfil, 'talao', $id, $l);   // voltou de um "Desfazer"
        // Já está nas despesas e ainda com o valor de antes: acompanha a correção.
        $mudou = $antes && consumo_acompanhar($perfil, $u, $antes['lancamento_id'], $antes['total'], $n['total']);
        $r = ['id' => $id, 'tarifa' => false, 'despesa' => $mudou, 'ligado' => (bool)consumo_despesas($perfil, [$antes['lancamento_id'] ?? 0])] + ($mudou ? cadastro($perfil) : []);
        if (!empty($d['usar']) && ($preco = luz_preco_conta($m, $n)) && $preco < 100000000) {
            $desde = $n['de'] ? date('Y-m-d', strtotime($n['de'] . ' +1 day')) : $n['mes'] . '-01';
            $t = luz_tarifa(linhas('SELECT * FROM medidor_tarifas WHERE medidor_id=? ORDER BY desde', [$m['id']]), $desde);
            // A iluminação do talão pode acompanhar o consumo; a tabela por faixa que a pessoa montou fica como está.
            $ilum = [];
            if ($n['ilum'] !== null && ($t['ilum_modo'] ?? '') !== 'faixas') {
                if ($k = luz_ilum_kwh(linhas('SELECT mes, consumo, ilum FROM medidor_contas WHERE medidor_id=? AND mes<=?', [$m['id'], $n['mes']]))) $ilum = ['ilum_modo' => 'kwh', 'ilum' => $k, 'faixas' => ''];
                elseif (!$t || $t['ilum_modo'] !== 'kwh' || !$n['consumo'] || abs($n['ilum'] * 1e7 / $n['consumo'] / max(1, $t['ilum']) - 1) >= .015) $ilum = ['ilum_modo' => 'fixo', 'ilum' => $n['ilum'], 'faixas' => ''];
            }
            $nova = ['modo' => 'cheio', 'preco' => $preco, 'tusd' => 0, 'te' => 0, 'icms' => 0, 'pis' => 0, 'cofins' => 0] + $ilum;
            if ($t && $t['desde'] === $desde) alterar('medidor_tarifas', $nova, 'id=?', [$t['id']]);
            else {
                unset($t['id'], $t['desde']);
                inserir('medidor_tarifas', $nova + ($t ?: LUZ_ADICIONAL) + ['perfil_id' => $perfil, 'medidor_id' => $m['id'], 'desde' => $desde]);
            }
            $r['tarifa'] = true;
        }
        return $r;
    });
}
/** Vários meses de uma vez: só consumo e valor, como no histórico do talão. O que já tinha detalhe continua com ele. */
function r_taloes_salvar(array $d, array $u, int $perfil): array
{
    $m = medidor_do_perfil($perfil, $d['medidor'] ?? 0);
    $n = 0;
    transacao(function () use ($d, $m, $u, $perfil, &$n) {
        um('SELECT id FROM medidores WHERE id=? FOR UPDATE', [$m['id']]);
        $ja = array_column(linhas('SELECT id, mes, consumo, total, ilum, bandeira, lancamento_id FROM medidor_contas WHERE medidor_id=?', [$m['id']]), null, 'mes');
        foreach (is_array($d['meses'] ?? null) ? array_slice($d['meses'], 0, 24) : [] as $x) {
            if (!is_array($x)) continue;
            $mes = luz_mes($x['mes'] ?? '');
            $c = luz_wh($x, 'consumo');
            $t = luz_din($x, 'total');
            if ($c === null) { if ($t !== null) throw new Aviso('Falta o consumo de ' . substr($mes, 5) . '/' . substr($mes, 0, 4) . '.'); continue; }
            if ($c > 100000000) throw new Aviso('Confira o consumo de ' . substr($mes, 5) . '/' . substr($mes, 0, 4) . '.');
            $v = $ja[$mes] ?? null;
            if ($v && $v['consumo'] === $c && $v['total'] === $t) continue;
            if ($v && $t !== null && $t < ($v['ilum'] ?? 0) + ($v['bandeira'] ?? 0)) throw new Aviso('O total de ' . substr($mes, 5) . '/' . substr($mes, 0, 4) . ' é menor que as taxas.');
            if ($v) {
                alterar('medidor_contas', ['consumo' => $c, 'total' => $t], 'id=?', [$v['id']]);
                consumo_acompanhar($perfil, $u, $v['lancamento_id'], $v['total'], $t);
            }
            else inserir('medidor_contas', ['perfil_id' => $perfil, 'medidor_id' => $m['id'], 'mes' => $mes, 'consumo' => $c, 'total' => $t, 'criado_por' => $u['id'], 'criado_em' => agora()]);
            $n++;
        }
    });
    return ['quantos' => $n];
}
function r_talao_apagar(array $d, array $u, int $perfil): array
{
    q('DELETE FROM medidor_contas WHERE id=? AND perfil_id=?', [numero($d, 'id'), $perfil]);
    return [];
}

/* ---------- tarifas ---------- */
function r_tarifa_salvar(array $d, array $u, int $perfil): array
{
    $m = medidor_do_perfil($perfil, $d['medidor'] ?? 0);
    $int = function (string $k, int $max) use ($d): int {
        $v = $d[$k] ?? 0;
        if (!is_int($v) || $v < 0 || $v > $max) throw new Aviso('Valor inválido.', $k);
        return $v;
    };
    $partes = ($d['modo'] ?? '') === 'partes';
    $n = ['desde' => data_ok($d['desde'] ?? '', 'desde'), 'modo' => $partes ? 'partes' : 'cheio', 'tusd' => $partes ? $int('tusd', 50000000) : 0, 'te' => $partes ? $int('te', 50000000) : 0, 'icms' => $partes ? $int('icms', 500000) : 0, 'pis' => $partes ? $int('pis', 200000) : 0, 'cofins' => $partes ? $int('cofins', 200000) : 0,
        'ilum_modo' => in_array($d['ilum_modo'] ?? '', ['faixas', 'kwh'], true) ? $d['ilum_modo'] : 'fixo', 'ilum' => 0, 'faixas' => '', 'amarela' => $int('amarela', 5000000), 'vermelha1' => $int('vermelha1', 5000000), 'vermelha2' => $int('vermelha2', 5000000)];
    $n['preco'] = $partes ? luz_com_imposto($n['tusd'] + $n['te'], $n) : $int('preco', 99999999);
    if (!$n['preco']) throw new Aviso('Falta o preço do kWh.', $partes ? 'tusd' : 'preco');
    if ($n['ilum_modo'] === 'fixo') $n['ilum'] = luz_din($d, 'ilum') ?? 0;
    elseif ($n['ilum_modo'] === 'kwh') $n['ilum'] = $int('ilum_kwh', 9999999);
    else {
        $fs = [];
        foreach (is_array($d['faixas'] ?? null) ? array_slice($d['faixas'], 0, 20) : [] as $f) if (is_array($f) && is_int($f[0] ?? null) && is_int($f[1] ?? null) && $f[0] > 0 && $f[0] <= 999999 && $f[1] >= 0 && $f[1] <= 9999999) $fs[$f[0]] = [$f[0], $f[1]];
        if (!$fs) throw new Aviso('Falta uma faixa da iluminação.', 'faixas');
        ksort($fs);
        $n['faixas'] = (string)json_encode(array_values($fs));
    }
    return transacao(function () use ($m, $n, $d, $perfil) {
        um('SELECT id FROM medidores WHERE id=? FOR UPDATE', [$m['id']]);
        $id = numero($d, 'id');
        if ($id && !um('SELECT 1 FROM medidor_tarifas WHERE id=? AND medidor_id=?', [$id, $m['id']])) throw new Aviso('Esta tarifa não existe mais.');
        $ja = um('SELECT id FROM medidor_tarifas WHERE medidor_id=? AND desde=? AND id<>?', [$m['id'], $n['desde'], $id]);
        if ($ja && $id) throw new Aviso('Já existe uma tarifa que começa neste dia.', 'desde');
        if ($id ?: $ja) alterar('medidor_tarifas', $n, 'id=?', [$id = $id ?: $ja]);
        else $id = inserir('medidor_tarifas', $n + ['perfil_id' => $perfil, 'medidor_id' => $m['id']]);
        return ['id' => $id];
    });
}
function r_tarifa_apagar(array $d, array $u, int $perfil): array
{
    q('DELETE FROM medidor_tarifas WHERE id=? AND perfil_id=?', [numero($d, 'id'), $perfil]);
    return [];
}
