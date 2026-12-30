<?php
declare(strict_types=1);
/*
 * Falhas com código: o que deu errado, em que tela e com quem.
 * Nada do que a pessoa digitou entra aqui: textos entre aspas, e-mails e valores saem antes de gravar.
 */
const FALHA_CASOS = 200;
const FALHA_DIAS = 90;

/** O nome que aparece para quem usa e para quem cuida. */
function falha_codigo(int $id): string { return 'VJ-' . (1000 + $id); }
function falha_numero(mixed $c): int { return is_string($c) && preg_match('/^VJ-(\d{4,9})$/', strtoupper(trim($c)), $m) ? max(0, (int)$m[1] - 1000) : 0; }

/** Deixa só a parte técnica da mensagem. */
function falha_limpa(string $t, int $max = 400): string
{
    $t = trim((string)preg_replace('/\s+/u', ' ', (string)preg_replace('/[\x00-\x1F\x7F]/u', ' ', mb_substr(mb_scrub($t), 0, 4000))));
    $ini = '';
    // "doesn't exist" não abre aspas.
    $t = str_replace("n't ", 'n⟪t ', $t);
    // O número do erro do banco ajuda e não é dado de ninguém.
    if (preg_match('/^((?:\w+: )?SQLSTATE\[\w+\](?: \[\d+\])?:?(?: [^:\'"]{1,60}: \d{1,5})?)(.*)$/u', $t, $m)) [, $ini, $t] = $m;
    // Entre aspas só fica nome de coluna, tabela, função: o que vem depois de uma destas palavras.
    $t = (string)preg_replace_callback('/(.{0,24}?)([\'"“‘])(.*?)([\'"”’])(?=[^\p{L}\p{N}]|$)/u', function ($m) {
        $nome = preg_match('/^[A-Za-z_$][\w.$-]{0,60}$/', $m[3]) && preg_match('/(?:column|for key|table|index|constraint|reading|setting|evaluating|execute|\bon|property|function|method|class)s? $/i', $m[1]);
        return $m[1] . ($nome ? "⟨$m[3]⟩" : '…');
    }, $t);
    $t = (string)preg_replace(['/["\'].*$/u', '/R\$ ?[\d.,]+/u', '/[^\s@<>()]+@[^\s@<>()]+/u', '#https?://[^\s)]*/([\w.-]+?)(?:\?[^\s):]*)?(?=[:\s)]|$)#u', '#(?:/[\w.-]+){2,}/([\w.-]+)#u', '/\bHTTP (\d)(\d\d)\b/', '/\d[\d.,]{2,}/', '/HTTP§(\d)x(\d\d)/u'],
        ['…', '#', '…', '$1', '$1', 'HTTP§$1x$2', '#', 'HTTP $1$2'], $t);
    return mb_substr(trim($ini . str_replace(['⟨', '⟩', '⟪'], "'", $t)), 0, $max);
}
/** Versão, jeito de abrir e tela: o aplicativo manda em todo pedido. */
function pedido_app(): array
{
    static $r;
    if ($r !== null) return $r;
    if (!preg_match('/^(\d{1,3}\.\d{1,3}\.\d{1,3});(app|site);([a-z-]{0,30})$/', (string)($_SERVER['HTTP_X_VJ_APP'] ?? ''), $m)) return $r = ['versao' => '', 'modo' => '', 'tela' => ''];
    return $r = ['versao' => $m[1], 'modo' => $m[2], 'tela' => $m[3]];
}
/** De quem é o pedido, para a falha saber com quem aconteceu. */
function pedido_de(?int $u = null): ?int
{
    static $x = null;
    return $u ? $x = $u : $x;
}
function navegador_nome(): string
{
    $a = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
    $so = match (true) {
        (bool)preg_match('/iPhone OS (\d+)[_.](\d+)/', $a, $m) => "iPhone, iOS $m[1].$m[2]", (bool)preg_match('/iPad.*? OS (\d+)[_.](\d+)/', $a, $m) => "iPad, iPadOS $m[1].$m[2]",
        // O Chrome sempre diz Android 10; só vale repetir quando é outra.
        (bool)preg_match('/Android (\d+)/', $a, $m) => $m[1] === '10' ? 'Android' : "Android $m[1]",
        str_contains($a, 'Windows') => 'Windows', str_contains($a, 'Mac OS') => 'Mac', str_contains($a, 'CrOS') => 'Chromebook', str_contains($a, 'Linux') => 'Linux', default => '',
    };
    $nav = '';
    foreach (['Edge' => 'Edg(?:e|A|iOS)?', 'Opera' => 'OPR', 'Samsung Internet' => 'SamsungBrowser', 'Firefox' => '(?:Firefox|FxiOS)', 'Chrome' => '(?:Chrome|CriOS)', 'Safari' => 'Version'] as $n => $p)
        if (preg_match("#$p/(\d+)#", $a, $m)) { $nav = "$n $m[1]"; break; }
    return implode(', ', array_filter([$so, $nav])) ?: 'Aparelho';
}

