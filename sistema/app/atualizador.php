<?php
declare(strict_types=1);
/*
 * Busca a versão nova no GitHub, confere cada arquivo, guarda uma cópia, instala e ajusta o banco.
 * Cada etapa é um pedido separado para caber no tempo da hospedagem.
 * Nunca mexe na pasta dados/ (senha do banco e cópias).
 */
const REPO = 'joabsm/VJ-Financas';
const REPO_PASTA = 'sistema';
const TEMP = DADOS . '/temp';
const COPIAS = DADOS . '/copias';
const MANTER = 5;

function at_pasta(string $d): string
{
    if (!is_dir($d) && !@mkdir($d, 0755, true)) throw new Aviso('Sem permissão para gravar na pasta dados.');
    return $d;
}
function at_limpar(string $d): void
{
    if (!is_dir($d)) return;
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($d, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $f)
        $f->isDir() ? @rmdir($f->getPathname()) : @unlink($f->getPathname());
    @rmdir($d);
}
function at_caminho_ok(string $r): bool
{
    if ($r === '' || $r[0] === '/' || preg_match('#[\x00\\\\:]#', $r)) return false;
    foreach (explode('/', $r) as $p) if ($p === '' || $p === '.' || $p === '..') return false;
    return strtolower(explode('/', $r)[0]) !== 'dados' || $r === 'dados/.htaccess';
}
function at_baixar(string $url, ?string $destino = null, string $aceita = '*/*'): string
{
    if (!function_exists('curl_init')) throw new Aviso('A hospedagem está sem cURL.');
    $f = $destino ? fopen($destino, 'wb') : null;
    $c = curl_init($url);
    curl_setopt_array($c, [CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 4, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_CONNECTTIMEOUT => 12, CURLOPT_TIMEOUT => $f ? 50 : 20, CURLOPT_USERAGENT => 'VJ-Financas', CURLOPT_FAILONERROR => true, CURLOPT_HTTPHEADER => ["Accept: $aceita"]]
        + ($f ? [CURLOPT_FILE => $f] : [CURLOPT_RETURNTRANSFER => true]));
    $r = curl_exec($c);
    $http = (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE);
    $erro = curl_error($c);
    if ($f) fclose($f);
    if ($r === false) throw new Aviso($http === 404 ? 'Versão não encontrada no GitHub.' : 'Sem resposta do GitHub. Tente de novo em instantes.' . ($http || !$erro ? '' : " ($erro)"));
    return $f ? '' : (string)$r;
}
function at_manifesto(string $txt): array
{
    $m = json_decode($txt, true);
    if (!is_array($m) || !preg_match('/^\d+\.\d+\.\d+$/', (string)($m['versao'] ?? '')) || empty($m['arquivos']) || !is_array($m['arquivos'])) throw new Aviso('A versão no GitHub está incompleta.');
    foreach ($m['arquivos'] as $r => $h) if (!at_caminho_ok((string)$r) || !preg_match('/^[a-f0-9]{64}$/', (string)$h)) throw new Aviso('A versão no GitHub tem um arquivo inválido.');
    return $m;
}
function at_copias(): array
{
    $l = [];
    foreach (glob(COPIAS . '/v*.zip') ?: [] as $a) {
        if (preg_match('/^v(\d+\.\d+\.\d+)_(\d{8})-(\d{6})_[a-f0-9]+\.zip$/', basename($a), $m))
            $l[] = ['arquivo' => basename($a), 'versao' => $m[1], 'quando' => DateTimeImmutable::createFromFormat('Ymd-His', "$m[2]-$m[3]")->format('Y-m-d H:i:s'), 'tamanho' => filesize($a)];
    }
    usort($l, fn($a, $b) => strcmp($b['quando'], $a['quando']));
    return $l;
}

function r_sistema(array $d, array $u): array
{
    $v = versao_info();
    $n = json_decode((string)ajuste('novidade'), true) ?: null;
    return ['versao' => $v['versao'], 'data' => $v['data'] ?? '', 'buscado_em' => ajuste('buscado_em'),
        'nova' => $n && version_compare($n['versao'], $v['versao'], '>') ? $n : null];
}
function r_sistema_buscar(array $d, array $u): array
{
    // Cópia velha guarda dados de quem já saiu: some depois de 60 dias.
    foreach (at_copias() as $c) if (strtotime($c['quando']) < time() - 60 * 86400) @unlink(COPIAS . '/' . $c['arquivo']);
    $ultima = ajuste('buscado_em');
    if (empty($d['automatico']) || !$ultima || strtotime($ultima) < time() - 12 * 3600) {
        // A API mostra a versão na hora, mas tem limite por hora; o endereço direto não tem limite, mas demora uns 5 minutos.
        try {
            if (!empty($d['automatico'])) throw new Aviso('');
            $txt = at_baixar('https://api.github.com/repos/' . REPO . '/contents/' . REPO_PASTA . '/versao.json', null, 'application/vnd.github.raw+json');
        } catch (Aviso) {
            $txt = at_baixar('https://raw.githubusercontent.com/' . REPO . '/main/' . REPO_PASTA . '/versao.json');
        }
        $m = at_manifesto($txt);
        ajuste('novidade', json_encode(['versao' => $m['versao'], 'data' => $m['data'] ?? '', 'novidades' => array_slice(array_map('strval', $m['novidades'] ?? []), 0, 12)], JSON_UNESCAPED_UNICODE));
        ajuste('buscado_em', agora());
    }
    return r_sistema($d, $u);
}

