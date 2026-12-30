<?php
declare(strict_types=1);

const TIPOS_CONTA = ['corrente', 'carteira', 'poupanca', 'investimento', 'outra'];
const FREQUENCIAS = ['semanal', 'quinzenal', 'mensal', 'bimestral', 'trimestral', 'semestral', 'anual'];

/* ---------- contas e categorias ---------- */
function cadastro(int $perfil): array
{
    $contas = linhas("SELECT c.id, c.nome, c.tipo, c.cor, c.no_total, c.arquivada, c.dono_id, c.espelho_de AS espelho, c.saldo_inicial +
            COALESCE((SELECT SUM(CASE WHEN tipo='receita' THEN valor ELSE -valor END) FROM lancamentos l WHERE l.conta_id=c.id AND l.excluido=0 AND l.pago=1),0) +
            COALESCE((SELECT SUM(valor) FROM lancamentos t WHERE t.conta_destino_id=c.id AND t.excluido=0 AND t.pago=1),0) AS saldo
        FROM contas c WHERE c.perfil_id=? ORDER BY c.arquivada, c.ordem, c.id", [$perfil]);
    foreach ($contas as &$c) { $c['saldo'] = (int)$c['saldo']; $c['no_total'] = (bool)$c['no_total']; $c['arquivada'] = (bool)$c['arquivada']; }
    $cats = linhas('SELECT id, pai_id, tipo, nome, icone, cor, arquivada FROM categorias WHERE perfil_id=? ORDER BY arquivada, id', [$perfil]);
    foreach ($cats as &$k) $k['arquivada'] = (bool)$k['arquivada'];
    return ['contas' => $contas, 'categorias' => $cats, 'cartoes' => cartoes_de($perfil), 'objetivos' => objetivos_de($perfil), 'divisao' => dois_resumo($perfil), 'espelho' => espelho_resumo($perfil), 'importar' => ex_quantos($perfil)];
}
function conta_do_perfil(int $perfil, mixed $id, string $campo = 'conta_id'): array
{
    $c = linha('SELECT * FROM contas WHERE id=? AND perfil_id=?', [(int)$id, $perfil]) ?? throw new Aviso('Escolha a conta.', $campo);
    if ($c['espelho_de']) throw new Aviso('Esta conta vem do Pessoal. Use por lá.', $campo);
    return $c;
}
function r_conta_salvar(array $d, array $u, int $perfil): array
{
    $c = ['nome' => txt($d, 'nome', 60, true, 'Nome'), 'tipo' => in_array($d['tipo'] ?? '', TIPOS_CONTA, true) ? $d['tipo'] : 'corrente',
        'cor' => cor_ok($d['cor'] ?? null), 'no_total' => (int)($d['no_total'] ?? true)] + dono_ler($d, $perfil);
    $saldo = numero($d, 'saldo');
    if (!empty($d['id'])) {
        $a = conta_do_perfil($perfil, $d['id'], 'nome');
        transacao(function () use ($a, $c, $d, $saldo, $u) {
            alterar('contas', $c, 'id=?', [$a['id']]);
            // Só quando a pessoa mexeu no saldo: a tela pode estar com um valor antigo.
            if (($d['saldo'] ?? null) !== null) conta_ajustar($a, $saldo, (int)$u['id']);
        });
    } else {
        inserir('contas', $c + ['perfil_id' => $perfil, 'saldo_inicial' => $saldo, 'criado_em' => agora(), 'ordem' => (int)um('SELECT COALESCE(MAX(ordem),0)+1 FROM contas WHERE perfil_id=?', [$perfil])]);
    }
    return cadastro($perfil);
}
function r_conta_apagar(array $d, array $u, int $perfil): array
{
    $c = conta_do_perfil($perfil, $d['id'] ?? 0);
    if ((int)um('SELECT COUNT(*) FROM contas WHERE perfil_id=? AND arquivada=0 AND espelho_de IS NULL AND id<>?', [$perfil, $c['id']]) === 0) throw new Aviso('Deixe pelo menos uma conta ativa.');
    if ($k = um('SELECT nome FROM cartoes WHERE conta_id=? AND arquivado=0 LIMIT 1', [$c['id']])) throw new Aviso("O cartão $k é pago por esta conta. Troque a conta dele antes.");
    if ($k = um('SELECT nome FROM objetivos WHERE conta_id=? AND arquivado=0 LIMIT 1', [$c['id']])) throw new Aviso("O objetivo $k guarda dinheiro nesta conta. Troque a conta dele antes.");
    if (um('SELECT 1 FROM lancamentos WHERE (conta_id=? OR conta_destino_id=?) AND excluido=0 LIMIT 1', [$c['id'], $c['id']])) alterar('contas', ['arquivada' => 1], 'id=?', [$c['id']]);
    else {
        q('DELETE FROM contas WHERE id=?', [$c['id']]);
        q('DELETE FROM saldos WHERE conta_id=?', [$c['id']]);
    }
    return cadastro($perfil);
}
function r_conta_reativar(array $d, array $u, int $perfil): array
{
    alterar('contas', ['arquivada' => 0], 'espelho_de IS NULL AND id=? AND perfil_id=?', [numero($d, 'id'), $perfil]);
    return cadastro($perfil);
}

function r_categoria_salvar(array $d, array $u, int $perfil): array
{
    $tipo = ($d['tipo'] ?? '') === 'receita' ? 'receita' : 'despesa';
    $c = ['nome' => txt($d, 'nome', 60, true, 'Nome'), 'icone' => icone_ok($d['icone'] ?? null, 'tag'), 'cor' => cor_ok($d['cor'] ?? null), 'pai_id' => null];
    $id = numero($d, 'id');
    if ($pai = numero($d, 'pai_id')) {
        $p = linha('SELECT * FROM categorias WHERE id=? AND perfil_id=? AND tipo=? AND pai_id IS NULL', [$pai, $perfil, $tipo]);
        if (!$p || $pai === $id) throw new Aviso('Categoria principal inválida.', 'pai_id');
        if ($id && um('SELECT 1 FROM categorias WHERE pai_id=? LIMIT 1', [$id])) throw new Aviso('Esta categoria já tem subcategorias.', 'pai_id');
        $c['pai_id'] = $pai;
    }
    if ($id) {
        alterar('categorias', $c, 'id=? AND perfil_id=?', [$id, $perfil]);
        q('UPDATE categorias SET cor=? WHERE pai_id=? AND perfil_id=?', [$c['cor'], $id, $perfil]);
    } else inserir('categorias', $c + ['tipo' => $tipo, 'perfil_id' => $perfil]);
    return cadastro($perfil);
}
function r_categoria_apagar(array $d, array $u, int $perfil): array
{
    $id = numero($d, 'id');
    $ids = [$id, ...array_column(linhas('SELECT id FROM categorias WHERE pai_id=? AND perfil_id=?', [$id, $perfil]), 'id')];
    $in = implode(',', array_map('intval', $ids));
    if (um("SELECT 1 FROM lancamentos WHERE categoria_id IN ($in) AND perfil_id=? AND excluido=0 LIMIT 1", [$perfil])) q("UPDATE categorias SET arquivada=1 WHERE id IN ($in) AND perfil_id=?", [$perfil]);
    else q("DELETE FROM categorias WHERE id IN ($in) AND perfil_id=?", [$perfil]);
    foreach (linhas("SELECT DISTINCT categoria_id c FROM orcamentos WHERE categoria_id IN ($in) AND perfil_id=?", [$perfil]) as $o) orcamento_gravar($perfil, $o['c'], date('Y-m'), 0, false);
    return cadastro($perfil);
}
function r_categoria_reativar(array $d, array $u, int $perfil): array
{
    alterar('categorias', ['arquivada' => 0], '(id=? OR pai_id=?) AND perfil_id=?', [numero($d, 'id'), numero($d, 'id'), $perfil]);
    return cadastro($perfil);
}

/* ---------- repetição ---------- */
function data_na_serie(string $ancora, string $freq, int $k): string
{
    $a = new DateTimeImmutable($ancora);
    if ($freq === 'semanal') return $a->modify(($k * 7) . ' days')->format('Y-m-d');
    if ($freq === 'quinzenal') return $a->modify(($k * 14) . ' days')->format('Y-m-d');
    $m = $k * ['mensal' => 1, 'bimestral' => 2, 'trimestral' => 3, 'semestral' => 6, 'anual' => 12][$freq];
    $mes = $a->modify('first day of this month')->modify("$m months");
    return $mes->format('Y-m-') . str_pad((string)min((int)$a->format('d'), (int)$mes->format('t')), 2, '0', STR_PAD_LEFT);
}
/** Cria as próximas ocorrências das fixas até a data pedida. */
function series_garantir(int $perfil, string $ate): void
{
    // O Conjunto também espera as fixas de quem envia do Pessoal para ele.
    foreach (espelhos('para', $perfil) as $e) series_garantir((int)$e['de_perfil'], $ate);
    $ate = min($ate, date('Y-m-d', strtotime('+5 years')));
    $nasceu = false;
    foreach (linhas("SELECT * FROM series WHERE perfil_id=? AND repeticao='fixa' AND proxima IS NOT NULL AND proxima<=?", [$perfil, $ate]) as $s) {
        $n = $s['proximo_n'];
        $data = $s['proxima'];
        $c = $s['cartao_id'] ? cartao_do_perfil($perfil, $s['cartao_id']) : null;
        for ($i = 0; $i < 400 && $data <= $ate && (!$s['fim'] || $data <= $s['fim']); $i++) {
            $fat = $c ? mes_mais(fatura_da_compra($c, $data), $s['fatura_desloc']) : null;
            inserir('lancamentos', ['perfil_id' => $perfil, 'tipo' => $s['tipo'], 'descricao' => $s['descricao'], 'valor' => $s['valor'], 'data' => $data, 'ref' => $c ? fatura_vence($c, $fat) : $data,
                'cartao_id' => $s['cartao_id'], 'fatura' => $fat, 'objetivo_id' => $s['objetivo_id'],
                'conta_id' => $s['conta_id'], 'conta_destino_id' => $s['conta_destino_id'], 'categoria_id' => $s['categoria_id'], 'serie_id' => $s['id'], 'numero' => $n, 'pagou_id' => $s['pagou_id'], 'divide' => $s['divide'], 'parte_id' => $s['parte_id'], 'parte' => $s['parte'], 'so_pessoal' => $s['so_pessoal'],
                'obs' => $s['obs'], 'criado_por' => $s['criado_por'], 'criado_em' => agora(), 'alterado_em' => agora()], 'INSERT IGNORE');
            $nasceu = true;
            $n++;
            $data = data_na_serie($s['ancora'], $s['frequencia'], $n - $s['ancora_n']);
        }
        alterar('series', ['proximo_n' => $n, 'proxima' => $s['fim'] && $data > $s['fim'] ? null : $data], 'id=?', [$s['id']]);
    }
    if ($nasceu) espelho_depois($perfil);
}

/* ---------- lançamentos ---------- */
function valor_ok(int $valor): int
{
    if ($valor <= 0) throw new Aviso('Informe o valor.', 'valor');
    if ($valor > 99_999_999_999) throw new Aviso('Valor alto demais.', 'valor');
    return $valor;
}
function lanc_campos(array $d, int $perfil): array
{
    $tipo = in_array($d['tipo'] ?? '', ['receita', 'despesa', 'transferencia'], true) ? $d['tipo'] : 'despesa';
    $valor = valor_ok(numero($d, 'valor'));
    $cartao = $tipo === 'despesa' && !empty($d['cartao_id']) ? cartao_do_perfil($perfil, $d['cartao_id']) : null;
    $conta = $cartao ? ['id' => $cartao['conta_id']] : conta_do_perfil($perfil, $d['conta_id'] ?? 0);
    if ($cartao && !empty($d['estorno'])) $valor = -$valor;   // devolução na fatura
    $destino = $cat = null;
    if ($tipo === 'transferencia') {
        $destino = conta_do_perfil($perfil, $d['conta_destino_id'] ?? 0, 'conta_destino_id')['id'];
        if ($destino === $conta['id']) throw new Aviso('Escolha contas diferentes.', 'conta_destino_id');
    } elseif ($id = numero($d, 'categoria_id')) {
        $cat = linha('SELECT id, nome FROM categorias WHERE id=? AND perfil_id=? AND tipo=?', [$id, $perfil, $tipo]) ?? throw new Aviso('Categoria inválida.', 'categoria_id');
    }
    return ['tipo' => $tipo, 'valor' => $valor, 'cartao_id' => $cartao['id'] ?? null, 'conta_id' => $conta['id'], 'conta_destino_id' => $destino, 'categoria_id' => $cat['id'] ?? null,
        'descricao' => txt($d, 'descricao') ?: ($cat['nome'] ?? ['receita' => 'Receita', 'despesa' => 'Despesa', 'transferencia' => 'Transferência'][$tipo]), 'obs' => txt($d, 'obs', 500)] + ($tipo === 'despesa' ? dois_campos($d, $perfil) : []) + (array_key_exists('so_pessoal', $d) && espelhos('de', $perfil) ? ['so_pessoal' => (int)!empty($d['so_pessoal'])] : []);
}
function pagamento(array $d, string $data): array
{
    $pago = !empty($d['pago']);
    $em = $pago ? min(!empty($d['pago_em']) ? data_ok($d['pago_em'], 'pago_em') : $data, hoje()) : null;
    return ['pago' => (int)$pago, 'pago_em' => $em, 'ref' => $em ?? $data];
}
/** Pago e data que vale no saldo: na conta segue o pagamento; no cartão segue a fatura. */
function situacao(array $campos, array $d, string $data, int $perfil, ?array $antigo = null, ?string $fatura = null): array
{
    if (!$campos['cartao_id']) return pagamento($d, $data) + ['fatura' => null];
    $c = cartao_do_perfil($perfil, $campos['cartao_id']);
    $fatura ??= fatura_ok($d['fatura'] ?? null) ?? fatura_da_compra($c, $data);
    // Já estava nessa fatura e ela foi paga: continua paga.
    if ($antigo && $antigo['pago'] && $antigo['cartao_id'] === $c['id'] && $antigo['fatura'] === $fatura)
        return ['pago' => 1, 'pago_em' => $antigo['pago_em'], 'ref' => $antigo['ref'], 'fatura' => $fatura, 'conta_id' => $antigo['conta_id']];
    return ['pago' => 0, 'pago_em' => null, 'ref' => fatura_vence($c, $fatura), 'fatura' => $fatura];
}
/** Guarda quem marcou como pago. Quem já tinha pago continua sendo quem pagou. */
function quem_marcou(array $sit, ?array $antigo, array $u): array
{
    return ['pago_por' => !$sit['pago'] ? null : ($antigo && $antigo['pago'] ? $antigo['pago_por'] : $u['id'])];
}
function lanc_do_perfil(int $perfil, mixed $id): array
{
    return linha('SELECT * FROM lancamentos WHERE id=? AND perfil_id=? AND excluido=0', [(int)$id, $perfil]) ?? throw new Aviso('Este lançamento não existe mais.');
}

function r_lancamento_salvar(array $d, array $u, int $perfil): array
{
    $id = null;
    $mes = lanc_salvar($d, $u, $perfil, [], $id);
    if (!empty($d['importado'])) ex_marcar($perfil, numero($d, 'importado'), $id);
    if (is_array($d['ligar'] ?? null)) consumo_ligar($perfil, (string)($d['ligar']['de'] ?? ''), numero($d['ligar'], 'id'), $id);
    $alerta = ($d['tipo'] ?? '') === 'despesa' && numero($d, 'categoria_id') ? orcamento_alerta($perfil, numero($d, 'categoria_id'), $mes) : null;
    if (empty($d['id'])) novidade($perfil, (int)$u['id'], 'lanc', (string)$id, ($d['repeticao'] ?? '') === 'parcelada' ? ['parcelas' => numero($d, 'parcelas') - max(1, numero($d, 'parcela_inicial')) + 1] : []);
    novidade_orcamento($perfil, (int)$u['id'], $alerta, $mes);
    return cadastro($perfil) + ['alerta' => $alerta, 'id' => $id];
}
/** Grava e devolve o mês em que o lançamento pesa. $extra liga a transferência a um objetivo; $id recebe o número do lançamento. */
function lanc_salvar(array $d, array $u, int $perfil, array $extra = [], ?int &$id = null): string
{
    $sit = null;
    $campos = lanc_campos($d, $perfil);
    $data = data_ok($d['data'] ?? '');
    $rep = in_array($d['repeticao'] ?? '', ['fixa', 'parcelada'], true) ? $d['repeticao'] : 'unica';
    $freq = in_array($d['frequencia'] ?? '', FREQUENCIAS, true) ? $d['frequencia'] : 'mensal';
    $antigo = !empty($d['id']) ? lanc_do_perfil($perfil, $d['id']) : null;
    if ($antigo) { acerto_travar($antigo); espelho_travar($antigo); }
    if ($antigo && $antigo['parte_de'] && $rep !== 'unica') throw new Aviso('Este é um pagamento parcial e não repete. Mude pelo lançamento de origem.');

    if ($antigo && $antigo['objetivo_id']) $extra = ['objetivo_id' => $antigo['objetivo_id'], 'objetivo_sinal' => $antigo['objetivo_sinal']];

    transacao(function () use ($campos, $data, $rep, $freq, $antigo, $d, $u, $perfil, $extra, &$sit, &$id) {
        $id = $antigo['id'] ?? null;
        $novo = ['alterado_em' => agora()];
        if ($antigo && ($antigo['serie_id'] || $rep === 'unica')) {
            $escopo = $antigo['serie_id'] && in_array($d['escopo'] ?? '', ['proximos', 'todos'], true) ? $d['escopo'] : 'este';
            $sit = situacao($campos, $d, $data, $perfil, $antigo);
            $sit += quem_marcou($sit, $antigo, $u);
            $novoValor = $campos['valor'] !== $antigo['valor'];
            if ($novoValor) parte_acertar($antigo, $campos['valor']);
            // Mudou só este (ou daqui em diante): é reajuste, e o relatório mostra. Sem repetição, é correção.
            $prev = $novoValor && ($antigo['serie_id'] || $antigo['previsto'] !== null) ? previsto_novo($antigo, $campos['valor'], $escopo) : [];
            alterar('lancamentos', $sit + $campos + $prev + ['data' => $data] + $novo, 'id=?', [$antigo['id']]);
            if ($escopo === 'este') return;
            $s = linha('SELECT * FROM series WHERE id=?', [$antigo['serie_id']]);
            $n = $antigo['numero'];
            $c = $campos['cartao_id'] ? cartao_do_perfil($perfil, $campos['cartao_id']) : null;
            $parcelada = $s['repeticao'] === 'parcelada';
            $desloc = $c ? meses_entre(fatura_da_compra($c, $data), $sit['fatura']) : 0;
            $remarcar = $data !== $antigo['data'] || $campos['cartao_id'] !== $antigo['cartao_id'];
            foreach (linhas('SELECT id, numero, data, pago, cartao_id FROM lancamentos WHERE serie_id=? AND excluido=0 AND id<>?' . ($escopo === 'proximos' ? ' AND numero>' . (int)$n : ''), [$s['id'], $antigo['id']]) as $o) {
                // O que já foi pago guarda a data e de onde saiu o dinheiro.
                if ($novoValor) $novo['previsto'] = null;
                if ($o['pago']) {
                    $so = array_diff_key($campos, ['pagou_id' => 1] + ($o['cartao_id'] || $c ? ['conta_id' => 1, 'cartao_id' => 1] : []));
                    alterar('lancamentos', $so + $novo, 'id=?', [$o['id']]);
                    continue;
                }
                $dt = !$remarcar ? $o['data'] : ($c && $parcelada ? $data : data_na_serie($data, $s['frequencia'], $o['numero'] - $n));
                $fat = !$c ? null : ($parcelada ? mes_mais($sit['fatura'], $o['numero'] - $n) : mes_mais(fatura_da_compra($c, $dt), $desloc));
                alterar('lancamentos', ['data' => $dt, 'fatura' => $fat, 'ref' => $c ? fatura_vence($c, $fat) : $dt] + $campos + $novo, 'id=?', [$o['id']]);
            }
            $serie = $campos + ['fatura_desloc' => $desloc];
            if ($data !== $antigo['data']) {
                $serie += ['ancora' => $data, 'ancora_n' => $n];
                if (!$parcelada && $s['proxima']) $serie['proxima'] = data_na_serie($data, $s['frequencia'], $s['proximo_n'] - $n);
            }
            alterar('series', $serie, 'id=?', [$s['id']]);
            return;
        }
        $base = $campos + $extra + ['perfil_id' => $perfil, 'criado_por' => $antigo['criado_por'] ?? $u['id'], 'criado_em' => $antigo['criado_em'] ?? agora()] + $novo;
        $sit = situacao($campos, $d, $data, $perfil, $antigo);
        $sit += quem_marcou($sit, $antigo, $u);
        if ($antigo) q('DELETE FROM lancamentos WHERE id=?', [$antigo['id']]);
        if ($rep === 'unica') {
            $id = lanc_no_lugar(inserir('lancamentos', $sit + $base + ['data' => $data]), $antigo);
            return;
        }
        $c = $campos['cartao_id'] ? cartao_do_perfil($perfil, $campos['cartao_id']) : null;
        $serie = $campos + ['objetivo_id' => $extra['objetivo_id'] ?? null, 'perfil_id' => $perfil, 'repeticao' => $rep, 'criado_por' => $u['id'], 'fatura_desloc' => $c ? meses_entre(fatura_da_compra($c, $data), $sit['fatura']) : 0];
        if ($rep === 'fixa') {
            $sid = inserir('series', $serie + ['frequencia' => $freq, 'ancora' => $data, 'ancora_n' => 1, 'proximo_n' => 2, 'proxima' => data_na_serie($data, $freq, 1)]);
            $id = lanc_no_lugar(inserir('lancamentos', $sit + $base + ['data' => $data, 'serie_id' => $sid, 'numero' => 1]), $antigo);
            return;
        }
        if ($c) $freq = 'mensal';   // no cartão cada parcela cai em uma fatura
        $total = numero($d, 'parcelas');
        $de = max(1, numero($d, 'parcela_inicial'));
        if ($total < 2 || $total > 420) throw new Aviso('Use de 2 a 420 parcelas.', 'parcelas');
        if ($de > $total) throw new Aviso('A parcela inicial passa do total.', 'parcela_inicial');
        $sinal = $campos['valor'] < 0 ? -1 : 1;
        $inteiro = abs($campos['valor']);
        $porParcela = ($d['valor_modo'] ?? '') === 'parcela';
        $cada = $porParcela ? $inteiro : intdiv($inteiro, $total);
        $sobra = $porParcela ? 0 : $inteiro % $total;
        if ($cada <= 0) throw new Aviso('Valor baixo demais para dividir.', 'valor');
        $sid = inserir('series', ['valor' => $sinal * $cada] + $serie + ['frequencia' => $freq, 'ancora' => $data, 'ancora_n' => $de, 'total' => $total]);
        for ($n = $de; $n <= $total; $n++) {
            $dt = $c ? $data : data_na_serie($data, $freq, $n - $de);
            $fat = $c ? mes_mais($sit['fatura'], $n - $de) : null;
            $novoId = inserir('lancamentos', ['valor' => $sinal * ($cada + ($n <= $sobra ? 1 : 0))] + ($n === $de ? $sit : ['pago' => 0, 'pago_em' => null, 'ref' => $c ? fatura_vence($c, $fat) : $dt, 'fatura' => $fat])
                + $base + ['data' => $dt, 'serie_id' => $sid, 'numero' => $n]);
            if ($n === $de) $id = lanc_no_lugar($novoId, $antigo);
        }
    });
    return substr($sit['ref'], 0, 7);
}
/** Virou fixo ou parcelado: o que estava preso ao lançamento antigo passa para o novo. */
function lanc_no_lugar(int $novo, ?array $antigo): int
{
    if ($antigo) foreach (['comprovantes', 'importados', ...CONSUMO_DE] as $t) alterar($t, ['lancamento_id' => $novo], 'lancamento_id=?', [$antigo['id']]);
    if ($antigo) foreach (['espelho_de', 'parte_de'] as $k) alterar('lancamentos', [$k => $novo], "$k=?", [$antigo['id']]);
    return $novo;
}
/** Muda só o valor. A data, a conta e o que já foi pago continuam como estão. */
function r_lancamento_valor(array $d, array $u, int $perfil): array
{
    $l = lanc_do_perfil($perfil, $d['id'] ?? 0);
    acerto_travar($l);
    espelho_travar($l);
    if ($l['especie'] !== '') throw new Aviso('O valor deste muda pela fatura.');
    $valor = valor_ok(numero($d, 'valor'));
    if ($l['valor'] < 0) $valor = -$valor;   // devolução na fatura continua devolução
    $escopo = $l['serie_id'] && in_array($d['escopo'] ?? '', ['proximos', 'todos'], true) ? $d['escopo'] : 'este';
    transacao(function () use ($l, $valor, $escopo) {
        parte_acertar($l, $valor);
        $novo = ['valor' => $valor, 'alterado_em' => agora()];
        alterar('lancamentos', $novo + ($l['serie_id'] || $l['previsto'] !== null ? previsto_novo($l, $valor, $escopo) : []), 'id=?', [$l['id']]);
        if ($escopo === 'este') return;
        alterar('lancamentos', $novo + ['previsto' => null], 'serie_id=? AND excluido=0' . ($escopo === 'proximos' ? ' AND numero>' . (int)$l['numero'] : ' AND numero<>' . (int)$l['numero']), [$l['serie_id']]);
        alterar('series', ['valor' => $valor], 'id=?', [$l['serie_id']]);
    });
    $mes = substr($l['ref'], 0, 7);
    $alerta = $l['tipo'] === 'despesa' && $l['categoria_id'] ? orcamento_alerta($perfil, (int)$l['categoria_id'], $mes) : null;
    novidade_orcamento($perfil, (int)$u['id'], $alerta, $mes);
    return cadastro($perfil) + ['alerta' => $alerta];
}
function r_lancamento_apagar(array $d, array $u, int $perfil): array
{
    $l = lanc_do_perfil($perfil, $d['id'] ?? 0);
    acerto_travar($l);
    espelho_travar($l);
    $escopo = $l['serie_id'] && in_array($d['escopo'] ?? '', ['proximos', 'todos'], true) ? $d['escopo'] : 'este';
    $lote = sorteio(12);
    $guardar = ['ids' => [$l['id']]];
    transacao(function () use ($l, $d, $escopo, $lote, &$guardar, $perfil) {
        if ($escopo !== 'este') {
            $s = linha('SELECT * FROM series WHERE id=?', [$l['serie_id']]);
            $guardar = ['serie' => $s['id'], 'fim' => $s['fim'], 'proxima' => $s['proxima'],
                'ids' => array_column(linhas('SELECT id FROM lancamentos WHERE serie_id=? AND excluido=0' . ($escopo === 'proximos' ? ' AND numero>=' . (int)$l['numero'] : ''), [$s['id']]), 'id')];
            alterar('series', ['proxima' => null], 'id=?', [$s['id']]);
        }
        // Pagamentos parciais: vão junto quando a pessoa apaga tudo. Apagar só uma parte devolve o valor para o que falta.
        if ($escopo !== 'este' || !empty($d['partes'])) array_push($guardar['ids'], ...array_column(linhas('SELECT id FROM lancamentos WHERE excluido=0 AND parte_de IN (' . implode(',', array_map('intval', $guardar['ids'])) . ')'), 'id'));
        if ($l['pago'] && ($o = parte_origem($l))) {
            $guardar['parte'] = ['id' => $o['id'], 'valor' => $l['valor']];
            alterar('lancamentos', ['valor' => $o['valor'] + $l['valor'], 'alterado_em' => agora()], 'id=?', [$o['id']]);
        }
        q('UPDATE lancamentos SET excluido=1 WHERE id IN (' . implode(',', array_map('intval', $guardar['ids'])) . ') AND perfil_id=?', [$perfil]);
        q('DELETE FROM desfazer WHERE criado_em < ?', [date('Y-m-d H:i:s', time() - 7 * 86400)]);
        inserir('desfazer', ['id' => $lote, 'perfil_id' => $perfil, 'dados' => json_encode($guardar), 'criado_em' => agora()]);
    });
    return cadastro($perfil) + ['lote' => $lote, 'quantos' => count($guardar['ids']), 'ajustadas' => saldo_apagados($perfil, $guardar['ids'])];
}
function r_lancamento_desfazer(array $d, array $u, int $perfil): array
{
    $r = linha('SELECT * FROM desfazer WHERE id=? AND perfil_id=?', [(string)($d['lote'] ?? ''), $perfil]) ?? throw new Aviso('Não dá mais para desfazer.');
    $g = json_decode($r['dados'], true);
    transacao(function () use ($g, $r, $perfil) {
        if (!empty($g['parte'])) {
            $o = linha('SELECT * FROM lancamentos WHERE id=? AND perfil_id=? AND excluido=0 AND pago=0', [$g['parte']['id'], $perfil]);
            if (!$o || $o['valor'] <= $g['parte']['valor']) throw new Aviso('O que faltava já mudou. Confirme o pagamento de novo.');
            alterar('lancamentos', ['valor' => $o['valor'] - $g['parte']['valor'], 'alterado_em' => agora()], 'id=?', [$o['id']]);
        }
        q('UPDATE lancamentos SET excluido=0 WHERE id IN (' . implode(',', array_map('intval', $g['ids'])) . ') AND perfil_id=?', [$perfil]);
        if (!empty($g['saldo'])) saldo_desfazer($perfil, (int)$g['saldo']);
        if (!empty($g['serie'])) alterar('series', ['fim' => $g['fim'], 'proxima' => $g['proxima']], 'id=? AND perfil_id=?', [$g['serie'], $perfil]);
        q('DELETE FROM desfazer WHERE id=?', [$r['id']]);
    });
    return cadastro($perfil);
}

const LANC_SELECT = "SELECT l.id, l.tipo, l.descricao, l.valor, l.data, l.pago, l.pago_em, l.ref, l.conta_id, l.conta_destino_id, l.categoria_id, l.cartao_id, l.fatura, l.especie, l.objetivo_id, l.numero, l.obs, l.criado_por, l.pago_por, l.pagou_id, l.divide, l.parte_id, l.parte, l.so_pessoal, l.espelho_de, l.previsto, l.parte_de, (SELECT CAST(SUM(pp.valor) AS SIGNED) FROM lancamentos pp WHERE pp.parte_de=l.id AND pp.excluido=0) AS parcial, (SELECT x.usuario_id FROM espelhos x WHERE x.id=l.espelho_id) AS espelho, (SELECT COUNT(*) FROM comprovantes k WHERE k.lancamento_id=l.id) anexos,
    s.repeticao, s.frequencia, s.total FROM lancamentos l LEFT JOIN series s ON s.id=COALESCE(l.serie_id, l.espelho_serie) WHERE l.perfil_id=? AND l.excluido=0";

function mes_limites(array $d): array
{
    $m = (string)($d['mes'] ?? '');
    if (!preg_match('/^20\d\d-(0[1-9]|1[0-2])$/', $m)) $m = date('Y-m');
    return [$m, "$m-01", date('Y-m-t', strtotime("$m-01"))];
}
function r_lancamentos(array $d, array $u, int $perfil): array
{
    [$m, $ini, $fim] = mes_limites($d);
    series_garantir($perfil, $fim);
    return ['mes' => $m, 'lista' => linhas(LANC_SELECT . ' AND l.ref BETWEEN ? AND ? ORDER BY l.ref DESC, l.id DESC', [$perfil, $ini, $fim]),
        'atrasados' => $m === date('Y-m') ? linhas(LANC_SELECT . ' AND l.pago=0 AND l.ref < ? ORDER BY l.ref, l.id', [$perfil, $ini]) : []];
}
/** Quanto cada categoria principal somou nos últimos 6 meses. */
function r_categorias_meses(array $d, array $u, int $perfil): array
{
    [$m, $ini, $fim] = mes_limites($d);
    $meses = array_map(fn($n) => mes_mais($m, $n), range(-5, 0));
    $r = [];
    foreach (linhas("SELECT COALESCE(c.pai_id, c.id, 0) id, LEFT(l.ref,7) m, SUM(l.valor) v FROM lancamentos l LEFT JOIN categorias c ON c.id=l.categoria_id
        WHERE l.perfil_id=? AND l.excluido=0 AND l.especie='' AND l.tipo<>'transferencia' AND l.ref BETWEEN ? AND ? GROUP BY COALESCE(c.pai_id, c.id, 0), LEFT(l.ref,7)", [$perfil, "$meses[0]-01", $fim]) as $x) {
        $r[$x['id']] ??= array_fill(0, 6, 0);
        $r[$x['id']][array_search($x['m'], $meses, true)] = (int)$x['v'];
    }
    return ['meses' => $meses, 'somas' => (object)$r];
}
function r_buscar(array $d, array $u, int $perfil): array
{
    $t = txt($d, 'q', 60);
    if (mb_strlen($t) < 2) return ['lista' => []];
    return ['lista' => linhas(LANC_SELECT . " AND l.especie<>'pagamento' AND l.descricao LIKE ? ORDER BY l.data DESC, l.id DESC LIMIT 80", [$perfil, '%' . addcslashes($t, '%_\\') . '%'])];
}
/** Lançamentos parecidos, para completar descrição, categoria e conta. */
function r_sugestoes(array $d, array $u, int $perfil): array
{
    $t = txt($d, 'q', 60);
    $tipo = ($d['tipo'] ?? '') === 'receita' ? 'receita' : 'despesa';
    return ['lista' => mb_strlen($t) < 2 ? [] : linhas("SELECT descricao, categoria_id, conta_id, cartao_id FROM lancamentos WHERE id IN
        (SELECT MAX(id) FROM lancamentos WHERE perfil_id=? AND excluido=0 AND especie='' AND tipo=? AND descricao LIKE ? GROUP BY descricao) ORDER BY id DESC LIMIT 5", [$perfil, $tipo, addcslashes($t, '%_\\') . '%'])];
}

/* ---------- painel do mês ---------- */
function r_resumo(array $d, array $u, int $perfil): array
{
    [$m, $ini, $fim] = mes_limites($d);
    series_garantir($perfil, $fim);
    $atual = date('Y-m');
    $futuro = $m > $atual;
    $hoje = hoje();

    // Um movimento por conta; a transferência vira saída de uma e entrada na outra.
    $mov = "SELECT conta_id c, tipo t, CASE WHEN tipo='receita' THEN valor ELSE -valor END v, pago, ref FROM lancamentos WHERE perfil_id=? AND excluido=0
        UNION ALL SELECT conta_destino_id, 'entrada', valor, pago, ref FROM lancamentos WHERE perfil_id=? AND excluido=0 AND tipo='transferencia'";
    $som = fn(string $c) => "COALESCE(SUM(CASE WHEN $c THEN v ELSE 0 END),0)";
    $por = [];
    foreach (linhas("SELECT c, {$som("ref<'$ini' AND pago=1")} pa, {$som("ref<'$ini' AND pago=0")} na, {$som("ref>='$ini' AND pago=1")} pm, {$som("ref>='$ini' AND pago=0")} nm,
        {$som("ref>='$ini' AND t='receita' AND pago=1")} rec, {$som("ref>='$ini' AND t='despesa' AND pago=1")} des
        FROM ($mov) x WHERE ref<='$fim' GROUP BY c", [$perfil, $perfil]) as $r) $por[$r['c']] = array_map('intval', $r);

    $contas = [];
    $tot = ['inicial' => 0, 'saldo' => 0, 'previsto' => 0];
    $foraDoTotal = [];
    foreach (linhas('SELECT id, nome, tipo, cor, no_total, arquivada, saldo_inicial FROM contas WHERE perfil_id=? ORDER BY ordem, id', [$perfil]) as $c) {
        $x = $por[$c['id']] ?? ['pa' => 0, 'na' => 0, 'pm' => 0, 'nm' => 0, 'rec' => 0, 'des' => 0];
        $inicial = $c['saldo_inicial'] + $x['pa'] + ($futuro ? $x['na'] : 0);
        $saldo = $inicial + $x['pm'];
        $previsto = $saldo + $x['nm'] + ($futuro ? 0 : $x['na']);
        if ($c['no_total']) { $tot['inicial'] += $inicial; $tot['saldo'] += $saldo; $tot['previsto'] += $previsto; } else $foraDoTotal[] = $c['id'];
        if (!$c['arquivada'] || $saldo || $previsto) $contas[] = ['id' => $c['id'], 'nome' => $c['nome'], 'tipo' => $c['tipo'], 'cor' => $c['cor'], 'no_total' => (bool)$c['no_total'],
            'receitas' => $x['rec'], 'despesas' => -$x['des'], 'saldo' => $saldo, 'previsto' => $previsto];
    }

    // Linha do mês, dia a dia: o que já aconteceu e o que ainda vem.
    $fora = $foraDoTotal ? ' AND c NOT IN (' . implode(',', array_map('intval', $foraDoTotal)) . ')' : '';
    $dias = (int)substr($fim, 8);
    $corte = $m < $atual ? $dias : ($futuro ? 0 : (int)substr($hoje, 8));
    $real = $prev = array_fill(0, $dias + 1, 0);
    foreach (linhas("SELECT ref, pago, SUM(v) v FROM ($mov) x WHERE ref BETWEEN '$ini' AND '$fim'$fora GROUP BY ref, pago", [$perfil, $perfil]) as $r) {
        $dia = (int)substr($r['ref'], 8);
        if ($r['pago']) $real[$dia] += (int)$r['v'];
        else $prev[max($dia, min($corte + 1, $dias))] += (int)$r['v'];
    }
    if (!$futuro) $prev[min($corte + 1, $dias)] += (int)um("SELECT COALESCE(SUM(v),0) FROM ($mov) x WHERE ref<'$ini' AND pago=0$fora", [$perfil, $perfil]);
    $linha = [];
    $s = $tot['inicial'];
    for ($i = 1; $i <= $dias; $i++) $linha[] = $s += $real[$i] + $prev[$i];

    $soma = fn(string $a, string $b) => array_map('intval', linha("SELECT COALESCE(SUM(CASE WHEN tipo='receita' AND pago=1 THEN valor END),0) rec, COALESCE(SUM(CASE WHEN tipo='receita' THEN valor END),0) rec_prev,
        COALESCE(SUM(CASE WHEN tipo='despesa' AND pago=1 THEN valor END),0) des, COALESCE(SUM(CASE WHEN tipo='despesa' THEN valor END),0) des_prev
        FROM lancamentos WHERE perfil_id=? AND excluido=0 AND ref BETWEEN ? AND ?", [$perfil, $a, $b]));
    $antIni = date('Y-m-01', strtotime("$ini -1 month"));

    $fluxo = [];
    $de = date('Y-m-01', strtotime("$ini -5 months"));
    $porMes = [];
    foreach (linhas("SELECT LEFT(ref,7) m, SUM(CASE WHEN tipo='receita' THEN valor ELSE 0 END) r, SUM(CASE WHEN tipo='despesa' THEN valor ELSE 0 END) d FROM lancamentos
        WHERE perfil_id=? AND excluido=0 AND ref BETWEEN ? AND ? GROUP BY LEFT(ref,7)", [$perfil, $de, $fim]) as $r) $porMes[$r['m']] = $r;
    for ($i = 0; $i < 6; $i++) {
        $k = date('Y-m', strtotime("$de +$i months"));
        $fluxo[] = ['mes' => $k, 'receitas' => (int)($porMes[$k]['r'] ?? 0), 'despesas' => (int)($porMes[$k]['d'] ?? 0)];
    }

    $pendentes = linhas(LANC_SELECT . " AND l.pago=0 AND l.tipo<>'transferencia' AND l.ref <= ?" . ($futuro ? " AND l.ref >= '$ini'" : '') . ' ORDER BY l.ref, l.id', [$perfil, $fim]);
    return [
        'mes' => $m, 'futuro' => $futuro, 'fechar' => $m === $atual ? fechamento_lembrar($perfil, (int)$u['id']) : null, 'totais' => $tot, 'linha' => $linha, 'corte' => $corte, 'mov' => $soma($ini, $fim), 'anterior' => $soma($antIni, date('Y-m-t', strtotime($antIni))),
        'contas' => $contas, 'fluxo' => $fluxo, 'notas' => notas_montar($perfil, true), 'energia' => $m === $atual ? luz_no_resumo($perfil) : null, 'combustivel' => $m === $atual ? comb_no_resumo($perfil) : null, 'pendentes' => $pendentes, 'orcamento' => orcamento_mes($perfil, $m), 'dois' => $m === $atual && dois_resumo($perfil) ? dois_saldo($perfil) : null,
        'faturas' => array_map(function ($c) use ($m) { [$t, $f] = fatura_somas($c['id'], $m); return ['cartao_id' => $c['id']] + fatura_dados($c, $m, $t, $f); }, linhas('SELECT * FROM cartoes WHERE perfil_id=? AND arquivado=0 ORDER BY ordem, id', [$perfil])),
        'categorias' => array_map(fn($r) => ['id' => $r['id'], 'pago' => (int)$r['pago'], 'total' => (int)$r['total']],
            linhas("SELECT COALESCE(c.pai_id, c.id) id, SUM(CASE WHEN l.pago=1 THEN l.valor ELSE 0 END) pago, SUM(l.valor) total FROM lancamentos l LEFT JOIN categorias c ON c.id=l.categoria_id
                WHERE l.perfil_id=? AND l.excluido=0 AND l.especie='' AND l.tipo='despesa' AND l.ref BETWEEN ? AND ? GROUP BY COALESCE(c.pai_id, c.id) ORDER BY total DESC", [$perfil, $ini, $fim])),
        'recorrencia' => array_map(fn($r) => ['tipo' => $r['tipo'], 'pago' => (int)$r['pago'], 'total' => (int)$r['total']],
            linhas("SELECT COALESCE(s.repeticao,'variavel') tipo, SUM(CASE WHEN l.pago=1 THEN l.valor ELSE 0 END) pago, SUM(l.valor) total FROM lancamentos l LEFT JOIN series s ON s.id=COALESCE(l.serie_id, l.espelho_serie)
                WHERE l.perfil_id=? AND l.excluido=0 AND l.especie='' AND l.tipo='despesa' AND l.ref BETWEEN ? AND ? GROUP BY COALESCE(s.repeticao,'variavel')", [$perfil, $ini, $fim])),
    ];
}