/** Grava a falha e devolve o código, ou vazio quando nem o banco responde. */
function falha_guardar(string $origem, string $texto, string $onde, string $funcao, array $caso = []): string
{
    $app = pedido_app();
    $texto = falha_limpa($texto) ?: 'Sem descrição';
    $onde = mb_substr((string)preg_replace('/[^\w.:-]/', '', $onde), 0, 80);
    $rota = mb_substr((string)preg_replace('/[^a-z_-]/', '', (string)($caso['rota'] ?? '')), 0, 40);
    $tela = mb_substr((string)preg_replace('/[^a-z-]/', '', (string)($caso['tela'] ?? $app['tela'])), 0, 30);
    $versao = preg_match('/^\d{1,3}\.\d{1,3}\.\d{1,3}$/', (string)($caso['versao'] ?? '')) ? $caso['versao'] : ($origem === 'servidor' ? versao_info()['versao'] : $app['versao']);
    // A linha muda de uma versão para outra; arquivo e função seguram a mesma falha junta.
    $assina = sha1("$origem|" . (string)preg_replace($origem === 'aparelho' ? '/\d+/' : '/(?!)/', '', $texto) . '|' . (string)preg_replace('/:\d+.*$/', '', $onde) . '|' . (string)preg_replace('/[^\w.$<>]/', '', $funcao));
    $f = linha('SELECT id, corrigida FROM falhas WHERE assinatura=?', [$assina]);
    if (!$f) {
        try {
            $id = inserir('falhas', ['assinatura' => $assina, 'origem' => $origem, 'texto' => $texto, 'onde' => $onde, 'versao' => $versao, 'vezes' => 1, 'primeira' => agora(), 'ultima' => agora(), 'avisar' => (int)(pedido_de() !== null)]);
        } catch (PDOException) {
            $f = linha('SELECT id, corrigida FROM falhas WHERE assinatura=?', [$assina]);
            if (!$f) return '';
        }
    }
    if ($f) {
        $id = (int)$f['id'];
        // Voltou depois de corrigida: abre de novo. Aparelho ainda na versão antiga não conta como volta.
        $volta = $f['corrigida'] !== '' && $versao !== '' && version_compare($versao, $f['corrigida'], '>=');
        q('UPDATE falhas SET vezes=vezes+1, ultima=?, onde=?, versao=?' . ($volta ? ", corrigida='', voltou=1, vista=0, avisar=1" : '') . ' WHERE id=?', [agora(), $onde, $versao, $id]);
    }
    inserir('falha_casos', ['falha_id' => $id, 'usuario_id' => pedido_de(), 'quando' => agora(), 'rota' => $rota, 'tela' => $tela, 'versao' => $versao, 'modo' => $app['modo'], 'navegador' => mb_substr(navegador_nome(), 0, 80)]);
    if (random_int(1, 12) === 1) {
        falhas_faxina();
        if ($corte = um('SELECT id FROM falha_casos WHERE falha_id=? ORDER BY id DESC LIMIT 1 OFFSET ' . FALHA_CASOS, [$id])) q('DELETE FROM falha_casos WHERE falha_id=? AND id<=?', [$id, $corte]);
    }
    return falha_codigo($id);
}
/** Casos saem depois de 90 dias; a falha que não aparece mais sai junto, menos a que tem conversa ligada. */
function falhas_faxina(): void
{
    $ate = date('Y-m-d H:i:s', time() - FALHA_DIAS * 86400);
    q('DELETE FROM falha_casos WHERE quando < ?', [$ate]);
    q('DELETE FROM falhas WHERE ultima < ? AND id NOT IN (SELECT falha_id FROM chamados WHERE falha_id IS NOT NULL)', [$ate]);
}
/** Exceção do servidor vira código. Sem banco devolve vazio, e a falha fica só no registro em arquivo. */
function falha_do_servidor(Throwable $e): string
{
    try {
        $f = '';
        // A função do sistema que estava rodando, não a do PHP.
        foreach ($e->getTrace() as $t) if (!isset($t['class']) && isset($t['function']) && !in_array($t['function'], ['q', 'linha', 'linhas', 'um', 'inserir', 'alterar', 'transacao', 'require', 'require_once'], true)) { $f = $t['function']; break; }
        $arq = $e->getFile(); $lin = $e->getLine();
        foreach ($e->getTrace() as $t) { if (!in_array(basename($arq), ['nucleo.php'], true)) break; if (isset($t['file'])) { $arq = $t['file']; $lin = $t['line']; } }
        $rota = is_string($_GET['r'] ?? null) ? $_GET['r'] : '';
        return falha_guardar('servidor', get_class($e) . ': ' . $e->getMessage(), basename($arq) . ':' . $lin, $f, ['rota' => $rota ?: basename((string)($_SERVER['SCRIPT_NAME'] ?? ''), '.php')]);
    } catch (Throwable) { return ''; }
}

