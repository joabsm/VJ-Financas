<?php
declare(strict_types=1);
/*
 * Lembretes de vencimento.
 * O aparelho guarda a agenda dos próximos dias e avisa sozinho, mesmo com o aplicativo fechado (assets do sw.js).
 * Além disso, quando alguém abre o aplicativo, o servidor avisa os outros aparelhos que têm algo vencendo hoje (Web Push).
 * Nada aqui roda por relógio: a hospedagem grátis não permite tarefa agendada.
 */
const LEMBRETE_DIAS = [0, 1, 2, 3, 5, 7];
const AVISO_CASAS = '/^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/';

function lembretes_config(array $u): array
{
    $c = json_decode((string)($u['lembretes'] ?? ''), true) ?: [];
    return ['antes' => in_array($c['antes'] ?? 1, LEMBRETE_DIAS, true) ? $c['antes'] ?? 1 : 1, 'receitas' => (bool)($c['receitas'] ?? false), 'valores' => (bool)($c['valores'] ?? true),
        'outra' => (bool)($c['outra'] ?? true), 'orcamento' => (bool)($c['orcamento'] ?? true)];
}
/** O que vence dos últimos 3 dias até daqui a $dias, em todos os perfis da pessoa. */
function lembretes_itens(array $u, int $dias = 35): array
{
    $de = date('Y-m-d', strtotime('-3 days'));
    $ate = date('Y-m-d', strtotime("+$dias days"));
    $rec = lembretes_config($u)['receitas'] ? "'despesa','receita'" : "'despesa'";
    $r = [];
    foreach (perfis_de((int)$u['id']) as $p) {
        series_garantir($p['id'], $ate);
        $nome = $p['tipo'] === 'conjunto' ? $p['nome'] : '';
        foreach (linhas("SELECT id, descricao, valor, ref, tipo FROM lancamentos WHERE perfil_id=? AND excluido=0 AND pago=0 AND espelho_id IS NULL AND cartao_id IS NULL AND tipo IN ($rec) AND ref BETWEEN ? AND ? ORDER BY ref, id LIMIT 150", [$p['id'], $de, $ate]) as $l)
            $r[] = ['id' => 'l' . $l['id'], 'p' => $p['id'], 'n' => $l['descricao'], 'v' => $l['valor'], 'd' => $l['ref'], 't' => $l['tipo'], 'c' => $nome];
        foreach (linhas('SELECT l.cartao_id, l.fatura, k.nome, k.fechamento, k.vencimento, SUM(l.valor) v FROM lancamentos l JOIN cartoes k ON k.id=l.cartao_id WHERE l.perfil_id=? AND l.excluido=0 AND l.pago=0 AND l.espelho_id IS NULL AND l.fatura BETWEEN ? AND ? GROUP BY l.cartao_id, l.fatura, k.nome, k.fechamento, k.vencimento HAVING v>0', [$p['id'], substr($de, 0, 7), substr($ate, 0, 7)]) as $f) {
            $d = fatura_vence($f, $f['fatura']);
            if ($d >= $de && $d <= $ate) $r[] = ['id' => 'f' . $f['cartao_id'] . '/' . $f['fatura'], 'p' => $p['id'], 'n' => 'Fatura ' . $f['nome'], 'v' => (int)$f['v'], 'd' => $d, 't' => 'fatura', 'c' => $nome];
        }
    }
    if (($a = assinatura_lembrete($u)) && $a['d'] >= $de && $a['d'] <= $ate) $r[] = $a;
    usort($r, fn($a, $b) => $a['d'] <=> $b['d']);
    return $r;
}
function r_lembretes(array $d, array $u): array
{
    return ['config' => lembretes_config($u), 'itens' => lembretes_itens($u), 'chave' => aviso_chaves()['publica'] ?? ''];
}
function r_lembretes_salvar(array $d, array $u): array
{
    $c = lembretes_config(['lembretes' => json_encode(['antes' => numero($d, 'antes'), 'receitas' => !empty($d['receitas']), 'valores' => !empty($d['valores']),
        // Aplicativo antigo não manda estas duas: fica como estava.
        'outra' => array_key_exists('outra', $d) ? !empty($d['outra']) : lembretes_config($u)['outra'], 'orcamento' => array_key_exists('orcamento', $d) ? !empty($d['orcamento']) : lembretes_config($u)['orcamento']])]);
    alterar('usuarios', ['lembretes' => $u['lembretes'] = json_encode($c)], 'id=?', [$u['id']]);
    return r_lembretes($d, $u);
}

