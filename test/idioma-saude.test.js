import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registrarSessao } from '../src/ativas.js';
import { linhasDoAviso } from '../src/catraca/aviso.js';
import { instalarCi } from '../src/catraca/instalar-ci.js';
import { REGRAS } from '../src/catraca/comparar.js';
import { conferirCatraca } from '../src/catraca/sessao.js';
import { dicaDaSessao } from '../src/dicas.js';
import { anexarEvento, gravarModeloSessao } from '../src/guarda/registros.js';
import { linhaEstado, linhaPainel, linhaRetomada, linhaSemRegistro, linhaShimIndisponivel } from '../src/hooks/linha-estado.js';
import { anotar, marcarManter } from '../src/modelos/registro.js';
import { decidirAvisos } from '../src/saude/avisos.js';
import { textoAviso } from '../src/saude/compat.js';
import { avisoContexto, linhaContexto, registrarCompactacao } from '../src/saude/contexto.js';
import { resumoEconomia } from '../src/saude/economia.js';
import { estadoJanela } from '../src/saude/janela.js';
import { linhaTetoDesligado, ROTULO_PARTE } from '../src/saude/mensagens.js';
import { ARQ_MODO } from '../src/saude/modo.js';
import { relatorioSaude } from '../src/saude/relatorio.js';
import { avisoReparos, ARQ_REPAROS_AVISAR } from '../src/saude/reparo.js';
import { foraDasMarcas } from './textos-do-codigo.js';

// Saúde, catraca, dicas e ganchos: tudo o que a pessoa lê passa por T (prova)
// e sai sem português no inglês (en).

