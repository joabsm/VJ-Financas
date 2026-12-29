<?php
declare(strict_types=1);

const COOKIE = 'vj_sessao';

/* ---------- sessão ---------- */
function aparelho_nome(): string
{
    $a = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
    $so = match (true) {
        str_contains($a, 'iPhone') => 'iPhone', str_contains($a, 'iPad') => 'iPad', str_contains($a, 'Android') => 'Android',
        str_contains($a, 'Windows') => 'Windows', str_contains($a, 'Mac OS') => 'Mac', str_contains($a, 'Linux') => 'Linux', default => 'Aparelho',
    };
    $nav = match (true) {
        str_contains($a, 'Edg') => 'Edge', str_contains($a, 'OPR') => 'Opera', str_contains($a, 'SamsungBrowser') => 'Samsung', str_contains($a, 'Firefox') => 'Firefox',
        str_contains($a, 'Chrome') || str_contains($a, 'CriOS') => 'Chrome', str_contains($a, 'Safari') => 'Safari', default => '',
    };
    return trim("$so $nav");
}
function cookie_gravar(string $valor, int $expira): void
{
    $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/') . '/';
    setcookie(COOKIE, $valor, ['expires' => $expira, 'path' => $dir, 'secure' => seguro_https(), 'httponly' => true, 'samesite' => 'Lax']);
}
function sessao_criar(int $usuario, bool $lembrar): void
{
    // Única porta de entrada do aplicativo: conta parada não passa por senha, digital nem código.
    match (um('SELECT situacao FROM usuarios WHERE id=?', [$usuario])) {
        'ativo' => null,
        'espera' => throw new Aviso('Sua conta ainda não foi liberada.', tipo: 'espera'),
        default => throw new Aviso('Acesso suspenso.', tipo: 'suspenso'),
    };
    alterar('usuarios', ['visto_em' => agora()], 'id=?', [$usuario]);
    q('DELETE FROM sessoes WHERE expira_em < ?', [agora()]);
    $id = sorteio(18);
    $seg = sorteio(32);
    $dur = $lembrar ? 90 * 86400 : 12 * 3600;
    inserir('sessoes', ['id' => $id, 'usuario_id' => $usuario, 'segredo' => hash('sha256', $seg), 'lembrar' => (int)$lembrar, 'aparelho' => aparelho_nome(),
        'criado_em' => agora(), 'visto_em' => agora(), 'expira_em' => date('Y-m-d H:i:s', time() + $dur)]);
    cookie_gravar("$id.$seg", $lembrar ? time() + $dur : 0);
    $_COOKIE[COOKIE] = "$id.$seg";
    passe_novo($id);
}
function sessao_id(): string { return explode('.', (string)($_COOKIE[COOKIE] ?? ''))[0]; }

