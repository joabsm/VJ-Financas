<?php
declare(strict_types=1);
/*
 * Regras de entrada e assinaturas.
 * Um plano vale para a pessoa e para quem está vinculado a ela. Quem administra e quem está vinculado a ele não paga.
 * Vencida, a conta fica só para leitura: nada é apagado e nada fica escondido.
 */
const REGRAS = ['cadastro' => 'convite', 'cobranca' => false, 'cobranca_desde' => '', 'teste' => 30, 'tolerancia' => 5, 'contato' => '', 'pix' => ['tipo' => '', 'chave' => '', 'nome' => '', 'cidade' => ''],
    'pix_modo' => 'mp', 'pix_validade' => 60, 'responsavel' => '', 'documento' => '', 'endereco' => '', 'email_contato' => ''];
function regras(?array $novas = null): array
{
    static $r = null;
    if ($novas !== null) {
        $r = array_replace($r ?? regras(), $novas);
        ajuste('regras', (string)json_encode($r, JSON_UNESCAPED_UNICODE));
    }
    return $r ??= array_replace(REGRAS, json_decode((string)ajuste('regras'), true) ?: []);
}

/* ---------- situação ---------- */
function somar_dias(string $data, int $n): string { return (new DateTimeImmutable($data))->modify("$n days")->format('Y-m-d'); }
function somar_meses(string $data, int $n): string { return dia_no_mes(mes_mais(substr($data, 0, 7), $n), (int)substr($data, 8)); }

/** Só a conta da própria pessoa. $a = linha de assinaturas; $confere = pagamento avisado e ainda não conferido. */
function assinatura_calcular(array $u, ?array $a, bool $confere = false): array
{
    $r = regras();
    if ($u['admin']) return ['situacao' => 'livre', 'ate' => null];
    if ($a && $a['cortesia']) return ['situacao' => 'cortesia', 'ate' => null];
    if ($a && $a['ate'] !== null && $a['ate'] >= hoje()) return ['situacao' => 'ativa', 'ate' => $a['ate']];
    $teste = somar_dias(max(substr($u['criado_em'], 0, 10), (string)$r['cobranca_desde']), $r['teste']);
    if ($teste >= hoje()) return ['situacao' => 'teste', 'ate' => $teste];
    $fim = max($teste, (string)($a['ate'] ?? ''));
    if ($confere || somar_dias($fim, $r['tolerancia']) >= hoje()) return ['situacao' => 'tolerancia', 'ate' => $fim];
    return ['situacao' => 'vencida', 'ate' => $fim];
}
const MELHOR = ['livre' => 0, 'cortesia' => 1, 'ativa' => 2, 'teste' => 3, 'tolerancia' => 4, 'vencida' => 5];
/** Avisar que pagou segura o acesso por 3 dias, mas não depois de um aviso recusado. */
function avisou_pagamento(int $usuario): bool
{
    return (bool)um("SELECT 1 FROM pagamentos WHERE usuario_id=? AND situacao='conferir' AND criado_em > ?", [$usuario, date('Y-m-d H:i:s', time() - 3 * 86400)])
        && !um("SELECT 1 FROM pagamentos WHERE usuario_id=? AND situacao='recusado' AND criado_em > ?", [$usuario, date('Y-m-d H:i:s', time() - 30 * 86400)]);
}
function assinatura_de(array $u): array
{
    if (!regras()['cobranca']) return ['situacao' => 'livre', 'ate' => null, 'por' => null];
    $minha = fn(array $x) => assinatura_calcular($x, linha('SELECT * FROM assinaturas WHERE usuario_id=?', [$x['id']]), avisou_pagamento((int)$x['id']));
    $eu = $minha($u) + ['por' => null];
    if (MELHOR[$eu['situacao']] > 0 && ($v = vinculo_atual((int)$u['id'])) && ($p = linha("SELECT * FROM usuarios WHERE id=? AND situacao='ativo'", [$v['id']]))) {
        $dele = $minha($p);
        // O teste de um não estica o do outro: só o que foi pago ou liberado vale para os dois.
        if (MELHOR[$dele['situacao']] < min(3, MELHOR[$eu['situacao']])) return $dele + ['por' => $p['nome']];
    }
    return $eu;
}
/** Vai no início do aplicativo; vazio quando não há nada para mostrar. */
function assinatura_resumo(array $u): ?array
{
    if (!regras()['cobranca'] || $u['admin']) return null;
    $a = assinatura_de($u);
    if ($a['situacao'] === 'livre') return null;
    // Um Pix gerado e ainda sem resposta: o aplicativo confere sozinho ao abrir.
    $pix = um("SELECT id FROM cobrancas WHERE usuario_id=? AND situacao='aguardando' AND expira_em > ? ORDER BY id DESC LIMIT 1", [$u['id'], date('Y-m-d H:i:s', time() - 7200)]);
    return $a + ['conferindo' => (bool)um("SELECT 1 FROM pagamentos WHERE usuario_id=? AND situacao='conferir' LIMIT 1", [$u['id']]), 'pix' => $pix];
}
/** O vencimento da assinatura entra na agenda de lembretes de quem paga. */
function assinatura_lembrete(array $u): ?array
{
    if (!regras()['cobranca'] || $u['admin']) return null;
    $a = assinatura_de($u);
    if ($a['por'] !== null || $a['ate'] === null || !in_array($a['situacao'], ['teste', 'ativa', 'tolerancia'], true)) return null;
    $teste = $a['situacao'] === 'teste' || !um('SELECT ate FROM assinaturas WHERE usuario_id=?', [$u['id']]);
    $v = um('SELECT p.valor FROM assinaturas a JOIN planos p ON p.id=a.plano_id AND p.arquivado=0 WHERE a.usuario_id=?', [$u['id']]);
    return ['id' => 'a', 'p' => 0, 'n' => $teste ? 'Teste do VJ Finanças' : 'Assinatura do VJ Finanças', 'v' => $teste ? 0 : (int)$v, 'd' => $a['ate'], 't' => $teste ? 'teste' : 'assinatura', 'c' => ''];
}

