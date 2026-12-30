<?php
declare(strict_types=1);

function categorias_iniciais(): array
{
    return [
        'despesa' => [
            ['Moradia', 'house', '#0F8A7E', ['Aluguel', 'Energia', 'Água', 'Internet', 'Gás']],
            ['Mercado', 'shopping-cart', '#6B4BD8', []],
            ['Alimentação', 'fork-knife', '#E8743B', ['Restaurante', 'Delivery']],
            ['Transporte', 'car', '#3B8FE0', ['Combustível', 'Aplicativo', 'Manutenção']],
            ['Saúde', 'heartbeat', '#D6456B', ['Farmácia', 'Consulta']],
            ['Educação', 'graduation-cap', '#2B59C3', []],
            ['Lazer', 'confetti', '#D9A21B', []],
            ['Assinaturas', 'monitor-play', '#8A5CD6', []],
            ['Vestuário', 't-shirt', '#C2559D', []],
            ['Pessoal', 'user', '#F08C2E', []],
            ['Impostos', 'bank', '#64748B', []],
            ['Outros', 'dots-three-circle', '#7A8699', []],
        ],
        'receita' => [
            ['Salário', 'briefcase', '#00A96B', []],
            ['Renda extra', 'hand-coins', '#2F9E44', []],
            ['Vendas', 'storefront', '#3B8FE0', []],
            ['Rendimentos', 'chart-line-up', '#0F8A7E', []],
            ['Outros', 'dots-three-circle', '#7A8699', []],
        ],
    ];
}

function perfil_criar(string $nome, string $tipo, int $dono, array $membros): int
{
    $id = inserir('perfis', ['nome' => $nome, 'tipo' => $tipo, 'dono_id' => $dono, 'criado_em' => agora()]);
    foreach (array_unique($membros) as $m) inserir('perfil_membros', ['perfil_id' => $id, 'usuario_id' => $m, 'desde' => agora()]);
    perfil_base($id, $tipo);
    return $id;
}
/** Contas e categorias com que todo perfil começa. */
function perfil_base(int $id, string $tipo): void
{
    $contas = $tipo === 'pessoal' ? [['Conta principal', 'corrente', '#1F3F8F'], ['Carteira', 'carteira', '#00A96B']] : [['Conta conjunta', 'corrente', '#00805C']];
    foreach ($contas as $i => [$n, $t, $c]) inserir('contas', ['perfil_id' => $id, 'nome' => $n, 'tipo' => $t, 'cor' => $c, 'ordem' => $i, 'criado_em' => agora()]);
    foreach (categorias_iniciais() as $t => $lista) {
        foreach ($lista as [$n, $ic, $cor, $filhas]) {
            $pai = inserir('categorias', ['perfil_id' => $id, 'tipo' => $t, 'nome' => $n, 'icone' => $ic, 'cor' => $cor]);
            foreach ($filhas as $f) inserir('categorias', ['perfil_id' => $id, 'pai_id' => $pai, 'tipo' => $t, 'nome' => $f, 'icone' => $ic, 'cor' => $cor]);
        }
    }
}

function perfis_de(int $usuario): array
{
    $ps = linhas("SELECT p.id, p.nome, p.tipo, p.dono_id FROM perfis p JOIN perfil_membros m ON m.perfil_id=p.id AND m.ativo=1 WHERE m.usuario_id=? ORDER BY p.tipo='conjunto', p.id", [$usuario]);
    foreach ($ps as &$p) {
        $p['membros'] = linhas('SELECT u.id, u.nome, u.cor, u.foto FROM perfil_membros m JOIN usuarios u ON u.id=m.usuario_id WHERE m.perfil_id=? AND m.ativo=1 ORDER BY u.id', [$p['id']]);
    }
    return $ps;
}
function perfil_exigir(array $u, mixed $id): int
{
    $id = (int)$id ?: (int)$u['perfil_id'];
    if (!um('SELECT 1 FROM perfil_membros WHERE perfil_id=? AND usuario_id=? AND ativo=1', [$id, $u['id']])) throw new Aviso('Perfil indisponível.', tipo: 'perfil');
    return $id;
}

