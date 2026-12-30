import './em-portugues.js';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { avisarAberto, avisarFechado, avisoAoClaude } from '../src/ensina/aberto.js';
import { criarLeitor, criarServidor, enquadrar, rodarServidor } from '../src/zed/servidor.js';

// As lições no código do Zed (v1.2.0): o servidor que a extensão inicia.

const cli = fileURLToPath(new URL('../src/cli.js', import.meta.url));
const PASTA = path.join(os.tmpdir(), 'projeto ç');
const ARQUIVO = path.join(PASTA, 'src', 'api.js');
const URI = pathToFileURL(ARQUIVO).href;
const licao = (mais = {}) => ({ chave: 'k1', id: 'tempo-limite', nome: 'Tempo limite', porque: 'Sem limite,\n espera para sempre.', naoVale: 'Processo local.', fonte: 'Release It!', caminho: ARQUIVO, inicio: 1, linha: 2, depois: 'a\nb\nc', ...mais });

function montar(estado) {
  const enviadas = [];
  const s = criarServidor({ enviar: (m) => enviadas.push(m), lerLicoes: () => estado.valor });
  const pedir = (method, params) => { s.receber({ id: 7, method, params }); return enviadas.at(-1); };
  const avisar = (method, params) => s.receber({ method, params });
  pedir('initialize', { workspaceFolders: [{ uri: pathToFileURL(PASTA).href }] });
  avisar('textDocument/didOpen', { textDocument: { uri: URI, text: 'a\nb\nc\n' } });
  enviadas.length = 0;
  return { ...s, enviadas, pedir, avisar, lentes: (uri = URI) => pedir('textDocument/codeLens', { textDocument: { uri } }).result };
}

test('lição: uma linha acima do trecho, onde ele estiver agora', () => {
  const s = montar({ valor: { licoes: [licao()] } });
  assert.deepEqual(s.lentes(), []);
  s.tique();
  assert.equal(s.enviadas.at(-1).method, 'workspace/codeLens/refresh');
  const [l] = s.lentes();
  assert.deepEqual(l.range, { start: { line: 1, character: 0 }, end: { line: 1, character: 0 } });
  assert.deepEqual(l.command, { title: '◉ Tempo limite: Sem limite, espera para sempre.', command: 'hadouken.licao', arguments: ['k1'] });
  s.avisar('textDocument/didChange', { textDocument: { uri: URI }, contentChanges: [{ text: 'x\nx\na\nb\nc' }] });
  assert.equal(s.lentes()[0].range.start.line, 3);
  s.avisar('textDocument/didChange', { textDocument: { uri: URI }, contentChanges: [{ text: 'outro' }] });
  assert.deepEqual(s.lentes(), [], 'trecho que já mudou não tem onde ficar');
  assert.deepEqual(s.lentes(pathToFileURL(path.join(PASTA, 'outro.js')).href), []);
  s.avisar('textDocument/didClose', { textDocument: { uri: URI } });
  assert.deepEqual(s.lentes(), []);
});

test('lição: só pede ao Zed para redesenhar quando algo mudou, e o painel fechado tira todas', () => {
  const estado = { valor: { licoes: [licao()] } };
  const s = montar(estado);
  const redesenhos = () => s.enviadas.filter((m) => m.method === 'workspace/codeLens/refresh');
  s.tique();
  s.lentes();
  s.tique();
  assert.equal(redesenhos().length, 1);
  estado.valor = null;
  s.tique();
  s.tique();
  assert.equal(redesenhos().length, 2);
  assert.notEqual(redesenhos()[0].id, redesenhos()[1].id);
  assert.deepEqual(s.lentes(), []);
});

// Visto no Zed 1.33.0: reaberto com um terminal na frente, ele aceita o aviso mas
// não busca as lições do arquivo que ainda não desenhou, nem depois de mostrá-lo.
test('lição: enquanto o Zed não buscar a de um arquivo aberto, o aviso se repete', () => {
  const estado = { valor: { licoes: [] } };
  const s = montar(estado);
  s.lentes();
  estado.valor = { licoes: [licao()] };
  s.enviadas.length = 0;
  s.tique();
  s.tique();
  s.tique();
  assert.equal(s.enviadas.length, 3, 'aba nunca desenhada: o pedido de antes da lição não conta');
  assert.equal(new Set(s.enviadas.map((m) => m.id)).size, 3);
  assert.equal(s.lentes().length, 1);
  s.enviadas.length = 0;
  s.tique();
  assert.equal(s.enviadas.length, 0, 'buscou: para');

  s.avisar('textDocument/didChange', { textDocument: { uri: URI }, contentChanges: [{ text: 'x\na\nb\nc' }] });
  s.tique();
  assert.equal(s.enviadas.length, 1, 'texto novo: a lição mudou de lugar');
  s.avisar('textDocument/didChange', { textDocument: { uri: URI }, contentChanges: [{ text: 'outro' }] });
  s.tique();
  assert.equal(s.enviadas.length, 1, 'arquivo sem lição para mostrar: nada a repetir');
  s.avisar('textDocument/didOpen', { textDocument: { uri: URI, text: 'a\nb\nc' } });
  s.tique();
  assert.equal(s.enviadas.length, 2, 'arquivo aberto depois da lição');
});

