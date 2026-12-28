import { after, test } from 'node:test';
import { testeDeTempo } from './tempo.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { esquecerIdioma } from '../src/idioma-textos.js';
import { MARCA_CI, WORKFLOW, embutir } from '../src/catraca/embutir.js';
import { instalarCi } from '../src/catraca/instalar-ci.js';
import { lerBase, medirProjeto } from '../src/catraca/ci.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const raiz = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hdk ci ç-')));
after(() => fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5 }));
const ifs = (k) => `export function f(a) {\n${Array.from({ length: k }, (_, i) => `  if (a === ${i}) return ${i};`).join('\n')}\n  return a;\n}\n`;

let n = 0;
function projeto(arquivos = { 'src/a.js': ifs(1) }) {
  const topo = path.join(raiz, `p${n++}`);
  fs.mkdirSync(topo);
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...a], { cwd: topo, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  const por = (novos) => {
    for (const [a, t] of Object.entries(novos)) {
      fs.mkdirSync(path.dirname(path.join(topo, a)), { recursive: true });
      fs.writeFileSync(path.join(topo, a), t);
    }
  };
  const commit = (novos = {}) => { por(novos); g('add', '-A'); g('commit', '-q', '--allow-empty', '-m', 'm'); };
  g('init', '-q', '-b', 'main');
  commit(arquivos);
  const medir = (args = [], env = {}) => spawnSync(process.execPath, ['.catraca/medir.mjs', ...args], { cwd: topo, encoding: 'utf8', env: { ...process.env, GITHUB_EVENT_NAME: '', GITHUB_STEP_SUMMARY: '', ...env } });
  return { topo, g, por, commit, medir };
}

