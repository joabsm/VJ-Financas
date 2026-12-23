<?php
declare(strict_types=1);
foreach (['nucleo', 'esquema', 'cofre', 'acesso', 'perfis', 'financas', 'cartoes', 'planos', 'dois', 'extrato', 'comprovantes', 'avisos', 'relatorios', 'planilha', 'pdf', 'assinaturas', 'suporte', 'atualizador', 'painel'] as $m) require_once __DIR__ . "/$m.php";
