import './em-portugues.js';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { zed as comandoZed } from '../src/comandos.js';
import { instalarTudo, lerOpcoes } from '../src/instalar-tudo.js';
import { versaoDoPlugin } from '../src/painel/instalar-painel.js';
import { esperarVez } from '../src/painel/vez.js';
import { acharZed, pastasDoZed } from '../src/zed/achar.js';
import { arqInstalado, instalarNoZed, pastaZed, removerDoZed, tarefaDoZed } from '../src/zed/instalar.js';
import { inserir, lerJsonc, tirar } from '../src/zed/jsonc.js';
import { comoAbrir } from '../src/zed/textos.js';

// Instalar, atualizar e tirar o Hadouken do Zed (v1.2.0). Os dois arquivos são
// da pessoa: depois de tirar, voltam byte a byte.

const raizPlugin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const versao = versaoDoPlugin(raizPlugin);
const temp = (t) => {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk zed inst ç '));
  t.after(() => fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return p;
};

// ------------------------------------------------------------------ jsonc
const TRECHO = '{\n  "a": 1\n}';

test('jsonc: lê comentário e vírgula sobrando; texto com cara de comentário fica', () => {
  assert.deepEqual(lerJsonc('\ufeff// x\n{ "u": "http://a//b", /* , */ "l": [1, 2, /* z */ ], "s": "\\"//,]", }\n// fim').valor, { u: 'http://a//b', l: [1, 2], s: '"//,]' });
  assert.deepEqual(lerJsonc('[/* x */1]').valor, [1]);
  assert.deepEqual(lerJsonc(' // só comentário'), { ok: true, valor: undefined });
  for (const ruim of ['{', '[1,,2]', '{"a" 1}', '[,]x', '/* aberto {']) assert.equal(lerJsonc(ruim).ok && lerJsonc(ruim).valor !== undefined, false, ruim);
});

test('jsonc: pôr e tirar devolve o arquivo como era, com LF ou CRLF', () => {
  for (const original of ['[]', '[\n]\n', '// meu\n[\n  // um\n  { "b": 2 },\n]\n', '[{"b":2}]', '\ufeff[ 1 ]', '/* [ */ [ "x" ]\n']) {
    for (const texto of [original, original.replaceAll('\n', '\r\n')]) {
      const com = inserir(texto, TRECHO, '[');
      assert.deepEqual(lerJsonc(com).valor, [{ a: 1 }, ...lerJsonc(texto).valor], JSON.stringify(texto));
      assert.equal(lerJsonc(tirar(com, TRECHO)).ok, true);
      assert.deepEqual(lerJsonc(tirar(com, TRECHO)).valor, lerJsonc(texto).valor);
      if (lerJsonc(texto).valor.length > 0) assert.equal(tirar(com, TRECHO), texto);
    }
  }
  assert.equal(tirar(inserir('{\n  "t": 1 // meu\n}\n', '"k": "v"', '{'), '"k": "v"'), '{\n  "t": 1 // meu\n}\n');
});

test('jsonc: arquivo vazio ou só com comentário ganha a lista; outra forma não é tocada', () => {
  assert.equal(inserir('', '1', '['), '[\n  1\n]\n');
  assert.deepEqual(lerJsonc(inserir('// nota', '1', '[')).valor, [1]);
  assert.equal(inserir('{}', '1', '['), null);
  assert.equal(inserir('[', '1', '['), null);
});

test('jsonc: trecho mudado, repetido ou dentro de comentário não é tirado', () => {
  const com = inserir('[1]', TRECHO, '[');
  assert.equal(tirar(com.replace('"a": 1', '"a": 2'), TRECHO), null);
  assert.equal(tirar(inserir(com, TRECHO, '['), TRECHO), null);
  assert.equal(tirar('{\n  // "k": "v"\n  "t": 1\n}', '"k": "v"'), null);
  assert.equal(tirar('[{ "x": {\n    "a": 1\n  } }]', TRECHO), null, 'o mesmo texto mais fundo é da pessoa');
  assert.deepEqual(lerJsonc(tirar(inserir('[{ "x": {\n    "a": 1\n  } }]', TRECHO, '['), TRECHO)).valor, [{ x: { a: 1 } }]);
});

// ------------------------------------------------------------------ achar
test('achar: a pasta de cada sistema; no Linux, o zed do ZFS não é o Zed', () => {
  const com = (certo) => ({ casa: '/home/x', existe: (p) => p === certo });
  const win = 'C:\\Users\\x y\\AppData\\Local\\Programs\\Zed\\bin\\zed.exe';
  assert.equal(acharZed({ LOCALAPPDATA: 'C:\\Users\\x y\\AppData\\Local' }, 'win32', com(win)), win);
  assert.equal(acharZed({ ProgramFiles: 'C:\\Program Files' }, 'win32', com('C:\\Program Files\\Zed\\bin\\zed.exe')), 'C:\\Program Files\\Zed\\bin\\zed.exe');
  assert.equal(acharZed({}, 'darwin', com('/Applications/Zed.app/Contents/MacOS/cli')), '/Applications/Zed.app/Contents/MacOS/cli');
  assert.equal(acharZed({}, 'linux', com('/home/x/.local/bin/zed')), '/home/x/.local/bin/zed');
  assert.equal(acharZed({ PATH: '/usr/bin' }, 'linux', com('/usr/bin/zeditor')), '/usr/bin/zeditor');
  assert.equal(acharZed({ PATH: '/usr/sbin' }, 'linux', com('/usr/sbin/zed')), null);
  assert.equal(acharZed({ PATH: '.' }, 'linux', com('zeditor')), null);
  assert.equal(acharZed({}, 'win32', com('')), null);
});

test('pastas: as que o Zed usa em cada sistema', () => {
  assert.deepEqual(pastasDoZed({ APPDATA: 'C:\\R', LOCALAPPDATA: 'C:\\L' }, 'win32'), { config: 'C:\\R\\Zed', extensoes: 'C:\\L\\Zed\\extensions' });
  assert.equal(pastasDoZed({}, 'win32'), null);
  assert.deepEqual(pastasDoZed({}, 'darwin', { casa: '/U/x' }), { config: '/U/x/.config/zed', extensoes: '/U/x/Library/Application Support/Zed/extensions' });
  assert.deepEqual(pastasDoZed({ XDG_CONFIG_HOME: '/c', XDG_DATA_HOME: 'rel' }, 'linux', { casa: '/h' }), { config: '/c/zed', extensoes: '/h/.local/share/zed/extensions' });
});

// --------------------------------------------------------------- instalar
function pc(t, { tasks, settings } = {}) {
  const raiz = temp(t);
  const pastas = { config: path.join(raiz, 'cfg', 'Zed'), extensoes: path.join(raiz, 'dados', 'extensions') };
  const arq = { tasks: path.join(pastas.config, 'tasks.json'), settings: path.join(pastas.config, 'settings.json') };
  fs.mkdirSync(pastas.config, { recursive: true });
  if (tasks !== undefined) fs.writeFileSync(arq.tasks, tasks);
  if (settings !== undefined) fs.writeFileSync(arq.settings, settings);
  const dir = path.join(raiz, 'hadouken');
  const comum = { dir, pastas, env: {} };
  return {
    dir, pastas, arq,
    instalar: (mais) => instalarNoZed({ ...comum, raizPlugin, exe: '/zed', ...mais }),
    remover: () => removerDoZed(comum),
    ler: (nome) => (fs.existsSync(arq[nome]) ? fs.readFileSync(arq[nome], 'utf8') : null),
    extensao: path.join(pastas.extensoes, 'installed', 'claude-hadouken'),
  };
}
const TASKS = '// minhas tarefas\n[\n  { "label": "test", "command": "npm test" }, // uso muito\n]\n';
const SETTINGS = '{\n  // tema\n  "theme": "One Dark",\n}\n';

test('instalar e remover: nada da pessoa muda, e o que nasceu aqui sai', async (t) => {
  const cheio = pc(t, { tasks: TASKS, settings: SETTINGS });
  assert.deepEqual(await cheio.instalar(), { ok: true, motivo: 'ok' });
  assert.deepEqual(lerJsonc(cheio.ler('tasks')).valor.map((x) => x.label), ['Hadouken', 'test']);
  assert.deepEqual(lerJsonc(cheio.ler('settings')).valor, { code_lens: 'on', theme: 'One Dark' });
  assert.deepEqual(fs.readdirSync(cheio.extensao).sort(), ['extension.toml', 'extension.wasm']);
  assert.equal(fs.readFileSync(path.join(pastaZed(cheio.dir), 'tasks.json.antes'), 'utf8'), TASKS);
  assert.equal(fs.readFileSync(path.join(pastaZed(cheio.dir), 'settings.json.antes'), 'utf8'), SETTINGS);
  const antes = [cheio.ler('tasks'), cheio.ler('settings')];
  assert.equal((await cheio.instalar()).ok, true);
  assert.deepEqual([cheio.ler('tasks'), cheio.ler('settings')], antes, 'instalar de novo não repete nada');
  assert.deepEqual(await cheio.remover(), { ok: true, motivo: 'ok', ficou: [] });
  assert.deepEqual([cheio.ler('tasks'), cheio.ler('settings')], [TASKS, SETTINGS]);
  assert.equal(fs.existsSync(cheio.extensao), false);
  assert.deepEqual(await cheio.remover(), { ok: false, motivo: 'nao-instalado' });

  const vazio = pc(t);
  assert.equal((await vazio.instalar()).ok, true);
  assert.equal((await vazio.remover()).ok, true);
  assert.deepEqual([vazio.ler('tasks'), vazio.ler('settings')], [null, null]);
});

// No Windows, uma pasta que é o cwd de um processo não sai: o mesmo que o Zed
// aberto faz com a pasta de trabalho da extensão enquanto a descarrega.
test('remover com o Zed aberto: a pasta de trabalho presa não vira erro', async (t) => {
  const z = pc(t, { tasks: TASKS });
  await z.instalar();
  const trabalho = path.join(z.pastas.extensoes, 'work', 'claude-hadouken');
  fs.mkdirSync(trabalho, { recursive: true });
  const preso = spawn(process.execPath, ['-e', 'console.log(1); setInterval(() => {}, 1000)'], { cwd: trabalho, stdio: ['ignore', 'pipe', 'ignore'] });
  await new Promise((r) => { preso.stdout.once('data', r); });
  try {
    assert.deepEqual(await z.remover(), { ok: true, motivo: 'ok', ficou: [] });
  } finally {
    await new Promise((r) => { preso.once('exit', r); preso.kill(); });
  }
  assert.equal(z.ler('tasks'), TASKS);
  assert.equal(fs.existsSync(z.extensao), false);
  assert.equal(fs.existsSync(arqInstalado(z.dir)), false);
});

test('arquivo do Zed com erro: nada é escrito em lugar nenhum', async (t) => {
  for (const ruim of [{ tasks: TASKS, settings: '{ "a": ' }, { tasks: '{}', settings: SETTINGS }, { tasks: '[', settings: SETTINGS }]) {
    const c = pc(t, ruim);
    assert.deepEqual(await c.instalar(), { ok: false, motivo: 'arquivo-ilegivel' });
    assert.deepEqual([c.ler('tasks'), c.ler('settings')], [ruim.tasks, ruim.settings]);
    assert.deepEqual([fs.existsSync(c.extensao), fs.existsSync(arqInstalado(c.dir))], [false, false]);
  }
});

test('code_lens que a pessoa já escolheu fica, instalando e removendo', async (t) => {
  for (const [valor, motivo] of [['off', 'lente-desligada'], ['on', 'ok'], ['menu', 'ok']]) {
    const settings = `{ "code_lens": "${valor}" }`;
    const c = pc(t, { settings });
    assert.deepEqual(await c.instalar(), { ok: true, motivo });
    assert.equal(c.ler('settings'), settings);
    await c.remover();
    assert.equal(c.ler('settings'), settings);
  }
});

test('trecho que a pessoa mudou fica e é dito; o que ela apagou não volta na atualização', async (t) => {
  const c = pc(t, { tasks: TASKS });
  await c.instalar();
  fs.writeFileSync(c.arq.tasks, c.ler('tasks').replace('"label": "Hadouken"', '"label": "HDK"'));
  const mudado = c.ler('tasks');
  assert.equal((await c.instalar()).ok, true);
  assert.equal(c.ler('tasks'), mudado, 'a dela vale, sem uma segunda');
  assert.deepEqual(await c.remover(), { ok: true, motivo: 'ficou', ficou: ['tasks.json'] });
  assert.equal(c.ler('tasks'), mudado);

  const d = pc(t, { tasks: TASKS });
  await d.instalar();
  fs.writeFileSync(d.arq.tasks, TASKS);
  fs.writeFileSync(d.arq.settings, '{}');
  assert.equal((await d.instalar({ soAtualizar: true })).ok, true);
  assert.deepEqual([d.ler('tasks'), d.ler('settings')], [TASKS, '{}']);
  assert.deepEqual(await d.remover(), { ok: true, motivo: 'ok', ficou: [] });
});

test('atualizar: só em quem tem; troca a tarefa antiga e a extensão', async (t) => {
  const c = pc(t, { tasks: TASKS });
  assert.deepEqual(await c.instalar({ soAtualizar: true }), { ok: false, motivo: 'nao-instalado' });
  assert.equal(c.ler('tasks'), TASKS);
  await c.instalar();
  const velha = tarefaDoZed({ dir: c.dir, env: {} }).replace('"center"', '"dock"');
  fs.writeFileSync(c.arq.tasks, inserir(TASKS, velha, '['));
  fs.writeFileSync(arqInstalado(c.dir), JSON.stringify({ versao: '0.0.1', tarefa: velha, ajuste: true, criados: [] }));
  fs.writeFileSync(path.join(c.extensao, 'extension.wasm'), 'velho');
  assert.equal((await c.instalar({ soAtualizar: true })).ok, true);
  assert.deepEqual(lerJsonc(c.ler('tasks')).valor.map((x) => x.reveal_target), ['center', undefined]);
  assert.notEqual(fs.readFileSync(path.join(c.extensao, 'extension.wasm'), 'latin1'), 'velho');
  assert.equal(JSON.parse(fs.readFileSync(arqInstalado(c.dir), 'utf8')).versao, versao);
  await c.remover();
  assert.equal(c.ler('tasks'), TASKS);
});

test('registro perdido: instalar reconhece a tarefa que já era nossa', async (t) => {
  const c = pc(t, { tasks: TASKS });
  await c.instalar();
  fs.rmSync(arqInstalado(c.dir));
  await c.instalar();
  await c.remover();
  assert.equal(c.ler('tasks'), TASKS);
});

test('link (dotfiles, extensão em desenvolvimento) continua link', { skip: process.platform === 'win32' && 'link pede privilégio no Windows' }, async (t) => {
  const c = pc(t);
  const real = path.join(c.dir, '..', 'dotfiles.json');
  fs.writeFileSync(real, TASKS);
  fs.symlinkSync(real, c.arq.tasks);
  fs.mkdirSync(path.dirname(c.extensao), { recursive: true });
  fs.symlinkSync(path.join(c.dir, '..'), c.extensao);
  await c.instalar();
  assert.ok(fs.lstatSync(c.arq.tasks).isSymbolicLink() && fs.readFileSync(real, 'utf8').includes('Hadouken'));
  await c.remover();
  assert.ok(fs.lstatSync(c.arq.tasks).isSymbolicLink() && fs.lstatSync(c.extensao).isSymbolicLink());
  assert.equal(fs.readFileSync(real, 'utf8'), TASKS);
});

test('sem Zed, sem pasta, gravação recusada e outra instalação em curso', async (t) => {
  const c = pc(t, { tasks: TASKS });
  const recusa = (motivo) => ({ ok: false, motivo });
  assert.deepEqual(await c.instalar({ exe: null }), recusa('sem-zed'));
  assert.deepEqual(await c.instalar({ pastas: null }), recusa('sem-zed'));
  assert.deepEqual(await c.instalar({ dir: null }), recusa('sem-pasta'));
  assert.deepEqual(await c.instalar({ raizPlugin: c.dir }), recusa('plugin-invalido'));
  assert.deepEqual(await removerDoZed({ dir: null, pastas: c.pastas }), recusa('sem-pasta'));
  assert.deepEqual(await removerDoZed({ dir: c.dir, pastas: null }), recusa('sem-zed'));
  const vez = await esperarVez(pastaZed(c.dir));
  assert.deepEqual(await c.instalar({ espera: { maxMs: 30, passoMs: 10 } }), recusa('ocupado'));
  vez.soltar();
  const renomear = fs.renameSync;
  t.mock.method(fs, 'renameSync', (de, para) => { if (para.endsWith('tasks.json')) throw Object.assign(new Error('x'), { code: 'EACCES' }); renomear(de, para); });
  assert.equal((await c.instalar()).motivo, 'sem-permissao');
  assert.equal(c.ler('tasks'), TASKS);
  assert.deepEqual(fs.readdirSync(c.pastas.config), ['tasks.json'], 'sem temporário esquecido');
});

test('tarefa: nenhum caminho nos argumentos, que o Zed não protege com aspas', () => {
  const x = JSON.parse(tarefaDoZed({ dir: path.join(os.tmpdir(), 'a b'), env: {} }));
  assert.deepEqual([x.command, ...x.args], ['node', 'cli.mjs', 'zed', 'painel']);
  assert.deepEqual([x.show_summary, x.show_command], [false, false], 'o painel ocupa a tela inteira');
  assert.ok(x.cwd.endsWith('/a b/bin'));
  assert.deepEqual(Object.keys(x.env), ['HADOUKEN_PROJETO']);
  assert.equal(JSON.parse(tarefaDoZed({ dir: '/x', env: { HADOUKEN_HOME: '/x' } })).env.HADOUKEN_HOME, '/x');
});

test('extensão: o arquivo é um componente wasm e não leva caminho de quem o compilou', () => {
  const wasm = zlib.brotliDecompressSync(fs.readFileSync(path.join(raizPlugin, 'zed', 'extensao.wasm.br')));
  assert.equal(wasm.subarray(0, 4).toString('latin1'), '\0asm');
  assert.doesNotMatch(wasm.toString('latin1'), /[A-Za-z]:[\\/]|[\\/]Users[\\/]|\/home\/[a-z]/);
});

// ------------------------------------------------------- comandos e pessoa
test('cli: zed instalar | remover, com texto para a pessoa', async () => {
  const de = (r) => ({ instalarNoZed: async () => r, removerDoZed: async () => r });
  const bom = await comandoZed(['instalar'], de({ ok: true, motivo: 'ok' }));
  assert.deepEqual(bom, { texto: `Hadouken instalado no Zed.\n${comoAbrir()}\n`, codigo: 0 });
  assert.match(comoAbrir('darwin'), /: Cmd\+Shift\+P/);
  assert.match(comoAbrir('linux'), /: Ctrl\+Shift\+P/);
  assert.match((await comandoZed(['instalar'], de({ ok: true, motivo: 'lente-desligada' }))).texto, /code_lens/);
  assert.equal((await comandoZed(['remover'], de({ ok: true, motivo: 'ok' }))).texto, 'Hadouken removido do Zed.\n');
  assert.match((await comandoZed(['remover'], de({ ok: true, motivo: 'ficou', ficou: ['tasks.json'] }))).texto, /mudou o trecho do Hadouken em tasks\.json/);
  assert.deepEqual(await comandoZed(['instalar'], de({ ok: false, motivo: 'sem-zed' })), { texto: 'Não deu certo: Zed não encontrado neste PC.\n', codigo: 1 });
  for (const a of [[], ['outro']]) assert.match((await comandoZed(a)).texto, /^uso:/);
});

async function doInstalador(t, { argv = ['--sem-extras', '--sem-aprender'], achado = '/zed', resposta = { ok: true, motivo: 'ok' }, quer = true, dir = temp(t) }) {
  const antes = { HADOUKEN_HOME: process.env.HADOUKEN_HOME, HADOUKEN_SETTINGS: process.env.HADOUKEN_SETTINGS };
  t.after(() => { for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v; });
  process.env.HADOUKEN_HOME = dir;
  process.env.HADOUKEN_SETTINGS = path.join(dir, 'settings.json');
  const perguntas = [];
  let escrito = '';
  let instalou = 0;
  const itens = await instalarTudo({
    opcoes: lerOpcoes(argv), rodar: async () => ({ ok: false, motivo: 'erro', saida: '' }), ambiente: { CLAUDE_CONFIG_DIR: dir, HADOUKEN_SEM_PAINEL: '1' },
    perguntar: async (q) => { perguntas.push(q); return quer; },
    deps: { acharOrcaNoPc: () => null, acharZedNoPc: () => achado, instalarZed: async () => { instalou += 1; return resposta; }, escrever: (x) => { escrito += x; } },
  });
  return { item: itens.find((i) => i.nome === 'painel no Zed'), perguntou: perguntas.some((q) => q.includes('Zed')), escrito, instalou, itens };
}

test('instalador: sem Zed não fala dele; com Zed pergunta; --sim deixa para a pessoa', async (t) => {
  const sem = await doInstalador(t, { achado: null });
  assert.deepEqual([sem.item, sem.perguntou, sem.itens.includes(null)], [undefined, false, false]);
  const nao = await doInstalador(t, { quer: false });
  assert.deepEqual([nao.item.estado, nao.instalou], ['pulado', 0]);
  const calado = await doInstalador(t, { argv: ['--sim', '--sem-extras', '--sem-aprender'] });
  assert.deepEqual([calado.item.estado, calado.perguntou, calado.instalou], ['pulado', false, 0]);
  const sim = await doInstalador(t, { resposta: { ok: true, motivo: 'lente-desligada' } });
  assert.deepEqual([sim.item.estado, sim.perguntou, sim.instalou], ['ok', true, 1]);
  assert.match(sim.escrito, /escolha Hadouken[\s\S]*code_lens/);
  assert.equal((await doInstalador(t, { resposta: { ok: false, motivo: 'arquivo-ilegivel' } })).item.estado, 'falhou');
});

test('instalador de novo: quem já tem só atualiza, sem pergunta', async (t) => {
  const dir = temp(t);
  const guardar = (v) => { fs.mkdirSync(pastaZed(dir), { recursive: true }); fs.writeFileSync(arqInstalado(dir), JSON.stringify({ versao: v, em: new Date().toISOString() })); };
  guardar(versao);
  assert.equal((await doInstalador(t, { dir })).item.estado, 'igual');
  guardar('0.0.1');
  const r = await doInstalador(t, { dir, argv: ['--sim', '--sem-extras', '--sem-aprender'] });
  assert.deepEqual([r.item.estado, r.perguntou], ['ok', false]);
});

test('início de sessão: quem tem o Hadouken no Zed em versão velha tenta atualizar, uma vez por hora', (t) => {
  const rodar = (instalado) => {
    const dir = temp(t);
    const disparos = path.join(dir, 'disparos.txt');
    if (instalado !== undefined) {
      fs.mkdirSync(pastaZed(dir));
      fs.writeFileSync(arqInstalado(dir), JSON.stringify(instalado));
    }
    const vigia = path.join(dir, 'vigia.cjs');
    fs.writeFileSync(vigia, `const cp = require('node:child_process'); cp.spawn = (e, a) => { require('node:fs').appendFileSync(${JSON.stringify(disparos)}, a.slice(1).join(' ') + '\\n'); return { on() {}, unref() {} }; }; require('node:module').syncBuiltinESMExports();`);
    const r = spawnSync(process.execPath, ['--require', vigia, path.join(raizPlugin, 'src', 'hooks', 'session-start.js')], {
      input: JSON.stringify({ session_id: '11111111-2222-4333-8444-555555555555', source: 'startup', cwd: dir }), encoding: 'utf8',
      env: { ...process.env, HADOUKEN_HOME: dir, CLAUDE_CONFIG_DIR: dir, CLAUDE_PLUGIN_ROOT: raizPlugin, HADOUKEN_SEM_PAINEL: '1' },
    });
    assert.equal(r.status, 0, r.stderr);
    return { disparou: fs.existsSync(disparos) && fs.readFileSync(disparos, 'utf8').includes('zed atualizar'), registro: instalado && JSON.parse(fs.readFileSync(arqInstalado(dir), 'utf8')) };
  };
  const velho = { versao: '0.0.1', em: '2020-01-01T00:00:00.000Z', tarefa: '{}', ajuste: true, criados: ['tasks.json'] };
  const r = rodar(velho);
  assert.equal(r.disparou, true);
  assert.ok(Date.now() - Date.parse(r.registro.em) < 60_000);
  assert.deepEqual({ ...r.registro, em: velho.em }, velho, 'o que o remover precisa continua no registro');
  assert.equal(rodar(undefined).disparou, false);
  assert.equal(rodar({ ...velho, versao }).disparou, false);
  assert.equal(rodar({ ...velho, em: new Date().toISOString() }).disparou, false);
});

// O que a auditoria da v1.2.0 achou.
const registro = (c) => JSON.parse(fs.readFileSync(arqInstalado(c.dir), 'utf8'));
const recusar = (t, nome) => {
  const renomear = fs.renameSync;
  return t.mock.method(fs, 'renameSync', (de, para) => { if (para.endsWith(nome)) throw Object.assign(new Error('x'), { code: 'EPERM' }); renomear(de, para); });
};

test('instalação que falha no meio não conta como feita, e a próxima completa', async (t) => {
  const c = pc(t, { tasks: TASKS, settings: SETTINGS });
  const mock = recusar(t, 'settings.json');
  assert.equal((await c.instalar()).motivo, 'sem-permissao');
  assert.deepEqual([registro(c).versao, registro(c).tarefa], [null, tarefaDoZed({ dir: c.dir, env: {} })]);
  mock.mock.restore();
  assert.equal((await c.instalar({ soAtualizar: true })).ok, true);
  assert.equal(lerJsonc(c.ler('settings')).valor.code_lens, 'on');
  assert.equal(registro(c).versao, versao);
  await c.remover();
  assert.deepEqual([c.ler('tasks'), c.ler('settings')], [TASKS, SETTINGS]);
});

test('atualização que falha deixa a tarefa antiga no lugar e a versão antiga no registro', async (t) => {
  const c = pc(t, { tasks: TASKS });
  await c.instalar();
  const velha = tarefaDoZed({ dir: c.dir, env: {} }).replace('"center"', '"dock"');
  const com = inserir(TASKS, velha, '[');
  fs.writeFileSync(c.arq.tasks, com);
  fs.writeFileSync(arqInstalado(c.dir), JSON.stringify({ ...registro(c), versao: '0.0.1', tarefa: velha }));
  const mock = recusar(t, 'tasks.json');
  assert.equal((await c.instalar({ soAtualizar: true })).motivo, 'sem-permissao');
  assert.equal(mock.mock.callCount() >= 3, true, 'o rename passageiro é tentado de novo');
  assert.deepEqual([c.ler('tasks'), registro(c).versao], [com, '0.0.1']);
  mock.mock.restore();
  assert.equal((await c.instalar({ soAtualizar: true })).ok, true);
  assert.deepEqual(lerJsonc(c.ler('tasks')).valor.map((x) => x.reveal_target), ['center', undefined]);
});

test('atualização: tarefa antiga e extensão que a pessoa apagou não voltam', async (t) => {
  const c = pc(t, { tasks: TASKS });
  await c.instalar();
  fs.writeFileSync(c.arq.tasks, TASKS);
  fs.writeFileSync(arqInstalado(c.dir), JSON.stringify({ ...registro(c), versao: '0.0.1', tarefa: '{ "label": "velha" }' }));
  fs.rmSync(c.extensao, { recursive: true });
  assert.equal((await c.instalar({ soAtualizar: true })).ok, true);
  assert.deepEqual([c.ler('tasks'), fs.existsSync(c.extensao), registro(c).versao], [TASKS, false, versao]);
  assert.equal((await c.instalar()).ok, true);
  assert.equal(fs.existsSync(c.extensao), true, 'pedido pela pessoa, volta');
});

test('remover com arquivo do Zed quebrado: não diz que removeu, e dá para tentar de novo', async (t) => {
  for (const nome of ['settings', 'tasks']) {
    const c = pc(t, { tasks: TASKS, settings: SETTINGS });
    await c.instalar();
    const certo = c.ler(nome);
    fs.writeFileSync(c.arq[nome], `${certo}}`);
    const antes = [c.ler('tasks'), c.ler('settings')];
    assert.deepEqual(await c.remover(), { ok: false, motivo: 'arquivo-ilegivel' });
    assert.deepEqual([c.ler('tasks'), c.ler('settings'), fs.existsSync(c.extensao)], [...antes, true]);
    fs.writeFileSync(c.arq[nome], certo);
    assert.equal((await c.remover()).ok, true);
    assert.deepEqual([c.ler('tasks'), c.ler('settings')], [TASKS, SETTINGS]);
  }
});

test('o mesmo ajuste mais fundo é da pessoa: fica, e não atrapalha tirar o nosso', async (t) => {
  const dela = '{\n  "windows": { "code_lens": "on" }\n}\n';
  const c = pc(t, { settings: dela });
  await c.instalar();
  assert.deepEqual(await c.remover(), { ok: true, motivo: 'ok', ficou: [] });
  assert.equal(c.ler('settings'), dela);
  await c.instalar();
  fs.writeFileSync(c.arq.settings, dela);
  assert.deepEqual(await c.remover(), { ok: true, motivo: 'ok', ficou: [] });
  assert.equal(c.ler('settings'), dela);
});

test('ajuste que a pessoa trocou depois fica, e é dito', async (t) => {
  const c = pc(t, { settings: SETTINGS });
  await c.instalar();
  fs.writeFileSync(c.arq.settings, c.ler('settings').replace('"on"', '"menu"'));
  assert.deepEqual(await c.remover(), { ok: true, motivo: 'ficou', ficou: ['settings.json'] });
});

test('arquivo fora de UTF-8 não é tocado', async (t) => {
  const c = pc(t, { tasks: TASKS });
  const bytes = Buffer.from('{ /* configura\xe7\xe3o */ "a": 1 }', 'latin1');
  fs.writeFileSync(c.arq.settings, bytes);
  assert.deepEqual(await c.instalar(), { ok: false, motivo: 'arquivo-ilegivel' });
  assert.deepEqual([fs.readFileSync(c.arq.settings), c.ler('tasks')], [bytes, TASKS]);
});

test('a cópia é a de antes da última mudança, e gravação do Zed no meio não se perde', async (t) => {
  const c = pc(t, { settings: SETTINGS });
  await c.instalar();
  await c.remover();
  const nova = '{ "novo": 1 }';
  fs.writeFileSync(c.arq.settings, nova);
  await c.instalar();
  assert.equal(fs.readFileSync(path.join(pastaZed(c.dir), 'settings.json.antes'), 'utf8'), nova);
  await c.remover();
  const escrever = fs.writeFileSync;
  t.mock.method(fs, 'writeFileSync', (arq, ...resto) => { escrever(arq, ...resto); if (/settings\.json\.hadouken-/.test(arq)) escrever(c.arq.settings, '{ "do": "zed" }'); });
  assert.equal((await c.instalar()).motivo, 'mudou');
  assert.equal(c.ler('settings'), '{ "do": "zed" }');
});

test('duas contas no mesmo Zed: remover de uma não tira a extensão da outra', async (t) => {
  const c = pc(t, { tasks: TASKS });
  await c.instalar();
  const outra = path.join(c.dir, '..', 'conta 2');
  await c.instalar({ dir: outra });
  const antes = [c.ler('tasks'), c.ler('settings')];
  assert.equal((await removerDoZed({ dir: outra, pastas: c.pastas, env: {} })).ok, true);
  assert.deepEqual([c.ler('tasks'), c.ler('settings'), fs.existsSync(c.extensao)], [...antes, true]);
});

// ------------------------------------------------ o que a mutação mostrou sem prova
test('achar: vale arquivo de verdade, não pasta com o mesmo nome', (t) => {
  const casa = temp(t).replaceAll('\\', '/');
  const alvo = `${casa}/.local/bin/zed`;
  assert.equal(acharZed({}, 'linux', { casa }), null);
  fs.mkdirSync(alvo, { recursive: true });
  assert.equal(acharZed({}, 'linux', { casa }), null);
  fs.rmdirSync(alvo);
  fs.writeFileSync(alvo, '');
  assert.equal(acharZed({}, 'linux', { casa }), alvo);
  assert.equal(pastasDoZed({ APPDATA: 'C:\\a' }, 'win32'), null);
  assert.equal(pastasDoZed({ LOCALAPPDATA: 'C:\\a' }, 'win32'), null);
});

test('remover: arquivo que ganhou algo da pessoa, ou que já era dela e vazio, não é apagado', async (t) => {
  const c = pc(t, { settings: '\ufeff{}\n' });
  await c.instalar();
  assert.equal(c.ler('settings').codePointAt(0), 0xfeff, 'a marca do começo do arquivo fica');
  fs.writeFileSync(c.arq.tasks, inserir(c.ler('tasks'), '{ "label": "minha" }', '['));
  assert.deepEqual(await c.remover(), { ok: true, motivo: 'ok', ficou: [] });
  assert.deepEqual(lerJsonc(c.ler('tasks')).valor, [{ label: 'minha' }]);
  assert.deepEqual(lerJsonc(c.ler('settings')).valor, {});
  assert.equal(c.ler('settings').codePointAt(0), 0xfeff);
});

test('remover: o que a pessoa já apagou não conta como sobra, e a pasta de trabalho sai', async (t) => {
  const c = pc(t);
  await c.instalar();
  fs.rmSync(c.arq.tasks);
  fs.rmSync(c.extensao, { recursive: true });
  const trabalho = path.join(c.pastas.extensoes, 'work', 'claude-hadouken');
  fs.mkdirSync(trabalho, { recursive: true });
  fs.writeFileSync(path.join(trabalho, 'x'), '');
  assert.deepEqual(await c.remover(), { ok: true, motivo: 'ok', ficou: [] });
  assert.equal(fs.existsSync(trabalho), false);
});

// No Windows, a junção faz o papel do link sem pedir privilégio.
test('extensão em desenvolvimento (um link) não é escrita nem apagada', async (t) => {
  const c = pc(t);
  const minha = path.join(c.dir, '..', 'minha');
  fs.mkdirSync(minha);
  fs.mkdirSync(path.dirname(c.extensao), { recursive: true });
  fs.symlinkSync(minha, c.extensao, 'junction');
  assert.equal((await c.instalar()).ok, true);
  assert.deepEqual(fs.readdirSync(minha), []);
  await c.remover();
  assert.equal(fs.lstatSync(c.extensao).isSymbolicLink(), true);
});

test('registro: escrito antes de mexer no Zed; fora da forma vale como nenhum', async (t) => {
  const c = pc(t);
  fs.mkdirSync(c.pastas.extensoes, { recursive: true });
  fs.writeFileSync(path.join(c.pastas.extensoes, 'installed'), ''); // a extensão não tem onde entrar
  assert.equal((await c.instalar()).ok, false);
  assert.deepEqual([registro(c).versao, registro(c).tarefa], [null, null]);
  fs.writeFileSync(arqInstalado(c.dir), '[1]');
  assert.deepEqual(await c.remover(), { ok: false, motivo: 'nao-instalado' });
});
