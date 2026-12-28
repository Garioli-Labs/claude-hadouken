import './em-portugues.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registrarSessao } from '../src/ativas.js';
import { gravarModeloSessao } from '../src/guarda/registros.js';
import { relatorioSaude } from '../src/saude/relatorio.js';
import {
  avisoContexto, DIR_CONTEXTO, janelaCompactacao, lerCompactacoes, linhaContexto, registrarCompactacao,
} from '../src/saude/contexto.js';

// Spec v0.8.0 §6, fatia 2: o limite de contexto e as compactações à vista.

const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
function novo() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk contexto ç '));
  dirs.push(d);
  return d;
}
function settings(pasta, valor, nome = 'settings.json') {
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, nome), JSON.stringify(valor));
  return pasta;
}
const T = Date.parse('2026-12-18T12:00:00.000Z');
const HORA = 3_600_000;
const M = 'claude-opus-5-5';

test('janela: variável, depois local, projeto e usuário; no arquivo, o modelo vale mais', () => {
  const cfg = settings(novo(), { autoCompactWindow: 300_000, modelSettings: { [M]: { autoCompactWindow: 500_000 } } });
  const j = (o = {}) => janelaCompactacao({ env: {}, dirConfig: cfg, ...o });
  assert.deepEqual(j(), { tokens: 300_000, origem: 'geral' });
  assert.deepEqual(j({ modelo: 'claude-fable-5-2' }), { tokens: 300_000, origem: 'geral' });
  assert.deepEqual(j({ modelo: `${M}[1m]` }), { tokens: 500_000, origem: 'modelo' });
  const cwd = novo();
  settings(path.join(cwd, '.claude'), { autoCompactWindow: 250_000 });
  assert.deepEqual(j({ modelo: M, cwd }), { tokens: 250_000, origem: 'geral' });
  settings(path.join(cwd, '.claude'), { autoCompactWindow: 700_000 }, 'settings.local.json');
  assert.deepEqual(j({ modelo: M, cwd }), { tokens: 700_000, origem: 'geral' });
  assert.deepEqual(j({ cwd, env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '200k' } }), { tokens: 200_000, origem: 'ambiente' });
});

test('janela: formatos da variável, desligada e nada configurado', () => {
  const v = (x) => janelaCompactacao({ env: { CLAUDE_CODE_AUTO_COMPACT_WINDOW: x } });
  assert.equal(v('1M').tokens, 1_000_000);
  assert.equal(v('250000').tokens, 250_000);
  assert.equal(v('200').tokens, 100_000);
  for (const x of ['', 'abc', '0', '-5']) assert.deepEqual(v(x), { tokens: null, origem: 'auto' }, x);
  assert.equal(janelaCompactacao({ env: { DISABLE_AUTO_COMPACT: '1' } }).origem, 'desligada');
  assert.equal(janelaCompactacao({ env: {}, dirConfig: settings(novo(), { autoCompactEnabled: false }) }).origem, 'desligada');
  assert.equal(janelaCompactacao({ env: {}, dirConfig: settings(novo(), { autoCompactWindow: '300000' }) }).origem, 'auto');
  assert.equal(janelaCompactacao({ env: {}, dirConfig: novo() }).origem, 'auto');
});

test('aviso: só da 2ª automática em diante, uma vez por dia e só com compactação nova', () => {
  const dir = novo();
  const dirConfig = settings(novo(), { autoCompactWindow: 300_000 });
  const aviso = (agoraMs) => avisoContexto({ dir, sessionId: 's1', agoraMs, env: {}, dirConfig });
  assert.equal(aviso(T), null);
  registrarCompactacao(dir, 's1', 'manual', T);
  registrarCompactacao(dir, 's1', 'auto', T);
  assert.equal(aviso(T), null);
  registrarCompactacao(dir, 's1', 'auto', T + HORA);
  const t = aviso(T + HORA);
  assert.match(t, /resumiu esta conversa 2 vezes .*limite de 300 mil tokens \(autoCompactWindow no settings\.json\)/);
  assert.match(t, /\/autocompact 400k ou \/autocompact 1M/);
  registrarCompactacao(dir, 's1', 'auto', T + 2 * HORA);
  assert.equal(aviso(T + 3 * HORA), null);
  assert.match(aviso(T + 26 * HORA), /3 vezes/);
  assert.equal(aviso(T + 60 * HORA), null);
  assert.equal(avisoContexto({ dir, sessionId: 's2', agoraMs: T, env: {}, dirConfig }), null);
});

test('aviso: o conselho segue a origem do limite', () => {
  const texto = (env, valor) => {
    const dir = novo();
    registrarCompactacao(dir, 's1', 'auto', T);
    registrarCompactacao(dir, 's1', 'auto', T);
    return avisoContexto({ dir, sessionId: 's1', agoraMs: T, env, dirConfig: settings(novo(), valor) });
  };
  assert.match(texto({}, {}), /limite automático.*, \/autocompact 1M aumenta/);
  assert.match(texto({}, { autoCompactWindow: 1_000_000 }), /limite de 1 milhão de tokens.*já é o maior/);
  const env = texto({ CLAUDE_CODE_AUTO_COMPACT_WINDOW: '200k' }, {});
  assert.match(env, /ajuste essa variável/);
  assert.doesNotMatch(env, /\/autocompact 1M/);
});