/* ---------- Pix copia e cola ---------- */
function pix_texto(string $s, int $max): string
{
    $s = strtr($s, ['á' => 'a', 'à' => 'a', 'â' => 'a', 'ã' => 'a', 'ä' => 'a', 'é' => 'e', 'ê' => 'e', 'è' => 'e', 'í' => 'i', 'ó' => 'o', 'ô' => 'o', 'õ' => 'o', 'ö' => 'o', 'ú' => 'u', 'ü' => 'u', 'ç' => 'c', 'ñ' => 'n',
        'Á' => 'A', 'À' => 'A', 'Â' => 'A', 'Ã' => 'A', 'Ä' => 'A', 'É' => 'E', 'Ê' => 'E', 'È' => 'E', 'Í' => 'I', 'Ó' => 'O', 'Ô' => 'O', 'Õ' => 'O', 'Ö' => 'O', 'Ú' => 'U', 'Ü' => 'U', 'Ç' => 'C', 'Ñ' => 'N']);
    return trim(substr(trim((string)preg_replace('/[^A-Za-z0-9 .-]/', '', $s)), 0, $max));
}
function pix_campo(string $id, string $v): string { return $id . str_pad((string)strlen($v), 2, '0', STR_PAD_LEFT) . $v; }
function pix_crc(string $s): string
{
    $c = 0xFFFF;
    foreach (str_split($s) as $l) {
        $c ^= ord($l) << 8;
        for ($i = 0; $i < 8; $i++) $c = ($c & 0x8000 ? ($c << 1) ^ 0x1021 : $c << 1) & 0xFFFF;
    }
    return strtoupper(str_pad(dechex($c), 4, '0', STR_PAD_LEFT));
}
function pix_codigo(array $pix, int $centavos, string $id): string
{
    $s = pix_campo('00', '01') . pix_campo('26', pix_campo('00', 'br.gov.bcb.pix') . pix_campo('01', $pix['chave'])) . pix_campo('52', '0000') . pix_campo('53', '986')
        . ($centavos > 0 ? pix_campo('54', sprintf('%d.%02d', intdiv($centavos, 100), $centavos % 100)) : '') . pix_campo('58', 'BR')
        . pix_campo('59', pix_texto($pix['nome'], 25)) . pix_campo('60', pix_texto($pix['cidade'], 15)) . pix_campo('62', pix_campo('05', $id)) . '6304';
    return $s . pix_crc($s);
}
function cpf_cnpj_ok(string $n): bool
{
    if (preg_match('/^(\d)\1+$/', $n)) return false;
    $dv = function (string $b, array $pesos): int { $s = 0; foreach ($pesos as $i => $p) $s += (int)$b[$i] * $p; $r = $s % 11; return $r < 2 ? 0 : 11 - $r; };
    if (strlen($n) === 11) return $dv($n, range(10, 2)) === (int)$n[9] && $dv($n, range(11, 2)) === (int)$n[10];
    return strlen($n) === 14 && $dv($n, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === (int)$n[12] && $dv($n, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === (int)$n[13];
}
function pix_ler(array $d): array
{
    $tipo = (string)($d['pix_tipo'] ?? '');
    $c = txt($d, 'pix_chave', 77);
    if ($c === '') return REGRAS['pix'];
    $n = (string)preg_replace('/\D/', '', $c);
    $chave = match ($tipo) {
        'documento' => cpf_cnpj_ok($n) ? $n : null,
        'celular' => preg_match('/^(55)?[1-9]\d9\d{8}$/', $n) ? '+55' . substr($n, -11) : null,
        'email' => filter_var($c, FILTER_VALIDATE_EMAIL) ? strtolower($c) : null,
        'aleatoria' => preg_match('/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i', $c) ? strtolower($c) : null,
        default => null,
    };
    if ($chave === null) throw new Aviso('Esta chave não confere com o tipo.', 'pix_chave');
    $nome = pix_texto(txt($d, 'pix_nome', 60, true, 'Nome'), 25);
    $cidade = pix_texto(txt($d, 'pix_cidade', 60, true, 'Cidade'), 15);
    if ($nome === '') throw new Aviso('Nome inválido.', 'pix_nome');
    if ($cidade === '') throw new Aviso('Cidade inválida.', 'pix_cidade');
    return ['tipo' => $tipo, 'chave' => $chave, 'nome' => $nome, 'cidade' => $cidade];
}

/* ---------- pagamentos ---------- */
function planos_lista(bool $todos = false): array { return linhas('SELECT id, nome, valor, meses, arquivado FROM planos ' . ($todos ? '' : 'WHERE arquivado=0 ') . 'ORDER BY arquivado, meses, valor'); }
function plano_ler(mixed $id): array { return linha('SELECT * FROM planos WHERE id=? AND arquivado=0', [(int)$id]) ?? throw new Aviso('Escolha um plano.', 'plano_id'); }

/** Soma o período pago. Quem renova antes não perde dias; quem volta depois começa no dia em que pagou. */
function assinatura_estender(int $usuario, int $plano, int $meses, string $data): array
{
    $u = linha('SELECT * FROM usuarios WHERE id=? FOR UPDATE', [$usuario]) ?? throw new Aviso('Esta conta não existe mais.');
    $a = linha('SELECT * FROM assinaturas WHERE usuario_id=?', [$usuario]);
    $s = assinatura_calcular($u, $a);
    $de = in_array($s['situacao'], ['ativa', 'teste', 'tolerancia'], true) ? somar_dias($s['ate'], 1) : $data;
    $ate = somar_dias(somar_meses($de, $meses), -1);
    q('REPLACE INTO assinaturas (usuario_id, plano_id, cortesia, ate, alterado_em) VALUES (?, ?, ?, ?, ?)', [$usuario, $plano, 0, $ate, agora()]);
    return ['de' => $de, 'ate' => $ate];
}

/** Devolve o período: a assinatura volta a valer até onde valia antes deste pagamento. */
function pagamento_desfazer(int $id): ?array
{
    $p = linha("SELECT * FROM pagamentos WHERE id=? AND situacao='pago' FOR UPDATE", [$id]);
    if (!$p) return null;
    $ate = um('SELECT ate FROM assinaturas WHERE usuario_id=? FOR UPDATE', [$p['usuario_id']]);
    if ($ate !== null) alterar('assinaturas', ['ate' => $ate === $p['ate'] ? somar_dias($p['de'], -1) : somar_dias(somar_meses(somar_dias($ate, 1), -$p['meses']), -1), 'alterado_em' => agora()], 'usuario_id=?', [$p['usuario_id']]);
    alterar('pagamentos', ['situacao' => 'estornado', 'resolvido_em' => agora()], 'id=?', [$p['id']]);
    return $p;
}

function r_assinatura(array $d, array $u): array
{
    $r = regras();
    $codigo = 'VJ' . $u['id'] . 'M' . date('ym');
    $confere = linha("SELECT plano, valor, data FROM pagamentos WHERE usuario_id=? AND situacao='conferir' ORDER BY id DESC LIMIT 1", [$u['id']]);
    $modo = pix_modo();
    $aberta = $modo === 'mp' ? cobranca_aberta((int)$u['id']) : null;
    return ['assinatura' => assinatura_resumo($u), 'modo' => $modo, 'pix' => $aberta ? cobranca_json($aberta) : null, 'contato' => $r['contato'], 'conferir' => $confere, 'atual' => (int)um('SELECT plano_id FROM assinaturas WHERE usuario_id=?', [$u['id']]),
        'recebedor' => $r['pix']['nome'], 'planos' => !$r['cobranca'] ? [] : array_map(fn($p) => ['id' => $p['id'], 'nome' => $p['nome'], 'valor' => $p['valor'], 'meses' => $p['meses'],
            'pix' => $modo === 'chave' ? pix_codigo($r['pix'], (int)$p['valor'], $codigo) : ''], planos_lista()),
        'pagos' => linhas("SELECT plano, valor, data, ate FROM pagamentos WHERE usuario_id=? AND situacao='pago' ORDER BY id DESC LIMIT 12", [$u['id']])];
}
/** A pessoa avisa que pagou; quem administra confere no banco e confirma. */
function r_assinatura_avisar(array $d, array $u): array
{
    if (!regras()['cobranca'] || pix_modo() !== 'chave') throw new Aviso('Não há cobrança ativa.');
    freio('avisar|' . $u['id'], 6, 1440);
    $p = plano_ler($d['plano_id'] ?? 0);
    freio_marcar('avisar|' . $u['id']);
    q("DELETE FROM pagamentos WHERE usuario_id=? AND situacao='conferir'", [$u['id']]);
    inserir('pagamentos', ['usuario_id' => $u['id'], 'nome' => $u['nome'], 'plano_id' => $p['id'], 'plano' => $p['nome'], 'meses' => $p['meses'], 'valor' => $p['valor'], 'forma' => 'pix',
        'codigo' => 'VJ' . $u['id'] . 'M' . date('ym'), 'situacao' => 'conferir', 'data' => hoje(), 'criado_em' => agora()]);
    return r_assinatura($d, $u);
}