/** Tudo que o aplicativo precisa ao abrir. */
function inicio(array $u): array
{
    $perfis = perfis_de($u['id']);
    $ids = array_column($perfis, 'id');
    if (!in_array((int)$u['perfil_id'], $ids, true)) {
        $u['perfil_id'] = $ids[0];
        alterar('usuarios', ['perfil_id' => $ids[0]], 'id=?', [$u['id']]);
    }
    return [
        'eu' => ['id' => $u['id'], 'nome' => $u['nome'], 'email' => $u['email'], 'cor' => $u['cor'], 'foto' => $u['foto'], 'tema' => $u['tema'], 'admin' => (bool)$u['admin'], 'pin' => $u['pin'] !== '', 'digital' => ($u['digital'] ?? sessao_digital()) > 0],
        'aceitar' => !$u['admin'] && $u['termos'] !== TERMOS,
        'perfis' => $perfis, 'perfil' => (int)$u['perfil_id'], 'hoje' => hoje(), 'versao' => versao_info()['versao'],
        'assinatura' => assinatura_resumo($u), 'suporte' => (int)um('SELECT COUNT(*) FROM chamados WHERE usuario_id=? AND novo_pessoa=1', [$u['id']]), 'fila' => $u['admin'] ? fila_total() : 0, 'envia' => (bool)um('SELECT 1 FROM espelhos WHERE usuario_id=? AND ligado=1 LIMIT 1', [$u['id']]),
    ] + (passe_novo() !== '' ? ['passe' => passe_novo()] : []) + cadastro((int)$u['perfil_id']);
}
/** Ao abrir, o Resumo do mês vai junto: a tela já nasce com os valores, sem um segundo pedido. */
function inicio_aberto(array $u): array
{
    $i = inicio($u);
    try { $i['resumo'] = r_resumo(['mes' => substr($i['hoje'], 0, 7)], $u, $i['perfil']); } catch (Throwable $e) { if (!$e instanceof Aviso) registrar_falha($e); }
    return $i;
}
/** As telas mais usadas do mês em um pedido só, buscadas antes de a pessoa tocar nelas. */
function r_aquecer(array $d, array $u, int $perfil): array
{
    $m = ['mes' => $d['mes'] ?? substr(hoje(), 0, 7)];
    return ['l' => r_lancamentos($m, $u, $perfil), 'o' => r_orcamentos($m, $u, $perfil), 'notas' => r_notas([], $u, $perfil)];
}
function r_perfil_trocar(array $d, array $u): array
{
    $u['perfil_id'] = perfil_exigir($u, $d['id'] ?? 0);
    alterar('usuarios', ['perfil_id' => $u['perfil_id']], 'id=?', [$u['id']]);
    return inicio_aberto($u);
}

