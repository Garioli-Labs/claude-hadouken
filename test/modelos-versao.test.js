import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONHECIDAS, comparar, lerVersao } from '../src/modelos/versao.js';

const v = (familia, maior, menor) => ({ familia, maior, menor });

test('lerVersao: IDs da API, com e sem data e sem menor', () => {
  assert.deepEqual(lerVersao('claude-opus-5-6'), v('opus', 5, 6));
  assert.deepEqual(lerVersao('claude-opus-5-6-20261001'), v('opus', 5, 6));
  assert.deepEqual(lerVersao('claude-haiku-4-5'), v('haiku', 4, 5));
  assert.deepEqual(lerVersao('claude-sonnet-5'), v('sonnet', 5, 0));
  assert.deepEqual(lerVersao('claude-sonnet-5-20261001'), v('sonnet', 5, 0));
});

test('lerVersao: sufixo entre colchetes', () => {
  assert.deepEqual(lerVersao('claude-opus-5-6[1m]'), v('opus', 5, 6));
  assert.deepEqual(lerVersao('claude-fable-5-2[2m]'), v('fable', 5, 2));
  assert.deepEqual(lerVersao('claude-sonnet-5-20261001[1m]'), v('sonnet', 5, 0));
});

test('lerVersao: IDs de Bedrock e Vertex', () => {
  assert.deepEqual(lerVersao('us.anthropic.claude-sonnet-5-6-20261001-v1:0'), v('sonnet', 5, 6));
  assert.deepEqual(lerVersao('eu.anthropic.claude-opus-5-6-v1'), v('opus', 5, 6));
  assert.deepEqual(lerVersao('global.anthropic.claude-haiku-4-5-20251001-v1:0'), v('haiku', 4, 5));
  assert.deepEqual(lerVersao('anthropic.claude-sonnet-4-20250514-v1:0'), v('sonnet', 4, 0));
  assert.deepEqual(lerVersao('claude-opus-5-6@20261001'), v('opus', 5, 6));
});

test('lerVersao: o que não é um ID conhecido dá null', () => {
  const ruins = [
    null, undefined, 5, {}, '', 'opus', 'sonnet', 'claude-opus', 'claude-mythos-5', 'xclaude-opus-5-6',
    'claude-opus-5-6; rm -rf', 'claude-opus-5-6\n', 'claude-opus-555', 'claude-opus-5-6[', `claude-opus-5-6${'x'.repeat(5000)}`,
  ];
  for (const id of ruins) assert.equal(lerVersao(id), null, String(id).slice(0, 40));
});

test('comparar: pelo maior e depois pelo menor', () => {
  assert.ok(comparar(v('opus', 4, 6), v('opus', 5, 0)) < 0);
  assert.ok(comparar(v('opus', 5, 6), v('opus', 5, 1)) > 0);
  assert.equal(comparar(v('opus', 5, 6), v('opus', 5, 6)), 0);
});

test('CONHECIDAS: as quatro famílias', () => {
  assert.deepEqual(CONHECIDAS, {
    opus: v('opus', 5, 6), sonnet: v('sonnet', 5, 6), haiku: v('haiku', 5, 5), fable: v('fable', 5, 2),
  });
});
