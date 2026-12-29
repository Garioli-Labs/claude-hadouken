import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { montarPluginOrca, paginaDoOrca } from '../src/orca/montar.js';

// O plugin do Orca (v1.1.0) com um `orca` falso: barra de status, as duas telas
// e o que elas pedem. O painel.mjs de teste lê tudo de globalThis.hdkOrca.

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAINEL = `const g = () => globalThis.hdkOrca;
export function estadoPainel(o) { g().desenhos++; g().opcoes.push(o); if (g().quebrar) throw new Error('x'); return { texto: g().texto, nivel: g().nivel, dica: '**Sessão:** 55%\\n\\nFonte', pcts: { h5: 55, d7: null, fable: null } }; }
export async function talvezAtualizar(o) { g().leituras.push(o); await g().portao; if (g().leituraQuebra) throw new Error('x'); return { feito: true, motivo: 'ok' }; }
export async function estadoVersao() { return { nova: g().nova, instalada: '1.1.0' }; }
export async function lerConfiguracao() { return { versao: 'ausente', itens: [{ id: 'barra.ctx.amarelo', valor: 70 }] }; }
export async function gravarConfiguracao(m, o) { g().gravacoes.push([m, o]); return { ok: true, desfazer: 'ficha' }; }
export async function voltarAoPadrao(ids, o) { g().gravacoes.push([ids, o]); return { ok: false, motivo: 'mudou' }; }
export async function desfazer(t) { g().desfeitos.push(t); return { ok: true }; }
export async function comandoAtualizar(p) { return { texto: 'atualizar-' + p }; }
export async function mudarModo(leve) { g().modos.push(leve); return { ok: true }; }
export async function ligarAprendizado() { g().modos.push('aprende'); return { ok: true }; }
export async function desligarAprendizado() { g().modos.push('nao-aprende'); return { ok: true }; }
export async function talvezConsultarVersao() { g().consultas++; }
export async function raizDoPlugin() { return ${JSON.stringify(raiz)}; }
export async function ensinaEstado(o) { g().ensina.push(o); if (g().ensinaQuebra) throw new Error('falhou'); if (g().semLicoes) return null; return { idioma: 'pt', licoes: g().licoes, escondidas: 0 }; }
export async function ensinaSabida(id, saber) { g().sabidas.push([id, saber]); return true; }
export async function ensinaFechar(j) { g().fechadas.push(j); }
`;

const temp = (t, nome) => {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), nome));
  t.after(() => fs.rmSync(p, { recursive: true, force: true }));
  return p;
};
async function esperar(cond, ms = 5_000) {
  const fim = Date.now() + ms;
  while (!cond() && Date.now() < fim) await new Promise((r) => setImmediate(r));
  return cond();
}

let vez = 0;
async function ligar(t, { shim = PAINEL, idioma = 'pt', hdk = {}, projeto } = {}) {
  globalThis.hdkOrca = { texto: '5h 55% · sem — · Fable —', nivel: 'ok', nova: null, desenhos: 0, opcoes: [], consultas: 0, leituras: [], portao: null, gravacoes: [], desfeitos: [], modos: [], ensina: [], licoes: [], sabidas: [], fechadas: [], ...hdk };
  const antes = { HADOUKEN_HOME: process.env.HADOUKEN_HOME, HADOUKEN_IDIOMA: process.env.HADOUKEN_IDIOMA };
  t.after(() => { for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v; });
  const dados = temp(t, 'hdk orca dados ç ');
  process.env.HADOUKEN_HOME = dados;
  process.env.HADOUKEN_IDIOMA = idioma;
  fs.mkdirSync(path.join(dados, 'bin'));
  const arqShim = path.join(dados, 'bin', 'painel.mjs');
  if (shim !== null) fs.writeFileSync(arqShim, shim);
  const plugin = path.join(temp(t, 'hdk orca plugin ç '), 'plugin');
  montarPluginOrca({ raiz, destino: plugin, versao: '1.1.0' });

  const e = { barra: [], abertos: [], registros: [], listas: 0, telas: {}, comandos: {}, foco: projeto === undefined ? null : { workspaceId: 'w1' }, projetos: projeto === undefined ? [] : [{ id: 'w1', path: projeto, hostId: 'local' }] };
  const API = {
    'statusBar.update': (p) => { e.barra.push(p); return { ok: true }; },
    'workspace.readContext': () => e.foco,
    'workspace.list': () => { e.listas++; return { workspaces: e.projetos }; },
    'editor.open': (p) => { if (e.recusar) throw new Error('action_failed'); if (path.isAbsolute(p.path) || p.path.includes('\\')) throw new Error('invalid_params'); e.abertos.push(p); return { opened: true }; },
  };
  const orca = {
    log: (m) => e.registros.push(m),
    host: { call: async (nome, p) => API[nome](p) },
    panels: { handle: (nome, f) => { e.telas[nome] = f; } },
    commands: { register: (id, f) => { e.comandos[id] = f; } },
  };
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  vez += 1;
  const { default: activate } = await import(`${pathToFileURL(path.join(plugin, 'worker.mjs')).href}?v=${vez}`);
  await activate(orca);
  const tipos = async (tela, msg) => (await e.telas[tela](msg)).map((m) => m.tipo);
  return { e, tipos, arqShim, plugin, hdk: globalThis.hdkOrca, tique: () => t.mock.timers.tick(5_000), andar: (ms) => t.mock.timers.tick(ms) };
}

