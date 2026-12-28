import './em-portugues.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { causaDaDefasagem } from '../src/modelos/causa.js';

const BASE = { familia: 'opus', usada: '4.6', maisNova: '5.6', modeloConversa: null, env: {}, versaoClaude: '2.1.354' };
const causa = (extra) => causaDaDefasagem({ ...BASE, ...extra });

test('variável da família apontando para versão antiga vem primeiro', () => {
  const d = causa({
    env: { ANTHROPIC_DEFAULT_OPUS_MODEL: 'us.anthropic.claude-opus-4-6-20260101-v1:0', CLAUDE_CODE_SUBAGENT_MODEL: 'claude-opus-4-6' },
    modeloConversa: 'claude-opus-4-6', versaoClaude: '2.0.0',
  });
  assert.equal(d.id, 'variavel-familia');
  assert.match(d.texto, /ANTHROPIC_DEFAULT_OPUS_MODEL/);
  assert.doesNotMatch(d.texto, /20260101|us\.anthropic/);
});

test('CLAUDE_CODE_SUBAGENT_MODEL antigo vem em segundo', () => {
  const c = causa({ env: { CLAUDE_CODE_SUBAGENT_MODEL: 'claude-opus-4-6' }, modeloConversa: 'claude-opus-4-6' });
  assert.equal(c.id, 'variavel-subagente');
  assert.match(c.texto, /CLAUDE_CODE_SUBAGENT_MODEL/);
  assert.doesNotMatch(c.texto, /claude-opus/);
});

test('variável com apelido, ilegível, na versão nova ou de outra família não é causa', () => {
  for (const valor of ['opus', 'arn:aws:SENTINELA', 'claude-opus-5-6', 'claude-sonnet-4-6']) {
    assert.equal(causa({ env: { ANTHROPIC_DEFAULT_OPUS_MODEL: valor, CLAUDE_CODE_SUBAGENT_MODEL: valor } }).id, 'desconhecida', valor);
  }
});

test('conversa na mesma família e versão antiga: /model', () => {
  const c = causa({ modeloConversa: 'claude-opus-4-6[1m]', versaoClaude: '2.0.0' });
  assert.equal(c.id, 'conversa');
  assert.match(c.texto, /\/model/);
  for (const outra of ['claude-sonnet-4-6', 'claude-opus-5-6', 'claude-opus-4-1', 'opus']) {
    assert.equal(causa({ modeloConversa: outra }).id, 'desconhecida', outra);
  }
});

test('Claude Code antigo para Opus ou Sonnet 5.6', () => {
  for (const familia of ['opus', 'sonnet']) {
    const c = causa({ familia, versaoClaude: '2.1.353' });
    assert.equal(c.id, 'claude-code');
    assert.match(c.texto, /2\.1\.354/);
    assert.match(c.texto, /[Aa]tualize/);
    assert.doesNotMatch(c.texto, /2\.1\.353/);
  }
  assert.equal(causa({ familia: 'haiku', usada: '4.5', maisNova: '5.5', versaoClaude: '2.0.0' }).id, 'desconhecida');
  for (const versaoClaude of [undefined, null, '', 'dev', '2.1.354', '3.0.0 (Claude Code)']) {
    assert.equal(causa({ versaoClaude }).id, 'desconhecida', String(versaoClaude));
  }
});

test('sem causa identificada: diz que não sabe e cita a lista da organização', () => {
  const c = causa({ env: undefined });
  assert.equal(c.id, 'desconhecida');
  assert.match(c.texto, /[Nn]ão sei/);
  assert.match(c.texto, /organização/);
});

test('Fable não depende da versão mínima do Claude Code', () => {
  assert.equal(causa({ familia: 'fable', usada: '5.1', maisNova: '5.6', versaoClaude: '2.1.300' }).id, 'desconhecida');
});
