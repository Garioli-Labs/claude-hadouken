import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

// orca/adaptador.js rodando inteiro, numa página de mentira: o que as telas do
// VS Code pedem e o que o Orca responde.

const FONTE = fs.readFileSync(fileURLToPath(new URL('../orca/adaptador.js', import.meta.url)), 'utf8');

class Elemento {
  constructor(nome) { Object.assign(this, { nome, filhos: [], atributos: {}, ouvintes: {}, textContent: '' }); }
  setAttribute(k, v) { this.atributos[k] = v; }
  replaceChildren(...f) { this.filhos = f; }
  addEventListener(tipo, f) { this.ouvintes[tipo] = f; }
  focus() { this.comFoco = true; }
}

function abrir({ tela = 'limites', locale, navegador = 'en-US', responder = () => [], copiar = async () => {}, guardado = {} } = {}) {
  const p = { pedidos: [], recebidas: [], classes: new Set(), aviso: null, selecionado: null, responder, relogio: null };
  const document = {
    body: { dataset: { tela }, classList: { toggle: (c, sim) => (sim ? p.classes.add(c) : p.classes.delete(c)) } },
    documentElement: { lang: '' },
    createElement: (nome) => new Elemento(nome),
    querySelector: (s) => (s === '.cabecalho' ? { after: (e) => { p.aviso = e; } } : null),
  };
  const window = { postMessage: (m) => p.recebidas.push(m) };
  vm.runInNewContext(FONTE, {
    document, window, navigator: { language: navegador, clipboard: { writeText: copiar } },
    orca: { locale, plugin: { request: async (nome, msg) => { p.pedidos.push([nome, { ...msg }]); return p.responder(msg); } } },
    localStorage: { getItem: (k) => guardado[k] ?? null, setItem: (k, v) => { if (guardado.cheio) throw new Error('cheio'); guardado[k] = v; } },
    getSelection: () => ({ selectAllChildren: (e) => { p.selecionado = e; } }),
    setInterval: (f, ms) => { p.relogio = { f, ms }; },
  });
  p.lang = () => document.documentElement.lang;
  p.api = window.acquireVsCodeApi();
  p.pedir = async (msg) => { p.api.postMessage(msg); await new Promise((r) => setImmediate(r)); };
  p.texto = () => (p.aviso.hidden ? null : p.aviso.filhos.map((f) => f.textContent ?? f).join('|'));
  return p;
}
const devolve = (...msgs) => () => msgs;

test('adaptador: o idioma vem do Orca e, sem ele, do navegador', () => {
  assert.equal(abrir({ locale: 'pt-BR' }).lang(), 'pt-BR');
  assert.equal(abrir({ locale: 'en-US', navegador: 'pt-BR' }).lang(), 'en');
  assert.equal(abrir({ navegador: 'pt-PT' }).lang(), 'pt-BR');
});

test('adaptador: o aviso nasce escondido e anunciado a leitor de tela', () => {
  const { aviso } = abrir();
  assert.equal(aviso.hidden, true);
  assert.equal(aviso.atributos.role, 'status');
});

test('adaptador: a tela pergunta de tempos em tempos, sem empilhar perguntas', async () => {
  const p = abrir({ locale: 'pt-BR' });
  assert.equal(p.relogio.ms, 5_000);
  assert.equal(abrir({ tela: 'ensina' }).relogio.ms, 2_000);
  let soltar;
  p.responder = () => new Promise((r) => { soltar = () => r([]); });
  const primeira = p.relogio.f();
  await p.relogio.f();
  assert.deepEqual(p.pedidos, [['limites', { tipo: 'tique', locale: 'pt-BR' }]]);
  soltar();
  await primeira;
  p.responder = () => [];
  await p.relogio.f();
  assert.equal(p.pedidos.length, 2);
});

test('adaptador: o pedido da tela vai ao worker e a resposta volta para ela', async () => {
  const p = abrir({ responder: devolve({ tipo: 'salvo' }, { tipo: 'estado', n: 1 }) });
  await p.pedir({ tipo: 'salvar', versao: 'v' });
  assert.deepEqual(p.pedidos, [['limites', { tipo: 'salvar', versao: 'v', locale: 'en-US' }]]);
  assert.deepEqual(p.recebidas, [{ tipo: 'salvo' }, { tipo: 'estado', n: 1 }]);
});

