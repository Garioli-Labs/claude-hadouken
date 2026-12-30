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
import { abrirNoZed, criarPainel, podeAbrir, rodarPainel } from '../src/zed/painel.js';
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
  const cru = (colunas = 90, linhas = 60) => desenhar(p.tela, { colunas, linhas }).join('\n');
  return { p, m, teclas, ver, cru, chamadas, relogio, abertos, guardado, pasta, deps, mais };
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
  soltar(false); // daria um aviso na tela
  await new Promise((r) => { setTimeout(r, 30); });
  assert.ok(escrito.endsWith('\x1b[?1049l'), 'nada é escrito depois de devolver o terminal');
});

// ------------------------------------------------ o que a mutação mostrou sem prova
const VERMELHO = '\x1b[1;31m';
const AMARELO = '\x1b[33m';
const SAUDE = {
  leve: false, ateMs: null, acaoLeve: 'ligar', sugestoes: [{ nome: 'Chrome', rssBytes: 2 * 1024 ** 3 }],
  medidas: [{ chave: 'ram', rotulo: 'Memória', valor: '15 de 16 GB', pct: 90, urgencia: 'urgente' }, { chave: 'cpu', rotulo: 'Processador', valor: 'livre', urgencia: 'calma' }],
};

test('limites: o PC agora, com medida, sugestão e o modo leve que l liga e desliga', async (t) => {
  let saude = SAUDE;
  const pedidos = [];
  const { p, ver, teclas } = montar(t, {
    estadoSaude: async () => saude,
    mudarModo: async (ligar) => { pedidos.push(ligar); saude = ligar ? { ...SAUDE, leve: true, ateMs: new Date(2026, 0, 2, 3, 4).getTime(), acaoLeve: 'desligar', sugestoes: [] } : { ...SAUDE, medidas: [], sugestoes: [], acaoLeve: null }; },
  });
  await p.tique();
  assert.match(ver(), /\n PC agora\n Memória {2}15 de 16 GB · acima do limite\n █{27}░{3}\n Processador {2}livre\n \n Fechar libera memória \(quem fecha é você\): Chrome 2\.0 GB\n \n Modo normal\.\n/);
  assert.match(ver(), /l liga o modo leve por 4 h/);
  await teclas('l');
  assert.match(ver(), /livre\n \n Modo leve até 03:04: o Claude trabalha em série\.\n/);
  assert.match(ver(), /l volta ao normal/);
  await teclas('l');
  assert.match(ver(), /PC agora\n A leitura do PC vem com o Claude Code aberto, que o lê a cada minuto\.\n \n Modo normal\.\n/);
  await teclas('l');
  assert.deepEqual(pedidos, [true, false], 'sem ação a oferecer, l não faz nada');
  p.tela.estado.saude.leve = true;
  assert.match(ver(), /Modo normal\./, 'sem hora de fim não há o que prometer');
});

test('v1.2.1: no plano sem a janela de 5 h, a linha dela não aparece; sem leitura nenhuma, aparece', async (t) => {
  const dica = '**Semana (todos os modelos):** 41% · reinicia dom 06:00\n\n**Semana (Fable):** 6%';
  const ultra = montar(t, { estadoPainel: () => ({ pcts: { d7: 41, fable: 6 }, texto: 'x', nivel: 'ok', dica }) });
  await ultra.p.tique();
  assert.doesNotMatch(ultra.ver(), /Sessão \(5h\)/);
  assert.match(ultra.ver(), /Semana \(todos os modelos\) {2}41%\n █+░+\n reinicia dom 06:00\n/);
  const pro = montar(t, { estadoPainel: () => ({ pcts: { h5: null, d7: 41, fable: 6 }, texto: 'x', nivel: 'ok', dica: '' }) });
  await pro.p.tique();
  assert.match(pro.ver(), /Sessão \(5h\) {2}—/);
  const nada = montar(t, { estadoPainel: () => ({ texto: 'x', nivel: 'sem-leitura', dica: '' }) });
  await nada.p.tique();
  assert.match(nada.ver(), /Sessão \(5h\) {2}—/);
});

