import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ITENS } from '../src/config/tabela.js';

// A tela do /hadouken:config (hooks/painel-grade.ts) põe cada ajuste numa seção pelo começo do id. O kit de teste do
// painel não importa a tabela (ela usa node:fs), e o Node 20 não lê TypeScript: os prefixos saem do texto do arquivo.
const fonte = fs.readFileSync(new URL('../hooks/painel-grade.ts', import.meta.url), 'utf8');
const secoes = [...fonte.matchAll(/\{ aba: '(\w+)', titulo: '([^']+)', prefixos: \[([^\]]*)\]/g)].map(([, aba, titulo, lista]) => ({
  aba,
  titulo,
  prefixos: [...lista.matchAll(/'([^']*)'/g)].map((m) => m[1]),
}));

test('painel do config: todo ajuste da tabela tem seção própria, sem cair em "Outros"', () => {
  const ultima = secoes.at(-1);
  assert.deepEqual([ultima.titulo, ultima.prefixos], ['Outros', ['']]);
  const conhecidos = secoes.slice(0, -1).flatMap((s) => s.prefixos);
  assert.deepEqual(ITENS.map((i) => i.id).filter((id) => !conhecidos.some((p) => id.startsWith(p))), []);
});

test('painel do config: nenhum prefixo de seção ficou sem ajuste na tabela', () => {
  const prefixos = secoes.flatMap((s) => s.prefixos).filter(Boolean);
  assert.ok(prefixos.length > 10, `li ${prefixos.length} prefixos`);
  assert.deepEqual(prefixos.filter((p) => !ITENS.some((i) => i.id.startsWith(p))), []);
});
