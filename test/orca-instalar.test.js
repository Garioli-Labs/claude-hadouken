import './em-portugues.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { orca as comandoOrca } from '../src/comandos.js';
import { instalarTudo, lerOpcoes } from '../src/instalar-tudo.js';
import { acharOrca, arqInstalado, comandoAprovar, instalarNoOrca, pastaOrca, removerDoOrca } from '../src/orca/instalar.js';
import { versaoDoPlugin } from '../src/painel/instalar-painel.js';
import { esperarVez } from '../src/painel/vez.js';

// Instalar, atualizar e tirar o plugin do Orca (v1.1.0), com a CLI dele falsa.

const raizPlugin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const versao = versaoDoPlugin(raizPlugin);
const temp = (t) => {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk orca inst ç '));
  t.after(() => fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return p;
};
const erro = (code, data = {}) => [Object.assign(new Error('x'), { code: 1 }), JSON.stringify({ ok: false, error: { code, message: 'm', data } })];
const ok = [null, JSON.stringify({ ok: true, result: {} })];

// Responde por subcomando (update, install, uninstall) e guarda as chamadas.
function orcaFalso(respostas) {
  const chamadas = [];
  const executar = (exe, args, opcoes, cb) => {
    chamadas.push(args);
    cb(...respostas[args[1]]);
  };
  return { chamadas, executar, exe: path.join(os.tmpdir(), 'orca.exe') };
}
const registro = (dir) => JSON.parse(fs.readFileSync(arqInstalado(dir), 'utf8')).versao;

test('achar: a pasta de cada sistema; no Linux, nunca o leitor de tela', () => {
  const com = (certo) => ({ casa: '/home/x', existe: (p) => p === certo });
  const win = 'C:\\Users\\x y\\AppData\\Local\\Programs\\Orca\\resources\\bin\\orca.exe';
  assert.equal(acharOrca({ LOCALAPPDATA: 'C:\\Users\\x y\\AppData\\Local' }, 'win32', com(win)), win);
  const todos = 'C:\\Program Files\\Orca\\resources\\bin\\orca.exe';
  assert.equal(acharOrca({ ProgramFiles: 'C:\\Program Files' }, 'win32', com(todos)), todos);
  const noPath = 'D:\\Orca\\resources\\bin\\orca.exe';
  assert.equal(acharOrca({ Path: 'D:\\Orca\\resources\\bin;.;rel' }, 'win32', com(noPath)), noPath);
  assert.equal(acharOrca({ Path: 'D:\\outro' }, 'win32', com('D:\\outro\\orca.exe')), null, 'outro programa com o mesmo nome');
  assert.equal(acharOrca({}, 'darwin', com('/home/x/Applications/Orca.app/Contents/Resources/bin/orca')), '/home/x/Applications/Orca.app/Contents/Resources/bin/orca');
  assert.equal(acharOrca({ PATH: '/usr/bin' }, 'linux', com('/usr/bin/orca')), null);
  assert.equal(acharOrca({ PATH: '/usr/bin' }, 'linux', com('/usr/bin/orca-ide')), '/usr/bin/orca-ide');
  assert.equal(acharOrca({}, 'freebsd', com('')), null);
  assert.equal(acharOrca({ PATH: '.:rel' }, 'linux', { casa: '/home/x', existe: () => true }), '/home/x/.local/bin/orca-ide', 'pasta relativa do PATH não vale');
});

test('achar: uma pasta com o nome do programa não é o programa', (t) => {
  const casa = temp(t);
  const exe = path.posix.join(casa, '.local', 'bin', 'orca-ide');
  assert.equal(acharOrca({}, 'linux', { casa }), null);
  fs.mkdirSync(exe, { recursive: true });
  assert.equal(acharOrca({}, 'linux', { casa }), null);
  fs.rmdirSync(exe);
  fs.writeFileSync(exe, '');
  assert.equal(acharOrca({}, 'linux', { casa }), exe);
});

test('instalar: falha depois de instalado mantém a versão que o Orca aceitou', async (t) => {
  const dir = temp(t);
  await instalarNoOrca({ dir, raizPlugin, ...orcaFalso({ update: ok }) });
  await instalarNoOrca({ dir, raizPlugin, ...orcaFalso({ update: erro('runtime_unavailable') }) });
  assert.equal(registro(dir), versao);
  fs.writeFileSync(arqInstalado(dir), '{"versao":7}');
  await instalarNoOrca({ dir, raizPlugin, ...orcaFalso({ update: erro('runtime_unavailable') }) });
  assert.equal(registro(dir), null, 'registro estragado não vira versão');
});

test('instalar e remover: outra instalação em andamento, plugin sem versão e CLI que nem abre', async (t) => {
  const dir = temp(t);
  const nunca = { exe: '/orca', executar: () => { throw new Error('x'); } };
  assert.deepEqual(await instalarNoOrca({ dir, raizPlugin: temp(t), ...nunca }), { ok: false, motivo: 'plugin-invalido' });
  assert.deepEqual(await instalarNoOrca({ dir, raizPlugin, ...nunca }), { ok: false, motivo: 'erro' });
  assert.deepEqual(await removerDoOrca({ dir: null, ...nunca }), { ok: false, motivo: 'sem-pasta' });
  const vez = await esperarVez(pastaOrca(dir));
  const espera = { maxMs: 1, passoMs: 1 };
  assert.deepEqual(await instalarNoOrca({ dir, raizPlugin, espera, ...nunca }), { ok: false, motivo: 'ocupado' });
  assert.deepEqual(await removerDoOrca({ dir, espera, ...nunca }), { ok: false, motivo: 'ocupado' });
  vez.soltar();
});

test('primeira vez: pede a aprovação, dá o comando e nunca aprova sozinho', async (t) => {
  const dir = temp(t);
  const o = orcaFalso({ update: erro('plugin_not_found'), install: erro('approval_required', { approvalFingerprint: 'ap1-abc_9' }) });
  const r = await instalarNoOrca({ dir, raizPlugin, plataforma: 'win32', ...o });
  const pasta = path.join(pastaOrca(dir), 'plugin');
  assert.deepEqual(r, { ok: false, motivo: 'aprovar', comando: `& '${o.exe}' plugin install '${pasta}' --approve ap1-abc_9` });
  assert.deepEqual(o.chamadas, [['plugin', 'update', 'local.hadouken', '--json'], ['plugin', 'install', pasta, '--json']]);
  assert.equal(registro(dir), null, 'sem a aprovação, não conta como instalado');
  assert.ok(fs.existsSync(path.join(pasta, 'orca-plugin.json')));

  // A pessoa aprovou por fora: a próxima vez só confirma.
  const depois = orcaFalso({ update: ok });
  assert.equal((await instalarNoOrca({ dir, raizPlugin, ...depois })).ok, true);
  assert.equal(registro(dir), versao);
});

test('aprovação com valor estranho não vira comando', async (t) => {
  const o = orcaFalso({ update: erro('approval_required', { approvalFingerprint: "x'; calc" }) });
  assert.deepEqual(await instalarNoOrca({ dir: temp(t), raizPlugin, ...o }), { ok: false, motivo: 'erro' });
});

test('comando de aprovar: aspas do caminho não escapam, no PowerShell e no POSIX', () => {
  const de = (plataforma) => comandoAprovar({ exe: "/a'b/orca", pasta: '/c $x `d', digital: 'ap1-z', plataforma });
  assert.equal(de('win32'), "& '/a''b/orca' plugin install '/c $x `d' --approve ap1-z");
  assert.equal(de('linux'), "'/a'\\''b/orca' plugin install '/c $x `d' --approve ap1-z");
});

test('Orca fechado, plugins desligados, versão recusada e resposta sem sentido', async (t) => {
  const dir = temp(t);
  for (const [code, motivo] of [['runtime_unavailable', 'orca-fechado'], ['plugin_system_disabled', 'plugins-desligados'], ['plugin_invalid', 'orca-recusou'], ['novo_codigo', 'erro'], ['constructor', 'erro']]) {
    assert.deepEqual(await instalarNoOrca({ dir, raizPlugin, ...orcaFalso({ update: erro(code) }) }), { ok: false, motivo }, code);
  }
  assert.equal((await instalarNoOrca({ dir, raizPlugin, ...orcaFalso({ update: [null, 'texto'] }) })).motivo, 'erro');
  assert.equal((await instalarNoOrca({ dir, raizPlugin, ...orcaFalso({ update: [Object.assign(new Error('x'), { killed: true }), ''] }) })).motivo, 'tempo');
  assert.deepEqual(await instalarNoOrca({ dir, raizPlugin, exe: null }), { ok: false, motivo: 'sem-orca' });
  assert.deepEqual(await instalarNoOrca({ dir: null, raizPlugin }), { ok: false, motivo: 'sem-pasta' });
});

test('atualizar em segundo plano: não instala em quem não tem', async (t) => {
  const o = orcaFalso({ update: erro('plugin_not_found') });
  assert.equal((await instalarNoOrca({ dir: temp(t), raizPlugin, soAtualizar: true, ...o })).motivo, 'nao-instalado');
  assert.equal(o.chamadas.length, 1);
});

test('remover: tira do Orca e apaga a pasta; com o Orca fechado, fica tudo', async (t) => {
  const dir = temp(t);
  await instalarNoOrca({ dir, raizPlugin, ...orcaFalso({ update: ok }) });
  assert.equal((await removerDoOrca({ dir, ...orcaFalso({ uninstall: erro('runtime_unavailable') }) })).motivo, 'orca-fechado');
  assert.equal(registro(dir), versao);
  assert.deepEqual(await removerDoOrca({ dir, ...orcaFalso({ uninstall: ok }) }), { ok: true, motivo: 'ok' });
  assert.equal(fs.existsSync(pastaOrca(dir)), false);
  assert.equal((await removerDoOrca({ dir, ...orcaFalso({ uninstall: erro('plugin_not_found') }) })).ok, true, 'já tinha saído');
});

test('remover sem achar o Orca: apaga o nosso e diz que não falou com ele', async (t) => {
  const dir = temp(t);
  await instalarNoOrca({ dir, raizPlugin, ...orcaFalso({ update: ok }) });
  assert.deepEqual(await removerDoOrca({ dir, exe: null }), { ok: true, motivo: 'sem-orca' });
  assert.equal(fs.existsSync(pastaOrca(dir)), false);
});

test('remover com a pasta presa: não rejeita, diz o motivo e a próxima vez termina', async (t) => {
  const dir = temp(t);
  await instalarNoOrca({ dir, raizPlugin, ...orcaFalso({ update: ok }) });
  t.mock.method(fs, 'rmSync', () => { throw Object.assign(new Error('presa'), { code: 'EPERM' }); }, { times: 1 });
  assert.deepEqual(await removerDoOrca({ dir, ...orcaFalso({ uninstall: ok }) }), { ok: false, motivo: 'pasta-presa' });
  assert.equal((await removerDoOrca({ dir, ...orcaFalso({ uninstall: erro('plugin_not_found') }) })).ok, true);
  assert.equal(fs.existsSync(pastaOrca(dir)), false);
});

test('cli: orca instalar | remover, com texto para a pessoa', async () => {
  const de = (r) => ({ instalarNoOrca: async () => r, removerDoOrca: async () => r });
  assert.deepEqual(await comandoOrca(['instalar'], de({ ok: true })), { texto: 'Hadouken instalado no Orca.\n', codigo: 0 });
  assert.deepEqual(await comandoOrca(['remover'], de({ ok: true })), { texto: 'Hadouken removido do Orca.\n', codigo: 0 });
  assert.match((await comandoOrca(['remover'], de({ ok: true, motivo: 'sem-orca' }))).texto, /^Orca não encontrado/);
  const pede = await comandoOrca(['instalar'], de({ ok: false, motivo: 'aprovar', comando: 'CMD' }));
  assert.equal(pede.codigo, 3);
  assert.match(pede.texto, /aprovação[\s\S]+\n\nCMD\n$/);
  assert.match((await comandoOrca(['remover'], de({ ok: false, motivo: 'orca-fechado' }))).texto, /^Não deu certo: o Orca está fechado/);
  for (const a of [[], ['outro'], undefined]) assert.match((await comandoOrca(a)).texto, /^uso:/);
});

// ------------------------------------------------------------- instalador
async function doInstalador(t, { argv = ['--sem-extras', '--sem-aprender'], achado = '/orca', resposta, quer = true, dir = temp(t) }) {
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
    deps: { acharOrcaNoPc: () => achado, instalarOrca: async () => { instalou += 1; return resposta; }, escrever: (x) => { escrito += x; } },
  });
  return { item: itens.find((i) => i.nome === 'painel no Orca'), perguntou: perguntas.some((q) => q.includes('Orca')), escrito, instalou, itens };
}

