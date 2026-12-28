import './em-portugues.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { registrarSessao } from '../src/ativas.js';
import { gravarModeloSessao } from '../src/guarda/registros.js';
import { ARQ_MODELOS_AGENTES, marcarManter, resumo } from '../src/modelos/registro.js';
import { envIsolado } from './kit-env-isolado.js';

const GANCHO = fileURLToPath(new URL('../src/hooks/modelo-do-agente.js', import.meta.url));
const SESSAO = 'sessao-modelos';
// O teste roda dentro do Claude Code: o que vier herdado mudaria o provedor e a causa.
const LIMPAS = Object.fromEntries(Object.keys(process.env)
  .filter((k) => /^(ANTHROPIC_|CLAUDE_CODE_)/i.test(k)).map((k) => [k, undefined]));

// As duas formas do resultado da ferramenta Agent (chaves e tipos como o Claude
// Code grava; todos os valores são inventados).
const emSegundoPlano = (modelo) => ({
  status: 'async_launched', isAsync: true, agentId: 'a0000000000000000', description: 'tarefa de exemplo',
  prompt: 'pedido de exemplo', outputFile: 'saida-de-exemplo.output', canReadOutputFile: true, canContinueAgent: true,
  resolvedModel: modelo,
});
const concluido = (modelo) => ({
  status: 'completed', agentId: 'a0000000000000000', agentType: 'general-purpose', prompt: 'pedido de exemplo',
  content: [{ type: 'text', text: 'resposta de exemplo' }], resolvedModel: modelo, totalDurationMs: 1000, totalTokens: 100,
  totalToolUseCount: 1, usage: { input_tokens: 50, output_tokens: 50 }, toolStats: { readCount: 1 }, toolsUsed: [],
  canContinueAgent: true,
});

function casa(t, { ativa = true } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-modelo-agente-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const env = envIsolado(home, LIMPAS);
  const dados = env.HADOUKEN_HOME;
  fs.mkdirSync(dados, { recursive: true });
  if (ativa) {
    const antes = process.env.HADOUKEN_HOME;
    process.env.HADOUKEN_HOME = dados;
    try { assert.equal(registrarSessao(SESSAO, Date.now()).ok, true); } finally {
      if (antes === undefined) delete process.env.HADOUKEN_HOME;
      else process.env.HADOUKEN_HOME = antes;
    }
  }
  return { env, dados };
}

const entrada = (modelo, extra = {}) => ({
  session_id: SESSAO, hook_event_name: 'PostToolUse', tool_name: 'Agent',
  tool_input: { description: 'tarefa de exemplo', prompt: 'pedido de exemplo' },
  tool_response: concluido(modelo), ...extra,
});

function rodar(c, dados, extra = {}) {
  const r = spawnSync(process.execPath, [GANCHO], {
    input: typeof dados === 'string' ? dados : JSON.stringify(dados), env: { ...c.env, ...extra }, encoding: 'utf8', timeout: 15_000,
  });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  return r.stdout;
}
const aviso = (saida) => {
  const j = JSON.parse(saida || 'null');
  assert.deepEqual(Object.keys(j ?? {}), ['systemMessage'], `saída: ${saida}`);
  assert.equal(j.systemMessage.includes('\n'), false);
  return j.systemMessage;
};
const anotou = (c) => fs.existsSync(path.join(c.dados, ARQ_MODELOS_AGENTES));

test('modelo antigo: uma linha só para o usuário, uma vez', (t) => {
  const c = casa(t);
  const linha = aviso(rodar(c, entrada('claude-opus-4-6')));
  assert.match(linha, /Opus 4\.6/);
  assert.match(linha, /5\.6/);
  assert.match(linha, /[Nn]ão sei/);
  assert.equal(rodar(c, entrada('claude-opus-4-6')), '');
  assert.deepEqual(resumo(c.dados).map((r) => [r.familia, r.usada, r.maisNova]), [['opus', '4.6', '5.6']]);
});

test('agente em segundo plano também é conferido', (t) => {
  const c = casa(t);
  const e = entrada(null, { tool_response: emSegundoPlano('claude-fable-5-1') });
  assert.match(aviso(rodar(c, e)), /Fable 5\.1/);
});

test('modelo novo: anota e fica calado', (t) => {
  const c = casa(t);
  assert.equal(rodar(c, entrada('claude-sonnet-5-6', { tool_name: 'Task' })), '');
  assert.equal(anotou(c), true);
});