test('clique: mostra o texto inteiro; lição que saiu não mostra nada', () => {
  const s = montar({ valor: { licoes: [licao(), licao({ chave: 'k2', naoVale: '' })] } });
  s.tique();
  s.enviadas.length = 0;
  assert.equal(s.pedir('workspace/executeCommand', { command: 'hadouken.licao', arguments: ['k1'] }).result, null);
  assert.deepEqual(s.enviadas[0], { method: 'window/showMessage', params: { type: 3, message: 'Tempo limite: Sem limite, espera para sempre.\n\nQuando não vale: Processo local.\n\nFonte: Release It!' } });
  s.enviadas.length = 0;
  s.pedir('workspace/executeCommand', { command: 'hadouken.licao', arguments: ['k2'] });
  assert.doesNotMatch(s.enviadas[0].params.message, /Quando não vale/);
  s.enviadas.length = 0;
  s.pedir('workspace/executeCommand', { command: 'hadouken.licao', arguments: ['k9'] });
  s.pedir('workspace/executeCommand', { command: 'outro', arguments: ['k1'] });
  assert.equal(s.enviadas.length, 2, 'só as duas respostas');
});

test('título longo é cortado; pedido desconhecido ou torto tem resposta', () => {
  const s = montar({ valor: { licoes: [licao({ porque: 'x'.repeat(400) })] } });
  s.tique();
  assert.equal(s.lentes()[0].command.title.length, 160);
  const justo = montar({ valor: { licoes: [licao({ porque: 'x'.repeat(160 - '◉ Tempo limite: '.length) })] } });
  justo.tique();
  assert.match(justo.lentes()[0].command.title, /x$/, 'na medida, nada é cortado');
  assert.equal(s.pedir('textDocument/hover', {}).error.code, -32601);
  assert.equal(s.pedir('textDocument/codeLens', {}).result, null);
  assert.doesNotThrow(() => s.avisar('textDocument/didOpen', {}));
  const antes = s.enviadas.length;
  s.receber({ id: 'hadouken-1', result: null });
  s.receber({ id: 9 });
  s.receber(null);
  assert.equal(s.enviadas.length, antes);
});

test('leitor: mensagem partida, duas juntas e acento contado em bytes', () => {
  const lidas = [];
  const ler = criarLeitor((m) => lidas.push(m.method));
  const bytes = Buffer.from(enquadrar({ method: 'ação' }) + enquadrar({ method: 'b' }));
  for (const b of bytes) ler(Buffer.from([b]));
  ler(bytes);
  assert.deepEqual(lidas, ['ação', 'b', 'ação', 'b']);
  const uma = Buffer.from(enquadrar({ method: 'só' }));
  ler(uma.subarray(0, 30));
  ler(uma.subarray(30));
  assert.equal(lidas.at(-1), 'só', 'entregue assim que o último byte chega');
  for (const torto of ['Tamanho: 3', `Content-Length: ${64 * 1024 * 1024 + 1}`]) assert.throws(() => criarLeitor(() => {})(Buffer.from(`${torto}\r\n\r\nabc`)), /fora do LSP/);
});