/* ---------- passe: prova de que o PIN ou a digital abriu desta vez ---------- */
const PASSE_MINUTOS = 15;
/** Sem argumento, devolve o passe criado neste pedido (vai na resposta). */
function passe_novo(?string $sessao = null): string
{
    static $passe = '';
    if ($sessao !== null) {
        $passe = sorteio(24);
        alterar('sessoes', ['passe' => hash('sha256', $passe), 'passe_ate' => date('Y-m-d H:i:s', time() + PASSE_MINUTOS * 60)], 'id=?', [$sessao]);
    }
    return $passe;
}
/** O PIN vale para a conta toda; a digital, só para o aparelho em que foi ligada. */
function sessao_digital(): int { return (int)um('SELECT digital FROM sessoes WHERE id=?', [sessao_id()]); }
function tranca(array $u): bool { return ($u['pin'] ?? '') !== '' || ($u['digital'] ?? sessao_digital()) > 0; }
function passe_ok(array $u): bool
{
    if (!tranca($u)) return true;
    $s = linha('SELECT passe, passe_ate FROM sessoes WHERE id=?', [sessao_id()]);
    $veio = (string)($_SERVER['HTTP_X_VJ_PASSE'] ?? '');
    if (!$s || $s['passe'] === '' || $veio === '' || !hash_equals($s['passe'], hash('sha256', $veio)) || $s['passe_ate'] < agora()) return false;
    if (strtotime($s['passe_ate']) < time() + (PASSE_MINUTOS - 1) * 60) alterar('sessoes', ['passe_ate' => date('Y-m-d H:i:s', time() + PASSE_MINUTOS * 60)], 'id=?', [sessao_id()]);
    return true;
}
function sessao_usuario(): ?array
{
    $p = explode('.', (string)($_COOKIE[COOKIE] ?? ''), 2);
    if (count($p) !== 2) return null;
    $s = linha('SELECT * FROM sessoes WHERE id=? AND expira_em > ?', [$p[0], agora()]);
    if (!$s || !hash_equals($s['segredo'], hash('sha256', $p[1]))) return null;
    if (strtotime($s['visto_em']) < time() - 900) {
        $dur = $s['lembrar'] ? 90 * 86400 : 12 * 3600;
        alterar('sessoes', ['visto_em' => agora(), 'expira_em' => date('Y-m-d H:i:s', time() + $dur)], 'id=?', [$s['id']]);
        alterar('usuarios', ['visto_em' => agora()], 'id=?', [$s['usuario_id']]);
        if ($s['lembrar']) cookie_gravar($_COOKIE[COOKIE], time() + $dur);
    }
    $app = pedido_app();
    if ($app['versao'] !== '' && isset($s['versao']) && ($s['versao'] !== $app['versao'] || $s['modo'] !== $app['modo'])) alterar('sessoes', ['versao' => $app['versao'], 'modo' => $app['modo'], 'aparelho' => aparelho_nome()], 'id=?', [$s['id']]);
    pedido_de((int)$s['usuario_id']);
    $u = linha("SELECT * FROM usuarios WHERE id=? AND situacao='ativo'", [$s['usuario_id']]);
    return $u ? $u + ['digital' => (int)($s['digital'] ?? 0)] : null;
}
function sessao_sair(): void
{
    q('DELETE FROM sessoes WHERE id=?', [sessao_id()]);
    cookie_gravar('', time() - 86400);
}

/* ---------- limite de tentativas ---------- */
function freio(string $oque, int $max, int $minutos): void
{
    q('DELETE FROM tentativas WHERE quando < ?', [date('Y-m-d H:i:s', time() - 86400)]);
    $n = (int)um('SELECT COUNT(*) FROM tentativas WHERE chave=? AND quando > ?', [hash('sha256', $oque), date('Y-m-d H:i:s', time() - $minutos * 60)]);
    if ($n >= $max) throw new Aviso("Muitas tentativas. Aguarde $minutos minutos.");
}
function freio_marcar(string $oque): void { inserir('tentativas', ['chave' => hash('sha256', $oque), 'quando' => agora()]); }
function ip(): string { return (string)($_SERVER['REMOTE_ADDR'] ?? ''); }

