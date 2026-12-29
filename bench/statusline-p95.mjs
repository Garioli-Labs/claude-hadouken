// Wall time of the status line, from spawn to exit, as Claude Code runs it on
// every refresh. Zero dependencies. Usage:
//
//   node bench/statusline-p95.mjs [runs] [--json]     (default 100 runs after 5 warm-up rounds)
//
// --json prints a single JSON object (fixture facts and one row per scenario,
// keyed by a stable `id`) instead of the text report; bench/rodar-todos.mjs
// reads it.
//
// Spec section 9 sets the target: p95 <= 250 ms on Windows, <= 150 ms on
// Linux and macOS. This script only reports the numbers (and whether each p95
// is within the target of this platform); it asserts the outputs, not the
// target.
//
// Worst-case disk state, built in a temporary HADOUKEN_HOME that is removed at
// the end:
// - the measured session is registered, alongside 999 other registration files;
// - estado.json holds 50 sessions (its cap, all active), both rate-limit
//   windows and a full history (90 points over 3 h, spec v0.2.0 §12.8), which
//   the status line reads, merges and rewrites on every run;
// - stdin is a realistic, complete statusline payload, whose transcript_path
//   points at a real one-line transcript in the temporary home (the mtime
//   check of the freshness rule, v0.4.0 part 2, runs on every run).
// The worst case stays live for the whole run, however long it takes: before
// every round (warm-up included) estado.json goes back to the fixture with
// each `at` moved forward by the time elapsed since it was built, checked with
// the bar's own validation (as bench/hooks-p95.mjs does for the hooks). Since
// amendment E6 (2026-09-29) the bar shows only this session (model·effort,
// ctx and cache), so every registered run must print exactly that line.
// Since the guard (v0.4.0) the measured session carries the guard mark, so the
// bar also evaluates the guard; the fixture's 7d forecast trips G2 and the line
// ends with the guard segment.
// Scenarios: registered (gate, merge, atomic write, render), unregistered (gate
// only, prints nothing), the same two through the stable shim
// <home>/bin/statusline.mjs (what settings.json runs), and a bare `node -e ""`
// as the floor of any Node script.
//
// The scenarios are interleaved: every round runs each scenario once, in a
// fresh random order (Fisher-Yates), so machine drift (thermal, antivirus,
// background load) spreads over all rows instead of biasing whichever block
// ran during it. The warm-up rounds are shared the same way and not measured.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const argumentos = process.argv.slice(2);
const SAIDA_JSON = argumentos.includes('--json');
const posicionais = argumentos.filter((a) => a !== '--json');
const RUNS = Number.parseInt(posicionais[0] ?? '100', 10);
const WARMUPS = 5;
if (!Number.isInteger(RUNS) || RUNS < 1 || posicionais.length > 1) {
  console.error('usage: node bench/statusline-p95.mjs [runs] [--json]');
  process.exit(2);
}
const ALVO_P95_MS = process.platform === 'win32' ? 250 : 150;

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = path.join(repo, 'src', 'statusline.js');
const importar = (arq) => import(pathToFileURL(path.join(repo, 'src', arq)).href);