test('o arquivo único roda sem o Hadouken e mede igual ao original', () => {
  const texto = embutir();
  assert.doesNotMatch(texto, /from '\.\.?\//);
  assert.doesNotMatch(texto, /\bimport\(/);
  const p = projeto({ 'src/a.js': ifs(30), 'src/b.ts': 'export const x: number = 1;\n' });
  p.por({ '.catraca/medir.mjs': texto });
  const r = p.medir(['--gravar']);
  assert.deepEqual([r.status, r.stderr], [0, '']);
  const base = lerBase(fs.readFileSync(path.join(p.topo, '.catraca/base.json'), 'utf8'));
  assert.deepEqual(base.resumo, medirProjeto(p.topo).resumo);
  assert.deepEqual(base.resumo.arquivos, { 'src/a.js': { complexidade: 11, cognitiva: 10 } });
});

test('instalar grava três arquivos; piorar fica vermelho, gravar aceita, melhorar fica verde', () => {
  const p = projeto({ 'src/a.js': ifs(25) });
  assert.match(instalarCi(path.join(p.topo, 'src')), /catraca do PR pronta/);
  assert.deepEqual(p.g('status', '--porcelain', '-uall').split('\n').map((l) => l.slice(-22)).length, 3);
  p.commit();
  assert.equal(p.medir().status, 0);
  p.por({ 'src/a.js': ifs(26) });
  assert.equal(p.medir().status, 0, 'dentro da folga de 10%');
  p.por({ 'src/a.js': ifs(40) });
  const pior = p.medir();
  assert.equal(pior.status, 1);
  assert.match(pior.stdout, /- src\/a\.js: complexidade acima do limite 6 → 21 \(f, linha 1: 41\)\. Conserto: /);
  assert.equal(p.medir(['--gravar']).status, 0);
  assert.equal(p.medir().status, 0);
  p.por({ 'src/a.js': ifs(1) });
  const melhor = p.medir();
  assert.equal(melhor.status, 0);
  assert.match(melhor.stdout, /Melhorou: complexidade 21 → 0/);
});

test('no PR, o resumo mostra pioras aceitas, limites mudados e medidor trocado', () => {
  const p = projeto({ 'src/a.js': ifs(1) });
  instalarCi(p.topo);
  p.commit();
  p.g('checkout', '-q', '-b', 'f');
  p.por({ 'src/a.js': ifs(40) });
  p.medir(['--gravar']);
  const arq = path.join(p.topo, '.catraca/base.json');
  fs.writeFileSync(arq, JSON.stringify({ ...JSON.parse(fs.readFileSync(arq, 'utf8')), tolerancia: 5 }));
  fs.appendFileSync(path.join(p.topo, '.catraca/medir.mjs'), '// x\n');
  p.commit();
  p.g('checkout', '-q', 'main');
  p.g('merge', '-q', '--no-ff', '--no-edit', 'f');
  const resumo = path.join(raiz, 'resumo.md');
  const r = p.medir([], { GITHUB_EVENT_NAME: 'pull_request', GITHUB_STEP_SUMMARY: resumo });
  assert.equal(r.status, 0);
  const texto = fs.readFileSync(resumo, 'utf8').replaceAll('\\', '');
  assert.match(texto, /Pioras aceitas neste PR:[\s\S]*src\/a\.js: complexidade/);
  assert.match(texto, /muda os limites ou a tolerância/);
  assert.match(texto, /muda a própria catraca: \.catraca\/medir\.mjs/);
});

// Num PR de verdade o checkout é a mescla, com a branch de destino em HEAD^1.
function abrirPr(p, novos, { gravar = false } = {}) {
  p.g('checkout', '-q', '-b', `pr${n++}`);
  p.commit(novos);
  if (gravar) { p.medir(['--gravar']); p.commit(); }
  const ramo = p.g('rev-parse', '--abbrev-ref', 'HEAD');
  p.g('checkout', '-q', 'main');
  p.g('merge', '-q', '--no-ff', '--no-edit', ramo);
  const resumo = path.join(raiz, `resumo${n++}.md`);
  const r = p.medir([], { GITHUB_EVENT_NAME: 'pull_request', GITHUB_STEP_SUMMARY: resumo });
  return { ...r, resumo: fs.readFileSync(resumo, 'utf8') };
}
const comCatraca = (arquivos) => {
  const p = projeto(arquivos);
  instalarCi(p.topo);
  p.commit();
  return p;
};

test('tirar o arquivo da medida não é melhora, e o PR mostra', () => {
  const p = comCatraca({ 'src/a.js': ifs(30), 'src/m.mts': 'export const x: number = 1;\n' });
  const r = abrirPr(p, { 'src/a.js': `// DO NOT EDIT\n${ifs(60)}`, 'src/b.gen.js': ifs(60), 'src/m.mts': ifs(50) });
  assert.doesNotMatch(r.stdout, /Melhorou/);
  assert.match(r.stdout, /tira arquivos da medida: src\/a\.js\./);
  assert.match(r.stdout, /sem medida \(.*\): src\/b\.gen\.js\./);
  assert.match(r.stdout, /src\/m\.mts: complexidade/, '.mts é medido');
});

test('a base sai do commit, e não do que está aberto na pasta', () => {
  const p = projeto({ 'src/a.js': ifs(40) });
  p.por({ 'src/a.js': ifs(1) });
  instalarCi(p.topo);
  p.g('checkout', '-q', '--', 'src/a.js');
  assert.equal(p.medir().status, 0);
  const q = projeto({ 'pkgA/a.js': ifs(1), 'pkgB/b.js': ifs(40) });
  q.g('sparse-checkout', 'set', 'pkgA');
  assert.ok(!fs.existsSync(path.join(q.topo, 'pkgB')));
  instalarCi(q.topo);
  assert.match(q.medir().stdout, /^Não piorou nestas medidas\.\s*$/, 'o que o sparse checkout esconde também conta');
});

test('a folga gasta por outro PR não derruba quem não piorou nada', () => {
  const p = comCatraca({ 'src/a.js': ifs(30), 'src/b.js': ifs(30) });
  assert.equal(abrirPr(p, { 'src/a.js': ifs(32) }).status, 0);
  const c = abrirPr(p, { 'src/b.js': ifs(31) });
  assert.equal(c.status, 1, 'passou da folga com a parte deste PR');
  assert.match(c.stdout, /- src\/b\.js: complexidade acima do limite 11 → 12/);
  assert.doesNotMatch(c.stdout, /- src\/a\.js/);
  assert.match(c.stdout, /complexidade no projeto: 22 na base, 24 na branch de destino, 25 com este PR/);
  const d = abrirPr(p, { 'src/c.js': ifs(2) });
  assert.equal(d.status, 0, 'a main já estava pior; este PR não aumentou');
  assert.match(d.stdout, /já estava pior que a base em: complexidade/);
});

test('apagar testes aparece no PR, mesmo com a base regravada', () => {
  const testes = "import { test } from 'node:test';\nimport assert from 'node:assert';\ntest('a', () => { assert.ok(1); });\ntest('b', () => { assert.ok(1); });\n";
  const p = comCatraca({ 'src/a.js': ifs(1), 'test/a.test.js': testes });
  assert.match(abrirPr(p, { 'test/a.test.js': '' }, { gravar: true }).stdout, /tinha 2 testes e com este PR fica com 0/);
});

test('repositório no formato reftable também instala', (t) => {
  const topo = path.join(raiz, `ref${n++}`);
  fs.mkdirSync(topo);
  const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: topo, stdio: ['ignore', 'pipe', 'ignore'] });
  try { g('init', '-q', '--ref-format=reftable'); } catch { t.skip('git sem reftable'); return; }
  fs.writeFileSync(path.join(topo, 'a.js'), ifs(1));
  g('add', '-A');
  g('commit', '-q', '-m', 'm');
  assert.match(instalarCi(topo), /catraca do PR pronta/);
});

