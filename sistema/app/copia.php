<?php
declare(strict_types=1);
/* Cópia de segurança de cada pessoa: um arquivo que ela guarda onde quiser e que o VJ sabe restaurar, até em outra instalação.
   O arquivo vem de fora: nada dele entra no banco sem conferir tipo, tamanho e a que se refere. */
const COPIA_FORMATO = 1;
const COPIA_LINHAS = 40000;
/** Ordem de gravação e a que cada coluna se refere. Os números mudam na volta: cada linha ganha um novo. */
const COPIA = [
    'contas' => ['dono_id' => 'pessoa', 'espelho_de' => 'nada'],
    'categorias' => ['pai_id' => 'categorias'],
    'cartoes' => ['conta_id' => 'contas', 'dono_id' => 'pessoa', 'espelho_de' => 'nada'],
    'objetivos' => ['conta_id' => 'contas', 'criado_por' => 'pessoa'],
    'series' => ['conta_id' => 'contas', 'conta_destino_id' => 'contas', 'categoria_id' => 'categorias', 'cartao_id' => 'cartoes', 'objetivo_id' => 'objetivos', 'criado_por' => 'pessoa', 'pagou_id' => 'pessoa', 'parte_id' => 'pessoa'],
    'lancamentos' => ['conta_id' => 'contas', 'conta_destino_id' => 'contas', 'categoria_id' => 'categorias', 'cartao_id' => 'cartoes', 'objetivo_id' => 'objetivos', 'serie_id' => 'series', 'parte_de' => 'lancamentos',
        'criado_por' => 'pessoa', 'pago_por' => 'pessoa', 'pagou_id' => 'pessoa', 'parte_id' => 'pessoa', 'espelho_id' => 'nada', 'espelho_de' => 'nada', 'espelho_serie' => 'nada'],
    'orcamentos' => ['categoria_id' => 'categorias'],
    'reservas' => ['objetivo_id' => 'objetivos', 'criado_por' => 'pessoa'],
    'divisoes' => [],
    'acertos' => ['de_id' => 'pessoa', 'para_id' => 'pessoa', 'lancamento_id' => 'lancamentos', 'criado_por' => 'pessoa'],
    'saldos' => ['conta_id' => 'contas', 'usuario_id' => 'pessoa'],
    'notas' => ['criado_por' => 'pessoa', 'mexido_por' => 'pessoa'],
    'nota_itens' => ['nota_id' => 'notas'],
    'fechamentos' => ['usuario_id' => 'pessoa'],
    'medidores' => [],
    'medidor_leituras' => ['medidor_id' => 'medidores', 'criado_por' => 'pessoa'],
    'medidor_contas' => ['medidor_id' => 'medidores', 'lancamento_id' => 'lancamentos', 'criado_por' => 'pessoa'],
    'medidor_tarifas' => ['medidor_id' => 'medidores'],
    'veiculos' => [],
    'abastecimentos' => ['veiculo_id' => 'veiculos', 'lancamento_id' => 'lancamentos', 'criado_por' => 'pessoa'],
    'importacoes' => ['origem' => 'origem', 'criado_por' => 'pessoa'],
    'importados' => ['importacao_id' => 'importacoes', 'origem' => 'origem', 'lancamento_id' => 'lancamentos', 'antes' => 'nada'],
];
/** Colunas com valores contados: qualquer outro quer dizer arquivo mexido ou de um VJ mais novo. */
const COPIA_SO = [
    'contas.tipo' => TIPOS_CONTA, 'categorias.tipo' => ['despesa', 'receita'], 'series.tipo' => ['despesa', 'receita', 'transferencia'], 'lancamentos.tipo' => ['despesa', 'receita', 'transferencia'],
    'lancamentos.especie' => ['', 'pagamento', 'acerto'], 'lancamentos.divide' => ['', 'meio', 'renda', 'pct', 'nao'], 'series.divide' => ['', 'meio', 'renda', 'pct', 'nao'],
    'series.repeticao' => ['fixa', 'parcelada'], 'series.frequencia' => FREQUENCIAS, 'divisoes.modo' => ['meio', 'renda', 'pct'], 'saldos.origem' => ['mao', 'extrato', 'apagar'], 'importados.situacao' => ['novo', 'feito', 'ignorado'],
    'medidores.tipo' => ['energia'], 'medidores.meta_tipo' => ['kwh', 'rs'], 'medidor_leituras.troca' => [0, 1, 2], 'medidor_tarifas.modo' => ['cheio', 'partes'], 'medidor_tarifas.ilum_modo' => ['fixo', 'faixas', 'kwh'],
    'veiculos.tipo' => VEICULO_TIPOS, 'veiculos.usa' => ['flex', 'gasolina', 'etanol', 'diesel', 'gnv'], 'abastecimentos.combustivel' => ['', ...COMB_TIPOS],
];