/* ---------- aparelhos que recebem do servidor ---------- */
function r_aviso_ligar(array $d, array $u): array
{
    $e = is_string($d['endereco'] ?? null) ? $d['endereco'] : '';
    $k = b64u_ler((string)($d['p256dh'] ?? ''));
    $a = b64u_ler((string)($d['auth'] ?? ''));
    // Só os serviços de aviso dos navegadores: o servidor nunca chama um endereço qualquer.
    if (strlen($e) > 600 || parse_url($e, PHP_URL_SCHEME) !== 'https' || parse_url($e, PHP_URL_PORT) || parse_url($e, PHP_URL_USER) || !preg_match(AVISO_CASAS, (string)parse_url($e, PHP_URL_HOST)) || strlen($k) !== 65 || $k[0] !== "\x04" || strlen($a) !== 16)
        throw new Aviso('Este navegador não recebe avisos.');
    $h = hash('sha256', $e);
    q('DELETE FROM avisos WHERE ponta=? OR sessao_id=?', [$h, sessao_id()]);
    if ((int)um('SELECT COUNT(*) FROM avisos WHERE usuario_id=?', [$u['id']]) >= 12) q('DELETE FROM avisos WHERE usuario_id=? ORDER BY id LIMIT 1', [$u['id']]);
    inserir('avisos', ['usuario_id' => $u['id'], 'sessao_id' => sessao_id(), 'ponta' => $h, 'endereco' => $e, 'p256dh' => rtrim(strtr(base64_encode($k), '+/', '-_'), '='), 'auth' => rtrim(strtr(base64_encode($a), '+/', '-_'), '='), 'criado_em' => agora()]);
    return [];
}
function r_aviso_desligar(array $d, array $u): array
{
    q('DELETE FROM avisos WHERE sessao_id=? AND usuario_id=?', [sessao_id(), $u['id']]);
    return [];
}
/** Escolhe o que avisar hoje: vence hoje, dentro da antecedência ou venceu ontem. */
function lembretes_de_hoje(array $itens, array $c): array
{
    $ontem = date('Y-m-d', strtotime('-1 day'));
    // A assinatura avisa 3 dias antes, seja qual for a antecedência das contas.
    return array_values(array_filter($itens, fn($i) => $i['d'] >= $ontem && $i['d'] <= date('Y-m-d', strtotime('+' . ($i['id'] === 'a' ? 3 : $c['antes']) . ' days'))));
}
/** Chamado em segundo plano quando alguém abre o aplicativo: confere os Pix em aberto e manda os lembretes. */
function r_avisos_enviar(array $d, array $u): array
{
    cobrancas_varrer();
    suporte_avisar();
    novidades_enviar();
    if (random_int(1, 20) === 1) suporte_faxina();
    return avisos_varrer();
}
/** Cada aparelho recebe no máximo um por dia, entre 8h e 21h. */
function avisos_varrer(): array
{
    $h = (int)date('G');
    if ($h < 8 || $h > 20 || !function_exists('curl_exec') || (string)ajuste('avisos_parado') > agora() || (string)ajuste('avisos_em') > date('Y-m-d H:i:s', time() - 900)) return [];
    ajuste('avisos_em', agora());
    $fila = [];
    foreach (linhas("SELECT a.* FROM avisos a JOIN sessoes s ON s.id=a.sessao_id AND s.expira_em > ? WHERE a.sessao_id<>? AND (a.avisado_em IS NULL OR a.avisado_em < ?) ORDER BY a.avisado_em, a.id LIMIT 40", [agora(), sessao_id(), hoje()]) as $a) {
        $p = linha("SELECT * FROM usuarios WHERE id=? AND situacao='ativo'", [$a['usuario_id']]);
        if (!$p) { alterar('avisos', ['avisado_em' => hoje()], 'id=?', [$a['id']]); continue; }
        $c = lembretes_config($p);
        $i = array_slice(lembretes_de_hoje(lembretes_itens($p, 7), $c), 0, 12);
        if (!$i) { alterar('avisos', ['avisado_em' => hoje()], 'id=?', [$a['id']]); continue; }
        $fila[] = [$a, json_encode(['itens' => array_map(fn($x) => ['n' => mb_substr($x['n'], 0, 60)] + $x, $i), 'config' => $c], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE)];
    }
    $r = $fila ? aviso_entregar($fila) : [];
    foreach ($r as $id => $http) {
        if (in_array($http, [404, 410], true)) q('DELETE FROM avisos WHERE id=?', [$id]);
        // Só quem foi tentado fica marcado; o resto da fila vai na próxima vez.
        else alterar('avisos', ['avisado_em' => hoje()], 'id=?', [$id]);
    }
    // A hospedagem pode bloquear a saída para estes serviços: se nenhum respondeu, tenta de novo só amanhã.
    if ($r && !array_filter($r)) ajuste('avisos_parado', date('Y-m-d H:i:s', time() + 86400));
    return ['enviados' => count(array_filter($r, fn($x) => $x >= 200 && $x < 300))];
}

