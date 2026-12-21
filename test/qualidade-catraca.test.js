import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contarEslint, contarJscpd, juntar, comparar } from '../.github/qualidade/medir.mjs';

// v0.8.4: a catraca de qualidade. Aqui só a lógica, sem as ferramentas, que
// só a CI instala (.github/qualidade). O job "qualidade" roda a medição.

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const raiz = path.join(repo, 'x');

test('catraca: o ESLint conta por arquivo e por regra, com caminho relativo e barra normal', () => {
  const r = contarEslint([
    { filePath: path.join(raiz, 'src', 'a.js'), messages: [{ ruleId: 'complexity' }, { ruleId: 'complexity' }, { ruleId: 'max-params' }] },
    { filePath: path.join(raiz, 'src', 'sub', 'b.js'), messages: [] },
    { filePath: path.join(raiz, 'src', 'c.js'), messages: [{ ruleId: null, fatal: true }] },
  ], raiz);
  assert.deepEqual(r, {
    'src/a.js': { complexity: 2, 'max-params': 1 },
    'src/c.js': { 'erro-de-leitura': 1 },
  });
});

test('catraca: o jscpd soma as linhas repetidas dos dois lados de cada trecho', () => {
  const r = contarJscpd({ duplicates: [
    { lines: 10, firstFile: { name: path.join(raiz, 'src', 'a.js') }, secondFile: { name: path.join(raiz, 'src', 'b.js') } },
    { lines: 4, firstFile: { name: path.join(raiz, 'src', 'a.js') }, secondFile: { name: path.join(raiz, 'src', 'a.js') } },
  ] }, raiz);
  assert.deepEqual(r, { 'src/a.js': { 'linhas-repetidas': 18 }, 'src/b.js': { 'linhas-repetidas': 10 } });
});

test('catraca: relatório do jscpd sem duplicates conta zero', () => {
  assert.deepEqual(contarJscpd({}, raiz), {});
});

test('catraca: juntar soma as duas contagens sem perder regra', () => {
  assert.deepEqual(
    juntar({ 'a.js': { complexity: 1 } }, { 'a.js': { 'linhas-repetidas': 5 }, 'b.js': { 'linhas-repetidas': 3 } }),
    { 'a.js': { complexity: 1, 'linhas-repetidas': 5 }, 'b.js': { 'linhas-repetidas': 3 } },
  );
});

test('catraca: piora em qualquer arquivo e regra aparece, mesmo com melhora em outro', () => {
  const base = { 'a.js': { complexity: 2 }, 'b.js': { 'max-params': 1 } };
  const atual = { 'a.js': { complexity: 1 }, 'b.js': { 'max-params': 2 } };
  const r = comparar(base, atual);
  assert.deepEqual(r.piorou, [{ arquivo: 'b.js', regra: 'max-params', antes: 1, agora: 2 }]);
  assert.deepEqual(r.melhorou, [{ arquivo: 'a.js', regra: 'complexity', antes: 2, agora: 1 }]);
});

test('catraca: arquivo novo com achado piora; arquivo que sumiu melhora', () => {
  const r = comparar({ 'velho.js': { complexity: 1 } }, { 'novo.js': { eqeqeq: 1 } });
  assert.deepEqual(r.piorou, [{ arquivo: 'novo.js', regra: 'eqeqeq', antes: 0, agora: 1 }]);
  assert.deepEqual(r.melhorou, [{ arquivo: 'velho.js', regra: 'complexity', antes: 1, agora: 0 }]);
});

test('catraca: igual à base não piora nem melhora', () => {
  const b = { 'a.js': { complexity: 3, 'linhas-repetidas': 12 } };
  assert.deepEqual(comparar(b, structuredClone(b)), { piorou: [], melhorou: [] });
});

test('catraca: a base gravada no repositório tem só contagens positivas e inteiras', () => {
  const base = JSON.parse(fs.readFileSync(path.join(repo, '.github', 'qualidade', 'base.json'), 'utf8'));
  assert.ok(Object.keys(base).length > 0);
  for (const [arq, regras] of Object.entries(base)) {
    assert.ok(!arq.includes('\\') && !path.isAbsolute(arq), arq);
    for (const [regra, n] of Object.entries(regras)) assert.ok(Number.isInteger(n) && n > 0, `${arq} ${regra} ${n}`);
  }
});

test('catraca: o CI roda a medição com as ferramentas do lockfile', () => {
  const ci = fs.readFileSync(path.join(repo, '.github', 'workflows', 'ci.yml'), 'utf8');
  assert.match(ci, /npm ci --prefix \.github\/qualidade/);
  assert.match(ci, /node \.github\/qualidade\/medir\.mjs/);
  const pac = JSON.parse(fs.readFileSync(path.join(repo, '.github', 'qualidade', 'package.json'), 'utf8'));
  for (const [nome, v] of Object.entries(pac.devDependencies)) assert.match(v, /^\d+\.\d+\.\d+$/, `${nome} sem versão exata`);
});
