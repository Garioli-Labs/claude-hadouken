import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerPedidoLimites, lerPedidoConfig } from '../src/config/pedido.js';
import { executarPedidoConfig } from '../src/config/comando.js';
import { ITENS, ITEM } from '../src/config/tabela.js';
import * as msg from '../src/config/mensagens.js';

// /hadouken:config digitado e /hadouken:limites só com números (spec v0.7.0
// §3.2, R-C1 a R-C6). Gramáticas e executarPedidoConfig por chamada direta;
// o hook de hadouken:config por processo filho (mesmo arnês de
// test/limites.test.js).

const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const scriptConfig = path.join(repo, 'src', 'hooks', 'config.js');

const homes = [];
function novoHome() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk config ç '));
  homes.push(d);
  fs.mkdirSync(path.join(d, 'cfg'), { recursive: true });
  return d;
}
after(() => { for (const h of homes) fs.rmSync(h, { recursive: true, force: true }); });

const arquivoConfig = (home) => path.join(home, 'config.json');
const lerArquivo = (home) => JSON.parse(fs.readFileSync(arquivoConfig(home), 'utf8'));
const AGORA = Date.UTC(2026, 11, 18, 12, 0, 0);

function ambiente(home, extra = {}) {
  const env = {
    ...process.env, HADOUKEN_HOME: home, CLAUDE_PLUGIN_ROOT: repo, CLAUDE_CONFIG_DIR: path.join(home, 'cfg'),
    HADOUKEN_SEM_PAINEL: '1', CLAUDE_EFFORT: undefined, CLAUDE_CODE_SUBAGENT_MODEL: undefined, CLAUDE_CODE_ENTRYPOINT: 'cli', ...extra,
  };
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete env[k];
  assert.ok(env.HADOUKEN_HOME.startsWith(os.tmpdir()), `HADOUKEN_HOME fora do temporário: ${env.HADOUKEN_HOME}`);
  return env;
}

function rodar(script, entrada, home, extra = {}) {
  return spawnSync(process.execPath, [script], {
    input: JSON.stringify(entrada), env: ambiente(home, extra), encoding: 'utf8', timeout: 15_000,
  });
}

function saida(r) {
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  return JSON.parse(r.stdout);
}

const expansao = (nome, args, extra = {}) => ({
  session_id: 's1', hook_event_name: 'UserPromptExpansion', expansion_type: 'slash_command',
  command_name: `hadouken:${nome}`, command_args: args, command_source: 'plugin', prompt: `/hadouken:${nome} ${args}`, ...extra,
});

// --- Tarefa 2.1: gramáticas ------------------------------------------------

test('lerPedidoLimites: booleano → usar-config (T10)', () => {
  for (const pedido of ['guarda.ligada desliga', 'guarda.ligada liga', 'guarda.perguntar liga', 'protecoes.arquivos padrao', 'saude.ligado desliga']) {
    assert.deepEqual(lerPedidoLimites(pedido), { acao: 'usar-config' }, pedido);
  }
  assert.deepEqual(lerPedidoLimites('guarda.teto7d 80'), { acao: 'gravar', id: 'guarda.teto7d', valor: 80 });
  assert.deepEqual(lerPedidoLimites('guarda.ligada 1'), { acao: 'invalido' });
});

test('lerPedidoConfig: agentes e janela levam o resto cru à gramática deles (R-C3, RF2)', () => {
  assert.deepEqual(lerPedidoConfig('agentes'), { acao: 'agentes', args: '' });
  assert.deepEqual(lerPedidoConfig('agentes busca opus'), { acao: 'agentes', args: 'busca opus' });
  assert.deepEqual(lerPedidoConfig('AGENTES Busca OPUS'), { acao: 'agentes', args: 'Busca OPUS' });
  assert.deepEqual(lerPedidoConfig('  janela   seg-sex 9-21 '), { acao: 'janela', args: 'seg-sex 9-21 ' });
  assert.deepEqual(lerPedidoConfig('janela sáb 9-21'), { acao: 'janela', args: 'sáb 9-21' });
  assert.deepEqual(lerPedidoConfig('janela off'), { acao: 'janela', args: 'off' });
  // /hadouken:limites não conhece as duas formas.
  assert.deepEqual(lerPedidoLimites('agentes busca opus'), { acao: 'invalido' });
  assert.deepEqual(lerPedidoLimites('janela off'), { acao: 'invalido' });
  // Só a primeira palavra inteira conta.
  assert.deepEqual(lerPedidoConfig('agentesx busca'), { acao: 'invalido' });
  assert.deepEqual(lerPedidoConfig('guarda.teto5h agentes'), { acao: 'invalido' });
});