test('nome de arquivo não vira link nem imagem no resumo', () => {
  const p = comCatraca({ 'src/a.js': ifs(1) });
  const r = abrirPr(p, { '![x](www.exemplo.com)/a.js': ifs(60) });
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.resumo, /(?<!\\)[[\]()!]|www\.exemplo/);
});

test('git plantado no repositório não roda', () => {
  const p = comCatraca({ 'src/a.js': ifs(1) });
  const windows = process.platform === 'win32';
  if (windows) fs.copyFileSync(path.join(process.env.SystemRoot, 'System32', 'hostname.exe'), path.join(p.topo, 'git.exe'));
  else fs.writeFileSync(path.join(p.topo, 'git'), '#!/bin/sh\necho plantado\n', { mode: 0o755 });
  const chave = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH');
  assert.equal(p.medir([], { [chave]: `.${path.delimiter}${process.env[chave]}` }).status, 0);
});

test('rodar de novo mantém a base e o workflow editado', () => {
  const p = projeto();
  instalarCi(p.topo);
  const base = path.join(p.topo, '.catraca/base.json');
  const fluxo = path.join(p.topo, '.github/workflows/catraca.yml');
  assert.equal(fs.readFileSync(fluxo, 'utf8'), WORKFLOW);
  const antes = fs.readFileSync(base, 'utf8');
  fs.writeFileSync(fluxo, 'name: meu\n');
  p.por({ 'src/a.js': ifs(50) });
  assert.match(instalarCi(p.topo), /atualizada\. O workflow foi editado por você[\s\S]*O código piorou/);
  assert.equal(fs.readFileSync(base, 'utf8'), antes);
  assert.equal(fs.readFileSync(fluxo, 'utf8'), 'name: meu\n');
});

