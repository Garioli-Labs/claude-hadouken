import './em-portugues.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerPedidoLimites, lerPedidoConfig } from '../src/config/pedido.js';
import { executarPedidoConfig } from '../src/config/comando.js';
import { lerEventos as lerEventosGuarda } from '../src/guarda/registros.js';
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
  const texto = await executarPedidoConfig({ dir: home, comando: 'limites', args: 'padrao', agoraMs: AGORA, superficie: 'terminal' });
  assert.equal(texto, msg.PADRAO_LIMITES());
  const depois = lerArquivo(home);
  assert.equal(depois.guarda.ligada, false);
  assert.equal(depois.guarda.teto5h, undefined);
});

test('executar config: padrao-tudo restaura tudo menos aprendizado.ligado', async () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({
    guarda: { ligada: false, teto5h: 70 }, roteamento: { negarN1: false }, aprendizado: { ligado: false },
  }));
  const texto = await executarPedidoConfig({ dir: home, comando: 'config', args: 'padrao', agoraMs: AGORA, superficie: 'terminal' });
  assert.equal(texto, msg.CONFIG_PADRAO_TUDO());
  assert.deepEqual(lerArquivo(home), { aprendizado: { ligado: false } });
});

test('executar config: mostrar lista todo rótulo de ITENS', async () => {
  const home = novoHome();
  const texto = await executarPedidoConfig({ dir: home, comando: 'config', args: '', agoraMs: AGORA, superficie: 'terminal' });
  for (const i of ITENS) assert.ok(texto.includes(i.id), i.id);
  assert.ok(texto.includes(ITEM['roteamento.negarN1'].rotulo));
});

test('executar config: mostrar mostra aprendizado.ligado pelo ligado.json', async () => {
  const home = novoHome();
  const linha = (t) => t.split('\n').find((l) => l.includes('aprendizado.ligado'));
  const sem = await executarPedidoConfig({ dir: home, comando: 'config', args: '', agoraMs: AGORA, superficie: 'terminal' });
  assert.match(linha(sem), /desligada/);
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({ aprendizado: { ligado: false } }));
  fs.mkdirSync(path.join(home, 'otel'), { recursive: true });
  fs.writeFileSync(path.join(home, 'otel', 'ligado.json'), JSON.stringify({ v: 1, chaves: {}, criouEnv: false, em: new Date().toISOString() }));
  const com = await executarPedidoConfig({ dir: home, comando: 'config', args: '', agoraMs: AGORA, superficie: 'terminal' });
  assert.match(linha(com), /ligada/);
  assert.ok(!/desligada/.test(linha(com)));
});

test('executar config: linha de aprendizado.ligado tem padrão "—" e aponta /hadouken:aprender (R-C5)', async () => {
  const home = novoHome();
  const texto = await executarPedidoConfig({ dir: home, comando: 'config', args: '', agoraMs: AGORA, superficie: 'terminal' });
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
  await executarPedidoConfig({ dir: home, comando: 'config', args: 'padrao', agoraMs: AGORA, superficie: 'terminal' });
  assert.equal(fs.readFileSync(ligado, 'utf8'), conteudo);
  assert.equal(lerArquivo(home).aprendizado.ligado, false);
  assert.equal(lerArquivo(home).guarda, undefined);
  const tabela = await executarPedidoConfig({ dir: home, comando: 'config', args: '', agoraMs: AGORA, superficie: 'terminal' });
  assert.match(tabela.split('\n').find((l) => l.includes('aprendizado.ligado')), /\| ligada \|/);
});

test('executar limites: mostrar só inteiros', async () => {
  const home = novoHome();
  const texto = await executarPedidoConfig({ dir: home, comando: 'limites', args: '', agoraMs: AGORA, superficie: 'terminal' });
  // O id inteiro, não prefixo: 'saude.tetoHooks' é prefixo do inteiro 'saude.tetoHooks.ms'.
  for (const i of ITENS.filter((x) => x.tipo === 'booleano')) {
    assert.ok(!new RegExp(`(?<![\\w.])${i.id.replaceAll('.', '\\.')}(?![\\w.])`).test(texto), i.id);
  }
  assert.ok(texto.includes('guarda.teto5h'));
});

test('executar: argumento nunca volta no texto', async () => {
  const home = novoHome();
  for (const comando of ['config', 'limites']) {
    const texto = await executarPedidoConfig({ dir: home, comando, args: 'guarda.teto5h 99999 SEGREDO', agoraMs: AGORA, superficie: 'terminal' });
    assert.ok(!texto.includes('SEGREDO'));
    assert.ok(!fs.existsSync(arquivoConfig(home)));
  }
  const texto = await executarPedidoConfig({ dir: home, comando: 'config', args: 'SEGREDO 1', agoraMs: AGORA, superficie: 'terminal' });
  assert.ok(!texto.includes('SEGREDO'));
});

test('executar: pedidos que redirecionam', async () => {
  const home = novoHome();
  assert.equal(await executarPedidoConfig({ dir: home, comando: 'limites', args: 'guarda.ligada desliga', agoraMs: AGORA, superficie: 'terminal' }), msg.USAR_CONFIG());
  assert.equal(await executarPedidoConfig({ dir: home, comando: 'config', args: 'aprendizado.ligado desliga', agoraMs: AGORA, superficie: 'terminal' }), msg.USAR_APRENDER());
  assert.equal(await executarPedidoConfig({ dir: home, comando: 'config', args: 'guarda.teto5h 12345', agoraMs: AGORA, superficie: 'terminal' }), msg.CONFIG_INVALIDO());
  assert.equal(await executarPedidoConfig({ dir: home, comando: 'limites', args: 'guarda.teto5h 12345', agoraMs: AGORA, superficie: 'terminal' }), msg.INVALIDO());
  assert.ok(!fs.existsSync(arquivoConfig(home)));
});