/* ---------- conta ---------- */
function email_ok(array $d): string
{
    $e = mb_strtolower(txt($d, 'email', 160));
    if (!filter_var($e, FILTER_VALIDATE_EMAIL)) throw new Aviso('E-mail inválido.', 'email');
    return $e;
}
/** Conferir contra isto leva o mesmo tempo que uma senha de verdade: a demora não diz se o e-mail existe. */
function senha_falsa(): string { return sprintf('$2y$%02d$', PASSWORD_BCRYPT_DEFAULT_COST) . 'C6UzMDM.H6dfI/f/IKcEeO5bW8bC0cVnN5mXcWQ1n8nJ8nQ1lq5bG'; }
function senha_ok(array $d, string $k = 'senha'): string
{
    $s = (string)($d[$k] ?? '');
    if (mb_strlen($s) < 8) throw new Aviso('Use pelo menos 8 caracteres.', $k);
    if (strlen($s) > 200) throw new Aviso('Senha longa demais.', $k);
    return $s;
}
/** Quem administra abre a porta de todos: a senha dele precisa ser melhor. */
function senha_forte(string $s, array $u): bool
{
    $b = mb_strtolower($s);
    foreach ([explode('@', $u['email'])[0], ...explode(' ', mb_strtolower($u['nome']))] as $p) if (mb_strlen($p) > 3 && str_replace($p, '', $b) !== $b && mb_strlen(str_replace($p, '', $b)) < 8) return false;
    return mb_strlen($s) >= 10 && preg_match('/\p{L}/u', $s) && preg_match('/[^\p{L}]/u', $s) && count(array_unique(mb_str_split($b))) >= 6
        && !preg_match('/^(senha|password|qwerty|abc|mudar|admin|financas)?[\d!@#.]*$/', $b);
}
/** Troca a senha e derruba as sessões. A do painel cai sempre. */
function senha_gravar(array $u, string $senha, string $campo = 'senha', string $manter = ''): void
{
    if ($u['admin'] && !senha_forte($senha, $u)) throw new Aviso('Use 10 ou mais caracteres, com letras e números, sem o seu nome.', $campo);
    alterar('usuarios', ['senha' => password_hash($senha, PASSWORD_DEFAULT)], 'id=?', [$u['id']]);
    q('DELETE FROM sessoes WHERE usuario_id=? AND id<>?', [$u['id'], $manter]);
    q('DELETE FROM painel_sessoes WHERE usuario_id=?', [$u['id']]);
    if ($u['admin']) registrar('Senha da conta trocada', '', (int)$u['id']);
}
function codigo_novo(int $usuario): string
{
    $abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $c = '';
    for ($i = 0; $i < 16; $i++) $c .= ($i && $i % 4 === 0 ? '-' : '') . $abc[random_int(0, 31)];
    alterar('usuarios', ['recuperacao' => hash('sha256', str_replace('-', '', $c))], 'id=?', [$usuario]);
    return $c;
}
function usuario_criar(array $d, bool $admin): array
{
    $nome = txt($d, 'nome', 80, true, 'Nome');
    $email = email_ok($d);
    $senha = senha_ok($d);
    if ($admin && !senha_forte($senha, ['nome' => $nome, 'email' => $email])) throw new Aviso('Use 10 ou mais caracteres, com letras e números, sem o seu nome.', 'senha');
    if (um('SELECT id FROM usuarios WHERE email=?', [$email])) throw new Aviso('Este e-mail já tem conta.', 'email');
    $id = inserir('usuarios', ['nome' => $nome, 'email' => $email, 'senha' => password_hash($senha, PASSWORD_DEFAULT), 'admin' => (int)$admin,
        'cor' => $admin ? '#00A96B' : '#3B6FE0', 'chave_digital' => sorteio(24), 'criado_em' => agora()] + ($admin ? [] : ['termos' => TERMOS, 'termos_em' => agora()]));
    $perfil = perfil_criar('Pessoal', 'pessoal', $id, [$id]);
    alterar('usuarios', ['perfil_id' => $perfil], 'id=?', [$id]);
    return [$id, codigo_novo($id)];
}

function r_entrar(array $d): array
{
    $email = mb_strtolower(txt($d, 'email', 160));
    $chave = 'entrar|' . $email . '|' . ip();
    freio($chave, 6, 15);
    freio('entrar|' . ip(), 30, 15);
    freio('entrar|' . $email, 40, 60);
    $u = linha('SELECT * FROM usuarios WHERE email=?', [$email]);
    $ok = password_verify((string)($d['senha'] ?? ''), $u['senha'] ?? senha_falsa());
    if (!$u || !$ok) {
        freio_marcar($chave);
        freio_marcar('entrar|' . ip());
        freio_marcar('entrar|' . $email);
        throw new Aviso('E-mail ou senha incorretos.', 'senha');
    }
    if (password_needs_rehash($u['senha'], PASSWORD_DEFAULT)) alterar('usuarios', ['senha' => password_hash((string)$d['senha'], PASSWORD_DEFAULT)], 'id=?', [$u['id']]);
    q('DELETE FROM tentativas WHERE chave IN (?, ?)', [hash('sha256', $chave), hash('sha256', 'entrar|' . $email)]);
    sessao_criar($u['id'], !empty($d['lembrar']));
    return inicio_aberto($u);
}
function r_sair(): array { sessao_sair(); return []; }

function r_recuperar(array $d): array
{
    $email = email_ok($d);
    freio('recuperar|' . ip(), 8, 30);
    freio('recuperar|' . $email, 8, 30);
    $cod = strtoupper((string)preg_replace('/[^A-Za-z0-9]/', '', (string)($d['codigo'] ?? '')));
    $u = linha('SELECT * FROM usuarios WHERE email=?', [$email]);
    if (!$u || $u['recuperacao'] === '' || !hash_equals($u['recuperacao'], hash('sha256', $cod))) {
        freio_marcar('recuperar|' . ip());
        freio_marcar('recuperar|' . $email);
        throw new Aviso('E-mail ou código incorretos.', 'codigo');
    }
    senha_gravar($u, senha_ok($d));
    sessao_criar($u['id'], true);
    $cod = codigo_novo($u['id']);
    return inicio(linha('SELECT * FROM usuarios WHERE id=?', [$u['id']])) + ['codigo' => $cod];
}

