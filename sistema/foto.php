<?php
declare(strict_types=1);
ini_set('display_errors', '0');
foreach (['nucleo', 'acesso'] as $m) require_once __DIR__ . "/app/$m.php";
/* Foto de perfil: só para a própria pessoa e para quem divide um perfil com ela. */
$f = null;
try {
    $id = (int)($_GET['u'] ?? 0);
    $u = sessao_usuario();
    if ($u && ((int)$u['id'] === $id || um('SELECT 1 FROM perfil_membros a JOIN perfil_membros b ON b.perfil_id=a.perfil_id AND b.usuario_id=? AND b.ativo=1 WHERE a.usuario_id=? AND a.ativo=1 LIMIT 1', [$id, $u['id']])))
        $f = linha('SELECT tipo, dados FROM fotos WHERE usuario_id=?', [$id]);
} catch (Throwable $e) {
    if (!$e instanceof Aviso) registrar_falha($e);
}
header('X-Content-Type-Options: nosniff');
if (!$f) { http_response_code(404); header('Cache-Control: no-store'); exit; }
header('Content-Type: ' . $f['tipo']);
header('Cache-Control: private, max-age=31536000, immutable');
echo base64_decode($f['dados']);
