import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analisar } from '../src/catraca/analise.js';
import { SAIDA, semComentario, unir } from '../scripts/unir-barra.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// A barra que roda é a gerada. Mudou src/ e não gerou de novo: a pessoa
// continuaria com a barra antiga, sem erro nenhum.
test('pronto/barra.js está em dia com src/', () => {
  const gravado = fs.readFileSync(path.join(repo, SAIDA), 'utf8').replaceAll('\r\n', '\n');
  assert.ok(gravado === unir(), 'rode: node scripts/unir-barra.mjs');
});

// O gerador tira as linhas que são só comentário. Entre crases uma linha dessas
// seria conteúdo: o leitor da catraca confere que nenhum pedaço de código mudou.
test('tirar os comentários não muda o código de nenhum módulo da barra', () => {
  const modulos = [...unir().matchAll(/^\/\/ --- (.+)$/gm)].map((m) => m[1]);
  assert.ok(modulos.length > 30, String(modulos.length));
  const codigo = (texto) => analisar(texto, 'js').tokens.valores;
  for (const m of modulos) {
    const texto = fs.readFileSync(path.join(repo, 'src', m), 'utf8').replaceAll('\r\n', '\n');
    assert.deepEqual(codigo(semComentario(texto)), codigo(texto), m);
  }
  assert.notDeepEqual(codigo(semComentario('x(`a\n// b\n`);\n')), codigo('x(`a\n// b\n`);\n'), 'a conferência enxerga uma linha perdida');
});