test('executar config: item booleano grava e inteiro grava (mesmo fluxo do limites)', async () => {
  const home = novoHome();
  const t1 = await executarPedidoConfig({ dir: home, comando: 'config', args: 'protecoes.arquivos desliga', agoraMs: AGORA, superficie: 'terminal' });
  assert.match(t1, /agora é/);
  assert.equal(lerArquivo(home).protecoes.arquivos, false);
  await executarPedidoConfig({ dir: home, comando: 'config', args: 'guarda.teto5h 90', agoraMs: AGORA, superficie: 'terminal' });
  assert.equal(lerArquivo(home).guarda.teto5h, 90);
  const t3 = await executarPedidoConfig({ dir: home, comando: 'limites', args: 'guarda.teto5h padrao', agoraMs: AGORA, superficie: 'terminal' });
  assert.match(t3, /voltou ao padrão/);
  assert.equal(lerArquivo(home).guarda?.teto5h, undefined);
});

// --- Tarefa 6.2: portão de afrouxar por superfície (R-P7, A6) ---------------

test('afrouxaOperacao: item, padrao, desfazer, agente, subida, janela, aprendizado e modo', async () => {
  const { afrouxaOperacao, SUPERFICIES_AFROUXAR } = await import('../src/config/comando.js');
  assert.deepEqual([...SUPERFICIES_AFROUXAR], ['terminal', 'desktop', 'vscode']);
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({ guarda: { teto5h: 80 }, agentes: { busca: { model: 'opus', effort: 'xhigh' } } }));
  const op = (o) => afrouxaOperacao(home, o);
  assert.equal(await op({ tipo: 'gravar', mudancas: { 'guarda.teto5h': 95 } }), true);
  assert.equal(await op({ tipo: 'gravar', mudancas: { 'guarda.teto5h': 70 } }), false);
  assert.equal(await op({ tipo: 'padrao', ids: ['guarda.teto5h'] }), true);
  assert.equal(await op({ tipo: 'padrao', ids: ['barra.ctx.amarelo'] }), false);
  assert.equal(await op({ tipo: 'desfazer', token: { antes: { 'guarda.ligada': false, 'guarda.teto5h': 100 } } }), true);
  assert.equal(await op({ tipo: 'desfazer', token: { antes: { 'guarda.teto5h': 50 } } }), false);
  assert.equal(await op({ tipo: 'desfazer', token: { antes: { 'guarda.teto5h': null } } }), true);
  assert.equal(await op({ tipo: 'agente', nome: 'busca', valor: { model: 'opus' } }), false);
  assert.equal(await op({ tipo: 'agente', nome: 'busca', valor: null }), false);
  assert.equal(await op({ tipo: 'agente', nome: 'varredor', valor: { model: 'opus' } }), true);
  assert.equal(await op({ tipo: 'subida-remover' }), false);
  assert.equal(await op({ tipo: 'janela', remover: false }), true);
  assert.equal(await op({ tipo: 'janela', remover: true }), true);
  assert.equal(await op({ tipo: 'aprendizado' }), true);
  assert.equal(await op({ tipo: 'modo' }), false);
  assert.equal(await op({ tipo: 'desconhecida' }), true);
});

test('executar: afrouxar fora de terminal, desktop e vscode recusa sem gravar; apertar grava (R-P7)', async () => {
  for (const superficie of ['mobile', 'xpto', undefined, '', null, 'Terminal']) {
    const home = novoHome();
    fs.writeFileSync(arquivoConfig(home), JSON.stringify({ guarda: { teto5h: 80 } }));
    const antes = fs.readFileSync(arquivoConfig(home), 'utf8');
    const rodarAqui = (comando, args) => executarPedidoConfig({ dir: home, comando, args, agoraMs: AGORA, superficie });
    for (const [comando, args] of [
      ['config', 'guarda.teto5h 95'], ['limites', 'guarda.teto7d 100'], ['config', 'guarda.teto5h padrao'], ['config', 'padrao'],
      ['config', 'protecoes.arquivos desliga'], ['config', 'agentes varredor opus'], ['config', 'janela seg-sex 9-21'],
    ]) {
      assert.equal(await rodarAqui(comando, args), msg.RECUSADO_SUPERFICIE(), `${superficie} ${comando} ${args}`);
    }
    assert.equal(fs.readFileSync(arquivoConfig(home), 'utf8'), antes, String(superficie));
    assert.deepEqual(fs.readdirSync(home).filter((n) => n.startsWith('config.json.bak-')), []);
    assert.match(await rodarAqui('limites', 'guarda.teto5h 70'), /agora é/, `${superficie} aperta`);
    assert.equal(lerArquivo(home).guarda.teto5h, 70);
    assert.equal(await rodarAqui('config', 'janela off'), msg.RECUSADO_SUPERFICIE(), `${superficie} janela off afrouxa (§3.4)`);
    assert.match(await rodarAqui('config', 'agentes busca padrao'), /padrão/);
    assert.match(await rodarAqui('config', 'agentes'), /Paleta efetiva/);
    assert.match(await rodarAqui('config', ''), /configuração atual/);
  }
});

