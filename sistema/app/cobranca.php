<?php
declare(strict_types=1);
/*
 * Pix pelo Mercado Pago (API de Orders).
 * A hospedagem grátis barra o aviso automático do Mercado Pago, então é o VJ que pergunta: com o Pix na tela,
 * quando alguém abre o aplicativo e quando o painel é aberto.
 * A chave de acesso fica cifrada no banco (quem abre é dados/chave.php) e nunca volta para nenhuma tela.
 */
const PIX_VALIDADES = [30, 60, 360, 1440];

/* ---------- conta conectada ---------- */
/** Dados da conta, sem a chave de acesso. */
function mp_conta(): ?array
{
    $c = json_decode((string)ajuste('mp_conta'), true);
    return is_array($c) && isset($c['chave']) ? $c : null;
}
function mp_token(): string
{
    $c = mp_conta();
    return $c ? (string)cofre_abrir((string)$c['chave'], 'mercadopago') : '';
}
/** Como a pessoa paga: 'mp' (confirma sozinho), 'chave' (Pix comum, conferido por quem administra) ou '' (nenhum). */
function pix_modo(): string
{
    $r = regras();
    $mp = mp_token() !== '';
    $chave = $r['pix']['chave'] !== '';
    return $mp && ($r['pix_modo'] === 'mp' || !$chave) ? 'mp' : ($chave ? 'chave' : '');
}

