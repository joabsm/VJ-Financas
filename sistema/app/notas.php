<?php
declare(strict_types=1);
/* Notas: texto, lista de tarefas e arquivos. No Conjunto, as duas pessoas veem, escrevem e marcam. */
const NOTAS_MAX = 200;
const NOTA_ITENS = 100;
const NOTA_TEXTO = 8000;

function nota_do_perfil(int $perfil, mixed $id, bool $apagada = false): array
{
    return linha('SELECT * FROM notas WHERE id=? AND perfil_id=? AND apagado_em IS ' . ($apagada ? 'NOT NULL' : 'NULL'), [(int)$id, $perfil]) ?? throw new Aviso('Esta nota não existe mais.');
}
/** As que aparecem no Resumo vêm primeiro; depois, as mexidas há menos tempo. */
function notas_montar(int $perfil, bool $so_resumo = false): array
{
    $ns = linhas('SELECT n.id, n.titulo, n.texto, n.cor, n.no_resumo, n.criado_em, n.mexido_por, n.mexido_em, (SELECT COUNT(*) FROM comprovantes k WHERE k.nota_id=n.id) anexos
        FROM notas n WHERE n.perfil_id=? AND n.apagado_em IS NULL' . ($so_resumo ? ' AND n.no_resumo=1' : '') . ' ORDER BY n.no_resumo DESC, n.mexido_em DESC, n.id DESC', [$perfil]);
    if (!$ns) return [];
    $itens = [];
    foreach (linhas('SELECT i.id, i.nota_id, i.texto, i.feito FROM nota_itens i WHERE i.nota_id IN (' . implode(',', array_map(fn($n) => (int)$n['id'], $ns)) . ') ORDER BY i.ordem, i.id') as $i)
        $itens[$i['nota_id']][] = ['id' => (int)$i['id'], 'texto' => $i['texto'], 'feito' => (bool)$i['feito']];
    return array_map(fn($n) => ['no_resumo' => (bool)$n['no_resumo'], 'anexos' => (int)$n['anexos'], 'itens' => $itens[$n['id']] ?? []] + $n, $ns);
}
function r_notas(array $d, array $u, int $perfil): array
{
    // Apagada há mais de 7 dias não volta: sai do banco com os arquivos.
    foreach (linhas('SELECT id FROM notas WHERE perfil_id=? AND apagado_em < ?', [$perfil, date('Y-m-d H:i:s', time() - 7 * 86400)]) as $n) {
        foreach (linhas('SELECT id, arquivo FROM comprovantes WHERE nota_id=?', [$n['id']]) as $k) {
            q('DELETE FROM comprovantes WHERE id=?', [$k['id']]);
            @unlink(comprovantes_pasta($perfil) . '/' . basename($k['arquivo']));
        }
        q('DELETE FROM nota_itens WHERE nota_id=?', [$n['id']]);
        q('DELETE FROM notas WHERE id=?', [$n['id']]);
    }
    return ['lista' => notas_montar($perfil)];
}
/** Quem salva manda os itens que viu ao abrir: o que a outra pessoa incluiu ou marcou nesse meio tempo fica. */
function r_nota_salvar(array $d, array $u, int $perfil): array
{
    $titulo = txt($d, 'titulo', 120);
    $texto = txt($d, 'texto', NOTA_TEXTO);
    $itens = [];
    foreach (is_array($d['itens'] ?? null) ? $d['itens'] : [] as $i) if (is_array($i) && ($t = txt($i, 'texto', 200)) !== '') $itens[] = ['id' => numero($i, 'id'), 'texto' => $t];
    if ($titulo === '' && $texto === '' && !$itens && empty($d['com_arquivo'])) throw new Aviso('Escreva alguma coisa.', 'titulo');
    if (count($itens) > NOTA_ITENS) throw new Aviso('Cabem ' . NOTA_ITENS . ' itens em uma lista.');
    $n = ['titulo' => $titulo, 'texto' => $texto, 'cor' => ($d['cor'] ?? '') === '' ? '' : cor_ok($d['cor'], ''), 'no_resumo' => (int)!empty($d['no_resumo']), 'mexido_por' => $u['id'], 'mexido_em' => agora()];
    $id = transacao(function () use ($d, $u, $perfil, $n, $itens) {
        if ($id = numero($d, 'id')) {
            nota_do_perfil($perfil, $id);
            um('SELECT id FROM notas WHERE id=? FOR UPDATE', [$id]);
            alterar('notas', $n, 'id=?', [$id]);
        } else {
            if ((int)um('SELECT COUNT(*) FROM notas WHERE perfil_id=? AND apagado_em IS NULL', [$perfil]) >= NOTAS_MAX) throw new Aviso('Cabem ' . NOTAS_MAX . ' notas. Apague alguma.');
            $id = inserir('notas', $n + ['perfil_id' => $perfil, 'criado_por' => $u['id'], 'criado_em' => agora()]);
        }
        $ja = array_map('intval', array_column(linhas('SELECT id FROM nota_itens WHERE nota_id=?', [$id]), 'id'));
        $vistos = array_map('intval', array_filter(is_array($d['vistos'] ?? null) ? $d['vistos'] : [], 'is_numeric'));
        $ficam = array_column($itens, 'id');
        foreach (array_diff(array_intersect($ja, $vistos), $ficam) as $x) q('DELETE FROM nota_itens WHERE id=?', [$x]);
        foreach ($itens as $o => $i) {
            // Item que a outra pessoa apagou enquanto isso volta como novo: quem está salvando ainda conta com ele.
            if (in_array($i['id'], $ja, true)) alterar('nota_itens', ['texto' => $i['texto'], 'ordem' => $o], 'id=?', [$i['id']]);
            else inserir('nota_itens', ['perfil_id' => $perfil, 'nota_id' => $id, 'texto' => $i['texto'], 'ordem' => $o]);
        }
        if ((int)um('SELECT COUNT(*) FROM nota_itens WHERE nota_id=?', [$id]) > NOTA_ITENS) throw new Aviso('Cabem ' . NOTA_ITENS . ' itens em uma lista.');
        return $id;
    });
    return ['id' => $id] + r_notas($d, $u, $perfil);
}
/** Marca um item, ou desmarca a lista inteira para usar de novo. */
function r_nota_marcar(array $d, array $u, int $perfil): array
{
    if (!empty($d['nota'])) q('UPDATE nota_itens SET feito=0 WHERE nota_id=?', [nota_do_perfil($perfil, $d['nota'])['id']]);
    else {
        if (!um('SELECT 1 FROM nota_itens i JOIN notas n ON n.id=i.nota_id AND n.apagado_em IS NULL WHERE i.id=? AND i.perfil_id=?', [numero($d, 'id'), $perfil])) throw new Aviso('Este item não existe mais.');
        alterar('nota_itens', ['feito' => (int)!empty($d['feito'])], 'id=? AND perfil_id=?', [numero($d, 'id'), $perfil]);
    }
    return [];
}
function r_nota_resumo(array $d, array $u, int $perfil): array
{
    alterar('notas', ['no_resumo' => (int)!empty($d['ligar'])], 'id=?', [nota_do_perfil($perfil, $d['id'] ?? 0)['id']]);
    return [];
}
function r_nota_apagar(array $d, array $u, int $perfil): array
{
    alterar('notas', ['apagado_em' => agora()], 'id=?', [nota_do_perfil($perfil, $d['id'] ?? 0)['id']]);
    return [];
}
function r_nota_voltar(array $d, array $u, int $perfil): array
{
    alterar('notas', ['apagado_em' => null], 'id=?', [nota_do_perfil($perfil, $d['id'] ?? 0, true)['id']]);
    return [];
}
