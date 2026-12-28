import './em-portugues.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { esquecerIdioma } from '../src/idioma-textos.js';

// v1.0.1: a extensão do VS Code no idioma da pessoa (item da barra, dica,
// menus, janela e Hadouken Ensina).

const requireDaqui = createRequire(import.meta.url);
const Module = requireDaqui('node:module');
const { criar } = requireDaqui('./vscode-falso.cjs');
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vsc = (...p) => path.join(repo, 'vscode', ...p);
const ler = (...p) => fs.readFileSync(vsc(...p), 'utf8');

// Acento ou palavra que só existe em português. "Hadouken Ensina" é nome próprio.
const PORTUGUES = /[ãõáàéíóúâêôç]|(?<![\w/.-])(de|da|em|na|para|com|sem|uso|agora|abrir|salvar|padrao|conta|janela|desligado|ligado|leitura|semana|livre|quem|fecha|painel|nada|mudou|faixa|fora|aperto|dados|ainda|modo|leve|voltar|ligar|atualizar|trocar|criar|nova|esta|salvo|desfazer|grupos|abra|despachos|negados|retrabalho|aviso|limite|acima|perto)(?![\w-])/i;
const semNomes = (s) => s.replace(/Hadouken Ensina/g, '').replace(/\.vscode\/settings\.json|\.gitignore|command:[\w.]+/g, '').replace(/"principal"/g, '');
const emIngles = (textos) => {
  for (const s of textos) assert.doesNotMatch(semNomes(s), PORTUGUES, JSON.stringify(s));
};

// As mesmas chaves e o mesmo tipo de valor, em qualquer profundidade.
const forma = (v) => (v !== null && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, forma(v[k])]))
  : typeof v);

// O objeto TEXTOS de uma página, sem rodar a página.
function textosDaPagina(arquivo) {
  const bloco = /\n  const TEXTOS = (\{\n[\s\S]*?\n  \});\n/.exec(ler('janela', arquivo));
  assert.ok(bloco, `${arquivo}: sem const TEXTOS`);
  return vm.runInNewContext(`(${bloco[1]})`);
}

// ------------------------------------------------------------------ extensão

const PAINEL = `const g = () => globalThis.hdkIdioma;
export function estadoPainel() { g().desenhos++; return { texto: 'x', nivel: 'ok', dica: '', pcts: { h5: 55, d7: 41, fable: null } }; }
export async function talvezAtualizar() { return { feito: false, motivo: 'recente' }; }
export async function ultimoEvento() { return null; }
export async function estadoVersao() { return { nova: g().nova, instalada: '1.0.0' }; }
export async function lerConfiguracao() { return { versao: 'ausente', itens: [] }; }
export async function gravarConfiguracao() { return { ok: true }; }
export async function voltarAoPadrao() { return { ok: true }; }
export async function raizDoPlugin() { return g().raiz; }
`;

async function esperar(cond, limiteMs = 10_000) {
  const fim = Date.now() + limiteMs;
  while (!cond() && Date.now() < fim) await new Promise((r) => setImmediate(r));
  return cond();
}

function ambiente(t, variaveis) {
  for (const [nome, valor] of Object.entries(variaveis)) {
    const antes = process.env[nome];
    t.after(() => { if (antes === undefined) delete process.env[nome]; else process.env[nome] = antes; });
    if (valor === undefined) delete process.env[nome];
    else process.env[nome] = valor;
  }
}