test('executar: terminal, desktop e vscode afrouxam (item, agente forte, janela)', async () => {
  for (const superficie of ['terminal', 'desktop', 'vscode']) {
    const home = novoHome();
    fs.writeFileSync(arquivoConfig(home), JSON.stringify({ guarda: { teto5h: 80 } }));
    const rodarAqui = (args) => executarPedidoConfig({ dir: home, comando: 'config', args, agoraMs: AGORA, superficie });
    assert.match(await rodarAqui('guarda.teto5h 95'), /agora é/, superficie);
    assert.match(await rodarAqui('agentes varredor opus xhigh'), /varredor: haiku·medium → opus·xhigh/, superficie);
    assert.match(await rodarAqui('janela seg-sex 9-21'), /janela/, superficie);
    assert.equal(lerArquivo(home).guarda.teto5h, 95);
    assert.equal(lerArquivo(home).agentes.varredor.model, 'opus');
  }
});

test('executar em mobile: agente que só aperta passa (opus·xhigh → opus, desligar, rebaixar)', async () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({ agentes: { busca: { model: 'opus', effort: 'xhigh' }, varredor: { model: 'opus' } } }));
  const rodarAqui = (args) => executarPedidoConfig({ dir: home, comando: 'config', args, agoraMs: AGORA, superficie: 'mobile' });
  assert.match(await rodarAqui('agentes busca opus low'), /busca: haiku·low → opus·low/);
  assert.match(await rodarAqui('agentes varredor off'), /desligado/);
  assert.equal(await rodarAqui('agentes varredor on'), msg.RECUSADO_SUPERFICIE());
  assert.match(await rodarAqui('agentes busca haiku'), /busca/);
});

test('executar em mobile (bridge): busca opus → fable recusa; janela off recusa; no terminal grava (A6, §3.4)', async () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({ agentes: { busca: { model: 'opus' } } }));
  const em = (superficie, args) => executarPedidoConfig({ dir: home, comando: 'config', args, agoraMs: AGORA, superficie });
  assert.equal(await em('mobile', 'agentes busca fable'), msg.RECUSADO_SUPERFICIE());
  assert.equal(lerArquivo(home).agentes.busca.model, 'opus');
  assert.match(await em('terminal', 'janela seg-sex 9-21'), /janela/);
  assert.equal(await em('mobile', 'janela off'), msg.RECUSADO_SUPERFICIE());
  assert.ok(lerArquivo(home).janela);
  assert.match(await em('terminal', 'janela off'), /janela removida|sem janela/i);
  assert.match(await em('terminal', 'agentes busca fable'), /busca/);
  assert.equal(lerArquivo(home).agentes.busca.model, 'fable');
});

test('executar em mobile: religar agente desligado (on, padrao) recusa; no terminal grava (auditoria v0.7.0, achado 2)', async () => {
  const home = novoHome();
  const em = (superficie, args) => executarPedidoConfig({ dir: home, comando: 'config', args, agoraMs: AGORA, superficie });
  assert.match(await em('terminal', 'agentes auditor off'), /desligado/);
  assert.equal(await em('mobile', 'agentes auditor on'), msg.RECUSADO_SUPERFICIE());
  assert.equal(await em('mobile', 'agentes auditor padrao'), msg.RECUSADO_SUPERFICIE());
  assert.deepEqual(lerArquivo(home).agentes, { auditor: { ativo: false } });
  assert.match(await em('terminal', 'agentes auditor on'), /auditor/);
  assert.ok(!('agentes' in lerArquivo(home)));
});

test('RECUSADO_SUPERFICIE: texto fixo sem eco', () => {
  assert.equal(msg.RECUSADO_SUPERFICIE(), 'hadouken: nada mudado. Afrouxar só vale no terminal, no Desktop ou no VS Code; daqui só dá para apertar.');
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
  assert.equal(s.reason, msg.USAR_APRENDER());
  assert.ok(!fs.existsSync(arquivoConfig(home)));
});

test('config: CLAUDE_CODE_ENTRYPOINT=sdk-cli → CONFIG_RECUSADO_ENTRYPOINT (T2); origem ≠ plugin → CONFIG_RECUSADO_ORIGEM', () => {
  const home = novoHome();
  const a = saida(rodar(scriptConfig, expansao('config', 'guarda.teto5h 80'), home, { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }));
  assert.equal(a.decision, 'block');
  assert.equal(a.reason, msg.CONFIG_RECUSADO_ENTRYPOINT());
  const b = saida(rodar(scriptConfig, expansao('config', 'guarda.teto5h 80', { command_source: 'skill_tool' }), home));
  assert.equal(b.reason, msg.CONFIG_RECUSADO_ORIGEM());
  const c = saida(rodar(scriptConfig, expansao('config', 'guarda.teto5h 80', { expansion_type: 'mcp_prompt' }), home));
  assert.equal(c.reason, msg.CONFIG_RECUSADO_ORIGEM());
  assert.ok(!fs.existsSync(arquivoConfig(home)));
});

test('config: argumento inválido nunca volta no texto; outro comando: silêncio', () => {
  const home = novoHome();
  const r = rodar(scriptConfig, expansao('config', '<script>alert(1)</script>'), home);
  const s = saida(r);
  assert.equal(s.reason, msg.CONFIG_INVALIDO());
  assert.ok(!r.stdout.includes('<script>'));
  const outro = rodar(scriptConfig, expansao('config', '', { command_name: 'hadouken:liberar' }), home);
  assert.equal(outro.status, 0);
  assert.equal(outro.stdout, '');
});

const scriptLimites = path.join(repo, 'src', 'hooks', 'limites.js');