function r_eu_salvar(array $d, array $u): array
{
    $novo = [];
    if (isset($d['nome'])) $novo['nome'] = txt($d, 'nome', 80, true, 'Nome');
    if (isset($d['cor'])) $novo['cor'] = cor_ok($d['cor'], $u['cor']);
    if (isset($d['tema']) && in_array($d['tema'], ['auto', 'claro', 'escuro'], true)) $novo['tema'] = $d['tema'];
    if (isset($d['email']) && mb_strtolower(trim((string)$d['email'])) !== $u['email']) {
        if (!isset($d['senha'])) throw new Aviso('Confirme com a senha.', tipo: 'senha');
        senha_repetir($d, $u);
        $novo['email'] = email_ok($d);
        if (um('SELECT id FROM usuarios WHERE email=? AND id<>?', [$novo['email'], $u['id']])) throw new Aviso('Este e-mail já tem conta.', 'email');
    }
    alterar('usuarios', $novo, 'id=?', [$u['id']]);
    if ($u['admin'] && isset($novo['email'])) {
        q('DELETE FROM painel_sessoes WHERE usuario_id=?', [$u['id']]);
        registrar('E-mail da conta trocado', $novo['email'], (int)$u['id']);
    }
    return inicio(linha('SELECT * FROM usuarios WHERE id=?', [$u['id']]));
}
function r_senha_trocar(array $d, array $u): array
{
    senha_repetir($d, $u, 'atual', 'Senha atual incorreta.');
    senha_gravar($u, senha_ok($d), 'senha', sessao_id());
    return [];
}

