import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MARCA } from './tempo.js';

const ler = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

test('os testes de tempo ficam fora do paralelo, e a CI, o robô e o npm test os rodam sozinhos', () => {
  for (const w of ['.github/workflows/ci.yml', '.github/workflows/kit-atualizar.yml']) {
    assert.match(ler(w), /- run: node --test\n(?: *#.*\n)* *- run: node scripts\/testes-de-tempo\.mjs\n/, w);
  }
  assert.match(JSON.parse(ler('package.json')).scripts.test, /&& node scripts\/testes-de-tempo\.mjs$/);
  // O filtro do script é a marca que test/tempo.js põe no nome.
  assert.ok(ler('scripts/testes-de-tempo.mjs').includes(`--test-name-pattern=^${MARCA.replace(/[[\]]/g, '\\\\$&')}`));
});
