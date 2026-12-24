<?php
declare(strict_types=1);
foreach (['nucleo', 'falhas', 'esquema', 'cofre', 'acesso', 'perfis', 'financas', 'cartoes', 'planos', 'dois', 'espelho', 'extrato', 'comprovantes', 'avisos', 'relatorios', 'planilha', 'pdf', 'assinaturas', 'cobranca', 'legal', 'suporte', 'atualizador', 'painel'] as $m) require_once __DIR__ . "/$m.php";