// Ativa a extensão com o plugin de verdade para o idioma (raiz = o repositório)
// e o resto falso.
async function montar(t, { idioma = 'en', raiz = repo, shim = true, doVsCode, contas = [], nova = null, pastas } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk idioma vsc '));
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk idioma casa '));
  for (const c of contas) fs.mkdirSync(path.join(casa, '.claude-contas', c), { recursive: true });
  ambiente(t, { HADOUKEN_HOME: home, HADOUKEN_IDIOMA: undefined, HOME: casa, USERPROFILE: casa, CLAUDE_CONFIG_DIR: undefined });
  const escolher = (x) => { fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ geral: { idioma: x } })); esquecerIdioma(); };
  escolher(idioma);
  fs.mkdirSync(path.join(home, 'bin'));
  if (shim) fs.writeFileSync(path.join(home, 'bin', 'painel.mjs'), PAINEL);
  globalThis.hdkIdioma = { desenhos: 0, raiz, nova };
  const { api, estado } = criar();
  if (doVsCode !== undefined) api.env = { language: doVsCode };
  estado.pastas = pastas;
  const original = Module._load;
  Module._load = function carregar(p, ...resto) { return p === 'vscode' ? api : original.call(this, p, ...resto); };
  for (const a of ['extension.cjs', 'ensina.cjs']) delete requireDaqui.cache[vsc(a)];
  const ext = requireDaqui(vsc('extension.cjs'));
  const ctx = { subscriptions: [], extensionUri: api.Uri.file(vsc()), globalState: { get: () => undefined, update: async () => {} } };
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  ext.activate(ctx);
  t.after(() => {
    for (const d of ctx.subscriptions) d.dispose();
    ext.deactivate();
    Module._load = original;
    delete globalThis.hdkIdioma;
    esquecerIdioma();
    for (const d of [home, casa]) fs.rmSync(d, { recursive: true, force: true });
  });
  const uso = estado.itens[0];
  const tique = async () => {
    const antes = globalThis.hdkIdioma.desenhos;
    t.mock.timers.tick(5_000);
    assert.ok(await esperar(() => globalThis.hdkIdioma.desenhos > antes), 'o tique não desenhou');
  };
  if (shim) assert.ok(await esperar(() => globalThis.hdkIdioma.desenhos > 0), 'o primeiro tique não desenhou');
  return { api, estado, uso, escolher, tique, home, ext };
}

test('extensão: pt e en têm as mesmas chaves', () => {
  const { api } = criar();
  const original = Module._load;
  Module._load = function carregar(p, ...resto) { return p === 'vscode' ? api : original.call(this, p, ...resto); };
  try {
    delete requireDaqui.cache[vsc('extension.cjs')];
    const { TEXTOS } = requireDaqui(vsc('extension.cjs'))._teste;
    assert.ok(Object.keys(TEXTOS.pt).length > 15);
    assert.deepEqual(forma(TEXTOS.en), forma(TEXTOS.pt));
    emIngles(Object.values(TEXTOS.en).map((v) => (typeof v === 'function' ? v('X', 'Y') : v)));
  } finally {
    Module._load = original;
  }
});

test('barra em inglês, e a troca de idioma vale no tique seguinte, sem recarregar', async (t) => {
  const m = await montar(t, { idioma: 'en' });
  assert.match(m.uso.text, /· week .*41%/);
  assert.equal(m.uso.name, 'Claude Hadouken: usage');
  emIngles([m.uso.text, m.uso.name]);
  m.escolher('pt');
  await m.tique();
  assert.match(m.uso.text, /· sem .*41%/);
  assert.equal(m.uso.name, 'Claude Hadouken: uso');
});

test('sem o plugin, vale o idioma do VS Code', async (t) => {
  const m = await montar(t, { shim: false, doVsCode: 'en' });
  assert.equal(m.uso.text, '$(pulse) Hadouken: open a Claude Code session');
});

test('sem o plugin e com o VS Code em pt-br, português', async (t) => {
  const m = await montar(t, { shim: false, doVsCode: 'pt-br' });
  assert.equal(m.uso.text, '$(pulse) Hadouken: abra uma sessão do Claude Code');
});

test('dica, menu de conta, avisos e versão nova em inglês', async (t) => {
  const projeto = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk idioma proj '));
  t.after(() => fs.rmSync(projeto, { recursive: true, force: true }));
  const m = await montar(t, { contas: ['work'], nova: '9.9.9', pastas: [{ uri: { fsPath: projeto } }] });
  assert.match(m.uso.tooltip.value, /^\*\*Account:\*\* Main · \[switch\]\(command:claudeHadouken\.conta\)/);
  assert.deepEqual(m.estado.mensagens[0], ['hadouken 9.9.9 is available', 'Update', 'Later']);
  m.estado.escolhas.push((itens) => itens.find((i) => i.nova === true));
  m.estado.digitados.push(undefined);
  await m.api.commands.executeCommand('claudeHadouken.conta');
  const [menu] = m.estado.quickPicks;
  assert.deepEqual(menu.itens.map((i) => [i.label, i.description]), [['Main', 'this window'], ['Work', undefined], ['$(add) New account…', undefined]]);
  const [caixa] = m.estado.inputBoxes;
  emIngles([m.uso.tooltip.value, ...m.estado.mensagens[0], menu.opcoes.placeHolder, ...menu.itens.map((i) => `${i.label} ${i.description ?? ''}`),
    caixa.prompt, caixa.validateInput('principal'), caixa.validateInput('work')]);
  m.escolher('pt');
  await m.tique();
  assert.match(m.uso.tooltip.value, /^\*\*Conta:\*\* Principal · \[trocar\]/);
});