/* ---------- conta nova sem ser pelo vínculo ---------- */
function acesso_ler(array $d): ?array
{
    if (($d['acesso'] ?? '') === '') return null;
    freio('convite|' . ip(), 20, 15);
    $a = linha('SELECT * FROM acessos WHERE codigo=? AND expira_em > ?', [txt($d, 'acesso', 64), agora()]);
    if (!$a) {
        freio_marcar('convite|' . ip());
        throw new Aviso('Este convite não vale mais. Peça outro.', tipo: 'convite');
    }
    return $a;
}
function r_acesso_ver(array $d): array { return ['vale' => acesso_ler($d) !== null]; }
function r_criar_conta(array $d): array
{
    $a = acesso_ler($d);
    $modo = regras()['cadastro'];
    if (!$a && !in_array($modo, ['aberto', 'aprovacao'], true)) throw new Aviso('O cadastro está fechado.');
    freio('criar|' . ip(), 5, 1440);
    if (!$a) freio('criar', 60, 60);
    // Campo que só robô preenche.
    if (($d['site'] ?? '') !== '') throw new Aviso('Não foi possível criar a conta.');
    termos_exigir($d);
    $espera = !$a && $modo === 'aprovacao';
    [$id, $cod] = transacao(function () use ($d, $a, $espera) {
        if ($a && q('DELETE FROM acessos WHERE id=?', [$a['id']])->rowCount() !== 1) throw new Aviso('Este convite já foi usado.', tipo: 'convite');
        $r = usuario_criar($d, false);
        if ($espera) alterar('usuarios', ['situacao' => 'espera'], 'id=?', [$r[0]]);
        if ($a && $a['cortesia']) inserir('assinaturas', ['usuario_id' => $r[0], 'cortesia' => 1, 'alterado_em' => agora()]);
        return $r;
    });
    freio_marcar('criar|' . ip());
    freio_marcar('criar');
    if ($espera) return ['espera' => true, 'codigo' => $cod];
    sessao_criar($id, true);
    return inicio(linha('SELECT * FROM usuarios WHERE id=?', [$id])) + ['codigo' => $cod];
}
/* ---------- senha e código que chega por notificação: apagar a conta e começar do zero ---------- */
/** O código só serve para o que foi pedido: o de começar do zero não apaga a conta. */
function codigo_marca(string $tipo, int $usuario, string $codigo): string { return hash_hmac('sha256', "$tipo|$usuario|$codigo", cofre_chave('apagar')); }
/** Manda o código para todos os aparelhos de alguém. $de: de quem é o pedido. Devolve [código, sessões que receberam]. */
function codigo_mandar(string $tipo, int $de, int $para, string $texto): array
{
    $c = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    q('DELETE FROM desafios WHERE usuario_id=? AND tipo=?', [$de, explode(':', $tipo)[0]]);
    inserir('desafios', ['id' => sorteio(18), 'valor' => codigo_marca($tipo, $de, $c), 'tipo' => explode(':', $tipo)[0], 'usuario_id' => $de, 'expira_em' => date('Y-m-d H:i:s', time() + 600)]);
    return [$c, aviso_mandar($para, ['titulo' => 'Código: ' . substr($c, 0, 3) . ' ' . substr($c, 3), 'texto' => $texto, 'tag' => 'vj-codigo', 'id' => ''], 600)];
}
/** Se o serviço de avisos não alcançou este aparelho, ele mesmo mostra a notificação. */
function codigo_resposta(array $d, string $c, array $foi): array
{
    $aqui = in_array(sessao_id(), $foi, true);
    return ['chegou' => $aqui, 'outros' => count($foi) > 0, 'codigo' => !empty($d['mostra']) && !$aqui ? $c : null];
}
function codigo_limpo(array $d, string $k = 'codigo'): string { return strtoupper((string)preg_replace('/[^A-Za-z0-9]/', '', txt($d, $k, 40))); }
/** Sem notificação no aparelho, vale o código de recuperação da conta. */
function codigo_certo(string $tipo, array $u, string $c): bool
{
    if (strlen($c) !== 6) return $u['recuperacao'] !== '' && hash_equals($u['recuperacao'], hash('sha256', $c));
    return (bool)um('SELECT 1 FROM desafios WHERE usuario_id=? AND tipo=? AND valor=? AND expira_em > ?', [$u['id'], explode(':', $tipo)[0], codigo_marca($tipo, (int)$u['id'], $c), agora()]);
}
function codigo_errado(array $u, string $campo = 'codigo'): never
{
    freio_marcar('apagar|' . $u['id']);
    throw new Aviso('Código incorreto.', $campo);
}
function r_apagar_codigo(array $d, array $u): array
{
    if ($u['admin']) throw new Aviso('Quem administra não pode apagar a própria conta.');
    senha_repetir($d, $u);
    freio('codigo-apagar|' . $u['id'], 6, 30);
    freio_marcar('codigo-apagar|' . $u['id']);
    [$c, $foi] = codigo_mandar('apagar', (int)$u['id'], (int)$u['id'], 'Para apagar sua conta do VJ Finanças. Vale por 10 minutos. Se não foi você, troque a senha.');
    return codigo_resposta($d, $c, $foi);
}
function r_eu_apagar(array $d, array $u): array
{
    if ($u['admin']) throw new Aviso('Quem administra não pode apagar a própria conta.');
    senha_repetir($d, $u);
    freio('apagar|' . $u['id'], 6, 15);
    if (!codigo_certo('apagar', $u, codigo_limpo($d))) codigo_errado($u);
    cobrancas_encerrar((int)$u['id']);
    usuario_apagar((int)$u['id']);
    cookie_gravar('', time() - 86400);
    return [];
}
/** Repete a senha antes do que daria a conta para outra pessoa. */
function senha_repetir(array $d, array $u, string $k = 'senha', string $erro = 'Senha incorreta.'): void
{
    freio('senha|' . $u['id'], 6, 15);
    if (password_verify((string)($d[$k] ?? ''), $u['senha'])) return;
    freio_marcar('senha|' . $u['id']);
    throw new Aviso($erro, $k);
}
function r_codigo_novo(array $d, array $u): array
{
    senha_repetir($d, $u);
    return ['codigo' => codigo_novo($u['id'])];
}

function r_seguranca(array $d, array $u): array
{
    return [
        'aparelhos' => array_map(fn($s) => ['id' => $s['id'], 'nome' => $s['aparelho'], 'visto' => $s['visto_em'], 'atual' => $s['id'] === sessao_id()],
            linhas('SELECT id, aparelho, visto_em FROM sessoes WHERE usuario_id=? AND expira_em > ? ORDER BY visto_em DESC', [$u['id'], agora()])),
        'digitais' => array_map(fn($g) => $g + ['esta' => (int)$g['id'] === sessao_digital()], linhas('SELECT id, aparelho nome, criado_em FROM digitais WHERE usuario_id=? ORDER BY id DESC', [$u['id']])),
    ];
}
function r_aparelho_sair(array $d, array $u): array
{
    q('DELETE FROM sessoes WHERE id=? AND usuario_id=?', [(string)($d['id'] ?? ''), $u['id']]);
    return r_seguranca($d, $u);
}

