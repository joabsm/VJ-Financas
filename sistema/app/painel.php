<?php
declare(strict_types=1);
/*
 * Área administrativa. Sessão, cookie e regras próprias: entrar no aplicativo não abre o painel.
 * Aqui não existe rota que leia lançamentos, contas ou saldos de ninguém.
 */
const PAINEL_COOKIE = 'vj_painel';
const PAINEL_APARELHO = 'vj_painel_aparelho';
const PAINEL_PARADO = 15 * 60;      // sem uso
const PAINEL_TOTAL = 4 * 3600;      // no máximo
const PAINEL_CONFIRMA = 5 * 60;     // validade do código para ações delicadas

/** Quantas coisas esperam por quem administra. */
function fila_total(): int
{
    return (int)um("SELECT (SELECT COUNT(*) FROM usuarios WHERE situacao='espera') + (SELECT COUNT(*) FROM chamados WHERE novo_painel=1 AND resolvido=0) + (SELECT COUNT(*) FROM pagamentos WHERE situacao='conferir')");
}

/* ---------- cookie e sessão ---------- */
function painel_https(): bool { return seguro_https() || str_starts_with(strtolower((string)($_SERVER['HTTP_ORIGIN'] ?? '')), 'https://'); }
function painel_cookie(string $nome, string $valor, int $expira = 0): void
{
    $dir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/') . '/';
    setcookie($nome, $valor, ['expires' => $expira, 'path' => $dir, 'secure' => painel_https(), 'httponly' => true, 'samesite' => 'Strict']);
}
function painel_navegador(): string { return hash('sha256', (string)($_SERVER['HTTP_USER_AGENT'] ?? '')); }
function painel_sessao(bool $renovar = true): ?array
{
    $p = explode('.', (string)($_COOKIE[PAINEL_COOKIE] ?? ''), 2);
    if (count($p) !== 2) return null;
    $s = linha('SELECT * FROM painel_sessoes WHERE id=?', [$p[0]]);
    if (!$s || !hash_equals($s['segredo'], hash('sha256', $p[1])) || !hash_equals($s['navegador'], painel_navegador())) return null;
    if (strtotime($s['visto_em']) < time() - PAINEL_PARADO || strtotime($s['criado_em']) < time() - PAINEL_TOTAL) {
        q('DELETE FROM painel_sessoes WHERE id=?', [$s['id']]);
        return null;
    }
    $u = linha("SELECT * FROM usuarios WHERE id=? AND admin=1 AND situacao='ativo'", [$s['usuario_id']]);
    if (!$u) return null;
    if ($renovar && strtotime($s['visto_em']) < time() - 20) alterar('painel_sessoes', ['visto_em' => agora()], 'id=?', [$s['id']]);
    return $u + ['sessao' => $s];
}
/** Um aparelho por vez: entrar aqui derruba a sessão que estiver aberta em outro lugar. */
function painel_sessao_criar(int $usuario): void
{
    q('DELETE FROM painel_sessoes WHERE usuario_id=?', [$usuario]);
    $id = sorteio(18);
    $seg = sorteio(32);
    inserir('painel_sessoes', ['id' => $id, 'usuario_id' => $usuario, 'segredo' => hash('sha256', $seg), 'navegador' => painel_navegador(), 'criado_em' => agora(), 'visto_em' => agora(), 'confirmado_em' => agora()]);
    painel_cookie(PAINEL_COOKIE, "$id.$seg");
}
/** Aparelho que já entrou uma vez tem o próprio limite de erros: atacante de fora não tranca o dono. */
function painel_aparelho(?int $gravar = null): int
{
    $assina = fn(int $u, string $r) => hash_hmac('sha256', "$u.$r." . (string)um('SELECT ativado_em FROM painel_acesso WHERE usuario_id=?', [$u]), cofre_chave('aparelho'));
    if ($gravar !== null) {
        $r = sorteio(18);
        painel_cookie(PAINEL_APARELHO, "$gravar.$r." . $assina($gravar, $r), time() + 180 * 86400);
        return $gravar;
    }
    $p = explode('.', (string)($_COOKIE[PAINEL_APARELHO] ?? ''));
    return count($p) === 3 && ctype_digit($p[0]) && hash_equals($assina((int)$p[0], $p[1]), $p[2]) ? (int)$p[0] : 0;
}

