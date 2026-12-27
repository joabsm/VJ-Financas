<?php
declare(strict_types=1);
/* PDF desenhado aqui mesmo, sem biblioteca. Medidas em pontos, com o zero no alto da folha A4. */
final class Pdf
{
    public const L = 595.28, A = 841.89;
    public float $y = 0;
    private array $paginas = [];
    private array $fontes;
    private string $s = '';
    public function __construct(private string $titulo) { $this->fontes = require __DIR__ . '/fontes/medidas.php'; }

    public function pagina(): void { if ($this->s !== '' || $this->paginas) $this->paginas[] = $this->s; $this->s = "\n"; }
    /** Escreve em todas as folhas, sabendo o número de cada uma. */
    public function emTodas(callable $f): void
    {
        $this->paginas[] = $this->s;
        $total = count($this->paginas);
        foreach ($this->paginas as $i => $p) { $this->s = $p; $f($i + 1, $total); $this->paginas[$i] = $this->s; }
        $this->s = '';
    }
    private static function n(float $v): string { return rtrim(rtrim(sprintf('%.2F', $v), '0'), '.') ?: '0'; }
    private static function cor(string $h): string { return implode(' ', array_map(fn($c) => self::n(hexdec($c) / 255), str_split(ltrim($h, '#'), 2))); }
    private static function ansi(string $t): string
    {
        $antes = mb_substitute_character();
        mb_substitute_character('none');
        $r = mb_convert_encoding(strtr($t, ['−' => '-', "\n" => ' ', "\t" => ' ']), 'Windows-1252', 'UTF-8');
        mb_substitute_character($antes);
        return (string)preg_replace('/[\x00-\x1F\x7F]/', '', $r);
    }
    public function largura(string $t, string $fonte, float $tam): float
    {
        $s = 0;
        foreach (unpack('C*', self::ansi($t)) ?: [] as $b) $s += $this->fontes[$fonte]['larg'][$b - 32] ?? 0;
        return $s * $tam / 1000;
    }
    public function caber(string $t, string $fonte, float $tam, float $max): string
    {
        if ($this->largura($t, $fonte, $tam) <= $max) return $t;
        while ($t !== '' && $this->largura($t . '…', $fonte, $tam) > $max) $t = mb_substr($t, 0, -1);
        return rtrim($t) . '…';
    }
    public function texto(float $x, float $y, string $t, string $fonte = 'texto', float $tam = 9.5, string $cor = '#0B1B3F', string $lado = 'e', ?float $max = null): void
    {
        if ($max !== null) $t = $this->caber($t, $fonte, $tam, $max);
        if ($lado !== 'e') $x -= $this->largura($t, $fonte, $tam) / ($lado === 'c' ? 2 : 1);
        $this->s .= 'BT ' . self::cor($cor) . " rg /$fonte " . self::n($tam) . ' Tf ' . self::n($x) . ' ' . self::n(self::A - $y) . ' Td (' . strtr(self::ansi($t), ['\\' => '\\\\', '(' => '\\(', ')' => '\\)']) . ") Tj ET\n";
    }
    public function ret(float $x, float $y, float $l, float $a, string $cor, float $r = 0, bool $soTopo = false): void
    {
        if ($l <= 0 || $a <= 0) return;
        $r = min($r, $l / 2, $soTopo ? $a : $a / 2);
        $y0 = self::A - $y;
        $y1 = $y0 - $a;
        $n = fn(float ...$v) => implode(' ', array_map(fn($q) => self::n($q), $v));
        $this->s .= self::cor($cor) . ' rg ';
        if ($r <= 0) { $this->s .= $n($x, $y1, $l, $a) . " re f\n"; return; }
        $k = $r * .4477;
        $b = $soTopo ? 0 : $r;
        $h = $soTopo ? 0 : $k;
        $this->s .= $n($x + $r, $y0) . ' m ' . $n($x + $l - $r, $y0) . ' l ' . $n($x + $l - $k, $y0, $x + $l, $y0 - $k, $x + $l, $y0 - $r) . ' c ' . $n($x + $l, $y1 + $b) . ' l ' . $n($x + $l, $y1 + $h, $x + $l - $h, $y1, $x + $l - $b, $y1) . ' c '
            . $n($x + $b, $y1) . ' l ' . $n($x + $h, $y1, $x, $y1 + $h, $x, $y1 + $b) . ' c ' . $n($x, $y0 - $r) . ' l ' . $n($x, $y0 - $k, $x + $k, $y0, $x + $r, $y0) . " c f\n";
    }
    public function linha(array $p, string $cor, float $esp = .6, string $tracejado = ''): void
    {
        if (count($p) < 2) return;
        $this->s .= self::cor($cor) . ' RG ' . self::n($esp) . " w 1 J 1 j [$tracejado] 0 d ";
        foreach ($p as $i => [$x, $y]) $this->s .= self::n($x) . ' ' . self::n(self::A - $y) . ($i ? ' l ' : ' m ');
        $this->s .= "S\n";
    }
    /** Caminho de SVG (m l h v c z). $e = escala; o ponto (ox, oy) do desenho cai em (x, y). */
    public function svg(string $d, string $cor, float $x, float $y, float $e, float $ox, float $oy): void
    {
        preg_match_all('/([a-zA-Z])|(-?(?:\d+\.?\d*|\.\d+))/', $d, $m, PREG_SET_ORDER);
        $t = array_column($m, 0);
        $P = fn(float $a, float $b) => self::n($x + ($a - $ox) * $e) . ' ' . self::n(self::A - ($y + ($b - $oy) * $e));
        $px = $py = $sx = $sy = 0.0;
        $c = '';
        $this->s .= self::cor($cor) . ' rg ';
        for ($i = 0; $i < count($t);) {
            if (ctype_alpha($t[$i])) $c = $t[$i++];
            $rel = ctype_lower($c);
            $g = function () use (&$i, $t) { return (float)$t[$i++]; };
            switch (strtolower($c)) {
                case 'm': case 'l':
                    $a = $g() + ($rel ? $px : 0); $b = $g() + ($rel ? $py : 0);
                    $this->s .= $P($a, $b) . (strtolower($c) === 'm' ? ' m ' : ' l ');
                    if (strtolower($c) === 'm') { [$sx, $sy] = [$a, $b]; $c = $rel ? 'l' : 'L'; }
                    [$px, $py] = [$a, $b];
                    break;
                case 'h': $px = $g() + ($rel ? $px : 0); $this->s .= $P($px, $py) . ' l '; break;
                case 'v': $py = $g() + ($rel ? $py : 0); $this->s .= $P($px, $py) . ' l '; break;
                case 'c':
                    $v = [];
                    for ($k = 0; $k < 3; $k++) $v[] = [$g() + ($rel ? $px : 0), $g() + ($rel ? $py : 0)];
                    $this->s .= $P(...$v[0]) . ' ' . $P(...$v[1]) . ' ' . $P(...$v[2]) . ' c ';
                    [$px, $py] = $v[2];
                    break;
                default: $this->s .= 'h '; [$px, $py] = [$sx, $sy];
            }
        }
        $this->s .= "f\n";
    }
    public function gerar(): string
    {
        if ($this->s !== '') { $this->paginas[] = $this->s; $this->s = ''; }
        $o = [1 => '<</Type/Catalog/Pages 2 0 R/Lang(pt-BR)/ViewerPreferences<</DisplayDocTitle true>>>>', 2 => ''];
        $novo = function (string $c) use (&$o) { $o[] = $c; return array_key_last($o); };
        $fluxo = fn(string $c, string $extra = '') => '<</Length ' . strlen($z = (string)gzcompress($c, 9)) . "/Filter/FlateDecode$extra>>\nstream\n$z\nendstream";
        $uni = $novo($fluxo($this->unicode()));
        $fs = '';
        foreach ($this->fontes as $k => $f) {
            $ttf = (string)file_get_contents(__DIR__ . "/fontes/$k.ttf");
            $arq = $novo($fluxo($ttf, '/Length1 ' . strlen($ttf)));
            $desc = $novo("<</Type/FontDescriptor/FontName/{$f['nome']}/Flags 32/FontBBox[" . implode(' ', $f['caixa']) . "]/ItalicAngle 0/Ascent {$f['sobe']}/Descent {$f['desce']}/CapHeight {$f['maiusc']}/StemV 80/FontFile2 $arq 0 R>>");
            $fs .= "/$k " . $novo("<</Type/Font/Subtype/TrueType/BaseFont/{$f['nome']}/Encoding/WinAnsiEncoding/FirstChar 32/LastChar 255/Widths[" . implode(' ', $f['larg']) . "]/FontDescriptor $desc 0 R/ToUnicode $uni 0 R>>") . ' 0 R';
        }
        $kids = [];
        foreach ($this->paginas as $p) {
            $c = $novo($fluxo($p));
            $kids[] = $novo('<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' . self::L . ' ' . self::A . "]/Resources<</Font<<$fs>>>>/Contents $c 0 R>>") . ' 0 R';
        }
        $o[2] = '<</Type/Pages/Count ' . count($kids) . '/Kids[' . implode(' ', $kids) . ']>>';
        $info = $novo('<</Title<FEFF' . strtoupper(bin2hex(mb_convert_encoding($this->titulo, 'UTF-16BE', 'UTF-8'))) . '>/Creator(VJ Financas)/CreationDate(D:' . date('YmdHis') . '-03\'00\')>>');
        $r = "%PDF-1.5\n%\xE2\xE3\xCF\xD3\n";
        $pos = [];
        foreach ($o as $n => $c) { $pos[$n] = strlen($r); $r .= "$n 0 obj\n$c\nendobj\n"; }
        $x = strlen($r);
        $r .= 'xref' . "\n0 " . (count($o) + 1) . "\n0000000000 65535 f \n";
        foreach ($pos as $p) $r .= sprintf("%010d 00000 n \n", $p);
        return $r . 'trailer<</Size ' . (count($o) + 1) . "/Root 1 0 R/Info $info 0 R>>\nstartxref\n$x\n%%EOF\n";
    }
    /** Para copiar e buscar texto no PDF com os acentos certos. */
    private function unicode(): string
    {
        $l = [];
        for ($b = 32; $b < 256; $b++) if ($b !== 127 && ($u = @mb_convert_encoding(chr($b), 'UTF-16BE', 'Windows-1252'))) $l[] = sprintf('<%02X> <%s>', $b, strtoupper(bin2hex($u)));
        $s = "/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo <</Registry (Adobe)/Ordering (UCS)/Supplement 0>> def /CMapName /VJ def /CMapType 2 def 1 begincodespacerange <00> <FF> endcodespacerange\n";
        foreach (array_chunk($l, 100) as $g) $s .= count($g) . " beginbfchar\n" . implode("\n", $g) . "\nendbfchar\n";
        return $s . 'endcmap CMapName currentdict /CMap defineresource pop end end';
    }
}