const REPO = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const GB = 1024 ** 3;
const AGORA = Date.now();
const raiz = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-i18n-')));
after(() => fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
process.env.HADOUKEN_HOME = path.join(raiz, 'casa');
process.env.HADOUKEN_SEM_PAINEL = '1';

let n = 0;
function pasta() {
  const p = path.join(raiz, `p${n++}`);
  fs.mkdirSync(p);
  return p;
}
const gravar = (arquivo, valor) => {
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(arquivo, typeof valor === 'string' ? valor : JSON.stringify(valor));
};

function comIdioma(t, idioma) {
  const antes = process.env.HADOUKEN_IDIOMA;
  t.after(() => { if (antes === undefined) delete process.env.HADOUKEN_IDIOMA; else process.env.HADOUKEN_IDIOMA = antes; });
  process.env.HADOUKEN_IDIOMA = idioma;
}

const CONFIG = {
  ligado: true, ram: { amarelo: 85, vermelho: 93 }, gpuMax: 85, cpuMax: 90, bateriaMin: 15, discoMinGB: 5,
  compat: true, conflitos: true, economia: true, limpeza: { ligada: true, mb: 50 }, tetoHooks: { ligado: true, ms: 40 },
};
const app = (pid, nome, gb) => ({ pid, ppid: 1, nome, rssBytes: gb * GB, cpuPct: 0, classe: 'outro' });
const leitura = (extra = {}) => ({
  versao: 1, em: AGORA - 20_000,
  ram: { totalBytes: 16 * GB, livreBytes: GB, usadaPct: 50 },
  cpu: { cargaPct: 20, tempC: null }, gpu: { nome: 'RTX', tempC: 70, usoPct: 10 }, bateria: null,
  disco: { dadosLivreBytes: 100 * GB, projetoLivreBytes: null },
  processos: [app(12, 'Slack.exe', 1.5)], ociosas: [],
  fontes: { processos: 'ok', cpuCarga: 'ok', cpuTemp: 'na', gpu: 'ok', bateria: 'na', disco: 'ok' },
  ...extra,
});
const ociosas = (k) => Array.from({ length: k }, (_, i) => ({ pid: 20 + i, desdeMs: AGORA - 3_600_000, cpuMs: 1, rssBytes: GB }));
const cheia = () => leitura({
  ram: { totalBytes: 16 * GB, livreBytes: GB, usadaPct: 95 },
  cpu: { cargaPct: null, tempC: 95 }, bateria: { pct: 10, naTomada: false },
  disco: { dadosLivreBytes: GB, projetoLivreBytes: null }, ociosas: ociosas(2),
});

function relatorios(r) {
  const dir = pasta();
  const ate = AGORA + 2 * 3_600_000;
  gravar(path.join(dir, 'saude.json'), cheia());
  gravar(path.join(dir, ARQ_MODO), { v: 1, leve: true, ateMs: ate });
  gravar(path.join(dir, 'tetos.json'), { v: 1, partes: { previsao: { ultimas: [], desligadaAteMs: ate } } });
  anexarEvento(dir, 'reparo', 'config.json', AGORA - 1000);
  anexarEvento(dir, 'negado', null, AGORA - 1000);
  anexarEvento(dir, 'troca-bloqueada', null, AGORA - 1000);
  gravar(path.join(dir, 'conflitos.json'), { v: 1, em: AGORA, itens: [{ tipo: 'statusLine', plugin: null }, { tipo: 'permissao', plugin: 'outro-plugin' }] });
  gravar(path.join(dir, 'painel', 'instalado.json'), { versao: '0.0.1' });
  const versao = JSON.parse(fs.readFileSync(path.join(REPO, '.claude-plugin', 'plugin.json'), 'utf8')).version;
  gravar(path.join(dir, 'painel', `claude-hadouken-painel-${versao}.vsix`), 'x');
  anotar(dir, { modelo: 'claude-opus-4-1', provedor: 'anthropic', agoraMs: AGORA });
  anotar(dir, { modelo: 'claude-sonnet-4-5', provedor: 'anthropic', agoraMs: AGORA });
  marcarManter(dir, 'sonnet', true);
  anotar(dir, { modelo: 'claude-haiku-4-5', provedor: 'anthropic', agoraMs: AGORA });
  registrarCompactacao(dir, 'sessao-1', 'auto', AGORA - 1000);
  const base = { dir, agoraMs: AGORA, config: CONFIG, raizPlugin: REPO, dirConfig: path.join(dir, 'cfg'), sessionId: 'sessao-1' };
  // Instal. e Plano vêm de outras áreas.
  const meu = (texto) => texto.split('\n').filter((l) => !/^⟦?(Instal\.|Setup|Plano|Plan)⟧?/.test(l)).join('\n');
  r.push(['relatorio', meu(relatorioSaude({ ...base, versaoNode: 'v18.0.0' }))]);
  const vazio = { ...base, dir: pasta(), raizPlugin: null, config: { ...CONFIG, compat: false, conflitos: false, economia: false, limpeza: { ligada: false } } };
  r.push(['relatorio vazio', meu(relatorioSaude(vazio))]);
  const sobra = pasta();
  r.push(['relatorio em dia', meu(relatorioSaude({ ...base, dir: sobra, versaoNode: 'v22.0.0' }))]);
  gravar(path.join(sobra, 'saude.json'), leitura({ em: AGORA - 12 * 60_000 }));
  r.push(['relatorio velho', meu(relatorioSaude({ ...base, dir: sobra }))]);
  const janela = estadoJanela({ dir, agoraMs: AGORA, raizPlugin: null, versaoNode: 'v22.0.0' });
  for (const m of janela.medidas) r.push([`janela ${m.chave}`, `${m.rotulo}: ${m.valor}`]);
  r.push(['janela resumo', janela.resumo.split(/ · (?=⟦?Plan)/)[0]]);
}

function avisos(r) {
  const decidir = (l) => decidirAvisos({ leitura: l, config: CONFIG, registro: undefined, modo: { leve: false }, sessao: 's', agoraMs: AGORA }).usuario;
  r.push(['aviso ram', decidir(cheia())]);
  r.push(['aviso gpu', decidir(leitura({ gpu: { nome: 'RTX', tempC: 99, usoPct: 1 } }))]);
  r.push(['aviso disco', decidir(leitura({ disco: { dadosLivreBytes: GB, projetoLivreBytes: null } }))]);
  r.push(['aviso bateria', decidir(leitura({ bateria: { pct: 10, naTomada: false } }))]);
  r.push(['uma parada', decidir(leitura({ ociosas: ociosas(1) }))]);
  r.push(['duas paradas', decidir(leitura({ ociosas: ociosas(2) }))]);
  for (const k of Object.keys(ROTULO_PARTE)) r.push([`teto ${k}`, linhaTetoDesligado(k)]);
  r.push(['compat', textoAviso(
    [{ tipo: 'node', atual: '18.0.0', minimo: '20' }, { tipo: 'claudeCode', atual: '1.0.0', minimo: '2.0.0' }],
    [{ tipo: 'statusLine', plugin: null }],
  )]);
  r.push(['conflitos', textoAviso(
    [{ tipo: 'extensao', atual: '0.1.0', minimo: '1.0.0' }],
    [{ tipo: 'permissao', plugin: 'outro' }, { tipo: 'lento', plugin: 'pesado', p95: 900 }],
  )]);
  const dir = pasta();
  anexarEvento(dir, 'negado', null, AGORA - 1000);
  anexarEvento(dir, 'perguntado', null, AGORA - 1000);
  anexarEvento(dir, 'troca-bloqueada', null, AGORA - 1000);
  anexarEvento(dir, 'troca-bloqueada', null, AGORA - 900);
  r.push(['economia', resumoEconomia({ dir, agoraMs: AGORA }).texto]);
  const rep = pasta();
  gravar(path.join(rep, ARQ_REPAROS_AVISAR), { v: 1, arquivos: ['estado.json', 'config.json'] });
  r.push(['um reparo', avisoReparos(rep)]);
  gravar(path.join(rep, ARQ_REPAROS_AVISAR), { v: 1, arquivos: ['estado.json', 'alertas.json'] });
  r.push(['dois reparos', avisoReparos(rep)]);
}

function contexto(r) {
  const casos = [['ambiente', { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '200k' }, {}], ['geral', {}, { autoCompactWindow: 1_500_000 }],
    ['auto', {}, {}], ['desligada', { DISABLE_AUTO_COMPACT: '1' }, {}], ['ambiente cheio', { CLAUDE_CODE_AUTO_COMPACT_WINDOW: '1M' }, {}]];
  for (const [nome, env, settings] of casos) {
    const dir = pasta();
    const dirConfig = pasta();
    gravar(path.join(dirConfig, 'settings.json'), settings);
    registrarCompactacao(dir, 's', 'auto', AGORA - 2000);
    const entrada = { dir, sessionId: 's', agoraMs: AGORA, env, dirConfig };
    r.push([`linha contexto ${nome}`, linhaContexto(entrada)]);
    registrarCompactacao(dir, 's', 'auto', AGORA - 1000);
    r.push([`aviso contexto ${nome}`, avisoContexto(entrada)]);
    r.push([`linha contexto 2 ${nome}`, linhaContexto(entrada)]);
  }
}

function dicas(r) {
  const casos = [
    ['advisor opus', {}, {}], ['advisor sonnet', {}, {}, 'claude-sonnet-5-5'],
    ['claude-md', { advisorModel: 'x' }, { 'CLAUDE.md': 'linha\n'.repeat(201) }],
    ['maiusculas', { advisorModel: 'x' }, { 'CLAUDE.md': 'IMPORTANT NEVER ALWAYS' }],
    ['esforco', { advisorModel: 'x', effortLevel: 'max' }, {}],
    ['segredos', { advisorModel: 'x' }, { '.env': 'x' }],
    ['tipos', { advisorModel: 'x' }, { 'go.mod': 'x' }],
    ['init', { advisorModel: 'x' }, { '.git/HEAD': 'x' }],
  ];
  for (const [nome, settings, arquivos, modelo = 'claude-opus-5-5'] of casos) {
    const [dir, dirConfig, cwd] = [pasta(), pasta(), pasta()];
    gravar(path.join(dirConfig, 'settings.json'), settings);
    for (const [a, texto] of Object.entries(arquivos)) gravar(path.join(cwd, a), texto);
    r.push([`dica ${nome}`, dicaDaSessao({ dir, dirConfig, cwd, sessionId: 's', agoraMs: AGORA, modelo, env: {} })]);
  }
}

const git = (topo, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd: topo, stdio: 'ignore' });