test('a janela e o Ensina nascem com o lang certo e o estado leva o idioma', async (t) => {
  const m = await montar(t);
  await m.api.commands.executeCommand('claudeHadouken.abrirJanela');
  await m.api.commands.executeCommand('claudeHadouken.abrirEnsina');
  const [janela, ensina] = m.estado.paineis;
  assert.match(janela.webview.html, /<html lang="en">/);
  assert.match(ensina.webview.html, /<html lang="en">/);
  await janela.receber({ tipo: 'pronto' });
  assert.equal(janela.enviadas.at(-1).idioma, 'en');
  assert.equal(janela.enviadas.at(-1).conta, 'Main');
  await janela.receber({ tipo: 'salvar', mudancas: { 'x.y': 1 }, versao: 'ausente' });
  emIngles(janela.enviadas.at(-1).erros.map((e) => e.texto));
});

// ------------------------------------------------------------------- páginas

// Um DOM só com o que as duas páginas usam, montado do HTML delas.
function pagina(html, js, lang) {
  const porId = new Map();
  class No {
    constructor(tag) {
      this.tag = tag; this.atributos = new Map(); this.childNodes = []; this.ouvintes = {}; this.dataset = {}; this.style = {}; this.value = '';
      const classes = new Set();
      this.classList = { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) };
    }
    setAttribute(k, v) {
      this.atributos.set(k, String(v));
      if (k === 'id') porId.set(String(v), this);
      if (k === 'hidden') this.hidden = true;
      if (k.startsWith('data-')) this.dataset[k.slice(5)] = String(v);
    }
    getAttribute(k) { return this.atributos.get(k) ?? null; }
    adotar(x) { return typeof x === 'string' ? { nodeValue: x } : x; }
    append(...n) { this.childNodes.push(...n.map((x) => this.adotar(x))); }
    prepend(...n) { this.childNodes.unshift(...n.map((x) => this.adotar(x))); }
    replaceChildren(...n) { this.childNodes = n.map((x) => this.adotar(x)); }
    get firstChild() { return this.childNodes[0] ?? null; }
    get textContent() { return this.childNodes.map((c) => (c instanceof No ? c.textContent : c.nodeValue)).join(''); }
    set textContent(v) { this.childNodes = String(v) === '' ? [] : [{ nodeValue: String(v) }]; }
    addEventListener(tipo, fn) { this.ouvintes[tipo] = fn; }
    todos() { return this.childNodes.filter((c) => c instanceof No).flatMap((c) => [c, ...c.todos()]); }
    querySelectorAll(s) {
      const papel = /^\[role=(\w+)\]$/.exec(s);
      return this.todos().filter((n) => (papel ? n.getAttribute('role') === papel[1] : n.tag === s));
    }
    contains(n) { return n === this || this.todos().includes(n); }
    focus() {}
    scrollIntoView() {}
  }
  const raiz = new No('html');
  const pilha = [raiz];
  for (const [, fim, tag, resto, texto] of html.replace(/<!doctype html>/i, '').matchAll(/<(\/?)([a-z0-9]+)((?:"[^"]*"|[^>"])*)>|([^<]+)/gi)) {
    if (texto !== undefined) { if (texto.trim() !== '') pilha.at(-1).append(texto); continue; }
    if (tag === 'html') { continue; }
    if (fim !== '') { pilha.pop(); continue; }
    const no = new No(tag);
    for (const [, k, v] of resto.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) no.setAttribute(k, v ?? '');
    pilha.at(-1).append(no);
    if (!['meta', 'link', 'img', 'br'].includes(tag)) pilha.push(no);
  }
  const janelaOuvintes = {};
  const enviadas = [];
  const document = {
    documentElement: { lang },
    body: raiz,
    activeElement: null,
    getElementById: (id) => porId.get(id) ?? null,
    createElement: (tag) => new No(tag),
    querySelector: (s) => (s === '.bola' ? raiz.todos().find((n) => n.getAttribute('class') === 'bola') ?? null : raiz.querySelectorAll(s)[0] ?? null),
    querySelectorAll: (s) => raiz.querySelectorAll(s),
  };
  vm.runInNewContext(js, {
    document,
    window: { addEventListener: (tipo, fn) => { janelaOuvintes[tipo] = fn; }, matchMedia: () => ({ matches: true }) },
    acquireVsCodeApi: () => ({ getState: () => undefined, setState() {}, postMessage: (x) => enviadas.push(x) }),
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, Intl,
  });
  // Tudo que a pessoa lê ou ouve: texto e os atributos falados.
  const tela = () => [...raiz.querySelectorAll('title'), ...raiz.todos()].flatMap((n) => [
    ...n.childNodes.filter((c) => !(c instanceof No)).map((c) => c.nodeValue),
    ...['aria-label', 'aria-valuetext', 'title', 'placeholder', 'alt'].map((k) => n.getAttribute(k) ?? ''),
  ]).filter((s) => s.trim() !== '');
  return { document, tela, enviadas, id: (x) => porId.get(x), receber: (data) => janelaOuvintes.message({ data }) };
}