/* ---------- entrar ---------- */
function p_entrar(array $d): array
{
    $email = mb_strtolower(txt($d, 'email', 160));
    $ap = painel_aparelho();
    $chaves = ['painel|' . ip() => [5, 15], ($ap ? "painel|aparelho|$ap" : "painel|conta|$email") => [10, 60], 'painel|todos' => [60, 60]];
    foreach ($chaves as $k => [$n, $min]) if ($k !== 'painel|todos' || !$ap) freio($k, $n, $min);
    $u = linha("SELECT u.* FROM usuarios u JOIN painel_acesso a ON a.usuario_id=u.id WHERE u.email=? AND u.admin=1 AND u.situacao='ativo'", [$email]);
    $senha = password_verify((string)($d['senha'] ?? ''), $u['senha'] ?? senha_falsa());
    // Os dois são sempre conferidos e a resposta é uma só: ninguém descobre qual deles acertou.
    $fator = segundo_fator($u && $senha ? (int)$u['id'] : 0, txt($d, 'codigo', 40));
    if (!$u || !$senha || !in_array($fator, ['celular', 'reserva'], true)) {
        foreach ($chaves as $k => $_) freio_marcar($k);
        registrar('Entrada recusada', $email, (int)($u['id'] ?? 0));
        throw new Aviso($fator === 'repetido' ? 'Este código já foi usado. Espere o próximo.' : 'E-mail, senha ou código incorreto.', 'codigo');
    }
    foreach (array_slice(array_keys($chaves), 0, 2) as $k) q('DELETE FROM tentativas WHERE chave=?', [hash('sha256', $k)]);
    painel_sessao_criar((int)$u['id']);
    if ($ap !== (int)$u['id']) painel_aparelho((int)$u['id']);
    registrar('Entrou' . ($ap ? '' : ' em aparelho novo') . ($fator === 'reserva' ? ' com código reserva' : ''), '', (int)$u['id']);
    return p_inicio([], $u);
}
function p_sair(array $d, array $u): array
{
    q('DELETE FROM painel_sessoes WHERE usuario_id=?', [$u['id']]);
    painel_cookie(PAINEL_COOKIE, '', time() - 86400);
    registrar('Saiu', '', (int)$u['id']);
    return [];
}
function p_confirmar(array $d, array $u): array
{
    freio("confirmar|{$u['id']}", 5, 15);
    $f = segundo_fator((int)$u['id'], txt($d, 'codigo', 40));
    if (!in_array($f, ['celular', 'reserva'], true)) {
        freio_marcar("confirmar|{$u['id']}");
        throw new Aviso($f === 'repetido' ? 'Este código já foi usado. Espere o próximo.' : 'Código incorreto.', 'codigo');
    }
    alterar('painel_sessoes', ['confirmado_em' => agora()], 'id=?', [$u['sessao']['id']]);
    return [];
}

