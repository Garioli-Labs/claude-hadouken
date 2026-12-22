import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { abrirGit } from '../src/catraca/git.js';
import { lerCabeca } from '../src/catraca/cabeca.js';
import { inicioDoTrabalho, medirMudanca } from '../src/catraca/mudanca.js';
import { medirTextos, mensuravel, regrasDe } from '../src/catraca/medida.js';

const raiz = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hadouken catraca ção-')));
after(() => fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5 }));

let n = 0;
function novoRepo() {
  const topo = path.join(raiz, `r${n++}`);
  fs.mkdirSync(topo);
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...a], { cwd: topo, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  g('init', '-q', '-b', 'main');
  const por = (arquivos) => {
    for (const [a, t] of Object.entries(arquivos)) {
      const c = path.join(topo, a);
      if (t === null) fs.rmSync(c);
      else { fs.mkdirSync(path.dirname(c), { recursive: true }); fs.writeFileSync(c, t); }
    }
  };
  const commit = (arquivos, msg = 'm') => { por(arquivos); g('add', '-A'); g('commit', '-q', '-m', msg); return g('rev-parse', 'HEAD'); };
  const medir = (shaVisto) => {
    const c = lerCabeca(topo);
    return medirMudanca({ git: abrirGit(topo), sha: c.sha, ramo: c.ramo, shaVisto, regras: regrasDe(null) });
  };
  return { topo, g, por, commit, medir };
}
const ifs = (k, nome = 'f') => `export function ${nome}(a) {\n${Array.from({ length: k }, (_, i) => `  if (a === ${i}) return ${i};`).join('\n')}\n  return a;\n}\n`;
const regras = (r) => r.piorou.map((i) => i.regra);

test('cabeça: ramo, HEAD solto, packed-refs, subpasta, cópia de trabalho e sem commit', () => {
  const r = novoRepo();
  assert.equal(lerCabeca(r.topo), null, 'repositório sem commit');
  const sha = r.commit({ 'src/a.js': ifs(1) });
  assert.deepEqual([lerCabeca(path.join(r.topo, 'src')).sha, lerCabeca(r.topo).ramo], [sha, 'main']);
  r.g('pack-refs', '--all');
  assert.equal(lerCabeca(r.topo).sha, sha, 'packed-refs');
  const copia = `${r.topo}-copia`;
  r.g('worktree', 'add', '-q', '-b', 'f/x', copia);
  assert.deepEqual([lerCabeca(copia).sha, lerCabeca(copia).ramo, lerCabeca(copia).topo], [sha, 'f/x', copia]);
  r.g('checkout', '-q', '--detach');
  assert.deepEqual([lerCabeca(r.topo).sha, lerCabeca(r.topo).ramo], [sha, null]);
  assert.equal(lerCabeca('relativo'), null);
});

test('commit que piora aponta a função, com antes e agora', () => {
  const r = novoRepo();
  const visto = r.commit({ 'src/ação b.js': ifs(10) });
  r.commit({ 'src/ação b.js': ifs(30) });
  const [item, ...resto] = r.medir(visto).piorou;
  assert.deepEqual(resto.map((i) => i.regra), ['cognitiva']);
  assert.equal(item.regra, 'complexidade');
  assert.deepEqual(item.onde, { arquivo: 'src/ação b.js', nome: 'f', linha: 1, antes: 11, agora: 31 });
});

test('renomear, dividir sem somar mais e commit inicial limpo ficam quietos', () => {
  const r = novoRepo();
  const visto = r.commit({ 'a.js': ifs(30) });
  assert.deepEqual(regras(r.medir(null)), ['complexidade', 'cognitiva'], 'o primeiro commit compara com o vazio');
  r.commit({ 'a.js': null, 'b.js': ifs(30) });
  assert.deepEqual(r.medir(visto).piorou, []);
});

test('puxar, mesclar e trocar de ramo não são trabalho novo', () => {
  const r = novoRepo();
  const visto = r.commit({ 'a.js': ifs(1) });
  r.g('checkout', '-q', '-b', 'outro');
  r.commit({ 'a.js': ifs(40) });
  r.g('checkout', '-q', 'main');
  r.commit({ 'c.js': ifs(1) });
  r.g('merge', '-q', '--no-edit', 'outro');
  assert.equal(r.medir(visto), null);
  r.g('checkout', '-q', 'outro');
  assert.equal(r.medir(visto), null);
});

test('num ramo, compara com o começo dele e só acusa arquivo dos commits novos', () => {
  const r = novoRepo();
  r.commit({ 'a.js': ifs(30), 'z.js': ifs(1) });
  r.g('checkout', '-q', '-b', 'f');
  const meio = r.commit({ 'a.js': ifs(50) });
  r.commit({ 'a.js': ifs(30) });
  assert.equal(r.medir(meio), null, 'voltou ao que era no começo do ramo');
  const pior = r.commit({ 'a.js': ifs(60) });
  assert.deepEqual(regras(r.medir(meio)), ['complexidade', 'cognitiva']);
  r.commit({ 'z.js': ifs(2) });
  assert.deepEqual(r.medir(pior).piorou, [], 'a piora é de outro commit, já visto');
});

