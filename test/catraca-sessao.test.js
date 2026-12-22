import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { arquivosDaCatraca, conferirCatraca } from '../src/catraca/sessao.js';
import { linhasDoAviso, skillPara } from '../src/catraca/aviso.js';
import { LIMIARES } from '../src/catraca/comparar.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const raiz = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hdk sessão ç-')));
after(() => fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5 }));
const ifs = (k) => `export function f(a) {\n${Array.from({ length: k }, (_, i) => `  if (a === ${i}) return ${i};`).join('\n')}\n  return a;\n}\n`;

let n = 0;
function cenario() {
  const base = path.join(raiz, String(n++));
  const topo = path.join(base, 'projeto');
  const dir = path.join(base, 'dados');
  fs.mkdirSync(topo, { recursive: true });
  fs.mkdirSync(dir);
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...a], { cwd: topo, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  g('init', '-q', '-b', 'main');
  const commit = (arquivos) => {
    for (const [a, t] of Object.entries(arquivos)) fs.writeFileSync(path.join(topo, a), t);
    g('add', '-A');
    g('commit', '-q', '-m', 'm');
  };
  const disparos = [];
  const pedido = (agoraMs = Date.now()) => conferirCatraca({ dir, cwd: topo, agoraMs, lancar: (_, args) => disparos.push(args) });
  const medir = (args = disparos.at(-1)) => {
    const r = spawnSync(process.execPath, [path.join(REPO, 'src', 'catraca', 'medir-main.js'), ...args], { encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: base } });
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', '']);
  };
  return { base, topo, dir, g, commit, disparos, pedido, medir };
}

test('do commit ao aviso: dispara uma vez, mostra uma vez', () => {
  const c = cenario();
  c.commit({ 'a.js': ifs(10) });
  assert.deepEqual(c.pedido(), []);
  assert.deepEqual(c.pedido(), []);
  assert.equal(c.disparos.length, 0, 'o projeto novo só é anotado');
  c.commit({ 'a.js': ifs(30) });
  assert.deepEqual(c.pedido(), []);
  c.pedido();
  assert.equal(c.disparos.length, 1);
  c.medir();
  const linhas = c.pedido();
  assert.match(linhas[0], /^hadouken: o último commit piorou o código\. complexidade: 11 → 31, limite 20, f em a\.js:1\. Conserto: /);
  assert.match(linhas.at(-1), /config projeto catraca desliga/);
  assert.deepEqual(c.pedido(), []);
  c.commit({ 'a.js': ifs(45) });
  c.pedido();
  c.medir();
  assert.doesNotMatch(c.pedido().join('\n'), /desliga/, 'a explicação sai uma vez');
  assert.equal(c.g('status', '--porcelain'), '', 'nada gravado no projeto');
});

test('num ramo, a mesma piora não se repete a cada commit', () => {
  const c = cenario();
  c.commit({ 'a.js': ifs(1) });
  c.pedido();
  c.g('checkout', '-q', '-b', 'f');
  const passo = (arquivos) => { c.commit(arquivos); c.pedido(); c.medir(); return c.pedido().join('\n'); };
  assert.match(passo({ 'a.js': ifs(30) }), /30|31/);
  assert.equal(passo({ 'a.js': `${ifs(30)}// nota\n` }), '');
  assert.match(passo({ 'a.js': ifs(50) }), /51/);
  assert.equal(passo({ 'b.js': ifs(2) }), '', 'outro arquivo');
  assert.equal(passo({ 'a.js': `${ifs(50)}// nota\n` }), '', 'não volta depois de um commit em outro arquivo');
  c.g('checkout', '-q', '-b', 'g', 'main');
  passo({ 'c.js': ifs(2) });
  c.g('checkout', '-q', 'f');
  c.pedido();
  assert.equal(passo({ 'a.js': `${ifs(50)}// nota 2\n` }), '', 'nem depois de ir a outro ramo');
  assert.equal(passo({ 'a.js': ifs(2) }), '');
  assert.match(passo({ 'a.js': ifs(40) }), /41/, 'melhorou e piorou de novo: diz de novo');
});