test('instalador: sem Orca não fala dele; com Orca pergunta; --sim deixa para a pessoa', async (t) => {
  const sem = await doInstalador(t, { achado: null });
  assert.deepEqual([sem.item, sem.perguntou, sem.itens.includes(null)], [undefined, false, false]);
  const nao = await doInstalador(t, { quer: false });
  assert.deepEqual([nao.item.estado, nao.instalou], ['pulado', 0]);
  const calado = await doInstalador(t, { argv: ['--sim', '--sem-extras', '--sem-aprender'] });
  assert.deepEqual([calado.item.estado, calado.perguntou, calado.instalou], ['pulado', false, 0]);
  const sim = await doInstalador(t, { resposta: { ok: false, motivo: 'aprovar', comando: 'CMD' } });
  assert.deepEqual([sim.item.estado, sim.perguntou], ['pulado', true]);
  assert.match(sim.escrito, /\nCMD\n/);
  assert.equal((await doInstalador(t, { resposta: { ok: false, motivo: 'orca-recusou' } })).item.estado, 'falhou');
});

test('instalador de novo: quem já tem só atualiza, sem pergunta', async (t) => {
  const dir = temp(t);
  await instalarNoOrca({ dir, raizPlugin, ...orcaFalso({ update: ok }) });
  assert.equal((await doInstalador(t, { dir })).item.estado, 'igual');
  fs.writeFileSync(arqInstalado(dir), JSON.stringify({ versao: '0.0.1', em: new Date().toISOString() }));
  const r = await doInstalador(t, { dir, argv: ['--sim', '--sem-extras', '--sem-aprender'], resposta: { ok: true } });
  assert.deepEqual([r.item.estado, r.perguntou], ['ok', false]);
});