test('limites: guarda.ligada desliga → USAR_CONFIG, arquivo intacto (T10)', () => {
  const home = novoHome();
  const s = saida(rodar(scriptLimites, expansao('limites', 'guarda.ligada desliga'), home));
  assert.equal(s.reason, msg.USAR_CONFIG());
  assert.ok(!fs.existsSync(arquivoConfig(home)));
});

test('limites: padrao → PADRAO_LIMITES', () => {
  const home = novoHome();
  const s = saida(rodar(scriptLimites, expansao('limites', 'padrao'), home));
  assert.equal(s.reason, msg.PADRAO_LIMITES());
});

test('skill e hooks.json de hadouken:config', () => {
  const skill = fs.readFileSync(path.join(repo, 'skills', 'config', 'SKILL.md'), 'utf8');
  assert.match(skill, /^---\nname: config\n/);
  assert.match(skill, /\ndisable-model-invocation: true\n/);
  assert.ok(skill.includes('/hadouken:config [item valor | item padrao | padrao | agentes … | janela … | projeto … | modelos …]'));
  const hooks = JSON.parse(fs.readFileSync(path.join(repo, 'hooks', 'hooks.json'), 'utf8'));
  const m = hooks.hooks.UserPromptExpansion.find((h) => h.matcher === 'hadouken:config');
  assert.deepEqual(m.hooks, [{ type: 'command', command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/src/hooks/config.js'], timeout: 10 }]);
});

// --- Mutação (fim da v0.7.0): linhas alteradas que nenhum teste pegava -------

test('lerPedidoConfig: só texto de verdade vira agentes ou janela; objeto com toString não (pedido.js:59)', () => {
  assert.deepEqual(lerPedidoConfig({ toString: () => 'agentes busca opus' }), { acao: 'invalido' });
  assert.deepEqual(lerPedidoConfig(['agentes']), { acao: 'invalido' });
});

test('config: command_args que não é texto vale como vazio e mostra a tabela (hooks/config.js:23)', () => {
  const home = novoHome();
  const vazio = saida(rodar(scriptConfig, expansao('config', ''), home));
  const numero = saida(rodar(scriptConfig, expansao('config', 5), home));
  assert.equal(numero.reason, vazio.reason);
  assert.notEqual(numero.reason, msg.CONFIG_INVALIDO());
});

// Outro gravador com a trava de config.json.lock (recente: mtime == agoraMs).
function segurarTrava(home) {
  const trava = path.join(home, 'config.json.lock');
  fs.writeFileSync(trava, '');
  fs.utimesSync(trava, AGORA / 1000, AGORA / 1000);
}
const executarEm = (home, args, extra = {}) => executarPedidoConfig({ dir: home, comando: 'config', args, agoraMs: AGORA, superficie: 'terminal', ...extra });

test('afrouxaOperacao: forma inválida ou falha afrouxa, na dúvida recusa (comando.js:35-36)', async () => {
  const { afrouxaOperacao } = await import('../src/config/comando.js');
  const home = novoHome();
  assert.equal(await afrouxaOperacao(home, { tipo: 'desfazer' }), true);
  assert.equal(await afrouxaOperacao(home, { tipo: 'padrao', ids: ['item.que.nao.existe'] }), true);
  assert.equal(await afrouxaOperacao(home, null), true);
});

test('executar: args que não é texto vale como vazio (comando.js:145)', async () => {
  const home = novoHome();
  for (const [comando, esperado] of [['config', /configuração atual/], ['limites', /limites atuais/]]) {
    for (const args of [undefined, null, 5]) {
      assert.match(await executarPedidoConfig({ dir: home, comando, args, agoraMs: AGORA, superficie: 'terminal' }), esperado, `${comando} ${args}`);
    }
  }
});

test('executar: a tabela do limites não leva agentes nem janela; a do config leva, com linha em branco antes da janela (comando.js:86, 154)', async () => {
  const home = novoHome();
  const limites = await executarPedidoConfig({ dir: home, comando: 'limites', args: '', agoraMs: AGORA, superficie: 'terminal' });
  assert.doesNotMatch(limites, /Paleta efetiva|Janela:/);
  assert.match(limites, /\|\n\nUse \/hadouken:limites para ver a tabela/);
  const config = await executarEm(home, '');
  assert.match(config, /\n\nJanela: sem janela, ritmo em 168 h\.\n\nUse \/hadouken:config /);
});

test('executar config: janela inválida no config.json aparece na tabela e no mostrar (comando.js:85)', async () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({ janela: 5 }));
  assert.match(await executarEm(home, ''), /\nJanela: janela inválida; usando 168 h\.\n/);
  assert.equal(await executarEm(home, 'janela'), 'hadouken: janela inválida; usando 168 h.');
});

test('executar: só o item pedido volta ao padrão; o resto fica (comando.js:158)', async () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({ guarda: { teto5h: 80 }, protecoes: { arquivos: false } }));
  assert.equal(await executarEm(home, 'protecoes.arquivos padrao'), msg.padrao(ITEM['protecoes.arquivos']));
  assert.equal(lerArquivo(home).guarda.teto5h, 80);
  assert.ok(!lerArquivo(home).protecoes || lerArquivo(home).protecoes.arquivos !== false);
});

test('executar em mobile: padrao que só aperta grava; o que afrouxa recusa (comando.js:159)', async () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({ protecoes: { arquivos: false } }));
  assert.equal(await executarEm(home, 'protecoes.arquivos padrao', { superficie: 'mobile' }), msg.padrao(ITEM['protecoes.arquivos']));
  assert.ok(!lerArquivo(home).protecoes || lerArquivo(home).protecoes.arquivos !== false);
});

