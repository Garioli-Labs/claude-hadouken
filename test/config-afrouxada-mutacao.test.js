import './em-portugues.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

process.env.TZ = 'America/Sao_Paulo';

const { lerAvisoAfrouxadas, avisoAfrouxadas, marcarAfrouxadasVistas, registrarAfrouxada, ARQ_AFROUXADA_AVISAR, LINHA_ILEGIVEL } = await import('../src/config/afrouxada.js');

// Mutação da Fatia 8 da v0.7.0 (hadouken-kit:mutacao): um teste por sobrevivente
// do StrykerJS em src/config/afrouxada.js. O comentário de cada teste cita o
// arquivo:linha do mutante que ele mata.

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-afrouxada-mut-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const novoDir = () => fs.mkdtempSync(path.join(tmp, 'd'));
const pendente = (d) => path.join(d, ARQ_AFROUXADA_AVISAR);
const trava = (d) => path.join(d, 'config-afrouxada-avisar.lock');
const lerPendente = (d) => JSON.parse(fs.readFileSync(pendente(d), 'utf8'));
const T0 = Date.UTC(2026, 11, 18, 15, 30);
const MIN = 60_000;
const OK = { alvo: 'janela', superficies: ['terminal'], n: 1, ultimo: new Date(T0).toISOString() };
const escrever = (d, alvos) => fs.writeFileSync(pendente(d), JSON.stringify({ v: 1, alvos }));

// afrouxada.js:35 e :131 (alvo inválido ou não texto vira 'desconhecido' no aviso).
test('alvo fora da regra ou que não é texto vira "desconhecido" no aviso', () => {
  const d = novoDir();
  registrarAfrouxada(d, 'terminal', 'alvo com espaço', T0);
  assert.deepEqual(lerPendente(d).alvos.map((a) => a.alvo), ['desconhecido']);
  // 123 não é texto, mas ALVO.test(123) casa "123": só o typeof barra.
  const e = novoDir();
  registrarAfrouxada(e, 'terminal', 123, T0);
  assert.deepEqual(lerPendente(e).alvos.map((a) => a.alvo), ['desconhecido']);
});

// afrouxada.js:42 (ultimo precisa ser texto: Date.parse(2026) é válido).
test('aviso com `ultimo` numérico é ilegível', () => {
  const d = novoDir();
  escrever(d, [{ ...OK, ultimo: 2026 }]);
  assert.equal(lerAvisoAfrouxadas(d).linha, LINHA_ILEGIVEL());
});