// ------------------------------------------------------- início de sessão
test('início de sessão: só dentro do Orca, com o plugin lá e em versão velha, tenta atualizar', async (t) => {
  let registrado;
  const rodar = async ({ env = {}, instalado }) => {
    const dir = temp(t);
    if (instalado !== undefined) {
      fs.mkdirSync(pastaOrca(dir));
      fs.writeFileSync(arqInstalado(dir), JSON.stringify(instalado));
    }
    const limpo = { ...process.env };
    delete limpo.ORCA_PANE_KEY;
    // Sem LOCALAPPDATA nem PATH com o Orca, o filho para em 'sem-orca'; o que se vê é o disparo.
    const vigia = path.join(dir, 'vigia.cjs');
    fs.writeFileSync(vigia, `const cp = require('node:child_process'); cp.spawn = (e, a) => { require('node:fs').appendFileSync(${JSON.stringify(path.join(dir, 'disparos.txt'))}, a.slice(1).join(' ') + '\\n'); return { on() {}, unref() {} }; }; require('node:module').syncBuiltinESMExports();`);
    const r = spawnSync(process.execPath, ['--require', vigia, path.join(raizPlugin, 'src', 'hooks', 'session-start.js')], {
      input: JSON.stringify({ session_id: '11111111-2222-4333-8444-555555555555', source: 'startup', cwd: dir }), encoding: 'utf8',
      env: { ...limpo, HADOUKEN_HOME: dir, CLAUDE_CONFIG_DIR: dir, CLAUDE_PLUGIN_ROOT: raizPlugin, HADOUKEN_SEM_PAINEL: '1', ...env },
    });
    assert.equal(r.status, 0, r.stderr);
    if (instalado !== undefined) registrado = JSON.parse(fs.readFileSync(arqInstalado(dir), 'utf8'));
    const arq = path.join(dir, 'disparos.txt');
    return fs.existsSync(arq) && fs.readFileSync(arq, 'utf8').includes('orca atualizar');
  };
  const velho = { versao: '0.0.1', em: '2020-01-01T00:00:00.000Z' };
  const env = { ORCA_PANE_KEY: 'aba:1' };
  assert.equal(await rodar({ env, instalado: velho }), true);
  assert.equal(registrado.versao, '0.0.1');
  assert.ok(Date.now() - Date.parse(registrado.em) < 60_000, 'marcada antes do disparo: outra sessão não repete');
  assert.equal(await rodar({ instalado: velho }), false, 'fora do Orca');
  assert.equal(await rodar({ env }), false, 'nunca instalou');
  assert.equal(await rodar({ env, instalado: { ...velho, versao } }), false, 'já em dia');
  assert.equal(await rodar({ env, instalado: { ...velho, em: new Date().toISOString() } }), false, 'tentou há pouco');
});