/* ---------- ativar: só quem abre os arquivos da hospedagem consegue ---------- */
const ATIVAR_ARQUIVO = DADOS . '/codigo-do-painel.php';
/** Só números, para não confundir letra com número ao copiar. O prazo vai escrito no arquivo: o relógio dos arquivos da hospedagem pode ser outro. */
function ativar_codigo(int $folga = 0): string
{
    $t = is_file(ATIVAR_ARQUIVO) ? (string)file_get_contents(ATIVAR_ARQUIVO) : '';
    return preg_match('/CODIGO: ([\d-]{14})\s.*?ate=(\d+)/s', $t, $m) && (int)$m[2] > time() + $folga ? str_replace('-', '', $m[1]) : '';
}
/** Grava o código em um arquivo que a web não entrega. A resposta não traz o código. */
function p_ativar_codigo(array $d): array
{
    // Perto de vencer já troca, para ninguém copiar um código que morre no caminho.
    if (ativar_codigo(900) === '') {
        freio('ativar-codigo|' . ip(), 10, 60);
        freio_marcar('ativar-codigo|' . ip());
        $c = implode('-', str_split(str_pad((string)random_int(0, 999_999_999_999), 12, '0', STR_PAD_LEFT), 4));
        $ate = time() + 7200;
        if (@file_put_contents(ATIVAR_ARQUIVO, "<?php exit; /*\n\nCODIGO: $c\n\nVale ate " . date('H:i', $ate) . "\n\nate=$ate\n*/\n", LOCK_EX) === false) throw new Aviso('Sem permissão para gravar na pasta dados.');
        clearstatcache();
    }
    return ['arquivo' => 'dados/codigo-do-painel.php'];
}
function ativar_segredo(string $desafio): string { return substr(hash_hmac('sha256', $desafio, cofre_chave('ativar'), true), 0, 20); }
function ativar_dados(array $u): array
{
    $des = desafio_criar('painel', (int)$u['id']);
    $s = base32(ativar_segredo($des['id'] . $des['valor']));
    return ['desafio' => $des['id'], 'chave' => $s, 'link' => 'otpauth://totp/' . rawurlencode('VJ Finanças') . ':' . rawurlencode($u['email']) . "?secret=$s&issuer=" . rawurlencode('VJ Finanças')];
}
function p_ativar(array $d): array
{
    freio('ativar|' . ip(), 10, 15);
    freio('ativar', 40, 60);
    $nova = isset($d['nova_senha']);
    $email = mb_strtolower(txt($d, 'email', 160));
    $u = linha("SELECT * FROM usuarios WHERE email=? AND admin=1 AND situacao='ativo'", [$email]);
    $senha = password_verify((string)($d['senha'] ?? ''), $u['senha'] ?? senha_falsa());
    $certo = ativar_codigo();
    $veio = (string)preg_replace('/\D/', '', txt($d, 'servidor', 60));
    // Sem o código do servidor a resposta não fala do e-mail nem da senha. Com ele, a pessoa já provou que
    // abre os arquivos da hospedagem, então dá para dizer onde está o erro e até criar outra senha.
    [$erro, $campo] = match (true) {
        $certo === '' => ['Este código venceu. Abra o arquivo de novo.', 'servidor'],
        !hash_equals($certo, $veio) => ['Código diferente do que está no arquivo.', 'servidor'],
        !$u => ['Este e-mail não é o da conta principal.', 'email'],
        !$nova && !$senha => ['Senha incorreta.', 'senha'],
        default => ['', ''],
    };
    if ($erro !== '') {
        freio_marcar('ativar|' . ip());
        freio_marcar('ativar');
        registrar('Ativação recusada', $email, (int)($u['id'] ?? 0));
        if ($certo === '') p_ativar_codigo([]);
        throw new Aviso($erro, $campo);
    }
    if ($nova) senha_gravar($u, senha_ok($d, 'nova_senha'), 'nova_senha');
    elseif (!senha_forte((string)$d['senha'], $u)) throw new Aviso('Senha fraca para administrar. Crie uma nova.', 'senha');
    return ativar_dados($u);
}
/** O celular mostrou o código certo: grava, entrega os reservas e entra. */
function p_ativar_concluir(array $d): array
{
    $id = (string)($d['desafio'] ?? '');
    freio('ativar-fim|' . $id, 6, 15);
    $des = linha("SELECT * FROM desafios WHERE id=? AND tipo='painel' AND expira_em > ?", [$id, agora()]) ?? throw new Aviso('Tempo esgotado. Comece de novo.', tipo: 'recomecar');
    $s = ativar_segredo($des['id'] . $des['valor']);
    $passo = totp_passo($s, (string)preg_replace('/\D/', '', txt($d, 'codigo', 12)));
    if ($passo === null) {
        freio_marcar('ativar-fim|' . $id);
        throw new Aviso('Código incorreto.', 'codigo');
    }
    $uid = (int)$des['usuario_id'];
    $novo = !um('SELECT 1 FROM painel_acesso WHERE usuario_id=?', [$uid]);
    $reservas = transacao(function () use ($uid, $s, $passo, $id) {
        if (q('DELETE FROM desafios WHERE id=?', [$id])->rowCount() !== 1) throw new Aviso('Tempo esgotado. Comece de novo.', tipo: 'recomecar');
        q('REPLACE INTO painel_acesso (usuario_id, segredo, ultimo_passo, ativado_em) VALUES (?, ?, ?, ?)', [$uid, cofre_fechar($s, "2f|$uid"), $passo, agora()]);
        return reservas_criar($uid);
    });
    @unlink(ATIVAR_ARQUIVO);
    painel_sessao_criar($uid);
    painel_aparelho($uid);
    registrar($novo ? 'Verificação ativada' : 'Verificação trocada', '', $uid);
    return ['reservas' => $reservas] + p_inicio([], linha('SELECT * FROM usuarios WHERE id=?', [$uid]));
}
function p_verificacao_trocar(array $d, array $u): array { return ativar_dados($u); }
function p_reservas(array $d, array $u): array
{
    $l = reservas_criar((int)$u['id']);
    registrar('Códigos reserva refeitos', '', (int)$u['id']);
    return ['reservas' => $l];
}

