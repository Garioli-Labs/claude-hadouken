import './em-portugues.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { aplicarStatusline, consultarStatusline, planejarStatusline, removerStatusline } from '../src/configuracao.js';
import { INTERVALO_MS, barraDoOrcaGuardada, ehBarraDoOrca, guardarBarraDoOrca, scriptDoOrca } from '../src/repasse-orca.js';

// A barra do Hadouken no lugar da do Orca (v1.1.0): a entrada chega ao script
// dele, que alimenta o medidor de uso, e a barra nunca espera por isso.

const WIN = process.platform === 'win32';
const barra = fileURLToPath(new URL('../src/statusline.js', import.meta.url));
const NOME = WIN ? 'claude-statusline.cmd' : 'claude-statusline.sh';
const PANE = 'aba-1:0f8fad5b-d9cb-469f-a165-70867728950e';

function casaFalsa(t, corpo, nome = 'hdk orca ç ') {
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), nome));
  // O script solto segura a pasta até terminar.
  t.after(() => esperar(() => { try { fs.rmSync(casa, { recursive: true, force: true }); return true; } catch { return false; } }));
  const pasta = path.join(casa, '.orca', 'agent-hooks');
  fs.mkdirSync(pasta, { recursive: true });
  if (corpo !== null) fs.writeFileSync(path.join(pasta, NOME), corpo);
  return casa;
}
// Um script que copia a entrada para `recebido` ao lado dele.
const COPIA = WIN
  ? '@echo off\r\nif not defined ORCA_PANE_KEY exit /b 0\r\nfindstr "^" > "%~dp0parcial"\r\nmove /y "%~dp0parcial" "%~dp0recebido" >nul\r\n'
  : '#!/bin/sh\ncat > "$(dirname "$0")/parcial"\nmv "$(dirname "$0")/parcial" "$(dirname "$0")/recebido"\n';
const DEMORA = WIN ? '@echo off\r\nping -n 4 127.0.0.1 >nul\r\n' : '#!/bin/sh\nsleep 3\n';
const recebido = (casa) => path.join(casa, '.orca', 'agent-hooks', 'recebido');

function rodar(casa, entrada, extra = {}) {
  const env = { ...process.env, HOME: casa, USERPROFILE: casa, HADOUKEN_HOME: path.join(casa, 'dados'), ORCA_PANE_KEY: PANE, ...extra };
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete env[k];
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [barra], { input: entrada, env, encoding: 'utf8', timeout: 15_000 });
  return { ...r, ms: Date.now() - t0 };
}
async function esperar(cond, ms = 8_000) {
  const fim = Date.now() + ms;
  while (!cond() && Date.now() < fim) await new Promise((r) => setTimeout(r, 25));
  return cond();
}
const ENTRADA = JSON.stringify({ session_id: 'nao-registrada', cwd: 'C:/projetos/ação', rate_limits: { five_hour: { used_percentage: 42 } } });

test('repasse: a entrada chega inteira ao script do Orca, mesmo de sessão não registrada, e nada sai na barra', async (t) => {
  const casa = casaFalsa(t, COPIA);
  const r = rodar(casa, ENTRADA);
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', '']);
  assert.ok(await esperar(() => fs.existsSync(recebido(casa))), 'não chegou');
  assert.equal(fs.readFileSync(recebido(casa), 'utf8').trim(), ENTRADA);
});

test('repasse: pasta pessoal com sinal que o shell interpreta ainda entrega, e nada dela roda', async (t) => {
  for (const nome of ['R&D ', 'a&mkdir achou&b ', 'a^b ', 'a%OS%b ']) {
    const casa = casaFalsa(t, COPIA, nome);
    rodar(casa, ENTRADA);
    assert.ok(await esperar(() => fs.existsSync(recebido(casa))), nome);
    assert.deepEqual(fs.readdirSync(path.dirname(recebido(casa))).sort(), [NOME, 'recebido'].sort(), nome);
  }
});

