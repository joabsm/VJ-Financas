<?php
declare(strict_types=1);
/* Planilha .xlsx de verdade, sem biblioteca: textos entram como texto (nunca viram fórmula) e os totais são fórmulas. */
final class Planilha
{
    // fonte, preenchimento, borda, formato, alinhamento
    private const ESTILOS = ['texto' => 1, 'titulo' => 2, 'cab' => 3, 'cab_d' => 4, 'data' => 5, 'din' => 6, 'din_b' => 7, 'pct' => 8, 'forte' => 9, 'leve' => 10, 'mes' => 11, 'pct_b' => 12, 'sub' => 13, 'quebra' => 14];
    private array $folhas = [];
    public function __construct(private string $cor) {}

    /** Cada célula: null, ou [estilo, valor] ou [estilo, valor calculado, fórmula]. */
    public function folha(string $nome, array $larguras, array $linhas, int $cabecalho = 0, bool $filtro = false): void
    {
        $x = '';
        $colunas = count($larguras);
        foreach ($linhas as $i => $l) {
            $n = $i + 1;
            $c = '';
            foreach (array_values($l) as $k => $v) {
                if ($v === null) continue;
                $ref = self::coluna($k) . $n;
                $s = self::ESTILOS[$v[0]];
                $val = $v[1];
                if (isset($v[2])) $c .= "<c r=\"$ref\" s=\"$s\"" . (is_string($val) ? ' t="str"' : '') . '><f>' . self::esc($v[2]) . '</f><v>' . self::esc((string)$val) . '</v></c>';
                elseif ($val === null || $val === '') $c .= "<c r=\"$ref\" s=\"$s\"/>";
                elseif (is_string($val)) $c .= "<c r=\"$ref\" s=\"$s\" t=\"inlineStr\"><is><t xml:space=\"preserve\">" . self::esc($val) . '</t></is></c>';
                else $c .= "<c r=\"$ref\" s=\"$s\"><v>" . (is_float($val) ? rtrim(rtrim(sprintf('%.6F', $val), '0'), '.') : $val) . '</v></c>';
            }
            $x .= "<row r=\"$n\"" . ($n === 1 && ($l[0][0] ?? '') === 'titulo' ? ' ht="26" customHeight="1"' : '') . ">$c</row>";
        }
        $cols = '';
        foreach ($larguras as $k => $w) $cols .= '<col min="' . ($k + 1) . '" max="' . ($k + 1) . "\" width=\"$w\" customWidth=\"1\"/>";
        $fixa = $cabecalho ? "<pane ySplit=\"$cabecalho\" topLeftCell=\"A" . ($cabecalho + 1) . '" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>' : '';
        $area = 'A' . $cabecalho . ':' . self::coluna($colunas - 1) . count($linhas);
        $this->folhas[] = ['nome' => $nome, 'filtro' => $filtro && count($linhas) > $cabecalho ? $area : '', 'cab' => $cabecalho, 'xml' => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><tabColor rgb="FF' . $this->cor . '"/><pageSetUpPr fitToPage="1"/></sheetPr>'
            . '<sheetViews><sheetView workbookViewId="0" showGridLines="0"' . (!$this->folhas ? ' tabSelected="1"' : '') . ">$fixa</sheetView></sheetViews><sheetFormatPr defaultRowHeight=\"17\" customHeight=\"1\"/><cols>$cols</cols><sheetData>$x</sheetData>"
            . ($filtro && count($linhas) > $cabecalho ? "<autoFilter ref=\"$area\"/>" : '') . '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="' . ($colunas > 7 ? 'landscape' : 'portrait') . '" fitToWidth="1" fitToHeight="0"/></worksheet>'];
    }
    public static function coluna(int $k): string { return ($k > 25 ? chr(64 + intdiv($k, 26)) : '') . chr(65 + $k % 26); }
    /** Dias desde 30/12/1899, como o Excel guarda. */
    public static function data(string $d): int { return (int)(new DateTimeImmutable('1899-12-30'))->diff(new DateTimeImmutable($d))->days; }
    private static function esc(string $s): string { return htmlspecialchars((string)preg_replace('/[^\x09\x0A\x0D\x20-\x{D7FF}\x{E000}-\x{FFFD}\x{10000}-\x{10FFFF}]/u', '', $s), ENT_XML1 | ENT_QUOTES, 'UTF-8'); }