// Fisher-Yates on a copy.
function embaralhar(lista) {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk bench '));
try {
  const { registrarSessao, DIR_ATIVAS } = await importar('ativas.js');
  const {
    atualizarEstado, ARQ_ESTADO, HISTORICO_MAX, HISTORICO_PASSO_MS, validarEstado, sessoesAtivas,
  } = await importar('estado.js');
  const { sincronizarShims, DIR_BIN } = await importar('shim.js');

  const agora = Date.now();
  const s = Math.floor(agora / 1000);
  const uuid = (i) => `${i.toString(16).padStart(8, '0')}-1111-2222-3333-444455556666`;
  // A real one-line transcript inside the temporary home, so the freshness
  // rule (spec v0.4.0 §10 item 8) takes its lstat path on every run. Its
  // mtime sits 10 min before the fixture's readings, older than any window
  // `at`, so a stdin equal to the stored readings counts as repeated.
  const transcript = path.join(home, 'transcript.jsonl');
  fs.writeFileSync(transcript, `${JSON.stringify({ type: 'user', sessionId: uuid(0), message: { role: 'user', content: 'oi' } })}\n`);
  fs.utimesSync(transcript, new Date(agora - 10 * 60_000), new Date(agora - 10 * 60_000));
  const entrada = (id) => ({
    session_id: id,
    transcript_path: transcript,
    cwd: 'C:/projetos/proj x',
    model: { id: 'claude-opus-5-5', display_name: 'Opus 5.5' },
    workspace: { current_dir: 'C:/projetos/proj x', project_dir: 'C:/projetos/proj x' },
    version: '2.5.0',
    output_style: { name: 'default' },
    effort: { level: 'high' },
    cost: { total_cost_usd: 1.23, total_duration_ms: 456789, total_api_duration_ms: 123456, total_lines_added: 10, total_lines_removed: 2 },
    exceeds_200k_tokens: false,
    context_window: { used_percentage: 31, total_input_tokens: 62000, total_output_tokens: 9000, context_window_size: 200000 },
    prompt_cache: { hit_ratio: 0.9749 },
    rate_limits: { five_hour: { used_percentage: 42, resets_at: s + 3600 }, seven_day: { used_percentage: 61, resets_at: s + 3 * 86400 } },
  });

  // The library functions read HADOUKEN_HOME at call time; set it only while
  // building the fixture.
  const homeAntes = process.env.HADOUKEN_HOME;
  process.env.HADOUKEN_HOME = home;
  try {
    // Oldest first, all within 30 days, so the prune on each register keeps them.
    for (let i = 999; i >= 1; i--) {
      const r = registrarSessao(uuid(i), agora - i * 60_000);
      if (!r.ok) throw new Error(`fixture: register ${i} failed: ${r.motivo}`);
    }
    if (!registrarSessao(uuid(0), agora).ok) throw new Error('fixture: register target failed');
    // Spec v0.4.0 §4.1 e §11: a sessão medida roda os hooks da guarda, então
    // a barra mede o caminho com a avaliação (e a trava gravada na transição).
    const { marcarSessao } = await importar('guarda/registros.js');
    if (!marcarSessao(home, uuid(0)).ok) throw new Error('fixture: guard mark failed');
    for (let i = 49; i >= 0; i--) atualizarEstado(entrada(uuid(i)), agora - i * 1000);
    // Full history (spec v0.2.0 §12.8): 90 points 2 min apart, the newest 30 s
    // ago, both windows rising (5h 0.125 and 7d 0.035 points per minute), so
    // the 7d forecast lands about 18.6 h ahead, before its reset.
    const arqEstado = path.join(home, ARQ_ESTADO);
    const cheio = JSON.parse(fs.readFileSync(arqEstado, 'utf8'));
    cheio.historico = Array.from({ length: HISTORICO_MAX }, (_, k) => {
      const i = HISTORICO_MAX - 1 - k;
      return { at: new Date(agora - 30_000 - i * HISTORICO_PASSO_MS).toISOString(), h5: 42 - i * 0.25, d7: 61 - i * 0.07 };
    });
    fs.writeFileSync(arqEstado, JSON.stringify(cheio, null, 2));
    const r = sincronizarShims(repo);
    if (!r.ok) throw new Error(`fixture: shim sync failed: ${r.motivo}`);
  } finally {
    if (homeAntes === undefined) delete process.env.HADOUKEN_HOME;
    else process.env.HADOUKEN_HOME = homeAntes;
  }
  const nAtivas = fs.readdirSync(path.join(home, DIR_ATIVAS)).length;
  const estado = JSON.parse(fs.readFileSync(path.join(home, ARQ_ESTADO), 'utf8'));
  const nSessoes = Object.keys(estado.sessoes).length;
  const nHistorico = estado.historico.length;

  // The caller's NO_COLOR decides whether the bar is coloured; the check strips
  // the only escapes the bar may carry (the fixed colour codes). E6: the bar is
  // the session line only; since v0.4.0 it ends with the guard segment, which
  // the fixture's 7d forecast (from estado.json) sets to "guarda: 7d" (G2);
  // since v0.9.10 the bar has two lines: model and project, then the session.
  const LINHA_BARRA = `Model: Opus 5.5 \u00b7 Effort: high \u2502 Project: proj x\nContext \u25b0\u25b0\u25b0\u25b0\u25b0\u25b0\u25b1\u25b1 \u00b7 138k to auto-compact \u2502 Cache 97% \u2502 guard: 7d`;
  const CORES_FIXAS = /\x1b\[(?:3[123]|0)m/g;
  let barra = '';
  const barraCerta = (nome) => (out) => {
    const limpa = out.replace(CORES_FIXAS, '');
    if (limpa !== LINHA_BARRA) throw new Error(`${nome}: unexpected output ${JSON.stringify(out)}`);
    barra = out;
  };
  const semSaida = (nome) => (out) => {
    if (out !== '') throw new Error(`${nome}: expected no output, got ${JSON.stringify(out)}`);
  };
  const shim = path.join(home, DIR_BIN, 'statusline.mjs');
  const registrada = JSON.stringify(entrada(uuid(0)));
  const naoRegistrada = JSON.stringify(entrada('nao-registrada'));
  // Inside Orca the bar also hands its input to Orca's own script, at most once
  // every 16 s per pane. The usual run finds a recent hand-off; the other row
  // pays for one every time, so it has no target.
  const casaOrca = { HOME: home, USERPROFILE: home };
  const carimbo = path.join(home, 'orca', 'recent.json');
  fs.mkdirSync(path.dirname(carimbo), { recursive: true });
  const comEnvioRecente = () => {
    fs.writeFileSync(carimbo, '{}');
    return { ...casaOrca, ORCA_PANE_KEY: 'recent' };
  };
  let aba = 0;
  const comEnvio = () => ({ ...casaOrca, ORCA_PANE_KEY: `new-${aba++}` });
  const hooksOrca = path.join(home, '.orca', 'agent-hooks');
  fs.mkdirSync(hooksOrca, { recursive: true });
  fs.writeFileSync(path.join(hooksOrca, 'claude-statusline.cmd'), '@echo off\r\nexit /b 0\r\n');
  fs.writeFileSync(path.join(hooksOrca, 'claude-statusline.sh'), '#!/bin/sh\nexit 0\n');
  const cenarios = [
    { id: 'registrada', nome: 'registered (full path)', argv: [script], stdin: registrada, conferir: barraCerta('registered'), alvo: true },
    { id: 'nao-registrada', nome: 'unregistered (gate only)', argv: [script], stdin: naoRegistrada, conferir: semSaida('unregistered'), alvo: true },
    { id: 'registrada-shim', nome: 'registered via shim', argv: [shim], stdin: registrada, conferir: barraCerta('registered via shim'), alvo: true },
    { id: 'nao-registrada-shim', nome: 'unregistered via shim', argv: [shim], stdin: naoRegistrada, conferir: semSaida('unregistered via shim'), alvo: true },
    { id: 'registrada-orca', nome: 'registered, inside Orca', argv: [script], stdin: registrada, conferir: barraCerta('registered, inside Orca'), alvo: true, env: comEnvioRecente },
    { id: 'registrada-orca-envio', nome: 'same, sending to Orca', argv: [script], stdin: registrada, conferir: barraCerta('same, sending to Orca'), alvo: false, env: comEnvio },
    { id: 'node-vazio', nome: 'bare node -e ""', argv: ['-e', ''], stdin: '', conferir: () => {}, alvo: false },
  ];

  // The PC health collector stays off: a real reading (a nearly full disk, a
  // hot GPU) would add a "PC:" segment and change LINHA_BARRA. The statusline
  // still pays for the check that would fire it.
  // The bar's language is stored up front: detecting this machine's would change
  // LINHA_BARRA after the first round.
  fs.writeFileSync(path.join(home, 'idioma.json'), JSON.stringify({ v: 1, sistema: 'en' }));
  const env = { ...process.env, HADOUKEN_HOME: home, HADOUKEN_SAUDE_DISPARAR: '0' };
  function rodar(c) {
    const envDoCaso = { ...env, ...c.env?.() };
    const t0 = process.hrtime.bigint();
    const r = spawnSync(process.execPath, c.argv, { input: c.stdin, env: envDoCaso, encoding: 'utf8' });
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    if (r.status !== 0 || r.stderr !== '') throw new Error(`${c.nome}: status ${r.status}, stderr ${JSON.stringify(r.stderr)}`);
    c.conferir(r.stdout);
    return ms;
  }
  // Before every round, estado.json goes back to the fixture with each `at`
  // moved forward by the time elapsed since it was built, so the 50 sessions
  // stay inside the 5 min active window and the 90 history points inside the
  // 3 h horizon. Checked with the bar's own validation, untimed.
  const arqEstado = path.join(home, ARQ_ESTADO);
  function reancorar() {
    const agoraRodada = Date.now();
    const desvio = agoraRodada - agora;
    const mover = (o) => { if (typeof o?.at === 'string') o.at = new Date(Date.parse(o.at) + desvio).toISOString(); };
    const e = structuredClone(estado);
    for (const o of [e, e.five_hour, e.seven_day, ...Object.values(e.sessoes), ...e.historico]) mover(o);
    fs.writeFileSync(arqEstado, JSON.stringify(e, null, 2));
    const valido = validarEstado(e, agoraRodada);
    if (valido?.historico?.length !== HISTORICO_MAX || sessoesAtivas(valido, agoraRodada, uuid(0)) !== nSessoes) {
      throw new Error('fixture: the worst case decayed');
    }
  }
  for (let i = 0; i < WARMUPS; i++) {
    reancorar();
    for (const c of embaralhar(cenarios)) rodar(c);
  }
  const tempos = new Map(cenarios.map((c) => [c, []]));
  for (let i = 0; i < RUNS; i++) {
    reancorar();
    for (const c of embaralhar(cenarios)) tempos.get(c).push(rodar(c));
  }

  const quantil = (ordenados, p) => ordenados[Math.min(ordenados.length - 1, Math.ceil(p * ordenados.length) - 1)];
  const resumo = (lista) => {
    const o = [...lista].sort((a, b) => a - b);
    const media = o.reduce((soma, x) => soma + x, 0) / o.length;
    return { n: o.length, min: o[0], p50: quantil(o, 0.5), media, p95: quantil(o, 0.95), max: o[o.length - 1] };
  };
  const fmt = (x) => x.toFixed(1).padStart(6);
  const bytesEstado = fs.statSync(path.join(home, ARQ_ESTADO)).size;
  if (SAIDA_JSON) {
    console.log(JSON.stringify({
      bench: 'statusline-p95',
      plataforma: process.platform,
      node: process.version,
      alvoP95Ms: ALVO_P95_MS,
      rodadas: RUNS,
      aquecimento: WARMUPS,
      cor: !process.env.NO_COLOR,
      fixture: { ativas: nAtivas, sessoes: nSessoes, historico: nHistorico, bytesEstado },
      linhas: cenarios.map((c) => ({ id: c.id, nome: c.nome, alvo: c.alvo, ...resumo(tempos.get(c)) })),
    }));
  } else {
    console.log(`node ${process.version} ${process.platform} ${os.arch()}, ${os.cpus()[0]?.model ?? 'cpu?'}`);
    console.log(`fixture: ${nAtivas} registration files, ${nSessoes} sessions and ${nHistorico} history points in estado.json (${bytesEstado} B)`);
    console.log(`runs: ${RUNS} interleaved rounds after ${WARMUPS} shared warm-up rounds, spawn to exit; colour ${process.env.NO_COLOR ? 'off (NO_COLOR)' : 'on'}`);
    for (const c of cenarios) {
      const r = resumo(tempos.get(c));
      const veredito = c.alvo ? (r.p95 <= ALVO_P95_MS ? '  within target' : '  OVER target') : '';
      console.log(`${c.nome.padEnd(26)} n=${r.n}  min=${fmt(r.min)}  p50=${fmt(r.p50)}  mean=${fmt(r.media)}  p95=${fmt(r.p95)}  max=${fmt(r.max)} ms${veredito}`);
    }
    console.log(`bar: ${JSON.stringify(barra)}`);
    console.log(`target (spec 9) on ${process.platform}: p95 <= ${ALVO_P95_MS} ms for the status line rows; reported, not asserted`);
  }
} finally {
  // The script handed to Orca may still hold the folder for a moment.
  for (let i = 0; ; i++) {
    try {
      fs.rmSync(home, { recursive: true, force: true });
      break;
    } catch (e) {
      if (i === 40) {
        console.error(`left behind: ${home} (${e.code})`);
        break;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
  }
}