test('repasse: não roda fora do Orca, sem limites na entrada, nem duas vezes seguidas', async (t) => {
  const casa = casaFalsa(t, COPIA);
  rodar(casa, ENTRADA, { ORCA_PANE_KEY: undefined });
  rodar(casa, JSON.stringify({ session_id: 'x' }));
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(fs.existsSync(recebido(casa)), false);
  rodar(casa, ENTRADA);
  assert.ok(await esperar(() => fs.existsSync(recebido(casa))));
  fs.rmSync(recebido(casa));
  rodar(casa, ENTRADA);
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(fs.existsSync(recebido(casa)), false, 'o Orca só aceita um envio a cada 15 s');
  const dados = path.join(casa, 'dados', 'orca');
  const velho = new Date(Date.now() - INTERVALO_MS - 1_000);
  for (const a of fs.readdirSync(dados)) fs.utimesSync(path.join(dados, a), velho, velho);
  rodar(casa, ENTRADA);
  assert.ok(await esperar(() => fs.existsSync(recebido(casa))), 'passado o intervalo, volta a enviar');
});

test('repasse: apaga a entrada de painéis parados há mais de um dia, e relógio que voltou não prende o envio', async (t) => {
  const casa = casaFalsa(t, COPIA);
  const dados = path.join(casa, 'dados', 'orca');
  const pane = 'p:'.repeat(100);
  const doPainel = `${'p_'.repeat(40)}.json`;
  fs.mkdirSync(dados, { recursive: true });
  const h = 3600_000;
  for (const [nome, idade] of [['velho.json', 25 * h], ['de-hoje.json', 23 * h], [doPainel, -h]]) {
    fs.writeFileSync(path.join(dados, nome), 'antes');
    const quando = new Date(Date.now() - idade);
    fs.utimesSync(path.join(dados, nome), quando, quando);
  }
  rodar(casa, ENTRADA, { ORCA_PANE_KEY: pane });
  assert.ok(await esperar(() => fs.existsSync(recebido(casa))), 'data no futuro não conta como envio recente');
  assert.deepEqual(fs.readdirSync(dados).sort(), ['de-hoje.json', doPainel].sort());
});

test('repasse: script lento ou ausente não segura a barra', (t) => {
  const lento = rodar(casaFalsa(t, DEMORA), ENTRADA);
  assert.deepEqual([lento.status, lento.stdout, lento.stderr], [0, '', '']);
  assert.ok(lento.ms < 2_500, `${lento.ms} ms`);
  const ausente = rodar(casaFalsa(t, null), ENTRADA);
  assert.deepEqual([ausente.status, ausente.stdout, ausente.stderr], [0, '', '']);
});

test('scriptDoOrca: só dentro do Orca e com o arquivo no lugar', (t) => {
  const casa = casaFalsa(t, COPIA);
  assert.equal(scriptDoOrca({ ORCA_PANE_KEY: PANE }, casa), path.join(casa, '.orca', 'agent-hooks', NOME));
  assert.equal(scriptDoOrca({}, casa), null);
  assert.equal(scriptDoOrca({ ORCA_PANE_KEY: PANE }, 'relativo'), null);
  assert.equal(scriptDoOrca({ ORCA_PANE_KEY: PANE }, path.join(casa, 'outra')), null);
});

// As duas formas que o Orca grava (src/main/claude/hooks/statusline-script.ts):
// o caminho direto e o invólucro que acha a pasta da pessoa ao rodar.
const DIRETA = 'C:/Users/ana/.orca/agent-hooks/claude-statusline.cmd';
const INVOLUCRO = 'if [ -z "${HOME-}" ]; then exit 0; else case "${OSTYPE-}" in msys*|cygwin*|win32*) if [ -f "${HOME-}/.orca/agent-hooks/claude-statusline.cmd" ]; then "${HOME-}/.orca/agent-hooks/claude-statusline.cmd"; else exit 0; fi ;; *) if [ -f "${HOME-}/.orca/agent-hooks/claude-statusline.sh" ]; then /bin/sh "${HOME-}/.orca/agent-hooks/claude-statusline.sh"; else exit 0; fi ;; esac; fi';

