<?php
declare(strict_types=1);
ini_set('display_errors', '0');
require __DIR__ . '/app/tudo.php';
if (!config()) { header('Location: instalar.php'); exit; }
// O aplicativo instalado mora em index.php: assim a administração pode ser instalada à parte.
if (str_ends_with((string)strtok((string)($_SERVER['REQUEST_URI'] ?? ''), '?'), '/')) {
    header('Cache-Control: no-store');
    header('Location: index.php' . (($_SERVER['QUERY_STRING'] ?? '') !== '' ? '?' . $_SERVER['QUERY_STRING'] : ''));
    exit;
}

$dados = ['ok' => true, 'dentro' => false];
$u = null;
try {
    if (esquema_pendente(db())) esquema_migrar(db());
    if ($u = sessao_usuario()) $dados = ['dentro' => true] + (!tranca($u) ? inicio_aberto($u)
        // Trancado, nenhum dado sai do servidor antes do PIN ou da digital.
        : ['trancado' => true, 'hoje' => hoje(), 'perfis' => [], 'contas' => [], 'categorias' => [], 'eu' => ['id' => $u['id'], 'nome' => $u['nome'], 'cor' => $u['cor'], 'foto' => $u['foto'], 'tema' => $u['tema'], 'pin' => $u['pin'] !== '', 'digital' => $u['digital'] > 0]]);
    else $dados += ['aberto' => in_array(regras()['cadastro'], ['aberto', 'aprovacao'], true), 'contato' => regras()['contato']];
} catch (Throwable $e) {
    if (!$e instanceof Aviso) registrar_falha($e);
    $dados['erro'] = $e instanceof Aviso ? $e->getMessage() : 'Algo deu errado. Tente de novo.';
}
$v = versao_info()['versao'];
$nonce = sorteio(12);
$perfil = 'pessoal';
if ($u && !empty($dados['trancado'])) $perfil = um('SELECT tipo FROM perfis WHERE id=?', [(int)$u['perfil_id']]) ?? 'pessoal';
foreach ($dados['perfis'] ?? [] as $p) if ($p['id'] === $dados['perfil']) $perfil = $p['tipo'];
header("Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-$nonce'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
header('Referrer-Policy: same-origin');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
$tema = $dados['eu']['tema'] ?? 'auto';
?><!DOCTYPE html>
<html lang="pt-BR" data-tema="<?= $tema ?>" data-perfil="<?= $perfil ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>VJ Finanças</title>
<meta name="robots" content="noindex">
<meta name="theme-color" content="#021346">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="VJ Finanças">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<link rel="icon" href="assets/img/favicon-32.png">
<link rel="apple-touch-icon" href="assets/img/apple-touch-icon.png">
<link rel="manifest" href="manifest.webmanifest" crossorigin="use-credentials">
<link rel="preload" href="assets/fontes/outfit.woff2" as="font" type="font/woff2" crossorigin>
<script nonce="<?= $nonce ?>">(function(h){var t=h.dataset.tema;<?php if (!$u): ?>try{t=localStorage.vjTema||t}catch(e){}<?php endif ?>h.dataset.tema=t;h.dataset.modo=t==='escuro'||(t==='auto'&&matchMedia('(prefers-color-scheme:dark)').matches)?'escuro':'claro'})(document.documentElement)</script>
<link rel="stylesheet" href="assets/css/vj.css?v=<?= $v ?>">
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="gm" x1=".8" y1="0" x2=".2" y2="1"><stop offset="0" stop-color="#00C882"/><stop offset="1" stop-color="#00806A"/></linearGradient>
</defs></svg>
<div id="app"></div>
<div class="abertura" id="abertura" aria-hidden="true">
<svg viewBox="190 140 644 574"><path class="v1" fill="#fff" d="M200 234h76c25 0 44 10 56 32l101 209-52 98-9 2z"/><path class="v2" fill="url(#gm)" d="M663 234.500h-71c-21 0-34 4.500-42 14.500L381 572l-8.500 3L413 659c49-57 94-122 145.500-222.500L511 465c-22 14-37 32-67 50 34-23 54-53 75-71l53-55c4-2 8-1 12 .5z"/><path class="j" fill="#fff" d="M761 310v220c0 110-81 172.500-190 172.500-41 0-77-8.500-107-25l49-74.500c17 9 37 14 62 14 55 0 86.500-32 86.500-87V415z"/><g class="seta"><path fill="#00C07F" d="M628 355 745 214l-40-22 117-39.500-9 121-31-30-141 155.500-51-8 23-41z"/><path fill="#00907A" d="m586 409 37 6-80 83z"/></g></svg>
<div class="nome"><span><b>VJ</b> Finanças</span></div>
<div class="lema">Seu dinheiro crescendo</div>
</div>
<noscript>Ative o JavaScript para usar o VJ Finanças.</noscript>
<script type="application/json" id="inicio"><?= json_encode($dados + ['v' => $v], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_INVALID_UTF8_SUBSTITUTE) ?></script>
<?php foreach (['lib/gsap.min', 'lib/qrcode', 'js/base', 'js/escolher', 'js/calculadora', 'js/graficos', 'js/digital', 'js/pin', 'js/foto', 'js/comprovantes', 'js/frase', 'js/lancar', 'js/detalhe', 'js/telas', 'js/cartoes', 'js/planos', 'js/relatorios', 'js/dois', 'js/espelho', 'js/mesa', 'js/saldo', 'js/proximos', 'js/fechamento', 'js/notas', 'js/energia', 'js/consumo', 'js/combustivel', 'js/importar', 'js/lembretes', 'js/pendentes', 'js/conversa', 'js/conta', 'js/zerar', 'js/copia', 'js/sobre', 'js/ajustes', 'js/entrada'] as $s): ?>
<script src="assets/<?= $s ?>.js?v=<?= $v ?>" defer></script>
<?php endforeach ?>
</body>
</html>
