<?php
declare(strict_types=1);
ini_set('display_errors', '0');
require __DIR__ . '/../app/tudo.php';
if (!config()) { header('Location: ../instalar.php'); exit; }

$dados = ['ok' => true, 'dentro' => false, 'base' => '../'];
try {
    if (esquema_pendente(db())) esquema_migrar(db());
    if ($u = painel_sessao()) $dados = ['dentro' => true] + p_inicio([], $u) + $dados;
    else $dados += ['ativo' => (bool)um('SELECT 1 FROM painel_acesso LIMIT 1')];
} catch (Throwable $e) {
    if (!$e instanceof Aviso) registrar_falha($e);
    $dados['erro'] = $e instanceof Aviso ? $e->getMessage() : 'Algo deu errado. Tente de novo.';
}
$v = versao_info()['versao'];
$nonce = sorteio(12);
header("Content-Security-Policy: default-src 'none'; script-src 'self' 'nonce-$nonce'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'");
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow, noarchive');
header('Referrer-Policy: no-referrer');
header('Cross-Origin-Opener-Policy: same-origin');
header('Cross-Origin-Resource-Policy: same-origin');
header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()');
header('Cache-Control: no-store');
?><!DOCTYPE html>
<html lang="pt-BR" data-tema="auto" data-perfil="painel">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Administração VJ Finanças</title>
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#1C1440">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="VJ Admin">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="icon" href="../assets/img/painel-32.png">
<link rel="apple-touch-icon" href="../assets/img/painel-apple.png">
<link rel="manifest" href="app.webmanifest" crossorigin="use-credentials">
<script nonce="<?= $nonce ?>">if(!isSecureContext)location.replace(location.href.replace('http:','https:'));(function(h){var t='auto';try{t=localStorage.vjTema||t}catch(e){}h.dataset.tema=t;h.dataset.modo=t==='escuro'||(t==='auto'&&matchMedia('(prefers-color-scheme:dark)').matches)?'escuro':'claro'})(document.documentElement)</script>
<link rel="stylesheet" href="../assets/css/vj.css?v=<?= $v ?>">
<link rel="stylesheet" href="../assets/css/painel.css?v=<?= $v ?>">
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="gm" x1=".8" y1="0" x2=".2" y2="1"><stop offset="0" stop-color="#00C882"/><stop offset="1" stop-color="#00806A"/></linearGradient>
</defs></svg>
<div id="app"></div>
<noscript>Ative o JavaScript para abrir a administração.</noscript>
<script type="application/json" id="inicio"><?= json_encode($dados + ['v' => $v], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_INVALID_UTF8_SUBSTITUTE) ?></script>
<?php foreach (['lib/gsap.min', 'lib/qrcode', 'js/base', 'js/escolher', 'js/calculadora', 'js/conversa', 'js/sobre', 'js/painel'] as $s): ?>
<script src="../assets/<?= $s ?>.js?v=<?= $v ?>" defer></script>
<?php endforeach ?>
</body>
</html>