test('lerPedidoConfig: item de qualquer grupo', () => {
  assert.deepEqual(lerPedidoConfig('roteamento.negarN1 desliga'), { acao: 'gravar', id: 'roteamento.negarN1', valor: false });
  assert.deepEqual(lerPedidoConfig('guarda.teto5h 90'), { acao: 'gravar', id: 'guarda.teto5h', valor: 90 });
  assert.deepEqual(lerPedidoConfig('protecoes.arquivos padrao'), { acao: 'padrao', id: 'protecoes.arquivos' });
  assert.deepEqual(lerPedidoConfig('painel.animarLogo liga'), { acao: 'gravar', id: 'painel.animarLogo', valor: true });
  assert.deepEqual(lerPedidoConfig(''), { acao: 'mostrar' });
  assert.deepEqual(lerPedidoConfig('   '), { acao: 'mostrar' });
  assert.deepEqual(lerPedidoConfig('padrao'), { acao: 'padrao-tudo' });
});

test('lerPedidoConfig: aprendizado.ligado → usar-aprender (T15)', () => {
  for (const valor of ['desliga', 'liga', 'padrao']) {
    assert.deepEqual(lerPedidoConfig(`aprendizado.ligado ${valor}`), { acao: 'usar-aprender' }, valor);
  }
});

test('lerPedidoConfig: inválidos', () => {
  for (const ruim of [
    'guarda.teto5h 12345', 'guarda.teto5h', 'x y z', 'guarda.ligada talvez', '__proto__ 1', 'constructor 1',
    'guarda.teto5h -1', 'guarda.teto5h liga', 'guarda.ligada 1', 'guarda.teto5h\n90', 'aprendizado.ligado talvez',
  ]) assert.deepEqual(lerPedidoConfig(ruim), { acao: 'invalido' }, JSON.stringify(ruim));
  assert.deepEqual(lerPedidoConfig(undefined), { acao: 'invalido' });
});

// --- Tarefa 2.2: executarPedidoConfig --------------------------------------

test('executar limites: padrao-tudo não mexe em booleano (B7, M6)', async () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({ guarda: { ligada: false, teto5h: 70 } }));
  const texto = await executarPedidoConfig({ dir: home, comando: 'limites', args: 'padrao', agoraMs: AGORA });
  assert.equal(texto, msg.PADRAO_LIMITES);
  const depois = lerArquivo(home);
  assert.equal(depois.guarda.ligada, false);
  assert.equal(depois.guarda.teto5h, undefined);
});

test('executar config: padrao-tudo restaura tudo menos aprendizado.ligado', async () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({
    guarda: { ligada: false, teto5h: 70 }, roteamento: { negarN1: false }, aprendizado: { ligado: false },
  }));
  const texto = await executarPedidoConfig({ dir: home, comando: 'config', args: 'padrao', agoraMs: AGORA });
  assert.equal(texto, msg.CONFIG_PADRAO_TUDO);
  assert.deepEqual(lerArquivo(home), { aprendizado: { ligado: false } });
});

test('executar config: mostrar lista todo rótulo de ITENS', async () => {
  const home = novoHome();
  const texto = await executarPedidoConfig({ dir: home, comando: 'config', args: '', agoraMs: AGORA });
  for (const i of ITENS) assert.ok(texto.includes(i.id), i.id);
  assert.ok(texto.includes(ITEM['roteamento.negarN1'].rotulo));
});

test('executar config: mostrar mostra aprendizado.ligado pelo ligado.json', async () => {
  const home = novoHome();
  const linha = (t) => t.split('\n').find((l) => l.includes('aprendizado.ligado'));
  const sem = await executarPedidoConfig({ dir: home, comando: 'config', args: '', agoraMs: AGORA });
  assert.match(linha(sem), /desligada/);
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({ aprendizado: { ligado: false } }));
  fs.mkdirSync(path.join(home, 'otel'), { recursive: true });
  fs.writeFileSync(path.join(home, 'otel', 'ligado.json'), JSON.stringify({ v: 1, chaves: {}, criouEnv: false, em: new Date().toISOString() }));
  const com = await executarPedidoConfig({ dir: home, comando: 'config', args: '', agoraMs: AGORA });
  assert.match(linha(com), /ligada/);
  assert.ok(!/desligada/.test(linha(com)));
});

