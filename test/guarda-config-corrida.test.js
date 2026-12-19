import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Auditoria da v0.7.0, achado 1: gravarGuardaLigada (o comando de liberar com
// off ou on) gravava o config.json sem a trava de config.json.lock; um
// gravarSubida (travado) no mesmo instante perdia ou apagava a gravação do
// outro. Dois processos gravam em corrida: nenhuma gravação que respondeu ok
// pode sumir.

const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const homes = [];
after(() => { for (const h of homes) fs.rmSync(h, { recursive: true, force: true }); });

const RODADAS = 40;
const GUARDA = `
import { gravarGuardaLigada } from ${JSON.stringify(pathToFileURL(path.join(repo, 'src/guarda/config.js')).href)};
const [dir, n] = [process.argv[1], Number(process.argv[2])];
let ultimo = null;
for (let i = 0; i < n; i++) {
  const ligada = i % 2 === 0;
  if (gravarGuardaLigada(dir, ligada).ok) ultimo = ligada;
}
process.stdout.write(JSON.stringify({ ultimo }));
`;
const SUBIDA = `
import { gravarSubida } from ${JSON.stringify(pathToFileURL(path.join(repo, 'src/roteamento/config.js')).href)};
const [dir, n] = [process.argv[1], Number(process.argv[2])];
const ok = [];
for (let i = 0; i < n; i++) {
  for (let t = 0; t < 400; t++) { // o chamador de gravarSubida repete em 'mudou', com espera (carga da máquina)
    if (gravarSubida(dir, 'hadouken:a' + i, 'sonnet', { agoraMs: Date.now() }).ok) { ok.push('hadouken:a' + i); break; }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
  }
}
process.stdout.write(JSON.stringify({ ok }));
`;

function rodar(codigo, dir) {
  return new Promise((resolve, reject) => {
    const f = spawn(process.execPath, ['--input-type=module', '-e', codigo, dir, String(RODADAS)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; let err = '';
    f.stdout.on('data', (d) => { out += d; });
    f.stderr.on('data', (d) => { err += d; });
    f.on('close', (c) => (c === 0 ? resolve(JSON.parse(out)) : reject(new Error(err))));
  });
}

test('gravarGuardaLigada e gravarSubida em corrida: nenhuma gravação ok some', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk corrida ç '));
  homes.push(home);
  const [g, s] = await Promise.all([rodar(GUARDA, home), rodar(SUBIDA, home)]);
  const cfg = JSON.parse(fs.readFileSync(path.join(home, 'config.json'), 'utf8'));
  assert.equal(s.ok.length, RODADAS, 'o gravador de subida não conseguiu gravar (máquina carregada?)');
  assert.deepEqual(Object.keys(cfg.roteamento.subir).sort(), s.ok.slice().sort(), 'subidas perdidas');
  assert.notEqual(g.ultimo, null, 'nenhuma gravação de ligada deu ok');
  assert.equal(cfg.guarda.ligada, g.ultimo, 'a última gravação de ligada que deu ok sumiu');
  assert.equal(fs.existsSync(path.join(home, 'config.json.lock')), false);
});