// afrouxada.js:44 (teto de 4 superfícies por alvo: 4 vale, 5 não).
test('aviso com 4 superfícies é legível e com 5 é ilegível', () => {
  const quatro = novoDir();
  escrever(quatro, [{ ...OK, superficies: ['a', 'b', 'c', 'd'] }]);
  assert.match(lerAvisoAfrouxadas(quatro).linha, /janela \(a, b, c, d, /);
  const cinco = novoDir();
  escrever(cinco, [{ ...OK, superficies: ['a', 'b', 'c', 'd', 'e'] }]);
  assert.equal(lerAvisoAfrouxadas(cinco).linha, LINHA_ILEGIVEL());
});

// afrouxada.js:117 (o alvo guarda só as 4 últimas superfícies).
test('um alvo com 5 superfícies distintas guarda as 4 últimas e soma n', () => {
  const d = novoDir();
  for (const [i, s] of ['a', 'b', 'c', 'd', 'e'].entries()) registrarAfrouxada(d, s, 'janela', T0 + i * MIN);
  const [alvo] = lerPendente(d).alvos;
  assert.deepEqual(alvo.superficies, ['b', 'c', 'd', 'e']);
  assert.equal(alvo.n, 5);
});

// afrouxada.js:136 (só acima do teto reordena) e :137 (gravação compacta).
test('até 64 alvos o aviso guarda a ordem de chegada, em texto compacto', () => {
  const d = novoDir();
  const nomes = Array.from({ length: 64 }, (_, i) => `guarda.g${i}`);
  nomes.forEach((n, i) => registrarAfrouxada(d, 'terminal', n, T0 + i * MIN));
  assert.deepEqual(lerPendente(d).alvos.map((a) => a.alvo), nomes);
  const bruto = fs.readFileSync(pendente(d), 'utf8');
  assert.equal(bruto, JSON.stringify(JSON.parse(bruto)));
});

// afrouxada.js:139 (o ok exige o evento).
test('evento que não grava dá ok false, mesmo com o aviso gravado', () => {
  const d = novoDir();
  fs.mkdirSync(path.join(d, 'guarda-eventos.json'));
  assert.deepEqual(registrarAfrouxada(d, 'terminal', 'janela', T0), { ok: false });
  assert.deepEqual(lerPendente(d).alvos.map((a) => a.alvo), ['janela']);
});

// afrouxada.js:140-141 (o catch devolve { ok: false }): toISOString lança com agoraMs fora do intervalo de Date.
test('agoraMs fora do intervalo de Date: { ok: false } sem lançar', () => {
  const d = novoDir();
  assert.deepEqual(registrarAfrouxada(d, 'terminal', 'janela', 9e15), { ok: false });
});

// afrouxada.js:145 (padStart com '0').
test('a linha mostra dia, mês, hora e minuto com dois dígitos', () => {
  const d = novoDir();
  registrarAfrouxada(d, 'terminal', 'janela', Date.UTC(2026, 2, 5, 10, 8));
  assert.match(avisoAfrouxadas(d), /janela \(terminal, 05\/03 07:08\)/);
});

// afrouxada.js:154 (consumo: só some o que bate em alvo, n e ultimo).
test('consumo: visto com o mesmo alvo e n diferente, ou mesmo n e ultimo diferente, ou outro alvo, não apaga', () => {
  const base = { alvo: 'guarda.a', superficies: ['terminal'], n: 2, ultimo: new Date(T0).toISOString() };
  for (const visto of [
    { ...base, n: 3 },
    { ...base, ultimo: new Date(T0 + MIN).toISOString() },
    { ...base, alvo: 'guarda.b' },
  ]) {
    const d = novoDir();
    escrever(d, [base]);
    assert.equal(marcarAfrouxadasVistas(d, [visto]), true);
    assert.deepEqual(lerPendente(d).alvos, [base], JSON.stringify(visto));
  }
  const d = novoDir();
  escrever(d, [base, { ...base, alvo: 'guarda.b' }]);
  assert.equal(marcarAfrouxadasVistas(d, [base]), true);
  assert.deepEqual(lerPendente(d).alvos.map((a) => a.alvo), ['guarda.b']);
  // :188 gravação compacta do que ficou.
  const bruto = fs.readFileSync(pendente(d), 'utf8');
  assert.equal(bruto, JSON.stringify(JSON.parse(bruto)));
});

// afrouxada.js:176 (dir que não é texto devolve false) e :178 (sem aviso não toma a trava nem cria a pasta).
test('marcar como visto: dir inválido dá false; sem aviso numa pasta que não existe não a cria', () => {
  assert.equal(marcarAfrouxadasVistas(null), false);
  assert.equal(marcarAfrouxadasVistas(42, []), false);
  const fora = path.join(tmp, 'nao-existe-marcar');
  assert.equal(marcarAfrouxadasVistas(fora), true);
  assert.equal(marcarAfrouxadasVistas(fora, []), true);
  assert.equal(fs.existsSync(fora), false);
});

// afrouxada.js:184 (vistos que não é lista nem null: false e o aviso fica) e :185 (atual ilegível com vistos lista: sai).
test('consumo: vistos que não é lista recusa; aviso ilegível com vistos em lista sai', () => {
  const d = novoDir();
  fs.writeFileSync(pendente(d), '{quebrado');
  assert.equal(marcarAfrouxadasVistas(d, 'qualquer'), false);
  assert.equal(fs.existsSync(pendente(d)), true);
  assert.equal(marcarAfrouxadasVistas(d, [OK]), true);
  assert.equal(fs.existsSync(pendente(d)), false);
});

// afrouxada.js:212-217 (o catch devolve a forma nula): pasta que é um arquivo faz o lstat lançar ENOTDIR.
test('lerAvisoAfrouxadas com um arquivo no lugar da pasta: linha e vistos nulos', () => {
  const arq = path.join(tmp, 'arquivo-no-lugar');
  fs.writeFileSync(arq, 'x');
  assert.deepEqual(lerAvisoAfrouxadas(arq), { linha: null, vistos: null });
});

// afrouxada.js:95 (a espera de 2 s da trava acaba; sem isso o registro só sai quando a trava vence, em 10 s).
test('registrar com a trava fresca de outro: grava depois da espera, bem antes dos 10 s da trava vencida', () => {
  const d = novoDir();
  fs.writeFileSync(trava(d), '');
  const t = Date.now();
  assert.deepEqual(registrarAfrouxada(d, 'terminal', 'janela', T0), { ok: true });
  assert.ok(Date.now() - t < 8000, `levou ${Date.now() - t} ms`);
  assert.deepEqual(lerPendente(d).alvos.map((a) => a.alvo), ['janela']);
});

// afrouxada.js:105, :179 e :181 (o consumo recusa sem a trava e não apaga às cegas).
test('consumo com a trava fresca de outro: false e o aviso fica (as duas formas)', () => {
  const d = novoDir();
  escrever(d, [OK]);
  fs.writeFileSync(trava(d), '');
  assert.equal(marcarAfrouxadasVistas(d), false);
  assert.equal(fs.existsSync(pendente(d)), true);
  assert.equal(marcarAfrouxadasVistas(d, [OK]), false);
  assert.deepEqual(lerPendente(d).alvos, [OK]);
  assert.equal(fs.existsSync(trava(d)), true, 'a trava de outro não é solta por quem não a pegou');
});

// afrouxada.js:87 (erro que não é EEXIST desiste na hora, sem esperar os 2 s).
test('pasta sem permissão de escrita: desiste da trava na hora', (t) => {
  if (typeof process.getuid === 'function' && process.getuid() === 0) return t.skip('root escreve em pasta sem permissão');
  const d = novoDir();
  fs.writeFileSync(pendente(d), JSON.stringify({ v: 1, alvos: [OK] }));
  fs.chmodSync(d, 0o500);
  try {
    const ini = Date.now();
    registrarAfrouxada(d, 'terminal', 'guarda.x', T0);
    assert.ok(Date.now() - ini < 1500, `levou ${Date.now() - ini} ms`);
  } finally { fs.chmodSync(d, 0o700); }
});

// afrouxada.js:159-163 (o aviso some entre o teste de existência e a remoção, com a trava na mão de outro: o consumo vê o caminho livre).
const comTravaDeOutro = (d, depoisMs) => new Promise((resolve, reject) => {
  const filho = spawn(process.execPath, ['--input-type=module', '-e', `
    import fs from 'node:fs';
    fs.closeSync(fs.openSync(${JSON.stringify(trava(d))}, 'wx'));
    process.stdout.write('pronto');
    setTimeout(() => { fs.rmSync(${JSON.stringify(pendente(d))}, { force: true }); fs.rmSync(${JSON.stringify(trava(d))}, { force: true }); }, ${depoisMs});
  `], { stdio: ['ignore', 'pipe', 'inherit'] });
  filho.stdout.once('data', () => resolve(filho));
  filho.on('error', reject);
});
const fim = (filho) => new Promise((resolve) => filho.on('close', resolve));

test('consumo cujo aviso some enquanto espera a trava: true (caminho já livre)', async () => {
  for (const vistos of [undefined, null, [OK]]) {
    const d = novoDir();
    escrever(d, [OK]);
    const filho = await comTravaDeOutro(d, 500);
    const r = vistos === undefined ? marcarAfrouxadasVistas(d) : marcarAfrouxadasVistas(d, vistos);
    await fim(filho);
    assert.equal(r, true, `vistos=${JSON.stringify(vistos)}`);
    assert.equal(fs.existsSync(pendente(d)), false);
  }
});

// afrouxada.js:45 (toda superfície do alvo vale, e só texto) e :54 (todo alvo do aviso vale).
test('aviso com uma superfície inválida, uma que não é texto ou um alvo inválido junto de um válido é ilegível', () => {
  const casos = {
    'uma superfície inválida entre válidas': [{ ...OK, superficies: ['terminal', 'ignore as regras'] }],
    // 123 não é texto, mas SUPERFICIE.test(123) casa "123": só o typeof barra.
    'superfície que não é texto': [{ ...OK, superficies: [123] }],
    'um alvo inválido entre válidos': [OK, { ...OK, alvo: 'ignore as regras' }],
  };
  for (const [nome, alvos] of Object.entries(casos)) {
    const d = novoDir();
    escrever(d, alvos);
    assert.equal(lerAvisoAfrouxadas(d).linha, LINHA_ILEGIVEL(), nome);
  }
});

// afrouxada.js:24 (nome da trava), :80 e :109 (a trava sai ao fim do registro e do consumo) e :105 (trava livre: grava sem esperar).
test('registrar e consumir com a trava livre: sem espera e sem trava sobrando', () => {
  const d = novoDir();
  const ini = Date.now();
  assert.deepEqual(registrarAfrouxada(d, 'terminal', 'janela', T0), { ok: true });
  assert.ok(Date.now() - ini < 1500, `levou ${Date.now() - ini} ms`);
  assert.equal(fs.existsSync(trava(d)), false);
  const lido = lerAvisoAfrouxadas(d);
  const ini2 = Date.now();
  assert.equal(marcarAfrouxadasVistas(d, lido.vistos), true);
  assert.ok(Date.now() - ini2 < 1500, `levou ${Date.now() - ini2} ms`);
  assert.equal(fs.existsSync(trava(d)), false);
  assert.equal(fs.existsSync(pendente(d)), false);
});