test('adaptador: sem o plugin ou com um antigo, diz o que fazer no idioma dele, e o estado limpa', async () => {
  const p = abrir({ responder: devolve({ tipo: 'sem-plugin', idioma: 'pt' }) });
  await p.pedir({ tipo: 'pronto' });
  assert.equal(p.lang(), 'pt-BR');
  assert.match(p.texto(), /^Instale o Hadouken/);
  assert.deepEqual([...p.classes], ['sem-dados']);
  assert.deepEqual(p.recebidas, [], 'a tela não recebe o que não conhece');
  p.responder = devolve({ tipo: 'plugin-antigo', idioma: 'en' });
  await p.pedir({ tipo: 'tique' });
  assert.match(p.texto(), /^This panel needs a newer/);
  p.responder = devolve({ tipo: 'recusado' });
  await p.pedir({ tipo: 'tique' });
  assert.match(p.texto(), /^This panel needs a newer/, 'só o estado limpa');
  p.responder = devolve({ tipo: 'estado' });
  await p.pedir({ tipo: 'tique' });
  assert.equal(p.texto(), null);
  assert.deepEqual([...p.classes], []);
});

test('adaptador: no Ensina, quem avisa da falta do plugin é a própria tela', async () => {
  const p = abrir({ tela: 'ensina', responder: devolve({ tipo: 'sem-plugin' }, { tipo: 'plugin-antigo' }) });
  await p.pedir({ tipo: 'pronto' });
  assert.deepEqual(p.recebidas, [{ tipo: 'sem-plugin' }, { tipo: 'plugin-antigo' }]);
  assert.equal(p.texto(), null);
});

test('adaptador: três falhas seguidas avisam que parou; a resposta seguinte limpa', async () => {
  const p = abrir({ locale: 'pt-BR' });
  const falhar = () => { throw new Error('x'); };
  p.responder = falhar;
  await p.pedir({ tipo: 'tique' });
  await p.pedir({ tipo: 'tique' });
  assert.equal(p.texto(), null);
  p.responder = () => [];
  await p.pedir({ tipo: 'tique' });
  p.responder = falhar;
  await p.pedir({ tipo: 'tique' });
  await p.pedir({ tipo: 'tique' });
  assert.equal(p.texto(), null, 'a contagem recomeça depois de uma resposta');
  await p.pedir({ tipo: 'tique' });
  assert.match(p.texto(), /^O painel parou/);
  p.responder = devolve({ tipo: 'estado' });
  await p.pedir({ tipo: 'tique' });
  assert.equal(p.texto(), null);
});

test('adaptador: o comando aparece com Copiar em foco e continua à vista no tique seguinte', async () => {
  const copiados = [];
  const p = abrir({ locale: 'pt-BR', responder: devolve({ tipo: 'comando', texto: 'claude x' }), copiar: async (t) => { copiados.push(t); } });
  await p.pedir({ tipo: 'atualizarHadouken' });
  assert.equal(p.texto(), 'Rode este comando num terminal:|claude x|Copiar');
  const botao = p.aviso.filhos[2];
  assert.equal(botao.comFoco, true);
  await botao.ouvintes.click();
  assert.deepEqual(copiados, ['claude x']);
  assert.equal(botao.textContent, 'Copiado');
  p.responder = devolve({ tipo: 'estado' });
  await p.pedir({ tipo: 'tique' });
  assert.match(p.texto(), /claude x/);
});

test('adaptador: sem acesso à área de transferência, o comando fica selecionado', async () => {
  const p = abrir({ responder: devolve({ tipo: 'comando', texto: 'claude x' }), copiar: async () => { throw new Error('negado'); } });
  await p.pedir({ tipo: 'atualizarHadouken' });
  const [, codigo, botao] = p.aviso.filhos;
  await botao.ouvintes.click();
  assert.equal(p.selecionado, codigo);
  assert.equal(botao.textContent, 'Copy');
});

test('adaptador: abrir o Ensina vira aviso, sem pergunta ao worker', async () => {
  const p = abrir();
  await p.pedir({ tipo: 'abrirEnsina' });
  assert.match(p.texto(), /book icon/);
  assert.deepEqual(p.pedidos, []);
});

test('adaptador: o rascunho volta quando a página reabre; guarda cheia ou estragada não derruba', () => {
  const guardado = {};
  assert.equal(abrir({ guardado }).api.getState(), undefined);
  abrir({ guardado }).api.setState({ a: 1 });
  assert.equal(JSON.stringify(abrir({ guardado }).api.getState()), '{"a":1}');
  assert.equal(abrir({ guardado, tela: 'ensina' }).api.getState(), undefined, 'uma guarda por tela');
  guardado['hadouken-limites'] = '{';
  assert.equal(abrir({ guardado }).api.getState(), undefined);
  assert.doesNotThrow(() => abrir({ guardado: { cheio: true } }).api.setState({ a: 1 }));
});
