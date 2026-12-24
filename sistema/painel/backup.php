<?php
declare(strict_types=1);
ini_set('display_errors', '0');
require __DIR__ . '/../app/tudo.php';
/* Baixa todos os dados em um zip. Só com o painel aberto e um bilhete de uso único, válido por um minuto. */
try {
    $u = painel_sessao();
    $b = (string)($_GET['b'] ?? '');
    $vale = $u && q("DELETE FROM desafios WHERE id=? AND tipo='backup' AND usuario_id=? AND expira_em > ?", [$b, $u['id'], agora()])->rowCount() === 1;
    if (!$vale) { header('Location: ./'); exit; }
    @set_time_limit(120);
    $sql = at_pasta(TEMP) . '/baixar-' . bin2hex(random_bytes(8)) . '.sql';
    at_exportar($sql);
    $z = new ZipArchive();
    $z->open("$sql.zip", ZipArchive::CREATE | ZipArchive::OVERWRITE);
    $z->addFile($sql, 'vj-financas.sql');
    // Os comprovantes já são comprimidos: guardar sem comprimir de novo deixa rápido.
    foreach (linhas('SELECT perfil_id, arquivo, tipo FROM comprovantes') as $k) {
        $a = comprovantes_pasta($k['perfil_id']) . '/' . basename($k['arquivo']);
        if (is_file($a) && $z->addFile($a, $n = "comprovantes/{$k['perfil_id']}/" . basename($k['arquivo']))) $z->setCompressionName($n, ZipArchive::CM_STORE);
    }
    foreach (linhas("SELECT chamado_id, anexo FROM mensagens WHERE anexo<>''") as $k) {
        $a = suporte_pasta((int)$k['chamado_id']) . '/' . basename($k['anexo']);
        if (is_file($a) && $z->addFile($a, $n = "suporte/$k[chamado_id]/" . basename($k['anexo']))) $z->setCompressionName($n, ZipArchive::CM_STORE);
    }
    $z->close();
    header('Content-Type: application/zip');
    header('Content-Disposition: attachment; filename="vj-financas-' . date('Y-m-d') . '.zip"');
    header('Content-Length: ' . filesize("$sql.zip"));
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    readfile("$sql.zip");
} catch (Throwable $e) {
    registrar_falha($e);
    header('Location: ./');
} finally {
    if (isset($sql)) { @unlink($sql); @unlink("$sql.zip"); }
}
