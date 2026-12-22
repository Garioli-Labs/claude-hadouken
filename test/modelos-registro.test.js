import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ARQ_MODELOS_AGENTES, anotar, lembrarAviso, marcarManter, provedorDe, resumo } from '../src/modelos/registro.js';

const AGORA = Date.parse('2026-12-22T12:00:00Z');

function pasta(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-modelos-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
}
const nota = (dir, modelo, provedor = 'anthropic', agoraMs = AGORA) => anotar(dir, { modelo, provedor, agoraMs });
const arquivo = (dir) => path.join(dir, ARQ_MODELOS_AGENTES);

test('anotar: na API da Anthropic a mais nova vem da tabela', (t) => {
  const d = pasta(t);
  assert.deepEqual(nota(d, 'claude-opus-4-6'), { familia: 'opus', usada: '4.6', maisNova: '5.6', defasada: true });
  assert.deepEqual(nota(d, 'claude-opus-5-6'), { familia: 'opus', usada: '5.6', maisNova: '5.6', defasada: false });
});

test('anotar: noutro provedor só vale o que já foi visto nele', (t) => {
  const d = pasta(t);
  const antigo = 'us.anthropic.claude-haiku-4-5-20251001-v1:0';
  nota(d, 'claude-haiku-5-5');
  assert.deepEqual(nota(d, antigo, 'bedrock'), { familia: 'haiku', usada: '4.5', maisNova: '4.5', defasada: false });
  nota(d, 'us.anthropic.claude-haiku-5-5-v1:0', 'bedrock');
  assert.deepEqual(nota(d, antigo, 'bedrock'), { familia: 'haiku', usada: '4.5', maisNova: '5.5', defasada: true });
});

test('anotar: uma versão vista acima da tabela passa a ser a mais nova', (t) => {
  const d = pasta(t);
  nota(d, 'claude-opus-5-7');
  assert.deepEqual(nota(d, 'claude-opus-5-6'), { familia: 'opus', usada: '5.6', maisNova: '5.7', defasada: true });
});

test('anotar: entrada inválida não cria arquivo', (t) => {
  const d = pasta(t);
  assert.equal(nota(d, 'um-modelo-qualquer'), null);
  assert.equal(nota(d, 'claude-opus-5-6', 'inventado'), null);
  assert.equal(nota(d, 'claude-opus-5-6', 'anthropic', Number.NaN), null);
  assert.equal(fs.existsSync(arquivo(d)), false);
});

test('o arquivo guarda só valores validados e não cresce', (t) => {
  const d = pasta(t);
  fs.writeFileSync(arquivo(d), JSON.stringify({
    v: 1, intruso: 'SENTINELA', manter: ['opus', 'SENTINELA'], avisos: [...Array(500).fill('SENTINELA'), 'opus:4.6:conversa'],
    vistas: { anthropic: { opus: 'SENTINELA' }, SENTINELA: { opus: '9.9' } },
    usadas: { sonnet: { provedor: 'SENTINELA', versao: '5.6', quando: AGORA }, SENTINELA: {} },
  }));
  nota(d, 'claude-haiku-5-5');
  const texto = fs.readFileSync(arquivo(d), 'utf8');
  assert.equal(texto.includes('SENTINELA'), false);
  assert.ok(texto.length < 1024, String(texto.length));
  assert.equal(lembrarAviso(d, { familia: 'opus', usada: '4.6', causa: 'x' }), false, 'manter preservado');
});

test('arquivo quebrado vale como vazio', (t) => {
  const d = pasta(t);
  fs.writeFileSync(arquivo(d), '{');
  assert.deepEqual(resumo(d), []);
  assert.equal(nota(d, 'claude-opus-5-6').defasada, false);
  assert.equal(resumo(d).length, 1);
});