test('executar: gravação recusada pela validação, pela trava e por falha respondem cada uma o seu texto (comando.js:164-166)', async () => {
  // invalido: o par amarelo < vermelho (estrito) com o mesmo valor nos dois.
  const home = novoHome();
  const r = await executarEm(home, `barra.ctx.amarelo ${ITEM['barra.ctx.vermelho'].padrao}`);
  assert.match(r, /^hadouken: nada mudado\. .*precisa ser maior que/);
  assert.ok(!fs.existsSync(arquivoConfig(home)));
  // mudou: outro gravador segura a trava.
  const ocupado = novoHome();
  segurarTrava(ocupado);
  assert.equal(await executarEm(ocupado, 'guarda.teto5h 90'), msg.MUDOU());
  assert.equal(await executarEm(ocupado, 'guarda.teto5h padrao'), msg.MUDOU());
  // erro: config.json que não abre nunca é sobrescrito.
  const quebrado = novoHome();
  fs.writeFileSync(arquivoConfig(quebrado), '{ não é json');
  assert.equal(await executarEm(quebrado, 'guarda.teto5h 90'), msg.NAO_GRAVADO());
  assert.equal(fs.readFileSync(arquivoConfig(quebrado), 'utf8'), '{ não é json');
});

test('executar: agentes e janela com a trava ocupada → MUDOU; config.json ilegível → texto de não gravado (comando.js:109-127)', async () => {
  const ocupado = novoHome();
  segurarTrava(ocupado);
  assert.equal(await executarEm(ocupado, 'agentes varredor opus'), msg.MUDOU());
  assert.equal(await executarEm(ocupado, 'janela seg-sex 9-21'), msg.MUDOU());
  const quebrado = novoHome();
  fs.writeFileSync(arquivoConfig(quebrado), '{ não é json');
  assert.equal(await executarEm(quebrado, 'agentes varredor opus'), msg.AGENTES_NAO_GRAVADO());
  assert.equal(await executarEm(quebrado, 'janela seg-sex 9-21'), msg.JANELA_NAO_GRAVADA());
  assert.equal(fs.readFileSync(arquivoConfig(quebrado), 'utf8'), '{ não é json');
});

test('executar: afrouxar sem aperto do aprendizado não leva o aviso de aperto desfeito (comando.js:172)', async () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify({ guarda: { teto5h: 80 } }));
  const r = await executarEm(home, 'guarda.teto5h 95');
  assert.equal(r, msg.gravado(ITEM['guarda.teto5h'], 95, false));
  assert.ok(!r.includes(msg.AFROUXADO()));
});

test('limites: command_args que não é texto vale como vazio e mostra a tabela (hooks/limites.js:25)', () => {
  const home = novoHome();
  const vazio = saida(rodar(scriptLimites, expansao('limites', ''), home));
  const numero = saida(rodar(scriptLimites, expansao('limites', 5), home));
  assert.equal(numero.reason, vazio.reason);
  assert.match(numero.reason, /limites atuais/);
});

test('mensagens: textos fixos e a forma da tabela, linha a linha (mensagens.js:17-20, 53-64)', async () => {
  assert.equal(msg.USAR_CONFIG(), 'hadouken: nada mudado. Liga e desliga: use /hadouken:config <item> liga|desliga.');
  assert.equal(msg.USAR_APRENDER(), 'hadouken: nada mudado. Para o aprendizado, use /hadouken:aprender ligar|desligar.');
  assert.equal(msg.PADRAO_LIMITES(), 'hadouken: limites voltaram ao padrão; para voltar também guarda e proteções: /hadouken:config padrao');
  assert.match(msg.PROJETO_SEM_PASTA(), /na sessão, no computador/);
  assert.equal(msg.CONFIG_PADRAO_TUDO(), 'hadouken: tudo voltou ao padrão, menos o aprendizado (/hadouken:aprender) e o que você desligou só num projeto (/hadouken:config projeto).');
  const { lerConfiguracao } = await import('../src/config/ler.js');
  const itens = lerConfiguracao(novoHome()).itens.filter((i) => i.id === 'guarda.teto5h');
  const item = ITEM['guarda.teto5h'];
  const limites = msg.tabela(itens, []).split('\n');
  assert.equal(limites[0], 'hadouken: limites atuais.');
  assert.equal(limites[1], '');
  assert.equal(limites[2], '| item | atual | padrão | faixa | aprendizado |');
  assert.equal(limites[3], '| --- | --- | --- | --- | --- |');
  assert.equal(limites[4], `| guarda.teto5h | ${item.padrao} ${item.unidade} | ${item.padrao} ${item.unidade} | ${item.min}–${item.max} | — |`);
  assert.deepEqual(limites.slice(5, 7), ['', limites[6]]);
  assert.match(limites[6], /^Use \/hadouken:limites para ver a tabela/);
  assert.equal(limites.length, 7);
  const config = msg.tabela(itens, [], 'config').split('\n');
  assert.equal(config[0], 'hadouken: configuração atual.');
  assert.equal(config[1], '');
  assert.equal(config[2], '| item | descrição | atual | padrão | faixa | aprendizado |');
  assert.equal(config[3], '| --- | --- | --- | --- | --- | --- |');
  assert.equal(config[4], `| guarda.teto5h | ${item.rotulo} | ${item.padrao} ${item.unidade} | ${item.padrao} ${item.unidade} | ${item.min}–${item.max} | — |`);
  assert.equal(config[5], '');
  assert.match(config[6], /^Use \/hadouken:config para ver a tabela/);
  // sem `extras`, a tabela é a mesma de extras vazio.
  assert.equal(msg.tabela(itens, [], 'config'), msg.tabela(itens, [], 'config', []));
  assert.equal(config.length, 7);
  const comExtras = msg.tabela(itens, [], 'config', ['extra 1', 'extra 2']).split('\n');
  assert.deepEqual(comExtras.slice(5, 9), ['', 'extra 1', 'extra 2', '']);
  assert.match(comExtras[9], /^Use \/hadouken:config para ver a tabela/);
});

