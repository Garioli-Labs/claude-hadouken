import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lerConfiguracao } from '../src/config/ler.js';
import { desfazer, gravarConfiguracao } from '../src/config/gravar.js';

// Mutação da Fatia 8 da v0.7.0 (hadouken-kit:mutacao): sobreviventes de
// src/config/gravar.js. O comentário de cada teste cita o arquivo:linha.

const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const AGORA = Date.UTC(2026, 9, 20, 18, 0);
function novo(config) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk gravar mut ç '));
  dirs.push(d);
  fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify(config));
  return d;
}
const versao = (d) => lerConfiguracao(d).versao;

// gravar.js:225 (desfazer nunca solta o aperto do aprendizado: `afrouxou` do resultado é a lista vazia,
// mesmo quando o valor que volta afrouxa e deixa o rastro).
test('desfazer devolve afrouxou vazio, também quando o valor que volta afrouxa', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const g = gravarConfiguracao(d, { 'guarda.teto5h': 95 }, { versao: versao(d), agoraMs: AGORA, superficie: 'terminal' });
  assert.equal(g.ok, true);
  assert.deepEqual(g.afrouxou, ['guarda.teto5h']);
  const r = desfazer(d, g.desfazer, { agoraMs: AGORA + 1000, superficie: 'terminal' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.afrouxou, []);
});