// ---------------------------------------------------------------- montagem
test('montar: a pasta tem tudo o que o manifesto e as páginas pedem, e nada além', (t) => {
  const destino = path.join(temp(t, 'hdk orca montar ç '), 'plugin');
  fs.mkdirSync(destino);
  fs.writeFileSync(path.join(destino, 'sobra-de-outra-versao.js'), '');
  montarPluginOrca({ raiz, destino, versao: '9.8.7' });
  assert.deepEqual(fs.readdirSync(destino).sort(), ['nucleo.cjs', 'orca-plugin.json', 'telas', 'worker.mjs']);
  const m = JSON.parse(fs.readFileSync(path.join(destino, 'orca-plugin.json'), 'utf8'));
  assert.equal(m.version, '9.8.7');
  assert.deepEqual(m.capabilities.map((c) => c.kind), ['workspace:read', 'workspace:write']);
  for (const p of m.contributes.panels) {
    const html = fs.readFileSync(path.join(destino, p.entry), 'utf8');
    assert.match(html, new RegExp(`data-tela="${p.id}"`));
    assert.doesNotMatch(html, /\{\{|nonce|Content-Security-Policy/);
    const pedidos = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((x) => x[1]);
    assert.ok(pedidos.indexOf('adaptador.js') < pedidos.findIndex((x) => /^(janela|ensina)\.js$/.test(x)), 'o adaptador vem antes');
    for (const x of pedidos) assert.ok(fs.existsSync(path.join(destino, 'telas', x)), x);
  }
});

test('montar: tela do VS Code que mudou de forma falha na hora, em vez de sair quebrada', () => {
  const html = fs.readFileSync(path.join(raiz, 'vscode', 'janela', 'index.html'), 'utf8');
  assert.throws(() => paginaDoOrca(html.replace('</body>', '{{novo}}</body>'), { tela: 'x', css: 'a', js: 'b' }), /marcador sem valor/);
  assert.throws(() => paginaDoOrca('<html lang="{{lang}}"><body></body>', { tela: 'x', css: 'a', js: 'b' }), /trecho esperado/);
});

// --------------------------------------------------------- barra de status
test('barra: mostra o uso, só reenvia quando muda e marca aviso e versão nova', async (t) => {
  const { e, hdk, tique } = await ligar(t);
  assert.deepEqual(e.barra, [{ id: 'uso', text: '5h 55% · sem — · Fable —', tone: 'neutral', tooltip: 'Sessão: 55%\nFonte' }]);
  await esperar(() => hdk.leituras.length === 1);
  const desenhosAntes = hdk.desenhos;
  tique();
  assert.ok(await esperar(() => hdk.desenhos > desenhosAntes));
  for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r));
  assert.equal(e.barra.length, 1);
  Object.assign(hdk, { nivel: 'aviso', nova: '1.2.0', texto: 'x'.repeat(100) });
  tique();
  assert.ok(await esperar(() => e.barra.length === 2));
  const { text, tone } = e.barra[1];
  assert.equal(tone, 'warning');
  assert.equal(text.length, 64, 'o Orca recusa mais que isso');
  assert.match(text, /… ↑ 1\.2\.0$/);
  assert.equal(hdk.leituras.length, 1, 'no máximo uma leitura a cada 30 s');
});

test('sem o Hadouken no Claude Code: a barra e as telas dizem o que fazer, no idioma do Orca', async (t) => {
  const { e, arqShim } = await ligar(t, { shim: null });
  assert.equal(e.barra[0].text, 'Hadouken: open a Claude Code session');
  assert.deepEqual(await e.telas.limites({ tipo: 'pronto', locale: 'pt-BR' }), [{ tipo: 'sem-plugin', idioma: 'pt' }]);
  assert.deepEqual(await e.telas.ensina({ tipo: 'pronto' }), [{ tipo: 'sem-plugin' }]);
  fs.writeFileSync(arqShim, PAINEL);
  const [estado] = await e.telas.limites({ tipo: 'pronto' });
  assert.equal(estado.tipo, 'estado', 'instalado depois: abrir o painel já o acha');
});