    public function gerar(): string
    {
        $arq = at_pasta(TEMP) . '/planilha-' . bin2hex(random_bytes(8)) . '.xlsx';
        $z = new ZipArchive();
        if ($z->open($arq, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) throw new RuntimeException('Sem espaço para a planilha');
        try {
            $tipos = $rels = $abas = $nomes = '';
            foreach ($this->folhas as $i => $f) {
                $n = $i + 1;
                $tipos .= "<Override PartName=\"/xl/worksheets/sheet$n.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>";
                $rels .= "<Relationship Id=\"rId$n\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet$n.xml\"/>";
                $abas .= '<sheet name="' . self::esc($f['nome']) . "\" sheetId=\"$n\" r:id=\"rId$n\"/>";
                $fixo = fn(string $a) => preg_replace('/([A-Z]+)(\d+)/', '\$$1\$$2', $a);
                if ($f['filtro']) $nomes .= "<definedName name=\"_xlnm._FilterDatabase\" localSheetId=\"$i\" hidden=\"1\">'" . self::esc($f['nome']) . "'!" . $fixo($f['filtro']) . '</definedName>';
                if ($f['cab']) $nomes .= "<definedName name=\"_xlnm.Print_Titles\" localSheetId=\"$i\">'" . self::esc($f['nome']) . "'!\$1:\${$f['cab']}</definedName>";
                $z->addFromString("xl/worksheets/sheet$n.xml", $f['xml']);
            }
            $n = count($this->folhas) + 1;
            $topo = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
            $z->addFromString('[Content_Types].xml', "$topo<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\"/>$tipos</Types>");
            $z->addFromString('_rels/.rels', "$topo<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>");
            $z->addFromString('xl/workbook.xml', "$topo<workbook xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><bookViews><workbookView activeTab=\"0\"/></bookViews><sheets>$abas</sheets>" . ($nomes ? "<definedNames>$nomes</definedNames>" : '') . '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>');
            $z->addFromString('xl/_rels/workbook.xml.rels', "$topo<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">$rels<Relationship Id=\"rId$n\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/></Relationships>");
            $z->addFromString('xl/styles.xml', $topo . $this->estilos());
            $z->close();
            return (string)file_get_contents($arq);
        } finally { @unlink($arq); }
    }
    private function estilos(): string
    {
        $f = fn(string $extra, string $cor = '0B1B3F', int $t = 11) => "<font>$extra<sz val=\"$t\"/><color rgb=\"FF$cor\"/><name val=\"Calibri\"/><family val=\"2\"/></font>";
        $xf = fn(int $fo, int $pr = 0, int $bo = 0, int $fmt = 0, string $al = '') => "<xf numFmtId=\"$fmt\" fontId=\"$fo\" fillId=\"$pr\" borderId=\"$bo\" xfId=\"0\" applyNumberFormat=\"1\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment vertical=\"center\"$al/></xf>";
        $d = ' horizontal="right"';
        return '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="4"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\ #,##0.00;[Red]\-&quot;R$&quot;\ #,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/><numFmt numFmtId="166" formatCode="mm/yyyy"/><numFmt numFmtId="167" formatCode="0.0%"/></numFmts>'
            . '<fonts count="6">' . $f('') . $f('<b/>') . $f('<b/>', $this->cor, 18) . $f('<b/>', 'FFFFFF') . $f('', '53617E') . $f('', '53617E', 10) . '</fonts>'
            . '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF' . $this->cor . '"/><bgColor indexed="64"/></patternFill></fill></fills>'
            . '<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFDDE5EF"/></bottom><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF' . $this->cor . '"/></top><bottom/><diagonal/></border></borders>'
            . '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="15">'
            . $xf(0) . $xf(0, 0, 1) . $xf(2) . $xf(3, 2) . $xf(3, 2, 0, 0, $d) . $xf(0, 0, 1, 165, ' horizontal="left"') . $xf(0, 0, 1, 164) . $xf(1, 0, 2, 164) . $xf(0, 0, 1, 167) . $xf(1, 0, 2) . $xf(4) . $xf(0, 0, 1, 166, ' horizontal="left"') . $xf(1, 0, 2, 167) . $xf(5, 0, 1, 0, ' indent="1"') . $xf(0, 0, 1, 0, ' wrapText="1"')
            . '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    }
}

function relatorio_planilha(array $r, array $x, array $lista): string
{
    $p = new Planilha($x['conjunto'] ? '00604A' : '021346');
    $nc = $x['nomes']['categorias'];
    $v = fn(int $c) => $c / 100;
    $t = $r['totais'];
    $a = $r['antes'];
    $fim = max(2, count($lista) + 1);
    $L = "'Lançamentos'!";
    [$DT, $TI, $CA, $SU, $VA] = array_map(fn($c) => "$L\$$c\$2:\$$c\$$fim", ['A', 'B', 'D', 'E', 'G']);
    $soma = fn(string $tipo) => "SUMIFS($VA,$TI,\"$tipo\")";
    $var = fn(int $novo, int $velho, string $c, string $d) => ['pct', $velho ? $novo / $velho - 1 : '', "IF($d=0,\"\",$c/$d-1)"];

    // Resumo
    $l = [[['titulo', $r['titulo']]], [['leve', $x['perfil'] . ($r['base'] === 'pago' ? ', só o que foi pago' : ', com pendentes')]], [],
        [['cab', ''], ['cab_d', $r['titulo']], ['cab_d', $r['titulo_antes']], ['cab_d', 'Variação']],
        [['texto', 'Receitas'], ['din', $v($t['receitas']), $soma('Receita')], ['din', $v($a['receitas'])], $var($t['receitas'], $a['receitas'], 'B5', 'C5')],
        [['texto', 'Despesas'], ['din', $v($t['despesas']), $soma('Despesa')], ['din', $v($a['despesas'])], $var($t['despesas'], $a['despesas'], 'B6', 'C6')],
        [['forte', 'Sobra'], ['din_b', $v($t['receitas'] - $t['despesas']), 'B5-B6'], ['din_b', $v($a['receitas'] - $a['despesas']), 'C5-C6'], ['pct_b', '']], [],
        [['texto', 'Saldo no início'], ['din', $v($t['saldo_inicial'])]], [['texto', 'Saldo no fim'], ['din', $v($t['saldo'])]], [],
        [['cab', 'Mês'], ['cab_d', 'Receitas'], ['cab_d', 'Despesas'], ['cab_d', 'Sobra'], ['cab_d', 'Saldo no fim']]];
    $m0 = count($l) + 1;
    foreach ($r['meses'] as $m) {
        $n = count($l) + 1;
        $ini = Planilha::data($m['mes'] . '-01');
        $f = fn(string $tipo) => "SUMIFS($VA,$TI,\"$tipo\",$DT,\">=\"&A$n,$DT,\"<=\"&EOMONTH(A$n,0))";
        $l[] = [['mes', $ini], ['din', $v($m['receitas']), $f('Receita')], ['din', $v($m['despesas']), $f('Despesa')], ['din', $v($m['receitas'] - $m['despesas']), "B$n-C$n"], ['din', $v($m['saldo'])]];
    }
    if (count($r['meses']) > 1) {
        $u = count($l);
        $k = count($r['meses']);
        $l[] = [['forte', 'Total'], ['din_b', $v($t['receitas']), "SUM(B$m0:B$u)"], ['din_b', $v($t['despesas']), "SUM(C$m0:C$u)"], ['din_b', $v($t['receitas'] - $t['despesas']), "SUM(D$m0:D$u)"], ['forte', '']];
        $l[] = [['forte', 'Média por mês'], ['din_b', $t['receitas'] / 100 / $k, "AVERAGE(B$m0:B$u)"], ['din_b', $t['despesas'] / 100 / $k, "AVERAGE(C$m0:C$u)"], ['din_b', ($t['receitas'] - $t['despesas']) / 100 / $k, "AVERAGE(D$m0:D$u)"], ['forte', '']];
    }
    $p->folha('Resumo', [30, 20, 20, 18, 18], $l);

    // Categorias
    $l = [[['cab', 'Tipo'], ['cab', 'Categoria'], ['cab', 'Subcategoria'], ['cab_d', 'Valor'], ['cab_d', 'Parte'], ['cab_d', $r['titulo_antes']], ['cab_d', 'Diferença']]];
    // Nome repetido ou com sinal que o Excel lê como regra: vai só o valor, sem fórmula.
    $nomes = array_count_values(array_map(fn($c) => ($c['pai_id'] ?? 0) . mb_strtolower($c['nome']), $nc));
    $da = fn(int $id, string $f) => ($c = $nc[$id] ?? null) && $nomes[($c['pai_id'] ?? 0) . mb_strtolower($c['nome'])] === 1 && !preg_match('/^[<>=]|[*?~]/', $c['nome']) ? $f : null;
    foreach (['despesa' => ['Despesa', 'despesas', 'B6'], 'receita' => ['Receita', 'receitas', 'B5']] as $k => [$tipo, $tot, $cel]) foreach ($r['categorias'][$k] as $c) {
        $n = count($l) + 1;
        $l[] = [['texto', $tipo], ['texto', $nc[$c['id']]['nome'] ?? 'Sem categoria'], ['texto', ''], ['din', $v($c['valor']), $da($c['id'], "SUMIFS($VA,$TI,A$n,$CA,B$n)")], ['pct', $t[$tot] ? $c['valor'] / $t[$tot] : '', "IF(Resumo!\$" . $cel[0] . '$' . $cel[1] . "=0,\"\",D$n/Resumo!\$" . $cel[0] . '$' . $cel[1] . ')'], ['din', $v($c['antes'])], ['din', $v($c['valor'] - $c['antes']), "D$n-F$n"]];
        foreach ($c['subs'] as $s) if ($s['id'] !== $c['id']) {
            $n = count($l) + 1;
            $l[] = [['sub', $tipo], ['sub', $nc[$c['id']]['nome'] ?? ''], ['sub', $nc[$s['id']]['nome'] ?? ''], ['din', $v($s['valor']), $da($c['id'], '') === null ? null : $da($s['id'], "SUMIFS($VA,$TI,A$n,$CA,B$n,$SU,C$n)")], ['pct', ''], ['din', $v($s['antes'])], ['din', $v($s['valor'] - $s['antes']), "D$n-F$n"]];
        }
    }
    $p->folha('Categorias', [12, 26, 24, 17, 11, 22, 17], $l, 1, true);

    // Lançamentos
    $l = [[['cab', 'Data'], ['cab', 'Tipo'], ['cab', 'Descrição'], ['cab', 'Categoria'], ['cab', 'Subcategoria'], ['cab', 'Conta ou cartão'], ['cab_d', 'Valor'], ['cab', 'Situação'], ['cab', 'Lançado para'], ['cab', 'Parcela'], ['cab', 'Observação'], ['cab_d', 'Previsto'], ['cab_d', 'Diferença']]];
    $pes = $x['dois']['pessoas'] ?? [];
    $nome = fn(int $id) => explode(' ', array_column($pes, 'nome', 'id')[$id] ?? 'Os dois')[0];
    if ($pes) array_push($l[0], ['cab', 'Quem pagou'], ['cab_d', 'Parte de ' . $nome($pes[0]['id'])], ['cab_d', 'Parte de ' . $nome($pes[1]['id'])]);
    foreach ($lista as $i) {
        $c = $i['especie'] === 'pagamento' ? $nc[ADIANTADO] : ($nc[$i['categoria_id'] ?? 0] ?? $nc[0]);
        $pai = $c['pai_id'] ? $nc[$c['pai_id']] ?? null : null;
        $conta = $i['cartao_id'] ? $x['nomes']['cartoes'][$i['cartao_id']]['nome'] ?? '' : ($x['nomes']['contas'][$i['conta_id']]['nome'] ?? '');
        $tr = $i['tipo'] === 'transferencia';
        $l[] = [['data', Planilha::data($i['ref'])], ['texto', ['receita' => 'Receita', 'despesa' => 'Despesa', 'transferencia' => 'Transferência'][$i['tipo']]], ['texto', $i['descricao']], ['texto', $tr ? '' : ($pai['nome'] ?? $c['nome'])], ['texto', $pai ? $c['nome'] : ''],
            ['texto', $conta . ($tr ? ' para ' . ($x['nomes']['contas'][$i['conta_destino_id']]['nome'] ?? '') : '')], ['din', $v((int)$i['valor'])], ['texto', $i['pago'] ? ($i['tipo'] === 'receita' ? 'Recebido' : 'Pago') : 'Pendente'], ['data', Planilha::data($i['data'])],
            ['texto', $i['repeticao'] === 'parcelada' ? "{$i['numero']} de {$i['total']}" : ($i['repeticao'] === 'fixa' ? 'Fixa' : '')], ['texto', (string)$i['obs']],
            ...($tr || $i['especie'] !== '' ? [['texto', ''], ['texto', '']] : [['din', $v($pv = $i['previsto'] === null ? (int)$i['valor'] : $i['previsto'] - (int)$i['parcial'])], ['din', $v((int)$i['valor'] - $pv), 'G' . ($n = count($l) + 1) . "-L$n"]])];
        if ($pes) {
            [$q, $pt] = $x['dois']['linhas'][$i['id']] ?? [null, null];
            array_push($l[array_key_last($l)], ['texto', $q === null ? '' : $nome($q)], ['din', $pt ? $v($pt[0]) : ''], ['din', $pt ? $v($pt[1]) : '']);
        }
    }
    $p->folha('Lançamentos', [12, 14, 38, 22, 20, 28, 16, 12, 14, 11, 34, 16, 14, ...($pes ? [14, 17, 17] : [])], $l, 1, true);
    return $p->gerar();
}
