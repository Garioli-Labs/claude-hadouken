import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ciclos, medirFonte, repetidos } from '../src/catraca/medidor.js';

const PASTA = fileURLToPath(new URL('./fixtures/catraca/repeticao/', import.meta.url));
const REFERENCIA = JSON.parse(fs.readFileSync(path.join(PASTA, '..', 'referencia.json'), 'utf8')).repeticao;
const testesDe = (texto, arquivo = 'a.test.js') => medirFonte(texto, arquivo).testes;
const medido = (arquivo, texto) => ({ arquivo, tokens: medirFonte(texto, arquivo).tokens });
const fixtures = () => fs.readdirSync(PASTA).map((n) => medido(n.slice(0, -4), fs.readFileSync(path.join(PASTA, n), 'utf8').replaceAll('\r\n', '\n')));
const lado = (x) => `${x.arquivo}:${x.inicio}-${x.fim}`;

test('repetidos: os mesmos blocos que o jscpd, sem cruzar linguagens', () => {
  const achados = repetidos(fixtures());
  assert.deepEqual(achados.map(({ a, b }) => [lado(a), lado(b)].sort().join(' = ')).sort(), REFERENCIA);
  for (const { a, linhas } of achados) assert.equal(linhas, a.fim - a.inicio + 1);
});

test('repetidos: a ordem de entrada não muda o resultado', () => {
  assert.deepEqual(repetidos(fixtures().reverse()), repetidos(fixtures()));
});

test('repetidos: respeita o mínimo de tokens e aguenta entrada vazia', () => {
  const linhas = (n) => Array.from({ length: n }, (_, i) => `chama(${i});`).join('\n');
  const par = (n) => [medido('a.js', linhas(n)), medido('b.js', linhas(n))];
  assert.equal(repetidos(par(11)).length, 0); // 55 tokens
  assert.equal(repetidos(par(12)).length, 1); // 60 tokens
  assert.equal(repetidos(par(11), 50).length, 1);
  assert.deepEqual(repetidos([]), []);
  assert.deepEqual(repetidos([{ arquivo: 'a.js', tokens: null }, medido('b.js', '')]), []);
});

test('ciclos: segue os imports relativos e ignora os de tipo', () => {
  const de = (texto, arquivo) => medirFonte(texto, arquivo).imports;
  const mapa = new Map([
    ['src/a.ts', de("import { b } from './b.js'; import type { T } from './tipo';", 'a.ts')],
    ['src/b.ts', de("export * from './sub';", 'b.ts')],
    ['src/sub/index.ts', de("const a = await import('../a');", 'a.ts')],
    ['src/tipo.ts', de("import './a.js'", 'a.ts')],
    ['src/so.js', de("import fs from 'node:fs'; import './nao-existe.js'; require('./c.cjs')", 'a.js')],
    ['src/c.cjs', de('', 'a.cjs')],
    ['src/eu.js', de("import './eu.js'", 'a.js')],
  ]);
  assert.deepEqual(ciclos(mapa), [['src/a.ts', 'src/b.ts', 'src/sub/index.ts'], ['src/eu.js']]);
  assert.deepEqual(ciclos(new Map()), []);
});

test('ciclos: caminho do Windows volta como entrou e cadeia longa não estoura', () => {
  const i = (alvo) => [{ alvo, linha: 1, tipo: false }];
  assert.deepEqual(ciclos(new Map([['x\\a.js', i('./b.js')], ['x\\b.js', i('./a.js')]])), [['x\\a.js', 'x\\b.js']]);
  const n = 20_000;
  const longa = new Map(Array.from({ length: n }, (_, k) => [`a${k}.js`, i(`./a${(k + 1) % n}.js`)]));
  assert.equal(ciclos(longa)[0].length, n);
});

test('imports: alvo, linha e se é só tipo', () => {
  const texto = "import a from 'a';\nimport type { B } from './b';\nimport { type C } from './c';\nimport { type D, e } from './d';\nexport type { F } from './f';\nexport { g } from './g';\nimport h = require('./h');\nconst i = () => import('./i');\nx.require('./nao');";
  const { imports } = medirFonte(texto, 'a.ts');
  assert.deepEqual(imports.map((i) => [i.alvo, i.linha, i.tipo]), [
    ['a', 1, false], ['./b', 2, true], ['./c', 3, true], ['./d', 4, false], ['./f', 5, true], ['./g', 6, false], ['./h', 7, false], ['./i', 8, false],
  ]);
});

test('testes: conta os de cada estilo e ignora o que só parece', () => {
  const r = testesDe(`
    test('a', () => { assert.ok(1); });
    it.only('b', async () => { expect(1).toBe(1); });
    test.each([1, 2])('c %s', (n) => { expect(n); });
    test.each\`x\`('d', () => { expect(1); });
    test('e', async (t) => { await t.test('f', () => t.assert.ok(1)); });
    describe('g', () => {}); /x/.test('y'); regex.test('z'); test.describe('h', () => {}); test.beforeEach(() => {});
  `);
  assert.deepEqual(r, { total: 6, pulados: 0, semAssercao: [] });
});

test('testes: pulado é o que não roda nunca, não o que depende da máquina', () => {
  const r = testesDe(`
    test.skip('a', () => {}); xit('b', () => {}); test.todo('c'); it('d');
    test('e', { skip: true }, () => {}); test('f', { todo: 'motivo' }, () => {});
    test('g', { skip: !temGit }, () => { assert(1); }); test('h', { skip: temGit ? false : 'sem git' }, () => { assert(1); });
    describe.skip('i', () => { it('j', () => {}); });
  `);
  assert.deepEqual(r, { total: 9, pulados: 7, semAssercao: [] });
});

test('testes: acusa o que não confere nada, direto nem por função do arquivo', () => {
  const r = testesDe(`function confereTudo() {}
function passo(x) { fundo(x); }
const fundo = (x) => { assert.ok(x); };
function vazia() { return 1; }
test('ok direto', () => { confereTudo(); });
test('ok em cadeia', () => { passo(1); });
test('ok should', () => { x.should.be.true; });
test('vazio', () => {});
test('chama', () => { vazia(); rodar(); });
test('texto', () => { rodar('assert.ok(1)'); /* expect(1) */ });
test('fora', importada);
test('local', vazia);
it('done', (done) => { app.on('fim', done); });`);
  assert.deepEqual(r, { total: 9, pulados: 0, semAssercao: [8, 9, 10, 12] });
});

test('testes: ajuda importada de arquivo de apoio fica na dúvida', () => {
  const corpo = "test('a', () => { roda(1); });";
  assert.deepEqual(testesDe(`import { roda } from './helpers.js';\n${corpo}`).semAssercao, []);
  assert.deepEqual(testesDe(`const { roda } = require('./apoio');\n${corpo}`).semAssercao, []);
  assert.deepEqual(testesDe(`import { roda } from '../src/roda.js';\n${corpo}`).semAssercao, [2]);
});

test('testes: função do projeto chamada test não é teste', () => {
  assert.equal(medirFonte("function test(a, b) {}\ntest('a', () => {});", 'a.js').testes.total, 0);
});