/* ---------- PIN ---------- */
const PIN_ERROS = 5;
function pin_ok(array $d, string $k = 'pin'): string
{
    $p = (string)($d[$k] ?? '');
    if (!preg_match('/^\d{4}$/', $p)) throw new Aviso('O PIN tem 4 números.', $k);
    return $p;
}
/** Confere o PIN. Depois de 5 erros a sessão cai e só a senha abre. */
function pin_conferir(array $u, string $pin): void
{
    $chave = 'pin|' . $u['id'] . '|' . sessao_id();
    if (password_verify($pin, $u['pin'])) {
        q('DELETE FROM tentativas WHERE chave=?', [hash('sha256', $chave)]);
        return;
    }
    freio_marcar($chave);
    $resta = PIN_ERROS - (int)um('SELECT COUNT(*) FROM tentativas WHERE chave=? AND quando > ?', [hash('sha256', $chave), date('Y-m-d H:i:s', time() - 86400)]);
    if ($resta <= 0) {
        sessao_sair();
        throw new Aviso('PIN errado 5 vezes. Entre com a senha.', tipo: 'entrar');
    }
    throw new Aviso($resta === 1 ? 'PIN errado. Última tentativa.' : 'PIN errado', 'pin');
}
function r_pin_abrir(array $d, array $u): array
{
    if ($u['pin'] !== '') pin_conferir($u, (string)($d['pin'] ?? ''));
    elseif (tranca($u)) throw new Aviso('O PIN está desligado. Use a digital ou a senha.', 'pin');
    passe_novo(sessao_id());
    return inicio_aberto($u);
}
function r_pin_salvar(array $d, array $u): array
{
    if ($u['pin'] !== '') pin_conferir($u, (string)($d['atual'] ?? ''));
    $u['pin'] = password_hash(pin_ok($d), PASSWORD_DEFAULT);
    alterar('usuarios', ['pin' => $u['pin']], 'id=?', [$u['id']]);
    alterar('sessoes', ['passe' => ''], 'usuario_id=?', [$u['id']]);
    passe_novo(sessao_id());
    return inicio($u);
}
function r_pin_remover(array $d, array $u): array
{
    if ($u['pin'] !== '') pin_conferir($u, (string)($d['atual'] ?? ''));
    alterar('usuarios', ['pin' => $u['pin'] = ''], 'id=?', [$u['id']]);
    return inicio($u);
}
/** A senha da conta abre. O PIN esquecido é desativado; a digital continua ligada. */
function r_pin_esqueci(array $d, array $u): array
{
    senha_repetir($d, $u);
    if ($u['pin'] !== '') alterar('usuarios', ['pin' => $u['pin'] = ''], 'id=?', [$u['id']]);
    // A digital que abria este aparelho foi removida em outro: não há mais o que pedir.
    if ($u['digital'] && !um('SELECT 1 FROM digitais WHERE id=? AND usuario_id=?', [$u['digital'], $u['id']])) alterar('sessoes', ['digital' => $u['digital'] = 0], 'id=?', [sessao_id()]);
    passe_novo(sessao_id());
    return inicio_aberto($u);
}
function r_trancar(array $d, array $u): array
{
    alterar('sessoes', ['passe' => ''], 'id=?', [sessao_id()]);
    return [];
}

