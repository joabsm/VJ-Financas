<?php
declare(strict_types=1);
/* Conversas entre quem usa e quem administra. */
const ASSUNTOS = ['Dúvida', 'Problema', 'Assinatura', 'Sugestão'];

function mensagens_de(int $chamado): array { return linhas('SELECT id, suporte, texto, criado_em FROM (SELECT * FROM mensagens WHERE chamado_id=? ORDER BY id DESC LIMIT 200) m ORDER BY id', [$chamado]); }
function texto_msg(array $d): string
{
    $t = trim((string)preg_replace('/[\x00-\x08\x0B-\x1F\x7F]/u', '', str_replace("\r", '', is_string($d['texto'] ?? null) ? $d['texto'] : '')));
    if ($t === '') throw new Aviso('Escreva a mensagem.', 'texto');
    if (mb_strlen($t) > 2000) throw new Aviso('Mensagem longa demais.', 'texto');
    return $t;
}
function r_suporte(array $d, array $u): array
{
    return ['contato' => regras()['contato'], 'chamados' => linhas('SELECT c.id, c.assunto, c.resolvido, c.novo_pessoa novo, c.mexido_em, (SELECT texto FROM mensagens m WHERE m.chamado_id=c.id ORDER BY m.id DESC LIMIT 1) ultima
        FROM chamados c WHERE c.usuario_id=? ORDER BY c.mexido_em DESC, c.id DESC LIMIT 60', [$u['id']])];
}
function chamado_meu(array $d, array $u): array { return linha('SELECT * FROM chamados WHERE id=? AND usuario_id=?', [numero($d, 'id'), $u['id']]) ?? throw new Aviso('Conversa não encontrada.'); }
function r_suporte_ver(array $d, array $u): array
{
    $c = chamado_meu($d, $u);
    if ($c['novo_pessoa']) alterar('chamados', ['novo_pessoa' => 0], 'id=?', [$c['id']]);
    return ['id' => $c['id'], 'assunto' => $c['assunto'], 'resolvido' => $c['resolvido'], 'mensagens' => mensagens_de($c['id'])];
}
function r_suporte_enviar(array $d, array $u): array
{
    freio('suporte|' . $u['id'], 30, 60);
    $t = texto_msg($d);
    $id = transacao(function () use ($d, $u, $t) {
        if (numero($d, 'id')) {
            $id = chamado_meu($d, $u)['id'];
            alterar('chamados', ['resolvido' => 0, 'novo_painel' => 1, 'mexido_em' => agora()], 'id=?', [$id]);
        } else {
            if ((int)um('SELECT COUNT(*) FROM chamados WHERE usuario_id=? AND resolvido=0', [$u['id']]) >= 5) throw new Aviso('Você já tem 5 conversas abertas.');
            $a = (string)($d['assunto'] ?? '');
            $id = inserir('chamados', ['usuario_id' => $u['id'], 'assunto' => in_array($a, ASSUNTOS, true) ? $a : ASSUNTOS[0], 'versao' => versao_info()['versao'], 'aparelho' => aparelho_nome(), 'criado_em' => agora(), 'mexido_em' => agora()]);
        }
        inserir('mensagens', ['chamado_id' => $id, 'texto' => $t, 'criado_em' => agora()]);
        return $id;
    });
    freio_marcar('suporte|' . $u['id']);
    return r_suporte_ver(['id' => $id], $u);
}