/* ---------- visão geral ---------- */
function p_inicio(array $d, array $u): array
{
    return ['eu' => ['id' => $u['id'], 'nome' => $u['nome'], 'email' => $u['email'], 'cor' => $u['cor'], 'foto' => ''], 'hoje' => hoje(), 'versao' => versao_info()['versao'], 'cobranca' => regras()['cobranca'], 'fila' => painel_fila()];
}
function painel_fila(): array
{
    return linha("SELECT (SELECT COUNT(*) FROM usuarios WHERE situacao='espera') usuarios, (SELECT COUNT(*) FROM chamados WHERE novo_painel=1 AND resolvido=0) suporte, (SELECT COUNT(*) FROM pagamentos WHERE situacao='conferir') assinaturas");
}
function p_resumo(array $d, array $u): array
{
    $mes = substr(hoje(), 0, 7);
    $de = mes_mais($mes, -5) . '-01';
    $receita = array_column(linhas("SELECT DATE_FORMAT(data, '%Y-%m') mes, SUM(valor) valor FROM pagamentos WHERE situacao='pago' AND data>=? GROUP BY mes", [$de]), 'valor', 'mes');
    $novos = array_column(linhas("SELECT DATE_FORMAT(criado_em, '%Y-%m') mes, COUNT(*) n FROM usuarios WHERE criado_em>=? GROUP BY mes", [$de]), 'n', 'mes');
    $meses = [];
    for ($i = -5; $i <= 0; $i++) $meses[] = ['mes' => $m = mes_mais($mes, $i), 'receita' => (int)($receita[$m] ?? 0), 'novos' => (int)($novos[$m] ?? 0)];
    $vencendo = regras()['cobranca'] ? linhas("SELECT u.id, u.nome, u.cor, a.ate FROM assinaturas a JOIN usuarios u ON u.id=a.usuario_id WHERE a.cortesia=0 AND u.situacao='ativo' AND a.ate BETWEEN ? AND ? ORDER BY a.ate LIMIT 8", [somar_dias(hoje(), -regras()['tolerancia']), somar_dias(hoje(), 7)]) : [];
    return ['fila' => painel_fila(), 'meses' => $meses, 'vencendo' => $vencendo,
        'usuarios' => (int)um("SELECT COUNT(*) FROM usuarios WHERE situacao='ativo'"), 'usando' => (int)um('SELECT COUNT(*) FROM usuarios WHERE situacao=\'ativo\' AND visto_em > ?', [date('Y-m-d H:i:s', time() - 7 * 86400)]),
        'espera' => linhas("SELECT id, nome, email, cor, criado_em FROM usuarios WHERE situacao='espera' ORDER BY id LIMIT 8"),
        'conferir' => linhas("SELECT p.id, p.usuario_id, p.nome, u.cor, p.plano, p.valor, p.codigo, p.data FROM pagamentos p LEFT JOIN usuarios u ON u.id=p.usuario_id WHERE p.situacao='conferir' ORDER BY p.id LIMIT 8"),
        'chamados' => linhas('SELECT c.id, c.assunto, c.mexido_em, u.nome, u.cor FROM chamados c JOIN usuarios u ON u.id=c.usuario_id WHERE c.novo_painel=1 AND c.resolvido=0 ORDER BY c.mexido_em LIMIT 8'),
        'mp_erro' => pix_modo() === 'mp' ? mp_problema() : null,
        'recusadas' => (int)um("SELECT COUNT(*) FROM painel_registro WHERE acao IN ('Entrada recusada', 'Ativação recusada') AND quando > ?", [date('Y-m-d H:i:s', time() - 7 * 86400)])];
}

