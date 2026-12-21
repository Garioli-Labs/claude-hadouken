import { test } from 'node:test';
import assert from 'node:assert/strict';
import { soAcrescentaGanchos } from '../src/guarda/caminho.js';

// A regra da Emenda 6 direto na função, sem processo filho: true vira pergunta
// ao usuário, false é negação. O caminho inteiro, pelo hook, está em
// guarda-p5-extra.test.js.
const gancho = (command) => ({ type: 'command', command });
const grupo = (matcher, ...comandos) => ({ matcher, hooks: comandos.map(gancho) });
const soAcrescenta = (antes, depois) => soAcrescentaGanchos(
  { content: JSON.stringify({ hooks: depois }) },
  () => ({ ok: true, texto: JSON.stringify({ hooks: antes }) }),
  'Write',
);

test('gancho novo num evento que já existe, com os de antes no lugar: só acrescenta', () => {
  const antes = { PreToolUse: [grupo('Bash', 'a')] };
  assert.equal(soAcrescenta(antes, { PreToolUse: [grupo('Bash', 'a'), grupo('Edit', 'b')] }), true);
  assert.equal(soAcrescenta(antes, { PreToolUse: [grupo('Bash|Edit', 'a', 'b')] }), true);
});

test('um gancho do hadouken que já estava lá pode ficar; um novo, com qualquer caixa, não entra', () => {
  const antes = { PreToolUse: [grupo('Bash', 'node hadouken.js')] };
  assert.equal(soAcrescenta(antes, { PreToolUse: [grupo('Bash', 'node hadouken.js'), grupo('Edit', 'b')] }), true);
  for (const c of ['node hadouken.js --x', 'node HADOUKEN.js', 'node Hadouken.js']) {
    assert.equal(soAcrescenta(antes, { PreToolUse: [grupo('Bash', 'node hadouken.js'), grupo('Edit', c)] }), false, c);
  }
});

test('basta um grupo ruim entre os novos para negar', () => {
  const bom = grupo('Edit', 'b');
  for (const ruim of [grupo('Write', 'hadouken'), { matcher: 'Write' }, { matcher: 'Write', hooks: 'x' }, null, 'x']) {
    assert.equal(soAcrescenta({ PreToolUse: [] }, { PreToolUse: [bom, ruim] }), false, JSON.stringify(ruim));
  }
});

test('dois grupos iguais de antes pedem dois grupos depois', () => {
  const g = grupo('Bash', 'a');
  assert.equal(soAcrescenta({ PreToolUse: [g, g] }, { PreToolUse: [g, grupo('Edit', 'b')] }), false);
  assert.equal(soAcrescenta({ PreToolUse: [g, g] }, { PreToolUse: [g, g, grupo('Edit', 'b')] }), true);
});

test('evento com nome de membro de objeto é um evento novo como outro', () => {
  assert.equal(soAcrescenta({}, { constructor: [grupo('Bash', 'a')] }), true);
});

test('lista de grupos que não é lista nega', () => {
  assert.equal(soAcrescenta({ PreToolUse: '' }, { PreToolUse: [grupo('Bash', 'a')] }), false);
  assert.equal(soAcrescenta({}, { PreToolUse: { 0: grupo('Bash', 'a') } }), false);
});
