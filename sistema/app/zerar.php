<?php
declare(strict_types=1);
/* Começar do zero: apaga o que foi lançado e cadastrado e devolve as contas e categorias iniciais.
   A conta de acesso, o vínculo, a assinatura e o suporte ficam. */

/** Quais perfis entram. O Conjunto é das duas pessoas: com alguém vinculado, essa pessoa também dá o código dela. */
function zerar_escopo(array $d, array $u): array
{
    $ps = $par = [];
    foreach (perfis_de((int)$u['id']) as $p) {
        if (empty($d[$p['tipo']])) continue;
        $ps[] = $p;
        if ($p['tipo'] === 'conjunto') $par = array_values(array_filter($p['membros'], fn($m) => (int)$m['id'] !== (int)$u['id']))[0] ?? [];
    }
    if (!$ps) throw new Aviso('Escolha o que vai começar do zero.');
    return [$ps, implode('-', array_column($ps, 'id')), $par];
}
function r_zerar_ver(array $d, array $u): array
{
    $n = fn(string $t, int $p, string $e = '') => (int)um("SELECT COUNT(*) FROM `$t` WHERE perfil_id=? $e", [$p]);
    return ['perfis' => array_map(function ($p) use ($n, $u) {
        $id = (int)$p['id'];
        $outro = array_values(array_filter($p['membros'], fn($m) => (int)$m['id'] !== (int)$u['id']))[0] ?? null;
        return ['id' => $id, 'tipo' => $p['tipo'], 'nome' => $p['nome'], 'par' => $outro ? explode(' ', $outro['nome'])[0] : '', 'lancamentos' => $n('lancamentos', $id, 'AND excluido=0'), 'contas' => $n('contas', $id), 'cartoes' => $n('cartoes', $id),
            'objetivos' => $n('objetivos', $id), 'notas' => $n('notas', $id, 'AND apagado_em IS NULL'), 'leituras' => $n('medidor_leituras', $id) + $n('medidor_contas', $id), 'abastecimentos' => $n('abastecimentos', $id, 'AND litros>0'), 'arquivos' => $n('comprovantes', $id)];
    }, perfis_de((int)$u['id'])), 'envia' => (bool)um('SELECT 1 FROM espelhos WHERE usuario_id=? AND ligado=1 LIMIT 1', [$u['id']])];
}
function r_zerar_codigo(array $d, array $u): array
{
    [, $esc, $par] = zerar_escopo($d, $u);
    if (empty($d['aceito'])) throw new Aviso('Falta marcar que você leu e aceita.', 'aceito');
    senha_repetir($d, $u);
    freio('codigo-zerar|' . $u['id'], 6, 30);
    freio_marcar('codigo-zerar|' . $u['id']);
    if ($par) {
        [, $foi] = codigo_mandar("zerar2:$esc", (int)$u['id'], (int)$par['id'], explode(' ', $u['nome'])[0] . ' quer começar o Conjunto do zero. Só passe este código se você concorda: tudo o que está no Conjunto some.');
        if (!$foi) {
            q("DELETE FROM desafios WHERE usuario_id=? AND tipo='zerar2'", [$u['id']]);
            throw new Aviso('A notificação não chegou para ' . explode(' ', $par['nome'])[0] . '. Peça para ligar em Ajustes, Lembretes.');
        }
    }
    [$c, $foi] = codigo_mandar("zerar:$esc", (int)$u['id'], (int)$u['id'], 'Para começar do zero no VJ Finanças. Vale por 10 minutos. Se não foi você, troque a senha.');
    return codigo_resposta($d, $c, $foi) + ['par' => $par ? explode(' ', $par['nome'])[0] : ''];
}
function r_zerar(array $d, array $u): array
{
    [$ps, $esc, $par] = zerar_escopo($d, $u);
    if (empty($d['aceito'])) throw new Aviso('Falta marcar que você leu e aceita.', 'aceito');
    senha_repetir($d, $u);
    freio('apagar|' . $u['id'], 6, 15);
    if (!codigo_certo("zerar:$esc", $u, codigo_limpo($d))) codigo_errado($u);
    $c2 = codigo_limpo($d, 'codigo2');
    // O código de recuperação de quem pede não vale pelo da outra pessoa.
    if ($par && (strlen($c2) !== 6 || !codigo_certo("zerar2:$esc", $u, $c2))) codigo_errado($u, 'codigo2');
    transacao(function () use ($ps, $u) {
        q("DELETE FROM desafios WHERE usuario_id=? AND tipo IN ('zerar', 'zerar2')", [$u['id']]);
        foreach ($ps as $p) perfil_zerar((int)$p['id'], $p['tipo']);
        q('DELETE FROM pendentes_ocultos WHERE usuario_id=?', [$u['id']]);
    });
    // Os arquivos só saem depois que o banco confirmou.
    foreach ($ps as $p) comprovantes_sumir((int)$p['id']);
    return inicio($u);
}
/** Com $base falso, fica sem contas e categorias: quem chamou põe as dele. */
function perfil_zerar(int $id, string $tipo, bool $base = true): void
{
    um('SELECT id FROM perfis WHERE id=? FOR UPDATE', [$id]);
    foreach (linhas('SELECT * FROM espelhos WHERE (de_perfil=? OR para_perfil=?) AND ligado=1', [$id, $id]) as $e) espelho_tirar($e, false);
    q('DELETE FROM espelhos WHERE de_perfil=? OR para_perfil=?', [$id, $id]);
    foreach (TABELAS_DO_PERFIL as $t) if ($t !== 'perfil_membros') q("DELETE FROM `$t` WHERE perfil_id=?", [$id]);
    if ($base) perfil_base($id, $tipo);
}