function copia_marca(string $email): string { return substr(hash('sha256', 'vj|' . mb_strtolower(trim($email))), 0, 20); }
function copia_perfis(array $d, array $u): array
{
    $ids = array_map('intval', array_filter(is_array($d['perfis'] ?? null) ? $d['perfis'] : [], 'is_numeric'));
    $l = array_values(array_filter(perfis_de((int)$u['id']), fn($p) => in_array((int)$p['id'], $ids, true)));
    if (!$l) throw new Aviso('Escolha o que copiar.');
    return $l;
}
/* ---------- baixar ---------- */
function r_copia(array $d, array $u): array
{
    @set_time_limit(60);
    $perfis = $pessoas = [];
    foreach (copia_perfis($d, $u) as $p) {
        $id = (int)$p['id'];
        foreach ($p['membros'] as $m) $pessoas[$m['id']] = ['id' => (int)$m['id'], 'nome' => $m['nome'], 'marca' => copia_marca((string)um('SELECT email FROM usuarios WHERE id=?', [$m['id']])), 'eu' => (int)$m['id'] === (int)$u['id']];
        $t = [];
        foreach (array_keys(COPIA) as $n) {
            $so = ['lancamentos' => ' AND excluido=0', 'notas' => ' AND apagado_em IS NULL', 'nota_itens' => ' AND nota_id IN (SELECT id FROM notas WHERE apagado_em IS NULL)'][$n] ?? '';
            $t[$n] = array_map(function ($l) { unset($l['perfil_id']); return array_filter($l, fn($v) => $v !== null); }, linhas("SELECT * FROM `$n` WHERE perfil_id=?$so", [$id]));
        }
        $perfis[] = ['id' => $id, 'tipo' => $p['tipo'], 'nome' => $p['nome'], 'tabelas' => $t, 'arquivos' => copia_arquivos($id)];
    }
    return ['copia' => ['vj' => COPIA_FORMATO, 'versao' => versao_info()['versao'], 'quando' => agora(), 'pessoas' => array_values($pessoas), 'perfis' => $perfis]];
}
function copia_arquivos(int $perfil): array
{
    return linhas('SELECT k.id, k.lancamento_id, k.nota_id, k.nome, k.tipo, k.tamanho FROM comprovantes k LEFT JOIN lancamentos l ON l.id=k.lancamento_id AND l.excluido=0 LEFT JOIN notas n ON n.id=k.nota_id AND n.apagado_em IS NULL
        WHERE k.perfil_id=? AND (CASE WHEN k.nota_id IS NULL THEN l.id ELSE n.id END) IS NOT NULL ORDER BY k.id', [$perfil]);
}
/** Os arquivos vão aos poucos: a hospedagem não monta um pacote grande de uma vez. */
function r_copia_arquivos(array $d, array $u): array
{
    $ids = array_slice(array_map('intval', array_filter(is_array($d['ids'] ?? null) ? $d['ids'] : [], 'is_numeric')), 0, 20);
    $meus = array_map(fn($p) => (int)$p['id'], perfis_de((int)$u['id']));
    $r = []; $soma = 0;
    foreach ($ids ? linhas('SELECT id, perfil_id, arquivo FROM comprovantes WHERE id IN (' . implode(',', $ids) . ')') : [] as $k) {
        $a = comprovantes_pasta((int)$k['perfil_id']) . '/' . basename($k['arquivo']);
        if (!in_array((int)$k['perfil_id'], $meus, true) || !is_file($a) || ($r && $soma + filesize($a) > 4000000)) continue;
        $soma += filesize($a);
        $r[] = ['id' => (int)$k['id'], 'dados' => base64_encode((string)file_get_contents($a))];
    }
    return ['lista' => $r];
}
/* ---------- restaurar ---------- */
function copia_ruim(string $o = ''): never { throw new Aviso('Esta cópia não pode ser usada' . ($o ? ": $o." : '.')); }
/** Colunas da tabela aqui: [nome => [tipo, tamanho, sem sinal, aceita vazio]]. */
function copia_colunas(string $t): array
{
    $r = [];
    foreach (linhas("SHOW COLUMNS FROM `$t`") as $c) {
        preg_match('/^(\w+)(?:\((\d+)\))?/', $c['Type'], $m);
        $r[$c['Field']] = [$m[1], (int)($m[2] ?? 0), str_contains($c['Type'], 'unsigned'), $c['Null'] === 'YES'];
    }
    unset($r['id'], $r['perfil_id']);
    return $r;
}
/** Confere um valor do arquivo contra a coluna onde ele vai entrar. */
function copia_valor(string $t, string $c, array $como, mixed $v): int|string
{
    [$tipo, $tam, $positivo] = $como;
    if (!is_int($v) && !is_string($v)) copia_ruim('dado inválido');
    if (isset(COPIA_SO["$t.$c"]) && !in_array($v, COPIA_SO["$t.$c"], true)) copia_ruim('é de uma versão mais nova do VJ');
    if (str_ends_with($tipo, 'int')) {
        $max = ['tinyint' => 127, 'smallint' => 32767, 'int' => 2147483647, 'bigint' => 9999999999999][$tipo] ?? 127;
        if (!preg_match('/^-?\d{1,15}$/', (string)$v) || abs((int)$v) > $max || ($positivo && (int)$v < 0)) copia_ruim('número inválido');
        return (int)$v;
    }
    $v = (string)$v;
    if ($c === 'cor') return $v === '' && $t === 'notas' ? '' : cor_ok($v);
    if ($c === 'icone') return icone_ok($v, 'tag');
    $forma = match (true) {
        $c === 'mes', $c === 'fatura' => '/^20\d\d-(0[1-9]|1[0-2])$/D', $c === 'chave' => '/^[0-9a-f]{40}$/D',
        $tipo === 'date' => '/^(19|20|21)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/D', $tipo === 'datetime' => '/^(19|20|21)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3])(:[0-5]\d){2}$/D', default => '',
    };
    if ($forma !== '' && !preg_match($forma, $v)) copia_ruim('data inválida');
    return $forma !== '' ? $v : txt(['x' => $v], 'x', $tam ?: NOTA_TEXTO);
}
/** Quem é quem: pelo e-mail, depois quem baixou a cópia; o que sobrar é da outra pessoa do perfil. */
function copia_pessoas(array $lista, array $membros, array $u): array
{
    $m = [];
    foreach ($membros as $x) $m[copia_marca((string)um('SELECT email FROM usuarios WHERE id=?', [$x['id']]))] = (int)$x['id'];
    $outro = array_values(array_filter($m, fn($i) => $i !== (int)$u['id']))[0] ?? (int)$u['id'];
    $de = [];
    foreach ($lista as $p) if (is_array($p) && is_int($p['id'] ?? null)) $de[$p['id']] = $m[(string)($p['marca'] ?? '')] ?? (!empty($p['eu']) && !in_array((int)$u['id'], $de, true) ? (int)$u['id'] : $outro);
    return $de;
}
function r_restaurar(array $d, array $u, int $perfil): array
{
    @set_time_limit(120);
    $p = array_values(array_filter(perfis_de((int)$u['id']), fn($x) => (int)$x['id'] === $perfil))[0];
    $c = is_array($d['copia'] ?? null) ? $d['copia'] : [];
    $t = is_array($d['tabelas'] ?? null) ? $d['tabelas'] : [];
    if (($c['vj'] ?? 0) !== COPIA_FORMATO || ($d['tipo'] ?? '') !== $p['tipo'] || empty($t['contas'])) copia_ruim();
    if (array_sum(array_map(fn($l) => is_array($l) ? count($l) : 0, $t)) > COPIA_LINHAS) copia_ruim('é grande demais');
    senha_repetir($d, $u);
    // No Conjunto os lançamentos são das duas pessoas: trocar tudo de uma vez exige começar do zero, com o código de cada uma.
    if (count($p['membros']) > 1 && um('SELECT 1 FROM lancamentos WHERE perfil_id=? AND excluido=0 LIMIT 1', [$perfil])) throw new Aviso('O Conjunto tem lançamentos das duas pessoas. Comece do zero antes.');
    $pessoas = copia_pessoas(is_array($c['pessoas'] ?? null) ? $c['pessoas'] : [], $p['membros'], $u);
    $m = transacao(function () use ($t, $p, $perfil, $pessoas, $u) {
        perfil_zerar($perfil, $p['tipo'], false);
        return copia_gravar($t, $perfil, $pessoas, (int)$u['id']);
    });
    comprovantes_sumir($perfil);
    // Onde cada foto e PDF vai morar agora: o aparelho manda um por um em seguida.
    $arqs = [];
    foreach (is_array($d['arquivos'] ?? null) ? array_slice($d['arquivos'], 0, 5000) : [] as $a) {
        if (!is_array($a) || !is_int($a['id'] ?? null)) continue;
        if ($x = $m['notas'][$a['nota_id'] ?? 0] ?? 0) $arqs[] = ['id' => $a['id'], 'nota' => $x];
        elseif ($x = $m['lancamentos'][$a['lancamento_id'] ?? 0] ?? 0) $arqs[] = ['id' => $a['id'], 'lancamento' => $x];
    }
    return inicio_aberto(['perfil_id' => $perfil] + $u) + ['arquivos' => $arqs, 'quantos' => count($m['lancamentos'] ?? [])];
}
function copia_gravar(array $dados, int $perfil, array $pessoas, int $eu): array
{
    $m = [];
    foreach (COPIA as $t => $refs) {
        $cols = copia_colunas($t);
        $depois = [];
        foreach (is_array($dados[$t] ?? null) ? $dados[$t] : [] as $l) {
            if (!is_array($l)) copia_ruim();
            $n = ['perfil_id' => $perfil];
            foreach ($cols as $c => $como) {
                $r = $refs[$c] ?? '';
                if ($r === 'nada' || !isset($l[$c])) continue;   // o que falta fica com o valor padrão da coluna
                $v = $l[$c];
                if ($t === 'divisoes' && $c === 'dados') $v = copia_divisao((string)$v, $pessoas);
                elseif ($r === 'pessoa') $v = (int)$v === 0 ? 0 : $pessoas[(int)$v] ?? $eu;
                elseif ($r === 'origem') $v = ($v = (string)$v) !== '' && $v[0] === 'c' ? 'c' . ($m['cartoes'][(int)substr($v, 1)] ?? copia_ruim('está incompleta')) : (string)($m['contas'][(int)$v] ?? copia_ruim('está incompleta'));
                elseif ($r !== '' && (int)$v !== 0) {
                    $novo = $m[$r][(int)$v] ?? null;
                    if ($r === $t) { $depois[] = [$l['id'] ?? 0, $c, (int)$v]; continue; }
                    if ($novo === null && !$como[3]) copia_ruim('está incompleta');
                    if (($v = $novo) === null) continue;
                } else $v = copia_valor($t, $c, $como, $v);
                $n[$c] = $v;
            }
            $id = inserir($t, $n, isset($l['id']) ? 'INSERT' : 'INSERT IGNORE');
            if (isset($l['id']) && is_int($l['id'])) $m[$t][$l['id']] = $id;
        }
        // Linhas que apontam para outras da mesma tabela: só agora todas existem.
        foreach ($depois as [$de, $c, $para]) if (isset($m[$t][$de], $m[$t][$para])) alterar($t, [$c => $m[$t][$para]], 'id=?', [$m[$t][$de]]);
    }
    return $m;
}
/** A divisão do "A dois" guarda renda e porcentagem por pessoa. */
function copia_divisao(string $json, array $pessoas): string
{
    $r = [];
    foreach (['renda', 'pct'] as $k) foreach ((array)((json_decode($json, true) ?: [])[$k] ?? []) as $quem => $v) if (isset($pessoas[(int)$quem]) && is_int($v) && $v >= 0 && $v <= 99999999999) $r[$k][$pessoas[(int)$quem]] = $v;
    return (string)json_encode($r + ['renda' => [], 'pct' => []]);
}