/* ---------- o relatório ---------- */
function relatorio_pdf(array $r, array $x, array $lista): string
{
    $T = '#0B1B3F'; $S = '#53617E'; $F = '#DDE5EF'; $V = '#00A96B'; $R = '#C8323E';
    $topo = $x['conjunto'] ? '#00604A' : '#021346';
    $E = 40; $D = Pdf::L - 40; $W = $D - $E;
    $din = fn(int $c) => ($c < 0 ? '-' : '') . number_format(abs($c) / 100, 2, ',', '.');
    $curto = fn(int $c) => ($a = abs($c) / 100) >= 1_000_000 ? rtrim(rtrim(number_format($a / 1_000_000, 1, ',', ''), '0'), ',') . ' mi' : ($a >= 1000 ? rtrim(rtrim(number_format($a / 1000, 1, ',', ''), '0'), ',') . ' mil' : (string)(int)round($a));
    $var = fn(int $n, int $v) => $v <= 0 || !$r['compara'] ? '' : (($p = (int)round(($n / $v - 1) * 100)) > 0 ? '+' : '') . (abs($p) > 999 ? ($p > 0 ? '999' : '-999') : $p) . '%';
    $t = $r['totais'];
    $a = $r['antes'];
    $nc = $x['nomes']['categorias'];
    $p = new Pdf('VJ Finanças: ' . $r['titulo']);
    $p->pagina();

    $p->ret(0, 0, Pdf::L, 122, $topo);
    $b = [40, 25, .083];
    $p->svg('M200 234h76c25 0 44 10 56 32l101 209-52 98-9 2z', '#FFFFFF', $b[0], $b[1], $b[2], 200, 170);
    $p->svg('M663 234.5h-71c-21 0-34 4.5-42 14.5L381 572l-8.5 3L413 659c49-57 94-122 145.5-222.5L511 465c-22 14-37 32-67 50 34-23 54-53 75-71l53-55c4-2 8-1 12 .5z', '#00B377', $b[0], $b[1], $b[2], 200, 170);
    $p->svg('M761 310v220c0 110-81 172.5-190 172.5-41 0-77-8.5-107-25l49-74.5c17 9 37 14 62 14 55 0 86.5-32 86.5-87V415z', '#FFFFFF', $b[0], $b[1], $b[2], 200, 170);
    $p->svg('M628 355 745 214l-40-22 117-39.5-9 121-31-30-141 155.5-51-8 23-41z', '#00C882', $b[0], $b[1], $b[2], 200, 170);
    $p->texto(104, 53, 'VJ Finanças', 'titulo', 15, '#FFFFFF');
    $p->texto($D, 50, $x['perfil'], 'forte', 11, '#FFFFFF', 'd');
    $p->texto($E, 102, $r['titulo'], 'titulo', 22, '#FFFFFF');
    $temAntes = $a['receitas'] || $a['despesas'];
    $p->texto($D, 69, ($r['base'] === 'pago' ? 'Só o que foi pago' : 'Com pendentes') . ($temAntes ? ', antes: ' . mb_strtolower($r['titulo_antes']) : ''), 'texto', 9.5, '#FFFFFF', 'd');

    // Números principais
    $sobra = $t['receitas'] - $t['despesas'];
    foreach ([['Receitas', $t['receitas'], $a['receitas'], 1], ['Despesas', $t['despesas'], $a['despesas'], -1], ['Sobra', $sobra, $a['receitas'] - $a['despesas'], 0], ['Saldo no fim', $t['saldo'], null, 0]] as $i => [$n, $v, $ant, $bom]) {
        $cx = $E + $i * $W / 4;
        if ($i) $p->linha([[$cx - 12, 146], [$cx - 12, 192]], $F);
        $p->texto($cx, 153, $n, 'texto', 9.5, $S);
        $p->texto($cx, 173, $din($v), 'titulo', mb_strlen($din($v)) > 12 ? 13 : 16, $v < 0 ? $R : $T);
        if ($ant !== null && !$temAntes) continue;
        if ($ant !== null) {
            $q = $bom ? $var($v, $ant) : '';
            if ($q !== '') { $c = ($v - $ant) * $bom; $p->texto($cx, 190, $q, 'forte', 9, $c > 0 ? '#007A53' : ($c < 0 ? $R : $S)); }
            $p->texto($cx + ($q !== '' ? $p->largura($q, 'forte', 9) + 5 : 0), 190, 'antes ' . $din($ant), 'texto', 9, $S);
        } else $p->texto($cx, 190, 'início ' . $din($t['saldo_inicial']), 'texto', 9, $S);
    }
    $p->y = 222;
    $falta = fn(float $h) => $p->y + $h > Pdf::A - 48;
    $nova = function () use ($p) { $p->pagina(); $p->y = 46; };
    $secao = function (string $nome, float $junto) use ($p, $falta, $nova, $E, $T) { if ($falta($junto + 24)) $nova(); $p->texto($E, $p->y + 10, $nome, 'titulo', 13, $T); $p->y += 22; };
    $cab = function (array $cols) use ($p, $S, $F, $E, $D) { foreach ($cols as [$cx, $n, $lado]) $p->texto($cx, $p->y + 9, $n, 'texto', 8.5, $S, $lado); $p->y += 14; $p->linha([[$E, $p->y], [$D, $p->y]], $F); };

    // Gráfico: pares por mês, ou a curva do gasto quando é um mês só
    $legenda = function (array $l) use ($p, $D, $S) { $lx = $D; foreach (array_reverse($l) as [$n, $c]) { $lx -= $p->largura($n, 'texto', 8.5); $p->texto($lx, $p->y - 11, $n, 'texto', 8.5, $S); $lx -= 11; $p->ret($lx, $p->y - 18, 7, 7, $c, 2); $lx -= 12; } };
    $eixo = function (int $min, int $max, float $h, float $y0) use ($p, $E, $D, $F, $S, $curto): callable {
        $passo = 10 ** floor(log10(max(1, $max - $min)));
        foreach ([.2, .25, .5, 1, 2, 5] as $k) if (($max - $min) / ($passo * $k) <= 4) { $passo *= $k; break; }
        $passo = max(1, (int)$passo);
        $lo = (int)floor($min / $passo) * $passo;
        $hi = max($lo + $passo, (int)ceil($max / $passo) * $passo);
        $Y = fn(float $v) => $y0 + $h - ($v - $lo) / ($hi - $lo) * $h;
        for ($v = $lo; $v <= $hi; $v += $passo) { $p->linha([[$E + 38, $Y($v)], [$D, $Y($v)]], $v === 0 ? '#9CABC9' : $F, .5); $p->texto($E + 32, $Y($v) + 3, ($v < 0 ? '-' : '') . $curto($v), 'texto', 8, $S, 'd'); }
        return $Y;
    };
    $H = 128;
    if ($r['dias']) {
        $g = $r['dias'];
        if (max([0, ...$g['agora'], ...$g['antes']]) > 0) {
            $secao('Despesas somadas dia a dia', $H + 30);
            $legenda([[$r['titulo'], $R], [$r['titulo_antes'], '#9CABC9']]);
            $y0 = $p->y;
            $Y = $eixo(0, max(1, ...$g['agora'], ...$g['antes']), $H, $y0);
            $n = max(count($g['agora']), count($g['antes']), 2);
            $X = fn(int $i) => $E + 44 + $i / ($n - 1) * ($W - 50);
            $pts = fn(array $l) => array_map(fn($v, $i) => [$X($i), $Y($v)], $l, array_keys($l));
            $p->linha($pts($g['antes']), '#9CABC9', 1.5);
            $p->linha($pts($g['agora']), $R, 2);
            $u = count($g['agora']) - 1;
            $p->ret($X($u) - 3.5, $Y($g['agora'][$u]) - 3.5, 7, 7, $R, 3.5);
            foreach ([1, 5, 10, 15, 20, 25, $n] as $d) if ($d <= $n && ($d === $n || $n - $d > 2)) $p->texto($X($d - 1), $y0 + $H + 13, (string)$d, 'texto', 8, $S, 'c');
            $p->y = $y0 + $H + 32;
        }
    } elseif (array_filter($r['meses'], fn($m) => $m['receitas'] || $m['despesas'])) {
        $secao('Receitas e despesas', $H + 30);
        $legenda([['Receitas', $V], ['Despesas', $R]]);
        $y0 = $p->y;
        $Y = $eixo(0, max(1, ...array_column($r['meses'], 'receitas'), ...array_column($r['meses'], 'despesas')), $H, $y0);
        $n = count($r['meses']);
        $faixa = ($W - 44) / $n;
        $bl = min(20, ($faixa - 6) / 2 - 1);
        foreach ($r['meses'] as $i => $m) {
            $c = $E + 44 + $faixa * ($i + .5);
            foreach ([['receitas', $V, $c - $bl - 1], ['despesas', $R, $c + 1]] as [$k, $cor, $bx]) if ($m[$k] > 0) $p->ret($bx, $Y($m[$k]), $bl, max(1, $Y(0) - $Y($m[$k])), $cor, 3, true);
            if ($n <= 13 || $i % 2 === 0) $p->texto($c, $y0 + $H + 13, mb_strtolower(mb_substr(MESES_NOME[(int)substr($m['mes'], 5) - 1], 0, 3)) . ($n > 12 ? '/' . substr($m['mes'], 2, 2) : ''), 'texto', 8, $S, 'c');
        }
        $p->y = $y0 + $H + 32;

        $c = [$E + 230, $E + 320, $E + 415, $D];
        $secao('Mês a mês', 50);
        $topoM = fn() => $cab([[$E, 'Mês', 'e'], [$c[0], 'Receitas', 'd'], [$c[1], 'Despesas', 'd'], [$c[2], 'Sobra', 'd'], [$c[3], 'Saldo no fim', 'd']]);
        $topoM();
        foreach ($r['meses'] as $m) {
            if ($falta(17)) { $nova(); $topoM(); }
            $yy = $p->y + 12;
            [$an, $me] = explode('-', $m['mes']);
            $p->texto($E, $yy, MESES_NOME[$me - 1] . " de $an");
            foreach ([$m['receitas'], $m['despesas'], $m['receitas'] - $m['despesas'], $m['saldo']] as $i => $v) $p->texto($c[$i], $yy, $din($v), 'texto', 9.5, $v < 0 ? $R : $T, 'd');
            $p->y += 17;
            $p->linha([[$E, $p->y], [$D, $p->y]], $F, .4);
        }
        $yy = $p->y + 13;
        $p->texto($E, $yy, 'Média por mês', 'forte');
        foreach ([$t['receitas'], $t['despesas'], $sobra] as $i => $v) $p->texto($c[$i], $yy, $din((int)round($v / $n)), 'forte', 9.5, $v < 0 ? $R : $T, 'd');
        $p->y += 36;
    }

    // Categorias
    foreach (['despesa' => ['Despesas por categoria', $t['despesas'], -1], 'receita' => ['Receitas por categoria', $t['receitas'], 1]] as $k => [$nome, $tot, $bom]) {
        if (!$r['categorias'][$k]) continue;
        $c = [$E + 190, $E + 368, $E + 408, $E + 470, $D];
        $secao($nome, 56);
        $topoC = fn() => $cab([[$E, 'Categoria', 'e'], [$c[1], 'Valor', 'd'], [$c[2], 'Parte', 'd'], [$c[3], 'Antes', 'd'], [$c[4], 'Variação', 'd']]);
        $topoC();
        $max = max(1, ...array_column($r['categorias'][$k], 'valor'));
        foreach ($r['categorias'][$k] as $i) {
            $subs = array_filter($i['subs'], fn($s) => $s['valor'] && $s['id'] !== $i['id']);
            if ($falta(19 + ($subs ? 14 : 0))) { $nova(); $topoC(); }
            $yy = $p->y + 13;
            $n = $nc[$i['id']] ?? $nc[0];
            $p->ret($E, $yy - 7, 8, 8, $n['cor'], 2.5);
            $p->texto($E + 15, $yy, $n['nome'], 'forte', 9.5, $T, 'e', 168);
            $p->ret($c[0], $yy - 5.5, max(0, $i['valor'] / $max) * 100, 5, $n['cor'], 2.5);
            $p->texto($c[1], $yy, $din($i['valor']), 'forte', 9.5, $T, 'd');
            $p->texto($c[2], $yy, $tot > 0 && $i['valor'] > 0 ? round($i['valor'] / $tot * 100) . '%' : '', 'texto', 9.5, $S, 'd');
            $p->texto($c[3], $yy, $din($i['antes']), 'texto', 9.5, $S, 'd');
            $q = $i['antes'] > 0 ? $var($i['valor'], $i['antes']) : '';
            $dif = ($i['valor'] - $i['antes']) * $bom;
            $p->texto($c[4], $yy, $q, 'texto', 9.5, $q === '' || !$dif ? $S : ($dif > 0 ? '#007A53' : $R), 'd');
            $p->y += 19;
            foreach ($subs as $s) {
                if ($falta(14)) { $nova(); $topoC(); }
                $p->texto($E + 15, $p->y + 9, $nc[$s['id']]['nome'] ?? '', 'texto', 9, $S, 'e', 168);
                $p->texto($c[1], $p->y + 9, $din($s['valor']), 'texto', 9, $S, 'd');
                $p->texto($c[3], $p->y + 9, $din($s['antes']), 'texto', 9, $S, 'd');
                $p->y += 14;
            }
            $p->linha([[$E, $p->y + ($subs ? 2 : 0)], [$D, $p->y + ($subs ? 2 : 0)]], $F, .4);
            if ($subs) $p->y += 2;
        }
        $p->y += 24;
    }

    // Previsto x realizado: só quando algum valor mudou
    $z = $r['realizado'];
    if ($z['mudou']) {
        $c = [$E + 230, $E + 320, $E + 415, $D];
        $secao('Previsto x realizado', 70);
        $cab([[$E, '', 'e'], [$c[0], 'Previsto', 'd'], [$c[1], 'Realizado', 'd'], [$c[2], 'Falta', 'd'], [$c[3], 'Diferença', 'd']]);
        $sinal = fn(int $v) => ($v > 0 ? '+' : '') . $din($v);
        foreach (['despesa' => ['Despesas', -1], 'receita' => ['Receitas', 1]] as $k => [$nome, $bom]) {
            $i = $z[$k];
            $dif = $i['feito'] + $i['falta'] - $i['previsto'];
            $p->texto($E, $p->y + 12, $nome, 'forte');
            foreach ([$i['previsto'], $i['feito'], $i['falta']] as $n => $v) $p->texto($c[$n], $p->y + 12, $din($v), 'texto', 9.5, $T, 'd');
            $p->texto($c[3], $p->y + 12, $dif ? $sinal($dif) : '', 'forte', 9.5, $dif * $bom > 0 ? '#007A53' : $R, 'd');
            $p->y += 17;
            $p->linha([[$E, $p->y], [$D, $p->y]], $F, .4);
        }
        $p->y += 8;
        $topoP = fn() => $cab([[$E, 'O que mudou', 'e'], [$c[1], 'Previsto', 'd'], [$c[2], 'Realizado', 'd'], [$c[3], 'Diferença', 'd']]);
        $topoP();
        foreach (array_slice($z['mudou'], 0, 15) as $i) {
            if ($falta(17)) { $nova(); $topoP(); }
            $p->texto($E, $p->y + 12, $i['descricao'], 'texto', 9.5, $T, 'e', 200);
            $p->texto($c[1], $p->y + 12, $din($i['valor'] - $i['dif']), 'texto', 9.5, $S, 'd');
            $p->texto($c[2], $p->y + 12, $din($i['valor']), 'texto', 9.5, $T, 'd');
            $p->texto($c[3], $p->y + 12, $sinal($i['dif']), 'forte', 9.5, ($i['dif'] > 0) === ($i['tipo'] === 'receita') ? '#007A53' : $R, 'd');
            $p->y += 17;
            $p->linha([[$E, $p->y], [$D, $p->y]], $F, .4);
        }
        $p->y += 24;
    }

    // De onde saiu
    if ($r['origens']) {
        $secao('De onde saiu', 40);
        $max = max(1, ...array_column($r['origens'], 'valor'));
        foreach ($r['origens'] as $o) {
            if ($falta(19)) $nova();
            $n = $o['cartao_id'] ? $x['nomes']['cartoes'][$o['cartao_id']] ?? null : ($x['nomes']['contas'][$o['conta_id']] ?? null);
            $yy = $p->y + 13;
            $p->texto($E, $yy, ($n['nome'] ?? '') . ($o['cartao_id'] ? ' (cartão)' : ''), 'texto', 9.5, $T, 'e', 180);
            $p->ret($E + 190, $yy - 5.5, max(0, $o['valor'] / $max) * 180, 5, $n['cor'] ?? $S, 2.5);
            $p->texto($D, $yy, $din($o['valor']), 'forte', 9.5, $T, 'd');
            $p->y += 19;
            $p->linha([[$E, $p->y], [$D, $p->y]], $F, .4);
        }
        $p->y += 24;
    }

    // Lançamentos
    if ($lista) {
        $secao('Lançamentos', 60);
        $c = [$E + 48, $E + 226, $E + 330, $D];
        $topoL = fn() => $cab([[$E, 'Data', 'e'], [$c[0], 'Descrição', 'e'], [$c[1], 'Categoria', 'e'], [$c[2], 'Conta ou cartão', 'e'], [$c[3], 'Valor', 'd']]);
        $topoL();
        $ano = substr($r['de'], 0, 4) !== substr($r['ate'], 0, 4);
        foreach ($lista as $i) {
            if ($falta(16)) { $nova(); $topoL(); }
            $yy = $p->y + 11.5;
            $q = $i['especie'] === 'pagamento' ? $nc[ADIANTADO] : ($nc[$i['categoria_id'] ?? 0] ?? $nc[0]);
            $n = $i['cartao_id'] ? $x['nomes']['cartoes'][$i['cartao_id']] ?? null : ($x['nomes']['contas'][$i['conta_id']] ?? null);
            $p->texto($E, $yy, substr($i['ref'], 8) . '/' . substr($i['ref'], 5, 2) . ($ano ? '/' . substr($i['ref'], 2, 2) : ''), 'texto', 9, $S);
            $p->texto($c[0], $yy, $i['descricao'] . ($i['repeticao'] === 'parcelada' ? " ({$i['numero']}/{$i['total']})" : ''), 'texto', 9, $T, 'e', 170);
            $p->texto($c[1], $yy, $q['nome'], 'texto', 9, $S, 'e', 98);
            $p->texto($c[2], $yy, ($n['nome'] ?? ''), 'texto', 9, $S, 'e', 86);
            $p->texto($c[3], $yy, ($i['tipo'] === 'receita' ? '+ ' : '') . $din((int)$i['valor']), $i['pago'] ? 'forte' : 'texto', 9, $i['tipo'] === 'receita' ? '#007A53' : $T, 'd');
            if (!$i['pago']) $p->texto($c[3] - 64, $yy, 'pendente', 'texto', 7.5, '#A65B00', 'd');
            $p->y += 16;
            $p->linha([[$E, $p->y], [$D, $p->y]], $F, .4);
        }
    }
    if (!$t['receitas'] && !$t['despesas'] && !$r['categorias']['despesa'] && !$r['categorias']['receita']) $p->texto(Pdf::L / 2, $p->y + 60, 'Nada neste período', 'forte', 12, $S, 'c');
    $p->emTodas(function (int $i, int $n) use ($p, $E, $D, $S, $x) {
        $p->texto($E, Pdf::A - 24, "Feito por {$x['por']} em " . date('d/m/Y H:i'), 'texto', 8, $S);
        $p->texto($D, Pdf::A - 24, "$i de $n", 'texto', 8, $S, 'd');
    });
    return $p->gerar();
}