/** Um pedido ao Mercado Pago. Nunca lança erro: devolve http 0 quando não conectou. */
function mp_falar(string $metodo, string $caminho, ?array $corpo = null, string $idem = '', ?string $token = null): array
{
    if (!function_exists('curl_init')) return ['http' => 0, 'j' => []];
    // Outro endereço só existe para testes e só se estiver escrito em dados/config.php.
    $c = curl_init(rtrim((string)(config()['mp_api'] ?? 'https://api.mercadopago.com'), '/') . $caminho);
    $h = ['Authorization: Bearer ' . ($token ?? mp_token()), 'Accept: application/json', 'Content-Type: application/json'];
    if ($idem !== '') $h[] = 'X-Idempotency-Key: ' . $idem;
    curl_setopt_array($c, [CURLOPT_CUSTOMREQUEST => $metodo, CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_TIMEOUT => 14, CURLOPT_FOLLOWLOCATION => false, CURLOPT_USERAGENT => 'VJFinancas/1', CURLOPT_HTTPHEADER => $h]);
    if ($metodo === 'POST') curl_setopt($c, CURLOPT_POSTFIELDS, $corpo === null ? '' : json_encode($corpo, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    $t = curl_exec($c);
    $j = is_string($t) ? json_decode($t, true) : null;
    return ['http' => $t === false ? 0 : (int)curl_getinfo($c, CURLINFO_RESPONSE_CODE), 'j' => is_array($j) ? $j : []];
}
function mp_codigo_erro(array $r): string
{
    $e = $r['j']['errors'][0] ?? null;
    return is_array($e) ? (string)($e['code'] ?? '') : (string)($r['j']['error'] ?? $r['j']['code'] ?? '');
}
/** O motivo, em português quando dá, para quem administra. */
function mp_motivo(array $r): string
{
    if ($r['http'] === 0) return 'Sem conexão com o Mercado Pago.';
    if (in_array($r['http'], [401, 403], true)) return 'O Mercado Pago recusou a chave de acesso.';
    $e = $r['j']['errors'][0] ?? null;
    $m = trim((string)(is_array($e) ? ($e['message'] ?? '') . (!empty($e['details'][0]) && is_string($e['details'][0]) ? ': ' . $e['details'][0] : '') : ($r['j']['message'] ?? '')));
    return 'O Mercado Pago respondeu ' . $r['http'] . ($m !== '' ? ': ' . mb_substr($m, 0, 200) : '') . '.';
}
/** Guarda o último problema para aparecer no painel; vazio limpa. */
function mp_anotar(string $texto): void
{
    if ($texto === '' && (string)ajuste('mp_erro') === '') return;
    ajuste('mp_erro', $texto === '' ? '' : (string)json_encode(['quando' => agora(), 'texto' => mb_substr($texto, 0, 300)], JSON_UNESCAPED_UNICODE));
}
function mp_problema(): ?array { return json_decode((string)ajuste('mp_erro'), true) ?: null; }

/* ---------- cobranças ---------- */
function centavos(mixed $v): int { return is_numeric($v) ? (int)round((float)$v * 100) : -1; }
function cobranca_ler(int $id): ?array { return linha('SELECT * FROM cobrancas WHERE id=?', [$id]); }
/** A que ainda pode ser paga. */
function cobranca_aberta(int $usuario): ?array
{
    return linha("SELECT * FROM cobrancas WHERE usuario_id=? AND situacao='aguardando' AND expira_em > ? ORDER BY id DESC LIMIT 1", [$usuario, agora()]);
}
/** O que a tela de quem paga precisa. */
function cobranca_json(array $c): array
{
    $resta = strtotime($c['expira_em']) - time();
    return ['id' => $c['id'], 'plano_id' => $c['plano_id'], 'plano' => $c['plano'], 'meses' => $c['meses'], 'valor' => $c['valor'], 'codigo' => $c['situacao'] === 'aguardando' && $resta > 0 ? $c['codigo'] : '',
        'situacao' => $c['situacao'] === 'aguardando' && $resta <= 0 ? 'vencido' : $c['situacao'], 'resta' => max(0, $resta)];
}

/** Traduz a situação do Mercado Pago. Na dúvida, continua esperando. */
function mp_estado(array $o): string
{
    $s = (string)($o['status'] ?? '');
    $d = (string)($o['status_detail'] ?? '');
    $p = (string)($o['transactions']['payments'][0]['status'] ?? '');
    $volta = ['refunded', 'charged_back'];
    if (in_array($s, $volta, true)) return 'devolvido';
    if ($s === 'processed') return in_array($d, $volta, true) || in_array($p, $volta, true) ? 'devolvido' : 'pago';
    $fim = ['expired' => 'vencido', 'canceled' => 'cancelado', 'cancelled' => 'cancelado', 'failed' => 'recusado'];
    return $fim[$s] ?? $fim[$p] ?? 'aguardando';
}

function cobranca_criar(array $x, array $plano): array
{
    if (mp_token() === '') throw new Aviso('O Pix não está disponível agora.');
    $min = in_array($v = (int)regras()['pix_validade'], PIX_VALIDADES, true) ? $v : 60;
    $ref = 'vj-' . bin2hex(random_bytes(10));
    $total = sprintf('%d.%02d', intdiv((int)$plano['valor'], 100), $plano['valor'] % 100);
    $nome = preg_split('/\s+/u', trim($x['nome']), 2);
    $paga = ['email' => $x['email'], 'first_name' => mb_substr($nome[0], 0, 60)] + (($nome[1] ?? '') !== '' ? ['last_name' => mb_substr($nome[1], 0, 60)] : []);
    $expira = date('Y-m-d H:i:s', time() + $min * 60);
    $r = mp_falar('POST', '/v1/orders', ['type' => 'online', 'total_amount' => $total, 'external_reference' => $ref, 'processing_mode' => 'automatic', 'description' => 'VJ Finanças - ' . $plano['nome'], 'payer' => $paga,
        'transactions' => ['payments' => [['amount' => $total, 'payment_method' => ['id' => 'pix', 'type' => 'bank_transfer'], 'expiration_time' => $min % 60 ? "PT{$min}M" : 'PT' . intdiv($min, 60) . 'H']]]], $ref);
    $o = $r['j'];
    $ordem = (string)($o['id'] ?? '');
    if (!in_array($r['http'], [200, 201], true) || !preg_match('/^[A-Za-z0-9_-]{4,60}$/', $ordem)) {
        mp_anotar('Pix não gerado. ' . mp_motivo($r));
        throw new Aviso('Não deu para gerar o Pix agora. Tente de novo em instantes.');
    }
    // Às vezes o código chega um instante depois.
    for ($i = 0; $i < 3 && empty($o['transactions']['payments'][0]['payment_method']['qr_code']); $i++) {
        function_exists('sleep') ? sleep(1) : usleep(900_000);
        $g = mp_falar('GET', '/v1/orders/' . $ordem);
        if ($g['http'] === 200) $o = $g['j'];
    }
    $codigo = (string)($o['transactions']['payments'][0]['payment_method']['qr_code'] ?? '');
    if ($codigo === '' || strlen($codigo) > 1000 || !preg_match('/^[\x20-\x7E]+$/', $codigo)) {
        mp_falar('POST', "/v1/orders/$ordem/cancel", null, "$ref-c");
        mp_anotar('O Mercado Pago não devolveu o código do Pix.');
        throw new Aviso('Não deu para gerar o Pix agora. Tente de novo em instantes.');
    }
    mp_anotar('');
    return cobranca_ler(inserir('cobrancas', ['usuario_id' => $x['id'], 'nome' => $x['nome'], 'plano_id' => $plano['id'], 'plano' => $plano['nome'], 'meses' => $plano['meses'], 'valor' => $plano['valor'],
        'referencia' => $ref, 'ordem' => $ordem, 'codigo' => $codigo, 'situacao' => 'aguardando', 'expira_em' => $expira, 'criado_em' => agora()]));
}
/** Aproveita o Pix que ainda vale para o mesmo plano; se mudou, cancela o antigo antes de criar outro. */
function cobranca_gerar(array $x, array $plano): array
{
    foreach (linhas("SELECT * FROM cobrancas WHERE usuario_id=? AND situacao='aguardando' ORDER BY id DESC LIMIT 5", [$x['id']]) as $c) {
        $c = cobranca_conferir($c, 0);
        if ($c['situacao'] === 'pago') return $c;
        if ($c['situacao'] !== 'aguardando') continue;
        if ($c['plano_id'] === $plano['id'] && $c['valor'] === $plano['valor'] && $c['meses'] === $plano['meses'] && strtotime($c['expira_em']) > time() + 120) return $c;
        // Pagou enquanto trocava de plano: vale o que foi pago.
        if (cobranca_cancelar($c)['situacao'] === 'pago') return cobranca_ler($c['id']);
    }
    return cobranca_criar($x, $plano);
}
function cobranca_cancelar(array $c): array
{
    if ($c['situacao'] !== 'aguardando') return $c;
    $r = mp_falar('POST', '/v1/orders/' . $c['ordem'] . '/cancel', null, $c['referencia'] . '-c');
    if ($r['http'] === 200 && mp_estado($r['j']) === 'cancelado') {
        q("UPDATE cobrancas SET situacao='cancelado', conferido_em=? WHERE id=? AND situacao='aguardando'", [agora(), $c['id']]);
        return cobranca_ler($c['id']);
    }
    // Não deixou cancelar: pode ter sido paga agora mesmo.
    return cobranca_conferir($c, 0);
}

/**
 * Pergunta ao Mercado Pago e aplica o que mudou. Pode ser chamada quantas vezes for, até ao mesmo tempo:
 * cada pagamento e cada devolução valem uma vez só. $cada = segundos entre uma consulta e outra.
 */
function cobranca_conferir(array $c, int $cada = 4): array
{
    if (!in_array($c['situacao'], ['aguardando', 'pago'], true)) return $c;
    if ($cada > 0 && $c['conferido_em'] !== null && strtotime($c['conferido_em']) > time() - $cada) return $c;
    alterar('cobrancas', ['conferido_em' => agora()], 'id=?', [$c['id']]);
    $r = mp_falar('GET', '/v1/orders/' . $c['ordem']);
    if ($r['http'] !== 200) {
        if ($r['http'] !== 404) mp_anotar('Pix não conferido. ' . mp_motivo($r));
        return $c;
    }
    mp_anotar('');
    $o = $r['j'];
    // Só vale a resposta que fala desta cobrança e deste valor.
    if (!hash_equals($c['referencia'], (string)($o['external_reference'] ?? '')) || ($o['id'] ?? '') !== $c['ordem']) return $c;
    $e = mp_estado($o);
    if ($e === 'pago' && $c['situacao'] === 'aguardando') {
        if (centavos($o['total_amount'] ?? null) !== (int)$c['valor'] || (isset($o['total_paid_amount']) && centavos($o['total_paid_amount']) < (int)$c['valor'])) {
            mp_anotar("O valor pago por {$c['nome']} não bate com o da cobrança. Confira no Mercado Pago.");
            return $c;
        }
        cobranca_paga($c, $o);
    } elseif ($e === 'devolvido') {
        cobranca_devolvida($c);
    } elseif ($c['situacao'] === 'aguardando' && in_array($e, ['vencido', 'cancelado', 'recusado'], true)) {
        q("UPDATE cobrancas SET situacao=? WHERE id=? AND situacao='aguardando'", [$e, $c['id']]);
    }
    return cobranca_ler($c['id']);
}
function cobranca_paga(array $c, array $o): void
{
    $pg = $o['transactions']['payments'][0] ?? [];
    $num = (string)($pg['reference_id'] ?? '');
    $num = ctype_digit($num) && strlen($num) <= 24 ? $num : '';
    $foi = transacao(function () use ($c, $num) {
        if (q("UPDATE cobrancas SET situacao='pago', pago_em=?, numero=? WHERE id=? AND situacao='aguardando'", [agora(), $num, $c['id']])->rowCount() !== 1) return false;
        // Conta apagada depois de gerar o Pix: o pagamento fica à vista no painel para ser devolvido.
        if (!um('SELECT 1 FROM usuarios WHERE id=?', [$c['usuario_id']])) return true;
        $e = assinatura_estender((int)$c['usuario_id'], (int)$c['plano_id'], (int)$c['meses'], hoje());
        $id = inserir('pagamentos', $e + ['usuario_id' => $c['usuario_id'], 'nome' => $c['nome'], 'plano_id' => $c['plano_id'], 'plano' => $c['plano'], 'meses' => $c['meses'], 'valor' => $c['valor'], 'forma' => 'pix',
            'situacao' => 'pago', 'data' => hoje(), 'criado_em' => agora(), 'resolvido_em' => agora()]);
        alterar('cobrancas', ['pagamento_id' => $id], 'id=?', [$c['id']]);
        q("DELETE FROM pagamentos WHERE usuario_id=? AND situacao='conferir'", [$c['usuario_id']]);
        return true;
    });
    // Quanto caiu de verdade, já sem a taxa. Se não vier, a tela só não mostra.
    if ($foi && $num !== '') {
        $r = mp_falar('GET', '/v1/payments/' . $num);
        $l = centavos($r['j']['transaction_details']['net_received_amount'] ?? null);
        if ($r['http'] === 200 && $l > 0 && $l <= $c['valor']) alterar('cobrancas', ['liquido' => $l], 'id=?', [$c['id']]);
    }
}
/** O dinheiro voltou para quem pagou: a assinatura perde o período. Vale uma vez só. */
function cobranca_devolvida(array $c): void
{
    transacao(function () use ($c) {
        if (q("UPDATE cobrancas SET situacao='devolvido', devolvido_em=? WHERE id=? AND situacao IN ('pago', 'aguardando')", [agora(), $c['id']])->rowCount() !== 1) return;
        $p = um('SELECT pagamento_id FROM cobrancas WHERE id=?', [$c['id']]);
        if ($p) pagamento_desfazer((int)$p);
    });
}
/** Manda o Mercado Pago devolver o valor inteiro. A chave de repetição é fixa: não existe devolução em dobro. */
function cobranca_devolver(array $c): array
{
    if ($c['situacao'] !== 'pago') throw new Aviso('Este Pix não pode ser devolvido.');
    $r = mp_falar('POST', '/v1/orders/' . $c['ordem'] . '/refund', null, $c['referencia'] . '-d');
    $e = mp_codigo_erro($r);
    if (!in_array($r['http'], [200, 201], true) && !in_array($e, ['order_already_refunded', 'refund_in_progress'], true))
        throw new Aviso(match ($e) {
            'insufficient_money_for_refund' => 'Não há saldo no Mercado Pago para devolver.',
            'refund_period_exceeded' => 'O prazo do Mercado Pago para devolver já passou.',
            default => 'Não foi devolvido. ' . mp_motivo($r),
        });
    cobranca_devolvida($c);
    return cobranca_ler($c['id']);
}
/** Confere as que estão em aberto e, de tempos em tempos, as pagas há pouco (podem ter sido devolvidas por fora). */
function cobrancas_varrer(int $cada = 300, int $max = 6): int
{
    if (mp_token() === '' || (string)ajuste('mp_varrido') > date('Y-m-d H:i:s', time() - $cada)) return 0;
    ajuste('mp_varrido', agora());
    $fim = time() + 14;
    $n = 0;
    foreach (linhas("SELECT * FROM cobrancas WHERE (situacao='aguardando' AND (conferido_em IS NULL OR conferido_em < ?)) OR (situacao='pago' AND pago_em > ? AND conferido_em < ?) ORDER BY situacao='pago', conferido_em, id LIMIT $max",
        [date('Y-m-d H:i:s', time() - 20), date('Y-m-d H:i:s', time() - 10 * 86400), date('Y-m-d H:i:s', time() - 43200)]) as $c) {
        if (time() > $fim) break;
        if (cobranca_conferir($c, 0)['situacao'] !== $c['situacao']) $n++;
    }
    return $n;
}
/** Antes de apagar a conta: nenhum Pix dela continua podendo ser pago. */
function cobrancas_encerrar(int $usuario): void
{
    foreach (linhas("SELECT * FROM cobrancas WHERE usuario_id=? AND situacao='aguardando' LIMIT 5", [$usuario]) as $c) cobranca_cancelar($c);
}

/* ---------- quem usa ---------- */
function r_pix_gerar(array $d, array $u): array
{
    if (!regras()['cobranca'] || pix_modo() !== 'mp') throw new Aviso('O Pix não está disponível agora.');
    $p = plano_ler($d['plano_id'] ?? 0);
    freio('pix|' . $u['id'], 15, 60);
    freio_marcar('pix|' . $u['id']);
    cobranca_gerar($u, $p);
    return r_assinatura($d, $u);
}
/** A tela pergunta a cada poucos segundos enquanto o Pix está aberto. */
function r_pix_ver(array $d, array $u): array
{
    $c = linha('SELECT * FROM cobrancas WHERE id=? AND usuario_id=?', [numero($d, 'id'), $u['id']]) ?? throw new Aviso('Este Pix não existe mais.');
    $c = cobranca_conferir($c);
    return ['pix' => cobranca_json($c)] + ($c['situacao'] === 'pago' ? r_assinatura($d, $u) : []);
}

/* ---------- painel ---------- */
const PIX_GRUPOS = ['aguardando' => "c.situacao='aguardando' AND c.expira_em > :agora", 'pago' => "c.situacao='pago'", 'fora' => "(c.situacao IN ('vencido', 'cancelado', 'recusado') OR (c.situacao='aguardando' AND c.expira_em <= :agora))", 'devolvido' => "c.situacao='devolvido'"];
function pix_grupo(string $g): string { return str_replace(':agora', db()->quote(agora()), PIX_GRUPOS[$g] ?? '1=1'); }
function p_pix(array $d, array $u): array
{
    $c = mp_conta();
    $mes = substr(hoje(), 0, 7);
    $soma = fn(string $de) => (int)um("SELECT COALESCE(SUM(valor), 0) FROM cobrancas WHERE situacao='pago' AND pago_em >= ?", [$de]);
    $g = isset(PIX_GRUPOS[$d['filtro'] ?? '']) ? $d['filtro'] : 'todos';
    $busca = txt($d, 'q', 80);
    $onde = pix_grupo($g) . ($busca !== '' ? ' AND (c.nome LIKE ? OR c.numero LIKE ? OR c.ordem LIKE ?)' : '');
    $par = $busca !== '' ? array_fill(0, 3, '%' . addcslashes($busca, '%_\\') . '%') : [];
    $ate = max(30, min(1000, numero($d, 'ate')));
    $n = ['todos' => (int)um('SELECT COUNT(*) FROM cobrancas')];
    foreach (array_keys(PIX_GRUPOS) as $k) $n[$k] = (int)um('SELECT COUNT(*) FROM cobrancas c WHERE ' . pix_grupo($k));
    $r = regras();
    return ['fila' => painel_fila(), 'modo' => pix_modo(), 'escolhido' => $r['pix_modo'], 'conta' => $c ? ['nome' => $c['nome'], 'numero' => $c['numero'], 'teste' => $c['teste'], 'em' => $c['em'], 'abre' => mp_token() !== ''] : null,
        'chave' => $r['pix']['chave'], 'validade' => (int)$r['pix_validade'], 'cobranca' => $r['cobranca'], 'erro' => $c ? mp_problema() : null, 'planos' => count(planos_lista()),
        'hoje' => $soma(hoje() . ' 00:00:00'), 'mes' => $soma("$mes-01 00:00:00"), 'espera' => (int)um('SELECT COALESCE(SUM(c.valor), 0) FROM cobrancas c WHERE ' . pix_grupo('aguardando')),
        'contagem' => $n, 'total' => (int)um("SELECT COUNT(*) FROM cobrancas c WHERE $onde", $par),
        'lista' => array_map('pix_linha', linhas("SELECT c.id, c.usuario_id, c.nome, c.plano, c.valor, c.situacao, c.expira_em, c.criado_em, c.pago_em, c.devolvido_em, u.cor FROM cobrancas c LEFT JOIN usuarios u ON u.id=c.usuario_id WHERE $onde ORDER BY c.id DESC LIMIT $ate", $par))];
}
function pix_linha(array $c): array
{
    if ($c['situacao'] === 'aguardando' && $c['expira_em'] <= agora()) $c['situacao'] = 'vencido';
    return $c + ['quando' => $c['devolvido_em'] ?? $c['pago_em'] ?? $c['criado_em']];
}
function pix_alvo(array $d): array { return cobranca_ler(numero($d, 'cobranca')) ?? throw new Aviso('Esta cobrança não existe mais.', tipo: 'sumiu'); }
function p_pix_ver(array $d, array $u): array
{
    $c = linha('SELECT c.*, u.email, u.cor, p.de, p.ate FROM cobrancas c LEFT JOIN usuarios u ON u.id=c.usuario_id LEFT JOIN pagamentos p ON p.id=c.pagamento_id WHERE c.id=?', [pix_alvo($d)['id']]);
    return ['pix' => array_diff_key(pix_linha($c), ['referencia' => 1])];
}
function p_pix_conferir(array $d, array $u): array
{
    cobranca_conferir(pix_alvo($d), 2);
    if ($p = mp_problema()) if ($p['quando'] >= date('Y-m-d H:i:s', time() - 3)) throw new Aviso($p['texto']);
    return p_pix_ver($d, $u);
}
/** Chamado ao abrir o painel: confere os pagamentos e manda os lembretes que faltam. */
function p_pix_varrer(array $d, array $u): array
{
    $n = cobrancas_varrer(20, 12);
    try { avisos_varrer(); } catch (Throwable $e) { registrar_falha($e); }
    return ['mudou' => $n];
}
function p_pix_cancelar(array $d, array $u): array
{
    $c = pix_alvo($d);
    $n = cobranca_cancelar($c);
    if ($n['situacao'] === 'aguardando') throw new Aviso('O Mercado Pago não respondeu. Tente de novo.');
    if ($n['situacao'] === 'cancelado') registrar('Cancelou o Pix de', $c['nome'] . ' ' . reais($c['valor']), (int)$u['id']);
    return p_pix_ver($d, $u);
}
function p_pix_devolver(array $d, array $u): array
{
    $c = pix_alvo($d);
    cobranca_devolver($c);
    registrar('Devolveu o Pix de', $c['nome'] . ' ' . reais($c['valor']), (int)$u['id']);
    return p_pix_ver($d, $u);
}
/** Gera um Pix para a pessoa. Ele aparece para ela em Assinatura e pode ser enviado por mensagem. */
function p_pix_gerar(array $d, array $u): array
{
    if (pix_modo() !== 'mp') throw new Aviso('Conecte o Mercado Pago antes.');
    $x = usuario_alvo($d);
    $c = cobranca_gerar($x, plano_ler($d['plano_id'] ?? 0));
    if ($c['situacao'] === 'aguardando') {
        registrar('Gerou um Pix para', $x['email'] . ' ' . reais($c['valor']), (int)$u['id']);
        aviso_mandar((int)$x['id'], ['titulo' => 'Pix da sua assinatura', 'texto' => reais($c['valor']) . ' - ' . $c['plano'], 'tag' => 'vj-pix', 'id' => 'a'], 3600);
    }
    return p_pix_ver(['cobranca' => $c['id']], $u);
}
function reais(int $c): string { return 'R$ ' . number_format($c / 100, 2, ',', '.'); }

/** Só guarda a chave depois que o Mercado Pago confirma de quem ela é. */
function p_pix_conectar(array $d, array $u): array
{
    $t = trim((string)(is_string($d['token'] ?? null) ? $d['token'] : ''));
    if (!preg_match('/^[A-Za-z0-9_-]{30,300}$/', $t)) throw new Aviso('Cole o Access Token inteiro.', 'token');
    $r = mp_falar('GET', '/users/me', null, '', $t);
    if ($r['http'] !== 200 || empty($r['j']['id'])) throw new Aviso($r['http'] === 0 ? mp_motivo($r) : 'O Mercado Pago não aceitou esta chave.', 'token');
    $j = $r['j'];
    $nome = trim(($j['first_name'] ?? '') . ' ' . ($j['last_name'] ?? '')) ?: (string)($j['nickname'] ?? '');
    ajuste('mp_conta', (string)json_encode(['chave' => cofre_fechar($t, 'mercadopago'), 'nome' => mb_substr($nome, 0, 80), 'numero' => substr((string)$j['id'], 0, 24), 'em' => agora(),
        'teste' => str_starts_with($t, 'TEST-') || stripos((string)($j['nickname'] ?? ''), 'TEST') === 0 || in_array('test_user', (array)($j['tags'] ?? []), true)], JSON_UNESCAPED_UNICODE));
    regras(['pix_modo' => 'mp']);
    mp_anotar('');
    registrar('Conectou o Mercado Pago', $nome, (int)$u['id']);
    return p_pix($d, $u);
}
function p_pix_testar(array $d, array $u): array
{
    if (mp_token() === '') throw new Aviso('Conecte o Mercado Pago de novo.');
    $r = mp_falar('GET', '/users/me');
    if ($r['http'] !== 200) { mp_anotar(mp_motivo($r)); throw new Aviso(mp_motivo($r)); }
    mp_anotar('');
    return p_pix($d, $u);
}
function p_pix_desconectar(array $d, array $u): array
{
    if (regras()['cobranca'] && regras()['pix']['chave'] === '') throw new Aviso('A cobrança está ligada. Desligue antes.');
    foreach (linhas("SELECT * FROM cobrancas WHERE situacao='aguardando' AND expira_em > ? LIMIT 20", [agora()]) as $c) cobranca_cancelar($c);
    q("DELETE FROM sistema WHERE chave IN ('mp_conta', 'mp_erro')");
    registrar('Desconectou o Mercado Pago', '', (int)$u['id']);
    return p_pix($d, $u);
}
function p_pix_opcoes(array $d, array $u): array
{
    $n = [];
    if (in_array($d['modo'] ?? '', ['mp', 'chave'], true)) {
        if ($d['modo'] === 'chave' && regras()['pix']['chave'] === '') throw new Aviso('Informe a chave Pix antes.');
        if ($d['modo'] === 'mp' && mp_token() === '') throw new Aviso('Conecte o Mercado Pago antes.');
        $n['pix_modo'] = $d['modo'];
    }
    if (in_array($v = numero($d, 'validade'), PIX_VALIDADES, true)) $n['pix_validade'] = $v;
    regras($n);
    if (isset($n['pix_modo'])) registrar('Mudou: Pix', $n['pix_modo'] === 'mp' ? 'Automático' : 'Chave', (int)$u['id']);
    return p_pix($d, $u);
}
