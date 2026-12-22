<?php
declare(strict_types=1);
/*
 * Instalador do VJ Finanças: envie só este arquivo para a pasta htdocs e abra no navegador.
 * Ele busca o sistema no GitHub, confere cada arquivo e se apaga no final.
 */
ini_set('display_errors', '0');
@set_time_limit(120);
const REPO = 'joabsm/VJ-Financas';
$erro = '';
if (is_file(__DIR__ . '/versao.json') && is_file(__DIR__ . '/instalar.php')) { @unlink(__FILE__); header('Location: ./'); exit; }
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $zip = __DIR__ . '/vj-' . bin2hex(random_bytes(6)) . '.zip';
    try {
        foreach (['curl' => 'cURL', 'zip' => 'Zip'] as $x => $n) if (!extension_loaded($x)) throw new RuntimeException("A hospedagem está sem $n.");
        if (is_file(__DIR__ . '/index.php')) throw new RuntimeException('Já existe um site nesta pasta.');
        if (!is_writable(__DIR__)) throw new RuntimeException('Sem permissão para gravar nesta pasta.');
        $f = fopen($zip, 'wb');
        $c = curl_init('https://codeload.github.com/' . REPO . '/zip/refs/heads/main');
        curl_setopt_array($c, [CURLOPT_FILE => $f, CURLOPT_FOLLOWLOCATION => true, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_FAILONERROR => true, CURLOPT_CONNECTTIMEOUT => 12, CURLOPT_TIMEOUT => 50, CURLOPT_USERAGENT => 'VJ-Financas']);
        $ok = curl_exec($c);
        $motivo = curl_error($c);
        fclose($f);
        if (!$ok) throw new RuntimeException("Sem resposta do GitHub. Tente de novo. ($motivo)");
        $z = new ZipArchive();
        if ($z->open($zip) !== true) throw new RuntimeException('O pacote chegou incompleto. Tente de novo.');
        $arq = [];
        for ($i = 0; $i < $z->numFiles; $i++) if (preg_match('#^[^/]+/sistema/(.+[^/])$#', (string)$z->getNameIndex($i), $m) && !str_contains($m[1], '..')) $arq[$m[1]] = (string)$z->getFromIndex($i);
        $z->close();
        $man = json_decode($arq['versao.json'] ?? '', true);
        if (empty($man['arquivos'])) throw new RuntimeException('Pacote inválido.');
        foreach ($man['arquivos'] as $r => $h) if (!isset($arq[$r]) || !hash_equals($h, hash('sha256', $arq[$r]))) throw new RuntimeException('O pacote não passou na conferência. Tente em alguns minutos.');
        // versao.json e index.php por último: se algo parar no meio, dá para rodar de novo.
        $ordem = array_merge(array_diff(array_keys($man['arquivos']), ['index.php']), ['index.php', 'versao.json']);
        foreach ($ordem as $r) {
            if (!is_dir($d = dirname(__DIR__ . "/$r")) && !@mkdir($d, 0755, true)) throw new RuntimeException("Não consegui criar a pasta de $r.");
            if (@file_put_contents(__DIR__ . "/$r", $arq[$r]) === false) throw new RuntimeException("Não consegui gravar $r.");
        }
        @unlink($zip);
        @unlink(__FILE__);
        header('Location: instalar.php');
        exit;
    } catch (Throwable $e) {
        $erro = $e->getMessage();
        @unlink($zip);
    }
}
header('Cache-Control: no-store');
?><!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>VJ Finanças</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:26px;background:#021346;color:#fff;font:500 17px system-ui,sans-serif;text-align:center;padding:24px;box-sizing:border-box}svg{width:190px}button{border:0;border-radius:16px;background:#00845A;color:#fff;font:600 18px system-ui;padding:17px 46px;cursor:pointer}button:disabled{opacity:.6}p{margin:0;max-width:34ch;background:#5b1626;border-radius:14px;padding:13px 18px}</style></head>
<body><svg viewBox="190 140 644 574" role="img" aria-label="VJ Finanças"><path fill="#fff" d="M200 234h76c25 0 44 10 56 32l101 209-52 98-9 2z"/><path fill="#00B877" d="M663 234.500h-71c-21 0-34 4.500-42 14.500L381 572l-8.500 3L413 659c49-57 94-122 145.500-222.500L511 465c-22 14-37 32-67 50 34-23 54-53 75-71l53-55c4-2 8-1 12 .5z"/><path fill="#fff" d="M761 310v220c0 110-81 172.500-190 172.500-41 0-77-8.500-107-25l49-74.500c17 9 37 14 62 14 55 0 86.500-32 86.500-87V415z"/><path fill="#00C07F" d="M628 355 745 214l-40-22 117-39.500-9 121-31-30-141 155.500-51-8 23-41z"/><path fill="#00907A" d="m586 409 37 6-80 83z"/></svg>
<?php if ($erro): ?><p role="alert"><?= htmlspecialchars($erro) ?></p><?php endif ?>
<form method="post" onsubmit="var b=this.querySelector('button');b.disabled=true;b.textContent='Instalando...'"><button>Instalar</button></form></body></html>