function catraca(r) {
  const onde = { arquivo: 'a.js', nome: 'f', linha: 3, antes: null, agora: 40 };
  const par = { a: { arquivo: 'a.js', inicio: 1 }, b: { arquivo: 'b.js', inicio: 9 } };
  const limiares = { complexidade: 20, linhas: 100 };
  const item = (regra, extra = {}) => ({ regra, antes: 0, agora: 30, arquivos: [], onde, ...extra });
  const regras = ['complexidade', 'cognitiva', 'linhas', 'parametros', 'aninhamento', 'linhasArquivo', 'testesPulados', 'semAssercao'];
  const aviso = (extra) => linhasDoAviso({ piorou: [], grande: null, limiares, instalados: ['hadouken-kit@m', 'mattpocock-skills@m'], primeira: true, ...extra }).join('\n');
  for (const regra of regras) r.push([`catraca ${regra}`, aviso({ piorou: [item(regra)] })]);
  r.push(['catraca antes e depois', aviso({ piorou: [item('linhas', { onde: { ...onde, antes: 10, nome: null, linha: null } })] })]);
  r.push(['catraca anônima', aviso({ piorou: [item('complexidade', { onde: { ...onde, nome: '(anônima)' } })] })]);
  r.push(['catraca três', aviso({ piorou: [item('repeticao', { par }), item('ciclos', { ciclos: ['a.js > b.js'] }), item('linhas'), item('cognitiva')], grande: 900 })]);

  const semGit = pasta();
  r.push(['ci sem git', instalarCi(semGit)]);
  const topo = pasta();
  gravar(path.join(topo, 'package.json'), '{}');
  git(topo, 'init', '-q', '-b', 'main');
  git(topo, 'remote', 'add', 'origin', 'https://github.com/exemplo/x.git');
  git(topo, 'add', '-A');
  git(topo, 'commit', '-q', '-m', 'm');
  r.push(['ci oferta', conferirCatraca({ dir: pasta(), cwd: topo, agoraMs: AGORA, lancar: () => {} }).join('\n')]);
  // As linhas do meio vêm do medidor que vai para a CI, sempre em português.
  const pontas = (texto) => { const l = texto.split('\n'); return [l[0], ...l.slice(-2)].join('\n'); };
  r.push(['ci pronta', pontas(instalarCi(topo))]);
  gravar(path.join(topo, '.github', 'workflows', 'catraca.yml'), 'meu');
  const de_novo = instalarCi(topo).split('\n');
  r.push(['ci atualizada', [de_novo[0], ...de_novo.slice(-3)].join('\n')]);
}