// O que a extensão manda à janela, com os textos que vêm do plugin no idioma dele.
const estadoDaJanela = (idioma) => {
  const en = idioma === 'en';
  const item = (id, grupo, tipo, mais) => ({ id, grupo, tipo, rotulo: id, unidade: '', valor: true, padrao: true, aperto: null, frouxo: null, ...mais });
  return {
    tipo: 'estado', idioma, versaoInstalada: '1.0.0', versaoNova: '9.9.9', conta: en ? 'Main' : 'Principal', movimentoReduzido: true,
    painel: {
      pcts: { h5: 91, d7: 76, fable: null },
      dica: en
        ? '**Session (5h):** 91% · resets 17:20\n\n**Week (all models):** 76%\n\n**Week (Fable):** no reading'
        : '**Sessão (5h):** 91% · reinicia 17:20\n\n**Semana (todos os modelos):** 76%\n\n**Semana (Fable):** sem leitura',
    },
    roteamento: { porAgente: [{ agente: 'x', despachos: 1, negados: 0, retrabalhos: 0 }] },
    saude: {
      idadeMs: 30_000, leve: true, ateMs: new Date(2026, 9, 20, 15, 30).getTime(), acaoLeve: 'ligar', resumo: '',
      medidas: [{ chave: 'ram', rotulo: 'RAM', pct: 90, valor: '90%', urgencia: 'atencao' }, { chave: 'gpu', rotulo: 'GPU', pct: null, valor: '90 °C', urgencia: 'urgente' }],
      sugestoes: [{ nome: 'chrome', rssBytes: 1.5 * 1024 ** 3 }],
    },
    config: {
      versao: idioma,
      itens: [
        item('geral.idioma', 'geral', 'opcao', { rotulo: 'Language', valor: 'en', padrao: 'en', opcoes: { en: 'English' } }),
        item('guarda.teto5h', 'guarda', 'inteiro', { rotulo: '5h cap', valor: 80, padrao: 90, min: 10, max: 99, unidade: '%', frouxo: 'maior', aperto: 70 }),
        item('protecoes.hooks', 'protecoes', 'booleano', { rotulo: 'Hold hook changes' }),
        item('guarda.interromper', 'guarda', 'booleano', { rotulo: 'Stop on quota', valor: false }),
      ],
    },
  };
};

