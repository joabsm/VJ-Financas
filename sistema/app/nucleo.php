<?php
declare(strict_types=1);

const RAIZ = __DIR__ . '/..';
const DADOS = RAIZ . '/dados';

/** Erro que pode ser mostrado para a pessoa. */
class Aviso extends RuntimeException
{
    public function __construct(string $msg, public string $campo = '', public string $tipo = '')
    {
        parent::__construct($msg);
    }
}

function versao_info(): array
{
    static $v = null;
    if ($v === null) {
        $j = json_decode((string)@file_get_contents(RAIZ . '/versao.json'), true);
        $v = is_array($j) ? $j : ['versao' => '0.0.0'];
    }
    return $v;
}

function config(): ?array
{
    static $c = false;
    if ($c === false) {
        $arq = DADOS . '/config.php';
        $c = is_file($arq) ? require $arq : null;
        if (!is_array($c)) $c = null;
        date_default_timezone_set($c['fuso'] ?? 'America/Fortaleza');
    }
    return $c;
}

function conectar(array $c): PDO
{
    $pdo = new PDO("mysql:host={$c['servidor']};dbname={$c['banco']};charset=utf8mb4", $c['usuario'], $c['senha'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_STRINGIFY_FETCHES => false,
        PDO::ATTR_TIMEOUT => 8,
    ]);
    $pdo->exec("SET sql_mode='STRICT_TRANS_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO'");
    return $pdo;
}

function db(?PDO $trocar = null): PDO
{
    static $pdo = null;
    if ($trocar) $pdo = $trocar;
    if (!$pdo) {
        $c = config();
        if (!$c) throw new Aviso('O sistema ainda não foi instalado.', tipo: 'instalar');
        try {
            $pdo = conectar($c);
        } catch (PDOException) {
            throw new Aviso('Banco de dados fora do ar. Tente de novo em instantes.');
        }
    }
    return $pdo;
}

function q(string $sql, array $p = []): PDOStatement
{
    $s = db()->prepare($sql);
    $s->execute(array_map(fn($v) => is_bool($v) ? (int)$v : $v, $p));
    return $s;
}
function linhas(string $sql, array $p = []): array { return q($sql, $p)->fetchAll(); }
function linha(string $sql, array $p = []): ?array { return q($sql, $p)->fetch() ?: null; }
function um(string $sql, array $p = []): mixed { $v = q($sql, $p)->fetchColumn(); return $v === false ? null : $v; }
function inserir(string $t, array $d, string $modo = 'INSERT'): int
{
    $k = array_keys($d);
    q("$modo INTO `$t` (`" . implode('`,`', $k) . '`) VALUES (' . implode(',', array_fill(0, count($k), '?')) . ')', array_values($d));
    return (int)db()->lastInsertId();
}
function alterar(string $t, array $d, string $onde, array $p = []): int
{
    if (!$d) return 0;
    $set = implode(',', array_map(fn($k) => "`$k`=?", array_keys($d)));
    return q("UPDATE `$t` SET $set WHERE $onde", [...array_values($d), ...$p])->rowCount();
}
function transacao(callable $f): mixed
{
    if (db()->inTransaction()) return $f();
    db()->beginTransaction();
    try {
        $r = $f();
        if (db()->inTransaction()) db()->commit();
        return $r;
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        throw $e;
    }
}

function ajuste(string $chave, ?string $novo = null): ?string
{
    if ($novo !== null) {
        q('REPLACE INTO sistema (chave, valor) VALUES (?, ?)', [$chave, $novo]);
        return $novo;
    }
    return um('SELECT valor FROM sistema WHERE chave=?', [$chave]);
}

function agora(): string { return date('Y-m-d H:i:s'); }
function hoje(): string { return date('Y-m-d'); }
function sorteio(int $bytes = 24): string { return rtrim(strtr(base64_encode(random_bytes($bytes)), '+/', '-_'), '='); }
function b64u_ler(string $s): string { return (string)base64_decode(strtr($s, '-_', '+/')); }

function seguro_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https';
}
function endereco_base(): string
{
    $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
    return (seguro_https() ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? 'localhost') . $dir . '/';
}