test('executar config: linha de aprendizado.ligado tem padrão "—" e aponta /hadouken:aprender (R-C5)', async () => {
  const home = novoHome();
  const texto = await executarPedidoConfig({ dir: home, comando: 'config', args: '', agoraMs: AGORA });
  const celulas = texto.split('\n').find((l) => l.includes('aprendizado.ligado')).split(/(?<!\\)\|/).map((c) => c.trim());
  // | item | descrição | atual | padrão | faixa | aprendizado |; a barra da descrição vai escapada.
  assert.equal(celulas.length, 8);
  assert.equal(celulas[1], 'aprendizado.ligado');
  assert.match(celulas[2], /\/hadouken:aprender ligar\\\|desligar/);
  assert.equal(celulas[3], 'desligada');
  assert.equal(celulas[4], '—');
});

test('executar config: padrao com ligado.json deixa ligado.json e aprendizado.ligado intactos', async () => {
  const home = novoHome();
  fs.mkdirSync(path.join(home, 'otel'), { recursive: true });
  const ligado = path.join(home, 'otel', 'ligado.json');
  const conteudo = JSON.stringify({ v: 1, chaves: {}, criouEnv: false, em: new Date().toISOString() });
  fs.writeFileSync(ligado, conteudo);
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({ guarda: { teto5h: 70 }, aprendizado: { ligado: false } }));
  await executarPedidoConfig({ dir: home, comando: 'config', args: 'padrao', agoraMs: AGORA });
  assert.equal(fs.readFileSync(ligado, 'utf8'), conteudo);
  assert.equal(lerArquivo(home).aprendizado.ligado, false);
  assert.equal(lerArquivo(home).guarda, undefined);
  const tabela = await executarPedidoConfig({ dir: home, comando: 'config', args: '', agoraMs: AGORA });
  assert.match(tabela.split('\n').find((l) => l.includes('aprendizado.ligado')), /\| ligada \|/);
});

test('executar limites: mostrar só inteiros', async () => {
  const home = novoHome();
  const texto = await executarPedidoConfig({ dir: home, comando: 'limites', args: '', agoraMs: AGORA });
  // O id inteiro, não prefixo: 'saude.tetoHooks' é prefixo do inteiro 'saude.tetoHooks.ms'.
  for (const i of ITENS.filter((x) => x.tipo === 'booleano')) {
    assert.ok(!new RegExp(`(?<![\\w.])${i.id.replaceAll('.', '\\.')}(?![\\w.])`).test(texto), i.id);
  }
  assert.ok(texto.includes('guarda.teto5h'));
});

test('executar: argumento nunca volta no texto', async () => {
  const home = novoHome();
  for (const comando of ['config', 'limites']) {
    const texto = await executarPedidoConfig({ dir: home, comando, args: 'guarda.teto5h 99999 SEGREDO', agoraMs: AGORA });
    assert.ok(!texto.includes('SEGREDO'));
    assert.ok(!fs.existsSync(arquivoConfig(home)));
  }
  const texto = await executarPedidoConfig({ dir: home, comando: 'config', args: 'SEGREDO 1', agoraMs: AGORA });
  assert.ok(!texto.includes('SEGREDO'));
});

test('executar: pedidos que redirecionam', async () => {
  const home = novoHome();
  assert.equal(await executarPedidoConfig({ dir: home, comando: 'limites', args: 'guarda.ligada desliga', agoraMs: AGORA }), msg.USAR_CONFIG);
  assert.equal(await executarPedidoConfig({ dir: home, comando: 'config', args: 'aprendizado.ligado desliga', agoraMs: AGORA }), msg.USAR_APRENDER);
  assert.equal(await executarPedidoConfig({ dir: home, comando: 'config', args: 'guarda.teto5h 12345', agoraMs: AGORA }), msg.CONFIG_INVALIDO);
  assert.equal(await executarPedidoConfig({ dir: home, comando: 'limites', args: 'guarda.teto5h 12345', agoraMs: AGORA }), msg.INVALIDO);
  assert.ok(!fs.existsSync(arquivoConfig(home)));
});

test('executar config: item booleano grava e inteiro grava (mesmo fluxo do limites)', async () => {
  const home = novoHome();
  const t1 = await executarPedidoConfig({ dir: home, comando: 'config', args: 'protecoes.arquivos desliga', agoraMs: AGORA });
  assert.match(t1, /agora é/);
  assert.equal(lerArquivo(home).protecoes.arquivos, false);
  await executarPedidoConfig({ dir: home, comando: 'config', args: 'guarda.teto5h 90', agoraMs: AGORA });
  assert.equal(lerArquivo(home).guarda.teto5h, 90);
  const t3 = await executarPedidoConfig({ dir: home, comando: 'limites', args: 'guarda.teto5h padrao', agoraMs: AGORA });
  assert.match(t3, /voltou ao padrão/);
  assert.equal(lerArquivo(home).guarda?.teto5h, undefined);
});