function linhas(r) {
  const h = 3_600_000;
  const piso = { used_percentage: 25, resets_at: Math.floor((AGORA + h) / 1000), fresca: false, idadeMs: 2 * h };
  r.push(['consumo piso', linhaEstado({ five_hour: piso, seven_day: null }, AGORA)]);
  r.push(['consumo sem 5h', linhaEstado({ five_hour: null, seven_day: { ...piso, resets_at: piso.resets_at + 86_400 } }, AGORA)]);
  r.push(['shim', linhaShimIndisponivel('EPERM')]);
  r.push(['registro', linhaSemRegistro('pasta')]);
  r.push(['painel sem vscode', linhaPainel('sem-vscode')]);
  r.push(['painel escrita', linhaPainel('escrita')]);
  // A cauda lê a frase de uso/frase.js: se ela mudar de forma, some e o teste acusa.
  const semana = (usado, dias) => linhaEstado({ five_hour: null, seven_day: { used_percentage: usado, resets_at: Math.floor((AGORA + dias * 86_400_000) / 1000) } }, AGORA);
  r.push(['cauda limite', semana(100, 5)]);
  r.push(['cauda dura', semana(3, 3)]);
  r.push(['cauda esgota', semana(60, 5)]);
  r.push(['cauda perto', semana(99.9, 5)]);
  r.push(['retomada', linhaRetomada({ source: 'resume', prompt_cache_likely_expired: true, context_tokens: 182_000 })]);
}