/* ---------- foto ---------- */
function r_foto_salvar(array $d, array $u): array
{
    $b = (string)($d['imagem'] ?? '');
    $bin = strlen($b) <= 700_000 ? base64_decode($b, true) : false;
    $info = $bin ? @getimagesizefromstring($bin) : false;
    if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true) || $info[0] > 1200 || $info[1] > 1200) throw new Aviso('Esta imagem não serve. Escolha outra.');
    $tipo = $info['mime'];
    // Redesenhar joga fora qualquer coisa escondida no arquivo.
    if (function_exists('imagecreatefromstring') && ($i = @imagecreatefromstring($bin))) {
        $lado = min(imagesx($i), imagesy($i));
        $n = imagecreatetruecolor(320, 320);
        imagefill($n, 0, 0, imagecolorallocate($n, 255, 255, 255));
        imagecopyresampled($n, $i, 0, 0, intdiv(imagesx($i) - $lado, 2), intdiv(imagesy($i) - $lado, 2), 320, 320, $lado, $lado);
        ob_start();
        imagejpeg($n, null, 86);
        $bin = (string)ob_get_clean();
        $tipo = 'image/jpeg';
    }
    q('REPLACE INTO fotos (usuario_id, tipo, dados) VALUES (?, ?, ?)', [$u['id'], $tipo, base64_encode($bin)]);
    alterar('usuarios', ['foto' => $u['foto'] = substr(hash('sha256', $bin), 0, 12)], 'id=?', [$u['id']]);
    return inicio($u);
}
function r_foto_apagar(array $d, array $u): array
{
    q('DELETE FROM fotos WHERE usuario_id=?', [$u['id']]);
    alterar('usuarios', ['foto' => $u['foto'] = ''], 'id=?', [$u['id']]);
    return inicio($u);
}