// --- Tarefa 2.3: hook de hadouken:config; limites delega -------------------

test('config: sem argumento mostra a tabela de todos os itens', () => {
  const home = novoHome();
  const s = saida(rodar(scriptConfig, expansao('config', ''), home));
  assert.equal(s.decision, 'block');
  for (const id of ['roteamento.negarN1', 'guarda.teto5h', 'aprendizado.ligado']) assert.ok(s.reason.includes(id), id);
  assert.ok(s.reason.includes(ITEM['roteamento.negarN1'].rotulo));
  assert.match(s.reason.split('\n').find((l) => l.includes('aprendizado.ligado')), /desligada/);
});

test('config: protecoes.arquivos desliga grava', () => {
  const home = novoHome();
  const s = saida(rodar(scriptConfig, expansao('config', 'protecoes.arquivos desliga'), home));
  assert.equal(s.decision, 'block');
  assert.equal(lerArquivo(home).protecoes.arquivos, false);
});

test('config: aprendizado.ligado desliga → USAR_APRENDER, arquivo intacto (T15)', () => {
  const home = novoHome();
  const s = saida(rodar(scriptConfig, expansao('config', 'aprendizado.ligado desliga'), home));
  assert.equal(s.reason, msg.USAR_APRENDER);
  assert.ok(!fs.existsSync(arquivoConfig(home)));
});

test('config: CLAUDE_CODE_ENTRYPOINT=sdk-cli → CONFIG_RECUSADO_ENTRYPOINT (T2); origem ≠ plugin → CONFIG_RECUSADO_ORIGEM', () => {
  const home = novoHome();
  const a = saida(rodar(scriptConfig, expansao('config', 'guarda.teto5h 80'), home, { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }));
  assert.equal(a.decision, 'block');
  assert.equal(a.reason, msg.CONFIG_RECUSADO_ENTRYPOINT);
  const b = saida(rodar(scriptConfig, expansao('config', 'guarda.teto5h 80', { command_source: 'skill_tool' }), home));
  assert.equal(b.reason, msg.CONFIG_RECUSADO_ORIGEM);
  const c = saida(rodar(scriptConfig, expansao('config', 'guarda.teto5h 80', { expansion_type: 'mcp_prompt' }), home));
  assert.equal(c.reason, msg.CONFIG_RECUSADO_ORIGEM);
  assert.ok(!fs.existsSync(arquivoConfig(home)));
});

test('config: argumento inválido nunca volta no texto; outro comando: silêncio', () => {
  const home = novoHome();
  const r = rodar(scriptConfig, expansao('config', '<script>alert(1)</script>'), home);
  const s = saida(r);
  assert.equal(s.reason, msg.CONFIG_INVALIDO);
  assert.ok(!r.stdout.includes('<script>'));
  const outro = rodar(scriptConfig, expansao('config', '', { command_name: 'hadouken:liberar' }), home);
  assert.equal(outro.status, 0);
  assert.equal(outro.stdout, '');
});

const scriptLimites = path.join(repo, 'src', 'hooks', 'limites.js');

test('limites: guarda.ligada desliga → USAR_CONFIG, arquivo intacto (T10)', () => {
  const home = novoHome();
  const s = saida(rodar(scriptLimites, expansao('limites', 'guarda.ligada desliga'), home));
  assert.equal(s.reason, msg.USAR_CONFIG);
  assert.ok(!fs.existsSync(arquivoConfig(home)));
});

test('limites: padrao → PADRAO_LIMITES', () => {
  const home = novoHome();
  const s = saida(rodar(scriptLimites, expansao('limites', 'padrao'), home));
  assert.equal(s.reason, msg.PADRAO_LIMITES);
});

test('skill e hooks.json de hadouken:config', () => {
  const skill = fs.readFileSync(path.join(repo, 'skills', 'config', 'SKILL.md'), 'utf8');
  assert.match(skill, /^---\nname: config\n/);
  assert.match(skill, /\ndisable-model-invocation: true\n/);
  assert.ok(skill.includes('/hadouken:config [item valor | item padrao | padrao | agentes … | janela …]'));
  const hooks = JSON.parse(fs.readFileSync(path.join(repo, 'hooks', 'hooks.json'), 'utf8'));
  const m = hooks.hooks.UserPromptExpansion.find((h) => h.matcher === 'hadouken:config');
  assert.deepEqual(m.hooks, [{ type: 'command', command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/src/hooks/config.js'], timeout: 10 }]);
});