/** Manda uma mensagem agora para todos os aparelhos da pessoa. Devolve as sessões que receberam. */
function aviso_mandar(int $usuario, array $msg, int $vale): array
{
    $fila = [];
    foreach (linhas('SELECT a.* FROM avisos a JOIN sessoes s ON s.id=a.sessao_id AND s.expira_em > ? WHERE a.usuario_id=? ORDER BY a.id DESC LIMIT 12', [agora(), $usuario]) as $a) $fila[] = [$a, (string)json_encode(['msg' => $msg], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE)];
    if (!$fila) return [];
    $r = aviso_entregar($fila, $vale, 'high');
    $foi = [];
    foreach ($fila as [$a]) {
        $http = $r[$a['id']] ?? 0;
        if ($http >= 200 && $http < 300) $foi[] = $a['sessao_id'];
        if (in_array($http, [404, 410], true)) q('DELETE FROM avisos WHERE id=?', [$a['id']]);
    }
    return $foi;
}

/* ---------- Web Push: assinatura VAPID (RFC 8292) e conteúdo cifrado para o aparelho (RFC 8291) ---------- */
function b64u(string $b): string { return rtrim(strtr(base64_encode($b), '+/', '-_'), '='); }
function aviso_chaves(): array
{
    static $c = null;
    if ($c !== null) return $c;
    $g = ajuste('avisos_chave');
    $pem = $g ? cofre_abrir($g, 'avisos') : null;
    if (!$pem) {
        $k = function_exists('openssl_pkey_derive') ? @openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]) : false;
        if (!$k || !@openssl_pkey_export($k, $pem)) return $c = [];
        ajuste('avisos_chave', cofre_fechar($pem, 'avisos'));
    }
    $k = openssl_pkey_get_private($pem);
    return $c = $k ? ['privada' => $k, 'publica' => b64u(aviso_ponto($k))] : [];
}
/** Ponto público sem compressão: 0x04, x e y. */
function aviso_ponto(OpenSSLAsymmetricKey $k): string
{
    $e = openssl_pkey_get_details($k)['ec'];
    return "\x04" . str_pad($e['x'], 32, "\0", STR_PAD_LEFT) . str_pad($e['y'], 32, "\0", STR_PAD_LEFT);
}
function aviso_cifrar(string $texto, string $ponto, string $segredo, ?OpenSSLAsymmetricKey $minha = null, ?string $sal = null): string
{
    $minha ??= openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]) ?: throw new RuntimeException('Falha ao criar a chave');
    $sal ??= random_bytes(16);
    $dele = openssl_pkey_get_public("-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode(hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . $ponto), 64, "\n") . "-----END PUBLIC KEY-----\n") ?: throw new RuntimeException('Chave do aparelho inválida');
    $meu = aviso_ponto($minha);
    $comum = str_pad((string)openssl_pkey_derive($dele, $minha), 32, "\0", STR_PAD_LEFT);
    $ikm = hash_hkdf('sha256', $comum, 32, "WebPush: info\0" . $ponto . $meu, $segredo);
    $c = openssl_encrypt($texto . "\x02", 'aes-128-gcm', hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\0", $sal), OPENSSL_RAW_DATA, hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\0", $sal), $tag);
    if ($c === false) throw new RuntimeException('Falha ao cifrar o aviso');
    return $sal . pack('N', 4096) . chr(65) . $meu . $c . $tag;
}
function aviso_assinar(string $endereco, string $site): string
{
    $k = aviso_chaves();
    $t = b64u('{"typ":"JWT","alg":"ES256"}') . '.' . b64u(json_encode(['aud' => 'https://' . parse_url($endereco, PHP_URL_HOST), 'exp' => time() + 43200, 'sub' => $site], JSON_UNESCAPED_SLASHES));
    openssl_sign($t, $der, $k['privada'], OPENSSL_ALGO_SHA256);
    // Do formato DER para os 64 bytes que o padrão pede.
    $r = substr($der, 4, $n = ord($der[3]));
    $s = substr($der, 6 + $n);
    $lado = fn(string $x) => str_pad(ltrim($x, "\0"), 32, "\0", STR_PAD_LEFT);
    return 'vapid t=' . $t . '.' . b64u($lado($r) . $lado($s)) . ', k=' . $k['publica'];
}
/**
 * Envia um por um, no máximo por $prazo segundos. Devolve [id do aparelho => resposta HTTP, 0 se não conectou].
 * A hospedagem grátis bloqueia curl_multi_exec: por isso a mesma conexão é reaproveitada em sequência.
 * Aviso nunca derruba o que a pessoa estava fazendo: a falha fica registrada e segue.
 */