/** O aparelho conta o que quebrou nele. */
function r_falha_relatar(array $d): array
{
    try { sessao_usuario(); } catch (Throwable) { /* segue sem saber quem é */ }
    return falha_relatar($d);
}
function falha_relatar(array $d): array
{
    $s = fn(string $k, int $n) => is_string($d[$k] ?? null) ? mb_substr($d[$k], 0, $n) : '';
    $quem = pedido_de();
    $chave = 'falha|' . ($quem ?: ip());
    // Quem passa do limite não vê erro nenhum: só para de contar.
    try { freio($chave, 25, 60); if (!$quem) freio('falha|fora', 40, 60); } catch (Aviso) { return ['codigo' => '']; }
    freio_marcar($chave);
    if (!$quem) freio_marcar('falha|fora');
    if (trim($s('texto', 1000)) === '') return ['codigo' => ''];
    return ['codigo' => falha_guardar('aparelho', $s('texto', 1000), $s('onde', 120), $s('funcao', 80), ['rota' => $s('rota', 40), 'tela' => $s('tela', 30), 'versao' => $s('versao', 12)])];
}

/* ---------- nomes que se leem ---------- */
const TELAS_NOME = ['' => 'Resumo', 'resumo' => 'Resumo', 'lancamentos' => 'Lançamentos', 'contas' => 'Contas', 'cartoes' => 'Cartões', 'categorias' => 'Categorias', 'orcamentos' => 'Orçamentos', 'objetivos' => 'Objetivos', 'relatorios' => 'Relatórios',
    'dois' => 'A dois', 'proximos' => 'Próximos meses', 'fechamento' => 'Fechamento', 'importar' => 'Importar', 'notas' => 'Notas', 'energia' => 'Energia', 'consumo' => 'Consumo', 'ajustes' => 'Ajustes', 'suporte' => 'Suporte', 'entrada' => 'Entrada', 'pin' => 'PIN'];
