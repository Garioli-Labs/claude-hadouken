import './em-portugues.js';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as api from '../src/uso/painel-api.js';
import { criarPainel, podeAbrir, rodarPainel } from '../src/zed/painel.js';
import { desenhar, limpo, quebrar } from '../src/zed/tela.js';

// O painel no terminal do Zed (v1.2.0): a tela, o teclado e o fim dele.

const semCor = (s) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ''); // eslint-disable-line no-control-regex
const LICAO = { chave: 'k1', id: 'tempo-limite', nome: 'Tempo limite', porque: 'Espera para sempre.', naoVale: null, fonte: 'Release It!', arquivo: 'a.js', linha: 3, antes: 'x', depois: 'y' };

// A API de verdade, com a gravação numa pasta só do teste; uso e lições, falsos.
function montar(t, mais = {}) {
  const raiz = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-zed-')));
  const antes = process.env.HADOUKEN_HOME;
  process.env.HADOUKEN_HOME = path.join(raiz, 'dados');
  t.after(() => {
    if (antes === undefined) delete process.env.HADOUKEN_HOME; else process.env.HADOUKEN_HOME = antes;
    fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  const pasta = path.join(raiz, 'proj');
  fs.mkdirSync(process.env.HADOUKEN_HOME);
  fs.mkdirSync(pasta);
  fs.writeFileSync(path.join(pasta, 'a.js'), 'y');
  const chamadas = [];
  const anotar = (nome, r) => (...args) => { chamadas.push([nome, ...args]); return typeof r === 'function' ? r(...args) : r; };
  const licoes = [{ ...LICAO, caminho: path.join(pasta, 'a.js') }, { ...LICAO, chave: 'k2', id: 'outra', nome: 'Outra', caminho: path.join(raiz, 'fora.js') }];
  const m = {
    ...api,
    estadoPainel: () => ({ pcts: { h5: 95, d7: 40, fable: null }, texto: 'x', nivel: 'ok', dica: '**Sessão (5h):** 95% · reinicia 12:00\n\n**Semana (todos os modelos):** 40%\n\n**Semana (Fable):** sem leitura' }),
    talvezAtualizar: anotar('uso', async () => ({ motivo: 'ok' })), estadoSaude: async () => null, estadoVersao: async () => ({ instalada: '1.2.0', nova: null }),
    ensinaEstado: anotar('ensina', async () => ({ idioma: 'pt', licoes })), ensinaSabida: anotar('sabida', true), ensinaFechar: anotar('fechar', undefined),
    ...mais,
  };
  const relogio = { ms: 1_000_000 };
  const abertos = [];
  const carregador = { carregar: async (forcar) => (mais.semPlugin && !(forcar && mais.voltou) ? null : m), trocarSeShimMudou() {} };
  const deps = { pasta, carregador, agora: () => relogio.ms, abrir: async (...a) => { abertos.push(a); return true; } };
  const p = criarPainel({ ...deps, mudou() {} });
  const teclas = async (...nomes) => { for (const k of nomes) await p.tecla(typeof k === 'string' ? { name: k, sequence: k } : k); };
  const ver = (colunas = 90, linhas = 60) => desenhar(p.tela, { colunas, linhas }).map(semCor).join('\n');
  const guardado = () => JSON.parse(fs.readFileSync(path.join(process.env.HADOUKEN_HOME, 'config.json'), 'utf8'));
  return { p, m, teclas, ver, chamadas, relogio, abertos, guardado, pasta, deps };
}

test('limites: cada janela com a medida, o aviso em texto e o detalhe sem repetir a porcentagem', async (t) => {
  const { p, ver } = montar(t);
  await p.tique();
  const tela = ver();
  assert.match(tela, /HADOUKEN 1\.2\.0/);
  assert.match(tela, /Sessão \(5h\) {2}95% · acima do limite\n █{29}░\n reinicia 12:00\n/);
  assert.match(tela, /Semana \(todos os modelos\) {2}40%\n █{12}░{18}\n \n/);
  assert.match(tela, /Semana \(Fable\) {2}—\n ░{30}\n sem leitura/);
});

test('sem o plugin: a tela diz o que fazer, e nenhuma tecla quebra', async (t) => {
  const { p, ver, teclas } = montar(t, { semPlugin: true });
  await p.tique();
  assert.match(ver(), /Abra uma sessão do Claude Code/);
  for (const aba of ['', 'right', 'right']) await teclas(...[aba, 'u', 'l', 'up', 'down', 'pagedown', 'end', 'return', 'space', 'p', 'z', 's', 't'].filter(Boolean));
  assert.match(ver(), /Abra uma sessão do Claude Code/);
});

test('sem o plugin: o rodapé só oferece tentar de novo, e u tenta na hora', async (t) => {
  const { p, ver, teclas } = montar(t, { semPlugin: true, voltou: true });
  await p.tique();
  await teclas('right');
  assert.match(ver(), /começar\.\n[^←]*u tenta de novo · q fecha$/);
  await teclas('u');
  assert.match(ver(), /❯ Idioma do Hadouken/);
});

test('configuração: Enter liga e desliga na hora, e z desfaz', async (t) => {
  const { p, ver, teclas, guardado } = montar(t);
  await p.tique();
  await teclas('right', 'pagedown');
  assert.match(ver(), /❯ Guarda ligada +ligado/);
  await teclas('return');
  assert.equal(guardado().guarda.ligada, false);
  assert.match(ver(), /❯ Guarda ligada +desligado/);
  assert.match(ver(), /mais frouxo/);
  await teclas('z');
  assert.notEqual(guardado().guarda?.ligada, false);
  assert.match(ver(), /❯ Guarda ligada +ligado[\s\S]*Desfeito/);
});

test('trocar de aba leva o aviso e o desfazer embora', async (t) => {
  const { p, ver, teclas, guardado } = montar(t);
  await p.tique();
  await teclas('right', 'pagedown', 'return', 'right');
  assert.doesNotMatch(ver(), /mais frouxo/);
  await teclas('z');
  assert.equal(guardado().guarda.ligada, false);
});

test('arquivo solto aberto no Zed: vale a pasta dele', async (t) => {
  const { deps, pasta, chamadas } = montar(t);
  const p = criarPainel({ ...deps, pasta: path.join(pasta, 'a.js'), mudou() {} });
  await p.tique();
  await p.tecla({ name: 'left', sequence: 'left' });
  assert.deepEqual(chamadas.find(([n]) => n === 'ensina')[1].pastas, [pasta]);
});

test('configuração: número só grava no Enter; Esc cancela; fora da faixa diz qual é', async (t) => {
  const { p, ver, teclas, guardado } = montar(t);
  await p.tique();
  await teclas('right', 'pagedown', 'down', 'down', 'down', 'return');
  assert.match(ver(), /❯ Teto da janela de 5 h +90▏/);
  await teclas('backspace', 'backspace', 'q', '8', '0');
  assert.match(ver(), /80▏/);
  assert.equal(fs.existsSync(path.join(process.env.HADOUKEN_HOME, 'config.json')), false);
  await teclas('escape');
  assert.match(ver(), /❯ Teto da janela de 5 h +90%/);
  await teclas('return', 'backspace', 'backspace', '8', '0', 'return');
  assert.equal(guardado().guarda.teto5h, 80);
  await teclas('return', 'backspace', 'backspace', '7', 'return');
  assert.equal(guardado().guarda.teto5h, 80);
  assert.match(ver(), /50/, 'o erro traz a faixa');
  await teclas('p');
  assert.match(ver(), /❯ Teto da janela de 5 h +90%/);
});

test('configuração: opção passa para a próxima; mudança feita em outro lugar não é atropelada', async (t) => {
  const { p, ver, teclas, guardado } = montar(t);
  await p.tique();
  await teclas('right', 'return');
  assert.ok(['pt', 'en'].includes(guardado().geral.idioma));
  const outra = { ...guardado(), guarda: { ligada: false } };
  fs.writeFileSync(path.join(process.env.HADOUKEN_HOME, 'config.json'), JSON.stringify(outra));
  await teclas('return');
  assert.deepEqual(guardado(), outra);
  assert.match(ver(), /mudou em outro lugar/);
});

test('aprendizado: usa a gravação própria dele', async (t) => {
  const pedidos = [];
  const { p, teclas, ver } = montar(t, { ligarAprendizado: async (o) => { pedidos.push(o); return { ok: true }; } });
  await p.tique();
  p.tela.ui.ajuste = 'aprendizado.ligado';
  await teclas('right', 'return');
  assert.deepEqual(pedidos, [{ superficie: 'zed' }]);
  assert.match(ver(), /Salvo\./);
});

test('ensina: só fica aberto enquanto a aba dele está na tela', async (t) => {
  const { p, chamadas, teclas, ver, pasta } = montar(t);
  await p.tique();
  assert.equal(chamadas.some(([n]) => n === 'ensina'), false);
  await teclas({ name: 'tab', shift: true });
  const [, pedido] = chamadas.find(([n]) => n === 'ensina');
  assert.deepEqual({ ...pedido, janela: 0 }, { pastas: [pasta], janela: 0, visivel: true });
  assert.match(pedido.janela, /^zed-\d+-[0-9a-f]{8}$/);
  assert.match(ver(), /❯ Tempo limite[\s\S]*a\.js:3[\s\S]*Antes\n - x[\s\S]*Depois\n \+ y[\s\S]*De onde vem\n Release It!/);
  await teclas('left');
  assert.deepEqual(chamadas.at(-1), ['fechar', pedido.janela]);
  await p.fechar();
  assert.equal(chamadas.filter(([n]) => n === 'fechar').length, 1);
});

test('ensina: abre no código só arquivo do projeto; já sei, desfazer e rever', async (t) => {
  const { p, chamadas, teclas, ver, abertos, pasta } = montar(t);
  await p.tique();
  await teclas('left', 'return');
  assert.deepEqual(abertos, [[path.join(pasta, 'a.js'), 3]]);
  await teclas('down', 'return');
  assert.equal(abertos.length, 1);
  assert.match(ver(), /Não deu para abrir a\.js/);
  await teclas('s', 'z', 't');
  assert.deepEqual(chamadas.filter(([n]) => n === 'sabida').map((c) => c.slice(1)), [['outra', true], ['outra', false], [null, false]]);
});

test('ensina sem projeto aberto diz o que fazer', async (t) => {
  const { deps } = montar(t);
  const p = criarPainel({ ...deps, pasta: null, mudou() {} });
  await p.tique();
  await p.tecla({ name: 'left' });
  assert.match(desenhar(p.tela, { colunas: 80, linhas: 24 }).map(semCor).join('\n'), /pela pasta de um projeto/);
});

test('uso: lido sozinho no máximo a cada 30 s; u lê na hora', async (t) => {
  const { p, chamadas, relogio, teclas } = montar(t);
  const lidos = () => chamadas.filter(([n]) => n === 'uso').map((c) => c[1]);
  await p.tique();
  relogio.ms += 29_000;
  await p.tique();
  assert.deepEqual(lidos(), [{}]);
  relogio.ms += 1_000;
  await p.tique();
  assert.deepEqual(lidos(), [{}, {}]);
  await teclas('u');
  await new Promise((r) => { setImmediate(r); });
  assert.deepEqual(lidos(), [{}, {}, { forcar: true }]);
});

test('tela: cabe em qualquer tamanho, e texto de fora não leva controle ao terminal', async (t) => {
  const mau = 'a\x1b]0;x\x07b\u202ec\x9bd\r\ne';
  const { p } = montar(t);
  await p.tique();
  p.tela.licoes = [{ ...LICAO, nome: mau, porque: `${mau} ${'z'.repeat(300)}`, naoVale: mau, fonte: mau, arquivo: mau, antes: mau, depois: mau }];
  for (const aba of ['limites', 'config', 'ensina']) {
    p.tela.ui.aba = aba;
    for (const [colunas, linhas] of [[200, 60], [80, 24], [40, 15], [26, 9], [10, 3]]) {
      const tela = desenhar(p.tela, { colunas, linhas });
      assert.ok(tela.length <= linhas, `${aba} ${colunas}x${linhas}`);
      const cru = tela.map(semCor).join('');
      assert.doesNotMatch(cru, /[\u0000-\u001f\u007f-\u009f\u202e]/); // eslint-disable-line no-control-regex
      for (const l of tela) assert.ok([...semCor(l)].length <= Math.max(26, colunas) + 1 || aba === 'limites' || /Limites/.test(l), `${aba} ${colunas}: ${semCor(l)}`);
    }
  }
  assert.equal(limpo(null), '');
  assert.deepEqual(quebrar('um dois três', 7), ['um dois', 'três']);
  assert.deepEqual(quebrar('abcdefghij k', 4), ['abcd', 'efgh', 'ij k']);
});

test('dentro do Claude Code, ou sem terminal, não abre', async () => {
  const tty = { isTTY: true };
  assert.equal(podeAbrir({ entrada: tty, saida: tty, env: {} }), true);
  assert.equal(podeAbrir({ entrada: tty, saida: tty, env: { CLAUDECODE: '1' } }), false);
  assert.equal(podeAbrir({ entrada: {}, saida: tty, env: {} }), false);
  assert.equal(podeAbrir({ entrada: tty, saida: {}, env: {} }), false);
  const cli = fileURLToPath(new URL('../src/cli.js', import.meta.url));
  assert.throws(() => execFileSync(process.execPath, [cli, 'zed', 'painel'], { stdio: ['ignore', 'pipe', 'pipe'] }), (e) => e.status === 1 && /só abre num terminal/.test(e.stdout));
});

for (const [como, sair] of [['q', (e) => e.write('q')], ['Ctrl+C', (e) => e.write('\x03')], ['terminal fechado', (e) => e.end()]]) {
  test(`fim por ${como}: fecha o Ensina e devolve o terminal como estava`, async (t) => {
    const { deps, chamadas } = montar(t);
    const entrada = Object.assign(new PassThrough(), { isTTY: true, modos: [], setRawMode(x) { this.modos.push(x); } });
    const saida = Object.assign(new PassThrough(), { isTTY: true, columns: 80, rows: 12 });
    let escrito = '';
    saida.on('data', (d) => { escrito += d; });
    const fim = rodarPainel({ ...deps, entrada, saida, env: {}, tiqueMs: 20 });
    entrada.write('\x1b[D');
    while (!/Tempo limite/.test(escrito)) await new Promise((r) => { setTimeout(r, 10); });
    sair(entrada);
    assert.equal(await fim, true);
    assert.equal(chamadas.at(-1)[0], 'fechar');
    for (const quadro of escrito.split('\x1b[H').slice(1)) assert.ok(quadro.split('\r\n').length <= 11, 'a última linha do terminal fica livre');
    assert.deepEqual(entrada.modos, [true, false]);
    assert.ok(escrito.startsWith('\x1b[?1049h\x1b[?25l\x1b[?7l') && escrito.endsWith('\x1b[?7h\x1b[?25h\x1b[?1049l'));
  });
}

// Bytes de verdade: o readline entrega o Esc sozinho com meta ligado.
test('teclado de verdade: Esc cancela a edição, e Ctrl+C sai sem esperar o que está em curso', async (t) => {
  const { deps } = montar(t);
  const entrada = Object.assign(new PassThrough(), { isTTY: true, setRawMode() {} });
  const saida = Object.assign(new PassThrough(), { isTTY: true, columns: 100, rows: 40 });
  let escrito = '';
  saida.on('data', (d) => { escrito += d; });
  const ate = async (re) => { for (let n = 0; !re.test(escrito.split('\x1b[H').at(-1).replace(/\x1b\[[\d;?]*[A-Za-z]/g, '')); n += 1) { assert.ok(n < 500, `nunca apareceu ${re}`); await new Promise((r) => { setTimeout(r, 10); }); } };
  let soltar;
  const fim = rodarPainel({ ...deps, abrir: () => new Promise((r) => { soltar = r; }), entrada, saida, env: {}, tiqueMs: 20 });
  t.after(() => entrada.destroy()); // se algo falhar, o painel fecha
  await ate(/[█░]/);
  for (const [bytes, chega] of [['\x1b[C', /❯/], ['\x1b[6~\x1b[B\x1b[B\x1b[B', /❯ Teto da janela de 5 h/]]) { entrada.write(bytes); await ate(chega); }
  entrada.write('\r');
  await ate(/▏/);
  entrada.write('\x1b');
  await ate(/❯ Teto da janela de 5 h +90%/);
  entrada.write('\x1b[C');
  await ate(/Tempo limite/);
  entrada.write('\r');
  while (soltar === undefined) await new Promise((r) => { setTimeout(r, 10); });
  entrada.write('\x03');
  assert.equal(await fim, true);
  soltar(true);
  await new Promise((r) => { setTimeout(r, 30); });
  assert.ok(escrito.endsWith('\x1b[?1049l'), 'nada é escrito depois de devolver o terminal');
});