function gancho(script, entrada, idioma, home = pasta()) {
  const env = {
    ...process.env, HADOUKEN_HOME: home, HADOUKEN_IDIOMA: idioma, CLAUDE_PLUGIN_ROOT: REPO, CLAUDE_CONFIG_DIR: path.join(home, 'cfg'),
    HADOUKEN_SAUDE_DISPARAR: '0', CLAUDE_CODE_ENTRYPOINT: 'cli',
  };
  for (const k of Object.keys(env)) if (/^ANTHROPIC_|^CLAUDE_CODE_(USE_|SUBAGENT|EFFORT)/i.test(k)) delete env[k];
  const r = spawnSync(process.execPath, [path.join(REPO, 'src', 'hooks', script)], { input: JSON.stringify(entrada), env, encoding: 'utf8', timeout: 20_000 });
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  return j.reason ?? j.systemMessage ?? j.hookSpecificOutput.permissionDecisionReason;
}

function ganchos(r, idioma) {
  const comando = (nome, args, extra = {}) => ({
    session_id: 's1', hook_event_name: 'UserPromptExpansion', expansion_type: 'slash_command',
    command_name: nome, command_args: args, command_source: 'plugin', prompt: `/${nome} ${args}`, ...extra,
  });
  for (const args of ['leve', 'normal', 'pesado']) r.push([`saude ${args}`, gancho('saude.js', comando('hadouken:saude', args), idioma)]);
  r.push(['saude recusado', gancho('saude.js', comando('hadouken:saude', '', { command_source: 'outro' }), idioma)]);
  r.push(['catraca-ci recusado', gancho('catraca-ci.js', comando('hadouken:catraca-ci', '', { command_source: 'outro' }), idioma)]);
  r.push(['freio', gancho('freio-catraca.js', { session_id: 's1', tool_name: 'Bash', tool_input: { command: 'node .catraca/medir.mjs --gravar' } }, idioma)]);
  const home = pasta();
  const antes = process.env.HADOUKEN_HOME;
  process.env.HADOUKEN_HOME = home;
  try {
    assert.equal(registrarSessao('s-modelo', Date.now()).ok, true);
    gravarModeloSessao(home, 's-modelo', 'claude-opus-5-5', Date.now());
  } finally {
    process.env.HADOUKEN_HOME = antes;
  }
  anotar(home, { modelo: 'claude-opus-5-5', provedor: 'anthropic', agoraMs: AGORA });
  const agente = {
    session_id: 's-modelo', hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_input: {},
    tool_response: { resolvedModel: 'claude-opus-4-1' },
  };
  const nota = gancho('modelo-do-agente.js', agente, idioma, home);
  if (idioma === 'prova') return r.push(['modelo', nota]);
  // A causa vem de modelos/causa.js, de outra área: no inglês fica de fora.
  r.push(['modelo antes', nota.slice(0, nota.indexOf('. ') + 1)]);
  r.push(['modelo depois', nota.slice(nota.lastIndexOf('. ', nota.lastIndexOf('/hadouken:config')) + 2)]);
}

function saidas(idioma) {
  const r = [];
  for (const area of [relatorios, avisos, contexto, dicas, catraca, linhas]) area(r);
  ganchos(r, idioma);
  for (const [nome, texto] of r) assert.equal(typeof texto === 'string' && texto.length > 0, true, `${nome}: saída vazia`);
  return r;
}

// Fora das marcas só sobram unidades, nomes e valores.
const LIVRES = [/\b(hadouken|opus|sonnet|haiku|GB|MB|KB|CPU|GPU|RAM|PC|RTX|Slack)\b/g, /⟦?\/hadouken:saude leve \| normal⟧?/g];

test('prova: nada que a pessoa lê sai sem passar por T', (t) => {
  comIdioma(t, 'prova');
  const sobras = saidas('prova').map(([nome, texto]) => {
    let fora = foraDasMarcas(texto);
    for (const livre of LIVRES) fora = fora.replace(livre, '');
    return [nome, fora.match(/[A-Za-zÀ-ÿ]{2,}/g)];
  }).filter(([, palavras]) => palavras !== null);
  assert.deepEqual(sobras, []);
});

