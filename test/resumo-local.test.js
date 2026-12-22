import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { registrarSessao } from '../src/ativas.js';
import { marcarSessao } from '../src/guarda/registros.js';
import { montarResumo } from '../src/resumo-local.js';

const src = (rel) => fileURLToPath(new URL(`../src/${rel}`, import.meta.url));
const EXEMPLO = new URL('./dados/resumo-exemplo.json', import.meta.url);
const AGORA = Date.parse('2026-12-22T21:00:00.000Z');
const RESET5 = Date.parse('2026-12-22T23:30:00.000Z') / 1000;
const RESET7 = Date.parse('2026-12-27T09:00:00.000Z') / 1000;
const limites = (h5, semana = 25, reset = RESET5) => ({ five_hour: { used_percentage: h5, resets_at: reset }, seven_day: { used_percentage: semana, resets_at: RESET7 } });
const ids = (r) => r.avisos.map((a) => a.id);

const homes = [];
after(() => { for (const h of homes) fs.rmSync(h, { recursive: true, force: true }); });
function novaCasa(config) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk rl '));
  homes.push(home);
  if (config !== undefined) fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify(config));
  const antes = process.env.HADOUKEN_HOME;
  process.env.HADOUKEN_HOME = home;
  try { registrarSessao('s1', Date.now()); marcarSessao(home, 's1'); } finally {
    if (antes === undefined) delete process.env.HADOUKEN_HOME; else process.env.HADOUKEN_HOME = antes;
  }
  return home;
}
const LIGADO = { alertas: { resumoLocal: true } };
const rodar = (script, entrada, home) => {
  const r = spawnSync(process.execPath, [src(script)], { input: JSON.stringify(entrada), env: { ...process.env, HADOUKEN_HOME: home }, encoding: 'utf8', timeout: 15_000 });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};
const barra = (home, h5, extra = {}) => {
  const s = Math.floor(Date.now() / 1000);
  return rodar('statusline.js', { session_id: 's1', rate_limits: { five_hour: { used_percentage: h5, resets_at: s + 7200 }, seven_day: { used_percentage: 25, resets_at: s + 90_000 } }, ...extra }, home);
};
const arq = (home) => path.join(home, 'resumo.json');
const ler = (home) => JSON.parse(fs.readFileSync(arq(home), 'utf8'));

test('contrato: a saída é, byte a byte, a do exemplo que o outro lado usa nos testes dele', () => {
  const antes = process.env.TZ;
  process.env.TZ = 'America/Sao_Paulo';
  try {
    const r = montarResumo({ limites: limites(91.9, 25.7), agoraMs: AGORA });
    assert.equal(`${JSON.stringify(r)}\n`, fs.readFileSync(EXEMPLO, 'utf8').replace(/\r\n/g, '\n'));
  } finally {
    if (antes === undefined) delete process.env.TZ; else process.env.TZ = antes;
  }
});

test('faixas: 79 não avisa, 80 atenção, 90 urgente; cada uma uma vez por janela, e janela nova avisa de novo', () => {
  let r = montarResumo({ limites: limites(79.9), agoraMs: AGORA });
  assert.deepEqual(r.avisos, []);
  const passo = (l, agoraMs = AGORA) => { r = montarResumo({ limites: l, anterior: r, agoraMs }); return ids(r); };
  assert.deepEqual(passo(limites(80)), [`h5-serializar-${RESET5}`]);
  assert.equal(r.avisos[0].nivel, 'atencao');
  assert.deepEqual(passo(limites(85, 25, RESET5 + 5)), [`h5-serializar-${RESET5}`], 'o reset que varia uns segundos é a mesma janela');
  assert.deepEqual(passo(limites(93)), [`h5-serializar-${RESET5}`, `h5-fechar-${RESET5}`]);
  assert.deepEqual(passo(limites(95, 92)), [`h5-serializar-${RESET5}`, `h5-fechar-${RESET5}`, `semana-fechar-${RESET7}`]);
  assert.equal(passo(limites(81, 92, RESET5 + 18_000)).at(-1), `h5-serializar-${RESET5 + 18_000}`);
});

