import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { PASTA_AVISADO, primeiraVez } from '../src/guarda/avisado.js';

const H = 3_600_000;
const novo = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-avisado-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('uma vez por chave, e a tentativa calada não estende a validade', (t) => {
  const dir = novo(t);
  const t0 = Date.now();
  const em = (h) => primeiraVez({ dir, chave: 'a', agoraMs: t0 + h * H, validadeMs: 12 * H });
  assert.deepEqual([0, 5, 11, 13, 24, 25.5].map(em), [true, false, false, true, false, true]);
  assert.equal(primeiraVez({ dir, chave: 'b', agoraMs: t0 }), true);
});

test('seis processos ao mesmo tempo: um só avisa', async (t) => {
  const dir = novo(t);
  const codigo = `import(${JSON.stringify(pathToFileURL(path.resolve('src/guarda/avisado.js')).href)}).then((m) => { while (Date.now() < ${Date.now() + 1500}); process.stdout.write(String(m.primeiraVez({ dir: process.argv[1], chave: 'x', agoraMs: Date.now() }))); })`;
  const um = () => new Promise((ok) => { let s = ''; const p = spawn(process.execPath, ['-e', codigo, dir]); p.stdout.on('data', (d) => { s += d; }); p.on('close', () => ok(s)); });
  const r = await Promise.all(Array.from({ length: 6 }, um));
  assert.deepEqual(r.sort(), ['false', 'false', 'false', 'false', 'false', 'true']);
});

test('apaga o que tem mais de 8 dias e só o que é dele; pasta impossível cala', (t) => {
  const dir = novo(t);
  const t0 = Date.now();
  primeiraVez({ dir, chave: 'velha', agoraMs: t0 - 9 * 24 * H });
  const alheio = path.join(dir, PASTA_AVISADO, 'nota.txt');
  fs.writeFileSync(alheio, 'x');
  fs.utimesSync(alheio, 1, 1);
  primeiraVez({ dir, chave: 'nova', agoraMs: t0 });
  assert.equal(fs.readdirSync(path.join(dir, PASTA_AVISADO)).length, 2);
  const outro = novo(t);
  fs.writeFileSync(path.join(outro, PASTA_AVISADO), 'arquivo no lugar da pasta');
  assert.equal(primeiraVez({ dir: outro, chave: 'a', agoraMs: t0 }), false);
});
