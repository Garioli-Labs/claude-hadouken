// Wall time of the three plugin hooks, from spawn to exit, as Claude Code runs
// them. Zero dependencies. Usage:
//
//   node bench/hooks-p95.mjs [runs] [--json]     (default 100 runs after 5 warm-up rounds)
//
// --json prints a single JSON object (fixture facts and one row per scenario,
// keyed by a stable `id`) instead of the text report; bench/rodar-todos.mjs
// reads it.
//
// Spec section 9 gives the three hooks the status line target: p95 <= 250 ms
// on Windows, <= 150 ms on Linux and macOS. The prompt hook (UserPromptSubmit)
// runs before every prompt of every open session; SessionStart and SessionEnd
// run once per session and share the same target (spec 6.5, 2026-09-26). The
// bare `node -e ""` row is the floor, with no target. This script only reports
// the numbers (and whether each hook p95 is within the target of this
// platform); it asserts the outputs, not the target.
//
// Worst-case disk state, built in a temporary HADOUKEN_HOME that is removed at
// the end:
// - the measured session is registered, alongside 999 other registration files;
// - estado.json holds 50 sessions (its cap, all active), both rate-limit
//   windows and a full history (90 points over 3 h, spec v0.2.0 §12.8) whose
//   7d forecast lands about 18.6 h ahead, inside the 24 h projection band;
// - alertas.json holds both windows and 256 sem_leitura entries (its cap), in
//   the exact v0.1.0 format;
// - projecao.json holds 256 projection entries of other sessions (its cap);
//   the settling prompt adds the measured session's 7d projection and pushes
//   the oldest entry out, so it stays at 256;
// - the shims in <home>/bin/ are already in sync with this checkout;
// - stdin is a realistic hook payload.
// Every `at` in estado.json is re-anchored to the clock before each round, so
// the active sessions and the full history never age out during a long run.
// Scenarios:
// - prompt hook registered, in two rows. Both run the gate, renew, read the
//   state and both memory files (alertas.json and projecao.json), and
//   evaluate.
//   - "unchanged" is the common prompt: both files hold what this fixture
//     evaluates to, alertas.json with an `at` 1 min old, so the hook writes
//     nothing and prints nothing.
//   - "writes" is the heaviest prompt: alertas.json with an `at` 10 min old
//     and projecao.json without the measured session's entry (still 256
//     entries), so the hook announces the 7d projection again and rewrites
//     both files atomically (Task 7 review M2: alertas.json is rewritten only
//     when it changes or its `at` is 5 min old or more; projecao.json only
//     when it changes).
//   Each row plants both files before the timed spawn and checks afterwards
//   that each one was left alone, or rewritten, as it claims.
//   Both read a fresh saude.json of a PC that is fine (v0.5.5).
// - prompt hook registered, "fires collector" (v0.5.5): as "unchanged", but
//   saude.json is 2 min old, so the hook asks for a collection after its
//   output (a marker file under HADOUKEN_SAUDE_DISPARAR=0).
// - prompt hook unregistered: gate only; loads neither estado.js nor alerta.js.
// - SessionStart: register, shim sync, state line.
// - SessionEnd registered (gate, read state, append one history line) and
//   unregistered.
// - guard (v0.4.0): P1 on a fable-max dispatch (the fixture's 7d forecast trips G2) and P3 on a switch to Fable, both asking since v0.5.4 (guarda.perguntar on by default). Since v0.8.0 quota only stops with guarda.interromper, off by default: P1, P3 and the schedule row run with it on, every other row with the defaults; P5 denying a write in the data folder.
// - /liberar 2h (v0.4.0 part 2): the release hook, writing liberacao.json and the two events.
// - schedule with the guard locked (v0.5.6): ScheduleWakeup with a 7d lock in
//   guarda.json, answered with the reset line.
// - a bare `node -e ""` as the floor of any Node script.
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

// The scenarios check the Portuguese texts, on an English computer too (CI).
// The hooks inherit it with process.env.
process.env.HADOUKEN_IDIOMA = 'pt';

