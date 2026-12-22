import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faixasDoDiff, relatorio } from '../kit/skills/mutacao/scripts/linhas.mjs';

// v0.6.0, Fatia 7, Tarefa 12 (spec §4 Fatia 7, bloco "Mutação"). A skill
// hadouken-kit:mutacao: fim da frente, só linhas alteradas, sobrevivente morto
// com teste ou justificado, ferramenta por stack, sem nota percentual.

const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const ARQUIVO = path.join(repo, 'kit', 'skills', 'mutacao', 'SKILL.md');
const texto = () => fs.readFileSync(ARQUIVO, 'utf8');

test('mutacao: frontmatter com name: mutacao', () => {
  const m = texto().match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(m, 'frontmatter ausente');
  assert.match(m[1], /^name: mutacao$/m);
  assert.match(m[1], /^description: .+/m);
});

test('mutacao: cita as ferramentas por stack, o diff de linhas e o sobrevivente', () => {
  const t = texto();
  for (const termo of ['StrykerJS', 'npx', 'git diff -U0', 'mutmut', 'Stryker.NET', 'PIT', 'sobrevivente']) {
    assert.ok(t.includes(termo), `falta ${termo}`);
  }
});

test('mutacao: sem meta percentual', () => {
  assert.doesNotMatch(texto(), /\d+\s*%/);
});

test('mutacao: só o StrykerJS recebe faixas de linha (--mutate arq:ini-fim); as outras ferramentas rodam nos arquivos e descartam os sobreviventes fora do diff', () => {
  const t = texto();
  assert.ok(t.includes('--mutate "arq:ini-fim"'), 'falta a sintaxe de faixa do StrykerJS');
  assert.match(t, /mutmut, Stryker\.NET e PIT, rode nos arquivos alterados/);
  assert.match(t, /descarte os sobreviventes fora das linhas do `git diff -U0`/);
  assert.doesNotMatch(t, /passe só essas faixas à ferramenta/);
});

const LINHAS = path.join(repo, 'kit', 'skills', 'mutacao', 'scripts', 'linhas.mjs');

test('linhas.mjs: faixas só do lado novo, sem teste, doc nem remoção', () => {
  const diff = [
    '+++ b/src/a.js', '@@ -1 +1,2 @@ x', '-a', '+b', '+++ b/falso.js', '@@ -9,2 +10,0 @@', '-c', '-d', '@@ -20,0 +21 @@', '+e',
    '+++ b/src/com espaco.py\t', '@@ -0,0 +1,3 @@', '+1', '+2', '+3',
    '+++ b/test/a.js', '@@ -1 +1 @@', '-a', '+b', '+++ b/src/a.test.ts', '@@ -1 +1 @@', '-a', '+b',
    '+++ b/README.md', '@@ -1 +1 @@', '-a', '+b', '',
  ].join('\n');
  const f = faixasDoDiff(diff);
  assert.deepEqual([...f], [['src/a.js', [[1, 2], [21, 21]]], ['src/com espaco.py', [[1, 3]]]]);
  assert.equal(relatorio(f), 'src/a.js:1-2,21-21\nsrc/com espaco.py:1-3\n\nStrykerJS: --mutate "src/a.js:1-2,src/a.js:21-21"');
  assert.match(relatorio(new Map()), /não há o que mutar/);
});

test('linhas.mjs: num repositório de verdade, sem base, compara com a principal', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kit mutacao '));
  try {
    const g = (...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...a], { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
    const rodar = (...a) => spawnSync(process.execPath, [LINHAS, ...a], { cwd: dir, encoding: 'utf8', timeout: 30_000 });
    g('init', '-q', '-b', 'main');
    fs.writeFileSync(path.join(dir, 'ação.js'), 'um\ndois\n');
    g('add', '.'); g('commit', '-qm', 'a');
    assert.match(rodar().stdout, /não há o que mutar/);
    g('checkout', '-qb', 'ramo');
    fs.writeFileSync(path.join(dir, 'ação.js'), 'um\nmudou\ntres\n');
    g('commit', '-qam', 'b');
    const r = rodar();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout, 'ação.js:2-3\n\nStrykerJS: --mutate "ação.js:2-3"\n');
    fs.writeFileSync(path.join(dir, 'ação.js'), 'solto\n');
    assert.match(rodar('main').stderr, /sem commit/);
    assert.equal(rodar('nao-existe').status, 2);
    assert.equal(rodar('--output=x').status, 2);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