test('janela: pt e en têm as mesmas chaves, e o português é o que o HTML já traz', () => {
  const { pt, en } = textosDaPagina('janela.js');
  assert.deepEqual(forma(en), forma(pt));
  assert.equal(pt.lang, 'pt-BR');
  const antes = pagina(ler('janela', 'index.html'), '', 'pt-BR').tela();
  const p = pagina(ler('janela', 'index.html'), ler('janela', 'janela.js'), 'pt-BR');
  for (const s of antes.filter((x) => /[a-z]{3}/i.test(x))) assert.ok(p.tela().some((x) => x.trim() === s.trim()), `o script mudou o português: ${s}`);
});

test('janela em inglês sem palavra em português, e a troca de idioma vale sem recarregar', () => {
  const p = pagina(ler('janela', 'index.html'), ler('janela', 'janela.js'), 'en');
  emIngles(p.tela());
  p.receber(estadoDaJanela('en'));
  const en = p.tela();
  emIngles(en);
  assert.ok(en.includes('Refresh usage now'));
  assert.ok(en.includes('91% · resets 17:20'), 'o detalhe da janela casa pela posição, não pelo rótulo');
  assert.ok(en.includes('chrome: 1.5 GB'));
  assert.ok(en.includes('Guard'), 'nome de aba');
  for (const motivo of ['mudou', 'invalido', 'erro']) {
    p.receber({ tipo: 'recusado', motivo });
    emIngles([p.id('motivo-salvar').textContent]);
  }
  p.receber(estadoDaJanela('pt'));
  assert.equal(p.document.documentElement.lang, 'pt-BR');
  const pt = p.tela();
  for (const s of ['Atualizar uso agora', 'Guarda', '91% · reinicia 17:20', 'chrome: 1,5 GB']) assert.ok(pt.includes(s), s);
  p.receber(estadoDaJanela('en'));
  emIngles(p.tela());
});

test('Ensina: sem plugin ou com plugin antigo, o aviso sai no idioma com que a página nasceu', () => {
  for (const tipo of ['sem-plugin', 'plugin-antigo']) {
    const p = pagina(ler('janela', 'ensina.html'), ler('janela', 'ensina.js'), 'en');
    p.receber({ tipo });
    emIngles([p.id('vazio').textContent]);
    assert.notEqual(p.id('vazio').textContent, '');
  }
  const { pt, en } = textosDaPagina('ensina.js');
  assert.deepEqual(forma(en), forma(pt));
});

// ----------------------------------------------------------------- manifesto

test('nome da extensão e títulos dos comandos: %chave% com inglês padrão e português no pt-br', () => {
  const pacote = JSON.parse(ler('package.json'));
  const en = JSON.parse(ler('package.nls.json'));
  const pt = JSON.parse(ler('package.nls.pt-br.json'));
  assert.deepEqual(Object.keys(pt).sort(), Object.keys(en).sort());
  const chaves = pacote.contributes.commands.map((c) => /^%(.+)%$/.exec(c.title)?.[1]);
  const daExtensao = [pacote.displayName, pacote.description].map((v) => /^%(.+)%$/.exec(v)?.[1]);
  const icones = Object.values(pacote.contributes.icons).map((i) => /^%(.+)%$/.exec(i.description)?.[1]);
  assert.deepEqual([...chaves, ...daExtensao, ...icones].sort(), Object.keys(en).sort());
  emIngles(Object.values(en));
  for (const k of icones) assert.notEqual(en[k], pt[k], k);
  assert.deepEqual(chaves.map((k) => pt[k]), [
    'Claude Hadouken: atualizar uso agora', 'Claude Hadouken: abrir a janela', 'Hadouken Ensina', 'Claude Hadouken: conta desta janela',
  ]);
});

// Depende de src/painel: sem os dois arquivos no .vsix, o VS Code mostra "%chave%".
test('o instalador leva os package.nls no .vsix', async (t) => {
  const { instalarPainel } = await import('../src/painel/instalar-painel.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk idioma vsix '));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  await instalarPainel({ dir, raizPlugin: repo, achar: () => null });
  const pasta = path.join(dir, 'painel');
  const vsix = fs.readdirSync(pasta).find((n) => n.endsWith('.vsix'));
  assert.ok(vsix, 'o .vsix não foi montado');
  const bytes = fs.readFileSync(path.join(pasta, vsix));
  for (const nome of ['extension/package.nls.json', 'extension/package.nls.pt-br.json']) assert.ok(bytes.includes(nome), nome);
});