test('tool_response em texto JSON também vale', (t) => {
  const c = casa(t);
  const texto = JSON.stringify(concluido('claude-haiku-4-5'));
  assert.match(aviso(rodar(c, entrada(null, { tool_response: texto }))), /Haiku 4\.5/);
});

test('a conversa na mesma versão antiga é apontada como causa', (t) => {
  const c = casa(t);
  assert.equal(gravarModeloSessao(c.dados, SESSAO, 'claude-opus-4-6', Date.now()).ok, true);
  assert.match(aviso(rodar(c, entrada('claude-opus-4-6'))), /\/model/);
});

test('variável que prende a versão: o nome aparece, o valor não', (t) => {
  const c = casa(t);
  const saida = rodar(c, entrada('claude-opus-4-6'), { ANTHROPIC_DEFAULT_OPUS_MODEL: 'claude-opus-4-6@20260101' });
  assert.match(aviso(saida), /ANTHROPIC_DEFAULT_OPUS_MODEL/);
  assert.doesNotMatch(saida, /20260101/);
});

test('Claude Code antigo, pela versão da entrada ou do ambiente', (t) => {
  assert.match(aviso(rodar(casa(t), entrada('claude-opus-4-6', { version: '2.1.300' }))), /2\.1\.354/);
  const c = casa(t);
  const registro = path.join(c.dados, 'conversa.jsonl');
  const linha = (o) => `${JSON.stringify(o)}\n`;
  fs.writeFileSync(registro, linha({ version: '2.1.354' }) + linha({ version: '2.1.300' }) + linha({ message: { version: '9.9.9' } }));
  assert.match(aviso(rodar(c, entrada('claude-opus-4-6', { transcript_path: registro }))), /pede o Claude Code 2\.1\.354/, 'versão lida do registro');
  assert.match(aviso(rodar(casa(t), entrada('claude-opus-4-6'), { CLAUDE_CODE_VERSION: '2.1.300' })), /2\.1\.354/);
});

test('dentro de subagente anota e não avisa; o aviso sai depois', (t) => {
  const c = casa(t);
  assert.equal(rodar(c, entrada('claude-opus-4-6', { agent_id: 'agente-1' })), '');
  assert.equal(anotou(c), true);
  assert.match(aviso(rodar(c, entrada('claude-opus-4-6'))), /Opus 4\.6/);
});

test('família marcada como manter: anota e não avisa', (t) => {
  const c = casa(t);
  marcarManter(c.dados, 'opus', true);
  assert.equal(rodar(c, entrada('claude-opus-4-6')), '');
  assert.equal(resumo(c.dados).length, 1);
});

// O aviso de um hook lançado sem esperar os outros, como nos despachos em paralelo.
const soltar = (c, dados) => new Promise((pronto) => {
  const filho = spawn(process.execPath, [GANCHO], { env: c.env });
  let saida = '';
  filho.stdout.on('data', (d) => { saida += d; });
  filho.on('close', () => pronto(saida));
  filho.stdin.end(JSON.stringify(dados));
});

test('oito agentes terminando juntos: um aviso só e nada perdido', async (t) => {
  const c = casa(t);
  marcarManter(c.dados, 'haiku', true);
  const modelos = [...Array(8).fill('claude-opus-4-6'), 'claude-sonnet-5-6', 'claude-fable-5-2'];
  const saidas = await Promise.all(modelos.map((m) => soltar(c, entrada(m))));
  assert.equal(saidas.filter((s) => s !== '').length, 1, saidas.join('\n'));
  assert.deepEqual(resumo(c.dados).map((r) => r.familia), ['fable', 'opus', 'sonnet']);
  assert.equal(rodar(c, entrada('claude-haiku-4-5')), '', 'o manter não se perdeu');
});

test('sem o campo, sem sessão ativa ou com outra ferramenta: calado e sem arquivo', (t) => {
  const c = casa(t);
  for (const e of [
    entrada(undefined), entrada(null, { tool_response: 'erro em texto solto' }), entrada(null, { tool_response: undefined }),
    entrada('claude-opus-4-6', { tool_name: 'Bash' }), entrada('claude-opus-4-6', { session_id: '../x' }), 'não é json', '',
  ]) assert.equal(rodar(c, e), '');
  assert.equal(anotou(c), false);
  const inativa = casa(t, { ativa: false });
  assert.equal(rodar(inativa, entrada('claude-opus-4-6')), '');
  assert.equal(anotou(inativa), false);
});
