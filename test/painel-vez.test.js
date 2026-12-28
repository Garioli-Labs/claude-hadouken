import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ARQ_VEZ, esperarVez } from '../src/painel/vez.js';

const RAPIDO = { maxMs: 200, passoMs: 20 };
const morto = () => spawnSync(process.execPath, ['-e', '']).pid;
const pasta = (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-vez-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
};
const erro = (code) => Object.assign(new Error(code), { code });

test('trava abandonada que não dá para apagar: espera com pausa e desiste no prazo', async (t) => {
  const d = pasta(t);
  const arq = path.join(d, ARQ_VEZ);
  fs.writeFileSync(arq, String(morto()));
  let tentativas = 0;
  const renomear = fs.renameSync;
  t.mock.method(fs, 'renameSync', (...a) => {
    // Sem a pausa, o laço nunca acabaria: aqui ele é solto para o teste falhar.
    if (++tentativas > 500) return renomear(...a);
    throw erro('EBUSY');
  });
  assert.equal(await esperarVez(d, RAPIDO), null);
  assert.ok(tentativas > 0 && tentativas <= 15, `${tentativas} tentativas em ${RAPIDO.maxMs} ms`);
});

test('quem julgou a trava abandonada não descarta a que outro acabou de criar', async (t) => {
  const d = pasta(t);
  const arq = path.join(d, ARQ_VEZ);
  fs.writeFileSync(arq, String(morto()));
  const matar = process.kill;
  let trocada = false;
  t.mock.method(process, 'kill', (pid, sinal) => {
    if (trocada) return matar.call(process, pid, sinal);
    trocada = true;
    fs.writeFileSync(arq, String(process.pid));
    throw erro('ESRCH');
  });
  assert.equal(await esperarVez(d, RAPIDO), null);
  assert.equal(fs.readFileSync(arq, 'utf8'), String(process.pid), 'a trava nova continua lá');
});

test('descarte interrompido no meio não segura a próxima instalação', async (t) => {
  const d = pasta(t);
  const arq = path.join(d, ARQ_VEZ);
  fs.writeFileSync(arq, String(morto()));
  fs.writeFileSync(`${arq}.descarte`, '');
  const antigo = new Date(Date.now() - 60_000);
  fs.utimesSync(`${arq}.descarte`, antigo, antigo);
  const vez = await esperarVez(d, RAPIDO);
  assert.notEqual(vez, null);
  vez.soltar();
  assert.deepEqual(fs.readdirSync(d), []);
});

test('recusa passageira ao criar a trava: tenta de novo; a que não passa segue sem trava', async (t) => {
  const d = pasta(t);
  const gravar = fs.writeFileSync;
  let recusas = 2;
  t.mock.method(fs, 'writeFileSync', (arq, ...a) => {
    if (String(arq).endsWith(ARQ_VEZ) && recusas-- > 0) throw erro('EPERM');
    return gravar(arq, ...a);
  });
  const vez = await esperarVez(d, RAPIDO);
  assert.ok(fs.existsSync(path.join(d, ARQ_VEZ)), 'pegou a trava depois da recusa');
  vez.soltar();
  recusas = Infinity;
  assert.notEqual(await esperarVez(d, RAPIDO), null);
  assert.equal(fs.existsSync(path.join(d, ARQ_VEZ)), false);
});

test('vários processos diante de uma trava abandonada: um dono só', { timeout: 60_000 }, async (t) => {
  const d = pasta(t);
  const modulo = new URL('../src/painel/vez.js', import.meta.url).href;
  const codigo = `const { esperarVez } = await import(${JSON.stringify(modulo)});
    while (Date.now() < Number(process.argv[2])) {}
    const vez = await esperarVez(process.argv[1], { maxMs: 100, passoMs: 10 });
    console.log(vez === null ? 'fora' : 'dono'); process.stdin.resume(); await new Promise((r) => process.stdin.on('end', r));`;
  for (let rodada = 0; rodada < 4; rodada++) {
    fs.writeFileSync(path.join(d, ARQ_VEZ), String(morto()));
    const largada = String(Date.now() + 1200);
    const processos = Array.from({ length: 4 }, () => spawn(process.execPath, ['--input-type=module', '-e', codigo, d, largada], { windowsHide: true }));
    // Todos vivos até o último responder: dono que saísse antes liberaria a vez.
    const saidas = await Promise.all(processos.map((p) => new Promise((resolve) => { p.stdout.once('data', (b) => resolve(String(b).trim())); })));
    await Promise.all(processos.map((p) => new Promise((resolve) => { p.once('close', resolve); p.stdin.end(); })));
    assert.ok(saidas.filter((s) => s === 'dono').length <= 1, `rodada ${rodada}: ${saidas}`);
  }
});
