<?php
declare(strict_types=1);
ini_set('display_errors', '0');
foreach (['nucleo', 'esquema', 'acesso', 'perfis', 'financas', 'cartoes', 'planos'] as $m) require_once __DIR__ . "/app/$m.php";

/* Instalador: só abre enquanto não existe config.php. */
if (config()) { header('Location: ./'); exit; }

$falta = [];
if (PHP_VERSION_ID < 80000) $falta[] = 'PHP 8 ou mais novo';
foreach (['pdo_mysql' => 'MySQL', 'curl' => 'cURL', 'zip' => 'Zip', 'openssl' => 'OpenSSL', 'mbstring' => 'mbstring'] as $x => $n) if (!extension_loaded($x)) $falta[] = $n;
if (!is_writable(DADOS)) $falta[] = 'permissão de escrita na pasta dados';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    ob_start();
    $tirar = fn(array $r) => [ob_end_clean(), responder($r)];
    try {
        if ($falta) throw new Aviso('Falta: ' . implode(', ', $falta) . '.');
        if (($_SERVER['HTTP_X_VJ'] ?? '') !== '1') throw new Aviso('Pedido inválido.');
        $d = json_decode((string)file_get_contents('php://input'), true) ?: [];
        $c = ['servidor' => preg_replace('/[^A-Za-z0-9.:_-]/', '', txt($d, 'servidor', 120, true, 'Servidor')), 'banco' => preg_replace('/[^A-Za-z0-9_-]/', '', txt($d, 'banco', 80, true, 'Banco')),
            'usuario' => txt($d, 'usuario', 80, true, 'Usuário'), 'senha' => (string)($d['senha_banco'] ?? ''), 'fuso' => 'America/Fortaleza'];
        if (str_contains($c['servidor'], ':')) $c['servidor'] = str_replace(':', ';port=', $c['servidor']);
        try {
            $pdo = conectar($c);
        } catch (PDOException $e) {
            $n = (int)($e->errorInfo[1] ?? $e->getCode());
            throw match ($n) {
                1044, 1049 => new Aviso('Banco não encontrado. Confira o nome completo.', 'banco'),
                1045 => new Aviso('Usuário ou senha do banco incorretos.', 'senha_banco'),
                default => new Aviso('Servidor do banco não respondeu. Confira o endereço.', 'servidor'),
            };
        }
        db($pdo);
        esquema_migrar($pdo);
        $jaTem = (int)um('SELECT COUNT(*) FROM usuarios') > 0;
        if (empty($d['criar']) && !$jaTem) { $tirar(['ok' => true, 'passo' => 'conta']); }
        $codigo = '';
        if (!$jaTem) [$id, $codigo] = transacao(fn() => usuario_criar($d, true));
        $php = "<?php\nreturn " . var_export($c, true) . ";\n";
        if (@file_put_contents(DADOS . '/config.php', $php, LOCK_EX) === false) throw new Aviso('Sem permissão para gravar na pasta dados.');
        if (function_exists('opcache_invalidate')) @opcache_invalidate(DADOS . '/config.php', true);
        if (!$jaTem) sessao_criar($id, true);
        $tirar(['ok' => true, 'passo' => 'pronto', 'codigo' => $codigo]);
    } catch (Aviso $e) {
        $tirar(['ok' => false, 'erro' => $e->getMessage(), 'campo' => $e->campo]);
    } catch (Throwable $e) {
        registrar_falha($e);
        $tirar(['ok' => false, 'erro' => 'Não foi possível instalar. ' . ($e instanceof PDOException ? 'O banco recusou a criação das tabelas.' : 'Tente de novo.')]);
    }
}
$v = versao_info()['versao'];
$nonce = sorteio(12);
header("Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-$nonce'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
header('Cache-Control: no-store');
?><!DOCTYPE html>
<html lang="pt-BR" data-tema="auto" data-perfil="pessoal">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Instalar VJ Finanças</title><meta name="robots" content="noindex"><meta name="theme-color" content="#021346">
<link rel="icon" href="assets/img/favicon-32.png">
<script nonce="<?= $nonce ?>">document.documentElement.dataset.modo=matchMedia('(prefers-color-scheme:dark)').matches?'escuro':'claro'</script>
<link rel="stylesheet" href="assets/css/vj.css?v=<?= $v ?>"></head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="gm" x1=".8" y1="0" x2=".2" y2="1"><stop offset="0" stop-color="#00C882"/><stop offset="1" stop-color="#00806A"/></linearGradient></defs></svg>
<div id="app"></div>
<script type="application/json" id="inicio"><?= json_encode(['v' => $v, 'versao' => $v, 'hoje' => hoje(), 'perfis' => [], 'contas' => [], 'categorias' => []]) ?></script>
<script src="assets/lib/gsap.min.js?v=<?= $v ?>" defer></script>
<script src="assets/js/base.js?v=<?= $v ?>" defer></script>
<script src="assets/js/instalar.js?v=<?= $v ?>" defer data-falta="<?= htmlspecialchars(implode(', ', $falta)) ?>"></script>
</body></html>
