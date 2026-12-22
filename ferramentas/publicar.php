<?php
/*
 * Prepara uma versão para publicar.
 *   php ferramentas/publicar.php 1.0.1 "O que mudou" "Outra mudança"
 * Confere a sintaxe e os limites da hospedagem, e grava sistema/versao.json com a conferência de cada arquivo.
 */
$raiz = dirname(__DIR__) . '/sistema';
$versao = $argv[1] ?? '';
if (!preg_match('/^\d+\.\d+\.\d+$/', $versao)) exit("Informe a versão, por exemplo 1.0.1\n");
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
if ($erros) exit(implode("\n", $erros) . "\n");
ksort($arquivos);
file_put_contents("$raiz/versao.json", json_encode(['versao' => $versao, 'data' => date('Y-m-d'), 'php' => '8.0.0', 'novidades' => array_slice($argv, 2), 'arquivos' => $arquivos],
    JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n");
echo "Versão $versao pronta: " . count($arquivos) . " arquivos\n";