test('sem leitura: limites null, e o aviso guardado fica por 24 h', () => {
  const r = montarResumo({ limites: limites(91), agoraMs: AGORA });
  const vazio = montarResumo({ limites: null, anterior: r, agoraMs: AGORA + 23 * 3_600_000 });
  assert.deepEqual(vazio.limites, { h5: null, semana: null });
  assert.equal(vazio.avisos.length, 1);
  assert.deepEqual(montarResumo({ limites: null, anterior: r, agoraMs: AGORA + 25 * 3_600_000 }).avisos, []);
});

test('limite atingido: um aviso por hora, e no máximo 10 avisos', () => {
  let r = null;
  for (const min of [0, 10, 59]) r = montarResumo({ limites: null, anterior: r, agoraMs: AGORA + min * 60_000, limite: 'geral' });
  assert.equal(r.avisos.length, 1);
  for (let h = 1; h < 15; h++) r = montarResumo({ limites: null, anterior: r, agoraMs: AGORA + h * 3_600_000, limite: 'geral' });
  assert.equal(r.avisos.length, 10);
  assert.deepEqual(montarResumo({ limites: null, agoraMs: AGORA, limite: '__proto__' }).avisos, []);
});

test('arquivo adulterado: aviso fora do formato não é repassado', () => {
  const em = new Date(AGORA).toISOString();
  const bom = { id: 'a-1', em, nivel: 'atencao', texto: 'x' };
  const maus = [null, 7, { ...bom, id: 'A B' }, { ...bom, nivel: 'x' }, { ...bom, texto: 'y'.repeat(201) }, { ...bom, em: 'ontem' }, { ...bom, em: '2099-01-01T00:00:00.000Z' }];
  assert.deepEqual(montarResumo({ limites: null, anterior: { avisos: [...maus, { ...bom, extra: 1 }] }, agoraMs: AGORA }).avisos, [bom]);
  for (const anterior of [[], 'x', { avisos: {} }]) assert.deepEqual(montarResumo({ limites: null, anterior, agoraMs: AGORA }).avisos, []);
});

test('desligado por padrão: a barra não grava; ligado, grava sozinha, sem pedido do usuário', () => {
  const sem = novaCasa();
  barra(sem, 91);
  assert.equal(fs.existsSync(arq(sem)), false);
  const com = novaCasa(LIGADO);
  assert.notEqual(barra(com, 91), '');
  const r = ler(com);
  assert.equal(r.limites.h5.pct, 91);
  assert.match(r.avisos[0].texto, /^Limite de 5 h em 91%\. Renova às \d\d:\d\d\.$/);
});

test('sem mudança não regrava; desligar apaga o arquivo', () => {
  const home = novaCasa(LIGADO);
  const reset = Math.floor(Date.now() / 1000) + 7200;
  const iguais = { rate_limits: { five_hour: { used_percentage: 50, resets_at: reset } } };
  barra(home, 0, iguais);
  const antes = fs.readFileSync(arq(home), 'utf8');
  barra(home, 0, iguais);
  assert.equal(fs.readFileSync(arq(home), 'utf8'), antes);
  fs.writeFileSync(path.join(home, 'config.json'), '{}');
  barra(home, 50);
  assert.equal(fs.existsSync(arq(home)), false);
});

test('parou no limite: o gancho grava o aviso, sem o texto da sessão', () => {
  const falha = { session_id: 's1', hook_event_name: 'StopFailure', error_type: 'rate_limit', error_details: 'segredo do projeto', last_assistant_message: 'nome-do-cliente' };
  const home = novaCasa(LIGADO);
  assert.equal(rodar('hooks/limite-atingido.js', falha, home), '');
  assert.match(ler(home).avisos[0].id, /^limite-geral-\d+$/);
  assert.doesNotMatch(fs.readFileSync(arq(home), 'utf8'), /segredo|cliente/);
  const sem = novaCasa();
  rodar('hooks/limite-atingido.js', falha, sem);
  assert.equal(fs.existsSync(arq(sem)), false);
});

test('o Claude não edita o resumo: a proteção dos arquivos do hadouken nega', () => {
  const home = novaCasa(LIGADO);
  const r = rodar('hooks/guarda-arquivos.js', { session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: arq(home), content: '{}' } }, home);
  assert.equal(JSON.parse(r).hookSpecificOutput.permissionDecision, 'deny');
});