test('ciclo entre pastas, código repetido e teste vazio', () => {
  const r = novoRepo();
  const visto = r.commit({ 'x/a.js': "import '../y/b.js';\n", 'y/b.js': 'export const b = 1;\n' });
  const bloco = Array.from({ length: 30 }, (_, i) => `  total += conta(${i}, entrada.valor, 'x${i}');`).join('\n');
  r.commit({
    'y/b.js': "import '../x/a.js';\nexport const b = 1;\n",
    'c.js': `export function c(entrada, conta) {\n  let total = 0;\n${bloco}\n  return total;\n}\n`,
    'd.js': `export function d(entrada, conta) {\n  let total = 0;\n${bloco}\n  return total;\n}\n`,
    'test/a.test.js': "import { test } from 'node:test';\ntest('nada', () => { const a = 1; a.toString(); });\n",
  });
  const m = r.medir(visto);
  assert.deepEqual(regras(m), ['semAssercao', 'repeticao', 'ciclos']);
  assert.deepEqual(m.piorou[2].ciclos, ['x/a.js > y/b.js']);
});

test('master que virou main, com origin/HEAD no nome antigo, não acusa piora alheia', () => {
  const r = novoRepo();
  const inicio = r.commit({ 'a.js': ifs(25) });
  r.g('update-ref', 'refs/remotes/origin/master', inicio);
  r.g('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/master');
  const visto = r.commit({ 'a.js': ifs(60) });
  r.commit({ 'a.js': `${ifs(60)}// nota\n` });
  assert.deepEqual(r.medir(visto).piorou, []);
});

test('cópia de um arquivo que não mudou também conta', () => {
  const r = novoRepo();
  const corpo = Array.from({ length: 30 }, (_, i) => `  total += conta(${i}, entrada.valor, 'x${i}');`).join('\n');
  const f = (nome) => `export function ${nome}(entrada, conta) {\n  let total = 0;\n${corpo}\n  return total;\n}\n`;
  const visto = r.commit({ 'a.js': f('a'), 'b.js': '' });
  const copiou = r.commit({ 'b.js': f('b') });
  const [item] = r.medir(visto).piorou;
  assert.equal(item.regra, 'repeticao');
  assert.deepEqual([item.par.a.arquivo, item.par.b.arquivo].sort(), ['a.js', 'b.js']);
  r.commit({ 'c.js': ifs(12) });
  assert.deepEqual(r.medir(copiou).piorou, [], 'a cópia que já existia não é acusada');
});

test('mudança grande avisa pelo tamanho; arquivo de máquina não é medido', () => {
  const r = novoRepo();
  const visto = r.commit({ 'a.js': '' });
  r.commit({ 'a.js': `${'f();\n'.repeat(1_100)}` });
  assert.equal(r.medir(visto).grande, 1_100);
  assert.equal(medirTextos(new Map([['a.js', `// @generated\n${ifs(50)}`], ['b.js', `x=${'1+'.repeat(4_000)}1`]])).size, 0);
  for (const a of ['node_modules/x.js', 'a/dist/x.js', 'x.min.js', 'x.d.ts', 'a.py', '.catraca/medir.mjs']) assert.ok(!mensuravel(a), a);
  assert.ok(mensuravel('src/distancia/x.ts'));
});

test('sintaxe quebrada, CRLF e BOM não derrubam a medida', () => {
  const r = novoRepo();
  const visto = r.commit({ 'a.js': ifs(30).replaceAll('\n', '\r\n'), 'q.js': 'function (' });
  r.commit({ 'a.js': `\uFEFF${ifs(30)}`, 'q.js': 'function ((((' });
  assert.deepEqual(r.medir(visto).piorou, []);
});

test('início do trabalho: para no que já foi visto', () => {
  const e = (sha, assunto) => ({ sha, assunto });
  assert.deepEqual(inicioDoTrabalho([e('3', 'commit: c'), e('2', 'commit (amend): b'), e('1', 'pull: Fast-forward')], 'x'), { base: '1' });
  assert.deepEqual(inicioDoTrabalho([e('3', 'commit: c'), e('2', 'commit: b'), e('1', 'commit: a')], '2'), { base: '2' });
  assert.equal(inicioDoTrabalho([e('3', 'commit (merge): c')], '2'), null);
  assert.equal(inicioDoTrabalho([], '2'), null);
});

test('regras de um base.json estragado viram as de fábrica', () => {
  const r = regrasDe({ limiares: { linhas: 'x', complexidade: 10, __proto__: { linhas: 1 } }, tolerancia: -1 });
  assert.deepEqual([r.limiares.linhas, r.limiares.complexidade, r.tolerancia], [80, 10, 0.1]);
});