test('sem git, sem base, base estragada e pasta que é link', () => {
  assert.match(instalarCi(raiz), /nada mudado/);
  const p = projeto();
  p.por({ '.catraca/medir.mjs': embutir() });
  assert.equal(p.medir().status, 1);
  for (const ruim of ['{', '[]', '{"resumo":{"arquivos":{"a":{"x":"y"}}}}']) {
    fs.writeFileSync(path.join(p.topo, '.catraca/base.json'), ruim);
    assert.match(p.medir().stdout, /Sem .*base\.json válido/);
    assert.equal(p.medir(['--gravar']).status, 1, 'não troca os limites da pessoa pelos de fábrica');
    assert.equal(fs.readFileSync(path.join(p.topo, '.catraca/base.json'), 'utf8'), ruim);
  }
  const q = projeto();
  const fora = path.join(raiz, 'fora');
  fs.mkdirSync(fora);
  fs.symlinkSync(fora, path.join(q.topo, '.catraca'), 'junction');
  assert.match(instalarCi(q.topo), /link/);
  assert.deepEqual(fs.readdirSync(fora), []);
});

test('o workflow só lê, com ações presas por SHA e sem instalar nada', () => {
  assert.match(WORKFLOW, new RegExp(MARCA_CI));
  assert.match(WORKFLOW, /permissions:\n {2}contents: read\n/);
  for (const l of WORKFLOW.match(/uses: .*/g)) assert.match(l, /@[0-9a-f]{40} # v/);
  assert.doesNotMatch(WORKFLOW, /npm|pull_request_target|secrets/);
});

testeDeTempo('o projeto do Hadouken inteiro é medido em menos de 10 s', () => {
  const t = Date.now();
  assert.ok(medirProjeto(REPO).medidas.size > 200);
  assert.ok(Date.now() - t < 10_000, `${Date.now() - t} ms`);
});

test('freio: pede o clique para gravar a base, e só para isso', () => {
  const home = fs.mkdtempSync(path.join(raiz, 'h'));
  const freio = (tool_name, tool_input) => {
    const r = spawnSync(process.execPath, [path.join(REPO, 'src/hooks/freio-catraca.js')], { input: JSON.stringify({ hook_event_name: 'PreToolUse', tool_name, tool_input }), encoding: 'utf8', env: { ...process.env, HADOUKEN_HOME: home } });
    return r.stdout === '' ? null : JSON.parse(r.stdout).hookSpecificOutput.permissionDecision;
  };
  assert.equal(freio('Bash', { command: 'node .catraca/medir.mjs --gravar' }), 'ask');
  assert.equal(freio('PowerShell', { command: 'cd x; node .catraca\\medir.mjs --gravar' }), 'ask');
  assert.equal(freio('Edit', { file_path: path.join(raiz, '.catraca', 'base.json') }), 'ask');
  assert.equal(freio('Bash', { command: 'echo {} > .catraca/base.json' }), 'ask');
  assert.equal(freio('Bash', { command: "sed -i 's/1/9/' .catraca/base.json" }), 'ask');
  for (const command of [
    'cd .catraca && node medir.mjs --gravar', 'node .catraca/medir.mjs \\\n  --gravar', 'cp x.json .catraca/base.json', 'mv x .catraca/base.json',
    'git checkout main -- .catraca/base.json', 'cat x | tee .catraca/base.json', 'cd .catraca; cat ../x > base.json',
  ]) assert.equal(freio('Bash', { command }), 'ask', command);
  assert.equal(freio('PowerShell', { command: "'{}' | Set-Content .catraca\\base.json" }), 'ask');
  for (const command of ['jq . .catraca/base.json 2>/dev/null', 'cd x && git -C . diff .catraca/base.json', 'node .catraca/medir.mjs', 'git add .catraca/base.json && git commit -m "base"', 'cat .catraca/base.json', 'node .catraca/medir.mjs; npm x --gravar']) {
    assert.equal(freio('Bash', { command }), null, command);
  }
  assert.equal(freio('Edit', { file_path: path.join(raiz, 'base.json') }), null);
});

test('o comando só vale digitado', () => {
  const home = fs.mkdtempSync(path.join(raiz, 'h'));
  const p = projeto();
  const r = spawnSync(process.execPath, [path.join(REPO, 'src/hooks/catraca-ci.js')], { input: JSON.stringify({ hook_event_name: 'UserPromptExpansion', command_name: 'hadouken:catraca-ci', cwd: p.topo }), encoding: 'utf8', env: { ...process.env, HADOUKEN_HOME: home, CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' } });
  assert.match(JSON.parse(r.stdout).reason, /só vale digitado/);
  assert.ok(!fs.existsSync(path.join(p.topo, '.catraca')));
});

test('rodar de novo, em inglês: cada linha do medidor sai traduzida', (t) => {
  const antes = process.env.HADOUKEN_IDIOMA;
  t.after(() => { if (antes === undefined) delete process.env.HADOUKEN_IDIOMA; else process.env.HADOUKEN_IDIOMA = antes; esquecerIdioma(); });
  process.env.HADOUKEN_IDIOMA = 'en';
  esquecerIdioma();
  const meio = (topo) => instalarCi(topo).split('\n').slice(1, -3);
  const p = projeto({ 'src/a.js': ifs(30), 'src/x/m.js': 'export const m = 1;\n', 'src/y/n.js': 'export const n = 1;\n', 'test/a.test.js': "test('a', () => { assert.ok(1); });\ntest('b', () => { assert.ok(1); });\n" });
  instalarCi(p.topo);
  p.por({ 'src/a.js': ifs(60), 'src/x/m.js': "import { n } from '../y/n.js';\nexport const m = () => n;\n", 'src/y/n.js': "import { m } from '../x/m.js';\nexport const n = () => m;\n", 'test/a.test.js': "test.skip('a', () => { assert.ok(1); });\ntest('b', () => { f(); });\n" });
  assert.deepEqual(meio(p.topo).sort(), [
    '- src/a.js: complexity over the limit 11 → 41 (f, line 1: 61). Fix: Extract Function or Decompose Conditional.',
    '- src/a.js: reading effort over the limit 10 → 40 (f, line 1: 60). Fix: Extract Function or Guard Clauses.',
    '- src/x/m.js  src/y/n.js: dependency cycle. Fix: Move the shared part to a module that both use.',
    '- test/a.test.js: skipped tests over the limit 0 → 1. Fix: Turn the test back on, or delete it and say why.',
    '- test/a.test.js: tests without assertions over the limit 0 → 1. Fix: Write the assertion that would fail without the change.',
    'The code got worse:',
    'To accept it on purpose: node .catraca/medir.mjs --gravar, and explain it in the PR.',
  ].sort());
  p.por({ 'src/a.js': ifs(1), 'src/x/m.js': 'export const m = 1;\n', 'test/a.test.js': "test('a', () => { assert.ok(1); });\n" });
  assert.deepEqual(meio(p.topo), [
    'Nothing got worse on these measures.',
    'Note: the project had 2 tests and now has 1.',
    'Improved: complexity 11 → 0; reading effort 10 → 0. To lock the improvement in: node .catraca/medir.mjs --gravar',
  ]);
  fs.writeFileSync(path.join(p.topo, '.catraca/base.json'), '{');
  assert.deepEqual(meio(p.topo), ['No valid .catraca/base.json. Run: node .catraca/medir.mjs --gravar']);

  const blocos = (n2, v = 'q') => Array.from({ length: n2 }, (_, i) => `export const ${v}${i} = (z) => { const k = z + ${i}; return k * ${i} - z; };`).join('\n');
  const r = projeto({ 'src/c.js': blocos(40), 'src/d.js': 'export const d = 1;\n' });
  instalarCi(r.topo);
  r.por({ 'src/d.js': blocos(40) });
  assert.equal(meio(r.topo)[1], '- duplicated lines: 0 → 40, the largest in src/c.js:1 and src/d.js:1. Fix: Extract Function, if it is the same knowledge.');
});