test('ehBarraDoOrca: as formas dele, e nada que a pessoa tenha montado em volta', () => {
  for (const command of [DIRETA, INVOLUCRO]) assert.ok(ehBarraDoOrca({ type: 'command', command }), command);
  for (const v of [
    null, 'texto', {}, { type: 'command' }, { type: 'outro', command: DIRETA }, { type: 'command', command: `${DIRETA} && minha-barra` }, { type: 'command', command: `minha-barra ${DIRETA}` },
    { type: 'command', command: `${INVOLUCRO}; minha-barra` }, { type: 'command', command: `minha-barra; ${INVOLUCRO}` },
    { type: 'command', command: `${INVOLUCRO}; ${INVOLUCRO}` },
    { type: 'command', command: INVOLUCRO.replace('then exit 0;', 'then minha-barra;') },
    { type: 'command', command: INVOLUCRO.replace(' ;; esac', '; minha-barra ;; esac') },
    { type: 'command', command: DIRETA.replace('claude-statusline', 'outra') }, { type: 'command', command: DIRETA, args: ['x'] },
  ]) assert.equal(ehBarraDoOrca(v), false, JSON.stringify(v));
});

test('barra guardada: a que a pessoa escolheu depois apaga a do Orca; uma antiga do Hadouken, não', (t) => {
  const dir = path.join(casaFalsa(t, null), 'dados');
  const doOrca = { type: 'command', command: DIRETA };
  assert.equal(barraDoOrcaGuardada(dir), null);
  guardarBarraDoOrca(dir, doOrca);
  guardarBarraDoOrca(dir, { type: 'command', command: 'node C:/x/hadouken/src/statusline.js' });
  assert.deepEqual(barraDoOrcaGuardada(dir), doOrca);
  guardarBarraDoOrca(dir, { type: 'command', command: 'minha-barra' });
  assert.equal(barraDoOrcaGuardada(dir), null);
  assert.doesNotThrow(() => guardarBarraDoOrca(dir, undefined));
});

test('instalar por cima da barra do Orca não é conflito, e remover a devolve', (t) => {
  const casa = casaFalsa(t, COPIA);
  const arquivo = path.join(casa, 'settings.json');
  const antes = { HADOUKEN_HOME: process.env.HADOUKEN_HOME };
  process.env.HADOUKEN_HOME = path.join(casa, 'dados');
  t.after(() => { if (antes.HADOUKEN_HOME === undefined) delete process.env.HADOUKEN_HOME; else process.env.HADOUKEN_HOME = antes.HADOUKEN_HOME; });
  const doOrca = { type: 'command', command: INVOLUCRO };
  const original = { model: 'opus', statusLine: doOrca };
  const ler = () => JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  fs.writeFileSync(arquivo, JSON.stringify(original));

  assert.equal(planejarStatusline(original).acao, 'instalar');
  assert.deepEqual(removerStatusline({ arquivo, agoraMs: 1 }), { ok: true, acao: 'nao-instalado', backup: null });
  assert.equal(aplicarStatusline({ arquivo, agoraMs: 1 }).acao, 'instalar');
  assert.match(ler().statusLine.command, /statusline\.mjs/);
  assert.equal(consultarStatusline({ arquivo }).acao, 'ja-instalado');
  assert.equal(removerStatusline({ arquivo, agoraMs: 2 }).acao, 'remover');
  assert.deepEqual(ler(), original);

  // Trocar uma barra antiga do próprio Hadouken não esquece a do Orca.
  aplicarStatusline({ arquivo, agoraMs: 3 });
  fs.writeFileSync(arquivo, JSON.stringify({ ...ler(), statusLine: { type: 'command', command: 'node "C:/velho/hadouken/src/statusline.js"' } }));
  assert.equal(aplicarStatusline({ arquivo, agoraMs: 4, substituir: true }).acao, 'substituir');
  removerStatusline({ arquivo, agoraMs: 5 });
  assert.deepEqual(ler(), original);

  // Quem já não tinha a do Orca ao instalar não a ganha ao remover.
  fs.writeFileSync(arquivo, JSON.stringify({ model: 'opus' }));
  aplicarStatusline({ arquivo, agoraMs: 3 });
  removerStatusline({ arquivo, agoraMs: 4 });
  assert.deepEqual(ler(), { model: 'opus' });
});