test('de ponta a ponta: a extensão inicia, a lição chega com o painel aberto e o processo acaba com o Zed', async (t) => {
  const raiz = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hdk zed ç ')));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const [dir, pasta, transcript] = ['dados', 'proj', 'conversa.jsonl'].map((x) => path.join(raiz, x));
  const arquivo = path.join(pasta, 'src', 'api.js');
  fs.mkdirSync(dir);
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(transcript, '');
  avisarAberto(dir, { janela: 'zed-1', pastas: [pasta], agoraMs: Date.now() });
  avisoAoClaude({ dir, entrada: { session_id: 's1', transcript_path: transcript, cwd: pasta }, agoraMs: Date.now() - 1_000, env: {} });
  const em = new Date().toISOString();
  fs.writeFileSync(transcript, [
    { type: 'assistant', uuid: 'u1', timestamp: em, message: { id: 'm1', content: [{ type: 'tool_use', id: 't1', name: 'Edit' }] } },
    { type: 'user', timestamp: em, message: { content: [{ type: 'tool_result', tool_use_id: 't1' }] }, toolUseResult: { filePath: arquivo, structuredPatch: [{ oldStart: 1, newStart: 1, lines: [' a', '-b', '+c'] }] } },
    { type: 'assistant', uuid: 'u2', timestamp: em, message: { id: 'm1', content: [{ type: 'text', text: 'Ensina: tempo-limite | api.js:2 | Sem limite, espera.' }] } },
  ].map((o) => `${JSON.stringify(o)}\n`).join(''));

  const filho = spawn(process.execPath, [cli, 'zed', 'servidor'], { env: { ...process.env, HADOUKEN_HOME: dir }, stdio: ['pipe', 'pipe', 'inherit'] });
  t.after(() => filho.kill());
  const recebidas = [];
  const esperas = [];
  filho.stdout.on('data', criarLeitor((m) => { recebidas.push(m); for (const e of esperas) e(); }));
  const chegar = (cond) => new Promise((r) => { const ver = () => { const m = recebidas.find(cond); if (m) r(m); }; esperas.push(ver); ver(); });
  const mandar = (m) => filho.stdin.write(enquadrar(m));
  mandar({ id: 1, method: 'initialize', params: { rootUri: pathToFileURL(path.dirname(arquivo)).href } }); // arquivo solto: a raiz é a pasta dele
  mandar({ method: 'textDocument/didOpen', params: { textDocument: { uri: pathToFileURL(arquivo).href, text: 'a\nc\n' } } });
  await chegar((m) => m.method === 'workspace/codeLens/refresh');
  mandar({ id: 2, method: 'textDocument/codeLens', params: { textDocument: { uri: pathToFileURL(arquivo).href } } });
  assert.match((await chegar((m) => m.id === 2)).result[0].command.title, /^◉ .+: Sem limite, espera\.$/);
  assert.deepEqual(fs.readdirSync(path.join(dir, 'ensina', 'janelas')), ['zed-1.json'], 'quem lê não se anuncia como painel');
  avisarFechado(dir, 'zed-1');
  await chegar((m) => m.id === 'hadouken-2');
  filho.stdin.end();
  assert.equal(await new Promise((r) => filho.on('exit', r)), 0);
});

test('lição: controle e texto invertido não chegam ao Zed', () => {
  const s = montar({ valor: { licoes: [licao({ nome: 'a\x1b[2Jb', porque: 'c\u202ed', fonte: 'e\x07f' })] } });
  s.tique();
  assert.equal(s.lentes()[0].command.title, '◉ a [2Jb: c d');
  s.pedir('workspace/executeCommand', { command: 'hadouken.licao', arguments: ['k1'] });
  const texto = s.enviadas.find((m) => m.method === 'window/showMessage').params.message;
  assert.doesNotMatch(texto, /[\x1b\x07\u202e]/);
});

test('mensagem grande em pedaços: cada pedaço não recopia o que já chegou', () => {
  const lidas = [];
  const ler = criarLeitor((m) => lidas.push(m));
  const tudo = Buffer.from(enquadrar({ id: 1, texto: 'ç'.repeat(500_000) }) + enquadrar({ id: 2 }));
  const juntar = Buffer.concat;
  let copiados = 0;
  Buffer.concat = (l, n) => { const b = juntar(l, n); copiados += b.length; return b; };
  try {
    for (let i = 0; i < tudo.length; i += 4096) ler(tudo.subarray(i, i + 4096));
  } finally { Buffer.concat = juntar; }
  assert.deepEqual(lidas.map((m) => m.id), [1, 2]);
  assert.equal(lidas[0].texto.length, 500_000);
  assert.ok(copiados < 3 * tudo.length, String(copiados));
});

test('início: o que o servidor diz que faz; antes dele, e com a leitura falhando, nada muda', () => {
  const enviadas = [];
  let lidas = 0;
  let ler = () => { lidas += 1; return null; };
  const s = criarServidor({ enviar: (m) => enviadas.push(m), lerLicoes: () => ler() });
  s.tique();
  assert.equal(lidas, 0, 'sem projeto não há o que ler');
  s.receber({ id: 1, method: 'initialize', params: { rootUri: pathToFileURL(PASTA).href } });
  assert.deepEqual(enviadas.pop().result.capabilities, { textDocumentSync: { openClose: true, change: 1 }, codeLensProvider: { resolveProvider: false }, executeCommandProvider: { commands: ['hadouken.licao'] } });
  s.receber({ method: 'textDocument/didOpen', params: { textDocument: { uri: URI, text: 'a\nb\nc' } } });
  ler = () => ({ licoes: [licao()] });
  s.tique();
  ler = () => { throw new Error('arquivo ocupado'); };
  s.tique();
  s.receber({ id: 2, method: 'textDocument/codeLens', params: { textDocument: { uri: URI } } });
  assert.equal(enviadas.at(-1).result.length, 1, 'a lição não some por uma leitura que falhou');
});

test('fim: a saída quebrada encerra o servidor', async (t) => {
  const entrada = new PassThrough();
  t.after(() => entrada.destroy());
  const saida = new PassThrough();
  const fim = rodarServidor({ entrada, saida, lerLicoes: () => null });
  saida.emit('error', new Error('EPIPE'));
  await fim;
});