test('commit que não pôde ser medido entra na medida seguinte', () => {
  const c = cenario();
  c.commit({ 'a.js': ifs(1) });
  c.pedido();
  c.commit({ 'b.js': ifs(2) });
  c.pedido();
  c.medir();
  const { trava } = arquivosDaCatraca(c.dir, c.topo);
  c.commit({ 'a.js': ifs(40) });
  c.pedido();
  fs.writeFileSync(trava, 'outra');
  c.medir();
  assert.equal(fs.readFileSync(trava, 'utf8'), 'outra', 'a trava de outra medida fica');
  fs.rmSync(trava);
  c.commit({ 'b.js': ifs(3) });
  c.pedido();
  c.medir();
  assert.match(c.pedido().join('\n'), /2 → 41, limite 20, f em a\.js/);
});

test('trava de outra medida, aviso velho e argumento ruim: silêncio', () => {
  const c = cenario();
  c.commit({ 'a.js': ifs(1) });
  c.pedido();
  c.commit({ 'a.js': ifs(40) });
  c.pedido();
  const arqs = arquivosDaCatraca(c.dir, c.topo);
  fs.writeFileSync(arqs.trava, '1');
  c.medir();
  assert.ok(!fs.existsSync(arqs.aviso));
  fs.rmSync(arqs.trava);
  c.medir();
  assert.ok(!fs.existsSync(arqs.trava));
  assert.deepEqual(c.pedido(Date.now() + 25 * 3_600_000), []);
  c.medir(['x', 'y', 'z', '', '']);
  assert.deepEqual(conferirCatraca({ dir: c.dir, cwd: c.base, agoraMs: Date.now() }), [], 'sem git');
});

test('a base do projeto manda nos limiares da sessão', () => {
  const c = cenario();
  fs.mkdirSync(path.join(c.topo, '.catraca'));
  fs.writeFileSync(path.join(c.topo, '.catraca', 'base.json'), JSON.stringify({ limiares: { complexidade: 99, cognitiva: 99 } }));
  c.commit({ 'a.js': ifs(1) });
  c.pedido();
  c.commit({ 'a.js': ifs(40) });
  c.pedido();
  c.medir();
  assert.deepEqual(c.pedido(), []);
});

test('a oferta da CI sai uma vez, só em projeto JS com GitHub', () => {
  const c = cenario();
  c.g('remote', 'add', 'origin', 'https://github.com/exemplo/x.git');
  c.commit({ 'package.json': '{}' });
  assert.match(c.pedido().join(), /hadouken:catraca-ci/);
  assert.deepEqual(c.pedido(), []);
  const semRemoto = cenario();
  semRemoto.commit({ 'package.json': '{}' });
  assert.deepEqual(semRemoto.pedido(), []);
});

test('texto: nome hostil limpo, skill só instalada, regras com texto próprio', () => {
  const onde = { arquivo: 'a\u001b[31m\u202e\n.js', nome: 'f`x`', linha: 3, antes: null, agora: 40 };
  const aviso = (extra) => linhasDoAviso({ piorou: [], grande: null, limiares: LIMIARES, instalados: [], primeira: false, ...extra });
  const [l] = aviso({ piorou: [{ regra: 'complexidade', antes: 0, agora: 20, arquivos: [], onde }] });
  assert.match(l, /complexidade: 40, código novo, limite 20, fx em a\.js:3\./);
  const [semPar] = aviso({ piorou: [{ regra: 'complexidade', antes: 0, agora: 20, arquivos: [], onde: { ...onde, nome: '(anônima)' } }] });
  assert.match(semPar, /complexidade: 40, limite 20, \(anônima\) em/);
  assert.deepEqual(aviso({}), []);
  assert.match(aviso({ grande: 1_500 })[0], /1500 linhas novas/);
  const clone = { a: { arquivo: 'a.js', inicio: 1 }, b: { arquivo: 'b.js', inicio: 9 } };
  assert.match(aviso({ piorou: [{ regra: 'repeticao', antes: 0, agora: 30, par: clone, onde }] })[0], /0 → 30 \(a\.js:1 e b\.js:9\).*mesmo conhecimento/);
  assert.match(aviso({ piorou: [{ regra: 'ciclos', antes: 0, agora: 1, ciclos: ['x/a.js > y/b.js'], onde }] })[0], /x\/a\.js ↔ y\/b\.js/);
  assert.equal(skillPara('testes', []), null);
  assert.equal(skillPara('testes', ['hadouken-kit@m']), '/hadouken-kit:mutacao');
  assert.equal(skillPara('desenho', ['mattpocock-skills@m']), '/mattpocock-skills:codebase-design');
});