/* ---------- usuários ---------- */
function p_usuarios(array $d, array $u): array
{
    $cobra = regras()['cobranca'];
    $todos = linhas('SELECT id, nome, email, cor, admin, situacao, criado_em, visto_em FROM usuarios ORDER BY id DESC LIMIT 5000');
    $ass = array_column(linhas('SELECT * FROM assinaturas'), null, 'usuario_id');
    $par = [];
    foreach (linhas("SELECT p.id, m.usuario_id FROM perfis p JOIN perfil_membros m ON m.perfil_id=p.id AND m.ativo=1 WHERE p.tipo='conjunto'") as $m) $par[$m['id']][] = (int)$m['usuario_id'];
    $com = [];
    foreach ($par as $l) if (count($l) === 2) [$com[$l[0]], $com[$l[1]]] = [$l[1], $l[0]];
    $por = array_column($todos, null, 'id');
    $calc = fn(array $x) => assinatura_calcular($x, $ass[$x['id']] ?? null);
    $busca = mb_strtolower(txt($d, 'q', 80));
    $filtro = (string)($d['filtro'] ?? 'todos');
    $n = ['todos' => 0, 'espera' => 0, 'bloqueado' => 0, 'vencida' => 0];
    $lista = [];
    foreach ($todos as $x) {
        $s = $cobra ? $calc($x) : ['situacao' => 'livre', 'ate' => null];
        $dela = isset($com[$x['id']], $por[$com[$x['id']]]) ? $por[$com[$x['id']]] : null;
        if ($cobra && $dela && $dela['situacao'] === 'ativo') {
            $o = $calc($dela);
            if (MELHOR[$o['situacao']] < min(3, MELHOR[$s['situacao']])) $s = $o;
        }
        $x += ['assinatura' => $s, 'com' => $dela['nome'] ?? null];
        $n['todos']++;
        if (isset($n[$x['situacao']])) $n[$x['situacao']]++;
        if ($s['situacao'] === 'vencida') $n['vencida']++;
        if ($filtro === 'vencida' ? $s['situacao'] !== 'vencida' : ($filtro !== 'todos' && $x['situacao'] !== $filtro)) continue;
        if ($busca !== '' && !str_contains(mb_strtolower($x['nome'] . ' ' . $x['email']), $busca)) continue;
        $lista[] = $x;
    }
    $ate = max(40, min(1000, numero($d, 'ate')));
    return ['contagem' => $n, 'total' => count($lista), 'lista' => array_slice($lista, 0, $ate), 'cobranca' => $cobra, 'fila' => painel_fila(), 'cadastro' => regras()['cadastro']];
}
function usuario_alvo(array $d, bool $mexer = true): array
{
    $x = linha('SELECT * FROM usuarios WHERE id=?', [numero($d, 'id')]) ?? throw new Aviso('Esta conta não existe mais.', tipo: 'sumiu');
    if ($mexer && $x['admin']) throw new Aviso('A conta de quem administra não muda por aqui.');
    return $x;
}
function p_usuario(array $d, array $u): array
{
    $x = usuario_alvo($d, false);
    $v = vinculo_atual((int)$x['id']);
    $a = linha('SELECT a.*, p.nome plano FROM assinaturas a LEFT JOIN planos p ON p.id=a.plano_id WHERE a.usuario_id=?', [$x['id']]);
    return ['usuario' => array_intersect_key($x, array_flip(['id', 'nome', 'email', 'cor', 'admin', 'situacao', 'criado_em', 'visto_em'])) + ['com' => $v ? $v['nome'] : null, 'aparelhos' => (int)um('SELECT COUNT(*) FROM sessoes WHERE usuario_id=? AND expira_em > ?', [$x['id'], agora()])],
        'cobranca' => regras()['cobranca'], 'assinatura' => assinatura_de($x), 'propria' => $a ? ['cortesia' => (bool)$a['cortesia'], 'ate' => $a['ate'], 'plano_id' => $a['plano_id'], 'plano' => $a['plano']] : null,
        'planos' => planos_lista(), 'pix' => pix_modo(), 'aberta' => ($c = cobranca_aberta((int)$x['id'])) ? ['id' => $c['id'], 'valor' => $c['valor']] : null,
        'pagamentos' => linhas('SELECT p.id, p.plano, p.valor, p.forma, p.situacao, p.data, p.de, p.ate, c.id cobranca FROM pagamentos p LEFT JOIN cobrancas c ON c.pagamento_id=p.id WHERE p.usuario_id=? ORDER BY p.id DESC LIMIT 24', [$x['id']]),
        'chamados' => linhas('SELECT id, assunto, resolvido, mexido_em FROM chamados WHERE usuario_id=? ORDER BY mexido_em DESC LIMIT 10', [$x['id']])];
}
function p_usuario_situacao(array $d, array $u): array
{
    $x = usuario_alvo($d);
    $s = ($d['situacao'] ?? '') === 'bloqueado' ? 'bloqueado' : 'ativo';
    alterar('usuarios', ['situacao' => $s], 'id=?', [$x['id']]);
    if ($s === 'bloqueado') q('DELETE FROM sessoes WHERE usuario_id=?', [$x['id']]);
    registrar($s === 'bloqueado' ? 'Suspendeu' : ($x['situacao'] === 'espera' ? 'Liberou' : 'Reativou'), $x['email'], (int)$u['id']);
    return p_usuario($d, $u);
}
function p_usuario_desconectar(array $d, array $u): array
{
    $x = usuario_alvo($d);
    q('DELETE FROM sessoes WHERE usuario_id=?', [$x['id']]);
    registrar('Desconectou os aparelhos de', $x['email'], (int)$u['id']);
    return p_usuario($d, $u);
}
/** Quem esqueceu a senha recebe um código novo e cria a própria senha: ela nunca passa pelo painel. */
function p_usuario_codigo(array $d, array $u): array
{
    $x = usuario_alvo($d);
    registrar('Gerou código de nova senha para', $x['email'], (int)$u['id']);
    return ['codigo' => codigo_novo((int)$x['id'])];
}
function p_usuario_apagar(array $d, array $u): array
{
    $x = usuario_alvo($d);
    cobrancas_encerrar((int)$x['id']);
    usuario_apagar((int)$x['id']);
    registrar('Apagou a conta de', $x['email'], (int)$u['id']);
    return [];
}

/* ---------- convites de acesso ---------- */
function p_convites(array $d, array $u): array
{
    q('DELETE FROM acessos WHERE expira_em < ?', [agora()]);
    $base = (string)preg_replace('#painel/$#', '', endereco_base());
    return ['convites' => array_map(fn($a) => ['id' => $a['id'], 'nota' => $a['nota'], 'cortesia' => (bool)$a['cortesia'], 'expira' => $a['expira_em'], 'link' => $base . 'index.php?acesso=' . $a['codigo']], linhas('SELECT * FROM acessos ORDER BY id DESC'))];
}
function p_convite_criar(array $d, array $u): array
{
    if ((int)um('SELECT COUNT(*) FROM acessos WHERE expira_em > ?', [agora()]) >= 50) throw new Aviso('Já existem 50 convites abertos.');
    $nota = txt($d, 'nota', 80);
    $id = inserir('acessos', ['codigo' => sorteio(24), 'nota' => $nota, 'cortesia' => (int)!empty($d['cortesia']), 'criado_em' => agora(), 'expira_em' => date('Y-m-d H:i:s', time() + 7 * 86400)]);
    registrar('Criou convite' . (!empty($d['cortesia']) ? ' com cortesia' : ''), $nota, (int)$u['id']);
    return ['novo' => $id] + p_convites($d, $u);
}
function p_convite_apagar(array $d, array $u): array
{
    q('DELETE FROM acessos WHERE id=?', [numero($d, 'id')]);
    return p_convites($d, $u);
}

