<?php
declare(strict_types=1);
ini_set('display_errors', '0');
require __DIR__ . '/app/tudo.php';
/* Entrega um comprovante: só com a sessão de quem pediu o bilhete, por dois minutos. */
$k = null;
try {
    $u = sessao_usuario();
    $b = is_string($_GET['b'] ?? null) ? $_GET['b'] : '';
    if ($u && $b !== '' && ($v = um("SELECT valor FROM desafios WHERE id=? AND tipo='comprovante' AND usuario_id=? AND expira_em > ?", [$b, $u['id'], agora()])))
        $k = linha('SELECT k.* FROM comprovantes k JOIN perfil_membros m ON m.perfil_id=k.perfil_id AND m.usuario_id=? AND m.ativo=1 WHERE k.id=?', [$u['id'], (int)$v]);
} catch (Throwable $e) {
    if (!$e instanceof Aviso) registrar_falha($e);
}
$arq = $k ? comprovantes_pasta($k['perfil_id']) . '/' . basename($k['arquivo']) : '';
header('X-Content-Type-Options: nosniff');
header('Cache-Control: private, no-store');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; object-src 'self'");
if (!$k || !is_file($arq)) { http_response_code(404); exit; }
$pdf = $k['tipo'] === 'pdf';
header('Content-Type: ' . ($pdf ? 'application/pdf' : 'image/jpeg'));
header('Content-Length: ' . filesize($arq));
header('Content-Disposition: ' . (isset($_GET['baixar']) ? 'attachment' : 'inline') . "; filename=\"comprovante." . ($pdf ? 'pdf' : 'jpg') . "\"; filename*=UTF-8''" . rawurlencode($k['nome'] . ($pdf ? '.pdf' : '.jpg')));
readfile($arq);