test('a reserva do hook de config é o mesmo texto de NAO_GRAVADO (hooks/config.js:16)', () => {
  const t = fs.readFileSync(path.join(repo, 'src', 'hooks', 'config.js'), 'utf8');
  assert.ok(t.includes(`const NAO_GRAVADO_RESERVA = '${msg.NAO_GRAVADO()}';`));
});

test('tabela: grupo e rótulo dos booleanos de guarda, barra e roteamento (tabela.js:34, 44-48, 55-56)', () => {
  const esperado = {
    'guarda.perguntar': ['guarda', 'Perguntar em vez de bloquear'],
    'barra.mostrar.projeto': ['barra', 'Barra: mostrar nome do projeto'],
    'barra.mostrar.modelo': ['barra', 'Barra: mostrar modelo'],
    'barra.mostrar.ctx': ['barra', 'Barra: mostrar contexto'],
    'barra.mostrar.cache': ['barra', 'Barra: mostrar cache'],
    'barra.mostrar.sessao': ['barra', 'Barra: mostrar id da sessão'],
    'barra.mostrar.versao': ['barra', 'Barra: mostrar versão'],
    'roteamento.negarN1': ['roteamento', 'Bloquear modelo forte em busca (N1)'],
    'roteamento.negarN2': ['roteamento', 'Bloquear modelo forte em agente simples (N2)'],
  };
  for (const [id, [grupo, rotulo]] of Object.entries(esperado)) {
    assert.deepEqual([ITEM[id].grupo, ITEM[id].rotulo], [grupo, rotulo], id);
    assert.deepEqual([...ITEM[id].caminho], id.split('.'), id);
  }
  assert.deepEqual([...ITEM['guarda.perguntar'].caminho], ['guarda', 'perguntar']);
});

// --- Fatia 8: registro do que afrouxou (spec v0.7.0 §3.5, R-E1, R-E2, R-E4, E1, E2, E5) ---

const afrouxadas = (home) => lerEventosGuarda(home, Math.max(AGORA, Date.now()) + 60_000).filter((e) => e.tipo === 'config-afrouxada').map((e) => e.detalhe);
const arquivoAviso = (home) => path.join(home, 'config-afrouxada-avisar.json');
const lerAviso = (home) => JSON.parse(fs.readFileSync(arquivoAviso(home), 'utf8'));
const CONFIG_APERTADA = { guarda: { teto5h: 80, teto7d: 70 } };

test('registro: a forma digitada que afrouxa grava um evento com o alvo da R-E2 e um item no aviso', async () => {
  const casos = [
    ['config', 'guarda.teto5h 95', 'terminal:guarda.teto5h'],
    ['limites', 'guarda.teto7d 100', 'terminal:guarda.teto7d'],
    ['config', 'guarda.teto5h padrao', 'terminal:guarda.teto5h'],
    ['config', 'agentes varredor opus xhigh', 'terminal:agente.varredor'],
    ['config', 'janela seg-sex 9-21', 'terminal:janela'],
    ['config', 'janela off', 'terminal:janela'],
  ];
  for (const [comando, args, detalhe] of casos) {
    const home = novoHome();
    fs.writeFileSync(arquivoConfig(home), JSON.stringify({ ...CONFIG_APERTADA, janela: { dias: [1, 2, 3, 4, 5], de: 9, ate: 21 } }));
    const r = await executarPedidoConfig({ dir: home, comando, args, agoraMs: AGORA, superficie: 'terminal' });
    assert.doesNotMatch(r, /nada mudado/, `${comando} ${args}: ${r}`);
    assert.deepEqual(afrouxadas(home), [detalhe], `${comando} ${args}`);
    const [superficie, alvo] = detalhe.split(':');
    assert.deepEqual(lerAviso(home), { v: 1, alvos: [{ alvo, superficies: [superficie], n: 1, ultimo: new Date(AGORA).toISOString() }] }, `${comando} ${args}`);
  }
});

test('registro: desktop e vscode levam a própria superfície no detalhe', async () => {
  for (const superficie of ['desktop', 'vscode']) {
    const home = novoHome();
    fs.writeFileSync(arquivoConfig(home), JSON.stringify(CONFIG_APERTADA));
    await executarPedidoConfig({ dir: home, comando: 'config', args: 'guarda.teto5h 95', agoraMs: AGORA, superficie });
    assert.deepEqual(afrouxadas(home), [`${superficie}:guarda.teto5h`]);
  }
});