function aviso_entregar(array $fila, int $vale = 36000, string $pressa = 'normal', int $prazo = 12): array
{
    $r = [];
    try {
        if (!function_exists('curl_exec') || !aviso_chaves()) return [];
        $site = 'https://' . preg_replace('/[^a-z0-9.-]/i', '', dominio());
        $fim = microtime(true) + $prazo;
        $mudos = [];
        $c = curl_init();
        foreach ($fila as [$a, $texto]) {
            $casa = (string)parse_url($a['endereco'], PHP_URL_HOST);
            if (microtime(true) > $fim) break;
            // Serviço que não respondeu uma vez não segura a fila dos outros.
            if (isset($mudos[$casa])) { $r[$a['id']] = 0; continue; }
            try {
                $corpo = aviso_cifrar($texto, b64u_ler($a['p256dh']), b64u_ler($a['auth']));
                curl_reset($c);
                curl_setopt_array($c, [CURLOPT_URL => $a['endereco'], CURLOPT_POST => true, CURLOPT_POSTFIELDS => $corpo, CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_TIMEOUT => 7, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
                    CURLOPT_HTTPHEADER => ['Content-Type: application/octet-stream', 'Content-Encoding: aes128gcm', "TTL: $vale", "Urgency: $pressa", 'Authorization: ' . aviso_assinar($a['endereco'], $site)]]);
                curl_exec($c);
                $r[$a['id']] = (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE);
                if ($r[$a['id']] === 0) $mudos[$casa] = true;
            } catch (Throwable $e) {
                registrar_falha($e);
                $r[$a['id']] = 0;
            }
        }
    } catch (Throwable $e) {
        registrar_falha($e);
    }
    return $r;
}
