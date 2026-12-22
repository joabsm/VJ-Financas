<?php
declare(strict_types=1);
ini_set('display_errors', '0');
foreach (['nucleo', 'esquema', 'acesso', 'perfis', 'financas', 'atualizador'] as $m) require_once __DIR__ . "/app/$m.php";
/* Baixa os dados em um zip. */
try {
    $u = sessao_usuario();
    if (!$u || !$u['admin'] || !in_array($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin', ['same-origin', 'none'], true)) { header('Location: ./'); exit; }
    $sql = at_pasta(TEMP) . '/baixar-' . bin2hex(random_bytes(8)) . '.sql';
    at_exportar($sql);
    $z = new ZipArchive();
    $z->open("$sql.zip", ZipArchive::CREATE | ZipArchive::OVERWRITE);
    $z->addFile($sql, 'vj-financas.sql');
    $z->close();
    header('Content-Type: application/zip');
    header('Content-Disposition: attachment; filename="vj-financas-' . date('Y-m-d') . '.zip"');
    header('Content-Length: ' . filesize("$sql.zip"));
    header('Cache-Control: no-store');
    readfile("$sql.zip");
} catch (Throwable $e) {
    registrar_falha($e);
    header('Location: ./');
} finally {
    if (isset($sql)) { @unlink($sql); @unlink("$sql.zip"); }
}
