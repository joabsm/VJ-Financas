<?php
declare(strict_types=1);

/** Acrescenta uma coluna se ela ainda não existe. */
function esquema_coluna(string $tabela, string $nome, string $tipo): callable
{
    return function (PDO $pdo) use ($tabela, $nome, $tipo): void {
        if (!$pdo->query("SHOW COLUMNS FROM `$tabela` LIKE '$nome'")->fetch()) $pdo->exec("ALTER TABLE `$tabela` ADD COLUMN `$nome` $tipo");
    };
}

/** Cada número é uma mudança do banco. Só acrescente no fim: nunca edite uma já publicada. */
function esquema_passos(): array
{
    $fim = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    return [
        1 => [
            "CREATE TABLE IF NOT EXISTS usuarios (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, nome VARCHAR(80) NOT NULL, email VARCHAR(160) NOT NULL,
                senha VARCHAR(255) NOT NULL, recuperacao CHAR(64) NOT NULL DEFAULT '', cor CHAR(7) NOT NULL DEFAULT '#00A96B',
                admin TINYINT NOT NULL DEFAULT 0, tema VARCHAR(10) NOT NULL DEFAULT 'auto', perfil_id INT UNSIGNED NULL,
                chave_digital VARCHAR(64) NOT NULL DEFAULT '', criado_em DATETIME NOT NULL, UNIQUE KEY email (email)) $fim",
            "CREATE TABLE IF NOT EXISTS sessoes (
                id VARCHAR(32) PRIMARY KEY, usuario_id INT UNSIGNED NOT NULL, segredo CHAR(64) NOT NULL, lembrar TINYINT NOT NULL DEFAULT 0,
                aparelho VARCHAR(80) NOT NULL DEFAULT '', criado_em DATETIME NOT NULL, visto_em DATETIME NOT NULL, expira_em DATETIME NOT NULL,
                KEY usuario (usuario_id), KEY expira (expira_em)) $fim",
            "CREATE TABLE IF NOT EXISTS digitais (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, usuario_id INT UNSIGNED NOT NULL, credencial VARCHAR(500) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                chave TEXT NOT NULL, contador INT UNSIGNED NOT NULL DEFAULT 0, aparelho VARCHAR(80) NOT NULL DEFAULT '', criado_em DATETIME NOT NULL,
                UNIQUE KEY credencial (credencial), KEY usuario (usuario_id)) $fim",
            "CREATE TABLE IF NOT EXISTS desafios (
                id VARCHAR(32) PRIMARY KEY, valor VARCHAR(64) NOT NULL, tipo VARCHAR(20) NOT NULL, usuario_id INT UNSIGNED NULL, expira_em DATETIME NOT NULL) $fim",
            "CREATE TABLE IF NOT EXISTS tentativas (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, chave CHAR(64) NOT NULL, quando DATETIME NOT NULL, KEY chave (chave, quando)) $fim",
            "CREATE TABLE IF NOT EXISTS perfis (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, nome VARCHAR(60) NOT NULL, tipo VARCHAR(12) NOT NULL DEFAULT 'pessoal',
                dono_id INT UNSIGNED NOT NULL, criado_em DATETIME NOT NULL) $fim",
            "CREATE TABLE IF NOT EXISTS perfil_membros (
                perfil_id INT UNSIGNED NOT NULL, usuario_id INT UNSIGNED NOT NULL, ativo TINYINT NOT NULL DEFAULT 1, desde DATETIME NOT NULL,
                PRIMARY KEY (perfil_id, usuario_id), KEY usuario (usuario_id)) $fim",
            "CREATE TABLE IF NOT EXISTS convites (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, usuario_id INT UNSIGNED NOT NULL, codigo VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
                criado_em DATETIME NOT NULL, expira_em DATETIME NOT NULL, UNIQUE KEY codigo (codigo), KEY usuario (usuario_id)) $fim",
            "CREATE TABLE IF NOT EXISTS contas (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, nome VARCHAR(60) NOT NULL, tipo VARCHAR(16) NOT NULL DEFAULT 'corrente',
                cor CHAR(7) NOT NULL DEFAULT '#00A96B', saldo_inicial BIGINT NOT NULL DEFAULT 0, no_total TINYINT NOT NULL DEFAULT 1, arquivada TINYINT NOT NULL DEFAULT 0,
                ordem INT NOT NULL DEFAULT 0, criado_em DATETIME NOT NULL, KEY perfil (perfil_id)) $fim",
            "CREATE TABLE IF NOT EXISTS categorias (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, pai_id INT UNSIGNED NULL, tipo VARCHAR(10) NOT NULL,
                nome VARCHAR(60) NOT NULL, icone VARCHAR(40) NOT NULL DEFAULT 'tag', cor CHAR(7) NOT NULL DEFAULT '#00A96B', arquivada TINYINT NOT NULL DEFAULT 0,
                KEY perfil (perfil_id, tipo)) $fim",
            "CREATE TABLE IF NOT EXISTS series (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, repeticao VARCHAR(10) NOT NULL, frequencia VARCHAR(12) NOT NULL DEFAULT 'mensal',
                ancora DATE NOT NULL, ancora_n INT NOT NULL DEFAULT 1, proximo_n INT NOT NULL DEFAULT 2, proxima DATE NULL, fim DATE NULL, total INT NULL,
                tipo VARCHAR(14) NOT NULL, descricao VARCHAR(120) NOT NULL, valor BIGINT NOT NULL, conta_id INT UNSIGNED NOT NULL, conta_destino_id INT UNSIGNED NULL,
                categoria_id INT UNSIGNED NULL, obs VARCHAR(500) NOT NULL DEFAULT '', criado_por INT UNSIGNED NOT NULL, KEY perfil (perfil_id, repeticao, proxima)) $fim",
            "CREATE TABLE IF NOT EXISTS lancamentos (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, tipo VARCHAR(14) NOT NULL, descricao VARCHAR(120) NOT NULL,
                valor BIGINT NOT NULL, data DATE NOT NULL, pago TINYINT NOT NULL DEFAULT 0, pago_em DATE NULL, ref DATE NOT NULL,
                conta_id INT UNSIGNED NOT NULL, conta_destino_id INT UNSIGNED NULL, categoria_id INT UNSIGNED NULL, serie_id INT UNSIGNED NULL, numero INT NULL,
                obs VARCHAR(500) NOT NULL DEFAULT '', excluido TINYINT NOT NULL DEFAULT 0, criado_por INT UNSIGNED NOT NULL, criado_em DATETIME NOT NULL, alterado_em DATETIME NOT NULL,
                UNIQUE KEY serie (serie_id, numero), KEY mes (perfil_id, excluido, ref), KEY pendente (perfil_id, excluido, pago, ref), KEY categoria (categoria_id), KEY conta (conta_id)) $fim",
            "CREATE TABLE IF NOT EXISTS desfazer (
                id VARCHAR(32) PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, dados MEDIUMTEXT NOT NULL, criado_em DATETIME NOT NULL) $fim",
        ],
        // 1.0.5: entrada com PIN e foto de perfil
        2 => [
            esquema_coluna('usuarios', 'pin', "VARCHAR(255) NOT NULL DEFAULT ''"),
            esquema_coluna('usuarios', 'foto', "VARCHAR(16) NOT NULL DEFAULT ''"),
            esquema_coluna('sessoes', 'passe', "CHAR(64) NOT NULL DEFAULT ''"),
            esquema_coluna('sessoes', 'passe_ate', 'DATETIME NULL'),
            "CREATE TABLE IF NOT EXISTS fotos (usuario_id INT UNSIGNED PRIMARY KEY, tipo VARCHAR(20) NOT NULL, dados MEDIUMTEXT CHARACTER SET ascii COLLATE ascii_bin NOT NULL) $fim",
        ],
        // 1.1.0: cartões de crédito
        3 => [
            "CREATE TABLE IF NOT EXISTS cartoes (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, nome VARCHAR(40) NOT NULL, cor CHAR(7) NOT NULL DEFAULT '#1F3F8F', limite BIGINT NOT NULL DEFAULT 0,
                fechamento INT NOT NULL, vencimento INT NOT NULL, conta_id INT UNSIGNED NOT NULL, arquivado TINYINT NOT NULL DEFAULT 0, ordem INT NOT NULL DEFAULT 0, criado_em DATETIME NOT NULL, KEY perfil (perfil_id)) $fim",
            esquema_coluna('lancamentos', 'cartao_id', 'INT UNSIGNED NULL'),
            esquema_coluna('lancamentos', 'fatura', 'CHAR(7) NULL'),
            esquema_coluna('lancamentos', 'especie', "VARCHAR(10) NOT NULL DEFAULT ''"),
            esquema_coluna('series', 'cartao_id', 'INT UNSIGNED NULL'),
            esquema_coluna('series', 'fatura_desloc', 'INT NOT NULL DEFAULT 0'),
            function (PDO $pdo): void {
                if (!$pdo->query("SHOW INDEX FROM lancamentos WHERE Key_name='cartao'")->fetch()) $pdo->exec('ALTER TABLE lancamentos ADD KEY cartao (cartao_id, fatura)');
            },
        ],
        // 1.2.0: orçamentos e objetivos
        4 => [
            "CREATE TABLE IF NOT EXISTS orcamentos (
                perfil_id INT UNSIGNED NOT NULL, categoria_id INT UNSIGNED NOT NULL, mes CHAR(7) NOT NULL, so_este TINYINT NOT NULL DEFAULT 0, valor BIGINT NOT NULL,
                PRIMARY KEY (perfil_id, categoria_id, mes, so_este)) $fim",
            "CREATE TABLE IF NOT EXISTS objetivos (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, nome VARCHAR(60) NOT NULL, icone VARCHAR(40) NOT NULL DEFAULT 'target', cor CHAR(7) NOT NULL DEFAULT '#00A96B',
                valor BIGINT NOT NULL, prazo DATE NULL, conta_id INT UNSIGNED NOT NULL, arquivado TINYINT NOT NULL DEFAULT 0, criado_por INT UNSIGNED NOT NULL, criado_em DATETIME NOT NULL, KEY perfil (perfil_id)) $fim",
            "CREATE TABLE IF NOT EXISTS reservas (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, objetivo_id INT UNSIGNED NOT NULL, valor BIGINT NOT NULL, data DATE NOT NULL,
                criado_por INT UNSIGNED NOT NULL, criado_em DATETIME NOT NULL, KEY objetivo (objetivo_id)) $fim",
            esquema_coluna('lancamentos', 'objetivo_id', 'INT UNSIGNED NULL'),
            esquema_coluna('lancamentos', 'objetivo_sinal', 'TINYINT NOT NULL DEFAULT 1'),
            esquema_coluna('series', 'objetivo_id', 'INT UNSIGNED NULL'),
            function (PDO $pdo): void {
                if (!$pdo->query("SHOW INDEX FROM lancamentos WHERE Key_name='objetivo'")->fetch()) $pdo->exec('ALTER TABLE lancamentos ADD KEY objetivo (objetivo_id)');
            },
        ],
        // 1.3.0: área administrativa, suporte e assinaturas
        5 => [
            esquema_coluna('usuarios', 'situacao', "VARCHAR(12) NOT NULL DEFAULT 'ativo'"),
            esquema_coluna('usuarios', 'visto_em', 'DATETIME NULL'),
            "CREATE TABLE IF NOT EXISTS painel_acesso (
                usuario_id INT UNSIGNED PRIMARY KEY, segredo VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, ultimo_passo BIGINT NOT NULL DEFAULT 0, ativado_em DATETIME NOT NULL) $fim",
            "CREATE TABLE IF NOT EXISTS painel_reservas (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, usuario_id INT UNSIGNED NOT NULL, codigo CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, usado_em DATETIME NULL, KEY usuario (usuario_id)) $fim",
            "CREATE TABLE IF NOT EXISTS painel_sessoes (
                id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, usuario_id INT UNSIGNED NOT NULL, segredo CHAR(64) NOT NULL, navegador CHAR(64) NOT NULL,
                criado_em DATETIME NOT NULL, visto_em DATETIME NOT NULL, confirmado_em DATETIME NOT NULL, KEY usuario (usuario_id)) $fim",
            "CREATE TABLE IF NOT EXISTS painel_registro (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, quando DATETIME NOT NULL, usuario_id INT UNSIGNED NOT NULL DEFAULT 0, acao VARCHAR(80) NOT NULL, alvo VARCHAR(160) NOT NULL DEFAULT '',
                ip VARCHAR(45) NOT NULL DEFAULT '', aparelho VARCHAR(80) NOT NULL DEFAULT '', elo CHAR(64) NOT NULL) $fim",
            "CREATE TABLE IF NOT EXISTS acessos (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, codigo VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, nota VARCHAR(80) NOT NULL DEFAULT '', cortesia TINYINT NOT NULL DEFAULT 0,
                criado_em DATETIME NOT NULL, expira_em DATETIME NOT NULL, UNIQUE KEY codigo (codigo)) $fim",
            "CREATE TABLE IF NOT EXISTS planos (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, nome VARCHAR(40) NOT NULL, valor BIGINT NOT NULL, meses INT NOT NULL DEFAULT 1, arquivado TINYINT NOT NULL DEFAULT 0, criado_em DATETIME NOT NULL) $fim",
            "CREATE TABLE IF NOT EXISTS assinaturas (
                usuario_id INT UNSIGNED PRIMARY KEY, plano_id INT UNSIGNED NULL, cortesia TINYINT NOT NULL DEFAULT 0, ate DATE NULL, alterado_em DATETIME NOT NULL) $fim",
            "CREATE TABLE IF NOT EXISTS pagamentos (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, usuario_id INT UNSIGNED NOT NULL, nome VARCHAR(80) NOT NULL, plano_id INT UNSIGNED NULL, plano VARCHAR(40) NOT NULL, meses INT NOT NULL, valor BIGINT NOT NULL,
                forma VARCHAR(16) NOT NULL DEFAULT 'pix', codigo VARCHAR(25) NOT NULL DEFAULT '', situacao VARCHAR(12) NOT NULL, data DATE NOT NULL, de DATE NULL, ate DATE NULL,
                criado_em DATETIME NOT NULL, resolvido_em DATETIME NULL, KEY usuario (usuario_id), KEY situacao (situacao, data)) $fim",
            "CREATE TABLE IF NOT EXISTS chamados (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, usuario_id INT UNSIGNED NOT NULL, assunto VARCHAR(80) NOT NULL, versao VARCHAR(16) NOT NULL DEFAULT '', aparelho VARCHAR(80) NOT NULL DEFAULT '',
                resolvido TINYINT NOT NULL DEFAULT 0, novo_pessoa TINYINT NOT NULL DEFAULT 0, novo_painel TINYINT NOT NULL DEFAULT 1, criado_em DATETIME NOT NULL, mexido_em DATETIME NOT NULL,
                KEY usuario (usuario_id), KEY fila (resolvido, mexido_em)) $fim",
            "CREATE TABLE IF NOT EXISTS mensagens (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, chamado_id INT UNSIGNED NOT NULL, suporte TINYINT NOT NULL DEFAULT 0, texto TEXT NOT NULL, criado_em DATETIME NOT NULL, KEY chamado (chamado_id)) $fim",
        ],
        // 1.5.0: a dois
        6 => [
            esquema_coluna('contas', 'dono_id', 'INT UNSIGNED NULL'),
            esquema_coluna('cartoes', 'dono_id', 'INT UNSIGNED NULL'),
            esquema_coluna('perfis', 'acerto_desde', 'CHAR(7) NULL'),
            esquema_coluna('lancamentos', 'pago_por', 'INT UNSIGNED NULL'),
            esquema_coluna('lancamentos', 'pagou_id', 'INT UNSIGNED NULL'),
            esquema_coluna('lancamentos', 'divide', "VARCHAR(6) NOT NULL DEFAULT ''"),
            esquema_coluna('lancamentos', 'parte_id', 'INT UNSIGNED NULL'),
            esquema_coluna('lancamentos', 'parte', 'INT NULL'),
            esquema_coluna('series', 'pagou_id', 'INT UNSIGNED NULL'),
            esquema_coluna('series', 'divide', "VARCHAR(6) NOT NULL DEFAULT ''"),
            esquema_coluna('series', 'parte_id', 'INT UNSIGNED NULL'),
            esquema_coluna('series', 'parte', 'INT NULL'),
            "CREATE TABLE IF NOT EXISTS divisoes (
                perfil_id INT UNSIGNED NOT NULL, mes CHAR(7) NOT NULL, modo VARCHAR(6) NOT NULL, dados VARCHAR(500) NOT NULL, PRIMARY KEY (perfil_id, mes)) $fim",
            "CREATE TABLE IF NOT EXISTS acertos (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, de_id INT UNSIGNED NOT NULL, para_id INT UNSIGNED NOT NULL, valor BIGINT NOT NULL, data DATE NOT NULL,
                lancamento_id INT UNSIGNED NULL, criado_por INT UNSIGNED NOT NULL, criado_em DATETIME NOT NULL, KEY perfil (perfil_id, data)) $fim",
        ],
        // 1.6.0: extrato, comprovantes e lembretes
        7 => [
            esquema_coluna('usuarios', 'lembretes', "VARCHAR(200) NOT NULL DEFAULT ''"),
            "CREATE TABLE IF NOT EXISTS importacoes (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, origem VARCHAR(12) NOT NULL, arquivo VARCHAR(120) NOT NULL DEFAULT '', quantos INT NOT NULL DEFAULT 0,
                saldo BIGINT NULL, saldo_em DATE NULL, criado_por INT UNSIGNED NOT NULL, criado_em DATETIME NOT NULL, KEY perfil (perfil_id)) $fim",
            "CREATE TABLE IF NOT EXISTS importados (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, importacao_id INT UNSIGNED NOT NULL, origem VARCHAR(12) NOT NULL, fatura CHAR(7) NULL, chave CHAR(40) NOT NULL,
                data DATE NOT NULL, valor BIGINT NOT NULL, descricao VARCHAR(200) NOT NULL DEFAULT '', situacao VARCHAR(10) NOT NULL DEFAULT 'novo', lancamento_id INT UNSIGNED NULL, criou TINYINT NOT NULL DEFAULT 0, antes TEXT NULL,
                UNIQUE KEY unica (perfil_id, origem, chave), KEY fila (perfil_id, situacao, data), KEY lancamento (lancamento_id), KEY importacao (importacao_id)) $fim",
            "CREATE TABLE IF NOT EXISTS comprovantes (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, lancamento_id INT UNSIGNED NOT NULL, arquivo CHAR(36) NOT NULL, tipo CHAR(3) NOT NULL, nome VARCHAR(90) NOT NULL DEFAULT '', tamanho INT UNSIGNED NOT NULL,
                mini TEXT NOT NULL, criado_por INT UNSIGNED NOT NULL, criado_em DATETIME NOT NULL, KEY lancamento (lancamento_id), KEY perfil (perfil_id)) $fim",
            "CREATE TABLE IF NOT EXISTS avisos (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, usuario_id INT UNSIGNED NOT NULL, sessao_id VARCHAR(32) NOT NULL, ponta CHAR(64) NOT NULL, endereco VARCHAR(600) NOT NULL, p256dh VARCHAR(100) NOT NULL, auth VARCHAR(40) NOT NULL,
                avisado_em DATE NULL, criado_em DATETIME NOT NULL, UNIQUE KEY ponta (ponta), KEY usuario (usuario_id), KEY sessao (sessao_id)) $fim",
        ],
        // 1.7.0: Pix pelo Mercado Pago e termos de uso
        8 => [
            "CREATE TABLE IF NOT EXISTS cobrancas (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, usuario_id INT UNSIGNED NOT NULL, nome VARCHAR(80) NOT NULL, plano_id INT UNSIGNED NOT NULL, plano VARCHAR(40) NOT NULL, meses INT NOT NULL, valor BIGINT NOT NULL,
                referencia VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, ordem VARCHAR(60) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, numero VARCHAR(24) NOT NULL DEFAULT '', codigo VARCHAR(1000) NOT NULL DEFAULT '',
                situacao VARCHAR(12) NOT NULL, liquido BIGINT NULL, pagamento_id INT UNSIGNED NULL, expira_em DATETIME NOT NULL, criado_em DATETIME NOT NULL, conferido_em DATETIME NULL, pago_em DATETIME NULL, devolvido_em DATETIME NULL,
                UNIQUE KEY referencia (referencia), KEY usuario (usuario_id, situacao), KEY situacao (situacao, expira_em), KEY pagamento (pagamento_id)) $fim",
            esquema_coluna('usuarios', 'termos', "VARCHAR(10) NOT NULL DEFAULT ''"),
            esquema_coluna('usuarios', 'termos_em', 'DATETIME NULL'),
        ],
        // 1.9.0: lançamentos do Pessoal no Conjunto
        9 => [
            "CREATE TABLE IF NOT EXISTS espelhos (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, de_perfil INT UNSIGNED NOT NULL, para_perfil INT UNSIGNED NOT NULL, usuario_id INT UNSIGNED NOT NULL, ligado TINYINT NOT NULL DEFAULT 1,
                opcoes MEDIUMTEXT NOT NULL, criado_em DATETIME NOT NULL, UNIQUE KEY par (de_perfil, para_perfil), KEY para (para_perfil), KEY usuario (usuario_id)) $fim",
            esquema_coluna('lancamentos', 'so_pessoal', 'TINYINT NOT NULL DEFAULT 0'),
            esquema_coluna('lancamentos', 'espelho_id', 'INT UNSIGNED NULL'),
            esquema_coluna('lancamentos', 'espelho_de', 'INT UNSIGNED NULL'),
            esquema_coluna('lancamentos', 'espelho_serie', 'INT UNSIGNED NULL'),
            esquema_coluna('series', 'so_pessoal', 'TINYINT NOT NULL DEFAULT 0'),
            esquema_coluna('contas', 'espelho_de', 'INT UNSIGNED NULL'),
            esquema_coluna('cartoes', 'espelho_de', 'INT UNSIGNED NULL'),
            function (PDO $pdo): void {
                foreach (["espelho_unico" => 'ADD UNIQUE KEY espelho_unico (perfil_id, espelho_de)', 'espelho' => 'ADD KEY espelho (espelho_id)'] as $k => $cmd)
                    if (!$pdo->query("SHOW INDEX FROM lancamentos WHERE Key_name='$k'")->fetch()) $pdo->exec("ALTER TABLE lancamentos $cmd");
            },
        ],
        // 1.10.0: falhas com código, print e andamento no suporte, versão em cada aparelho
        10 => [
            "CREATE TABLE IF NOT EXISTS falhas (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, assinatura CHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, origem VARCHAR(10) NOT NULL, texto VARCHAR(400) NOT NULL, onde VARCHAR(80) NOT NULL DEFAULT '',
                versao VARCHAR(12) NOT NULL DEFAULT '', vezes INT UNSIGNED NOT NULL DEFAULT 1, primeira DATETIME NOT NULL, ultima DATETIME NOT NULL, corrigida VARCHAR(12) NOT NULL DEFAULT '',
                voltou TINYINT NOT NULL DEFAULT 0, vista TINYINT NOT NULL DEFAULT 0, avisar TINYINT NOT NULL DEFAULT 0, UNIQUE KEY assinatura (assinatura), KEY lista (corrigida, ultima)) $fim",
            "CREATE TABLE IF NOT EXISTS falha_casos (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, falha_id INT UNSIGNED NOT NULL, usuario_id INT UNSIGNED NULL, quando DATETIME NOT NULL, rota VARCHAR(40) NOT NULL DEFAULT '', tela VARCHAR(30) NOT NULL DEFAULT '',
                versao VARCHAR(12) NOT NULL DEFAULT '', modo VARCHAR(4) NOT NULL DEFAULT '', navegador VARCHAR(80) NOT NULL DEFAULT '', KEY falha (falha_id, id), KEY usuario (usuario_id, id), KEY quando (quando)) $fim",
            esquema_coluna('chamados', 'falha_id', 'INT UNSIGNED NULL'),
            esquema_coluna('chamados', 'andamento', 'TINYINT NOT NULL DEFAULT 0'),
            esquema_coluna('chamados', 'corrigido', "VARCHAR(12) NOT NULL DEFAULT ''"),
            esquema_coluna('chamados', 'situacao', 'TEXT NULL'),
            esquema_coluna('chamados', 'avisar', 'TINYINT NOT NULL DEFAULT 0'),
            esquema_coluna('mensagens', 'tipo', 'TINYINT NOT NULL DEFAULT 0'),
            esquema_coluna('mensagens', 'anexo', "VARCHAR(40) NOT NULL DEFAULT ''"),
            esquema_coluna('mensagens', 'largura', 'SMALLINT UNSIGNED NOT NULL DEFAULT 0'),
            esquema_coluna('mensagens', 'altura', 'SMALLINT UNSIGNED NOT NULL DEFAULT 0'),
            esquema_coluna('sessoes', 'versao', "VARCHAR(12) NOT NULL DEFAULT ''"),
            esquema_coluna('sessoes', 'modo', "VARCHAR(4) NOT NULL DEFAULT ''"),
        ],
        // 1.11.0: histórico do saldo das contas, novidades para a outra pessoa e fechamento do mês
        11 => [
            "CREATE TABLE IF NOT EXISTS saldos (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, conta_id INT UNSIGNED NOT NULL, usuario_id INT UNSIGNED NULL, quando DATETIME NOT NULL,
                antes BIGINT NOT NULL, depois BIGINT NOT NULL, origem VARCHAR(8) NOT NULL DEFAULT 'mao', KEY conta (conta_id, quando), KEY perfil (perfil_id, id)) $fim",
            "CREATE TABLE IF NOT EXISTS novidades (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, usuario_id INT UNSIGNED NOT NULL, tipo VARCHAR(10) NOT NULL, chave VARCHAR(40) NOT NULL,
                dados VARCHAR(300) NOT NULL DEFAULT '', quando DATETIME NOT NULL, feito TINYINT NOT NULL DEFAULT 0, UNIQUE KEY chave (perfil_id, tipo, chave), KEY feito (feito, quando)) $fim",
            "CREATE TABLE IF NOT EXISTS fechamentos (
                perfil_id INT UNSIGNED NOT NULL, mes CHAR(7) NOT NULL, usuario_id INT UNSIGNED NOT NULL, quando DATETIME NOT NULL, entrou BIGINT NOT NULL, saiu BIGINT NOT NULL, PRIMARY KEY (perfil_id, mes, usuario_id)) $fim",
        ],
        // 1.12.1: previsto x realizado, pagamento parcial e pendentes ao abrir
        12 => [
            esquema_coluna('lancamentos', 'previsto', 'BIGINT NULL'),
            esquema_coluna('lancamentos', 'valor_antes', 'BIGINT NULL'),
            esquema_coluna('lancamentos', 'parte_de', 'INT UNSIGNED NULL'),
            function (PDO $pdo) {
                if (!$pdo->query("SHOW INDEX FROM lancamentos WHERE Key_name='parte'")->fetch()) $pdo->exec('ALTER TABLE lancamentos ADD KEY parte (parte_de)');
            },
            "CREATE TABLE IF NOT EXISTS pendentes_ocultos (
                usuario_id INT UNSIGNED NOT NULL, chave VARCHAR(24) NOT NULL, ate DATETIME NULL, PRIMARY KEY (usuario_id, chave)) $fim",
        ],
        // 1.12.2: notas com lista de tarefas e entrada só com digital
        13 => [
            // Digital que abre este aparelho. Zero: a digital não é pedida.
            esquema_coluna('sessoes', 'digital', 'INT UNSIGNED NOT NULL DEFAULT 0'),
            "CREATE TABLE IF NOT EXISTS notas (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, titulo VARCHAR(120) NOT NULL DEFAULT '', texto TEXT NOT NULL, cor VARCHAR(7) NOT NULL DEFAULT '', no_resumo TINYINT NOT NULL DEFAULT 0,
                criado_por INT UNSIGNED NOT NULL, criado_em DATETIME NOT NULL, mexido_por INT UNSIGNED NOT NULL, mexido_em DATETIME NOT NULL, apagado_em DATETIME NULL, KEY perfil (perfil_id, apagado_em, mexido_em)) $fim",
            "CREATE TABLE IF NOT EXISTS nota_itens (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, nota_id INT UNSIGNED NOT NULL, texto VARCHAR(200) NOT NULL, feito TINYINT NOT NULL DEFAULT 0, ordem SMALLINT UNSIGNED NOT NULL DEFAULT 0,
                KEY nota (nota_id, ordem), KEY perfil (perfil_id)) $fim",
            esquema_coluna('comprovantes', 'nota_id', 'INT UNSIGNED NULL'),
            function (PDO $pdo) {
                if (!$pdo->query("SHOW INDEX FROM comprovantes WHERE Key_name='nota'")->fetch()) $pdo->exec('ALTER TABLE comprovantes ADD KEY nota (nota_id)');
            },
        ],
        // 1.12.4: consumo de energia. Leituras em Wh, preços em milionésimos de real por kWh, impostos em décimos de milésimo de %.
        14 => [
            "CREATE TABLE IF NOT EXISTS medidores (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, tipo VARCHAR(10) NOT NULL DEFAULT 'energia', nome VARCHAR(40) NOT NULL, empresa VARCHAR(60) NOT NULL DEFAULT '',
                minimo SMALLINT UNSIGNED NOT NULL DEFAULT 30, dia TINYINT UNSIGNED NOT NULL DEFAULT 0, meta BIGINT NULL, meta_tipo VARCHAR(4) NOT NULL DEFAULT 'kwh', bandeiras VARCHAR(1200) NOT NULL DEFAULT '',
                no_resumo TINYINT NOT NULL DEFAULT 1, criado_em DATETIME NOT NULL, KEY perfil (perfil_id, tipo)) $fim",
            "CREATE TABLE IF NOT EXISTS medidor_leituras (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, medidor_id INT UNSIGNED NOT NULL, quando DATETIME NOT NULL, valor BIGINT NOT NULL, troca TINYINT NOT NULL DEFAULT 0,
                obs VARCHAR(80) NOT NULL DEFAULT '', criado_por INT UNSIGNED NOT NULL, criado_em DATETIME NOT NULL, UNIQUE KEY quando (medidor_id, quando), KEY perfil (perfil_id)) $fim",
            "CREATE TABLE IF NOT EXISTS medidor_contas (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, medidor_id INT UNSIGNED NOT NULL, mes CHAR(7) NOT NULL, de DATE NULL, ate DATE NULL, leitura_de BIGINT NULL, leitura_ate BIGINT NULL,
                consumo BIGINT NOT NULL, total BIGINT NULL, ilum BIGINT NULL, bandeira BIGINT NULL, outros BIGINT NULL, vence DATE NULL, proxima DATE NULL, criado_por INT UNSIGNED NOT NULL, criado_em DATETIME NOT NULL,
                UNIQUE KEY mes (medidor_id, mes), KEY perfil (perfil_id)) $fim",
            "CREATE TABLE IF NOT EXISTS medidor_tarifas (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, medidor_id INT UNSIGNED NOT NULL, desde DATE NOT NULL, modo VARCHAR(6) NOT NULL DEFAULT 'cheio', preco INT UNSIGNED NOT NULL,
                tusd INT UNSIGNED NOT NULL DEFAULT 0, te INT UNSIGNED NOT NULL DEFAULT 0, icms INT UNSIGNED NOT NULL DEFAULT 0, pis INT UNSIGNED NOT NULL DEFAULT 0, cofins INT UNSIGNED NOT NULL DEFAULT 0,
                ilum_modo VARCHAR(6) NOT NULL DEFAULT 'fixo', ilum BIGINT NOT NULL DEFAULT 0, faixas VARCHAR(800) NOT NULL DEFAULT '', amarela INT UNSIGNED NOT NULL, vermelha1 INT UNSIGNED NOT NULL, vermelha2 INT UNSIGNED NOT NULL,
                UNIQUE KEY desde (medidor_id, desde), KEY perfil (perfil_id)) $fim",
        ],
        // 1.12.5: iluminação pública que acompanha o consumo. Acerta a tarifa que saiu de um talão quando os talões já mostram isso.
        15 => [
            function (PDO $pdo): void {
                $ts = $pdo->query("SELECT t.id, t.medidor_id, c.mes FROM medidor_tarifas t JOIN medidor_contas c ON c.medidor_id = t.medidor_id AND c.ilum = t.ilum AND t.desde = DATE_ADD(c.de, INTERVAL 1 DAY) WHERE t.modo = 'cheio' AND t.ilum_modo = 'fixo' AND t.ilum > 0")->fetchAll(PDO::FETCH_ASSOC);
                foreach ($ts as $t) {
                    $q = $pdo->prepare('SELECT mes, consumo, ilum FROM medidor_contas WHERE medidor_id = ? AND mes <= ?');
                    $q->execute([$t['medidor_id'], $t['mes']]);
                    if ($k = luz_ilum_kwh($q->fetchAll(PDO::FETCH_ASSOC))) $pdo->prepare("UPDATE medidor_tarifas SET ilum_modo = 'kwh', ilum = ? WHERE id = ?")->execute([$k, $t['id']]);
                }
            },
        ],
        // 1.12.6: combustível, e talão ou abastecimento ligado a um lançamento. Litros em ml, preço do litro em milésimos de real.
        16 => [
            esquema_coluna('medidor_contas', 'lancamento_id', 'INT UNSIGNED NULL'),
            function (PDO $pdo): void {
                if (!$pdo->query("SHOW INDEX FROM medidor_contas WHERE Key_name='lancamento'")->fetch()) $pdo->exec('ALTER TABLE medidor_contas ADD KEY lancamento (lancamento_id)');
            },
            "CREATE TABLE IF NOT EXISTS veiculos (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, nome VARCHAR(40) NOT NULL, tipo VARCHAR(6) NOT NULL DEFAULT 'carro', usa VARCHAR(9) NOT NULL DEFAULT 'flex', tanque INT UNSIGNED NULL,
                no_resumo TINYINT NOT NULL DEFAULT 1, criado_em DATETIME NOT NULL, KEY perfil (perfil_id)) $fim",
            "CREATE TABLE IF NOT EXISTS abastecimentos (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY, perfil_id INT UNSIGNED NOT NULL, veiculo_id INT UNSIGNED NOT NULL, data DATE NOT NULL, km INT UNSIGNED NULL, litros INT UNSIGNED NOT NULL DEFAULT 0, total BIGINT NOT NULL DEFAULT 0,
                preco INT UNSIGNED NOT NULL DEFAULT 0, combustivel VARCHAR(9) NOT NULL DEFAULT '', cheio TINYINT NOT NULL DEFAULT 0, pulou TINYINT NOT NULL DEFAULT 0, posto VARCHAR(60) NOT NULL DEFAULT '', obs VARCHAR(80) NOT NULL DEFAULT '',
                lancamento_id INT UNSIGNED NULL, criado_por INT UNSIGNED NOT NULL, criado_em DATETIME NOT NULL, KEY veiculo (veiculo_id, data), KEY perfil (perfil_id), KEY lancamento (lancamento_id)) $fim",
        ],
    ];
}

function esquema_versao(PDO $pdo): int
{
    $pdo->exec('CREATE TABLE IF NOT EXISTS sistema (chave VARCHAR(40) PRIMARY KEY, valor MEDIUMTEXT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
    return (int)$pdo->query("SELECT valor FROM sistema WHERE chave='esquema'")->fetchColumn();
}

/** O banco está atrás do código? Acontece quando os arquivos são trocados à mão. */
function esquema_pendente(PDO $pdo): bool { return esquema_versao($pdo) < max(array_keys(esquema_passos())); }

/** Aplica o que falta. Devolve quantos passos rodou. */
function esquema_migrar(PDO $pdo): int
{
    $atual = esquema_versao($pdo);
    $n = 0;
    foreach (esquema_passos() as $num => $passo) {
        if ($num <= $atual) continue;
        foreach ($passo as $cmd) is_callable($cmd) ? $cmd($pdo) : $pdo->exec($cmd);
        $pdo->prepare("REPLACE INTO sistema (chave, valor) VALUES ('esquema', ?)")->execute([(string)$num]);
        $n++;
    }
    return $n;
}