/** Etapa 1: baixa o pacote e confere cada arquivo antes de tocar no sistema. */
function r_sistema_baixar(array $d, array $u): array
{
    @set_time_limit(120);
    if (!class_exists('ZipArchive')) throw new Aviso('A hospedagem está sem suporte a zip.');
    r_sistema($d, $u)['nova'] ?? throw new Aviso('O sistema já está na versão mais nova.');
    at_limpar(TEMP);
    at_pasta(TEMP);
    $zip = TEMP . '/pacote.zip';
    at_baixar('https://codeload.github.com/' . REPO . '/zip/refs/heads/main', $zip);
    $z = new ZipArchive();
    if ($z->open($zip) !== true) throw new Aviso('O pacote chegou incompleto. Tente de novo.');
    $novo = at_pasta(TEMP . '/novo');
    $total = 0;
    for ($i = 0; $i < $z->numFiles; $i++) {
        $nome = (string)$z->getNameIndex($i);
        if (!preg_match('#^[^/]+/' . REPO_PASTA . '/(.+[^/])$#', $nome, $m) || !at_caminho_ok($m[1])) continue;
        $total += (int)$z->statIndex($i)['size'];
        if ($total > 60_000_000) throw new Aviso('O pacote é grande demais.');
        at_pasta(dirname("$novo/$m[1]"));
        file_put_contents("$novo/$m[1]", (string)$z->getFromIndex($i));
    }
    $z->close();
    @unlink($zip);
    $man = at_manifesto((string)@file_get_contents("$novo/versao.json"));
    if (version_compare($man['versao'], versao_info()['versao'], '<=')) throw new Aviso('O GitHub ainda está publicando. Tente em alguns minutos.');
    foreach ($man['arquivos'] as $r => $h) {
        if (!is_file("$novo/$r") || !hash_equals($h, (string)hash_file('sha256', "$novo/$r"))) throw new Aviso('O pacote não passou na conferência. Tente em alguns minutos.');
        if (str_ends_with($r, '.php')) {
            try {
                token_get_all((string)file_get_contents("$novo/$r"), TOKEN_PARSE);
            } catch (ParseError) {
                throw new Aviso('Esta versão veio com defeito e não foi instalada.');
            }
        }
    }
    if (!empty($man['php']) && version_compare(PHP_VERSION, $man['php'], '<')) throw new Aviso("Esta versão precisa do PHP {$man['php']}.");
    return ['versao' => $man['versao']];
}

/** Etapa 2: guarda os arquivos e o banco de agora. */
function r_sistema_copiar(array $d, array $u): array
{
    @set_time_limit(120);
    return ['copia' => at_copia_fazer()];
}
function at_copia_fazer(): string
{
    at_pasta(COPIAS);
    $nome = 'v' . versao_info()['versao'] . '_' . date('Ymd-His') . '_' . bin2hex(random_bytes(8)) . '.zip';
    $z = new ZipArchive();
    if ($z->open(COPIAS . "/$nome", ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) throw new Aviso('Não consegui guardar a cópia.');
    foreach (array_keys(versao_info()['arquivos'] ?? []) as $r) if (at_caminho_ok($r) && is_file(RAIZ . "/$r")) $z->addFile(RAIZ . "/$r", "arquivos/$r");
    $z->addFile(RAIZ . '/versao.json', 'arquivos/versao.json');
    $sql = at_pasta(TEMP) . '/banco-' . bin2hex(random_bytes(6)) . '.sql';
    at_exportar($sql);
    $z->addFile($sql, 'banco.sql');
    if (!$z->close()) throw new Aviso('Não consegui guardar a cópia.');
    @unlink($sql);
    foreach (array_slice(at_copias(), MANTER) as $v) @unlink(COPIAS . '/' . $v['arquivo']);
    return $nome;
}
function at_exportar(string $arq): void
{
    $pdo = db();
    $f = fopen($arq, 'wb') ?: throw new Aviso('Não consegui guardar a cópia do banco.');
    fwrite($f, '-- VJ Finanças ' . versao_info()['versao'] . ' em ' . agora() . "\nSET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n");
    foreach (['sistema', 'usuarios', 'digitais', 'perfis', 'perfil_membros', 'contas', 'categorias', 'series', 'lancamentos', ...at_tabelas_extras()] as $t) {
        fwrite($f, "\nDROP TABLE IF EXISTS `$t`;\n" . $pdo->query("SHOW CREATE TABLE `$t`")->fetch(PDO::FETCH_NUM)[1] . ";\n");
        $lote = [];
        foreach ($pdo->query("SELECT * FROM `$t`", PDO::FETCH_NUM) as $r) {
            $lote[] = '(' . implode(',', array_map(fn($v) => $v === null ? 'NULL' : (is_int($v) ? (string)$v : $pdo->quote((string)$v)), $r)) . ')';
            if (count($lote) === 200) { fwrite($f, "INSERT INTO `$t` VALUES " . implode(",\n", $lote) . ";\n"); $lote = []; }
        }
        if ($lote) fwrite($f, "INSERT INTO `$t` VALUES " . implode(",\n", $lote) . ";\n");
    }
    fclose($f);
}
/** Tabelas criadas por versões futuras entram na cópia sozinhas; as passageiras ficam de fora. */
function at_tabelas_extras(): array
{
    $fixas = ['sistema', 'usuarios', 'digitais', 'perfis', 'perfil_membros', 'contas', 'categorias', 'series', 'lancamentos'];
    return array_values(array_diff(db()->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN), $fixas, ['sessoes', 'desafios', 'tentativas', 'convites', 'desfazer', 'painel_sessoes', 'acessos', 'avisos']));
}