test('registro: apertar, sem efeito, inválido, mudou e erro não registram (R-E4, E1, E2)', async () => {
  const sem = async (nome, home, args) => {
    await executarPedidoConfig({ dir: home, comando: 'config', args, agoraMs: AGORA, superficie: 'terminal' });
    assert.deepEqual(afrouxadas(home), [], nome);
    assert.equal(fs.existsSync(arquivoAviso(home)), false, nome);
  };
  const apertado = () => {
    const home = novoHome();
    fs.writeFileSync(arquivoConfig(home), JSON.stringify(CONFIG_APERTADA));
    return home;
  };
  await sem('apertar', apertado(), 'guarda.teto5h 70');
  await sem('mesmo valor', apertado(), 'guarda.teto5h 80');
  await sem('janela off sem janela', apertado(), 'janela off');
  await sem('agente padrão sem entrada', apertado(), 'agentes busca padrao');
  await sem('padrão sem nada a mudar', novoHome(), 'padrao');
  await sem('inválido (gramática)', apertado(), 'guarda.teto5h 12345');
  await sem('inválido (par cruzado)', apertado(), `barra.ctx.amarelo ${ITEM['barra.ctx.vermelho'].padrao}`);
  const ocupado = apertado();
  segurarTrava(ocupado);
  await sem('mudou', ocupado, 'guarda.teto5h 95');
  await sem('mudou (agente)', ocupado, 'agentes varredor opus');
  await sem('mudou (janela)', ocupado, 'janela seg-sex 9-21');
  const quebrado = novoHome();
  fs.writeFileSync(arquivoConfig(quebrado), '{ não é json');
  await sem('erro', quebrado, 'guarda.teto5h 95');
});

test('registro: recusa por superfície não registra (E1)', async () => {
  for (const superficie of ['mobile', 'xpto', undefined]) {
    const home = novoHome();
    fs.writeFileSync(arquivoConfig(home), JSON.stringify(CONFIG_APERTADA));
    for (const args of ['guarda.teto5h 95', 'janela off', 'agentes varredor opus', 'padrao']) {
      assert.equal(await executarPedidoConfig({ dir: home, comando: 'config', args, agoraMs: AGORA, superficie }), msg.RECUSADO_SUPERFICIE());
    }
    assert.deepEqual(afrouxadas(home), []);
    assert.equal(fs.existsSync(arquivoAviso(home)), false);
  }
});

test('registro: os hooks de config e de limites (stdin) registram o que afrouxa como terminal; apertar não', () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify(CONFIG_APERTADA));
  const scriptLimites = path.join(repo, 'src', 'hooks', 'limites.js');
  const aperta = saida(rodar(scriptConfig, expansao('config', 'guarda.teto5h 70'), home));
  assert.equal(aperta.decision, 'block');
  assert.deepEqual(afrouxadas(home), []);
  saida(rodar(scriptLimites, expansao('limites', 'guarda.teto7d 100'), home));
  assert.deepEqual(lerAviso(home).alvos.map((a) => a.alvo), ['guarda.teto7d'], 'o limites registra e não consome');
  saida(rodar(scriptConfig, expansao('config', 'guarda.teto5h 95'), home));
  assert.deepEqual(afrouxadas(home), ['terminal:guarda.teto7d', 'terminal:guarda.teto5h']);
});

// --- Consumo do aviso (decisão do mantenedor, 18/12): só a pessoa digitando o /hadouken:config o consome ---

const LINHA_PENDENTE = 'hadouken: a config foi afrouxada desde a última sessão: guarda.teto5h (terminal, 18/12 12:30). Para revisar: /hadouken:config.';
function pendenteValido(home) {
  fs.writeFileSync(arquivoAviso(home), JSON.stringify({ v: 1, alvos: [{ alvo: 'guarda.teto5h', superficies: ['terminal'], n: 1, ultimo: '2026-12-18T15:30:00.000Z' }] }));
}
const TZ = { TZ: 'America/Sao_Paulo' };

test('consumo: qualquer ação digitada do /hadouken:config antepõe a linha à resposta e consome o aviso', () => {
  for (const args of ['', 'guarda.teto5h 70', 'agentes', 'janela', 'guarda.teto5h 12345']) {
    const home = novoHome();
    fs.writeFileSync(arquivoConfig(home), JSON.stringify(CONFIG_APERTADA));
    pendenteValido(home);
    const s = saida(rodar(scriptConfig, expansao('config', args), home, TZ));
    assert.equal(s.decision, 'block');
    assert.ok(s.reason.startsWith(`${LINHA_PENDENTE}\n`), `${args}: ${s.reason.slice(0, 120)}`);
    assert.equal(fs.existsSync(arquivoAviso(home)), false, `${args}: consumido`);
  }
});

// Resíduo declarado (SECURITY.md S11 e R1): sem mods (Claude Code abaixo da 2.1.333) o hook só tem o
// entrypoint, e um filho `-p` o herda. Com `CLAUDE_CODE_ENTRYPOINT=cli` (o do filho, herdado da sessão
// do terminal) e a expansão digitada, o hook do config grava e consome o aviso. Com mods, o módulo
// recusa o `sdk` pela origem antes de o hook rodar (hooks/painel.test.tsx).
test('residuo: com CLAUDE_CODE_ENTRYPOINT=cli e a expansão digitada o hook do config grava e consome (sem mods só o entrypoint separa)', () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify(CONFIG_APERTADA));
  pendenteValido(home);
  const s = saida(rodar(scriptConfig, expansao('config', 'guarda.teto5h 95'), home, { CLAUDE_CODE_ENTRYPOINT: 'cli', ...TZ }));
  assert.equal(s.decision, 'block');
  assert.notEqual(s.reason, msg.CONFIG_RECUSADO_ENTRYPOINT());
  assert.equal(JSON.parse(fs.readFileSync(arquivoConfig(home), 'utf8')).guarda.teto5h, 95);
  // Consome o que leu; o afrouxamento desta própria ação (guarda.teto5h 95) fica para a próxima sessão.
  assert.ok(s.reason.startsWith(`${LINHA_PENDENTE}\n`));
  assert.deepEqual(lerAviso(home).alvos.map((a) => [a.alvo, a.n]), [['guarda.teto5h', 2]]);
});

