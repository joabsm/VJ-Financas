<?php
declare(strict_types=1);
/*
 * Termos de uso e privacidade. Páginas abertas a qualquer pessoa, em linguagem simples.
 * Mudou o conteúdo de um jeito que afeta quem usa? Troque TERMOS (até 10 letras) e a data: o aplicativo pede um novo aceite.
 */
const TERMOS = '26-12-30';
const TERMOS_DATA = '2026-12-30';

function termos_exigir(array $d): void { if (empty($d['aceite'])) throw new Aviso('Aceite os termos para continuar.', 'aceite'); }
function r_termos_aceitar(array $d, array $u): array
{
    alterar('usuarios', ['termos' => TERMOS, 'termos_em' => agora()], 'id=?', [$u['id']]);
    return [];
}

/** Cada parte: [título, parágrafos]. Parágrafo em lista vira tópicos. */
function legal_termos(): array
{
    return [
        ['O que é o VJ Finanças', ['O VJ Finanças é um sistema para organizar as contas de uma pessoa ou de duas pessoas juntas. Você registra receitas, despesas, contas e cartões, e o sistema soma e organiza.',
            'O VJ Finanças não é banco. Ele não acessa sua conta bancária, não movimenta seu dinheiro e não dá conselho de investimento. Os números mostrados dependem do que você lança ou importa.']],
        ['Sua conta', ['Para criar uma conta é preciso ter 18 anos ou mais e informar dados verdadeiros. A conta é pessoal.', 'Guarde bem sua senha, seu PIN e seu código de recuperação. Se achar que alguém entrou na sua conta, troque a senha e desconecte os aparelhos em Ajustes, Segurança.']],
        ['Perfil Conjunto', ['Ao se vincular com outra pessoa, vocês passam a dividir um perfil Conjunto. As duas veem e alteram tudo o que está nele. O perfil Pessoal de cada uma continua só dela.',
            'Se quiser, você pode ligar em Ajustes, Pessoal no Conjunto, o envio dos seus lançamentos. O que você escolher ali (lançamentos, contas, cartões e saldo) passa a aparecer no Conjunto para as duas. O envio começa desligado, só você liga o seu, e dá para desligar e retirar o que foi enviado.',
            'O Conjunto só começa do zero com um código de cada pessoa. Passar o seu código é concordar com isso.', 'Quando o vínculo acaba, o perfil Conjunto fica com quem fez o convite, e o que a outra pessoa enviou do Pessoal dela é retirado. Se essa pessoa apagar a conta, ele fica com a outra.']],
        ['Assinatura e pagamento', ['O uso pode ser gratuito ou por assinatura. Quando há cobrança, o preço e o período de cada plano aparecem antes de você pagar.',
            'O pagamento é por Pix. Não existe débito nem renovação automática: cada período é pago por você, se quiser continuar. Pagar antes do vencimento soma os dias.',
            'Uma assinatura vale para você e para a pessoa vinculada a você.', 'Se a assinatura vencer, há alguns dias de tolerância. Depois disso a conta fica só para leitura: você continua vendo e exportando tudo, mas não consegue lançar nem alterar. Nada é apagado por falta de pagamento.',
            'Mudança de preço só vale para o próximo período que você pagar.']],
        ['Desistência e devolução', ['Você pode desistir em até 7 dias depois do pagamento, sem dar motivo, e receber o valor inteiro de volta, como garante o artigo 49 do Código de Defesa do Consumidor. Peça pelo suporte.', 'A devolução é feita para a mesma conta de onde saiu o Pix.']],
        ['Uso correto', ['Não é permitido:', ['tentar entrar na conta de outra pessoa ou na administração', 'usar o sistema para fraude ou qualquer atividade ilegal', 'enviar arquivos com vírus ou sobrecarregar o serviço de propósito'], 'Uma conta que fizer isso pode ser suspensa. Quem tiver a conta suspensa pode falar com o suporte.']],
        ['Funcionamento', ['O sistema pode ficar fora do ar por manutenção ou por falha da hospedagem. Exporte seus relatórios de vez em quando para ter uma cópia sua.',
            'Os lembretes de vencimento são uma ajuda. Eles dependem do seu aparelho, do navegador e da internet, e podem atrasar ou não chegar. Confira sempre as datas das suas contas.']],
        ['Começar do zero e fim do uso', ['Em Ajustes, Começar do zero, você apaga tudo o que lançou e cadastrou e continua com a mesma conta. É na hora e não tem volta.', 'Você pode apagar sua conta quando quiser, em Ajustes, Seus dados. A exclusão é na hora e não tem volta.', 'Se o serviço for encerrado, você será avisado com pelo menos 30 dias de antecedência para exportar seus dados, e receberá de volta o valor do período pago e não usado.']],
        ['Mudanças nestes termos', ['Quando estes termos mudarem de um jeito que afete você, o aplicativo mostra a nova versão e pede seu aceite.']],
        ['Lei e direitos', ['Valem as leis do Brasil. Nada aqui tira direitos que a lei garante a você, e qualquer discussão pode ser levada à Justiça da cidade onde você mora.']],
    ];
}
function legal_privacidade(): array
{
    return [
        ['Em resumo', [['Seus dados servem só para o VJ Finanças funcionar para você.', 'Não há propaganda, rastreador nem venda de dados.', 'O painel de administração não mostra seus lançamentos, contas nem saldos.', 'Você pode apagar tudo quando quiser, dentro do aplicativo.']]],
        ['O que é guardado', [[
            'Conta: nome, e-mail, foto (se você colocar) e senha. A senha e o PIN ficam embaralhados de um jeito que ninguém consegue ler.',
            'Finanças: contas, cartões, lançamentos, orçamentos, objetivos, extratos importados, notas, comprovantes e outros arquivos que você enviar.',
            'Consumo: as leituras do relógio, os talões, as tarifas, os veículos, a quilometragem e os abastecimentos que você registrar. Servem só para mostrar o seu consumo a você e, no perfil Conjunto, à pessoa vinculada.',
            'Acesso: nome do aparelho e do navegador, versão do aplicativo e a data do último uso, para você ver e desconectar em Segurança.',
            'Digital: só uma chave criada pelo seu aparelho. Sua impressão digital nunca sai dele.',
            'Notificações: o endereço de aviso do seu aparelho, se você permitir.',
            'Suporte: as conversas que você abrir e os prints que enviar. Você pode cobrir partes do print antes, e o que foi coberto não sai do aparelho.',
            'Falhas: quando algo dá errado, a mensagem técnica do erro, a tela, a ação, a hora, a versão, o aparelho e o navegador. Valores, e-mails e textos digitados são retirados da mensagem antes de guardar.',
            'Assinatura: plano, valor, data e número de cada pagamento.',
        ], 'O VJ Finanças não pede e não guarda senha de banco nem número completo de cartão.']],
        ['Para que serve', ['Os dados são usados para fazer o serviço que você contratou, proteger as contas contra invasão, atender no suporte e cumprir a lei. As notificações dependem da sua permissão, que pode ser retirada quando quiser.']],
        ['Quem mais recebe', [[
            'A pessoa vinculada a você vê seu nome, sua foto e tudo o que está no perfil Conjunto. O seu perfil Pessoal, não, a menos que você ligue o envio dos seus lançamentos para o Conjunto: aí ela vê o que você escolheu enviar.',
            'A hospedagem (InfinityFree) guarda o sistema e o banco de dados, e pode fazer isso fora do Brasil.',
            'O Mercado Pago recebe seu nome, seu e-mail e o valor quando você gera um Pix, e segue a política dele.',
            'Google, Apple, Mozilla ou Microsoft, conforme o seu navegador, entregam as notificações. O texto vai cifrado até o seu aparelho.',
        ], 'Fora isso, dados só são entregues por ordem da Justiça.']],
        ['Quem administra', ['Quem administra vê seu nome, e-mail, data de cadastro, aparelhos com a versão do aplicativo e o último uso, falhas que aconteceram com você, assinatura, pagamentos e conversas de suporte com os prints.', 'Quem cuida da hospedagem tem acesso técnico ao banco de dados, usado só para manter e recuperar o sistema. As cópias de segurança servem para o mesmo fim.']],
        ['No seu aparelho', ['Um cookie mantém você conectado, e a hospedagem usa outro para barrar robôs. O navegador guarda preferências, como o tema e o e-mail de entrada.', 'Com os lembretes ligados, o aparelho guarda nome, data e valor das contas a vencer. Isso é apagado quando você desliga os lembretes ou sai da conta.']],
        ['Por quanto tempo', [[
            'Seus dados ficam enquanto a conta existir.',
            'Ao começar do zero, tudo o que você lançou e cadastrou no perfil escolhido sai na hora.',
            'Ao apagar a conta, tudo o que é seu sai na hora. O perfil Conjunto continua com a outra pessoa, sem o que você enviou do seu Pessoal.',
            'Registros de falha e prints de conversas resolvidas saem depois de 90 dias.',
            'Cópias de segurança guardadas no servidor são apagadas em até 60 dias.',
            'De pagamentos feitos ficam o valor, a data e o número, sem seu nome nem e-mail.',
            'O registro de segurança da administração pode citar seu e-mail se alguma ação foi feita na sua conta, como liberar o acesso.',
        ]]],
        ['Seus direitos', ['A Lei Geral de Proteção de Dados garante a você:', ['confirmar se há dados seus e ver quais são', 'corrigir o que estiver errado, em Ajustes', 'levar uma cópia, em Relatórios (PDF ou Excel)', 'apagar a conta e os dados, em Ajustes, Seus dados', 'saber com quem os dados são compartilhados', 'retirar uma permissão que você deu'],
            'Se precisar de ajuda com isso, fale pelos contatos no fim da página. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).']],
        ['Segurança', ['A conexão é cifrada, cada pessoa só alcança os próprios perfis e a administração exige senha e código do celular. Se acontecer um vazamento que possa prejudicar você, você será avisado.']],
        ['Menores de idade', ['O VJ Finanças é para maiores de 18 anos.']],
        ['Mudanças', ['Quando esta página mudar de um jeito que afete você, o aplicativo mostra a nova versão e pede seu aceite.']],
    ];
}
function documento_texto(string $n): string
{
    return strlen($n) === 11 ? 'CPF ' . preg_replace('/(\d{3})(\d{3})(\d{3})(\d{2})/', '$1.$2.$3-$4', $n) : (strlen($n) === 14 ? 'CNPJ ' . preg_replace('/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/', '$1.$2.$3/$4-$5', $n) : '');
}
function legal_pagina(string $qual): void
{
    if (!config()) { header('Location: instalar.php'); return; }
    $e = fn(string $s) => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    try { $r = regras(); } catch (Throwable) { $r = REGRAS; }
    $partes = $qual === 'termos' ? legal_termos() : legal_privacidade();
    $titulo = $qual === 'termos' ? 'Termos de uso' : 'Privacidade';
    $v = $e(versao_info()['versao']);
    $nonce = sorteio(12);
    header("Content-Security-Policy: default-src 'none'; script-src 'nonce-$nonce'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    header('Content-Type: text/html; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
    header('Cache-Control: no-cache');
    $corpo = '';
    foreach ($partes as [$t, $ps]) {
        $corpo .= '<section><h2>' . $e($t) . '</h2>';
        foreach ($ps as $p) $corpo .= is_array($p) ? '<ul>' . implode('', array_map(fn($x) => '<li>' . $e($x) . '</li>', $p)) . '</ul>' : '<p>' . $e($p) . '</p>';
        $corpo .= '</section>';
    }
    $quem = array_filter([$r['responsavel'] ?: 'Administração do VJ Finanças', documento_texto($r['documento']), $r['endereco']]);
    $zap = $r['contato'] !== '' ? '<a href="https://wa.me/' . $e($r['contato']) . '" rel="noopener">WhatsApp ' . $e(preg_replace('/^55(\d{2})(\d{4,5})(\d{4})$/', '($1) $2-$3', $r['contato'])) . '</a>' : '';
    $mail = $r['email_contato'] !== '' ? '<a href="mailto:' . $e($r['email_contato']) . '">' . $e($r['email_contato']) . '</a>' : '';
    $corpo .= '<section><h2>Quem responde e contato</h2><p>' . implode('<br>', array_map($e, $quem)) . '</p><p>' . implode('<br>', array_filter([$mail, $zap, 'Pelo aplicativo, em Suporte.'])) . '</p></section>';
    ?><!DOCTYPE html>
<html lang="pt-BR" data-tema="auto">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title><?= $titulo ?> - VJ Finanças</title>
<meta name="robots" content="noindex">
<meta name="theme-color" content="#021346">
<link rel="icon" href="assets/img/favicon-32.png">
<script nonce="<?= $nonce ?>">(function(h){var t='auto';try{t=localStorage.vjTema||t}catch(e){}h.dataset.modo=t==='escuro'||(t==='auto'&&matchMedia('(prefers-color-scheme:dark)').matches)?'escuro':'claro'})(document.documentElement)</script>
<link rel="stylesheet" href="assets/css/vj.css?v=<?= $v ?>">
</head>
<body class="legal">
<header><div><a class="volta" href="index.php"><svg class="ic" aria-hidden="true"><use href="assets/img/icones.svg?v=<?= $v ?>#caret-left"/></svg>VJ Finanças</a>
<h1><?= $titulo ?></h1><p>Desde <?= $e(implode('/', array_reverse(explode('-', TERMOS_DATA)))) ?></p>
<nav><a href="termos.php"<?= $qual === 'termos' ? ' aria-current="page"' : '' ?>>Termos de uso</a><a href="privacidade.php"<?= $qual === 'privacidade' ? ' aria-current="page"' : '' ?>>Privacidade</a></nav></div></header>
<main><?= $corpo ?></main>
</body>
</html>
<?php
}