test('entrada ruim e arquivo estragado: zeros, sem lançar', () => {
  const dir = novo();
  assert.equal(registrarCompactacao(dir, '../x', 'auto', T).ok, false);
  assert.equal(registrarCompactacao(dir, 's1', 'outro', T).ok, false);
  assert.equal(avisoContexto(undefined), null);
  fs.mkdirSync(path.join(dir, DIR_CONTEXTO));
  for (const t of ['{', '[]', '{"auto":-1,"ultimaAutoEm":"x"}']) {
    fs.writeFileSync(path.join(dir, DIR_CONTEXTO, 's1.json'), t);
    assert.deepEqual(lerCompactacoes(dir, 's1', T), { auto: 0, manual: 0, ultimaAutoEm: null, avisadoEm: null });
  }
});

test('/hadouken:saude mostra o limite do modelo da sessão e a contagem', () => {
  const dir = novo();
  const dirConfig = settings(novo(), { modelSettings: { [M]: { autoCompactWindow: 600_000 } } });
  gravarModeloSessao(dir, 's1', M, T);
  registrarCompactacao(dir, 's1', 'auto', T);
  const l = linhaContexto({ dir, sessionId: 's1', agoraMs: T, env: {}, dirConfig });
  assert.match(l, /^limite de 600 mil tokens \(salvo para este modelo\) · 1 compactação automática nesta conversa, última às \d\d:\d\d · \/autocompact mostra e muda$/);
  assert.match(relatorioSaude({ dir, agoraMs: T, dirConfig, sessionId: 's1' }), /^Ctx {4}.*1 compactação automática nesta conversa/m);
  assert.doesNotMatch(relatorioSaude({ dir, agoraMs: T, dirConfig }), /nesta conversa/);
});

// Os hooks de verdade, com a pasta de dados e a config temporárias.
function rodar(script, entrada, home) {
  const env = {
    ...process.env, HADOUKEN_HOME: home, CLAUDE_PLUGIN_ROOT: repo, HADOUKEN_SEM_PAINEL: '1', HADOUKEN_SAUDE_DISPARAR: '0',
    CLAUDE_CONFIG_DIR: path.join(home, 'cfg'), CLAUDE_CODE_ENTRYPOINT: 'cli',
  };
  delete env.CLAUDE_CODE_AUTO_COMPACT_WINDOW;
  delete env.DISABLE_AUTO_COMPACT;
  const r = spawnSync(process.execPath, [path.join(repo, 'src', 'hooks', script)], { input: JSON.stringify(entrada), env, encoding: 'utf8', timeout: 15_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  return r.stdout === '' ? {} : JSON.parse(r.stdout);
}
function homeAtivo() {
  const home = novo();
  settings(path.join(home, 'cfg'), { autoCompactWindow: 300_000 });
  const antes = process.env.HADOUKEN_HOME;
  process.env.HADOUKEN_HOME = home;
  try { assert.equal(registrarSessao('s1', Date.now()).ok, true); } finally {
    if (antes === undefined) delete process.env.HADOUKEN_HOME;
    else process.env.HADOUKEN_HOME = antes;
  }
  return home;
}
const compactou = (extra = {}) => ({ session_id: 's1', hook_event_name: 'PostCompact', trigger: 'auto', compact_summary: 'SEGREDO', ...extra });

for (const [nome, script, entrada] of [
  ['prompt', 'prompt-submit.js', { session_id: 's1', hook_event_name: 'UserPromptSubmit', prompt: 'oi' }],
  ['sessão retomada da compactação', 'session-start.js', { session_id: 's1', hook_event_name: 'SessionStart', source: 'compact' }],
]) {
  test(`hooks: duas compactações viram um aviso no ${nome}, só ao usuário`, () => {
    const home = homeAtivo();
    assert.deepEqual(rodar('compactacao.js', compactou(), home), {});
    assert.deepEqual(rodar('compactacao.js', compactou({ agent_id: 'a1' }), home), {});
    assert.doesNotMatch(JSON.stringify(rodar(script, entrada, home)), /resumiu esta conversa/);
    rodar('compactacao.js', compactou(), home);
    assert.doesNotMatch(fs.readFileSync(path.join(home, DIR_CONTEXTO, 's1.json'), 'utf8'), /SEGREDO/);
    const o = rodar(script, entrada, home);
    assert.match(o.systemMessage, /resumiu esta conversa 2 vezes/);
    assert.doesNotMatch(o.hookSpecificOutput?.additionalContext ?? '', /resumiu|autocompact/);
    assert.doesNotMatch(JSON.stringify(rodar(script, entrada, home)), /resumiu esta conversa/);
  });
}

test('alertas.compactacoes desligado cala o aviso', () => {
  const home = homeAtivo();
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ alertas: { compactacoes: false } }));
  rodar('compactacao.js', compactou(), home);
  rodar('compactacao.js', compactou(), home);
  assert.doesNotMatch(JSON.stringify(rodar('prompt-submit.js', { session_id: 's1', hook_event_name: 'UserPromptSubmit', prompt: 'oi' }, home)), /resumiu/);
});