test('Hadouken atualizado com o Orca aberto: o worker troca de módulo sozinho', async (t) => {
  const { e, arqShim, tique } = await ligar(t);
  fs.writeFileSync(arqShim, PAINEL.replace('texto: g().texto', "texto: 'da versão nova'"));
  tique();
  assert.ok(await esperar(() => e.barra.at(-1).text === 'da versão nova'));
});

test('painel que lança: a barra cai no aviso, o worker continua', async (t) => {
  const { e, hdk, tique, tipos } = await ligar(t);
  hdk.quebrar = true;
  tique();
  assert.ok(await esperar(() => e.barra.length === 2));
  assert.match(e.barra[1].text, /abra uma sessão/);
  assert.deepEqual(await tipos('limites', { tipo: 'tique' }), ['sem-plugin']);
});

test('barra: o motivo da última leitura chega ao painel, e a leitura que falha não derruba', async (t) => {
  const { e, hdk, tipos } = await ligar(t);
  assert.deepEqual(hdk.opcoes[0], {});
  assert.ok(await esperar(() => hdk.opcoes.length === 2), 'desenha de novo depois da leitura');
  assert.deepEqual(hdk.opcoes[1], { ultimoMotivo: 'ok' });
  hdk.leituraQuebra = true;
  await e.telas.limites({ tipo: 'atualizarUso' });
  assert.ok(await esperar(() => e.barra.length === 2));
  assert.match(e.barra[1].text, /abra uma sessão/);
  hdk.leituraQuebra = false;
  assert.deepEqual(await tipos('limites', { tipo: 'pronto' }), ['estado'], 'abrir a tela carrega de novo');
});

test('barra: a consulta de versão nova sai no começo e depois a cada 120 tiques', async (t) => {
  const { hdk, tique } = await ligar(t);
  assert.ok(await esperar(() => hdk.consultas === 1));
  const umTique = async () => { const n = hdk.desenhos; tique(); await esperar(() => hdk.desenhos > n); };
  for (let i = 1; i < 120; i += 1) await umTique();
  assert.equal(hdk.consultas, 1);
  await umTique();
  assert.ok(await esperar(() => hdk.consultas === 2));
});

test('clique na barra: lê o uso na hora; sem o Hadouken, repete o que fazer', async (t) => {
  const { e, hdk, arqShim } = await ligar(t, { shim: null });
  await e.comandos.atualizar();
  assert.equal(e.barra.length, 1);
  assert.deepEqual(hdk.leituras, []);
  fs.writeFileSync(arqShim, PAINEL);
  await e.comandos.atualizar();
  assert.deepEqual(hdk.leituras, [{ forcar: true }]);
  assert.match(e.barra.at(-1).text, /^5h 55%/);
});

// ------------------------------------------------------------------- telas
test('limites: estado, salvar, recusa e desfazer', async (t) => {
  const { e, tipos, hdk } = await ligar(t);
  const [estado] = await e.telas.limites({ tipo: 'pronto' });
  assert.deepEqual([estado.tipo, estado.idioma, estado.versaoInstalada, estado.painel.pcts.h5], ['estado', 'pt', '1.1.0', 55]);
  assert.deepEqual(await tipos('limites', { tipo: 'desfazer' }), ['recusado'], 'nada para desfazer ainda');
  assert.deepEqual(await tipos('limites', { tipo: 'salvar', mudancas: { 'barra.ctx.amarelo': 60 }, versao: 'ausente' }), ['salvo', 'estado']);
  assert.deepEqual(hdk.gravacoes, [[{ 'barra.ctx.amarelo': 60 }, { versao: 'ausente' }]]);
  assert.deepEqual(await tipos('limites', { tipo: 'desfazer' }), ['estado']);
  assert.deepEqual(hdk.desfeitos, ['ficha']);
  assert.deepEqual(await tipos('limites', { tipo: 'voltarPadrao', ids: ['barra.ctx.amarelo'], versao: 'ausente' }), ['recusado']);
  const [recusa] = await e.telas.limites({ tipo: 'salvar', mudancas: { 'outra.coisa': 1 }, versao: 'ausente' });
  assert.deepEqual([recusa.tipo, recusa.erros[0].texto], ['recusado', 'item desconhecido']);
  assert.equal(hdk.gravacoes.length, 2, 'item fora da tabela não chega a gravar');
});

