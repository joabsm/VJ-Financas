<?php
declare(strict_types=1);
/* Conversas entre quem usa e quem administra. */
const ASSUNTOS = ['Dúvida', 'Problema', 'Assinatura', 'Sugestão'];
const PRINT_MAX = 2_500_000;
const PRINTS_POR = 15;
const PRINT_DIAS = 90;
const ANDAMENTO = [0 => 'Aberta', 1 => 'Em análise', 2 => 'Resolvida'];

/** tipo 1 é linha de andamento: "Em análise", "Corrigido na versão 1.10.0". */
function mensagens_de(int $chamado): array { return linhas("SELECT id, suporte, tipo, texto, IF(anexo='', 0, 1) print, largura, altura, criado_em FROM (SELECT * FROM mensagens WHERE chamado_id=? ORDER BY id DESC LIMIT 200) m ORDER BY id", [$chamado]); }
function texto_msg(array $d, bool $vazio = false): string
{
    $t = trim((string)preg_replace('/[\x00-\x08\x0B-\x1F\x7F]/u', '', str_replace("\r", '', is_string($d['texto'] ?? null) ? $d['texto'] : '')));
    if ($t === '' && !$vazio) throw new Aviso('Escreva a mensagem.', 'texto');
    if (mb_strlen($t) > 2000) throw new Aviso('Mensagem longa demais.', 'texto');
    return $t;
}
const ULTIMA_MSG = "(SELECT IF(m.texto='', 'Print', m.texto) FROM mensagens m WHERE m.chamado_id=c.id ORDER BY m.id DESC LIMIT 1) ultima";
function r_suporte(array $d, array $u): array
{
    return ['contato' => regras()['contato'], 'chamados' => linhas('SELECT c.id, c.assunto, c.resolvido, c.andamento, c.novo_pessoa novo, c.mexido_em, ' . ULTIMA_MSG . '
        FROM chamados c WHERE c.usuario_id=? ORDER BY c.mexido_em DESC, c.id DESC LIMIT 60', [$u['id']])];
}
function chamado_meu(array $d, array $u): array { return linha('SELECT * FROM chamados WHERE id=? AND usuario_id=?', [numero($d, 'id'), $u['id']]) ?? throw new Aviso('Conversa não encontrada.'); }
function r_suporte_ver(array $d, array $u): array
{
    $c = chamado_meu($d, $u);
    if ($c['novo_pessoa']) alterar('chamados', ['novo_pessoa' => 0], 'id=?', [$c['id']]);
    return ['id' => $c['id'], 'assunto' => $c['assunto'], 'resolvido' => $c['resolvido'], 'andamento' => $c['resolvido'] ? 2 : $c['andamento'], 'mensagens' => mensagens_de($c['id'])];
}
/** O que ajuda a entender o problema, sem nada das finanças. O caso vem do que o servidor já tinha anotado. */
function chamado_situacao(array $u, ?array $caso): string
{
    $app = pedido_app();
    $s = $caso ? caso_ver($caso) + ['codigo' => falha_codigo((int)$caso['falha_id'])]
        : ['quando' => agora(), 'tela' => in_array($app['tela'], ['', 'suporte'], true) ? '' : tela_nome($app['tela']), 'acao' => '', 'versao' => $app['versao'] ?: versao_info()['versao'], 'instalado' => $app['modo'] === 'app', 'navegador' => navegador_nome()];
    return (string)json_encode($s + ['avisos' => (bool)um('SELECT 1 FROM avisos WHERE sessao_id=? LIMIT 1', [sessao_id()])], JSON_UNESCAPED_UNICODE);
}
function r_suporte_enviar(array $d, array $u): array
{
    freio('suporte|' . $u['id'], 30, 60);
    // Só vale o código de uma falha que aconteceu com esta pessoa.
    $caso = ($f = falha_numero($d['falha'] ?? '')) ? linha('SELECT * FROM falha_casos WHERE falha_id=? AND usuario_id=? AND quando > ? ORDER BY id DESC LIMIT 1', [$f, $u['id'], date('Y-m-d H:i:s', time() - 7 * 86400)]) : null;
    $print = print_ler($d);
    $t = texto_msg($d, $caso !== null || $print !== null);
    $id = transacao(function () use ($d, $u, $t, $caso, $print) {
        $c = null;
        if (numero($d, 'id')) $c = chamado_meu($d, $u);
        // A mesma falha de novo continua na conversa que já está aberta.
        elseif ($caso) $c = linha('SELECT * FROM chamados WHERE usuario_id=? AND falha_id=? AND resolvido=0 ORDER BY id DESC LIMIT 1', [$u['id'], $caso['falha_id']]);
        if ($c) {
            $id = $c['id'];
            alterar('chamados', ['resolvido' => 0, 'andamento' => $c['resolvido'] ? 0 : $c['andamento'], 'novo_painel' => 1, 'avisar' => $c['novo_painel'] ? $c['avisar'] : $c['avisar'] | 1, 'mexido_em' => agora()] + ($caso ? ['situacao' => chamado_situacao($u, $caso)] : []), 'id=?', [$id]);
        } else {
            if ((int)um('SELECT COUNT(*) FROM chamados WHERE usuario_id=? AND resolvido=0', [$u['id']]) >= 5) throw new Aviso('Você já tem 5 conversas abertas.');
            $a = (string)($d['assunto'] ?? '');
            $id = inserir('chamados', ['usuario_id' => $u['id'], 'assunto' => $caso ? 'Problema' : (in_array($a, ASSUNTOS, true) ? $a : ASSUNTOS[0]), 'versao' => pedido_app()['versao'] ?: versao_info()['versao'], 'aparelho' => aparelho_nome(),
                'falha_id' => $caso['falha_id'] ?? null, 'situacao' => chamado_situacao($u, $caso), 'avisar' => 1, 'novo_painel' => 1, 'criado_em' => agora(), 'mexido_em' => agora()]);
        }
        if ($caso) inserir('mensagens', ['chamado_id' => $id, 'tipo' => 1, 'texto' => falha_codigo((int)$caso['falha_id']) . ', ' . tela_nome($caso['tela']) . ', ' . substr($caso['quando'], 11, 5), 'criado_em' => agora()]);
        if ($t !== '' || $print) mensagem_gravar((int)$id, 0, $t, $print);
        return $id;
    });
    freio_marcar('suporte|' . $u['id']);
    return r_suporte_ver(['id' => $id], $u);
}

/* ---------- print ---------- */
function suporte_pasta(int $chamado): string { return DADOS . "/suporte/$chamado"; }
/** Redesenha a imagem antes de guardar: some com localização e qualquer coisa escondida. */
function print_ler(array $d): ?string
{
    $b = $d['print'] ?? null;
    if (!is_string($b) || $b === '') return null;
    $bin = strlen($b) <= PRINT_MAX * 1.4 ? base64_decode($b, true) : false;
    if (!$bin || strlen($bin) > PRINT_MAX) throw new Aviso('Imagem grande demais.');
    return comprovante_imagem($bin)[0];
}
function mensagem_gravar(int $chamado, int $suporte, string $texto, ?string $print): void
{
    $m = ['chamado_id' => $chamado, 'suporte' => $suporte, 'texto' => $texto, 'criado_em' => agora()];
    if ($print) {
        if ((int)um("SELECT COUNT(*) FROM mensagens WHERE chamado_id=? AND anexo<>''", [$chamado]) >= PRINTS_POR) throw new Aviso('Esta conversa já tem ' . PRINTS_POR . ' prints.');
        $pasta = suporte_pasta($chamado);
        if (!is_dir($pasta) && !@mkdir($pasta, 0755, true) && !is_dir($pasta)) throw new Aviso('Não consegui guardar o print.');
        $arq = bin2hex(random_bytes(16)) . '.bin';
        if (@file_put_contents("$pasta/$arq", $print, LOCK_EX) !== strlen($print)) { @unlink("$pasta/$arq"); throw new Aviso('Não consegui guardar o print.'); }
        $i = getimagesizefromstring($print);
        $m += ['anexo' => $arq, 'largura' => $i[0], 'altura' => $i[1]];
    }
    inserir('mensagens', $m);
}
function print_abrir(?array $m): array
{
    $a = $m && $m['anexo'] !== '' ? suporte_pasta((int)$m['chamado_id']) . '/' . basename($m['anexo']) : '';
    if ($a === '' || !is_file($a)) throw new Aviso('Este print não está mais guardado.');
    return ['img' => base64_encode((string)file_get_contents($a))];
}
function r_suporte_print(array $d, array $u): array { return print_abrir(linha('SELECT m.* FROM mensagens m JOIN chamados c ON c.id=m.chamado_id WHERE m.id=? AND c.usuario_id=?', [numero($d, 'id'), $u['id']])); }
function suporte_sumir(int $chamado): void
{
    foreach (glob(suporte_pasta($chamado) . '/*.bin') ?: [] as $a) @unlink($a);
    @rmdir(suporte_pasta($chamado));
}
/** Print de conversa resolvida e registro de falha saem depois de 90 dias. */
function suporte_faxina(): void
{
    falhas_faxina();
    foreach (linhas("SELECT DISTINCT c.id FROM chamados c JOIN mensagens m ON m.chamado_id=c.id AND m.anexo<>'' WHERE c.resolvido=1 AND c.mexido_em < ? LIMIT 20", [date('Y-m-d H:i:s', time() - PRINT_DIAS * 86400)]) as $c) {
        q("UPDATE mensagens SET texto=IF(texto='', 'Print', texto), anexo='', largura=0, altura=0 WHERE chamado_id=? AND anexo<>''", [$c['id']]);
        suporte_sumir((int)$c['id']);
    }
}

/* ---------- andamento ---------- */
/** Uma linha de andamento por vez: mudar de ideia em seguida troca a anterior em vez de empilhar. */
function chamado_evento(int $id, string $texto): void
{
    $m = linha('SELECT * FROM mensagens WHERE chamado_id=? ORDER BY id DESC LIMIT 1', [$id]);
    if ($m && $m['tipo'] && $m['suporte'] && strtotime($m['criado_em']) > time() - 300) alterar('mensagens', ['texto' => $texto, 'criado_em' => agora()], 'id=?', [$m['id']]);
    else inserir('mensagens', ['chamado_id' => $id, 'suporte' => 1, 'tipo' => 1, 'texto' => $texto, 'criado_em' => agora()]);
}
function chamado_corrigido(int $id, string $versao): void
{
    chamado_evento($id, "Corrigido na versão $versao");
    q('UPDATE chamados SET resolvido=1, andamento=0, corrigido=?, novo_painel=0, avisar=2, novo_pessoa=1, mexido_em=? WHERE id=?', [$versao, agora(), $id]);
}

/* ---------- notificações dos dois lados ---------- */
/** O que quem administra quer receber. */
function painel_avisos(): array { return (json_decode((string)ajuste('painel_avisos'), true) ?: []) + ['mensagens' => true, 'falhas' => true]; }
function painel_avisar(array $msg): int
{
    $n = 0;
    foreach (linhas("SELECT id FROM usuarios WHERE admin=1 AND situacao='ativo'") as $a) $n += count(aviso_mandar((int)$a['id'], $msg, 86400));
    return $n;
}
/** Entrega o que ficou marcado. Roda depois do envio, em segundo plano: mandar mensagem não espera por isto. */
function suporte_avisar(): array
{
    if (!function_exists('curl_exec')) return [];
    $op = painel_avisos();
    $n = 0;
    foreach (linhas('SELECT c.id, c.avisar, c.usuario_id, c.novo_painel, c.novo_pessoa, c.assunto, u.nome FROM chamados c JOIN usuarios u ON u.id=c.usuario_id WHERE c.avisar>0 ORDER BY c.mexido_em LIMIT 8') as $c) {
        // Quem zera a marca é quem envia: dois pedidos juntos não mandam duas vezes.
        if (q('UPDATE chamados SET avisar=0 WHERE id=? AND avisar=?', [$c['id'], $c['avisar']])->rowCount() !== 1) continue;
        if ($c['avisar'] & 1 && $c['novo_painel'] && $op['mensagens']) $n += painel_avisar(['titulo' => explode(' ', $c['nome'])[0] . ' chamou o suporte', 'texto' => $c['assunto'], 'tag' => "vj-chamado-$c[id]", 'ir' => "painel/#/suporte/$c[id]"]);
        if ($c['avisar'] & 2 && $c['novo_pessoa']) {
            $m = linha('SELECT tipo, texto FROM mensagens WHERE chamado_id=? AND suporte=1 ORDER BY id DESC LIMIT 1', [$c['id']]);
            $n += count(aviso_mandar((int)$c['usuario_id'], ['titulo' => $m && $m['tipo'] ? $m['texto'] : 'O suporte respondeu', 'texto' => $c['assunto'], 'tag' => "vj-suporte-$c[id]", 'ir' => "index.php#/suporte/$c[id]"], 3 * 86400));
        }
    }
    // Falha nova: no máximo um aviso a cada meia hora, e nenhum de madrugada.
    $h = (int)date('G');
    if ($op['falhas'] && $h >= 7 && $h < 23 && (string)ajuste('falhas_avisado') < date('Y-m-d H:i:s', time() - 1800) && $l = linhas("SELECT id, voltou FROM falhas WHERE avisar=1 AND corrigida='' ORDER BY id LIMIT 50")) {
        ajuste('falhas_avisado', agora());
        q("UPDATE falhas SET avisar=0 WHERE avisar=1 AND id<=?", [end($l)['id']]);
        $um = count($l) === 1 ? falha_ver(falha_ler(['id' => $l[0]['id']])) : null;
        $n += painel_avisar(['titulo' => $um ? "Falha $um[codigo]" . ($um['voltou'] ? ' voltou' : '') : count($l) . ' falhas novas', 'texto' => $um ? ($um['acao'] ?: $um['tela']) : 'VJ Finanças', 'tag' => 'vj-falhas', 'ir' => 'painel/#/falhas' . ($um ? "/$um[id]" : '')]);
    }
    return ['enviados' => $n];
}
function r_avisos_suporte(array $d, array $u): array { suporte_avisar(); return []; }

/* ---------- administração ---------- */
function p_suporte(array $d, array $u): array
{
    $r = !empty($d['resolvidos']) ? 1 : 0;
    return ['fila' => painel_fila(), 'falhas' => (int)um("SELECT COUNT(*) FROM falhas WHERE corrigida=''"), 'chamados' => linhas('SELECT c.id, c.assunto, c.resolvido, c.andamento, c.novo_painel novo, c.mexido_em, c.falha_id, u.nome, u.cor, ' . ULTIMA_MSG . '
        FROM chamados c JOIN usuarios u ON u.id=c.usuario_id WHERE c.resolvido=? ORDER BY c.novo_painel DESC, c.mexido_em DESC, c.id DESC LIMIT 100', [$r])];
}
function chamado_ler(array $d): array { return linha('SELECT c.*, u.nome, u.cor, u.email FROM chamados c JOIN usuarios u ON u.id=c.usuario_id WHERE c.id=?', [numero($d, 'id')]) ?? throw new Aviso('Conversa não encontrada.', tipo: 'sumiu'); }
function p_suporte_ver(array $d, array $u): array
{
    $c = chamado_ler($d);
    if ($c['novo_painel']) alterar('chamados', ['novo_painel' => 0, 'avisar' => $c['avisar'] & ~1], 'id=?', [$c['id']]);
    return ['chamado' => array_intersect_key($c, array_flip(['id', 'usuario_id', 'assunto', 'versao', 'aparelho', 'resolvido', 'nome', 'cor', 'email', 'falha_id', 'corrigido'])) + ['andamento' => $c['resolvido'] ? 2 : $c['andamento'], 'situacao' => json_decode((string)$c['situacao'], true), 'codigo' => $c['falha_id'] ? falha_codigo((int)$c['falha_id']) : ''],
        'mensagens' => mensagens_de($c['id']), 'fila' => painel_fila()];
}
function p_suporte_responder(array $d, array $u): array
{
    $c = chamado_ler($d);
    $print = print_ler($d);
    $t = texto_msg($d, $print !== null);
    transacao(function () use ($c, $t, $print) {
        mensagem_gravar((int)$c['id'], 1, $t, $print);
        alterar('chamados', ['novo_pessoa' => 1, 'avisar' => $c['novo_pessoa'] ? $c['avisar'] : 2, 'novo_painel' => 0, 'resolvido' => 0, 'mexido_em' => agora()], 'id=?', [$c['id']]);
    });
    return p_suporte_ver($d, $u);
}
function p_suporte_print(array $d, array $u): array { return print_abrir(linha('SELECT * FROM mensagens WHERE id=?', [numero($d, 'id')])); }
function p_suporte_andamento(array $d, array $u): array
{
    $c = chamado_ler($d);
    $n = numero($d, 'andamento');
    if (!isset(ANDAMENTO[$n])) throw new Aviso('Andamento inválido.');
    if ($n !== ($c['resolvido'] ? 2 : $c['andamento'])) transacao(function () use ($c, $n) {
        chamado_evento((int)$c['id'], $n ? ANDAMENTO[$n] : 'Reaberta');
        // "Em análise" aparece no aplicativo, mas não toca o celular da pessoa.
        alterar('chamados', ['resolvido' => (int)($n === 2), 'andamento' => $n === 1 ? 1 : 0, 'novo_painel' => 0, 'novo_pessoa' => $n === 2 ? 1 : $c['novo_pessoa'], 'avisar' => $n === 2 ? 2 : $c['avisar'] & 2, 'mexido_em' => agora()], 'id=?', [$c['id']]);
    });
    return p_suporte_ver($d, $u);
}
const RESPOSTAS = ['Recebi sua mensagem e já estou olhando.', 'Consegue mandar um print da tela?', 'Feche o aplicativo, abra de novo e me diga se voltou a funcionar.', 'Já foi corrigido. Feche e abra o aplicativo para receber a versão nova.', 'Ficou tudo certo?'];
/** Respostas prontas: ler ou trocar a lista inteira. */
function p_suporte_respostas(array $d, array $u): array
{
    if (is_array($d['lista'] ?? null)) {
        $l = [];
        foreach (array_slice($d['lista'], 0, 20) as $t) if (is_string($t) && ($t = texto_msg(['texto' => $t], true)) !== '') $l[] = mb_substr($t, 0, 600);
        ajuste('respostas', (string)json_encode($l, JSON_UNESCAPED_UNICODE));
    }
    $g = json_decode((string)ajuste('respostas'), true);
    return ['lista' => is_array($g) ? $g : RESPOSTAS];
}
function p_avisos_suporte(array $d, array $u): array { suporte_avisar(); return []; }
function p_avisos_opcoes(array $d, array $u): array
{
    if (isset($d['mensagens'], $d['falhas'])) ajuste('painel_avisos', (string)json_encode(['mensagens' => (bool)$d['mensagens'], 'falhas' => (bool)$d['falhas']]));
    return painel_avisos() + ['aparelhos' => (int)um('SELECT COUNT(*) FROM avisos a JOIN sessoes s ON s.id=a.sessao_id AND s.expira_em > ? WHERE a.usuario_id=?', [agora(), $u['id']])];
}
function p_avisos_testar(array $d, array $u): array { return ['enviados' => count(aviso_mandar((int)$u['id'], ['titulo' => 'Administração', 'texto' => 'As notificações chegam aqui', 'tag' => 'vj-teste', 'ir' => 'painel/'], 600))]; }
