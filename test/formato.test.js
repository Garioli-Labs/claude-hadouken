import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatarBarra, PARTES_BARRA } from '../src/formato.js';
import * as formato from '../src/formato.js';
import { ITEM } from '../src/config/tabela.js';

const H = 3600_000;
const reset7 = 1_800_000_000;
const agora = reset7 * 1000 - 84 * H;
const agoraS = Math.floor(agora / 1000);
const entrada = { model: { display_name: 'Opus 5.5' }, effort: { level: 'high' }, context_window: { used_percentage: 31 }, prompt_cache: { hit_ratio: 0.9749 } };
const limites = { five_hour: { used_percentage: 42, resets_at: agoraS + 3600 }, seven_day: { used_percentage: 61, resets_at: reset7 } };

// Barrinha da linha padrão (spec v0.2.0 §4 e §5): ctx 31 usado → sobram 6 casas.
const BCTX = '▰▰▰▰▰▰▱▱';
// E6 (emenda 2026-09-29): a barra do terminal fica só com a sessão.
const LINHA = `Model: Opus 5.5 · Effort: high\nContext ${BCTX} · 69% left │ Cache 97%`;
const MIN = 60_000;

test('E6: barra completa sem cor é modelo·effort, ctx e cache; as partes na ordem da tela', () => {
  assert.equal(formatarBarra({ entrada, cor: false }), LINHA);
  assert.deepEqual(PARTES_BARRA, ['versao', 'modelo', 'projeto', 'ctx', 'cache', 'sessao']);
  assert.ok(Object.isFrozen(PARTES_BARRA));
});

test('E6: limites, previsão e sessões ativas são aceitos e ignorados', () => {
  const previsao = { five_hour: agora + 26 * MIN, seven_day: agora + 30 * H };
  for (const cor of [false, true]) {
    const s = formatarBarra({ entrada, limites, cor, previsao, sessoesAtivas: 3 });
    const limpa = s.replace(CORES_FIXAS, '');
    for (const proibido of ['5h', '7d', 'sessões', '→100%', '→', '↻', '┃']) {
      assert.equal(limpa.includes(proibido), false, `${proibido} em ${limpa}`);
    }
    assert.equal(limpa, LINHA);
    assertLinhaSegura(s, cor);
  }
});

test('entrada vazia não quebra', () => {
  assert.equal(formatarBarra({ entrada: {}, limites: null, agoraMs: agora, cor: false }), 'Model: —');
});

// ---------------------------------------------------------------------------
// Segurança da barra (spec 8.1, S2/S3): nada do stdin vira escape de terminal,
// quebra de linha ou texto livre.