test('limites: modo leve, comando de atualizar e uso na hora', async (t) => {
  const { e, tipos, hdk } = await ligar(t);
  await esperar(() => hdk.leituras.length === 1);
  assert.deepEqual(await tipos('limites', { tipo: 'ligarLeve' }), ['estado']);
  for (const tipo of ['desligarLeve', 'ligarAprendizado', 'desligarAprendizado']) assert.deepEqual(await tipos('limites', { tipo }), ['estado'], tipo);
  assert.deepEqual(hdk.modos, [true, false, 'aprende', 'nao-aprende']);
  assert.deepEqual(await e.telas.limites({ tipo: 'atualizarHadouken' }), [{ tipo: 'comando', texto: `atualizar-${process.platform}` }]);
  let soltar;
  hdk.portao = new Promise((r) => { soltar = r; });
  assert.deepEqual(await tipos('limites', { tipo: 'atualizarUso' }), ['estado'], 'não espera a leitura');
  assert.ok(await esperar(() => hdk.leituras.length === 2));
  assert.deepEqual(hdk.leituras[1], { forcar: true });
  await tipos('limites', { tipo: 'atualizarUso' });
  assert.equal(hdk.leituras.length, 2, 'a segunda espera a primeira acabar');
  soltar();
  assert.ok(await esperar(() => hdk.leituras.length === 3));
  assert.deepEqual(hdk.leituras[2], { forcar: true });
});

test('mensagem malformada não faz nada, e respostas ao mesmo tempo não se misturam', async (t) => {
  const { e, tipos, hdk } = await ligar(t);
  for (const msg of [undefined, null, 'x', 7, [], {}, { tipo: 'outra' }, { tipo: 'constructor' }, { tipo: 'conta' }, { tipo: 'salvar' }, { tipo: 'salvar', mudancas: { a: {} }, versao: 'ausente' }]) {
    assert.deepEqual(await tipos('limites', msg), [], JSON.stringify(msg));
  }
  for (const msg of [undefined, null, 'x', {}, { tipo: 'saber', id: '../x', saber: true }, { tipo: 'saber', id: 'abc', saber: 1 }]) assert.deepEqual(await tipos('ensina', msg), [], JSON.stringify(msg));
  assert.deepEqual(await tipos('ensina', { tipo: 'saber', id: ['abc'], saber: true }), []);
  assert.deepEqual([hdk.gravacoes, hdk.sabidas], [[], []]);
  assert.deepEqual(e.registros, [], 'recusada na entrada, não por erro no meio');
  const juntas = await Promise.all([tipos('limites', { tipo: 'tique' }), tipos('limites', { tipo: 'desfazer' }), tipos('limites', { tipo: 'tique' })]);
  assert.deepEqual(juntas, [['estado'], ['recusado'], ['estado']]);
});

test('ensina: lições da pasta em foco, abrir no código e "já sei"', async (t) => {
  const projeto = temp(t, 'hdk orca projeto ç ');
  fs.mkdirSync(path.join(projeto, 'src'));
  const arquivo = path.join(projeto, 'src', 'soma.js');
  const fora = path.join(temp(t, 'hdk orca fora '), 'segredo.js');
  for (const a of [arquivo, fora]) fs.writeFileSync(a, 'x');
  const licoes = [{ chave: 'a', caminho: arquivo }, { chave: 'b', caminho: fora }];
  const { e, tipos, hdk, andar } = await ligar(t, { projeto, hdk: { licoes } });
  assert.deepEqual(await e.telas.ensina({ tipo: 'pronto' }), [{ tipo: 'licoes', idioma: 'pt', licoes, escondidas: 0 }]);
  assert.deepEqual([hdk.ensina[0].pastas, hdk.ensina[0].visivel], [[projeto], true]);
  await tipos('ensina', { tipo: 'tique' });
  assert.equal(e.listas, 1, 'a pasta de um projeto é procurada uma vez');

  assert.deepEqual(await tipos('ensina', { tipo: 'ver', chave: 'a' }), []);
  assert.deepEqual(e.abertos, [{ workspaceId: 'w1', path: 'src/soma.js' }], 'relativo ao projeto, como o Orca exige');
  assert.deepEqual(await tipos('ensina', { tipo: 'ver', chave: 'b' }), ['sem-arquivo'], 'fora do projeto');
  assert.deepEqual(await tipos('ensina', { tipo: 'ver', chave: 'nenhuma' }), ['sem-arquivo']);
  e.recusar = true;
  assert.deepEqual(await tipos('ensina', { tipo: 'ver', chave: 'a' }), ['sem-arquivo'], 'o Orca recusou');

  await tipos('ensina', { tipo: 'saber', id: 'uma-licao', saber: true });
  await tipos('ensina', { tipo: 'todas' });
  assert.deepEqual(hdk.sabidas, [['uma-licao', true], [null, false]]);
  assert.deepEqual(hdk.fechadas, []);
  andar(10_000);
  assert.ok(await esperar(() => hdk.fechadas.length === 1), 'a tela parou de perguntar: fechou');
  assert.equal(hdk.fechadas[0], hdk.ensina[0].janela);
});