/* ---------- digital (WebAuthn) ---------- */
function dominio(): string { return (string)preg_replace('/:\d+$/', '', strtolower((string)($_SERVER['HTTP_HOST'] ?? 'localhost'))); }
function desafio_criar(string $tipo, ?int $usuario): array
{
    q('DELETE FROM desafios WHERE expira_em < ?', [agora()]);
    $d = ['id' => sorteio(18), 'valor' => sorteio(32)];
    inserir('desafios', $d + ['tipo' => $tipo, 'usuario_id' => $usuario, 'expira_em' => date('Y-m-d H:i:s', time() + 300)]);
    return $d;
}
/** Confere desafio, origem, domínio e presença do dono. Devolve os dados assinados. */
function digital_conferir(array $d, string $tipo, string $wa, ?int $usuario): array
{
    $des = linha('SELECT * FROM desafios WHERE id=? AND tipo=? AND expira_em > ?', [(string)($d['desafio'] ?? ''), $tipo, agora()]);
    q('DELETE FROM desafios WHERE id=?', [(string)($d['desafio'] ?? '')]);
    if (!$des || ($usuario !== null && (int)$des['usuario_id'] !== $usuario)) throw new Aviso('Tempo esgotado. Tente de novo.');
    $cliente = b64u_ler((string)($d['cliente'] ?? ''));
    $c = json_decode($cliente, true);
    $auth = b64u_ler((string)($d['autenticador'] ?? ''));
    $origem = (seguro_https() ? 'https://' : 'http://') . strtolower((string)($_SERVER['HTTP_HOST'] ?? ''));
    if (!is_array($c) || ($c['type'] ?? '') !== $wa || !hash_equals($des['valor'], (string)($c['challenge'] ?? '')) || strtolower((string)($c['origin'] ?? '')) !== $origem
        || strlen($auth) < 37 || !hash_equals(hash('sha256', dominio(), true), substr($auth, 0, 32)) || (ord($auth[32]) & 5) !== 5)
        throw new Aviso('Não foi possível confirmar a digital.');
    return [$auth, $cliente];
}
function r_digital_preparar(array $d, array $u): array
{
    $des = desafio_criar('registro', $u['id']);
    return ['desafio' => $des['id'], 'valor' => $des['valor'], 'dominio' => dominio(), 'usuario' => ['id' => $u['chave_digital'], 'nome' => $u['email'], 'exibir' => $u['nome']],
        'existentes' => array_column(linhas('SELECT credencial FROM digitais WHERE usuario_id=?', [$u['id']]), 'credencial')];
}
function r_digital_salvar(array $d, array $u): array
{
    [$auth] = digital_conferir($d, 'registro', 'webauthn.create', $u['id']);
    $cred = (string)($d['credencial'] ?? '');
    $tam = strlen($auth) >= 55 ? unpack('n', substr($auth, 53, 2))[1] : 0;
    if (!$tam || substr($auth, 55, $tam) !== b64u_ler($cred) || strlen($cred) > 500) throw new Aviso('Este aparelho não é compatível.');
    $pem = "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode(b64u_ler((string)($d['chave'] ?? ''))), 64, "\n") . "-----END PUBLIC KEY-----\n";
    if (!openssl_pkey_get_public($pem)) throw new Aviso('Este aparelho não é compatível.');
    q('DELETE FROM digitais WHERE credencial=? AND usuario_id=?', [$cred, $u['id']]);
    $id = inserir('digitais', ['usuario_id' => $u['id'], 'credencial' => $cred, 'chave' => $pem, 'contador' => unpack('N', substr($auth, 33, 4))[1], 'aparelho' => aparelho_nome(), 'criado_em' => agora()]);
    return digital_ligada($id, $u);
}
/** Este aparelho passa a abrir com esta digital. */
function digital_ligada(int $id, array $u): array
{
    alterar('sessoes', ['digital' => $u['digital'] = $id], 'id=?', [sessao_id()]);
    passe_novo(sessao_id());
    return inicio_aberto($u) + ['digital_id' => $id];
}
/** Entrou de novo com a senha neste aparelho: a escolha que ele guardou volta a valer. */
function r_digital_ligar(array $d, array $u): array
{
    $id = (int)um('SELECT id FROM digitais WHERE id=? AND usuario_id=?', [numero($d, 'id'), $u['id']]);
    return $id ? digital_ligada($id, $u) : inicio($u) + ['sumiu' => !um('SELECT 1 FROM digitais WHERE id=?', [numero($d, 'id')])];
}
/** Para parar de pedir a digital é preciso a própria digital ou a senha da conta. */
function r_digital_desligar(array $d, array $u): array
{
    if (isset($d['senha'])) senha_repetir($d, $u);
    elseif ((int)digital_provar($d)['usuario_id'] !== (int)$u['id']) throw new Aviso('Esta digital é de outra conta.');
    alterar('sessoes', ['digital' => $u['digital'] = 0], 'id=?', [sessao_id()]);
    return inicio($u);
}
function r_digital_apagar(array $d, array $u): array
{
    if ($u['digital'] && $u['digital'] === numero($d, 'id')) throw new Aviso('Esta digital abre este aparelho. Desligue antes.');
    q('DELETE FROM digitais WHERE id=? AND usuario_id=?', [numero($d, 'id'), $u['id']]);
    return r_seguranca($d, $u);
}
function r_digital_pedir(): array
{
    $des = desafio_criar('entrada', null);
    // Com alguém já dentro, o celular recebe quais digitais valem e pede o dedo direto, sem perguntar a conta.
    $u = sessao_usuario();
    $c = $u ? array_column(linhas('SELECT credencial FROM digitais WHERE usuario_id=?' . ($u['digital'] ? ' AND id=' . (int)$u['digital'] : ''), [$u['id']]), 'credencial') : [];
    return ['desafio' => $des['id'], 'valor' => $des['valor'], 'dominio' => dominio(), 'credenciais' => $c];
}
/** Confere a assinatura do aparelho e devolve a digital cadastrada. */
function digital_provar(array $d): array
{
    freio('digital|' . ip(), 20, 15);
    [$auth, $cliente] = digital_conferir($d, 'entrada', 'webauthn.get', null);
    $g = linha('SELECT * FROM digitais WHERE credencial=?', [(string)($d['credencial'] ?? '')]);
    $cont = unpack('N', substr($auth, 33, 4))[1];
    if (!$g || openssl_verify($auth . hash('sha256', $cliente, true), b64u_ler((string)($d['assinatura'] ?? '')), $g['chave'], OPENSSL_ALGO_SHA256) !== 1
        || ($g['contador'] > 0 && $cont <= $g['contador'])) {
        freio_marcar('digital|' . ip());
        throw new Aviso('Digital não reconhecida. Entre com a senha.', tipo: 'digital');
    }
    alterar('digitais', ['contador' => $cont], 'id=?', [$g['id']]);
    return $g;
}
function r_digital_entrar(array $d): array
{
    $g = digital_provar($d);
    // No desbloqueio a sessão já existe: basta um passe novo.
    $atual = sessao_usuario();
    if ($atual && (int)$atual['id'] === (int)$g['usuario_id']) passe_novo(sessao_id());
    else sessao_criar($g['usuario_id'], true);
    $u = linha('SELECT * FROM usuarios WHERE id=?', [$g['usuario_id']]);
    return !empty($d['ligar']) ? digital_ligada((int)$g['id'], $u) : inicio_aberto($u);
}