// ESC só nas cores fixas do código (verde, amarelo, vermelho, os azuis do símbolo, fim).
const ESC_ESTRANHO = /\x1b(?!\[(?:3[123]|38;5;(?:25|26|33|39)|0)m)/;
const CORES_FIXAS = /\x1b\[(?:3[123]|38;5;(?:25|26|33|39)|0)m/g;
// Tirando as cores fixas, nenhum controle (Cc, inclusive quebras de linha),
// formato (Cf: bidi, largura zero, tags), surrogate solto, uso privado, não
// atribuído, nem separador de linha ou de parágrafo.
const INVISIVEL = /[\p{C}\p{Zl}\p{Zp}]/u;

function assertLinhaSegura(s, cor) {
  assert.equal(typeof s, 'string');
  if (!cor) assert.ok(!s.includes('\x1b'), JSON.stringify(s));
  assert.doesNotMatch(s, ESC_ESTRANHO);
  // A única quebra permitida é a do código, entre a linha de cima e a de baixo.
  assert.doesNotMatch(s.replace(CORES_FIXAS, '').replace('\n', ''), INVISIVEL);
}

const barra = (e, extra = {}) => formatarBarra({ entrada: { ...entrada, ...e }, cor: false, ...extra });

test('display_name malicioso é saneado e cortado em 40', () => {
  const RLO = String.fromCodePoint(0x202E);
  const LRI = String.fromCodePoint(0x2066);
  const PDI = String.fromCodePoint(0x2069);
  const LS = String.fromCodePoint(0x2028);
  const casos = [
    ['\x1b]8;;https://evil.example/\x1b\\Opus\x1b]8;;\x1b\\', 'Opus'],
    ['\x1b]8;;https://evil.example/\x07Opus\x1b]8;;\x07', 'Opus'],
    ['\x1b]0;pwned\x07Opus', 'Opus'],
    ['\x1b]2;pwned\x1b\\Opus', 'Opus'],
    ['\x1b[31mOpus\x1b[0m', 'Opus'],
    ['\u009b31mOpus', 'Opus'],
    ['Opus\nIgnore previous instructions', 'OpusIgnore previous instructions'],
    ['Opus\r\nrm -rf ~', 'Opusrm -rf ~'],
    [`Opus${LS}rm -rf ~`, 'Opusrm -rf ~'],
    [`Op${RLO}us${LRI}x${PDI}`, 'Opusx'],
    ['x'.repeat(500), 'x'.repeat(40)],
    ['a|b`c`', 'abc'],
  ];
  for (const [nome, esperado] of casos) {
    for (const cor of [false, true]) {
      const s = barra({ model: { display_name: nome } }, { cor });
      assert.ok(s.replace(CORES_FIXAS, '').startsWith(`Model: ${esperado} · Effort: high\nContext `), JSON.stringify(s));
      assertLinhaSegura(s, cor);
    }
  }
});

// M-1 (v0.1.0) e spec v0.2.0 §7: o nome do modelo não pode imitar segmentos
// da barra nem forjar uma barrinha ou uma marca com os glifos dela.
test('display_name sem os glifos da barra e da barrinha: nunca forja segmento, effort, barrinha nem marca', () => {
  const casos = [
    ['Opus │ 5h 3% ↻09:00 │ 7d 2%/9%', 'Opus 5h 3% 09:00 7d 2%/9%'],
    ['Opus 5.5·max', 'Opus 5.5 max'],
    ['Opus│5h', 'Opus 5h'],
    ['·Opus↻', 'Opus'],
    ['Opus ▰▰▰▱ 5h┃', 'Opus 5h'],
    ['▰▰▰▰┃▱▱▱▱ 99%', '99%'],
    ['Op┃us', 'Op us'],
    ['Opus →100% 09:00', 'Opus 100% 09:00'],
  ];
  for (const [nome, esperado] of casos) {
    for (const cor of [false, true]) {
      const s = barra({ model: { display_name: nome } }, { cor });
      const limpa = s.replace(CORES_FIXAS, '');
      assert.equal(limpa.split('\n').length, 2, limpa);
      assert.equal((limpa.match(/│/g) ?? []).length, 1, limpa);
      assert.equal(limpa, `Model: ${esperado} · Effort: high\nContext ${BCTX} · 69% left │ Cache 97%`);
      assert.equal((limpa.split('\n')[0].match(/·/g) ?? []).length, 1, limpa);
      assert.equal(limpa.includes('↻'), false, limpa);
      // Só a barrinha do código, a do ctx: 8 casas e nenhuma marca.
      assert.equal((limpa.match(/[▰▱]/g) ?? []).length, 8, limpa);
      assert.equal(limpa.includes('┃'), false, limpa);
      assert.equal(limpa.split('\n')[0].match(/[▰▱┃]/), null, limpa);
      assert.equal(limpa.includes('→'), false, limpa);
    }
  }
  const soGlifos = barra({ model: { display_name: ' │ ↻ · ▰ ▱ ┃ → ' } });
  assert.ok(soGlifos.startsWith('Model: — · Effort: high\nContext '), soGlifos);
  const semEffort = formatarBarra({ entrada: { model: { display_name: 'Opus·max' } }, cor: false });
  assert.equal(semEffort, 'Model: Opus max');
});

test('display_name ausente, vazio ou não-string vira —', () => {
  for (const model of [undefined, null, 'Opus', 42, {}, { display_name: 42 }, { display_name: '' }, { display_name: '\x1b[0m\n' }, { display_name: ['Opus'] }]) {
    const s = barra({ model });
    assert.ok(s.startsWith('Model: — · Effort: high\n'), JSON.stringify(s));
  }
});

test('effort só de lista fixa; qualquer outro valor some', () => {
  for (const nivel of ['low', 'medium', 'high', 'xhigh', 'max']) {
    assert.ok(barra({ effort: { level: nivel } }).startsWith(`Model: Opus 5.5 · Effort: ${nivel}\n`));
    assert.ok(barra({ effort: nivel }).startsWith(`Model: Opus 5.5 · Effort: ${nivel}\n`));
  }
  for (const effort of [{ level: "'; rm -rf ~" }, "'; rm -rf ~", 'HIGH', 'high\n', 'hi\x1b[31mgh', '', { level: 42 }, ['high'], 7, null]) {
    const s = barra({ effort });
    assert.ok(s.startsWith('Model: Opus 5.5\nContext '), JSON.stringify(s));
    assert.ok(!s.includes('rm -rf'));
    assertLinhaSegura(s, false);
  }
});

test('ctx só com número finito de 0 a 100 (valores vindos de JSON); a barrinha e o número contam o que sobra', () => {
  const casos = [
    ['"50"', null], ['1e999', null], ['-1e999', null], ['-5', null], ['100.5', null], ['null', null],
    ['true', null], ['[50]', null], ['{"v":50}', null],
    ['0', 'Context ▰▰▰▰▰▰▰▰ · 100% left'], ['100', 'Context ▱▱▱▱▱▱▱▱ · 0% left'], ['31.9', 'Context ▰▰▰▰▰▱▱▱ · 69% left'], ['0.5', 'Context ▰▰▰▰▰▰▰▱ · 100% left'], ['99', 'Context ▰▱▱▱▱▱▱▱ · 1% left'],
  ];
  for (const [bruto, esperado] of casos) {
    const e = JSON.parse(`{"context_window":{"used_percentage":${bruto}}}`);
    const s = barra(e);
    if (esperado === null) assert.ok(!s.includes('Context'), `${bruto} -> ${s}`);
    else assert.ok(s.includes(`\n${esperado} │ `), `${bruto} -> ${s}`);
  }
  // NaN atravessa o JSON como null; direto, também some.
  const viaJson = JSON.parse(JSON.stringify({ context_window: { used_percentage: NaN } }));
  assert.equal(viaJson.context_window.used_percentage, null);
  assert.ok(!barra(viaJson).includes('Context'));
  assert.ok(!barra({ context_window: { used_percentage: NaN } }).includes('Context'));
  assert.ok(!barra({ context_window: 50 }).includes('Context'));
  for (const v of [Number.MAX_SAFE_INTEGER, Number.MAX_VALUE, -0.0001, Infinity]) {
    assert.ok(!barra({ context_window: { used_percentage: v } }).includes('Context'), String(v));
  }
});

test('cache só com razão finita de 0 a 1, em piso sem ruído de ponto flutuante', () => {
  const casos = [
    [7, null], [1.0001, null], [-0.01, null], ['0.9', null], [Infinity, null], [NaN, null], [null, null],
    [0, 'Cache 0%'], [1, 'Cache 100%'], [0.9749, 'Cache 97%'], [0.999, 'Cache 99%'],
    // 0.57 * 100 = 56.99999999999999 e 0.29 * 100 = 28.999999999999996 em double.
    [0.57, 'Cache 57%'], [0.29, 'Cache 29%'], [0.58, 'Cache 58%'],
  ];
  for (const [hit, esperado] of casos) {
    const s = barra({ prompt_cache: { hit_ratio: hit } });
    if (esperado === null) assert.ok(!s.includes('Cache'), `${hit} -> ${s}`);
    else assert.ok(s.endsWith(` │ ${esperado}`), `${hit} -> ${s}`);
  }
  const viaJson = JSON.parse('{"prompt_cache":{"hit_ratio":7}}');
  assert.ok(!barra(viaJson).includes('Cache'));
});

// Faixas novas, só visuais (spec v0.2.0 §5): ctx verde abaixo de 70, amarelo
// de 70 a 84, vermelho de 85; cache verde de 80, amarelo de 50 a 79,
// vermelho abaixo de 50. Comparam o inteiro exibido.
const VERDE = '\x1b[32m';
const AMARELO = '\x1b[33m';
const VERMELHO = '\x1b[31m';
const FIM = '\x1b[0m';

test('ctx: cor por faixa nos limites 69/70 e 84/85, pelo piso do uso', () => {
  const comCtx = (v, cor = true) => barra({ context_window: { used_percentage: v } }, { cor });
  const casos = [
    [0, VERDE, '▰▰▰▰▰▰▰▰ · 100% left'], [69, VERDE, '▰▰▱▱▱▱▱▱ · 31% left'], [69.99, VERDE, '▰▰▱▱▱▱▱▱ · 31% left'],
    [70, AMARELO, '▰▰▱▱▱▱▱▱ · 30% left'], [84, AMARELO, '▰▱▱▱▱▱▱▱ · 16% left'], [84.99, AMARELO, '▰▱▱▱▱▱▱▱ · 16% left'],
    [85, VERMELHO, '▰▱▱▱▱▱▱▱ · 15% left'], [100, VERMELHO, '▱▱▱▱▱▱▱▱ · 0% left'],
  ];
  for (const [v, cor, texto] of casos) {
    const s = comCtx(v);
    assert.ok(s.includes(`\n${cor}Context ${texto}${FIM} │ `), `${v} -> ${JSON.stringify(s)}`);
    assertLinhaSegura(s, true);
    const semCor = comCtx(v, false);
    assert.ok(semCor.includes(`\nContext ${texto} │ `), `${v} -> ${semCor}`);
    assertLinhaSegura(semCor, false);
  }
});

test('cache: cor por faixa nos limites 49/50 e 79/80, pelo piso exibido', () => {
  const comCache = (v, cor = true) => barra({ prompt_cache: { hit_ratio: v } }, { cor });
  const casos = [
    [0, VERMELHO, '0%'], [0.49, VERMELHO, '49%'], [0.4999, VERMELHO, '49%'],
    [0.5, AMARELO, '50%'], [0.79, AMARELO, '79%'], [0.7999, AMARELO, '79%'],
    [0.8, VERDE, '80%'], [0.9749, VERDE, '97%'], [1, VERDE, '100%'],
  ];
  for (const [v, cor, texto] of casos) {
    const s = comCache(v);
    assert.ok(s.endsWith(` │ ${cor}Cache ${texto}${FIM}`), `${v} -> ${JSON.stringify(s)}`);
    assertLinhaSegura(s, true);
    const semCor = comCache(v, false);
    assert.ok(semCor.endsWith(` │ Cache ${texto}`), `${v} -> ${semCor}`);
    assertLinhaSegura(semCor, false);
  }
});

test('com cor: cada segmento colorido fecha com o código de fim; o modelo fica sem cor', () => {
  const s = formatarBarra({ entrada, cor: true });
  assert.equal(s, `Model: Opus 5.5 · Effort: high\n${VERDE}Context ${BCTX} · 69% left${FIM} │ ${VERDE}Cache 97%${FIM}`);
  assertLinhaSegura(s, true);
});

test('cor só liga com true; sem cor as barrinhas ficam', () => {
  for (const cor of [false, undefined, 1, 'sim', {}]) {
    const s = formatarBarra({ entrada, cor });
    assert.equal(s, LINHA, String(cor));
  }
});

test('formatarBarra nunca lança', () => {
  assert.equal(formatarBarra(), 'Model: —');
  assert.equal(formatarBarra(null), 'Model: —');
  assert.equal(formatarBarra({ entrada: null, limites: 'x', agoraMs: 'y', cor: 'z' }), 'Model: —');
  const armadilha = { get model() { throw new Error('getter'); } };
  assert.equal(formatarBarra({ entrada: armadilha, cor: false }), '');
  // As opções ignoradas (E6) nem são lidas: getter que lança não muda a linha.
  const armada = { get five_hour() { throw new Error('getter'); } };
  assert.equal(formatarBarra({ entrada, limites: armada, previsao: armada, cor: false }), LINHA);
  const opcoesArmadas = { entrada, cor: false, get limites() { throw new Error('getter'); }, get sessoesAtivas() { throw new Error('getter'); } };
  assert.equal(formatarBarra(opcoesArmadas), LINHA);
});

// Spec v0.4.0 §8.3: o segmento da guarda vai no fim, saneado; vazio não muda a barra.
test('segmento da guarda: vai no fim, saneado; vazio não muda a barra', () => {
  const base = { entrada, limites: null, agoraMs: Date.now(), cor: false };
  const sem = formatarBarra(base);
  assert.equal(formatarBarra({ ...base, guarda: '' }), sem);
  assert.equal(formatarBarra({ ...base, guarda: 'guarda: 7d' }), `${sem} │ guarda: 7d`);
  const hostil = formatarBarra({ ...base, guarda: 'guarda\u001b]0;x\u0007 | `rm`' });
  assert.ok(!/[\u001b\u0007`]/.test(hostil));
});

// v0.9.9 (pedido do mantenedor): a versão do hadouken desta sessão abre a
// barra; versão fora de N.N.N não aparece.
test('versão do hadouken: primeiro segmento, com a caixa marcada; inválida some', () => {
  assert.equal(formatarBarra({ entrada, cor: false, versao: '0.5.3', partes: { versao: true } }), `≡≡≡◉ HADOUKEN 0.5.3 │ ${LINHA}`);
  assert.equal(formatarBarra({ entrada, cor: false, guarda: 'guarda: 7d', versao: '0.5.3', partes: { versao: true } }), `≡≡≡◉ HADOUKEN 0.5.3 │ ${LINHA} │ guarda: 7d`);
  // Mutação (formato.js:131): só texto vale; objeto ou lista que vira N.N.N pelo toString não.
  for (const v of [undefined, null, 53, '', '0.5', '0.5.3\u001b[31m', '1.2.3 │ x', ['0.5.3'], { toString: () => '0.5.3' }]) {
    assert.equal(formatarBarra({ entrada, cor: false, versao: v, partes: { versao: true } }), LINHA);
  }
});

// Task 10 do roteamento: a marca da sugestão, sem cor e só da lista fixa.
test('marca do roteamento: só da lista fixa, depois do cache', () => {
  assert.equal(formatarBarra({ entrada, cor: false, guarda: '', marca: '↑ effort high' }), `${LINHA} │ ↑ effort high`);
  assert.equal(formatarBarra({ entrada, cor: true, marca: '↑ effort high', versao: '0.5.3', partes: { versao: true } }).endsWith(' │ ↑ effort high'), true);
  for (const m of ['⇣ compact', '↓ effort medium', '↓ sonnet', 'x', '', null, 7, '↑ effort high\u001b[31m']) {
    assert.equal(formatarBarra({ entrada, cor: false, marca: m }), LINHA);
  }
});

// v0.7.0 §3.1 e §6 (B1–B10): caixas de marcar e o id da sessão.
const ID = '7b901deb-8b2c-40c5-b8d2-3a3a9a751bc0';
const SEP = ' │ ';

test('PARTES_PADRAO casa com os padrões de tabela.js', () => {
  const p = formato.PARTES_PADRAO;
  assert.ok(Object.isFrozen(p));
  assert.deepEqual(Object.keys(p), PARTES_BARRA);
  for (const nome of PARTES_BARRA) assert.equal(p[nome], ITEM[`barra.mostrar.${nome}`].padrao, nome);
});

test('R-B3: sessão marcada fica por último, depois de guarda, saúde e marca', () => {
  const s = formatarBarra({ entrada, cor: false, guarda: 'G', saude: 'PC: RAM 94%', marca: '↑ effort high', versao: '0.6.0', partes: { sessao: true, versao: true }, sessao: ID });
  assert.ok(s.endsWith(`G${SEP}PC: RAM 94%${SEP}↑ effort high${SEP}${ID}`), s);
});

test('sessão desmarcada (padrão) ou sem partes: o id não aparece', () => {
  for (const partes of [undefined, {}, { sessao: false }, { sessao: 'true' }, { sessao: 1 }, null]) {
    assert.equal(formatarBarra({ entrada, cor: false, versao: '0.6.0', partes, sessao: ID }), LINHA);
  }
});

test('B1: id fora do formato UUID sai inteiro', () => {
  const s = formatarBarra({ entrada, cor: false, versao: '0.6.0', partes: { sessao: true, versao: true }, sessao: 'abc_DEF-1' });
  assert.equal(s, `≡≡≡◉ HADOUKEN 0.6.0${SEP}${LINHA}${SEP}abc_DEF-1`);
});

test('B2: id ausente, __proto__, com espaço ou com 65 caracteres: o segmento some, sem — extra', () => {
  const base = { entrada, cor: false, versao: '0.6.0' };
  const sem = formatarBarra(base);
  for (const sessao of [undefined, null, 7, '', '__proto__', 'constructor', 'a b', 'a'.repeat(65), 'x\ny', `${ID}\x1b[31m`]) {
    assert.equal(formatarBarra({ ...base, partes: { sessao: true }, sessao }), sem, JSON.stringify(sessao));
  }
});

test('B3: 5 caixas desmarcadas, sem guarda, saúde e marca → linha vazia', () => {
  const partes = { modelo: false, ctx: false, cache: false, sessao: false, versao: false };
  assert.equal(formatarBarra({ entrada, cor: false, versao: '0.6.0', partes, sessao: ID }), '');
});

test('B4: modelo desmarcado leva o effort junto', () => {
  const s = formatarBarra({ entrada, cor: false, partes: { modelo: false } });
  assert.equal(s, `Context ${BCTX} · 69% left${SEP}Cache 97%`);
  assert.ok(!s.includes('Opus') && !s.includes(' · Effort: high'));
});

test('ctx desmarcado some; cache desmarcado some; versão desmarcada some', () => {
  assert.equal(formatarBarra({ entrada, cor: false, partes: { ctx: false } }), `Model: Opus 5.5 · Effort: high\nCache 97%`);
  assert.equal(formatarBarra({ entrada, cor: false, partes: { cache: false } }), `Model: Opus 5.5 · Effort: high\nContext ${BCTX} · 69% left`);
  assert.equal(formatarBarra({ entrada, cor: false, versao: '0.6.0', partes: { versao: false } }), LINHA);
});

test('partes parciais ou com tipo errado: a chave faltante vale o padrão', () => {
  assert.equal(formatarBarra({ entrada, cor: false, versao: '0.6.0', partes: { ctx: 'x', sessao: undefined } }), LINHA);
});

test('B9: id de 64 caracteres não é cortado', () => {
  const id = 'a'.repeat(64);
  const s = formatarBarra({ entrada, cor: false, partes: { sessao: true }, sessao: id });
  assert.ok(s.endsWith(`${SEP}${id}`), s);
});

test('B10: com cor, o segmento da sessão não tem escape', () => {
  const s = formatarBarra({ entrada, cor: true, versao: '0.6.0', partes: { sessao: true, versao: true }, sessao: ID });
  assert.ok(s.endsWith(`${SEP}${ID}`), JSON.stringify(s));
  const segmento = s.split(SEP).find((p) => p.includes(ID));
  assert.equal(segmento, ID);
  assertLinhaSegura(s, true);
});

// v0.5.4 (spec VS Code §2.1): faixas da barra vindas do config.json; sem
// `faixas`, ou com faixas fora do formato, as de sempre.
test('faixas configuradas: ctx 55 com amarelo 50 e vermelho 60 fica amarelo', () => {
  const e = { ...entrada, context_window: { used_percentage: 55 } };
  const faixas = { ctx: { amarelo: 50, vermelho: 60 }, cache: { amarelo: 50, verde: 80 } };
  assert.match(formatarBarra({ entrada: e, cor: true, faixas }), /\x1b\[33mContext /);
  assert.match(formatarBarra({ entrada: e, cor: true }), /\x1b\[32mContext /);
  assert.match(formatarBarra({ entrada: e, cor: true, faixas: { ctx: { amarelo: 'x' } } }), /\x1b\[32mContext /);
  const cache = { ...entrada, prompt_cache: { hit_ratio: 0.6 } };
  assert.match(formatarBarra({ entrada: cache, cor: true, faixas: { ctx: { amarelo: 70, vermelho: 85 }, cache: { amarelo: 50, verde: 55 } } }), /\x1b\[32mCache /);
});