test('ensina: projeto de outra máquina ou nenhum em foco não lê pasta alguma', async (t) => {
  const { e, tipos, hdk } = await ligar(t, { projeto: '/home/x/projeto' });
  e.projetos.push({ id: 'w2', path: '/outro', hostId: 'local' });
  e.projetos[0].hostId = 'ssh:servidor';
  await tipos('ensina', { tipo: 'pronto' });
  e.foco = null;
  await tipos('ensina', { tipo: 'tique' });
  assert.deepEqual(hdk.ensina.map((o) => o.pastas), [[], []]);
});

test('todo motivo que a instalação devolve tem texto próprio para a pessoa', async () => {
  const { motivoOrca, textoAprovar, consertoOrca } = await import('../src/orca/textos.js');
  const motivos = ['sem-orca', 'orca-fechado', 'plugins-desligados', 'orca-recusou', 'nao-instalado', 'tempo', 'pasta-presa', 'ocupado'];
  const lidos = motivos.map(motivoOrca);
  assert.ok(lidos.every((x) => typeof x === 'string' && x.includes(' ')), JSON.stringify(lidos));
  assert.equal(new Set(lidos).size, motivos.length);
  assert.equal(motivoOrca('constructor'), 'constructor');
  assert.equal(textoAprovar('CMD').split('\n').at(-1), 'CMD');
  assert.match(consertoOrca(), /orca instalar$/);
});

test('ensina: painel que não devolve lições não muda a tela, e o Hadouken instalado depois aparece', async (t) => {
  const { e, tipos, arqShim } = await ligar(t, { shim: null, hdk: { semLicoes: true } });
  assert.deepEqual(await tipos('ensina', { tipo: 'pronto' }), ['sem-plugin']);
  fs.writeFileSync(arqShim, PAINEL);
  assert.deepEqual(await tipos('ensina', { tipo: 'pronto' }), []);
  assert.deepEqual(e.registros, []);
  globalThis.hdkOrca.ensinaQuebra = true;
  assert.deepEqual(await tipos('ensina', { tipo: 'tique' }), [], 'erro no meio: a tela fica como estava');
  assert.deepEqual(e.registros, ['ensina: falhou']);
});

test('ensina: projeto que o Orca ainda não listava é procurado de novo', async (t) => {
  const projeto = temp(t, 'hdk orca novo ç ');
  const { e, tipos, hdk } = await ligar(t, { projeto });
  const lista = e.projetos.splice(0);
  await tipos('ensina', { tipo: 'pronto' });
  e.projetos.push(...lista);
  await tipos('ensina', { tipo: 'tique' });
  assert.deepEqual(hdk.ensina.map((o) => o.pastas), [[], [projeto]]);
});

test('ensina: resposta maior que o teto do Orca perde as lições mais antigas, não todas', async (t) => {
  const licoes = Array.from({ length: 30 }, (_, i) => ({ chave: `l${i}`, trecho: 'ç'.repeat(30_000) }));
  const { e } = await ligar(t, { projeto: temp(t, 'hdk orca teto '), hdk: { licoes } });
  const r = await e.telas.ensina({ tipo: 'pronto' });
  assert.ok(Buffer.byteLength(JSON.stringify(r)) < 1024 * 1024);
  assert.ok(r[0].licoes.length > 10);
  assert.deepEqual(r[0].licoes, licoes.slice(0, r[0].licoes.length));
});

// --------------------------------------------------------------- adaptador
test('adaptador: os textos existem nos dois idiomas, com as mesmas chaves', () => {
  const fonte = fs.readFileSync(path.join(raiz, 'orca', 'adaptador.js'), 'utf8');
  const { pt, en } = vm.runInNewContext(`(${/const TEXTOS = (\{[\s\S]*?\n {2}\});/.exec(fonte)[1]})`);
  assert.deepEqual(Object.keys(en), Object.keys(pt));
  for (const k of Object.keys(pt)) assert.notEqual(pt[k], en[k], k);
});