test('resumo: uma linha por família, a última usada', (t) => {
  const d = pasta(t);
  nota(d, 'claude-opus-4-6');
  nota(d, 'claude-opus-5-6', 'anthropic', AGORA + 1000);
  nota(d, 'claude-haiku-4-5', 'anthropic', AGORA + 2000);
  assert.deepEqual(resumo(d), [
    { familia: 'haiku', usada: '4.5', maisNova: '5.5', quando: AGORA + 2000, manter: false },
    { familia: 'opus', usada: '5.6', maisNova: '5.6', quando: AGORA + 1000, manter: false },
  ]);
});

test('lembrarAviso: uma vez por família, versão e causa', (t) => {
  const d = pasta(t);
  const aviso = { familia: 'opus', usada: '4.6', causa: 'conversa' };
  assert.equal(lembrarAviso(d, aviso), true);
  assert.equal(lembrarAviso(d, aviso), false);
  assert.equal(lembrarAviso(d, { ...aviso, causa: 'claude-code' }), true);
  assert.equal(lembrarAviso(d, { ...aviso, usada: '4.1' }), true);
  nota(d, 'claude-opus-4-6');
  assert.equal(lembrarAviso(d, aviso), false, 'anotar não apaga a memória');
});

test('lembrarAviso: sem gravar a memória, não avisa', (t) => {
  const d = pasta(t);
  const barrada = path.join(d, 'arquivo');
  fs.writeFileSync(barrada, 'x');
  assert.equal(lembrarAviso(barrada, { familia: 'opus', usada: '4.6', causa: 'conversa' }), false);
});

test('marcarManter: cala a família até desligar', (t) => {
  const d = pasta(t);
  assert.deepEqual(marcarManter(d, 'opus', true), { ok: true });
  nota(d, 'claude-opus-4-6');
  assert.equal(lembrarAviso(d, { familia: 'opus', usada: '4.6', causa: 'conversa' }), false);
  assert.equal(lembrarAviso(d, { familia: 'haiku', usada: '4.5', causa: 'conversa' }), true);
  assert.deepEqual(marcarManter(d, 'opus', false), { ok: true });
  assert.equal(lembrarAviso(d, { familia: 'opus', usada: '4.6', causa: 'conversa' }), true);
  assert.deepEqual(marcarManter(d, 'gpt', true), { ok: false });
});

test('provedorDe: variáveis de nuvem e base própria', () => {
  assert.equal(provedorDe({}), 'anthropic');
  assert.equal(provedorDe({ CLAUDE_CODE_USE_BEDROCK: '1' }), 'bedrock');
  assert.equal(provedorDe({ CLAUDE_CODE_USE_VERTEX: 'true' }), 'vertex');
  assert.equal(provedorDe({ CLAUDE_CODE_USE_FOUNDRY: '1' }), 'foundry');
  assert.equal(provedorDe({ CLAUDE_CODE_USE_BEDROCK: '0' }), 'anthropic');
  assert.equal(provedorDe({ ANTHROPIC_BASE_URL: 'https://api.anthropic.com' }), 'anthropic');
  assert.equal(provedorDe({ ANTHROPIC_BASE_URL: 'https://proxy.exemplo.test/v1' }), 'outro');
  assert.equal(provedorDe({ ANTHROPIC_BASE_URL: 'https://anthropic.com.exemplo.test' }), 'outro');
  assert.equal(provedorDe({ ANTHROPIC_BASE_URL: 'não é url' }), 'outro');
});

test('trava de outro processo: recente cala o aviso, abandonada é retirada', (t) => {
  const d = pasta(t);
  const trava = `${arquivo(d)}.lock`;
  const aviso = { familia: 'opus', usada: '4.6', causa: 'conversa' };
  fs.writeFileSync(trava, '');
  assert.equal(lembrarAviso(d, aviso), false);
  assert.equal(nota(d, 'claude-opus-4-6').defasada, true, 'compara mesmo sem gravar');
  const velha = new Date(Date.now() - 60_000);
  fs.utimesSync(trava, velha, velha);
  assert.equal(lembrarAviso(d, aviso), true);
  assert.equal(fs.existsSync(trava), false);
});
