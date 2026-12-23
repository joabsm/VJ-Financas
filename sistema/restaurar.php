<?php
declare(strict_types=1);
/* Volta a versão anterior quando a nova não abre. Só funciona com a chave criada durante a atualização. */
$dados = __DIR__ . '/dados';
$raiz = __DIR__;
$fim = function (bool $ok): never { header('Content-Type: application/json'); header('Cache-Control: no-store'); echo json_encode(['ok' => $ok]); exit; };
$v = json_decode((string)@file_get_contents("$dados/volta.json"), true);
$d = json_decode((string)file_get_contents('php://input'), true);
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !is_array($v) || ($v['ate'] ?? 0) < time() || !hash_equals((string)$v['chave'], hash('sha256', (string)($d['chave'] ?? '')))) $fim(false);
$z = new ZipArchive();
if (!preg_match('/^v[\w.-]+\.zip$/', (string)$v['copia']) || $z->open("$dados/copias/{$v['copia']}") !== true) $fim(false);
$ok = true;
$novos = array_keys((array)(json_decode((string)@file_get_contents("$raiz/versao.json"), true)['arquivos'] ?? []));
$velhos = [];
for ($i = 0; $i < $z->numFiles; $i++) {
    $n = (string)$z->getNameIndex($i);
    if (!str_starts_with($n, 'arquivos/') || str_contains($n, '..')) continue;
    $r = substr($n, 9);
    if ($r === '' || (str_starts_with($r, 'dados/') && $r !== 'dados/.htaccess')) continue;
    $velhos[] = $r;
    @mkdir(dirname("$raiz/$r"), 0755, true);
    $ok = @file_put_contents("$raiz/$r.novo", (string)$z->getFromIndex($i)) !== false && @rename("$raiz/$r.novo", "$raiz/$r") && $ok;
    if (function_exists('opcache_invalidate')) @opcache_invalidate("$raiz/$r", true);
}
// O que só existia na versão que falhou não fica para trás.
if ($ok) foreach (array_diff($novos, $velhos) as $r) if (preg_match('#^(?!dados/)[\w./-]+$#', (string)$r) && !str_contains((string)$r, '..')) @unlink("$raiz/$r");
if ($ok) @unlink("$dados/volta.json");
$fim($ok);
