import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nucleo from '../../vscode/nucleo.cjs';
import { licoesDoAberto } from '../ensina/api.js';
import { textos } from '../idioma-textos.js';
import { limpo } from './tela.js';

// As lições do Hadouken Ensina ao lado do código no Zed (v1.2.0). O Zed não deixa
// uma extensão escrever no editor, mas mostra acima da linha o que um servidor
// de linguagem manda (code lens): este processo é esse servidor, iniciado pela
// extensão (zed/extensao) e falando LSP pela entrada e saída padrão.
//
// Só lê arquivos locais (e apaga lição vencida), e só há lição com o painel Ensina aberto nesta pasta.

const T = textos('consumo');
const { localizar, minusculo } = nucleo;

const RELOGIO_MS = 2_000;
const TITULO_MAX = 160;
const MENSAGEM_MAX = 64 * 1024 * 1024; // acima disso não é um pedido do editor
const COMANDO = 'hadouken.licao';
const METODO_INEXISTENTE = -32601;

const cortar = (s, max) => (s.length <= max ? s : `${s.slice(0, max - 1)}…`);

function caminhoDe(uri) {
  try { return path.resolve(fileURLToPath(uri)); } catch { return null; }
}

const textoDaLicao = (l) => [
  `${l.nome}: ${l.porque}`,
  ...(l.naoVale ? [T`Quando não vale: ${l.naoVale}`] : []),
  T`Fonte: ${l.fonte}`,
].map(limpo).join('\n\n');

// `enviar`: recebe cada mensagem JSON-RPC a mandar. `lerLicoes(pasta)`: o estado
// do Ensina, ou null com o painel fechado.
export function criarServidor({ enviar, lerLicoes = (pasta) => licoesDoAberto({ pasta }) }) {
  const abertos = new Map(); // uri → { caminho, texto, buscado: o Zed já pediu as lições deste texto? }
  let pasta = null;
  let licoes = [];
  let mostrado = '[]';
  let pedidos = 0;

  const lentesDe = (uri) => {
    const doc = abertos.get(uri);
    if (doc === undefined || doc.caminho === null) return [];
    return licoes.filter((l) => minusculo(path.resolve(l.caminho)) === minusculo(doc.caminho)).flatMap((l) => {
      const comeco = localizar(doc.texto, l);
      if (comeco === -1) return [];
      // O trecho começa no contexto; a lição fica na linha que mudou. Acima da
      // primeira linha do arquivo, o Zed a deixaria fora da vista.
      const linha = comeco + Math.max(0, (l.linha ?? 0) - (l.inicio ?? 0));
      const ponto = { line: linha, character: 0 };
      return [{ range: { start: ponto, end: ponto }, command: { title: cortar(limpo(`◉ ${l.nome}: ${l.porque}`), TITULO_MAX), command: COMANDO, arguments: [l.chave] } }];
    });
  };

  const PEDIDOS = {
    __proto__: null,
    initialize: ({ workspaceFolders, rootUri }) => {
      pasta = caminhoDe(workspaceFolders?.[0]?.uri ?? rootUri);
      return {
        serverInfo: { name: 'Hadouken Ensina' },
        capabilities: { textDocumentSync: { openClose: true, change: 1 }, codeLensProvider: { resolveProvider: false }, executeCommandProvider: { commands: [COMANDO] } },
      };
    },
    shutdown: () => null,
    'textDocument/codeLens': ({ textDocument: { uri } }) => {
      if (abertos.has(uri)) abertos.get(uri).buscado = true;
      return lentesDe(uri);
    },
    'workspace/executeCommand': ({ command, arguments: args }) => {
      const licao = command === COMANDO ? licoes.find((l) => l.chave === args?.[0]) : undefined;
      if (licao !== undefined) enviar({ method: 'window/showMessage', params: { type: 3, message: textoDaLicao(licao) } });
      return null;
    },
  };
  const AVISOS = {
    __proto__: null,
    'textDocument/didOpen': ({ textDocument: d }) => abertos.set(d.uri, { caminho: caminhoDe(d.uri), texto: d.text, buscado: false }),
    'textDocument/didChange': ({ textDocument: d, contentChanges }) => { if (abertos.has(d.uri)) Object.assign(abertos.get(d.uri), { texto: contentChanges.at(-1).text, buscado: false }); },
    'textDocument/didClose': ({ textDocument: d }) => abertos.delete(d.uri),
  };

  const receber = (msg) => {
    if (typeof msg?.method !== 'string') return; // resposta a um pedido nosso
    if (msg.id === undefined) {
      try { AVISOS[msg.method]?.(msg.params); } catch { /* aviso fora da forma: ignorado */ }
      return;
    }
    if (PEDIDOS[msg.method] === undefined) {
      enviar({ id: msg.id, error: { code: METODO_INEXISTENTE, message: 'method not found' } });
      return;
    }
    let result = null;
    try { result = PEDIDOS[msg.method](msg.params ?? {}); } catch { /* pedido fora da forma: sem resultado */ }
    enviar({ id: msg.id, result });
  };

  // Um arquivo restaurado atrás de outra aba: o Zed aceita o aviso, mas não busca
  // as lições dele, nem ao mostrá-lo depois. O aviso se repete até ele buscar.
  const faltaBuscar = () => [...abertos].some(([uri, doc]) => !doc.buscado && lentesDe(uri).length > 0);

  // Lê as lições e, se mudaram, pede ao Zed que as peça de novo.
  const tique = () => {
    if (pasta === null) return;
    let novas;
    try { novas = lerLicoes(pasta)?.licoes ?? []; } catch { return; }
    const texto = JSON.stringify(novas);
    if (texto !== mostrado) {
      mostrado = texto;
      licoes = novas;
      for (const doc of abertos.values()) doc.buscado = false;
    } else if (!faltaBuscar()) return;
    pedidos += 1;
    enviar({ id: `hadouken-${pedidos}`, method: 'workspace/codeLens/refresh' });
  };

  return { receber, tique };
}