if (!Number.isInteger(RUNS) || RUNS < 1 || posicionais.length > 1) {
  console.error('usage: node bench/hooks-p95.mjs [runs] [--json]');
  process.exit(2);
}
const ALVO_P95_MS = process.platform === 'win32' ? 250 : 150;

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hook = (nome) => path.join(repo, 'src', 'hooks', nome);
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

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk bench hooks '));
try {
  const { registrarSessao, DIR_ATIVAS } = await importar('ativas.js');
  const {
    atualizarEstado, ARQ_ESTADO, HISTORICO_MAX, HISTORICO_PASSO_MS, validarEstado, sessoesAtivas,
  } = await importar('estado.js');
  const { sincronizarShims } = await importar('shim.js');
  const { ARQ_ALERTAS, ARQ_PROJECAO, PROJECAO_MAX } = await importar('hooks/alertas-gravados.js');
  const { ARQ_HISTORICO } = await importar('hooks/historico.js');
  const { ARQ_SAUDE, MARCA_DISPARO } = await importar('saude/ler.js');

  const agora = Date.now();
  const s = Math.floor(agora / 1000);
  const uuid = (i) => `${i.toString(16).padStart(8, '0')}-1111-2222-3333-444455556666`;
  const barra = (id) => ({
    session_id: id,
    cwd: 'C:/projetos/proj x',
    model: { id: 'claude-opus-5-5', display_name: 'Opus 5.5' },
    effort: { level: 'high' },
    context_window: { used_percentage: 31 },
    prompt_cache: { hit_ratio: 0.9749 },
    rate_limits: { five_hour: { used_percentage: 42, resets_at: s + 3600 }, seven_day: { used_percentage: 61, resets_at: s + 3 * 86400 } },
  });
  const comum = (id, evento) => ({
    session_id: id,
    transcript_path: 'C:/Users/sintetico/.claude/projects/proj-x/abc.jsonl',
    cwd: 'C:/projetos/proj x',
    permission_mode: 'default',
    hook_event_name: evento,
  });
  const promptDe = (id) => ({ ...comum(id, 'UserPromptSubmit'), prompt: 'Refatore o parser e rode a suíte inteira antes do commit.' });
  const inicioDe = (id) => ({ ...comum(id, 'SessionStart'), source: 'startup' });
  const fimDe = (id) => ({ ...comum(id, 'SessionEnd'), reason: 'prompt_input_exit' });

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
    for (let i = 49; i >= 0; i--) atualizarEstado(barra(uuid(i)), agora - i * 1000);
    // Full history (spec v0.2.0 §12.8), the same as in statusline-p95.mjs.
    const arqEstado = path.join(home, ARQ_ESTADO);
    const cheio = JSON.parse(fs.readFileSync(arqEstado, 'utf8'));
    cheio.historico = Array.from({ length: HISTORICO_MAX }, (_, k) => {
      const i = HISTORICO_MAX - 1 - k;
      return { at: new Date(agora - 30_000 - i * HISTORICO_PASSO_MS).toISOString(), h5: 42 - i * 0.25, d7: 61 - i * 0.07 };
    });
    fs.writeFileSync(arqEstado, JSON.stringify(cheio, null, 2));
    const r = sincronizarShims(repo);
    if (!r.ok) throw new Error(`fixture: shim sync failed: ${r.motivo}`);
    fs.mkdirSync(path.join(home, 'cfg', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(home, 'cfg', 'agents', 'fable-max.md'), '---\nname: fable-max\nmodel: fable\neffort: max\n---\nRevisor.\n');
  } finally {
    if (homeAntes === undefined) delete process.env.HADOUKEN_HOME;
    else process.env.HADOUKEN_HOME = homeAntes;
  }
  const semLeitura = {};
  for (let i = 1000; i < 1256; i++) semLeitura[uuid(i)] = true;
  const projecao = {};
  for (let i = 2000; i < 2256; i++) projecao[uuid(i)] = { five_hour: null, seven_day: { resets_at: s + 3 * 86400, faixa: '24h' } };
  fs.writeFileSync(path.join(home, ARQ_ALERTAS), JSON.stringify({
    at: new Date(agora).toISOString(),
    five_hour: { resets_at: s + 3600, faixa: 'ok' },
    seven_day: { resets_at: s + 3 * 86400, faixa: 'economico' },
    sem_leitura: semLeitura,
  }, null, 2));
  fs.writeFileSync(path.join(home, ARQ_PROJECAO), JSON.stringify(projecao, null, 2));
  const nAtivas = fs.readdirSync(path.join(home, DIR_ATIVAS)).length;
  const estado = JSON.parse(fs.readFileSync(path.join(home, ARQ_ESTADO), 'utf8'));
  const nSessoes = Object.keys(estado.sessoes).length;
  const pontosHistorico = estado.historico.length;
  const bytesAlertas = fs.statSync(path.join(home, ARQ_ALERTAS)).size;
  const bytesProjecao = fs.statSync(path.join(home, ARQ_PROJECAO)).size;

  // Hook output: nothing, or one JSON object with the event's context.
  let linhaInicio = '';
  const contexto = (nome, evento) => (out) => {
    const v = JSON.parse(out);
    if (v?.hookSpecificOutput?.hookEventName !== evento || typeof v.hookSpecificOutput.additionalContext !== 'string') {
      throw new Error(`${nome}: unexpected output ${JSON.stringify(out)}`);
    }
    return v.hookSpecificOutput.additionalContext;
  };
  // v0.8.0: usage notices go to the user only, so the prompt hook answers with
  // systemMessage and nothing in Claude's context.
  const avisoAoUsuario = (nome) => (out) => {
    const v = JSON.parse(out);
    if (typeof v?.systemMessage !== 'string' || v.hookSpecificOutput?.additionalContext !== undefined) {
      throw new Error(`${nome}: unexpected output ${JSON.stringify(out)}`);
    }
    return v.systemMessage;
  };
  const semSaida = (nome) => (out) => {
    if (out !== '') throw new Error(`${nome}: expected no output, got ${JSON.stringify(out)}`);
  };

  // HADOUKEN_SEM_PAINEL=1: the SessionStart runs never trigger the VS Code
  // panel install (it would call the real `code` from the PATH).
  // CLAUDE_CONFIG_DIR points the guard's agent profile (P1) at the fixture's
  // fable-max.md; CLAUDE_EFFORT pins the session effort, and a
  // CLAUDE_CODE_SUBAGENT_MODEL from the caller's shell would override the
  // agent's model, so it is dropped.
  // HADOUKEN_SAUDE_DISPARAR=0 (v0.5.5): a prompt that finds saude.json older
  // than 1 min writes a marker instead of spawning the real health collector.
  const env = { ...process.env, HADOUKEN_HOME: home, CLAUDE_PLUGIN_ROOT: repo, HADOUKEN_SEM_PAINEL: '1', HADOUKEN_SAUDE_DISPARAR: '0', CLAUDE_CONFIG_DIR: path.join(home, 'cfg'), CLAUDE_EFFORT: 'high', CLAUDE_CODE_ENTRYPOINT: 'cli' };
  delete env.CLAUDE_CODE_SUBAGENT_MODEL;
  // One untimed prompt settles the alert memory to what this fixture
  // evaluates to (the 7d band of the seeded memory differs from the reading,
  // and the 7d projection is announced once, for 50 active sessions).
  const arqAlertas = path.join(home, ARQ_ALERTAS);
  const stdinPrompt = JSON.stringify(promptDe(uuid(0)));
  const acomodar = spawnSync(process.execPath, [hook('prompt-submit.js')], { input: stdinPrompt, env, encoding: 'utf8' });
  if (acomodar.status !== 0 || acomodar.stderr !== '') throw new Error(`fixture: settling prompt failed: ${acomodar.stderr}`);
  const avisos = avisoAoUsuario('fixture')(acomodar.stdout);
  if (!avisos.includes('hadouken: no ritmo atual (50 sess\u00f5es ativas), 7d chega a 100%')) {
    throw new Error(`fixture: worst case missing from the settling prompt ${JSON.stringify(avisos)}`);
  }
  const memoriaEstavel = JSON.parse(fs.readFileSync(arqAlertas, 'utf8'));
  if (Object.keys(memoriaEstavel).join() !== 'at,five_hour,seven_day,sem_leitura') {
    throw new Error(`fixture: alertas.json out of the v0.1.0 format: ${Object.keys(memoriaEstavel)}`);
  }
  const arqProjecao = path.join(home, ARQ_PROJECAO);
  const projecaoEstavel = JSON.parse(fs.readFileSync(arqProjecao, 'utf8'));
  if (Object.keys(projecaoEstavel).length !== PROJECAO_MAX || !Object.hasOwn(projecaoEstavel, uuid(0))) {
    throw new Error(`fixture: projecao.json holds ${Object.keys(projecaoEstavel).length} entries after settling, expected ${PROJECAO_MAX} with the measured session`);
  }
  // The same 256 entries without the measured session: the oldest seeded id
  // (pushed out by the settling prompt) back in front.
  const { [uuid(0)]: alvoProjecao, ...outrasProjecoes } = projecaoEstavel;
  const projecaoSemAlvo = { [uuid(2000)]: projecao[uuid(2000)], ...outrasProjecoes };
  if (alvoProjecao?.seven_day?.faixa !== '24h' || Object.keys(projecaoSemAlvo).length !== PROJECAO_MAX) {
    throw new Error('fixture: unexpected projection memory after settling');
  }
  // Planted with a trailing newline, which the hook's writer never adds, so any
  // rewrite changes the bytes (alertas.json also gets a new `at`).
  const plantadas = { alertas: '', projecao: '' };
  const plantarMemoria = (idadeMs, projecaoPlantada) => () => {
    plantadas.alertas = `${JSON.stringify({ ...memoriaEstavel, at: new Date(Date.now() - idadeMs).toISOString() }, null, 2)}\n`;
    plantadas.projecao = `${JSON.stringify(projecaoPlantada, null, 2)}\n`;
    fs.writeFileSync(arqAlertas, plantadas.alertas);
    fs.writeFileSync(arqProjecao, plantadas.projecao);
  };
  const conferirGravacao = (nome, arq, plantada, esperaGravar) => {
    const gravou = fs.readFileSync(arq, 'utf8') !== plantada;
    if (gravou !== esperaGravar) throw new Error(`${nome}: ${path.basename(arq)} was ${gravou ? '' : 'not '}rewritten`);
  };
  const memoriaGravada = (nome, esperaGravar) => (out) => {
    if (esperaGravar) {
      // The 7d projection announced again, as in the settling prompt.
      const aviso = avisoAoUsuario(nome)(out);
      if (!/^hadouken: no ritmo atual \(50 sess\u00f5es ativas\), 7d chega a 100% [^\n]+$/.test(aviso)) {
        throw new Error(`${nome}: unexpected context ${JSON.stringify(aviso)}`);
      }
      if (!Object.hasOwn(JSON.parse(fs.readFileSync(arqProjecao, 'utf8')), uuid(0))) throw new Error(`${nome}: projection memory not stored`);
    } else {
      semSaida(nome)(out);
    }
    conferirGravacao(nome, arqAlertas, plantadas.alertas, esperaGravar);
    conferirGravacao(nome, arqProjecao, plantadas.projecao, esperaGravar);
  };

  // A liberação que o cenário do /liberar grava soltaria a P1 e a P3 na
  // rodada seguinte, e o limparTravas dele apaga as travas: sem restaurar
  // guarda.json, a P1 e a P3 mediriam "trava gravada" em vez de "trava lida".
  // Cada cenário da guarda começa sem liberação e com as travas do preparo (o
  // pior caminho: trava lida, nada coberto).
  // Com o preparo de hoje, guardaPreparada é null (nada grava guarda.json
  // antes dos cenários): a P1 e a P3 gravam a trava em toda rodada, e a nota
  // do README sobre os hooks da guarda diz isso.
  const arqGuarda = path.join(home, 'guarda.json');
  const guardaPreparada = fs.existsSync(arqGuarda) ? fs.readFileSync(arqGuarda) : null;
  const semLiberacao = () => {
    fs.rmSync(path.join(home, 'liberacao.json'), { force: true });
    if (guardaPreparada === null) fs.rmSync(arqGuarda, { force: true });
    else fs.writeFileSync(arqGuarda, guardaPreparada);
  };
  // The prompt hook reads liberacao.json too: in a session outside Fable it
  // announces a fresh release once (the post-release line), which would break
  // the "unchanged" row's no-output check. The two registered prompt rows
  // start without a release, as they did before this scenario existed.
  // v0.5.5: the registered prompt rows read a saude.json of a PC that is fine
  // (the common case: nothing to announce, collector ran under 1 min ago); the
  // "fires collector" row finds it 2 min old, so the hook also asks for a
  // collection after its output (the marker, see env above).
  const arqSaude = path.join(home, ARQ_SAUDE);
  const arqMarca = path.join(home, MARCA_DISPARO);
  const plantarSaude = (idadeMs) => {
    const em = Date.now() - idadeMs;
    fs.writeFileSync(arqSaude, JSON.stringify({
      versao: 1, em,
      ram: { totalBytes: 16 * 2 ** 30, livreBytes: 8 * 2 ** 30, usadaPct: 50 },
      cpu: { cargaPct: 12, tempC: null },
      gpu: { nome: null, tempC: null, usoPct: null },
      bateria: null,
      disco: { dadosLivreBytes: 200 * 2 ** 30, projetoLivreBytes: 200 * 2 ** 30 },
      processos: [],
      fontes: { processos: 'ok', cpuCarga: 'ok', cpuTemp: 'na', gpu: 'na', bateria: 'na', disco: 'ok' },
    }));
    fs.utimesSync(arqSaude, new Date(em), new Date(em));
    fs.rmSync(arqMarca, { force: true });
  };
  const semLiberacaoE = (plantar, idadeSaudeMs = 0) => () => { semLiberacao(); plantar(); plantarSaude(idadeSaudeMs); };
  const disparou = (nome, espera) => (out) => {
    memoriaGravada(nome, false)(out);
    if (fs.existsSync(arqMarca) !== espera) throw new Error(`${nome}: collector ${espera ? 'not ' : ''}requested`);
  };

  const cenarios = [
    {
      id: 'prompt-registrada-sem-gravar',
      nome: 'prompt reg. unchanged',
      argv: [hook('prompt-submit.js')],
      stdin: stdinPrompt,
      preparar: semLiberacaoE(plantarMemoria(60_000, projecaoEstavel)),
      conferir: disparou('prompt reg. unchanged', false),
      alvo: true,
    },
    {
      id: 'prompt-dispara-coletor',
      nome: 'prompt fires collector',
      argv: [hook('prompt-submit.js')],
      stdin: stdinPrompt,
      preparar: semLiberacaoE(plantarMemoria(60_000, projecaoEstavel), 2 * 60_000),
      conferir: disparou('prompt fires collector', true),
      alvo: true,
    },
    {
      id: 'prompt-registrada-grava',
      nome: 'prompt reg. writes',
      argv: [hook('prompt-submit.js')],
      stdin: stdinPrompt,
      preparar: semLiberacaoE(plantarMemoria(10 * 60_000, projecaoSemAlvo)),
      conferir: memoriaGravada('prompt reg. writes', true),
      alvo: true,
    },
    { id: 'prompt-nao-registrada', nome: 'prompt unregistered', argv: [hook('prompt-submit.js')], stdin: JSON.stringify(promptDe('nao-registrada')), conferir: semSaida('prompt unregistered'), alvo: true },
    {
      id: 'session-start',
      nome: 'session start',
      argv: [hook('session-start.js')],
      stdin: JSON.stringify(inicioDe(uuid(0))),
      conferir: (out) => { linhaInicio = contexto('session start', 'SessionStart')(out); },
      alvo: true,
    },
    { id: 'session-end-registrada', nome: 'session end registered', argv: [hook('session-end.js')], stdin: JSON.stringify(fimDe(uuid(0))), conferir: semSaida('session end registered'), alvo: true },
    { id: 'session-end-nao-registrada', nome: 'session end unregistered', argv: [hook('session-end.js')], stdin: JSON.stringify(fimDe('nao-registrada')), conferir: semSaida('session end unregistered'), alvo: true },
    {
      id: 'despacho-disparada',
      interromper: true,
      nome: 'P1 dispatch, guard on',
      argv: [hook('guarda-despacho.js')],
      preparar: semLiberacao,
      stdin: JSON.stringify({ ...comum(uuid(0), 'PreToolUse'), tool_name: 'Agent', tool_input: { subagent_type: 'fable-max', description: 'review', prompt: 'x' } }),
      conferir: (out) => { if (JSON.parse(out).hookSpecificOutput?.permissionDecision !== 'ask') throw new Error(`P1: expected ask, got ${out}`); },
      alvo: true,
    },
    {
      id: 'troca-fable',
      interromper: true,
      nome: 'P3 model switch',
      argv: [hook('guarda-modelo.js')],
      preparar: semLiberacao,
      stdin: JSON.stringify({ ...comum(uuid(0), 'PreModelSwitch'), from_model: 'claude-opus-5-5', to_model: 'claude-fable-5-1' }),
      conferir: (out) => { if (JSON.parse(out).hookSpecificOutput?.permissionDecision !== 'ask') throw new Error(`P3: expected ask, got ${out}`); },
      alvo: true,
    },
    {
      id: 'arquivo-negado',
      nome: 'P5 file guard',
      argv: [hook('guarda-arquivos.js')],
      stdin: JSON.stringify({ ...comum(uuid(0), 'PreToolUse'), tool_name: 'Write', tool_input: { file_path: path.join(home, 'liberacao.json'), content: '{}' } }),
      conferir: (out) => { if (JSON.parse(out).hookSpecificOutput?.permissionDecision !== 'deny') throw new Error(`P5: expected deny, got ${out}`); },
      alvo: true,
    },
    {
      id: 'liberar-2h',
      nome: '/liberar 2h',
      argv: [hook('liberar.js')],
      stdin: JSON.stringify({
        ...comum(uuid(0), 'UserPromptExpansion'), expansion_type: 'slash_command', command_name: 'hadouken:liberar',
        command_args: '2h', command_source: 'plugin', prompt: '/hadouken:liberar 2h',
      }),
      // liberar.js responde decision 'block' em todo desfecho, inclusive "nada
      // liberado" e as recusas: só o texto de liberado e o arquivo gravado
      // provam que a liberação aconteceu.
      conferir: (out) => {
        const o = JSON.parse(out);
        if (o.decision !== 'block' || !/^hadouken: liberado até /.test(o.reason ?? '')) throw new Error(`liberar: expected a release, got ${out}`);
        if (!fs.existsSync(path.join(home, 'liberacao.json'))) throw new Error('liberar: liberacao.json not written');
      },
      alvo: true,
    },
    // v0.5.6: ScheduleWakeup with the 7-day lock on reads the guard
    // evaluation and answers with the reset line. The lock is removed after
    // the check, so the other rows never see it.
    {
      id: 'agenda-com-trava',
      interromper: true,
      nome: 'schedule, guard locked',
      argv: [hook('guarda-agenda.js')],
      preparar: () => {
        semLiberacao();
        const desde = new Date(Date.now() - 60_000).toISOString();
        fs.writeFileSync(arqGuarda, JSON.stringify({ v: 1, travas: { seven_day: { resets_at: Math.floor(Date.now() / 1000) + 2 * 86_400, gatilho: 'G4', desde } } }));
      },
      stdin: JSON.stringify({ ...comum(uuid(0), 'PreToolUse'), tool_name: 'ScheduleWakeup', tool_input: { delaySeconds: 1200, reason: 'wait', prompt: 'continue' } }),
      conferir: (out) => {
        semLiberacao();
        if (!/^hadouken: a guarda está travada/.test(JSON.parse(out).hookSpecificOutput?.additionalContext ?? '')) throw new Error(`agenda: expected the lock line, got ${out}`);
      },
      alvo: true,
    },
    { id: 'node-vazio', nome: 'bare node -e ""', argv: ['-e', ''], stdin: '', conferir: () => {}, alvo: false },
  ];

  const arqConfig = path.join(home, 'config.json');
  function rodar(c) {
    if (c.interromper) fs.writeFileSync(arqConfig, JSON.stringify({ guarda: { interromper: true } }));
    else fs.rmSync(arqConfig, { force: true });
    c.preparar?.();
    const t0 = process.hrtime.bigint();
    const r = spawnSync(process.execPath, c.argv, { input: c.stdin, env, encoding: 'utf8' });
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    if (r.status !== 0 || r.stderr !== '') throw new Error(`${c.nome}: status ${r.status}, stderr ${JSON.stringify(r.stderr)}`);
    c.conferir(r.stdout);
    return ms;
  }
  // The worst case stays live for the whole run, however long it takes: before
  // every round each `at` in estado.json moves forward by the time elapsed
  // since the fixture was built, so the 50 sessions stay inside the 5 min
  // active window and the 90 history points inside the 3 h horizon. Checked
  // with the hooks' own validation, untimed.
  const arqEstado = path.join(home, ARQ_ESTADO);
  const estadoBase = JSON.parse(fs.readFileSync(arqEstado, 'utf8'));
  function reancorar() {
    const agoraRodada = Date.now();
    const desvio = agoraRodada - agora;
    const mover = (o) => { if (typeof o?.at === 'string') o.at = new Date(Date.parse(o.at) + desvio).toISOString(); };
    const e = structuredClone(estadoBase);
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

  const historico = fs.readFileSync(path.join(home, ARQ_HISTORICO), 'utf8').split('\n').filter(Boolean);
  const esperadas = WARMUPS + RUNS;
  if (historico.length !== esperadas) throw new Error(`session end: ${historico.length} history lines, expected ${esperadas}`);

  const quantil = (ordenados, p) => ordenados[Math.min(ordenados.length - 1, Math.ceil(p * ordenados.length) - 1)];
  const resumo = (lista) => {
    const o = [...lista].sort((a, b) => a - b);
    const media = o.reduce((soma, x) => soma + x, 0) / o.length;
    return { n: o.length, min: o[0], p50: quantil(o, 0.5), media, p95: quantil(o, 0.95), max: o[o.length - 1] };
  };
  const fmt = (x) => x.toFixed(1).padStart(6);
  if (SAIDA_JSON) {
    console.log(JSON.stringify({
      bench: 'hooks-p95',
      plataforma: process.platform,
      node: process.version,
      alvoP95Ms: ALVO_P95_MS,
      rodadas: RUNS,
      aquecimento: WARMUPS,
      fixture: { ativas: nAtivas, sessoes: nSessoes, pontosHistorico, bytesAlertas, bytesProjecao, linhasHistorico: historico.length },
      linhas: cenarios.map((c) => ({ id: c.id, nome: c.nome, alvo: c.alvo, ...resumo(tempos.get(c)) })),
    }));
  } else {
    console.log(`node ${process.version} ${process.platform} ${os.arch()}, ${os.cpus()[0]?.model ?? 'cpu?'}`);
    console.log(`fixture: ${nAtivas} registration files, ${nSessoes} sessions and ${pontosHistorico} history points in estado.json, alertas.json ${bytesAlertas} B with 256 sem_leitura entries, projecao.json ${bytesProjecao} B with ${PROJECAO_MAX} entries`);
    console.log(`runs: ${RUNS} interleaved rounds after ${WARMUPS} shared warm-up rounds, spawn to exit`);
    for (const c of cenarios) {
      const r = resumo(tempos.get(c));
      const veredito = c.alvo ? (r.p95 <= ALVO_P95_MS ? '  within target' : '  OVER target') : '';
      console.log(`${c.nome.padEnd(26)} n=${r.n}  min=${fmt(r.min)}  p50=${fmt(r.p50)}  mean=${fmt(r.media)}  p95=${fmt(r.p95)}  max=${fmt(r.max)} ms${veredito}`);
    }
    console.log(`session start context: ${JSON.stringify(linhaInicio)}`);
    console.log(`history lines appended: ${historico.length}`);
    console.log(`target (spec 9) on ${process.platform}: p95 <= ${ALVO_P95_MS} ms for every hook row (not the bare node floor); reported, not asserted`);
  }
} finally {
  fs.rmSync(home, { recursive: true, force: true });
}