const ACOES_NOME = ['entrar' => 'Entrar', 'criar_conta' => 'Criar conta', 'convite_criar_conta' => 'Criar conta por convite', 'recuperar' => 'Nova senha', 'inicio' => 'Abrir o aplicativo', 'index' => 'Abrir o aplicativo', 'pin_abrir' => 'Abrir com PIN', 'pin_salvar' => 'Salvar o PIN',
    'foto_salvar' => 'Salvar a foto', 'foto' => 'Ver a foto', 'eu_salvar' => 'Salvar os dados', 'senha_trocar' => 'Trocar a senha', 'digital_salvar' => 'Ligar a digital', 'digital_entrar' => 'Entrar com digital', 'perfil_trocar' => 'Trocar de perfil',
    'vinculo_convidar' => 'Convidar', 'convite_aceitar' => 'Aceitar o convite', 'vinculo_desfazer' => 'Desfazer o vínculo', 'espelho_salvar' => 'Enviar para o Conjunto', 'espelho_desligar' => 'Parar de enviar para o Conjunto',
    'suporte' => 'Ver o suporte', 'suporte_ver' => 'Abrir a conversa', 'suporte_enviar' => 'Mandar mensagem ao suporte', 'pix_gerar' => 'Gerar Pix', 'pix_ver' => 'Conferir Pix', 'assinatura' => 'Ver a assinatura', 'eu_apagar' => 'Apagar a conta', 'apagar_codigo' => 'Código para apagar a conta', 'zerar_ver' => 'Começar do zero', 'copia' => 'Baixar a cópia de segurança', 'copia_arquivos' => 'Baixar a cópia de segurança', 'restaurar' => 'Restaurar a cópia', 'aquecer' => 'Abrir as telas', 'zerar_codigo' => 'Código para começar do zero', 'zerar' => 'Começar do zero', 'digital_ligar' => 'Ligar a digital', 'digital_desligar' => 'Desligar a digital',
    'energia' => 'Ver o consumo de energia', 'energia_leituras' => 'Ver leituras antigas', 'medidor_salvar' => 'Salvar o medidor', 'medidor_apagar' => 'Apagar o medidor', 'leitura_salvar' => 'Salvar a leitura', 'leitura_apagar' => 'Apagar a leitura',
    'talao_salvar' => 'Salvar o talão', 'taloes_salvar' => 'Salvar os meses anteriores', 'talao_apagar' => 'Apagar o talão', 'tarifa_salvar' => 'Salvar a tarifa', 'tarifa_apagar' => 'Apagar a tarifa', 'bandeira_salvar' => 'Mudar a bandeira',
    'combustivel' => 'Ver o combustível', 'veiculo_salvar' => 'Salvar o veículo', 'veiculo_apagar' => 'Apagar o veículo', 'abastecer_salvar' => 'Salvar o abastecimento', 'abastecer_apagar' => 'Apagar o abastecimento', 'despesa_opcoes' => 'Levar para as despesas', 'despesa_ligar' => 'Atualizar a despesa', 'despesa_soltar' => 'Desligar da despesa',
    'notas' => 'Ver as notas', 'nota_salvar' => 'Salvar a nota', 'nota_marcar' => 'Marcar o item da nota', 'nota_resumo' => 'Nota no Resumo', 'nota_apagar' => 'Apagar a nota', 'nota_voltar' => 'Desfazer a nota apagada',
    'lembretes' => 'Ver os lembretes', 'lembretes_salvar' => 'Salvar os lembretes', 'aviso_ligar' => 'Ligar as notificações', 'avisos_enviar' => 'Enviar notificações', 'avisos_suporte' => 'Enviar notificações', 'avisos_novos' => 'Enviar notificações',
    'resumo' => 'Ver o resumo', 'lancamentos' => 'Ver os lançamentos', 'lancamento' => 'Abrir lançamento', 'orcamentos' => 'Ver os orçamentos', 'objetivo' => 'Ver o objetivo', 'extrato' => 'Ver o extrato', 'comprovantes' => 'Ver os comprovantes', 'vinculo' => 'Ver o vínculo', 'espelho' => 'Ver o envio ao Conjunto', 'seguranca' => 'Ver a segurança',
    'lancamento_salvar' => 'Salvar lançamento', 'lancamento_pagar' => 'Marcar como pago', 'lancamento_valor' => 'Mudar valor', 'pendentes' => 'Pendentes do dia', 'pendentes_ocultar' => 'Lembrar depois', 'historico' => 'Histórico de versões', 'lancamento_apagar' => 'Apagar lançamento', 'buscar' => 'Buscar',
    'extrato_ler' => 'Ler o extrato', 'extrato_salvar' => 'Importar o extrato', 'comprovante_salvar' => 'Guardar comprovante', 'comprovante_ver' => 'Abrir comprovante', 'comprovante' => 'Abrir comprovante', 'dois' => 'Ver A dois', 'dois_regra' => 'Salvar a divisão', 'dois_acertar' => 'Acertar',
    'relatorio' => 'Ver o relatório', 'relatorio_exportar' => 'Baixar o relatório', 'orcamento_salvar' => 'Salvar orçamento', 'orcamentos_montar' => 'Montar o orçamento', 'objetivo_salvar' => 'Salvar objetivo', 'objetivo_mover' => 'Guardar no objetivo',
    'cartao_salvar' => 'Salvar cartão', 'fatura' => 'Ver a fatura', 'fatura_pagar' => 'Pagar a fatura', 'conta_salvar' => 'Salvar conta', 'conta_saldo' => 'Manter o saldo da conta', 'saldo' => 'Ver de onde vem o saldo', 'previsao' => 'Ver os próximos meses', 'fechamento' => 'Ver o fechamento', 'fechamento_conferir' => 'Conferir o mês', 'frase' => 'Lançar numa frase', 'categoria_salvar' => 'Salvar categoria', 'categorias_meses' => 'Ver as categorias',
    'sistema_buscar' => 'Buscar atualização', 'sistema_baixar' => 'Baixar atualização', 'sistema_instalar' => 'Instalar atualização', 'sistema_concluir' => 'Concluir atualização'];
