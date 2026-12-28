import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

// O painel Hadouken Ensina na extensão (v1.0.0), com o `vscode` falso.

const requireDaqui = createRequire(import.meta.url);
const Module = requireDaqui('node:module');
const { criar } = requireDaqui('./vscode-falso.cjs');
const ARQ = requireDaqui.resolve('../vscode/ensina.cjs');

function montar(t, { licoes = [], plugin = true, antigo = false } = {}) {
  const raiz = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-ep-')));
  const pasta = path.join(raiz, 'proj');
  fs.mkdirSync(pasta);
  const { api, estado } = criar();
  estado.pastas = [{ uri: { fsPath: pasta } }];
  const original = Module._load;
  Module._load = function carregar(p, ...resto) { return p === 'vscode' ? api : original.call(this, p, ...resto); };
  delete requireDaqui.cache[ARQ];
  const ensina = requireDaqui(ARQ);
  Module._load = original;
  const chamadas = [];
  const m = {
    ensinaEstado: async (o) => { chamadas.push(['estado', o]); return { idioma: 'pt', licoes, escondidas: 0 }; },
    ensinaSabida: async (...a) => { chamadas.push(['saber', ...a]); return true; },
    ensinaFechar: async (j) => { chamadas.push(['fechar', j]); },
  };
  if (antigo) delete m.ensinaEstado;
  const ctx = { subscriptions: [], extensionUri: api.Uri.file(raiz) };
  ensina.criarEnsina({ ctx, carregar: async () => (plugin ? m : null), montarHtml: (_, nomes) => nomes.html });
  t.after(() => {
    for (const d of ctx.subscriptions) d.dispose();
    fs.rmSync(raiz, { recursive: true, force: true });
  });
  const abrir = async () => {
    await api.commands.executeCommand(ensina.COMANDO_ENSINA);
    await new Promise((r) => setImmediate(r));
    return estado.paineis.at(-1);
  };
  return { raiz, pasta, api, estado, ensina, chamadas, abrir };
}
const licao = (caminho, mais = {}) => ({ chave: 'c1', id: 'guarda', nome: 'Nome', caminho, linha: 2, inicio: 1, antes: 'a', depois: 'x\ny', ...mais });

test('abre um só, lê com as pastas da janela e avisa ao fechar', async (t) => {
  const c = montar(t, { licoes: [] });
  assert.equal(c.estado.criacoesDePainel, 0, 'não abre sozinho');
  const p = await c.abrir();
  await c.abrir();
  assert.deepEqual([c.estado.criacoesDePainel, p.revelado, p.webview.html], [1, 1, 'ensina.html']);
  const [, pedido] = c.chamadas[0];
  assert.deepEqual([pedido.pastas, pedido.visivel], [[c.pasta], true]);
  assert.match(pedido.janela, /^[a-z0-9-]{1,60}$/);
  assert.deepEqual(p.enviadas, [{ tipo: 'licoes', idioma: 'pt', licoes: [], escondidas: 0 }]);
  p.dispose();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(c.chamadas.at(-1), ['fechar', pedido.janela]);
});

test('escondido: segue avisando que está aberto, sem mandar nada à página', async (t) => {
  const c = montar(t);
  const p = await c.abrir();
  p.mudarVista(false);
  await new Promise((r) => setImmediate(r));
  assert.equal(c.chamadas.at(-1)[1].visivel, false);
  assert.equal(p.enviadas.length, 1);
});

test('sem o plugin carregado, diz o que fazer', async (t) => {
  const p = await montar(t, { plugin: false }).abrir();
  assert.deepEqual(p.enviadas, [{ tipo: 'sem-plugin' }]);
});

test('plugin anterior ao painel: a causa é a versão, não a falta de sessão', async (t) => {
  const p = await montar(t, { antigo: true }).abrir();
  assert.deepEqual(p.enviadas, [{ tipo: 'plugin-antigo' }]);
});

test('volta aberto depois de reabrir o VS Code', async (t) => {
  const c = montar(t);
  const velho = c.estado.novoPainel('claudeHadouken.ensina', '', 1, {});
  await c.estado.serializadores.get('claudeHadouken.ensina').deserializeWebviewPanel(velho);
  assert.equal(velho.webview.html, 'ensina.html');
});