/* ---------- vínculo entre duas pessoas ---------- */
function vinculo_atual(int $usuario): ?array
{
    return linha("SELECT p.id perfil, p.dono_id, u.id, u.nome, u.cor, u.foto FROM perfis p
        JOIN perfil_membros a ON a.perfil_id=p.id AND a.usuario_id=? AND a.ativo=1
        JOIN perfil_membros b ON b.perfil_id=p.id AND b.usuario_id<>? AND b.ativo=1
        JOIN usuarios u ON u.id=b.usuario_id WHERE p.tipo='conjunto' LIMIT 1", [$usuario, $usuario]);
}
function r_vinculo(array $d, array $u): array
{
    $v = vinculo_atual($u['id']);
    $c = $v ? null : linha('SELECT codigo, expira_em FROM convites WHERE usuario_id=? AND expira_em > ? ORDER BY id DESC LIMIT 1', [$u['id'], agora()]);
    return ['pessoa' => $v ? ['id' => $v['id'], 'nome' => $v['nome'], 'cor' => $v['cor'], 'foto' => $v['foto'], 'dono' => (int)$v['dono_id'] === (int)$u['id']] : null,
        'convite' => $c ? ['link' => endereco_base() . 'index.php?convite=' . $c['codigo'], 'expira' => $c['expira_em']] : null];
}
function r_vinculo_convidar(array $d, array $u): array
{
    if (vinculo_atual($u['id'])) throw new Aviso('Você já está vinculado.');
    q('DELETE FROM convites WHERE usuario_id=? OR expira_em < ?', [$u['id'], agora()]);
    inserir('convites', ['usuario_id' => $u['id'], 'codigo' => sorteio(24), 'criado_em' => agora(), 'expira_em' => date('Y-m-d H:i:s', time() + 7 * 86400)]);
    return r_vinculo($d, $u);
}
function r_vinculo_cancelar(array $d, array $u): array
{
    q('DELETE FROM convites WHERE usuario_id=?', [$u['id']]);
    return r_vinculo($d, $u);
}
function convite_ler(array $d): array
{
    freio('convite|' . ip(), 20, 15);
    $c = linha('SELECT c.*, u.nome, u.cor FROM convites c JOIN usuarios u ON u.id=c.usuario_id WHERE c.codigo=? AND c.expira_em > ?', [(string)($d['convite'] ?? ''), agora()]);
    if (!$c) {
        freio_marcar('convite|' . ip());
        throw new Aviso('Este convite não vale mais. Peça outro.', tipo: 'convite');
    }
    return $c;
}
function r_convite_ver(array $d): array { $c = convite_ler($d); return ['nome' => $c['nome'], 'cor' => $c['cor']]; }

function vincular(array $convite, int $usuario): int
{
    $de = (int)$convite['usuario_id'];
    if ($de === $usuario) throw new Aviso('Este convite é seu. Envie para a outra pessoa.');
    if (vinculo_atual($usuario) || vinculo_atual($de)) throw new Aviso('Já existe um vínculo ativo.');
    // Quem volta a se vincular com a mesma pessoa reencontra o mesmo perfil.
    $p = um("SELECT p.id FROM perfis p JOIN perfil_membros a ON a.perfil_id=p.id AND a.usuario_id=? JOIN perfil_membros b ON b.perfil_id=p.id AND b.usuario_id=? WHERE p.tipo='conjunto' ORDER BY p.id DESC LIMIT 1", [$de, $usuario]);
    if ($p) q('UPDATE perfil_membros SET ativo=1 WHERE perfil_id=?', [$p]);
    else $p = perfil_criar('Conjunto', 'conjunto', $de, [$de, $usuario]);
    q('DELETE FROM convites WHERE usuario_id IN (?, ?)', [$de, $usuario]);
    return (int)$p;
}
function r_convite_criar_conta(array $d): array
{
    $c = convite_ler($d);
    termos_exigir($d);
    [$id, $cod] = transacao(function () use ($d, $c) {
        $r = usuario_criar($d, false);
        alterar('usuarios', ['perfil_id' => vincular($c, $r[0])], 'id=?', [$r[0]]);
        return $r;
    });
    sessao_criar($id, true);
    return inicio(linha('SELECT * FROM usuarios WHERE id=?', [$id])) + ['codigo' => $cod];
}
function r_convite_aceitar(array $d, array $u): array
{
    $c = convite_ler($d);
    $u['perfil_id'] = transacao(fn() => vincular($c, $u['id']));
    alterar('usuarios', ['perfil_id' => $u['perfil_id']], 'id=?', [$u['id']]);
    return inicio($u);
}
function r_vinculo_desfazer(array $d, array $u): array
{
    $v = vinculo_atual($u['id']);
    if ($v) transacao(function () use ($v) {
        // O que veio do Pessoal de quem sai não fica com a outra pessoa.
        foreach (linhas('SELECT * FROM espelhos WHERE para_perfil=? AND usuario_id<>? AND ligado=1', [$v['perfil'], $v['dono_id']]) as $e) espelho_tirar($e, false);
        q('UPDATE perfil_membros SET ativo=0 WHERE perfil_id=? AND usuario_id<>?', [$v['perfil'], $v['dono_id']]);
    });
    return inicio(linha('SELECT * FROM usuarios WHERE id=?', [$u['id']]));
}

/* ---------- apagar uma conta por inteiro ---------- */
const TABELAS_DO_PERFIL = ['lancamentos', 'series', 'orcamentos', 'reservas', 'objetivos', 'cartoes', 'categorias', 'contas', 'desfazer', 'divisoes', 'acertos', 'importacoes', 'importados', 'comprovantes', 'notas', 'nota_itens', 'medidor_leituras', 'medidor_contas', 'medidor_tarifas', 'medidores', 'abastecimentos', 'veiculos', 'saldos', 'novidades', 'fechamentos', 'perfil_membros'];
/** O perfil conjunto continua com quem ficou; o resto da pessoa some. */
function usuario_apagar(int $id): void
{
    $sumir = $prints = [];
    transacao(function () use ($id, &$sumir, &$prints) {
        $u = linha('SELECT * FROM usuarios WHERE id=? FOR UPDATE', [$id]) ?? throw new Aviso('Esta conta não existe mais.');
        if ($u['admin']) throw new Aviso('Quem administra não pode ser apagado.');
        foreach (linhas('SELECT * FROM espelhos WHERE usuario_id=? AND ligado=1', [$id]) as $e) espelho_tirar($e, false);
        q('DELETE FROM espelhos WHERE usuario_id=?', [$id]);
        foreach (linhas('SELECT id FROM perfis WHERE dono_id=?', [$id]) as $p) {
            if ($outro = um('SELECT usuario_id FROM perfil_membros WHERE perfil_id=? AND usuario_id<>? AND ativo=1 LIMIT 1', [$p['id'], $id])) {
                alterar('perfis', ['dono_id' => $outro], 'id=?', [$p['id']]);
                continue;
            }
            foreach (TABELAS_DO_PERFIL as $t) q("DELETE FROM `$t` WHERE perfil_id=?", [$p['id']]);
            q('DELETE FROM espelhos WHERE de_perfil=? OR para_perfil=?', [$p['id'], $p['id']]);
            q('DELETE FROM perfis WHERE id=?', [$p['id']]);
            $sumir[] = $p['id'];
        }
        $prints = array_column(linhas("SELECT DISTINCT c.id FROM chamados c JOIN mensagens m ON m.chamado_id=c.id AND m.anexo<>'' WHERE c.usuario_id=?", [$id]), 'id');
        q('DELETE m FROM mensagens m JOIN chamados c ON c.id=m.chamado_id WHERE c.usuario_id=?', [$id]);
        foreach (['falha_casos', 'perfil_membros', 'sessoes', 'digitais', 'fotos', 'convites', 'desafios', 'chamados', 'assinaturas', 'avisos', 'novidades', 'fechamentos', 'pendentes_ocultos'] as $t) q("DELETE FROM `$t` WHERE usuario_id=?", [$id]);
        q('UPDATE saldos SET usuario_id=NULL WHERE usuario_id=?', [$id]);
        q("DELETE FROM pagamentos WHERE usuario_id=? AND situacao IN ('conferir', 'recusado')", [$id]);
        q("UPDATE pagamentos SET nome='Conta apagada' WHERE usuario_id=?", [$id]);
        q("DELETE FROM cobrancas WHERE usuario_id=? AND situacao IN ('vencido', 'cancelado', 'recusado')", [$id]);
        q("UPDATE cobrancas SET nome='Conta apagada', codigo='' WHERE usuario_id=?", [$id]);
        q('DELETE FROM usuarios WHERE id=?', [$id]);
    });
    // Os arquivos só saem depois que o banco confirmou.
    foreach ($sumir as $p) comprovantes_sumir((int)$p);
    foreach ($prints as $c) suporte_sumir((int)$c);
}