test('consumo: sem aviso pendente a resposta é a de sempre', () => {
  const a = novoHome();
  const b = novoHome();
  const sa = saida(rodar(scriptConfig, expansao('config', ''), a));
  const sb = saida(rodar(scriptConfig, expansao('config', ''), b));
  assert.equal(sa.reason, sb.reason);
  assert.doesNotMatch(sa.reason, /afrouxada/);
});

test('consumo: a linha é a do aviso lido antes da ação; só o lido sai, o afrouxamento da própria ação fica para a próxima sessão', () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify(CONFIG_APERTADA));
  pendenteValido(home);
  const s = saida(rodar(scriptConfig, expansao('config', 'guarda.teto7d 100'), home, TZ));
  assert.ok(s.reason.startsWith(`${LINHA_PENDENTE}\n`));
  assert.deepEqual(lerAviso(home).alvos.map((a) => a.alvo), ['guarda.teto7d']);
  assert.deepEqual(afrouxadas(home), ['terminal:guarda.teto7d']);
});

test('consumo: voltar tudo ao padrão registra um alvo por id (guarda.*), não padrao-tudo', () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify(CONFIG_APERTADA));
  saida(rodar(scriptConfig, expansao('config', 'padrao'), home, TZ));
  assert.deepEqual(lerAviso(home).alvos.map((a) => a.alvo).sort(), ['guarda.teto5h', 'guarda.teto7d']);
});

test('consumo: /hadouken:limites, -p/SDK e origem que não é o comando digitado não consomem', () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify(CONFIG_APERTADA));
  pendenteValido(home);
  const original = fs.readFileSync(arquivoAviso(home), 'utf8');
  const scriptLimites = path.join(repo, 'src', 'hooks', 'limites.js');
  const l = saida(rodar(scriptLimites, expansao('limites', 'guarda.teto5h 70'), home));
  assert.doesNotMatch(l.reason, /afrouxada/);
  const sdk = saida(rodar(scriptConfig, expansao('config', ''), home, { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' }));
  assert.equal(sdk.reason, msg.CONFIG_RECUSADO_ENTRYPOINT());
  const origem = saida(rodar(scriptConfig, expansao('config', '', { command_source: 'skill_tool' }), home));
  assert.equal(origem.reason, msg.CONFIG_RECUSADO_ORIGEM());
  const mcp = saida(rodar(scriptConfig, expansao('config', '', { expansion_type: 'mcp_prompt' }), home));
  assert.equal(mcp.reason, msg.CONFIG_RECUSADO_ORIGEM());
  assert.equal(fs.readFileSync(arquivoAviso(home), 'utf8'), original);
});

test('consumo: aviso ilegível dá a linha fixa antes da resposta e a remoção segura; pasta com conteúdo fica e avisa de novo', () => {
  const LINHA = 'hadouken: o aviso de config afrouxada está ilegível; revise com /hadouken:config.';
  const home = novoHome();
  fs.writeFileSync(arquivoAviso(home), '{quebrado');
  const s = saida(rodar(scriptConfig, expansao('config', ''), home));
  assert.ok(s.reason.startsWith(`${LINHA}\n`));
  assert.equal(fs.existsSync(arquivoAviso(home)), false);
  const pasta = novoHome();
  fs.mkdirSync(arquivoAviso(pasta));
  fs.writeFileSync(path.join(arquivoAviso(pasta), 'x'), 'conteudo');
  for (let i = 0; i < 2; i++) assert.ok(saida(rodar(scriptConfig, expansao('config', ''), pasta)).reason.startsWith(`${LINHA}\n`));
  assert.equal(fs.readFileSync(path.join(arquivoAviso(pasta), 'x'), 'utf8'), 'conteudo');
});

test('registro: o import direto das funções de agentes e de janela não deixa rastro (limite declarado no SECURITY.md, R1)', async () => {
  const home = novoHome();
  const { gravarAgente } = await import('../src/agentes/config.js');
  const { gravarJanela } = await import('../src/janela.js');
  assert.equal(gravarAgente(home, 'busca', { model: 'opus' }, { agoraMs: AGORA }).ok, true);
  assert.equal(gravarJanela(home, { dias: ['seg', 'ter', 'qua', 'qui', 'sex'], inicio: '09:00', fim: '21:00' }, { agoraMs: AGORA }).ok, true);
  assert.deepEqual(afrouxadas(home), []);
  assert.equal(fs.existsSync(arquivoAviso(home)), false);
});

test('registro: falha ao registrar não muda a resposta nem a gravação (E5)', async () => {
  const home = novoHome();
  fs.writeFileSync(arquivoConfig(home), JSON.stringify(CONFIG_APERTADA));
  // O aviso pendente é uma pasta: a gravação atômica do aviso não consegue trocá-la.
  fs.mkdirSync(arquivoAviso(home));
  const r = await executarPedidoConfig({ dir: home, comando: 'config', args: 'guarda.teto5h 95', agoraMs: AGORA, superficie: 'terminal' });
  assert.equal(r, msg.gravado(ITEM['guarda.teto5h'], 95, false));
  assert.equal(lerArquivo(home).guarda.teto5h, 95);
});

test('config projeto sem saber a pasta (Controle Remoto): diz isso e não grava', async (t) => {
  const { executarPedidoConfig } = await import('../src/config/comando.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-sem-pasta-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const args of ['projeto', 'projeto catraca desliga']) {
    assert.equal(await executarPedidoConfig({ dir, comando: 'config', args, agoraMs: Date.now(), superficie: 'mobile' }), msg.PROJETO_SEM_PASTA());
  }
  assert.deepEqual(fs.readdirSync(dir), []);
});
