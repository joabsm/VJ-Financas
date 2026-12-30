<?php
declare(strict_types=1);
foreach (['nucleo', 'falhas', 'esquema', 'cofre', 'acesso', 'perfis', 'financas', 'pagamentos', 'notas', 'energia', 'combustivel', 'consumo', 'zerar', 'copia', 'cartoes', 'planos', 'dois', 'espelho', 'saldos', 'previsao', 'fechamento', 'extrato', 'comprovantes', 'avisos', 'novidades', 'relatorios', 'planilha', 'pdf', 'assinaturas', 'cobranca', 'legal', 'suporte', 'atualizador', 'painel'] as $m) require_once __DIR__ . "/$m.php";
