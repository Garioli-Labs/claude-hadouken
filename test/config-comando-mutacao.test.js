import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { executarPedidoConfig } from '../src/config/comando.js';
import { lerEventos } from '../src/guarda/registros.js';

// Mutação da Fatia 8 da v0.7.0 (hadouken-kit:mutacao): sobreviventes de
// src/config/comando.js. O comentário de cada teste cita o arquivo:linha.

const homes = [];
after(() => { for (const h of homes) fs.rmSync(h, { recursive: true, force: true }); });
const AGORA = Date.UTC(2026, 11, 18, 12, 0, 0);
function novoHome() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk comando mut ç '));
  homes.push(d);
  return d;
}
const afrouxadas = (home) => lerEventos(home, Math.max(AGORA, Date.now()) + 60_000).filter((e) => e.tipo === 'config-afrouxada').map((e) => e.detalhe);

// comando.js:123 (só o agente que afrouxa deixa o rastro: desligar um agente aperta e grava sem evento nem aviso).
test('agentes <nome> off aperta: grava o agente desligado, sem evento nem aviso', async () => {
  const home = novoHome();
  const r = await executarPedidoConfig({ dir: home, comando: 'config', args: 'agentes varredor off', agoraMs: AGORA, superficie: 'terminal' });
  assert.doesNotMatch(r, /nada mudado/, r);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home, 'config.json'), 'utf8')).agentes, { varredor: { ativo: false } });
  assert.deepEqual(afrouxadas(home), []);
  assert.equal(fs.existsSync(path.join(home, 'config-afrouxada-avisar.json')), false);
  // De novo, ligado, afrouxa: aí o rastro sai (o mesmo caminho, o outro sentido).
  const volta = await executarPedidoConfig({ dir: home, comando: 'config', args: 'agentes varredor on', agoraMs: AGORA, superficie: 'terminal' });
  assert.doesNotMatch(volta, /nada mudado/, volta);
  assert.deepEqual(afrouxadas(home), ['terminal:agente.varredor']);
});
