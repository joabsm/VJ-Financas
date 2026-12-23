<?php
declare(strict_types=1);
/*
 * O que protege a área administrativa: chave do servidor, código do celular (TOTP), códigos reserva e registro.
 * A chave mora em dados/chave.php, fora do banco e fora do GitHub: uma cópia do banco sozinha não abre o painel.
 */
function cofre_chave(string $uso): string
{
    static $k = null;
    if ($k === null) {
        $arq = DADOS . '/chave.php';
        if (!is_file($arq) && ($f = @fopen($arq, 'x'))) {
            fwrite($f, "<?php\nreturn '" . bin2hex(random_bytes(32)) . "';\n");
            fclose($f);
        }
        $v = is_file($arq) ? require $arq : null;
        if (!is_string($v) || !preg_match('/^[a-f0-9]{64}$/', $v)) throw new RuntimeException('Chave do servidor ausente ou inválida');
        $k = (string)hex2bin($v);
    }
    return hash_hmac('sha256', $uso, $k, true);
}
function cofre_fechar(string $texto, string $rotulo): string
{
    $iv = random_bytes(12);
    $c = openssl_encrypt($texto, 'aes-256-gcm', cofre_chave('cofre'), OPENSSL_RAW_DATA, $iv, $tag, $rotulo);
    if ($c === false) throw new RuntimeException('Falha ao cifrar');
    return base64_encode($iv . $tag . $c);
}
function cofre_abrir(string $guardado, string $rotulo): ?string
{
    $b = (string)base64_decode($guardado, true);
    if (strlen($b) < 29) return null;
    $t = openssl_decrypt(substr($b, 28), 'aes-256-gcm', cofre_chave('cofre'), OPENSSL_RAW_DATA, substr($b, 0, 12), substr($b, 12, 16), $rotulo);
    return $t === false ? null : $t;
}

/* ---------- código do celular: 6 números que mudam a cada 30 segundos ---------- */
function base32(string $b): string
{
    $abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    $bits = '';
    foreach (str_split($b) as $c) $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT);
    return implode('', array_map(fn($p) => $abc[bindec(str_pad($p, 5, '0'))], str_split($bits, 5)));
}
function totp(string $segredo, int $passo): string
{
    $h = hash_hmac('sha1', pack('J', $passo), $segredo, true);
    return str_pad((string)((unpack('N', substr($h, ord($h[19]) & 15, 4))[1] & 0x7fffffff) % 1000000), 6, '0', STR_PAD_LEFT);
}
/** Aceita o código de agora, o anterior e o próximo (relógios um pouco fora). Devolve o passo que bateu. */
function totp_passo(string $segredo, string $codigo): ?int
{
    $agora = intdiv(time(), 30);
    $achou = null;
    foreach ([0, -1, 1] as $d) if (hash_equals(totp($segredo, $agora + $d), $codigo) && $achou === null) $achou = $agora + $d;
    return $achou;
}
/** Confere e gasta: o mesmo código não entra duas vezes. Também aceita um código reserva. */
function segundo_fator(int $usuario, string $codigo): string
{
    $a = linha('SELECT segredo FROM painel_acesso WHERE usuario_id=?', [$usuario]);
    $s = $a ? cofre_abrir($a['segredo'], "2f|$usuario") : null;
    $limpo = strtoupper((string)preg_replace('/[^A-Za-z0-9]/', '', $codigo));
    $passo = totp_passo($s ?? random_bytes(20), $limpo);
    $reserva = q('UPDATE painel_reservas SET usado_em=? WHERE usuario_id=? AND codigo=? AND usado_em IS NULL', [agora(), $usuario, hash_hmac('sha256', $limpo, cofre_chave('reserva'))])->rowCount() === 1;
    if ($s !== null && $passo !== null && q('UPDATE painel_acesso SET ultimo_passo=? WHERE usuario_id=? AND ultimo_passo<?', [$passo, $usuario, $passo])->rowCount() === 1) return 'celular';
    return $s !== null && $reserva ? 'reserva' : ($s !== null && $passo !== null ? 'repetido' : '');
}
function reservas_criar(int $usuario): array
{
    $abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    q('DELETE FROM painel_reservas WHERE usuario_id=?', [$usuario]);
    $l = [];
    for ($n = 0; $n < 10; $n++) {
        $c = '';
        for ($i = 0; $i < 10; $i++) $c .= $abc[random_int(0, 31)];
        inserir('painel_reservas', ['usuario_id' => $usuario, 'codigo' => hash_hmac('sha256', $c, cofre_chave('reserva'))]);
        $l[] = substr($c, 0, 5) . '-' . substr($c, 5);
    }
    return $l;
}

/* ---------- registro: cada linha assina a anterior, então mexer ou apagar uma aparece ---------- */
function registro_elo(array $r, string $antes): string
{
    return hash_hmac('sha256', implode("\x1f", [$antes, $r['quando'], $r['usuario_id'], $r['acao'], $r['alvo'], $r['ip'], $r['aparelho']]), cofre_chave('registro'));
}
function registrar(string $acao, string $alvo = '', int $usuario = 0): void
{
    transacao(function () use ($acao, $alvo, $usuario) {
        q("INSERT IGNORE INTO sistema (chave, valor) VALUES ('registro_fim', '')");
        $antes = (string)um("SELECT valor FROM sistema WHERE chave='registro_fim' FOR UPDATE");
        $r = ['quando' => agora(), 'usuario_id' => $usuario, 'acao' => mb_substr($acao, 0, 80), 'alvo' => mb_substr($alvo, 0, 160), 'ip' => substr(ip(), 0, 45), 'aparelho' => aparelho_nome()];
        $r['elo'] = registro_elo($r, $antes);
        inserir('painel_registro', $r);
        ajuste('registro_fim', $r['elo']);
    });
}
function registro_integro(): bool
{
    $elo = '';
    foreach (db()->query('SELECT quando, usuario_id, acao, alvo, ip, aparelho, elo FROM painel_registro ORDER BY id') as $r) {
        if (!hash_equals(registro_elo($r, $elo), $r['elo'])) return false;
        $elo = $r['elo'];
    }
    return hash_equals((string)ajuste('registro_fim'), $elo);
}