test('limites: o aviso começa em 75 e muda em 90', async (t) => {
  const { p, ver } = montar(t, { estadoPainel: () => ({ pcts: { h5: 90, d7: 75, fable: 74 }, texto: 'x', nivel: 'ok', dica: '' }) });
  await p.tique();
  assert.match(ver(), /90% · acima do limite[\s\S]*75% · perto do limite[\s\S]*74%\n/);
});

test('u: avisa enquanto lê, tira o aviso no fim e passa o motivo à tela', async (t) => {
  let acabar;
  const motivos = [];
  const { p, ver, teclas, m } = montar(t, { talvezAtualizar: async ({ forcar }) => (forcar ? new Promise((r) => { acabar = r; }) : { motivo: 7 }) });
  const { estadoPainel } = m;
  m.estadoPainel = (o) => { motivos.push(o.ultimoMotivo); return estadoPainel(o); };
  await p.tique();
  await teclas('u');
  assert.match(ver(), /Lendo o uso…/);
  while (acabar === undefined) await new Promise((r) => { setImmediate(r); });
  acabar({ motivo: 'sem-login' });
  while (/Lendo o uso…/.test(ver())) await new Promise((r) => { setImmediate(r); });
  while (motivos.at(-1) === undefined) await new Promise((r) => { setImmediate(r); });
  assert.deepEqual([...new Set(motivos)], [undefined, 'sem-login'], 'motivo que não é texto não passa');
});

test('aviso e estado: o aviso sai em 15 s e o estado é relido a cada 5 s', async (t) => {
  let lidos = 0;
  const { p, ver, cru, teclas, relogio } = montar(t, { estadoVersao: async () => { lidos += 1; return { instalada: '1.2.0', nova: null }; } });
  await p.tique();
  await new Promise((r) => { setImmediate(r); });
  await p.tique();
  const antes = lidos;
  relogio.ms += 4_999;
  await p.tique();
  assert.equal(lidos, antes);
  relogio.ms += 1;
  await p.tique();
  assert.equal(lidos, antes + 1);
  await teclas('z');
  assert.doesNotMatch(ver(), /Desfeito|Não deu/, 'nada a desfazer: z não diz nada');
  await teclas('right', 'pagedown', 'return');
  assert.ok(cru().includes(`${AMARELO}Salvo, e já vale.`));
  relogio.ms += 14_999;
  await p.tique();
  assert.match(ver(), /Salvo, e já vale/);
  relogio.ms += 1;
  await p.tique();
  assert.doesNotMatch(ver(), /Salvo, e já vale/);
});

test('o plugin some no meio: nenhuma tecla quebra, grava nem diz que gravou', async (t) => {
  const { p, ver, cru, teclas, chamadas, mais, deps } = montar(t, { estadoSaude: async () => SAUDE });
  const pedidos = [];
  const { carregar } = deps.carregador;
  deps.carregador.carregar = (forcar) => { pedidos.push(forcar); return carregar(forcar); };
  await p.tique();
  await teclas('left');
  mais.semPlugin = true;
  chamadas.length = 0;
  await teclas('s');
  assert.ok(cru().includes(`${VERMELHO}Não deu para salvar agora.`));
  assert.doesNotMatch(ver(), /não explico mais/);
  await teclas('t', 'left', 'return', 'space', 'end', 'p', 'left');
  assert.doesNotMatch(ver(), /Salvo/);
  await teclas('u');
  assert.doesNotMatch(ver(), /Lendo o uso/);
  await teclas('l');
  assert.deepEqual(chamadas.filter(([n]) => n === 'sabida' || n === 'uso'), []);
  assert.equal(fs.existsSync(path.join(process.env.HADOUKEN_HOME, 'config.json')), false);
  assert.equal(pedidos.includes(true), false, 'só o u da tela sem plugin força a carga');
});

