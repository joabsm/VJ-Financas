<?php
declare(strict_types=1);
ini_set('display_errors', '0');
ob_start();

// Quem pode usar cada rota: 0 = qualquer um, 1 = quem entrou, 2 = dentro de um perfil, 3 = administrador
const ROTAS = [
    'entrar' => 0, 'recuperar' => 0, 'digital_pedir' => 0, 'digital_entrar' => 0, 'convite_ver' => 0, 'convite_criar_conta' => 0, 'acesso_ver' => 0, 'criar_conta' => 0, 'falha_relatar' => 0,
    'sair' => 1, 'pin_abrir' => 1, 'pin_esqueci' => 1, 'trancar' => 1, 'inicio' => 1, 'pin_salvar' => 1, 'pin_remover' => 1, 'foto_salvar' => 1, 'foto_apagar' => 1, 'eu_salvar' => 1, 'senha_trocar' => 1, 'codigo_novo' => 1, 'seguranca' => 1, 'aparelho_sair' => 1,
    'digital_preparar' => 1, 'digital_salvar' => 1, 'digital_apagar' => 1, 'digital_ligar' => 1, 'digital_desligar' => 1, 'perfil_trocar' => 1, 'espelho' => 1, 'espelho_salvar' => 1, 'espelho_desligar' => 1, 'espelho_ficar' => 2,
    'vinculo' => 1, 'vinculo_convidar' => 1, 'vinculo_cancelar' => 1, 'vinculo_desfazer' => 1, 'convite_aceitar' => 1,
    'apagar_codigo' => 1, 'eu_apagar' => 1, 'copia' => 1, 'copia_arquivos' => 1, 'restaurar' => 2, 'zerar_ver' => 1, 'zerar_codigo' => 1, 'zerar' => 1, 'termos_aceitar' => 1, 'suporte' => 1, 'suporte_ver' => 1, 'suporte_enviar' => 1, 'suporte_print' => 1, 'avisos_suporte' => 1, 'avisos_novos' => 1, 'assinatura' => 1, 'assinatura_avisar' => 1, 'pix_gerar' => 1, 'pix_ver' => 1,
    'lembretes' => 1, 'lembretes_salvar' => 1, 'pendentes' => 1, 'pendentes_ocultar' => 1, 'historico' => 1, 'aviso_ligar' => 1, 'aviso_desligar' => 1, 'avisos_enviar' => 1,
    'resumo' => 2, 'lancamentos' => 2, 'lancamento' => 2, 'lancamento_salvar' => 2, 'lancamento_pagar' => 2, 'lancamento_valor' => 2, 'lancamento_apagar' => 2, 'lancamento_desfazer' => 2, 'buscar' => 2, 'sugestoes' => 2,
    'extrato' => 2, 'extrato_ler' => 2, 'extrato_salvar' => 2, 'extrato_desfazer' => 2, 'extrato_saldo' => 2,
    'comprovantes' => 2, 'comprovante_salvar' => 2, 'comprovante_ver' => 2, 'comprovante_apagar' => 2,
    'energia' => 2, 'energia_leituras' => 2, 'medidor_salvar' => 2, 'medidor_apagar' => 2, 'leitura_salvar' => 2, 'leitura_apagar' => 2, 'talao_salvar' => 2, 'taloes_salvar' => 2, 'talao_apagar' => 2, 'tarifa_salvar' => 2, 'tarifa_apagar' => 2, 'bandeira_salvar' => 2,
    'combustivel' => 2, 'veiculo_salvar' => 2, 'veiculo_apagar' => 2, 'abastecer_salvar' => 2, 'abastecer_apagar' => 2, 'despesa_opcoes' => 2, 'despesa_ligar' => 2, 'despesa_soltar' => 2,
    'aquecer' => 2, 'notas' => 2, 'nota_salvar' => 2, 'nota_marcar' => 2, 'nota_resumo' => 2, 'nota_apagar' => 2, 'nota_voltar' => 2,
    'dois' => 2, 'dois_regra' => 2, 'dois_regra_apagar' => 2, 'dois_item' => 2, 'dois_acertar' => 2, 'dois_acerto_apagar' => 2,
    'relatorio' => 2, 'relatorio_itens' => 2, 'relatorio_exportar' => 2,
    'orcamentos' => 2, 'orcamento_salvar' => 2, 'orcamentos_montar' => 2, 'orcamento_apagar' => 2,
    'objetivo' => 2, 'objetivo_salvar' => 2, 'objetivo_mover' => 2, 'objetivo_mov_apagar' => 2, 'objetivo_parar' => 2, 'objetivo_arquivar' => 2, 'objetivo_apagar' => 2,
    'cartao_salvar' => 2, 'cartao_apagar' => 2, 'cartao_reativar' => 2, 'fatura' => 2, 'fatura_pagar' => 2, 'fatura_reabrir' => 2,
    'conta_salvar' => 2, 'conta_saldo' => 2, 'saldo' => 2, 'previsao' => 2, 'fechamento' => 2, 'fechamento_conferir' => 2, 'frase' => 2, 'conta_apagar' => 2, 'conta_reativar' => 2, 'categorias_meses' => 2, 'categoria_salvar' => 2, 'categoria_apagar' => 2, 'categoria_reativar' => 2,
    'sistema' => 3, 'sistema_buscar' => 3, 'sistema_baixar' => 3, 'sistema_copiar' => 3, 'sistema_instalar' => 3, 'sistema_concluir' => 3,
];
// As únicas que respondem com o aplicativo trancado
const TRANCADO_PODE = ['sair', 'pin_abrir', 'pin_esqueci', 'trancar'];
// Com a assinatura vencida a pessoa continua vendo tudo, só não muda
const SO_LEITURA = ['resumo', 'saldo', 'previsao', 'fechamento', 'frase', 'lancamentos', 'lancamento', 'buscar', 'sugestoes', 'orcamentos', 'objetivo', 'fatura', 'dois', 'extrato', 'aquecer', 'notas', 'energia', 'energia_leituras', 'combustivel', 'despesa_opcoes', 'comprovantes', 'comprovante_ver', 'relatorio', 'relatorio_itens', 'relatorio_exportar', 'categorias_meses'];