// O enquadramento do LSP: "Content-Length: N", linha vazia, N bytes de JSON.
export function criarLeitor(receber) {
  let partes = [];
  let tamanho = 0;
  let falta = 0; // até onde vai a mensagem em curso: antes disso, só se guarda
  return (pedaco) => {
    partes.push(pedaco);
    tamanho += pedaco.length;
    if (tamanho < falta) return;
    let guardado = Buffer.concat(partes);
    const guardar = (ate) => { partes = [guardado]; tamanho = guardado.length; falta = ate; };
    for (;;) {
      const fim = guardado.indexOf('\r\n\r\n');
      if (fim === -1) { guardar(0); return; }
      const n = Number(/^Content-Length: *(\d+)\r?$/im.exec(guardado.toString('latin1', 0, fim))?.[1]);
      if (!Number.isSafeInteger(n) || n > MENSAGEM_MAX) throw new Error('mensagem fora do LSP');
      const de = fim + 4;
      if (guardado.length < de + n) { guardar(de + n); return; }
      const corpo = guardado.toString('utf8', de, de + n);
      guardado = guardado.subarray(de + n);
      receber(JSON.parse(corpo));
    }
  };
}

export const enquadrar = (msg) => {
  const corpo = JSON.stringify({ jsonrpc: '2.0', ...msg });
  return `Content-Length: ${Buffer.byteLength(corpo)}\r\n\r\n${corpo}`;
};

// Vive enquanto o Zed mantiver a entrada aberta. Nunca rejeita.
export function rodarServidor({ entrada = process.stdin, saida = process.stdout, relogioMs = RELOGIO_MS, lerLicoes } = {}) {
  return new Promise((resolve) => {
    const { receber, tique } = criarServidor({ enviar: (msg) => saida.write(enquadrar(msg)), lerLicoes });
    const relogio = setInterval(tique, relogioMs);
    const acabar = () => { clearInterval(relogio); resolve(); };
    const ler = criarLeitor((msg) => (msg.method === 'exit' ? acabar() : receber(msg)));
    entrada.on('data', (d) => { try { ler(d); } catch { acabar(); } });
    for (const evento of ['end', 'close', 'error']) entrada.on(evento, acabar);
    saida.on('error', acabar);
  });
}