test('configuração: a lista inteira, com grupos, opção por extenso, faixa, aperto e o que mudou em destaque', async (t) => {
  const { p, m, ver, cru, teclas } = montar(t);
  const { lerConfiguracao } = m;
  m.lerConfiguracao = async () => { const c = await lerConfiguracao(); Object.assign(c.itens.find((i) => i.id === 'guarda.teto5h'), { aperto: 85, valor: 88 }); return c; };
  await p.tique();
  await teclas('right');
  const linhas = ver(90, 200).split('\n').map((l) => l.slice(1));
  const grupos = ['Geral', 'Guarda', 'Barra', 'Alertas', 'Qualidade', 'Aprendizado', 'Painel', 'Roteamento', 'Proteções', 'Saúde'].filter((g) => linhas.includes(g));
  assert.ok(grupos.length > 5);
  assert.deepEqual(linhas.filter((l) => /^\p{L}+$/u.test(l)), grupos, 'cada grupo uma vez, na ordem');
  assert.equal(linhas.indexOf('Geral'), 3, 'sem linha vazia antes do primeiro');
  assert.match(linhas[linhas.indexOf('Guarda') + 1], /^ {2}Guarda ligada /);
  for (const g of grupos.slice(1)) assert.equal(linhas[linhas.indexOf(g) - 1], '', g);
  assert.match(ver(90, 200), /❯ Idioma do Hadouken +o do sistema\n[\s\S]*\n Padrão: o do sistema\n/);
  assert.match(cru(90, 200), /Teto da janela de 5 h +\x1b\[38;5;39m88%/); // eslint-disable-line no-control-regex
  assert.match(cru(90, 200), /Guarda ligada +\x1b\[2mligado/); // eslint-disable-line no-control-regex
  p.tela.ui.ajuste = 'guarda.teto5h';
  assert.match(ver(), /\n Padrão: 90% · de 50 a 100% · o aprendizado apertou para 85%\n/);
  assert.match(cru(), /48;5;26m Configuração /);
  assert.doesNotMatch(cru(), /48;5;26m (Limites|Ensina) /);
  assert.match(ver(), /←→ troca de aba · ↑↓ escolhe/);
  await teclas('return');
  assert.match(ver(), /\n Enter grava · Esc cancela$/);
});

test('configuração que não deu para ler: a tela diz, e nenhuma tecla quebra', async (t) => {
  const { p, ver, teclas } = montar(t, { lerConfiguracao: async () => null });
  await p.tique();
  await teclas('right', 'down', 'pagedown', 'return', 'space', 'p');
  assert.match(ver(), /Não deu para ler a configuração/);
});

test('configuração: o cursor para nas duas pontas', async (t) => {
  const { p, ver, teclas } = montar(t);
  await p.tique();
  const cursor = () => /❯ .*/.exec(ver(90, 200))[0];
  await teclas('right');
  const primeiro = cursor();
  await teclas('up', 'pageup');
  assert.equal(cursor(), primeiro);
  await teclas('end');
  const ultimo = cursor();
  assert.notEqual(ultimo, primeiro);
  await teclas('down', 'down');
  assert.equal(cursor(), ultimo);
  for (let n = 0; n < 12; n += 1) await teclas('pagedown');
  const grupo = cursor();
  await teclas('pagedown', 'pagedown');
  assert.equal(cursor(), grupo);
  assert.notEqual(grupo, primeiro);
});

test('configuração: o que o plugin responde vira o aviso certo', async (t) => {
  let r;
  const { p, ver, cru, teclas } = montar(t, { gravarConfiguracao: async () => r, desfazer: async () => ({ ok: false, motivo: 'mudou' }) });
  await p.tique();
  await teclas('right', 'pagedown');
  for (const [resposta, cor, aviso] of [
    [{ ok: true, afrouxou: [] }, AMARELO, 'Salvo. z desfaz.'],
    [{ ok: true }, AMARELO, 'Salvo. z desfaz.'],
    [{ ok: false, motivo: 'invalido', erros: [{ texto: 'Um' }, { texto: 5 }, null, { texto: 'Dois' }] }, VERMELHO, 'Um · Dois'],
    [{ ok: false, motivo: 'invalido' }, VERMELHO, 'Não deu para salvar agora.'],
    [{ ok: false, motivo: 'erro', erros: [{ texto: 'interno' }] }, VERMELHO, 'Não deu para salvar agora.'],
    [null, VERMELHO, 'Não deu para salvar agora.'],
  ]) {
    r = resposta;
    await teclas('space');
    assert.ok(cru().includes(`${cor}${aviso}\x1b[0m`), `${JSON.stringify(resposta)}: ${ver()}`);
  }
  r = { ok: true };
  await teclas('space', 'z');
  assert.ok(cru().includes(`${VERMELHO}A configuração mudou em outro lugar`));
});

test('configuração: número vazio ou igual não grava, e cabe até seis algarismos', async (t) => {
  const gravados = [];
  const { p, ver, teclas } = montar(t, { gravarConfiguracao: async (x) => { gravados.push(x); return { ok: true }; } });
  await p.tique();
  p.tela.ui.ajuste = 'guarda.teto5h';
  await teclas('right', 'return', 'backspace', 'backspace', 'return', 'return', 'return');
  assert.deepEqual(gravados, []);
  await teclas('return', '1', '2', '3', '4', '5');
  assert.match(ver(), /901234▏/);
  await teclas('return');
  assert.deepEqual(gravados, [{ 'guarda.teto5h': 901234 }]);
});

test('voltar ao padrão: só o que mudou; o aprendizado pela gravação própria, que pode falhar', async (t) => {
  const pedidos = [];
  let ligado = false;
  const anotar = (nome) => async (x) => { pedidos.push([nome, x]); return { ok: true }; };
  const { p, m, cru, teclas } = montar(t, { voltarAoPadrao: anotar('padrao'), gravarConfiguracao: anotar('gravar'), ligarAprendizado: async () => { pedidos.push(['ligar']); return { ok: ligado }; } });
  const { lerConfiguracao } = m;
  let lidas = 0;
  m.lerConfiguracao = async () => { lidas += 1; const c = await lerConfiguracao(); c.itens.find((i) => i.id === 'guarda.teto5h').valor = 80; c.itens.find((i) => i.id === 'aprendizado.ligado').valor = ligado; return c; };
  await p.tique();
  await teclas('right', 'p');
  assert.deepEqual(pedidos, []);
  p.tela.ui.ajuste = 'guarda.teto5h';
  await teclas('p');
  p.tela.ui.ajuste = 'aprendizado.ligado';
  const antes = lidas;
  await teclas('p');
  assert.ok(cru().includes(`${VERMELHO}Não deu para salvar agora.`));
  assert.equal(lidas, antes + 1, 'a tela mostra o que ficou valendo');
  ligado = true;
  p.tela.estado.config.itens.find((i) => i.id === 'aprendizado.ligado').valor = false;
  await teclas('p');
  assert.ok(cru().includes(`${AMARELO}Salvo.\x1b[0m`));
  assert.deepEqual(pedidos, [['padrao', ['guarda.teto5h']], ['ligar'], ['ligar']]);
});

test('ensina: o cursor para nas pontas, e a lista é relida depois do já sei', async (t) => {
  const { p, ver, cru, teclas, chamadas } = montar(t);
  await p.tique();
  await teclas('left', 'up');
  assert.match(ver(), /❯ Tempo limite\n {3}Outra\n/);
  await teclas('down', 'down');
  assert.match(ver(), / {3}Tempo limite\n ❯ Outra\n/);
  await teclas('return');
  assert.ok(cru().includes(`${VERMELHO}Não deu para abrir a.js.`));
  await teclas('up');
  assert.match(ver(), /❯ Tempo limite/);
  const lidas = () => chamadas.filter(([n]) => n === 'ensina').length;
  const antes = lidas();
  await teclas('s');
  assert.equal(lidas(), antes + 1);
  assert.ok(cru().includes(`${AMARELO}Certo, não explico mais essa. z desfaz.`));
  await teclas('z');
  assert.match(ver(), /Desfeito\./);
});

test('ensina: já sei que não ficou guardado é dito, e id fora da forma não chega ao plugin', async (t) => {
  const { p, ver, teclas, chamadas, m } = montar(t);
  await p.tique();
  await teclas('left');
  p.tela.licoes[0].id = '../x';
  await teclas('s');
  assert.match(ver(), /Não deu para salvar agora/);
  assert.equal(chamadas.some(([n]) => n === 'sabida'), false);
  p.tela.licoes[0].id = 'tempo-limite';
  m.ensinaSabida = async () => false;
  await teclas('s');
  assert.match(ver(), /Não deu para salvar agora/);
  await teclas('left', 'right', 't');
  assert.match(ver(), /Não deu para salvar agora/);
});

test('ensina: sem lição, ou lição sem antes e depois', async (t) => {
  const { p, ver, teclas, m } = montar(t);
  await p.tique();
  m.ensinaEstado = async () => ({ licoes: [] });
  await teclas('left', 's', 'return', 'up', 'down');
  assert.match(ver(), /Nada novo para ensinar agora/);
  assert.doesNotMatch(ver(), /Não deu|não explico/);
  p.tela.licoes = [{ ...LICAO, antes: null, depois: '', linha: null }];
  assert.doesNotMatch(ver(), /Antes|Depois|null/);
});

test('teclas com Ctrl ou Alt não são as do painel, e só q e Ctrl+C saem', async (t) => {
  const { p } = montar(t);
  await p.tique();
  assert.equal(await p.tecla({ name: 'c', ctrl: true }), false);
  assert.equal(await p.tecla({ name: 'q' }), false);
  for (const k of [{ name: 'c' }, { name: 'q', ctrl: true }, { name: 'q', meta: true }, { name: 'right', ctrl: true }, { name: 'right', meta: true }, { name: 'escape', meta: true }, {}]) assert.equal(await p.tecla(k), true, JSON.stringify(k));
  assert.equal(p.tela.ui.aba, 'limites');
});

test('fechar sem ter aberto o Ensina não avisa ninguém', async (t) => {
  const { p, chamadas } = montar(t);
  await p.tique();
  await p.fechar();
  assert.equal(chamadas.some(([n]) => n === 'fechar'), false);
});

test('tela: corta e quebra na medida exata, e nenhum atalho se perde', async (t) => {
  assert.deepEqual(quebrar('ab cde', 5), ['ab', 'cde']);
  assert.deepEqual(quebrar('', 5), ['']);
  const { p, ver, teclas } = montar(t);
  await p.tique();
  await teclas('left');
  p.tela.licoes = [{ ...LICAO, nome: 'n'.repeat(26) }, { ...LICAO, chave: 'k2', nome: 'm'.repeat(27) }];
  assert.match(ver(30, 60), new RegExp(`❯ n{26}\\n {3}m{25}…\\n`));
  const atalhos = '←→ troca de aba · ↑↓ escolhe · Enter abre no código · s já sei essa · z desfaz · t revê as que já sei · q fecha';
  assert.ok(ver(200).endsWith(atalhos.replace(' · t revê', '\n t revê')), 'a largura para em 100');
  assert.equal(ver(30).split('\n').slice(-6).map((l) => l.trim()).join(' · ').endsWith(atalhos), true);
  assert.match(ver(28 + 2), /\n ←→ troca de aba · ↑↓ escolhe\n/, 'cabe justo');
});

test('abrir no Zed: o arquivo com a linha; sem o Zed, ou recusado por ele, diz que não abriu', async (t) => {
  const { pasta } = montar(t);
  const arquivo = path.join(pasta, 'marca.cjs');
  fs.writeFileSync(arquivo, 'require("node:fs").writeFileSync(__filename + ".ok", "")');
  assert.equal(await abrirNoZed(arquivo, 3, null), false);
  assert.equal(await abrirNoZed(arquivo, 3, process.execPath), false, 'node não acha "marca.cjs:3"');
  assert.equal(fs.existsSync(`${arquivo}.ok`), false);
  assert.equal(await abrirNoZed(arquivo, null, process.execPath), true);
  assert.equal(fs.existsSync(`${arquivo}.ok`), true);
});

// O terminal de verdade do painel, com o que ele escreveu.
function terminal(t, deps, mais = {}, tamanho = { columns: 60, rows: 30 }) {
  const entrada = Object.assign(new PassThrough(), { isTTY: true, setRawMode() {} });
  const saida = Object.assign(new PassThrough(), { isTTY: true, ...tamanho });
  let escrito = '';
  saida.on('data', (d) => { escrito += d; });
  const fim = rodarPainel({ ...deps, entrada, saida, env: {}, tiqueMs: 60_000, ...mais });
  t.after(() => entrada.destroy());
  const quadros = () => escrito.split('\x1b[H').slice(1);
  const ate = async (cond) => { for (let n = 0; !cond(); n += 1) { assert.ok(n < 500, 'nunca aconteceu'); await new Promise((r) => { setTimeout(r, 10); }); } };
  return { entrada, saida, fim, quadros, ate };
}

test('terminal: desenha já na abertura, só quando algo muda, e de novo quando a janela muda de tamanho', async (t) => {
  const { deps } = montar(t);
  let tiques = 0;
  deps.carregador.trocarSeShimMudou = () => { tiques += 1; };
  const antes = process.listenerCount('exit');
  const { entrada, saida, fim, quadros, ate } = terminal(t, deps, { tiqueMs: 5 });
  assert.equal(process.listenerCount('exit'), antes + 1, 'o terminal volta mesmo se o processo cair');
  await ate(() => tiques > 10);
  const parado = quadros().length;
  assert.ok(parado >= 1);
  const ja = tiques;
  await ate(() => tiques > ja + 10);
  assert.equal(quadros().length, parado, 'nada mudou: nada é escrito');
  for (const l of semCor(quadros().at(-1)).split('\r\n')) assert.ok([...l].length <= 60);
  saida.columns = 40;
  saida.emit('resize');
  await ate(() => quadros().length > parado);
  for (const l of semCor(quadros().at(-1)).split('\r\n')) assert.ok([...l].length <= 40 || /Limites/.test(l));
  entrada.write('c');
  await new Promise((r) => { setTimeout(r, 30); });
  entrada.write('\x1b[C');
  await ate(() => /❯/.test(quadros().at(-1)));
  entrada.write('q');
  assert.equal(await fim, true);
  assert.equal(process.listenerCount('exit'), antes);
  assert.equal(entrada.isPaused(), true);
});

test('terminal: o primeiro desenho não espera o relógio, sem tamanho informado vale 80 por 24, e saída quebrada encerra', async (t) => {
  const { deps } = montar(t);
  const { saida, fim, quadros, ate } = terminal(t, deps, {}, {});
  await ate(() => /95%/.test(quadros().at(-1) ?? ''));
  assert.ok(quadros().at(-1).split('\r\n').length <= 23);
  const antes = quadros().length;
  saida.columns = 40;
  saida.emit('resize');
  await ate(() => quadros().length > antes);
  saida.emit('error', new Error('EPIPE'));
  assert.equal(await fim, true);
});

test('terminal: leitura lenta não empilha outras', async (t) => {
  const { deps, m } = montar(t);
  let pedidos = 0;
  let soltar;
  deps.carregador.carregar = () => { pedidos += 1; return pedidos === 1 ? new Promise((r) => { soltar = () => r(m); }) : Promise.resolve(m); };
  const { entrada, fim, ate } = terminal(t, deps, { tiqueMs: 5 });
  await new Promise((r) => { setTimeout(r, 150); });
  soltar();
  await new Promise((r) => { setImmediate(r); });
  assert.ok(pedidos <= 3, `${pedidos} leituras de uma vez`);
  await ate(() => pedidos > 5);
  entrada.write('q');
  await fim;
});
