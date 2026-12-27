<?php
declare(strict_types=1);
ini_set('display_errors', '0');
ob_start();

// 0 = antes de entrar, 1 = dentro, 2 = dentro e com o código do celular confirmado há pouco
const ROTAS = [
    'entrar' => 0, 'ativar_codigo' => 0, 'ativar' => 0, 'ativar_concluir' => 0,
    'sair' => 1, 'confirmar' => 1, 'inicio' => 1, 'resumo' => 1,
    'usuarios' => 1, 'usuario' => 1, 'usuario_situacao' => 1, 'usuario_desconectar' => 1, 'usuario_codigo' => 2, 'usuario_apagar' => 2,
    'convites' => 1, 'convite_criar' => 1, 'convite_apagar' => 1,
    'suporte' => 1, 'suporte_ver' => 1, 'suporte_responder' => 1, 'suporte_andamento' => 1, 'suporte_print' => 1, 'suporte_respostas' => 1, 'avisos_suporte' => 1, 'avisos_opcoes' => 1, 'avisos_testar' => 1,
    'assinaturas' => 1, 'plano_salvar' => 2, 'plano_arquivar' => 2, 'assinatura_salvar' => 2, 'pagamento_registrar' => 1, 'pagamento_resolver' => 1, 'pagamento_estornar' => 2,
    'regras' => 1, 'regras_salvar' => 1, 'cobranca' => 2, 'pix_salvar' => 2,
    'pix' => 1, 'pix_ver' => 1, 'pix_conferir' => 1, 'pix_varrer' => 1, 'pix_cancelar' => 1, 'pix_gerar' => 1, 'pix_testar' => 1, 'pix_opcoes' => 2, 'pix_conectar' => 2, 'pix_desconectar' => 2, 'pix_devolver' => 2,
    'seguranca' => 1, 'historico' => 1, 'falhas' => 1, 'falha' => 1, 'falha_corrigir' => 1, 'falha_apagar' => 1, 'falha_relatar' => 1, 'reservas' => 2, 'verificacao_trocar' => 2, 'backup' => 2, 'versao_voltar' => 2,
];

try {
    require __DIR__ . '/../app/tudo.php';
    vigiar_fim();
    $rota = (string)($_GET['r'] ?? '');
    $origem = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    $local = in_array(dominio(), ['localhost', '127.0.0.1'], true);
    // O pedido precisa vir desta página, neste endereço, por conexão segura.
    if (!isset(ROTAS[$rota]) || $_SERVER['REQUEST_METHOD'] !== 'POST' || ($_SERVER['HTTP_X_VJ'] ?? '') !== '1' || $origem === ''
        || strtolower((string)preg_replace('#^https?://#i', '', $origem)) !== strtolower((string)($_SERVER['HTTP_HOST'] ?? ''))
        || !in_array($_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin', ['same-origin'], true)
        || !str_starts_with((string)($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') || (!painel_https() && !$local)) throw new Aviso('Pedido inválido.');
    $d = json_decode((string)file_get_contents('php://input', false, null, 0, $rota === 'suporte_responder' ? 3_600_000 : 200_000), true);
    if (!is_array($d)) $d = [];
    $args = [$d];
    if (ROTAS[$rota] > 0) {
        $u = painel_sessao(empty($d['quieto'])) ?? throw new Aviso('Sessão encerrada.', tipo: 'entrar');
        if (ROTAS[$rota] === 2 && strtotime($u['sessao']['confirmado_em']) < time() - PAINEL_CONFIRMA) throw new Aviso('Confirme com o código.', tipo: 'confirmar');
        $args[] = $u;
    }
    $r = ('p_' . $rota)(...$args);
    ob_end_clean();
    responder(['ok' => true] + $r);
} catch (Aviso $e) {
    ob_end_clean();
    responder(['ok' => false, 'erro' => $e->getMessage(), 'campo' => $e->campo, 'tipo' => $e->tipo]);
} catch (Throwable $e) {
    if (function_exists('responder_falha')) { responder_falha($e); exit; }
    @ob_end_clean();
    header('Content-Type: application/json; charset=utf-8');
    echo '{"ok":false,"erro":"Algo deu errado. Tente de novo.","tipo":"falha"}';
}
