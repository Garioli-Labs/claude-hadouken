import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pasta = fileURLToPath(new URL('../docs/imagens/', import.meta.url));

// O gerador lê textos de src/ e de vscode/ pelo nome: quando um deles mudou de
// lugar, ele parou no meio e as imagens da documentação ficaram para trás.
test('gerador das imagens: vai até o fim, e as imagens do repo estão em dia', () => {
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk imagens '));
  try {
    const r = spawnSync(process.execPath, [path.join(pasta, 'gerar.mjs'), saida], { encoding: 'utf8', timeout: 60_000, env: { ...process.env, HADOUKEN_IDIOMA: 'pt' } });
    assert.equal(r.status, 0, r.stderr);
    const feitas = fs.readdirSync(saida).sort();
    assert.deepEqual(feitas, fs.readdirSync(pasta).filter((n) => /\.svg$|^relatorio-exemplo\.md$/.test(n)).sort());
    const ler = (d, n) => fs.readFileSync(path.join(d, n), 'utf8').replaceAll('\r\n', '\n');
    for (const n of feitas) assert.ok(ler(saida, n) === ler(pasta, n), `${n}: rode node docs/imagens/gerar.mjs`);
  } finally {
    fs.rmSync(saida, { recursive: true, force: true });
  }
});
