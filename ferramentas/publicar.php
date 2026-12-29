<?php
/*
 * Prepara uma versão para publicar.
 *   php -d disable_functions= ferramentas/publicar.php "O que mudou" "Outra mudança"
 * A versão sai sozinha: o último número vai até 15 e vira o do meio; o do meio vai até 15 e vira o primeiro, que não tem teto.
 *   1.12.1, 1.12.2 ... 1.12.15, 1.13.0 ... 1.15.15, 2.0.0
 * O que começa com "Administração:" só aparece no histórico de quem administra.
 * Confere a sintaxe e os limites da hospedagem, grava o histórico e o sistema/versao.json com a conferência de cada arquivo.
 */
function proxima(string $v): string
{
    [$a, $b, $c] = array_map('intval', explode('.', $v));
    if (++$c > 15) { $c = 0; $b++; }
    if ($b > 15) { $b = 0; $a++; }
    return "$a.$b.$c";
}
/** Classes com regra própria (.x) que também aparecem junto ou dentro de outra (.y.x, .y .x): uma muda a aparência da outra sem aviso. */
function classes_cruzadas(string $css): array
{
    // Peças feitas para viver dentro das outras.
    $pecas = ['ic', 'n', 'rs', 'bt', 'chip', 'selo', 'item', 'papel', 'pe', 'seg', 'campo', 'recado', 'disco', 'sub', 'meio', 'fim', 'fio', 'pessoa', 'redondo', 'folha', 'forma', 'pagina', 'hero', 'trio', 'bloco', 'nota', 'vazio'];
    $solta = $junto = [];
    foreach (preg_split('/[{},]/', (string)preg_replace(['~/\*.*?\*/~s', '/\{[^{}]*\}/'], ['', '{'], $css)) ?: [] as $x) {
        if (!preg_match_all('/\.([a-zA-Z][\w-]*)/', $x = trim($x), $m)) continue;
        if ($x === '.' . $m[1][0]) $solta[$x] = true;
        else foreach (array_diff(array_slice($m[1], 1), $pecas) as $c) $junto[".$c"][] = $x;
    }
    return array_intersect_key($junto, $solta);
}
date_default_timezone_set('America/Fortaleza');
if (realpath($_SERVER['SCRIPT_FILENAME']) !== __FILE__) return;   // só a conta, para os testes
$raiz = dirname(__DIR__) . '/sistema';
$novidades = array_slice($argv, 1);
if (!$novidades || preg_match('/^\d+\.\d+\.\d+$/', $novidades[0])) exit("Diga o que mudou. A versão é calculada sozinha.\n");
// O histórico manda: rodar de novo antes de publicar troca o texto da mesma versão, não pula número.
$arqHist = "$raiz/app/historico.json";
$hist = json_decode((string)file_get_contents($arqHist), true) ?: exit("Histórico ilegível\n");
$publicada = json_decode((string)shell_exec('git -C ' . escapeshellarg($raiz) . ' show HEAD:sistema/versao.json 2>/dev/null'), true)['versao'] ?? exit("Não achei a versão publicada\n");
$versao = proxima($publicada);
$hist = array_values(array_filter($hist, fn($v) => version_compare($v['versao'], $versao, '<')));
array_unshift($hist, ['versao' => $versao, 'data' => date('Y-m-d'), 'itens' => $novidades]);
file_put_contents($arqHist, json_encode($hist, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
$arquivos = [];
$erros = [];
foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($raiz, FilesystemIterator::SKIP_DOTS)) as $f) {
    $r = str_replace('\\', '/', substr($f->getPathname(), strlen($raiz) + 1));
    if ($r === 'versao.json' || (str_starts_with($r, 'dados/') && $r !== 'dados/.htaccess')) continue;
    $limite = match (true) { basename($r) === '.htaccess' => 10_000, (bool)preg_match('/\.(php|js|html)$/', $r) => 1_000_000, default => 10_000_000 };
    if ($f->getSize() > $limite) $erros[] = "$r passa do limite do InfinityFree";
    if (str_ends_with($r, '.php')) {
        try { token_get_all(file_get_contents($f->getPathname()), TOKEN_PARSE); } catch (ParseError $e) { $erros[] = "$r linha {$e->getLine()}: {$e->getMessage()}"; }
    }
    $arquivos[$r] = hash_file('sha256', $f->getPathname());
}
// O app inteiro carrega junto: duas funções com o mesmo nome derrubam tudo, e a sintaxe de cada arquivo não acusa.
$funcoes = [];
foreach (glob("$raiz/app/*.php") as $f) if (preg_match_all('/^function &?(\w+)/m', file_get_contents($f), $m)) foreach ($m[1] as $n) { if (isset($funcoes[$n])) $erros[] = "$n() está em " . basename($f) . " e em {$funcoes[$n]}"; $funcoes[$n] = basename($f); }
// O mesmo vale para o que cada página carrega de JavaScript: ali o segundo nome toma o lugar do primeiro, sem erro nenhum.
foreach (['index.php', 'painel/index.php'] as $pg) {
    $nomes = [];
    if (!preg_match_all("~'(js/[\\w-]+)'~", (string)file_get_contents("$raiz/$pg"), $m)) { $erros[] = "Não achei os scripts de $pg"; continue; }
    foreach ($m[1] as $s) if (preg_match_all('/^(?:async )?(?:function\*? ?|const |let |var |class )([\w$]+)/m', (string)file_get_contents("$raiz/assets/$s.js"), $j)) foreach ($j[1] as $n) { if (isset($nomes[$n])) $erros[] = "$n está em $s.js e em {$nomes[$n]}.js ($pg)"; $nomes[$n] = $s; }
}
if ($erros) exit(implode("\n", $erros) . "\n");
// Só avisa, e só do que esta versão trouxe: às vezes o cruzamento é de propósito.
$cssAntes = classes_cruzadas((string)shell_exec('git -C ' . escapeshellarg($raiz) . ' show HEAD:sistema/assets/css/vj.css 2>/dev/null'));
foreach (classes_cruzadas((string)file_get_contents("$raiz/assets/css/vj.css")) as $c => $onde) if ($n = array_diff($onde, $cssAntes[$c] ?? [])) echo "Confira a classe $c, usada em mais de um lugar: " . implode(' | ', array_slice(array_unique($n), 0, 4)) . "\n";
ksort($arquivos);
file_put_contents("$raiz/versao.json", json_encode(['versao' => $versao, 'data' => date('Y-m-d'), 'php' => '8.0.0', 'novidades' => $novidades, 'arquivos' => $arquivos],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
echo "Versão $versao pronta: " . count($arquivos) . " arquivos\n";