function at_por(string $de, string $para): void
{
    at_pasta(dirname($para));
    if (!@copy($de, "$para.novo") || !@rename("$para.novo", $para)) throw new RuntimeException("Falha ao gravar $para");
    if (function_exists('opcache_invalidate')) @opcache_invalidate($para, true);
}
/** Etapa 3: troca os arquivos. Se um falhar, volta todos. */
function r_sistema_instalar(array $d, array $u): array
{
    @set_time_limit(120);
    $novo = TEMP . '/novo';
    $man = at_manifesto((string)@file_get_contents("$novo/versao.json"));
    $copia = (string)($d['copia'] ?? '');
    if (!in_array($copia, array_column(at_copias(), 'arquivo'), true)) throw new Aviso('Falta a cópia de segurança.');
    $chave = sorteio(32);
    file_put_contents(DADOS . '/volta.json', json_encode(['chave' => hash('sha256', $chave), 'copia' => $copia, 'ate' => time() + 1800]));
    $velhos = array_keys(versao_info()['arquivos'] ?? []);
    try {
        foreach (array_keys($man['arquivos']) as $r) at_por("$novo/$r", RAIZ . "/$r");
        at_por("$novo/versao.json", RAIZ . '/versao.json');
    } catch (Throwable $e) {
        registrar_falha($e);
        at_voltar($copia);
        throw new Aviso('Não consegui gravar os arquivos. A versão anterior continua no ar.');
    }
    foreach (array_diff($velhos, array_keys($man['arquivos'])) as $r) if (at_caminho_ok($r)) @unlink(RAIZ . "/$r");
    at_limpar(TEMP);
    return ['versao' => $man['versao'], 'chave' => $chave];
}
/** Etapa 4: já roda com o código novo. */
function r_sistema_concluir(array $d, array $u): array
{
    $n = esquema_migrar(db());
    @unlink(DADOS . '/volta.json');
    return ['passos' => $n, 'versao' => versao_info()['versao']];
}

function at_voltar(string $copia): string
{
    $z = new ZipArchive();
    if ($z->open(COPIAS . "/$copia") !== true) throw new Aviso('Não consegui abrir essa cópia.');
    $tmp = at_pasta(TEMP . '/volta');
    $lista = [];
    for ($i = 0; $i < $z->numFiles; $i++) {
        $n = (string)$z->getNameIndex($i);
        if (!str_starts_with($n, 'arquivos/') || !at_caminho_ok($r = substr($n, 9))) continue;
        at_pasta(dirname("$tmp/$r"));
        file_put_contents("$tmp/$r", (string)$z->getFromIndex($i));
        $lista[] = $r;
    }
    $z->close();
    $man = json_decode((string)@file_get_contents("$tmp/versao.json"), true);
    if (!is_array($man)) throw new Aviso('Essa cópia está incompleta.');
    $atual = json_decode((string)@file_get_contents(RAIZ . '/versao.json'), true);
    foreach ($lista as $r) at_por("$tmp/$r", RAIZ . "/$r");
    foreach (array_diff(array_keys($atual['arquivos'] ?? []), $lista) as $r) if (at_caminho_ok((string)$r)) @unlink(RAIZ . "/$r");
    at_limpar(TEMP);
    return $man['versao'];
}
function r_sistema_voltar(array $d, array $u): array
{
    @set_time_limit(120);
    $a = (string)($d['copia'] ?? '');
    if (!in_array($a, array_column(at_copias(), 'arquivo'), true)) throw new Aviso('Essa cópia não existe mais.');
    return ['versao' => at_voltar($a)];
}