try {
    require __DIR__ . '/app/tudo.php';
    vigiar_fim();
    $rota = (string)($_GET['r'] ?? '');
    $origem = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
    if (!isset(ROTAS[$rota]) || $_SERVER['REQUEST_METHOD'] !== 'POST' || ($_SERVER['HTTP_X_VJ'] ?? '') !== '1'
        || ($origem !== '' && parse_url($origem, PHP_URL_HOST) !== dominio())) throw new Aviso('Pedido inválido.');
    $d = json_decode((string)file_get_contents('php://input'), true);
    if (!is_array($d)) $d = [];
    // Fim da atualização: o banco se ajusta antes de qualquer consulta, porque o código já é o novo.
    if ($rota === 'sistema_concluir' && esquema_pendente(db())) esquema_migrar(db());
    $nivel = ROTAS[$rota];
    $args = [$d];
    if ($nivel > 0) {
        $u = sessao_usuario() ?? throw new Aviso('Entre de novo.', tipo: 'entrar');
        if (!in_array($rota, TRANCADO_PODE, true) && !passe_ok($u)) throw new Aviso($u['pin'] !== '' ? 'Informe o PIN.' : 'Use a digital.', tipo: 'pin');
        if ($nivel === 3 && !$u['admin']) throw new Aviso('Só quem instalou o sistema pode fazer isso.');
        $args[] = $u;
        if ($nivel === 2) {
            $args[] = perfil_exigir($u, $d['perfil'] ?? 0);
            if (!in_array($rota, SO_LEITURA, true) && assinatura_de($u)['situacao'] === 'vencida') throw new Aviso('Sua assinatura venceu.', tipo: 'assinatura');
        }
    }
    $r = $rota === 'inicio' ? inicio_aberto($u) : ('r_' . $rota)(...$args);
    // Mudou algo no Pessoal: a cópia no Conjunto acompanha.
    if ($nivel === 2 && !in_array($rota, SO_LEITURA, true) && !str_starts_with($rota, 'nota_')) espelho_depois($args[2]);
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
