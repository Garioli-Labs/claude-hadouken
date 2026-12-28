import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registrarSessao } from '../src/ativas.js';
import * as msg from '../src/guarda/mensagens.js';
import { guardaDaConfig, lerConfigGuardaBase } from '../src/guarda/config.js';
import { lerConfigRoteamento, roteamentoDaConfig } from '../src/roteamento/config.js';
import { lerAgentes, lerArgsAgentes, resumirAvisos, validarAgentes } from '../src/agentes/config.js';
import { avaliarPaleta } from '../src/agentes/despacho.js';
import { causaDaDefasagem } from '../src/modelos/causa.js';
import { descreverJanela, lerArgsJanela, validarJanela } from '../src/janela.js';
import { avaliarAlertas, linhaSemLeitura, parteRitmo } from '../src/alerta.js';
import { montarResumo } from '../src/resumo-local.js';
import { foraDasMarcas } from './textos-do-codigo.js';

// Tudo o que a pessoa lê da guarda, do roteamento e dos agentes passa por T
// (prova) e tem o inglês certo (en).

const H = 3_600_000;
const AGORA = new Date(2026, 9, 1, 10, 0).getTime();
const s = (ms) => Math.floor(ms / 1000);
const tmps = [];
after(() => { for (const d of tmps) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });

function comIdioma(t, idioma) {
  const antes = process.env.HADOUKEN_IDIOMA;
  t.after(() => { if (antes === undefined) delete process.env.HADOUKEN_IDIOMA; else process.env.HADOUKEN_IDIOMA = antes; });
  process.env.HADOUKEN_IDIOMA = idioma;
}
function pasta(config) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-idioma-guarda-'));
  tmps.push(d);
  if (config !== undefined) fs.writeFileSync(path.join(d, 'config.json'), config);
  return d;
}

// Fora das marcas só podem sobrar o nome do plugin, números e pontuação.
function tudoMarcado(textos) {
  for (const texto of textos) {
    assert.equal(typeof texto, 'string');
    assert.match(texto, /⟦/, texto);
    assert.equal(foraDasMarcas(texto).replace(/hadouken|[\s\d.,;:%()…–-]/g, ''), '', texto);
  }
}

const motivo = (trava, gatilho, dados) => ({ trava, gatilho, dados, resets_at: s(AGORA + 3 * H), desde: new Date(AGORA - H).toISOString() });
const MOTIVOS = [
  motivo('ilegivel'),
  motivo('five_hour', 'G1', { quandoMs: AGORA + H }),
  motivo('seven_day', 'G2', { quandoMs: AGORA + H }),
  motivo('five_hour', 'G3', { fresca: true, usado: 91, teto: 90 }),
  motivo('seven_day', 'G4', { fresca: false, usado: 86, idadeMs: 3 * H }),
  motivo('fable', 'G6', { atMs: AGORA }),
  motivo('fable-despachos', 'G7', { pct: 92 }),
  motivo('fable-despachos', 'G7', { n: 4, horas: 5, max: 4 }),
  ...['five_hour', 'seven_day', 'fable', 'fable-despachos', 'outra'].map((t) => motivo(t, 'G0')),
];

test('prova: mensagens da guarda que a pessoa vê', (t) => {
  comIdioma(t, 'prova');
  const perfil = { modelo: 'fable', effort: 'max' };
  const lib = { ate: new Date(AGORA + 2 * H).toISOString(), solta: ['fable', 'despacho-caro'], base7d: 40, tetoPontos7d: 10 };
  tudoMarcado([
    ...MOTIVOS.map((m) => msg.textoMotivo(m, AGORA)),
    msg.p1Claude(MOTIVOS, AGORA), msg.p1Usuario(MOTIVOS, ['fable'], AGORA), msg.p1Subagente(MOTIVOS, AGORA), msg.p1Perguntar(MOTIVOS, AGORA),
    msg.caroClaude(perfil), msg.caroUsuario({ effort: 'max' }), msg.caroPerguntar(perfil), msg.caroSubagente(perfil),
    msg.p2Usuario(MOTIVOS, [], AGORA), msg.p3Usuario(MOTIVOS, [], AGORA), msg.p3Perguntar(MOTIVOS, AGORA),
    msg.liberado(lib, AGORA), msg.liberado({ ...lib, solta: ['fable'], base7d: null }, AGORA), msg.liberado({ ...lib, solta: ['despacho-caro'] }, AGORA),
    msg.recusadoArgs(24),
    ...['CronCreate', 'ScheduleWakeup'].flatMap((f) => [s(AGORA + H), null].map((r) => msg.textoAgendaTrava({ trava: 'five_hour', resets_at: r }, f, AGORA))),
  ]);
});

