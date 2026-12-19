import fs from 'node:fs';
import path from 'node:path';

// Os pedidos do usuário de volta ao contexto depois de cada resumo (spec
// v0.8.0 §6, fatia 7). Cada compactação resume a anterior, e um pedido antigo
// pode sumir no caminho. A recomendação é o SessionStart de origem `compact`
// (code.claude.com/docs/en/hooks-guide, "Re-inject context after compaction").
//
// Só lê o transcript da própria conversa, de trás para a frente, até encher o
// teto, chegar ao começo ou esgotar o prazo. Não grava nada e não chama modelo.
// Formato desconhecido, arquivo ilegível ou nenhum pedido: null, calado.

// O Claude Code corta o additionalContext em 10.000 caracteres por hook; o
// SessionStart ainda leva as outras linhas, descontadas em quem chama.
export const TETO_PEDIDOS = 8000;
const TETO_ITEM = 700;
const TETO_COLADO = 600;
const TETO_COLADO_JUNTO = 200;
const TETO_PERGUNTA = 240;
// Resposta curta ("Pode", "Sim, publica") só faz sentido com a pergunta.
const CURTA = 80;
const PRAZO_MS = 1500;
const BLOCO = 4 << 20;
const LINHA_MAX = 5 << 20;
const LINHA_RESPOSTA_MAX = 256 << 10;

const M = Object.freeze(Object.fromEntries(Object.entries({
  humano: '"human"', usuario: '"type":"user"', fila: '"queued_command"', resultado: '"tool_result"',
  respostas: '"answers"', assistente: '"type":"assistant"', texto: '"type":"text"',
}).map(([k, v]) => [k, Buffer.from(v)])));

const CABECALHO = 'Pedidos e respostas do usuário nesta conversa, com as palavras dele, do mais antigo ao mais recente (lidos pelo hadouken do registro da conversa, porque o resumo pode ter deixado algum de fora). Se dois se contradizem, vale o mais recente. Uma pergunta que aparece aqui com resposta já foi respondida. Uma autorização dada aqui valeu para a ação daquele momento.';

// Uma linha só, sem controles nem marcas de direção; a tag de sistema do
// Claude Code, se vier num texto colado, não abre nem fecha nada.
const limpar = (s) => s
  .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
  .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
  .replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, ' ')
  .replace(/<(?=\/?\s*system-reminder)/gi, '‹')
  .trim();

// Guarda o começo e o fim: a correção costuma vir no fim do pedido.
function cortar(s, max) {
  if (s.length <= max) return s;
  const fim = Math.floor(max / 3);
  return `${s.slice(0, max - fim - 5).toWellFormed()} […] ${s.slice(-fim).toWellFormed()}`;
}

// O texto colado pode ser de terceiros: vai marcado como colado e curto.
function textoDoPedido(bruto) {
  const colados = [];
  const proprio = limpar(bruto.replace(/<pasted_content\b[^>]*>([\s\S]*?)<\/pasted_content[^>]*>/g, (_t, dentro) => { colados.push(limpar(dentro)); return ' '; }));
  const teto = proprio === '' ? TETO_COLADO : TETO_COLADO_JUNTO;
  return {
    proprio,
    texto: [cortar(proprio, TETO_ITEM), ...colados.slice(0, 2).filter((c) => c !== '').map((c) => `[texto colado pelo usuário: ${cortar(c, teto)}]`)].filter((x) => x !== '').join(' '),
  };
}

function textoDe(c) {
  if (typeof c === 'string') return c;
  if (!Array.isArray(c)) return '';
  return c.filter((x) => x?.type === 'text' && typeof x.text === 'string').map((x) => x.text).join('\n');
}

const ehObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Uma linha do transcript: { tipo: 'pedido' | 'respostas' | 'pergunta', ... } ou null.
export function lerLinha(l) {
  const humano = l.includes(M.humano);
  const usuario = l.includes(M.usuario);
  const resultado = l.includes(M.resultado);
  const respostas = resultado && l.length <= LINHA_RESPOSTA_MAX && l.includes(M.respostas);
  const pedido = !resultado && (humano || usuario || l.includes(M.fila));
  const pergunta = !usuario && l.length <= LINHA_RESPOSTA_MAX && l.includes(M.assistente) && l.includes(M.texto);
  if (!pedido && !respostas && !pergunta) return null;
  let j;
  try { j = JSON.parse(l.toString('utf8')); } catch { return null; }
  if (!ehObjeto(j) || j.isSidechain === true || j.isMeta === true || j.isCompactSummary === true) return null;
  const quando = Date.parse(j.timestamp);
  if (!Number.isFinite(quando)) return null;
  if (j.type === 'assistant') {
    const t = textoDe(j.message?.content).trim();
    if (t === '') return null;
    const ultima = limpar(t.split('\n').filter((x) => x.trim() !== '').at(-1) ?? '');
    // A última frase, se for pergunta. Só separa em ponto seguido de espaço e
    // maiúscula: "v0.8.0" e "Rev. 16" ficam inteiros.
    const frase = ultima.split(/(?<=[.!?])\s+(?=[A-ZÀ-Þ])/u).at(-1);
    return { tipo: 'pergunta', texto: /\?[^0-9A-Za-zÀ-ÿ]*$/u.test(frase) ? cortar(frase, TETO_PERGUNTA) : null };
  }
  if (respostas) {
    const a = j.toolUseResult?.answers;
    if (j.type !== 'user' || !ehObjeto(a)) return null;
    const notas = ehObjeto(j.toolUseResult.annotations) ? j.toolUseResult.annotations : {};
    const pares = Object.entries(a).filter(([, v]) => typeof v === 'string' && v.trim() !== '').map(([q, v]) => {
      const nota = notas[q]?.notes;
      const r = typeof nota === 'string' && nota.trim() !== '' ? `${v} (nota: ${nota})` : v;
      return { pergunta: cortar(limpar(q), TETO_PERGUNTA), texto: cortar(limpar(r), TETO_ITEM) };
    });
    return pares.length === 0 ? null : { tipo: 'respostas', quando, pares };
  }
  const anexo = j.type === 'attachment' && j.attachment?.type === 'queued_command' ? j.attachment : null;
  if (j.type !== 'user' && anexo === null) return null;
  const bruto = textoDe(anexo === null ? j.message?.content : anexo.prompt).trim();
  if (bruto === '') return null;
  const origem = (anexo ?? j).origin?.kind ?? j.origin?.kind ?? null;
  // Sem origem (versões antigas do Claude Code), só texto comum conta: avisos,
  // comandos e saídas de terminal começam com < ou [.
  if (origem === null ? /^[<[]|^This session is being continued/.test(bruto) || (anexo !== null && anexo.commandMode !== 'prompt') : origem !== 'human') return null;
  const { proprio, texto } = textoDoPedido(bruto);
  return texto === '' ? null : { tipo: 'pedido', quando, texto, curta: proprio.length <= CURTA && texto === proprio };
}

// As linhas do arquivo, da última para a primeira. fn devolve false para parar.
// Devolve true quando leu até o começo.
function deTrasParaFrente(arquivo, limiteMs, fn) {
  const fd = fs.openSync(arquivo, 'r');
  try {
    let pos = fs.fstatSync(fd).size;
    let cauda = [];
    let tamanho = 0;
    const entregar = (parte) => {
      const total = parte.length + tamanho;
      const linha = total > LINHA_MAX || total < 20 ? null : (cauda.length === 0 ? parte : Buffer.concat([parte, ...cauda]));
      cauda = [];
      tamanho = 0;
      return linha === null ? true : fn(linha) !== false;
    };
    while (pos > 0) {
      if (Date.now() > limiteMs) return false;
      const n = Math.min(BLOCO, pos);
      const bloco = Buffer.allocUnsafe(n);
      if (fs.readSync(fd, bloco, 0, n, pos - n) !== n) return false;
      pos -= n;
      let fim = n;
      while (fim > 0) {
        const i = bloco.lastIndexOf(10, fim - 1);
        if (i === -1) break;
        if (!entregar(bloco.subarray(i + 1, fim))) return false;
        fim = i;
      }
      tamanho += fim;
      // Acima do teto a linha já não serve: só o tamanho segue contado.
      if (tamanho > LINHA_MAX) cauda = [];
      else if (fim > 0) cauda.unshift(bloco.subarray(0, fim));
    }
    return tamanho === 0 || entregar(Buffer.alloc(0));
  } finally {
    fs.closeSync(fd);
  }
}

const dois = (n) => String(n).padStart(2, '0');
function rotuloData(ms) {
  const d = new Date(ms);
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}
const linhaDe = (i) => `- ${rotuloData(i.quando)}${i.pergunta ? ` | Claude perguntou: "${i.pergunta}" | usuário:` : ' |'} "${i.texto}"`;

// O bloco pronto para o additionalContext, ou null. `teto` já vem descontado
// do resto da saída do hook.
export function blocoPedidos({ transcript, teto = TETO_PEDIDOS, prazoMs = PRAZO_MS }) {
  if (typeof transcript !== 'string' || !path.isAbsolute(transcript) || !transcript.endsWith('.jsonl')) return null;
  const max = Math.min(teto, TETO_PEDIDOS);
  const itens = []; // do mais recente ao mais antigo
  let usado = CABECALHO.length + 80; // a linha do que ficou de fora
  let esperando = null; // resposta curta à procura da pergunta logo antes dela
  let cheio = false;
  const por = (item) => {
    const l = linhaDe(item);
    if (usado + l.length + 1 > max) { cheio = true; return false; }
    usado += l.length + 1;
    itens.push({ quando: item.quando, texto: item.texto, linha: l });
    return true;
  };
  const soltar = (pergunta) => {
    if (esperando === null) return true;
    const item = { ...esperando, pergunta };
    esperando = null;
    return por(item);
  };
  let inteiro = false;
  try {
    inteiro = deTrasParaFrente(transcript, Date.now() + prazoMs, (l) => {
      const r = lerLinha(l);
      if (r === null) return true;
      if (r.tipo === 'pergunta') return soltar(r.texto);
      // A mensagem enviada durante o trabalho pode aparecer na fila e de novo
      // como mensagem.
      if (r.tipo === 'pedido' && esperando !== null && esperando.texto === r.texto && esperando.quando - r.quando < 600_000) return true;
      if (!soltar(null)) return false;
      if (r.tipo === 'respostas') {
        for (const p of r.pares.toReversed()) if (!por({ quando: r.quando, ...p })) return false;
        return true;
      }
      const ant = itens.at(-1);
      if (ant !== undefined && ant.texto === r.texto && Math.abs(ant.quando - r.quando) < 600_000) return true;
      if (r.curta) { esperando = r; return true; }
      return por(r);
    });
    if (!cheio) soltar(null);
  } catch {
    return null;
  }
  if (itens.length === 0) return null;
  const fora = inteiro && !cheio ? [] : [`(Os anteriores a ${rotuloData(itens.at(-1).quando)} não couberam aqui.)`];
  return [CABECALHO, ...fora, ...itens.map((i) => i.linha).toReversed()].join('\n');
}

// stdout do PreCompact: o Claude Code o usa como instrução do resumo
// (code.claude.com/docs/en/hooks, "PreCompact output"). Cobre os pedidos
// antigos que não cabem no bloco acima.
export const INSTRUCAO_RESUMO = [
  'Ao resumir, preserve o que o usuário pediu e decidiu em toda a conversa, inclusive o que já vinha de resumos anteriores:',
  '- cada pedido, correção e preferência ainda em vigor, com as palavras dele quando o detalhe importa (medida, posição, cor, nome, quantidade);',
  '- cada pergunta já respondida, com a resposta, para não ser feita de novo;',
  '- quando ele mudou de ideia, só a decisão mais recente, dizendo que substitui a anterior.',
].join('\n');