/* ---------- suporte ---------- */
function p_suporte(array $d, array $u): array
{
    $r = !empty($d['resolvidos']) ? 1 : 0;
    return ['fila' => painel_fila(), 'chamados' => linhas('SELECT c.id, c.assunto, c.resolvido, c.novo_painel novo, c.mexido_em, u.nome, u.cor, (SELECT texto FROM mensagens m WHERE m.chamado_id=c.id ORDER BY m.id DESC LIMIT 1) ultima
        FROM chamados c JOIN usuarios u ON u.id=c.usuario_id WHERE c.resolvido=? ORDER BY c.novo_painel DESC, c.mexido_em DESC, c.id DESC LIMIT 100', [$r])];
}
function chamado_ler(array $d): array { return linha('SELECT c.*, u.nome, u.cor, u.email FROM chamados c JOIN usuarios u ON u.id=c.usuario_id WHERE c.id=?', [numero($d, 'id')]) ?? throw new Aviso('Conversa não encontrada.', tipo: 'sumiu'); }
function p_suporte_ver(array $d, array $u): array
{
    $c = chamado_ler($d);
    if ($c['novo_painel']) alterar('chamados', ['novo_painel' => 0], 'id=?', [$c['id']]);
    return ['chamado' => array_intersect_key($c, array_flip(['id', 'usuario_id', 'assunto', 'versao', 'aparelho', 'resolvido', 'nome', 'cor', 'email'])), 'mensagens' => mensagens_de($c['id']), 'fila' => painel_fila()];
}
function p_suporte_responder(array $d, array $u): array
{
    $c = chamado_ler($d);
    $t = texto_msg($d);
    transacao(function () use ($c, $t) {
        inserir('mensagens', ['chamado_id' => $c['id'], 'suporte' => 1, 'texto' => $t, 'criado_em' => agora()]);
        alterar('chamados', ['novo_pessoa' => 1, 'novo_painel' => 0, 'resolvido' => 0, 'mexido_em' => agora()], 'id=?', [$c['id']]);
    });
    return p_suporte_ver($d, $u);
}
function p_suporte_resolver(array $d, array $u): array
{
    $c = chamado_ler($d);
    alterar('chamados', ['resolvido' => (int)!empty($d['resolvido']), 'novo_painel' => 0], 'id=?', [$c['id']]);
    return p_suporte_ver($d, $u);
}

/* ---------- planos, assinaturas e pagamentos ---------- */
function p_assinaturas(array $d, array $u): array
{
    $mes = substr(hoje(), 0, 7);
    return ['fila' => painel_fila(), 'cobranca' => regras()['cobranca'], 'pix' => pix_modo(), 'planos' => planos_lista(true),
        'ativas' => (int)um('SELECT COUNT(*) FROM assinaturas WHERE cortesia=0 AND ate>=?', [hoje()]), 'cortesias' => (int)um('SELECT COUNT(*) FROM assinaturas WHERE cortesia=1'),
        'mes' => (int)um("SELECT COALESCE(SUM(valor), 0) FROM pagamentos WHERE situacao='pago' AND data BETWEEN ? AND ?", ["$mes-01", "$mes-31"]),
        'conferir' => linhas("SELECT p.id, p.usuario_id, p.nome, u.cor, p.plano, p.valor, p.codigo, p.data FROM pagamentos p LEFT JOIN usuarios u ON u.id=p.usuario_id WHERE p.situacao='conferir' ORDER BY p.id"),
        'pagamentos' => linhas("SELECT p.id, p.usuario_id, p.nome, u.cor, p.plano, p.valor, p.forma, p.situacao, p.data FROM pagamentos p LEFT JOIN usuarios u ON u.id=p.usuario_id WHERE p.situacao IN ('pago', 'estornado') ORDER BY p.data DESC, p.id DESC LIMIT 60")];
}
function p_plano_salvar(array $d, array $u): array
{
    $v = numero($d, 'valor');
    if ($v < 100 || $v > 9_999_999) throw new Aviso('Informe o valor.', 'valor');
    $p = ['nome' => txt($d, 'nome', 40, true, 'Nome'), 'valor' => $v, 'meses' => in_array($m = numero($d, 'meses'), [1, 3, 6, 12], true) ? $m : 1];
    if ($id = numero($d, 'id')) alterar('planos', $p, 'id=?', [$id]);
    else inserir('planos', $p + ['criado_em' => agora()]);
    registrar($id ? 'Alterou o plano' : 'Criou o plano', $p['nome'] . ' R$ ' . number_format($v / 100, 2, ',', '.'), (int)$u['id']);
    return p_assinaturas($d, $u);
}
function p_plano_arquivar(array $d, array $u): array
{
    alterar('planos', ['arquivado' => (int)!empty($d['arquivado'])], 'id=?', [numero($d, 'id')]);
    registrar(!empty($d['arquivado']) ? 'Arquivou o plano' : 'Reativou o plano', (string)um('SELECT nome FROM planos WHERE id=?', [numero($d, 'id')]), (int)$u['id']);
    return p_assinaturas($d, $u);
}
function p_assinatura_salvar(array $d, array $u): array
{
    $x = usuario_alvo($d);
    $cort = !empty($d['cortesia']);
    $ate = ($d['ate'] ?? '') !== '' ? data_ok($d['ate'], 'ate') : null;
    $plano = numero($d, 'plano_id') ? plano_ler($d['plano_id'])['id'] : null;
    q('REPLACE INTO assinaturas (usuario_id, plano_id, cortesia, ate, alterado_em) VALUES (?, ?, ?, ?, ?)', [$x['id'], $plano, (int)$cort, $cort ? null : $ate, agora()]);
    registrar($cort ? 'Deu cortesia a' : 'Mudou a assinatura de', $x['email'] . (!$cort && $ate ? " até $ate" : ''), (int)$u['id']);
    return p_usuario($d, $u);
}
function p_pagamento_registrar(array $d, array $u): array
{
    $x = usuario_alvo($d);
    $p = plano_ler($d['plano_id'] ?? 0);
    $v = numero($d, 'valor');
    if ($v <= 0 || $v > 9_999_999) throw new Aviso('Informe o valor.', 'valor');
    $data = data_ok($d['data'] ?? '');
    if ($data > hoje()) throw new Aviso('A data ainda não chegou.', 'data');
    $forma = in_array($d['forma'] ?? '', ['pix', 'dinheiro', 'cartao', 'transferencia'], true) ? $d['forma'] : 'pix';
    transacao(function () use ($x, $p, $v, $data, $forma) {
        $e = assinatura_estender((int)$x['id'], (int)$p['id'], (int)$p['meses'], $data);
        inserir('pagamentos', $e + ['usuario_id' => $x['id'], 'nome' => $x['nome'], 'plano_id' => $p['id'], 'plano' => $p['nome'], 'meses' => $p['meses'], 'valor' => $v, 'forma' => $forma, 'situacao' => 'pago', 'data' => $data, 'criado_em' => agora(), 'resolvido_em' => agora()]);
        q("DELETE FROM pagamentos WHERE usuario_id=? AND situacao='conferir'", [$x['id']]);
    });
    registrar('Registrou pagamento de', $x['email'] . ' R$ ' . number_format($v / 100, 2, ',', '.'), (int)$u['id']);
    return p_usuario($d, $u);
}
function pagamento_travar(array $d, string $situacao): array
{
    return linha('SELECT * FROM pagamentos WHERE id=? AND situacao=? FOR UPDATE', [numero($d, 'pagamento'), $situacao]) ?? throw new Aviso('Este pagamento já foi resolvido.', tipo: 'sumiu');
}
function p_pagamento_resolver(array $d, array $u): array
{
    $ok = !empty($d['pago']);
    $p = transacao(function () use ($d, $ok) {
        $p = pagamento_travar($d, 'conferir');
        $e = $ok ? assinatura_estender((int)$p['usuario_id'], (int)$p['plano_id'], (int)$p['meses'], $p['data']) : [];
        alterar('pagamentos', $e + ['situacao' => $ok ? 'pago' : 'recusado', 'resolvido_em' => agora()], 'id=?', [$p['id']]);
        return $p;
    });
    registrar($ok ? 'Confirmou pagamento de' : 'Recusou pagamento de', $p['nome'] . ' R$ ' . number_format($p['valor'] / 100, 2, ',', '.'), (int)$u['id']);
    return ['fila' => painel_fila()];
}
function p_pagamento_estornar(array $d, array $u): array
{
    if (um('SELECT 1 FROM cobrancas WHERE pagamento_id=?', [numero($d, 'pagamento')])) throw new Aviso('Este Pix veio pelo Mercado Pago. Use Devolver.');
    $p = transacao(fn() => pagamento_desfazer((int)pagamento_travar($d, 'pago')['id']));
    registrar('Estornou pagamento de', $p['nome'] . ' R$ ' . number_format($p['valor'] / 100, 2, ',', '.'), (int)$u['id']);
    return [];
}

/* ---------- regras ---------- */
function p_regras(array $d, array $u): array { return ['regras' => regras()]; }
function p_regras_salvar(array $d, array $u): array
{
    $r = regras();
    $n = [];
    if (isset($d['cadastro']) && in_array($d['cadastro'], ['convite', 'aprovacao', 'aberto'], true)) $n['cadastro'] = $d['cadastro'];
    if (isset($d['teste'])) $n['teste'] = max(0, min(365, numero($d, 'teste')));
    if (isset($d['tolerancia'])) $n['tolerancia'] = max(0, min(60, numero($d, 'tolerancia')));
    if (isset($d['contato'])) {
        $c = (string)preg_replace('/\D/', '', txt($d, 'contato', 30));
        if ($c !== '' && !preg_match('/^(55)?[1-9]\d9?\d{8}$/', $c)) throw new Aviso('Número inválido. Use DDD e número.', 'contato');
        $n['contato'] = $c === '' ? '' : (strlen($c) <= 11 ? "55$c" : $c);
    }
    // Quem responde pelo serviço: aparece nos termos e na privacidade.
    if (isset($d['responsavel'])) {
        $doc = (string)preg_replace('/\D/', '', txt($d, 'documento', 20));
        if ($doc !== '' && !cpf_cnpj_ok($doc)) throw new Aviso('CPF ou CNPJ inválido.', 'documento');
        $em = mb_strtolower(txt($d, 'email_contato', 160));
        if ($em !== '' && !filter_var($em, FILTER_VALIDATE_EMAIL)) throw new Aviso('E-mail inválido.', 'email_contato');
        $n += ['responsavel' => txt($d, 'responsavel', 80), 'documento' => $doc, 'endereco' => txt($d, 'endereco', 160), 'email_contato' => $em];
        if ($n['responsavel'] !== $r['responsavel'] || $doc !== $r['documento'] || $n['endereco'] !== $r['endereco'] || $em !== $r['email_contato']) registrar('Mudou: Responsável', $n['responsavel'], (int)$u['id']);
    }
    regras($n);
    foreach (['cadastro' => 'Cadastro', 'teste' => 'Dias de teste', 'tolerancia' => 'Dias de tolerância', 'contato' => 'Contato'] as $k => $nome) if (isset($n[$k]) && $n[$k] !== $r[$k]) registrar("Mudou: $nome", ['convite' => 'Convidados', 'aprovacao' => 'Com liberação', 'aberto' => 'Todos'][$n[$k]] ?? (string)$n[$k], (int)$u['id']);
    return p_regras($d, $u);
}
function p_cobranca(array $d, array $u): array
{
    $liga = !empty($d['ligada']);
    if ($liga && (!planos_lista() || pix_modo() === '')) throw new Aviso('Antes, crie um plano e configure o Pix.');
    regras(['cobranca' => $liga] + ($liga && !regras()['cobranca'] ? ['cobranca_desde' => hoje()] : []));
    registrar($liga ? 'Ligou a cobrança' : 'Desligou a cobrança', '', (int)$u['id']);
    return p_assinaturas($d, $u);
}
function p_pix_salvar(array $d, array $u): array
{
    $p = pix_ler($d);
    if ($p['chave'] === '' && regras()['cobranca'] && mp_token() === '') throw new Aviso('A cobrança está ligada. Desligue antes de tirar a chave.', 'pix_chave');
    regras(['pix' => $p]);
    registrar($p['chave'] === '' ? 'Tirou a chave Pix' : 'Trocou a chave Pix', $p['chave'], (int)$u['id']);
    return p_pix($d, $u);
}

/* ---------- segurança ---------- */
function p_seguranca(array $d, array $u): array
{
    $antes = numero($d, 'antes') ?: PHP_INT_MAX;
    return ['falhas' => $antes === PHP_INT_MAX ? count(falhas()) : null, 'reservas' => (int)um('SELECT COUNT(*) FROM painel_reservas WHERE usuario_id=? AND usado_em IS NULL', [$u['id']]), 'ativado_em' => um('SELECT ativado_em FROM painel_acesso WHERE usuario_id=?', [$u['id']]),
        'integro' => $antes === PHP_INT_MAX ? registro_integro() : null, 'copias' => $antes === PHP_INT_MAX ? at_copias() : null,
        'registro' => linhas('SELECT id, quando, acao, alvo, ip, aparelho FROM painel_registro WHERE id<? ORDER BY id DESC LIMIT 15', [$antes])];
}
function p_falhas(array $d, array $u): array
{
    if (!empty($d['limpar'])) {
        @unlink(DADOS . '/erros.log');
        @unlink(DADOS . '/erros-antigo.log');
        registrar('Limpou as falhas', '', (int)$u['id']);
    }
    return ['falhas' => falhas(), 'versao' => versao_info()['versao'], 'php' => PHP_VERSION];
}
function p_backup(array $d, array $u): array
{
    $b = desafio_criar('backup', (int)$u['id']);
    alterar('desafios', ['expira_em' => date('Y-m-d H:i:s', time() + 60)], 'id=?', [$b['id']]);
    registrar('Baixou o backup', '', (int)$u['id']);
    return ['bilhete' => $b['id']];
}
function p_versao_voltar(array $d, array $u): array
{
    registrar('Voltou o sistema para', txt($d, 'copia', 80), (int)$u['id']);
    return r_sistema_voltar($d, $u);
}
