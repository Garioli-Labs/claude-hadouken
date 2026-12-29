import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { configColetor, SENSIVEIS, PORTA, HOST } from '../src/aprendizado/config-coletor.js';

// Fronteiras de §3.1 e a primeira barreira (§5.1, §8 "Filtro"). O teste das
// fronteiras lê o texto de src/, como o S24 de test/guarda-ameacas.test.js,
// e vale para todo arquivo novo de src/aprendizado das tasks seguintes.

const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

function listarJs(dir) {
  const achados = [];
  if (!fs.existsSync(dir)) return achados;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) achados.push(...listarJs(p));
    else if (e.name.endsWith('.js')) achados.push(p);
  }
  return achados;
}

// Módulos de rede (e worker_threads/cluster, que abrem outra linha de
// execução), com ou sem o prefixo node:, em import estático, import()
// dinâmico ou require, com aspas simples ou duplas (revisão da Task 2).
const MODULOS_REDE = '(?:http2?|https|net|dns|tls|dgram|worker_threads|cluster)';
const REDE = new RegExp([
  String.raw`node:${MODULOS_REDE}\b`,
  String.raw`\bfrom\s*['"]${MODULOS_REDE}['"]`,
  String.raw`\bimport\s*\(\s*['"](?:node:)?${MODULOS_REDE}['"]`,
  String.raw`\brequire\s*\(\s*['"](?:node:)?${MODULOS_REDE}['"]`,
  String.raw`\bfetch\s*\(`,
  String.raw`\bWebSocket\b`,
].join('|'));
const FILHO = /node:child_process|from ['"]child_process['"]|process\.binding\s*\(/;

test('o regex REDE pega http2, import() sem node:, worker_threads e cluster, e deixa passar o que não é rede', () => {
  const pega = [
    "import http2 from 'node:http2';",
    "await import('net');",
    'await import("http");',
    "await import( 'node:https' );",
    "import { Worker } from 'node:worker_threads';",
    'import cluster from "cluster";',
    "const w = require('worker_threads');",
    "import dns from 'dns';",
    'fetch (url)',
    'new WebSocket(u)',
  ];
  for (const t of pega) assert.match(t, REDE, t);
  const passa = [
    "import fs from 'node:fs';",
    "import { x } from './net-util.js';",
    "await import('./http.js');",
    'const cluster = 3; // agrupamento',
    'const rede = false;',
  ];
  for (const t of passa) assert.doesNotMatch(t, REDE, t);
});

// O que o plugin e a extensão rodam. Fora daqui, a rede é do robô (.github) e
// das ferramentas que o usuário chama (yu-ux, instaladores).
const RAIZES = ['src', 'vscode', 'hooks', 'kit/hooks', 'rea'];
const modulos = (dir) => fs.readdirSync(dir, { withFileTypes: true, recursive: true })
  .filter((e) => e.isFile() && /\.[cm]?js$/.test(e.name)).map((e) => path.join(e.parentPath ?? e.path, e.name));

test('todo módulo com rede está declarado no SECURITY.md, em português e em inglês', () => {
  const comRede = RAIZES.map((r) => path.join(repo, r)).filter((d) => fs.existsSync(d)).flatMap(modulos)
    // O REDE também pega worker_threads, que não abre conexão.
    .filter((a) => REDE.test(fs.readFileSync(a, 'utf8').replaceAll('node:worker_threads', ''))).map((a) => path.relative(repo, a).split(path.sep).join('/')).sort();
  assert.deepEqual(comRede, ['src/aprendizado/baixar.js', 'src/atualizacao/versao.js']);
  const politica = fs.readFileSync(path.join(repo, 'SECURITY.md'), 'utf8');
  const secao = (inicio) => politica.split('\n').find((l) => l.startsWith(inicio)) ?? '';
  for (const lingua of ['- **Rede:**', '- **Network:**']) {
    for (const a of comRede) assert.ok(secao(lingua).includes(`\`${a}\``), `${lingua} ${a}`);
    assert.ok(secao(lingua).includes('painel.avisarVersaoNova'), lingua);
  }
});

test('o Dependabot acompanha toda pasta com package-lock.json', () => {
  const conf = fs.readFileSync(path.join(repo, '.github', 'dependabot.yml'), 'utf8');
  for (const pasta of ['kit/skills/yu-ux-web-expert/vendor', '.github/qualidade']) {
    assert.ok(fs.existsSync(path.join(repo, pasta, 'package-lock.json')), pasta);
    assert.match(conf, new RegExp(`^    directory: /${pasta.replaceAll('.', '\\.')}$`, 'm'));
  }
});

test('§3.1: só baixar.js tem rede e só coletor.js tem processo filho', () => {
  const arquivos = listarJs(path.join(repo, 'src', 'aprendizado'));
  assert.ok(arquivos.length > 0);
  for (const a of arquivos) {
    const nome = path.basename(a);
    const t = fs.readFileSync(a, 'utf8');
    if (nome !== 'baixar.js') assert.doesNotMatch(t, REDE, a);
    if (nome !== 'coletor.js') assert.doesNotMatch(t, FILHO, a);
  }
});

test('§3.1: src/guarda continua sem rede e sem processo filho, com o aperto', () => {
  for (const a of listarJs(path.join(repo, 'src', 'guarda'))) {
    const t = fs.readFileSync(a, 'utf8');
    assert.doesNotMatch(t, REDE, a);
    assert.doesNotMatch(t, FILHO, a);
  }
});

test('o hook do comando aprender, quando existir, não tem rede nem processo filho', () => {
  const a = path.join(repo, 'src', 'hooks', 'aprender.js');
  if (!fs.existsSync(a)) return;
  const t = fs.readFileSync(a, 'utf8');
  assert.doesNotMatch(t, REDE);
  assert.doesNotMatch(t, FILHO);
});

test('§8 Filtro: a configuração gerada tem cada delete, no recurso e nos atributos', () => {
  const r = configColetor({ arquivoTelemetria: 'C:/Users/José/.claude/hadouken/otel/telemetria.jsonl' });
  assert.equal(r.ok, true);
  const t = r.texto;
  for (const k of SENSIVEIS) {
    assert.equal(t.split(`- key: ${k}\n        action: delete`).length - 1, 2, k);
  }
  assert.equal(t.split('- pattern: ^vcs\\..*\n        action: delete').length - 1, 2);
  assert.ok(t.includes(`        endpoint: ${HOST}:${PORTA}\n`));
  assert.doesNotMatch(t, /grpc|extensions|otlphttp|debug|0\.0\.0\.0|localhost|traces:/);
  assert.equal(t.match(/^ {2}file:$/gm).length, 1);
  assert.match(t, /max_megabytes: 5\n\s+max_days: 30\n\s+max_backups: 3/);
  assert.match(t, /metrics:\n\s+level: none/);
  assert.equal(t.split('processors: [memory_limiter, resource/hadouken, attributes/hadouken, batch]').length - 1, 2);
  assert.ok(t.includes("path: 'C:/Users/José/.claude/hadouken/otel/telemetria.jsonl'"));
});

test('caminho com aspas, $, quebra de linha ou vazio é recusado', () => {
  for (const ruim of ["C:/a'b/t.jsonl", 'C:/a$b/t.jsonl', 'C:/a\nb/t.jsonl', '', null]) {
    assert.deepEqual(configColetor({ arquivoTelemetria: ruim }), { ok: false, motivo: 'caminho-inseguro' });
  }
});

test('barras invertidas viram barras normais', () => {
  const r = configColetor({ arquivoTelemetria: 'C:\\Users\\x\\otel\\telemetria.jsonl' });
  assert.ok(r.texto.includes("path: 'C:/Users/x/otel/telemetria.jsonl'"));
});