test('ver no código: seleciona o trecho onde ele está agora', async (t) => {
  const c = montar(t);
  const arquivo = path.join(c.pasta, 'a.js');
  fs.writeFileSync(arquivo, 'novo\nnovo\nx\ny\nfim');
  const d = montar(t, { licoes: [licao(arquivo)] });
  d.estado.pastas = c.estado.pastas;
  const p = await d.abrir();
  await p.receber({ tipo: 'ver', chave: 'c1' });
  const { opcoes } = d.estado.mostrados[0];
  assert.deepEqual([opcoes.selection.start.line, opcoes.selection.end], [2, { line: 3, character: 1 }]);
  fs.writeFileSync(arquivo, 'so isto');
  await p.receber({ tipo: 'ver', chave: 'c1' });
  assert.equal(d.estado.mostrados[1].opcoes.selection.start.line, 0, 'trecho sumiu e o arquivo encolheu');
});

test('ver no código: recusa o que está fora da pasta, e a página não escolhe caminho', async (t) => {
  const c = montar(t);
  const irma = path.join(c.raiz, 'proj-2');
  fs.mkdirSync(irma);
  fs.writeFileSync(path.join(irma, 'a.js'), '');
  fs.writeFileSync(path.join(c.pasta, 'a.js'), '');
  const { arquivoDaPasta } = c.ensina;
  assert.equal(arquivoDaPasta(path.join(c.pasta, 'a.js'), [c.pasta]), path.join(c.pasta, 'a.js'));
  const recusados = [path.join(irma, 'a.js'), `${c.pasta}/../proj-2/a.js`, c.pasta, path.join(c.pasta, 'nao-ha.js'), 'a.js', '', null, `${c.pasta}/a.js\0`,
    '\\\\servidor\\c\\a.js', '//servidor/c/a.js', `\\\\?\\${c.pasta}\\a.js`, ...(process.platform === 'win32' ? [`${c.pasta}\\a.js:fluxo`] : [])];
  for (const r of recusados) assert.equal(arquivoDaPasta(r, [c.pasta]), null, String(r));
  try {
    fs.symlinkSync(irma, path.join(c.pasta, 'atalho'), 'junction');
    assert.equal(arquivoDaPasta(path.join(c.pasta, 'atalho', 'a.js'), [c.pasta]), null, 'atalho para fora');
  } catch (e) {
    if (e.code !== 'EPERM') throw e;
  }
  const p = await c.abrir();
  await p.receber({ tipo: 'ver', chave: 'c1', caminho: path.join(c.pasta, 'a.js') });
  assert.deepEqual([c.estado.mostrados, p.enviadas.at(-1)], [[], { tipo: 'sem-arquivo' }]);
});

test('já sei essa: só id bem formado chega ao plugin', async (t) => {
  const c = montar(t);
  const p = await c.abrir();
  for (const msg of [{ tipo: 'saber', id: '../x', saber: true }, { tipo: 'saber', id: 'guarda', saber: 1 }, { tipo: 'outra' }, null]) await p.receber(msg);
  await p.receber({ tipo: 'saber', id: 'guarda', saber: true });
  await p.receber({ tipo: 'todas' });
  assert.deepEqual(c.chamadas.filter(([n]) => n === 'saber'), [['saber', 'guarda', true], ['saber', null, false]]);
});

test('bola ao lado do trecho nos editores abertos; trecho que mudou fica sem', async (t) => {
  const c = montar(t);
  const arquivo = path.join(c.pasta, 'a.js');
  const d = montar(t, { licoes: [licao(arquivo), licao(arquivo, { chave: 'c2', depois: 'sumiu' })] });
  const marcas = [];
  d.estado.editores = [{ document: { uri: { fsPath: arquivo }, getText: () => 'z\r\nx\r\ny' }, setDecorations: (_, r) => marcas.push(r) }];
  await d.abrir();
  assert.deepEqual(marcas.at(-1).map((m) => m.range.start.line), [1]);
});

test('página: nada entra como HTML, e os dois idiomas têm os mesmos textos', () => {
  const js = fs.readFileSync(new URL('../vscode/janela/ensina.js', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|\beval\s*\(|https?:/);
  const html = fs.readFileSync(new URL('../vscode/janela/ensina.html', import.meta.url), 'utf8');
  assert.match(html, /content="\{\{csp\}\}"/);
  assert.doesNotMatch(html, /style=|<script>|https?:/);
  const chaves = (idioma) => [...new RegExp(`\\n    ${idioma}: \\{([\\s\\S]*?)\\n    \\}`).exec(js)[1].matchAll(/(?:^|[,{\n]) *'?([\w-]+)'?: /g)].map((m) => m[1]).sort();
  assert.ok(chaves('pt').length > 10);
  assert.deepEqual(chaves('pt'), chaves('en'));
});
