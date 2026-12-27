<?php
declare(strict_types=1);
/* Comprovantes: foto ou PDF preso a um lançamento ou a uma nota. Os arquivos ficam em dados/, fora do acesso direto. */
const COMPROVANTE_MAX = 5_000_000;
const COMPROVANTES_POR = 6;
const COMPROVANTES_ESPACO = 400_000_000;

function comprovantes_pasta(int $perfil): string { return DADOS . "/comprovantes/$perfil"; }
function comprovante_do_perfil(int $perfil, mixed $id): array
{
    return linha('SELECT k.* FROM comprovantes k LEFT JOIN lancamentos l ON l.id=k.lancamento_id AND l.excluido=0 LEFT JOIN notas n ON n.id=k.nota_id AND n.apagado_em IS NULL
        WHERE k.id=? AND k.perfil_id=? AND (CASE WHEN k.nota_id IS NULL THEN l.id ELSE n.id END) IS NOT NULL', [(int)$id, $perfil]) ?? throw new Aviso('Este arquivo não existe mais.');
}
/** De quem é o arquivo: [coluna, número] do lançamento ou da nota. */
function comprovante_dono(array $d, int $perfil): array
{
    return !empty($d['nota']) ? ['nota_id', (int)nota_do_perfil($perfil, $d['nota'])['id']] : ['lancamento_id', (int)lanc_do_perfil($perfil, $d['id'] ?? 0)['id']];
}
function comprovantes_de(string $coluna, int $id): array
{
    return linhas("SELECT id, nome, tipo, tamanho, mini, criado_em FROM comprovantes WHERE $coluna=? ORDER BY id", [$id]);
}
function r_comprovantes(array $d, array $u, int $perfil): array { return ['lista' => comprovantes_de(...comprovante_dono($d, $perfil))]; }

/** Redesenha a imagem: some com localização e qualquer coisa escondida. Devolve [arquivo, miniatura]. */
function comprovante_imagem(string $bin): array
{
    $info = @getimagesizefromstring($bin);
    if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true) || $info[0] * $info[1] > 9_000_000 || min($info[0], $info[1]) < 8) throw new Aviso('Esta imagem não serve. Escolha outra.');
    if (!function_exists('imagecreatefromstring')) return $info[2] === IMAGETYPE_JPEG ? [$bin, ''] : throw new Aviso('A hospedagem não abre esta imagem. Envie em JPG.');
    $i = @imagecreatefromstring($bin) ?: throw new Aviso('Esta imagem não serve. Escolha outra.');
    [$w, $h] = [imagesx($i), imagesy($i)];
    $gravar = function (int $nw, int $nh, int $sx, int $sy, int $sw, int $sh, int $q) use ($i): string {
        $n = imagecreatetruecolor($nw, $nh);
        imagefill($n, 0, 0, imagecolorallocate($n, 255, 255, 255));
        imagecopyresampled($n, $i, 0, 0, $sx, $sy, $nw, $nh, $sw, $sh);
        ob_start();
        imagejpeg($n, null, $q);
        return (string)ob_get_clean();
    };
    $lado = min($w, $h);
    return [$gravar($w, $h, 0, 0, $w, $h, 84), base64_encode($gravar(132, 132, intdiv($w - $lado, 2), 0, $lado, $lado, 72))];
}
function r_comprovante_salvar(array $d, array $u, int $perfil): array
{
    [$coluna, $dono] = comprovante_dono($d, $perfil);
    $b = is_string($d['arquivo'] ?? null) ? $d['arquivo'] : '';
    $bin = strlen($b) <= COMPROVANTE_MAX * 1.4 ? base64_decode($b, true) : false;
    if (!$bin) throw new Aviso('Arquivo grande demais. Use até 5 MB.');
    if (strlen($bin) > COMPROVANTE_MAX) throw new Aviso('Arquivo grande demais. Use até 5 MB.');
    if ((int)um("SELECT COUNT(*) FROM comprovantes WHERE $coluna=?", [$dono]) >= COMPROVANTES_POR) throw new Aviso('Cabem ' . COMPROVANTES_POR . ' arquivos ' . ($coluna === 'nota_id' ? 'em cada nota.' : 'em cada lançamento.'));
    comprovantes_faxina($perfil);
    if ((int)um('SELECT COALESCE(SUM(tamanho),0) FROM comprovantes WHERE perfil_id=?', [$perfil]) + strlen($bin) > COMPROVANTES_ESPACO) throw new Aviso('O espaço dos comprovantes acabou. Apague alguns.');
    $tipo = 'pdf';
    $mini = '';
    if (!str_starts_with($bin, '%PDF-')) { $tipo = 'jpg'; [$bin, $mini] = comprovante_imagem($bin); }
    $pasta = comprovantes_pasta($perfil);
    if (!is_dir($pasta) && !@mkdir($pasta, 0755, true) && !is_dir($pasta)) throw new Aviso('Não consegui guardar o arquivo.');
    $arq = bin2hex(random_bytes(16)) . '.bin';
    if (@file_put_contents("$pasta/$arq", $bin, LOCK_EX) !== strlen($bin)) { @unlink("$pasta/$arq"); throw new Aviso('Não consegui guardar o arquivo.'); }
    $nome = (string)preg_replace('/[^\p{L}\p{N} ._()-]/u', '', pathinfo(txt($d, 'nome', 90), PATHINFO_FILENAME)) ?: ($coluna === 'nota_id' ? 'Arquivo' : 'Comprovante');
    inserir('comprovantes', ['perfil_id' => $perfil, 'lancamento_id' => 0, $coluna => $dono, 'arquivo' => $arq, 'tipo' => $tipo, 'nome' => $nome, 'tamanho' => strlen($bin), 'mini' => $mini, 'criado_por' => $u['id'], 'criado_em' => agora()]);
    return ['lista' => comprovantes_de($coluna, $dono)];
}
/** Um bilhete de dois minutos abre o arquivo: o endereço sozinho não serve para mais ninguém. */
function r_comprovante_ver(array $d, array $u, int $perfil): array
{
    $k = comprovante_do_perfil($perfil, $d['id'] ?? 0);
    q('DELETE FROM desafios WHERE expira_em < ?', [agora()]);
    $b = sorteio(18);
    inserir('desafios', ['id' => $b, 'valor' => (string)$k['id'], 'tipo' => 'comprovante', 'usuario_id' => $u['id'], 'expira_em' => date('Y-m-d H:i:s', time() + 120)]);
    return ['bilhete' => $b];
}
function r_comprovante_apagar(array $d, array $u, int $perfil): array
{
    $k = comprovante_do_perfil($perfil, $d['id'] ?? 0);
    q('DELETE FROM comprovantes WHERE id=?', [$k['id']]);
    @unlink(comprovantes_pasta($perfil) . '/' . $k['arquivo']);
    return ['lista' => $k['nota_id'] ? comprovantes_de('nota_id', (int)$k['nota_id']) : comprovantes_de('lancamento_id', (int)$k['lancamento_id'])];
}
/** Lançamento apagado há mais de 7 dias não volta: o comprovante dele sai do disco. */
function comprovantes_faxina(int $perfil): void
{
    foreach (linhas('SELECT k.id, k.arquivo FROM comprovantes k LEFT JOIN lancamentos l ON l.id=k.lancamento_id WHERE k.perfil_id=? AND k.nota_id IS NULL AND (l.id IS NULL OR (l.excluido=1 AND l.alterado_em < ? AND NOT EXISTS (SELECT 1 FROM desfazer z WHERE z.perfil_id=k.perfil_id AND z.criado_em > ?))) LIMIT 50',
        [$perfil, date('Y-m-d H:i:s', time() - 8 * 86400), date('Y-m-d H:i:s', time() - 8 * 86400)]) as $k) {
        q('DELETE FROM comprovantes WHERE id=?', [$k['id']]);
        @unlink(comprovantes_pasta($perfil) . '/' . $k['arquivo']);
    }
}
function comprovantes_sumir(int $perfil): void
{
    foreach (glob(comprovantes_pasta($perfil) . '/*.bin') ?: [] as $a) @unlink($a);
    @rmdir(comprovantes_pasta($perfil));
}