/** Sem nome na lista, a própria rota já diz o que é: orcamento_apagar vira "Orçamento apagar". */
function acao_nome(string $r): string { return $r === '' ? '' : ACOES_NOME[$r] ?? ucfirst(str_replace(['_', 'lancamento', 'orcamento', 'cartao'], [' ', 'lançamento', 'orçamento', 'cartão'], $r)); }
function tela_nome(string $t): string { return str_starts_with($t, 'painel') ? 'Administração' : TELAS_NOME[$t] ?? ucfirst($t); }
function caso_ver(array $c): array { return ['quando' => $c['quando'], 'tela' => tela_nome($c['tela']), 'acao' => acao_nome($c['rota']), 'versao' => $c['versao'], 'instalado' => $c['modo'] === 'app', 'navegador' => $c['navegador']]; }

/* ---------- administração ---------- */
const FALHA_CAMPOS = "f.id, f.origem, f.texto, f.onde, f.versao, f.vezes, f.primeira, f.ultima, f.corrigida, f.voltou, f.vista, (SELECT COUNT(DISTINCT c.usuario_id) FROM falha_casos c WHERE c.falha_id=f.id) pessoas";
function falha_ver(array $f): array
{
    $u = linha('SELECT * FROM falha_casos WHERE falha_id=? ORDER BY id DESC LIMIT 1', [$f['id']]);
    return ['codigo' => falha_codigo((int)$f['id']), 'acao' => $u ? acao_nome($u['rota']) : '', 'tela' => $u ? tela_nome($u['tela']) : ''] + $f;
}
function p_falhas(array $d, array $u): array
{
    if (!empty($d['limpar_registro'])) {
        @unlink(DADOS . '/erros.log');
        @unlink(DADOS . '/erros-antigo.log');
        registrar('Limpou o registro do servidor', '', (int)$u['id']);
    }
    $c = !empty($d['corrigidas']);
    $l = array_map('falha_ver', linhas('SELECT ' . FALHA_CAMPOS . " FROM falhas f WHERE f.corrigida" . ($c ? "<>''" : "=''") . ' ORDER BY f.ultima DESC, f.id DESC LIMIT 100'));
    q('UPDATE falhas SET vista=1, avisar=0 WHERE vista=0');
    return ['falhas' => $l, 'abertas' => (int)um("SELECT COUNT(*) FROM falhas WHERE corrigida=''"), 'corrigidas' => (int)um("SELECT COUNT(*) FROM falhas WHERE corrigida<>''"), 'registro' => falhas(), 'versao' => versao_info()['versao'], 'php' => PHP_VERSION, 'fila' => painel_fila()];
}
function falha_ler(array $d): array { return linha('SELECT ' . FALHA_CAMPOS . ' FROM falhas f WHERE f.id=?', [numero($d, 'id') ?: falha_numero($d['codigo'] ?? '')]) ?? throw new Aviso('Falha não encontrada.', tipo: 'sumiu'); }
function p_falha(array $d, array $u): array
{
    $f = falha_ler($d);
    q('UPDATE falhas SET vista=1, avisar=0 WHERE id=?', [$f['id']]);
    return ['falha' => falha_ver($f), 'versao' => versao_info()['versao'], 'php' => PHP_VERSION, 'fila' => painel_fila(),
        'casos' => array_map(fn($c) => caso_ver($c) + ['usuario_id' => $c['nome'] === null ? null : $c['usuario_id'], 'nome' => $c['nome'], 'cor' => $c['cor']], linhas('SELECT c.*, u.nome, u.cor FROM falha_casos c LEFT JOIN usuarios u ON u.id=c.usuario_id WHERE c.falha_id=? ORDER BY c.id DESC LIMIT 20', [$f['id']])),
        'chamados' => linhas('SELECT c.id, c.assunto, c.resolvido, c.andamento, c.mexido_em, u.nome, u.cor FROM chamados c JOIN usuarios u ON u.id=c.usuario_id WHERE c.falha_id=? ORDER BY c.mexido_em DESC LIMIT 30', [$f['id']])];
}
/** Marca a versão que corrigiu e conta a quem relatou. */
function p_falha_corrigir(array $d, array $u): array
{
    $f = falha_ler($d);
    if (!empty($d['reabrir'])) alterar('falhas', ['corrigida' => '', 'voltou' => 0], 'id=?', [$f['id']]);
    else {
        $v = (string)($d['versao'] ?? '');
        if (!preg_match('/^\d{1,3}\.\d{1,3}\.\d{1,3}$/', $v)) throw new Aviso('Use o formato 1.10.0.', 'versao');
        alterar('falhas', ['corrigida' => $v, 'voltou' => 0, 'vista' => 1, 'avisar' => 0], 'id=?', [$f['id']]);
        foreach (linhas('SELECT id FROM chamados WHERE falha_id=? AND resolvido=0', [$f['id']]) as $c) chamado_corrigido((int)$c['id'], $v);
        registrar('Marcou como corrigida', falha_codigo((int)$f['id']) . " na $v", (int)$u['id']);
    }
    return p_falha($d, $u);
}
function p_falha_apagar(array $d, array $u): array
{
    $f = falha_ler($d);
    transacao(function () use ($f) {
        q('DELETE FROM falha_casos WHERE falha_id=?', [$f['id']]);
        q('UPDATE chamados SET falha_id=NULL WHERE falha_id=?', [$f['id']]);
        q('DELETE FROM falhas WHERE id=?', [$f['id']]);
    });
    registrar('Apagou a falha', falha_codigo((int)$f['id']), (int)$u['id']);
    return ['fila' => painel_fila()];
}
function p_falha_relatar(array $d, array $u): array { return falha_relatar($d); }