/* ---------- leitura de campos ---------- */
function txt(array $d, string $k, int $max = 120, bool $obrig = false, string $rotulo = ''): string
{
    $v = trim((string)(is_scalar($d[$k] ?? null) ? $d[$k] : ''));
    $v = (string)preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', $v);
    if ($obrig && $v === '') throw new Aviso(($rotulo ?: 'Este campo') . ' em branco.', $k);
    return mb_substr($v, 0, $max);
}
function numero(array $d, string $k): int { return (int)(is_numeric($d[$k] ?? null) ? $d[$k] : 0); }
function data_ok(mixed $v, string $campo = 'data'): string
{
    $o = is_string($v) ? DateTimeImmutable::createFromFormat('!Y-m-d', $v) : false;
    if (!$o || $o->format('Y-m-d') !== $v || $v < '2000-01-01' || $v > '2100-12-31') throw new Aviso('Data inválida.', $campo);
    return $v;
}
function cor_ok(mixed $v, string $padrao = '#00A96B'): string
{
    return is_string($v) && preg_match('/^#[0-9a-fA-F]{6}$/', $v) ? strtoupper($v) : $padrao;
}
function icone_ok(mixed $v, string $padrao): string
{
    return is_string($v) && preg_match('/^[a-z0-9-]{1,40}$/', $v) ? $v : $padrao;
}

function responder(array $r): never
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

/** Guarda a falha e devolve o código (VJ-1021). O arquivo só é usado quando o banco não responde. */
function registrar_falha(Throwable $e): string
{
    static $vistas = [];
    if (isset($vistas[$k = spl_object_id($e)])) return $vistas[$k];
    if (function_exists('falha_do_servidor') && ($c = falha_do_servidor($e)) !== '') return $vistas[$k] = $c;
    $arq = DADOS . '/erros.log';
    if (is_file($arq) && filesize($arq) > 500_000) @rename($arq, DADOS . '/erros-antigo.log');
    $t = get_class($e) . ': ' . $e->getMessage();
    @file_put_contents($arq, date('c') . ' ' . (function_exists('falha_limpa') ? falha_limpa($t) : mb_substr($t, 0, 300)) . ' em ' . basename($e->getFile()) . ':' . $e->getLine() . "\n", FILE_APPEND | LOCK_EX);
    return '';
}
/** Resposta de quando algo quebra: sempre a mesma frase, com o código para falar com o suporte. */
function responder_falha(?Throwable $e): void
{
    $c = $e && function_exists('registrar_falha') ? registrar_falha($e) : '';
    while (ob_get_level()) @ob_end_clean();
    if (!headers_sent()) header('Content-Type: application/json; charset=utf-8');
    echo '{"ok":false,"erro":"Algo deu errado. Tente de novo.","tipo":"falha","codigo":"' . $c . '"}';
}
/** Falta de memória e tempo esgotado não viram exceção: o fim do pedido confere. */
function vigiar_fim(): void
{
    register_shutdown_function(function () {
        $x = error_get_last();
        if (!$x || !in_array($x['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) return;
        @ini_set('memory_limit', (string)(memory_get_usage(true) + 32_000_000));
        // A mensagem traz o rastro inteiro: a primeira linha basta.
        responder_falha(new ErrorException(strtok($x['message'], "\n") ?: 'Erro fatal', 0, $x['type'], $x['file'], $x['line']));
    });
}

/** As últimas falhas, da mais nova para a mais velha. */
function falhas(int $quantas = 30): array
{
    $arq = DADOS . '/erros.log';
    if (!is_file($arq) || !($f = @fopen($arq, 'rb'))) return [];
    $tam = (int)filesize($arq);
    fseek($f, max(0, $tam - 60_000));
    $l = explode("\n", trim((string)stream_get_contents($f)));
    fclose($f);
    $r = [];
    foreach (array_reverse($l) as $x) {
        if (!preg_match('/^(\d{4}-\d\d-\d\d)T(\d\d:\d\d:\d\d)\S* (.+)$/u', mb_scrub($x), $m)) continue;
        // A mesma falha repetida vira uma linha só.
        if ($r && $r[array_key_last($r)]['texto'] === mb_substr($m[3], 0, 400)) { $r[array_key_last($r)]['vezes']++; continue; }
        if (count($r) >= $quantas) break;
        $r[] = ['quando' => "$m[1] $m[2]", 'texto' => mb_substr($m[3], 0, 400), 'vezes' => 1];
    }
    return $r;
}

config();
