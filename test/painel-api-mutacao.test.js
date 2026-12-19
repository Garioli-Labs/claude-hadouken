import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Mutação da Fatia 8 da v0.7.0 (hadouken-kit:mutacao): sobreviventes de
// src/uso/painel-api.js. O comentário de cada teste cita o arquivo:linha.
// Nada aqui liga o aprendizado de verdade (isso baixaria o Collector da rede):
// o ligar só roda com o settings inválido, que recusa antes do download.

const homeOriginal = process.env.HADOUKEN_HOME;
const settingsOriginal = process.env.HADOUKEN_SETTINGS;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk painel-api mut ç '));
process.env.HADOUKEN_HOME = home;
process.env.HADOUKEN_SETTINGS = 'relativo/settings.json';
after(() => {
  try { fs.chmodSync(path.join(home, 'otel'), 0o700); } catch { /* sem pasta */ }
  if (homeOriginal === undefined) delete process.env.HADOUKEN_HOME;
  else process.env.HADOUKEN_HOME = homeOriginal;
  if (settingsOriginal === undefined) delete process.env.HADOUKEN_SETTINGS;
  else process.env.HADOUKEN_SETTINGS = settingsOriginal;
  fs.rmSync(home, { recursive: true, force: true });
});

const m = await import('../src/uso/painel-api.js');
const { lerEventos } = await import('../src/guarda/registros.js');
const afrouxadas = () => lerEventos(home, Date.now() + 60_000).filter((e) => e.tipo === 'config-afrouxada').map((e) => e.detalhe);
const limpar = () => {
  fs.rmSync(path.join(home, 'guarda-eventos.json'), { force: true });
  fs.rmSync(path.join(home, 'config-afrouxada-avisar.json'), { force: true });
};
const ligado = path.join(home, 'otel', 'ligado.json');
const marcarLigado = () => {
  fs.mkdirSync(path.join(home, 'otel'), { recursive: true });
  fs.writeFileSync(ligado, JSON.stringify({ v: 1 }));
};

// painel-api.js:70 e :78 (sem opcoes a versão fica indefinida e a gravação recusa com 'mudou', não com 'erro').
test('gravarConfiguracao e voltarAoPadrao sem opcoes: mudou, não erro', async () => {
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ guarda: { teto5h: 80 } }));
  const g = await m.gravarConfiguracao({ 'guarda.teto5h': 70 });
  assert.deepEqual(g, { ok: false, motivo: 'mudou' });
  const p = await m.voltarAoPadrao(['guarda.teto5h']);
  assert.deepEqual(p, { ok: false, motivo: 'mudou' });
});

// painel-api.js:127-128 (ligarAprendizado devolve o resultado de quem liga) e :36 (sem rastro quando não ligou).
test('ligarAprendizado com o settings inválido: recusa antes de qualquer download e não deixa rastro', async () => {
  limpar();
  const r = await m.ligarAprendizado({ superficie: 'terminal' });
  assert.deepEqual(r, { ok: false, motivo: 'hadouken-settings-invalido' });
  assert.deepEqual(afrouxadas(), []);
});

// painel-api.js:36 (o rastro exige que o desligar tenha dado certo).
test('desligarAprendizado que falha com o aprendizado ligado não deixa rastro', async () => {
  limpar();
  marcarLigado();
  const r = await m.desligarAprendizado({ superficie: 'terminal' });
  assert.deepEqual(r, { ok: false, motivo: 'hadouken-settings-invalido' });
  assert.equal(fs.existsSync(ligado), true);
  assert.deepEqual(afrouxadas(), []);
});

// painel-api.js:36 (registroFicou: o ligado.json não saiu, então para o resto do plugin segue ligado e não houve mudança).
test('desligarAprendizado que não consegue apagar o ligado.json não deixa rastro', { skip: process.platform === 'win32' && 'no Windows o chmod não fecha a pasta' }, async (t) => {
  if (typeof process.getuid === 'function' && process.getuid() === 0) return t.skip('root apaga em pasta sem permissão');
  limpar();
  marcarLigado();
  const antes = process.env.HADOUKEN_SETTINGS;
  const settings = path.join(home, 'settings-aprendizado.json');
  fs.writeFileSync(settings, '{}');
  process.env.HADOUKEN_SETTINGS = settings;
  fs.chmodSync(path.join(home, 'otel'), 0o500);
  try {
    const r = await m.desligarAprendizado({ superficie: 'terminal' });
    assert.equal(r.ok, true);
    assert.equal(r.registroFicou, true);
    assert.deepEqual(afrouxadas(), []);
  } finally {
    fs.chmodSync(path.join(home, 'otel'), 0o700);
    process.env.HADOUKEN_SETTINGS = antes;
  }
});