const PORTUGUES = /[ãõçáéíóúâêôà]|(?<![\w.-])(de|da|dos|das|em|na|não|para|que|com|sem|há|você|uma|ou|por|está|foi|nada|linhas|leitura|sessão|modo|leve|nos|mais|este|esta|seu|seus|pelo|pela|até|já|ainda|desligada|disco|bateria|livres)(?![\w.-])/i;
// O que se digita e os nomes ficam iguais nos dois idiomas.
const DIGITADO = /\/hadouken:saude (leve|normal)|\[leve \| normal\]|projeto catraca desliga|alertas\.dicas desliga/g;

test('en: nenhuma saída da área fica em português', (t) => {
  comIdioma(t, 'en');
  const restos = saidas('en').map(([nome, texto]) => [nome, PORTUGUES.exec(texto.replaceAll(raiz, '').replace(DIGITADO, ''))?.[0], texto])
    .filter(([, achado]) => achado !== undefined);
  assert.deepEqual(restos, []);
});

test('pt: o aviso da catraca fala como as REGRAS que vão para a CI', (t) => {
  comIdioma(t, 'pt');
  for (const [regra, { nome, conserto }] of Object.entries(REGRAS)) {
    const extra = { par: { a: { arquivo: 'a.js', inicio: 1 }, b: { arquivo: 'b.js', inicio: 9 } }, ciclos: ['a.js > b.js'] };
    const item = { regra, antes: 0, agora: 1, arquivos: [], onde: { arquivo: 'a.js', nome: null, linha: 1, antes: null, agora: 1 }, ...extra };
    const [linha] = linhasDoAviso({ piorou: [item], grande: null, limiares: {}, instalados: [], primeira: false });
    assert.equal(linha.includes(` ${nome}: `), true, regra);
    assert.equal(linha.endsWith(`Conserto: ${conserto}.`), true, regra);
  }
});

test('en: frases reais', (t) => {
  comIdioma(t, 'en');
  assert.match(linhaTetoDesligado('previsao'), /^hadouken: slow hooks; .*forecast.* 24 h.*\/hadouken:saude/);
  assert.equal(linhaRetomada({ source: 'resume', prompt_cache_likely_expired: true, context_tokens: 182_000 }),
    'hadouken: resuming rewrites ~182k tokens of cache.');
  const semana = (usado) => linhaEstado({ five_hour: null, seven_day: { used_percentage: usado, resets_at: Math.floor((AGORA + 5 * 86_400_000) / 1000) } }, AGORA);
  assert.match(semana(100), /^Usage: 5h no reading · 7d 100% \(reset .+\); weekly limit reached\.$/);
  assert.match(semana(60), /; at this pace, runs out (early (today|tomorrow|[A-Z][a-z]+day)|this (morning|afternoon)|tonight|(tomorrow|[A-Z][a-z]+day) (morning|afternoon|night))\.$/);
  const dir = pasta();
  anexarEvento(dir, 'negado', null, AGORA - 1000);
  assert.equal(resumoEconomia({ dir, agoraMs: AGORA }).texto, 'hadouken this week (estimate): 1 dispatch asked about or denied by the guard.');
  const rel = relatorioSaude({ dir: pasta(), agoraMs: AGORA, config: CONFIG, raizPlugin: null, dirConfig: pasta() });
  assert.match(rel, /^hadouken · health: the first PC reading is coming shortly\./);
  assert.match(rel, /^Mode {3}normal \(\/hadouken:saude leve to ease the load on the PC for 4 h\)$/m);
  // A reserva de linhaEstado, quando montar a linha falha.
  const quebrada = Object.defineProperty({}, 'five_hour', { get() { throw new Error('quebrada'); } });
  assert.equal(linhaEstado(quebrada, AGORA), 'No usage reading on this machine yet.');
  // As linhas fixas do medidor que vai para a CI são traduzidas na sessão.
  const topo = pasta();
  gravar(path.join(topo, 'package.json'), '{}');
  git(topo, 'init', '-q', '-b', 'main');
  git(topo, 'add', '-A');
  git(topo, 'commit', '-q', '-m', 'm');
  assert.match(instalarCi(topo), /^Baseline saved: \d+ files measured\.$/m);
  assert.match(instalarCi(topo), /^Nothing got worse on these measures\.$/m);
});