test('prova: as frases fixas dos bloqueios e do liberar', (t) => {
  comIdioma(t, 'prova');
  tudoMarcado(['P4_TEXTO', 'P5_TEXTO', 'N1_CLAUDE', 'N2_CLAUDE', 'N_SUBAGENTE', 'P5_PROTEGIDO_TEXTO', 'P5_GANCHOS_PERGUNTA', 'P5_SETTINGS_PROJETO_TEXTO', 'P5_GRANDE_TEXTO',
    'CONFIG_BLOQUEADA_TEXTO', 'P4_LIBERAR_TEXTO', 'AGENDA_LIBERAR_TEXTO', 'RECUSADO_ENTRYPOINT', 'RECUSADO_ORIGEM', 'NAO_GRAVADO', 'GUARDA_DESLIGADA', 'GUARDA_LIGADA', 'GUARDA_NAO_ALTERADA'].map((n) => msg[n]()));
});

test('prova: avisos de config, paleta, causa do modelo e janela', (t) => {
  comIdioma(t, 'prova');
  const quebrado = pasta('{quebrado');
  const causas = [
    { familia: 'opus', env: { ANTHROPIC_DEFAULT_OPUS_MODEL: 'claude-opus-4-1' }, maisNova: '5.6' },
    { familia: 'opus', usada: '4.1', modeloConversa: 'claude-opus-4-1', env: {}, maisNova: '5.6' },
    { familia: 'opus', usada: '4.1', versaoClaude: '2.1.300', env: {}, maisNova: '5.6' },
    {},
  ].map((d) => causaDaDefasagem(d));
  assert.deepEqual(causas.map((c) => c.id), ['variavel-familia', 'conversa', 'claude-code', 'desconhecida']);
  tudoMarcado([
    ...guardaDaConfig({ guarda: 1 }).avisos,
    ...guardaDaConfig({ guarda: { ligada: 1, perguntar: 1, interromper: 1, teto5h: 1 } }).avisos,
    ...lerConfigGuardaBase(quebrado).avisos,
    ...roteamentoDaConfig({ roteamento: 1 }).avisos,
    ...roteamentoDaConfig({ roteamento: { negarN1: 1, otimizacoes: { saidaGrande: 1 } } }).avisos,
    ...roteamentoDaConfig({ roteamento: { otimizacoes: 1 } }).avisos,
    ...lerConfigRoteamento(quebrado).avisos,
    ...validarAgentes(1).avisos,
    ...validarAgentes({ 'x y': 1, xpto: 1, busca: 1 }).avisos,
    ...validarAgentes({ busca: { model: 1 } }).avisos,
    ...lerAgentes(quebrado).avisos,
    ...resumirAvisos(['⟦a⟧', '⟦b⟧'], 1),
    ...['xpto', 'busca', 'busca xpto', 'busca opus xpto'].map((a) => lerArgsAgentes(a).msg),
    avaliarPaleta({ toolName: 'Agent', toolInput: { subagent_type: 'hadouken:busca' }, agentes: { busca: { ativo: false } } }).razao,
    ...causas.map((c) => c.texto),
    validarJanela(1).aviso,
    lerArgsJanela('xpto').msg,
    descreverJanela(validarJanela({ dias: ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'], inicio: '09:00', fim: '21:00' }).janela),
    descreverJanela(validarJanela({ dias: ['seg', 'qua'], inicio: '09:00', fim: '21:00' }).janela),
  ]);
});

test('prova: linhas de alerta de consumo', (t) => {
  comIdioma(t, 'prova');
  const f5 = (u, r = AGORA + 2 * H) => ({ used_percentage: u, resets_at: s(r) });
  const f7 = (u, r = AGORA + 4 * 24 * H) => ({ used_percentage: u, resets_at: s(r) });
  const antes = (k, faixa, r) => ({ five_hour: null, seven_day: null, sem_leitura: {}, projecao: {}, [k]: { resets_at: s(r), faixa } });
  const linhas = [];
  const rodar = (entrada) => {
    const r = avaliarAlertas({ sessionId: 's1', agoraMs: AGORA, ...entrada }).linhas;
    assert.ok(r.length > 0, JSON.stringify(entrada));
    linhas.push(...r);
  };
  for (const u of [75, 85, 95]) rodar({ limites: { five_hour: f5(u) } });
  rodar({ limites: { five_hour: f5(75, AGORA + 10 * 60_000) } });
  for (const [u, faixa, r] of [[10, 'atencao'], [75, 'serializar'], [85, 'fechar'], [75, 'serializar', AGORA + 10 * 60_000]]) {
    rodar({ limites: { five_hour: f5(u, r) }, anteriores: antes('five_hour', faixa, r ?? AGORA + 2 * H) });
  }
  rodar({ limites: { five_hour: f5(10) }, anteriores: antes('five_hour', 'fechar', AGORA - H) });
  rodar({ limites: { seven_day: f7(80) }, ritmo7dH: 3 });
  rodar({ limites: { seven_day: f7(60) }, ritmo7dH: 0.1, anteriores: antes('seven_day', 'normal', AGORA + 4 * 24 * H) });
  rodar({ limites: { seven_day: f7(10, AGORA + 24 * H) } });
  rodar({ limites: { seven_day: f7(92) } });
  rodar({ limites: { seven_day: f7(43) }, anteriores: antes('seven_day', 'economico', AGORA + 4 * 24 * H) });
  rodar({ limites: { seven_day: f7(43) }, anteriores: antes('seven_day', 'economico', AGORA - H) });
  rodar({ leituras: { five_hour: { ...f5(75), fresca: false, idadeMs: 3 * H }, seven_day: null } });
  rodar({
    limites: { five_hour: f5(50), seven_day: f7(50) }, sessoesAtivas: 3,
    previsao: { five_hour: AGORA + 20 * 60_000, seven_day: AGORA + 2 * H },
  });
  rodar({ ultima: { desdeMs: AGORA - 3 * H, seven_day: f7(92) } });
  linhas.push(linhaSemLeitura(null, AGORA), parteRitmo(f7(80), 0.1, AGORA).replace(/^; /, ''));
  // As linhas juntam valores já marcados com "≥", "→" e "—", que não são texto.
  tudoMarcado(linhas.map((l) => l.replace(/\b[57][hd]\b|[≥→—]/g, '')));
});

test('prova: os ganchos da guarda respondem com o texto marcado', () => {
  const dir = pasta(JSON.stringify({ guarda: { interromper: true, perguntar: false } }));
  const antes = process.env.HADOUKEN_HOME;
  process.env.HADOUKEN_HOME = dir;
  try { registrarSessao('s1', Date.now()); } finally {
    if (antes === undefined) delete process.env.HADOUKEN_HOME; else process.env.HADOUKEN_HOME = antes;
  }
  const agora = Date.now();
  const at = new Date(agora).toISOString();
  fs.writeFileSync(path.join(dir, 'estado.json'), JSON.stringify({
    versao: 1, at, sessoes: {}, historico: [],
    five_hour: { used_percentage: 20, resets_at: s(agora + 3 * H), at },
    seven_day: { used_percentage: 86, resets_at: s(agora + 96 * H), at },
  }));
  const rodar = (script, entrada) => {
    const r = spawnSync(process.execPath, [fileURLToPath(new URL(`../src/hooks/${script}`, import.meta.url))], {
      input: JSON.stringify({ session_id: 's1', cwd: dir, ...entrada }), encoding: 'utf8', timeout: 15_000,
      env: { ...process.env, HADOUKEN_HOME: dir, HOME: dir, USERPROFILE: dir, CLAUDE_CONFIG_DIR: dir, HADOUKEN_SEM_PAINEL: '1', HADOUKEN_IDIOMA: 'prova' },
    });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const troca = rodar('guarda-modelo.js', { hook_event_name: 'PreModelSwitch', to_model: 'claude-fable-5-1' });
  const despacho = rodar('guarda-despacho.js', { hook_event_name: 'PreToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'general-purpose', prompt: 'x' } });
  const filha = { hook_event_name: 'PreToolUse', tool_name: 'Bash' };
  const settings = path.join(dir, 'settings.json');
  const razoes = [
    rodar('guarda-agenda.js', { hook_event_name: 'PreToolUse', tool_name: 'CronCreate', tool_input: { prompt: '/hadouken:liberar' } }),
    rodar('guarda-filha.js', { ...filha, tool_input: { command: 'claude -p "/hadouken:liberar"' } }),
    rodar('guarda-arquivos.js', { hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: settings, old_string: 'a', new_string: 'b' } }),
    rodar('guarda-arquivos.js', { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(dir, 'liberacao.json'), content: '{}' } }),
  ].map((o) => o.hookSpecificOutput.permissionDecisionReason);
  // Comandos: o motivo da recusa é o que aparece na tela.
  for (const [script, comando] of [['liberar.js', 'liberar'], ['config.js', 'config'], ['limites.js', 'limites'], ['saude.js', 'saude'], ['aprender.js', 'aprender']]) {
    razoes.push(rodar(script, { hook_event_name: 'UserPromptExpansion', command_name: `hadouken:${comando}`, command_args: '', command_source: 'outra' }).reason);
  }
  tudoMarcado(razoes.map((r) => r.replace(/\/[\w:-]+|\bgit commit -F\b/g, '')));
  tudoMarcado([troca.hookSpecificOutput.permissionDecisionReason, despacho.hookSpecificOutput.permissionDecisionReason, despacho.stopReason]);
});

test('en: mensagens da guarda e a espera da agenda com o horário de hoje, de outro dia e sem horário', (t) => {
  comIdioma(t, 'en');
  assert.equal(msg.p1Usuario([MOTIVOS[3]], [], AGORA), 'hadouken stopped the turn: 5h at 91%, cap 90%. To continue, type /hadouken:liberar.');
  const agenda = (trava, resets, f) => msg.textoAgendaTrava({ trava, resets_at: resets }, f, AGORA);
  assert.equal(agenda('five_hour', s(AGORA + 3 * H), 'ScheduleWakeup'),
    'hadouken: the guard is locked (5-hour window) until the reset today at 13:00; waking up before that unlocks nothing. Schedule the next run for after that time (a ScheduleWakeup waits at most 1 h; repeat the wait).');
  assert.match(agenda('five_hour', s(AGORA + 24 * H), 'CronCreate'), /until the reset tomorrow at 10:00;.*Prefer a ScheduleWakeup after that time/);
  assert.match(agenda('seven_day', s(AGORA + 96 * H), 'CronCreate'), /\(7-day window\) until the reset Mon Oct 5 at 10:00;/);
  assert.match(agenda('seven_day', null, 'CronCreate'), /until the window has room again;/);
});

test('en: a janela aceita os dias em inglês, grava em português e mostra em inglês', (t) => {
  const valor = { dias: ['seg', 'ter', 'qua', 'qui', 'sex'], inicio: '09:00', fim: '21:00' };
  comIdioma(t, 'en');
  assert.deepEqual(lerArgsJanela('mon-fri 9-21'), { acao: 'gravar', valor });
  assert.deepEqual(lerArgsJanela('seg-fri 9-21'), { acao: 'gravar', valor });
  assert.deepEqual(lerArgsJanela('sun,sat 9-21').valor.dias, ['dom', 'sab']);
  assert.equal(descreverJanela(validarJanela(valor).janela), 'Mon–Fri 09:00–21:00');
  assert.equal(lerArgsJanela('xpto').msg, 'invalid work hours. Usage: /hadouken:config janela [mon-fri 9-21 | mon,wed,fri 08:30-18:00 | off]');
  assert.equal(validarJanela({ dias: ['mon'], inicio: '09:00', fim: '21:00' }).janela, null, 'o arquivo segue só em português');
  assert.equal(linhaSemLeitura(null, AGORA), 'No usage reading on this machine yet.');
});

test('resumo.json: cada idioma escreve o seu, e trocar de idioma não repete o aviso', (t) => {
  const limites = { five_hour: { used_percentage: 85, resets_at: s(AGORA + 3 * H) }, seven_day: { used_percentage: 95, resets_at: s(AGORA + 96 * H) } };
  const em = () => montarResumo({ limites, agoraMs: AGORA, paradas: { geral: AGORA, fable: AGORA } });
  comIdioma(t, 'en');
  const en = em();
  assert.deepEqual(en.avisos.map((a) => a.texto), [
    '5h limit at 85%. Resets at 13:00.', 'Weekly limit at 95%. Resets Mon Oct 5 10:00.',
    'Usage limit reached: Claude stopped mid-task.', 'Fable limit reached: Claude stopped mid-task.',
  ]);
  process.env.HADOUKEN_IDIOMA = 'pt';
  const pt = em();
  assert.equal(pt.avisos[1].texto, 'Limite da semana em 95%. Renova seg 05/10 10:00.');
  for (const [anterior, idioma] of [[en, 'en'], [en, 'pt'], [pt, 'en']]) {
    process.env.HADOUKEN_IDIOMA = idioma;
    assert.deepEqual(montarResumo({ limites, anterior, agoraMs: AGORA + 60_000 }).avisos, anterior.avisos);
  }
});
