import fs from 'node:fs';
import path from 'node:path';
import { ehObjeto, dois } from '../base.js';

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
// Quando nem tudo cabe: metade do espaço fica com os mais recentes, e a outra
// com o que é antigo e parece regra ou pedido de peso, encurtado. Medido em
// conversas longas marcadas à parte (spec da v0.9.4 §3).
const PARTE_RECENTE = 0.5;
const TETO_ANTIGO = 220;
const TETO_PERGUNTA_ANTIGA = 120;
const LONGO = 60;
// Sem \p: o Node sem ICU não aceita (test/sem-icu.test.js).
const REGRA = /(?<![a-zà-ÿ])(sempre|nunca|jamais|daqui (pra|para) frente|a partir de agora|de agora em diante|por padr[aã]o|garant[a-zà-ÿ]+|lembr[a-zà-ÿ]+|n[aã]o (pode|podem|quero|fa[cç]a|mex[ae]|use|toque|apague|mude|altere|esque[a-zà-ÿ]+|se esque[a-zà-ÿ]+)|evit[a-zà-ÿ]+|us[ae] s[oó]|tem que|t[eê]m que|precisa[a-zà-ÿ]*|deve[a-zà-ÿ]*|somente|apenas|cuidado|sem [a-zà-ÿ]+r|always|never|from now on|by default|must|make sure|ensure|don['’]?t|do not|avoid|only|remember)(?![a-zà-ÿ])/i;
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

// Senha ou chave colada na conversa não volta: a palavra com prefixo conhecido
// de chave, ou com um trecho que parece sorteado, com ou sem pontuação em volta.
const PALAVRA = /[^\s"'`<>()[\]{},;]{20,}/g;
const CHAVE_CONHECIDA = /^(sk-|sk_|pk_|rk_|gh[opsu]_|github_pat_|xox[abp]-|AKIA|AIza|eyJ)/;
// Trecho sorteado alterna minúscula, maiúscula e número a toda hora; palavra,
// nome composto e nome de arquivo, não (inicial maiúscula não conta como
// troca). Com 1/4 de trocas, 4 000 códigos sorteados de 24 letras ou mais
// escapam em 2,3% ou menos, e nenhum de 3 900 nomes de código reais é pego.
const TROCA = /[a-z](?=[A-Z0-9])|[A-Z](?=[0-9])|[0-9](?=[A-Za-z])/g;
const sorteado = (s) => s.length >= 24 && /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s)
  && (s.match(TROCA) ?? []).length >= s.length / 4;
// Link fica: o endereço de um documento também parece sorteado.
const pareceCodigo = (p) => CHAVE_CONHECIDA.test(p)
  || (!p.includes('://') && p.split(/[^A-Za-z0-9+/_=-]/).some(sorteado));
const limparTexto = (s) => limpar(s).replace(PALAVRA, (p) => (pareceCodigo(p) ? '[código omitido]' : p));

// Guarda o começo e o fim: a correção costuma vir no fim do pedido.
function cortar(s, max) {
  if (s.length <= max) return s;
  const fim = Math.floor(max / 3);
  return `${s.slice(0, max - fim - 5).toWellFormed()} […] ${s.slice(-fim).toWellFormed()}`;
}

// O pedido antigo encurtado: se a regra está no meio, é ela que fica.
function cortarNaRegra(s) {
  const m = s.length > TETO_ANTIGO ? REGRA.exec(s) : null;
  if (m === null || m.index < TETO_ANTIGO / 2) return cortar(s, TETO_ANTIGO);
  const trecho = s.slice(m.index - 20, m.index + 120);
  return `${s.slice(0, 65).toWellFormed()} […] ${trecho.toWellFormed()} […]`;
}

// O texto colado pode ser de terceiros: vai marcado como colado e curto.
function textoDoPedido(bruto) {
  const colados = [];
  const proprio = limparTexto(bruto.replace(/<pasted_content\b[^>]*>([\s\S]*?)<\/pasted_content[^>]*>/g, (_t, dentro) => { colados.push(limparTexto(dentro)); return ' '; }));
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


// Uma linha do transcript: { tipo: 'pedido' | 'respostas' | 'pergunta', ... } ou null.
// `querPergunta` falso pula o texto do assistente, que só serve para dar sentido
// a uma resposta curta. A ordem das buscas poupa as linhas grandes de resultado.
export function lerLinha(l, querPergunta = true) {
  const curta = l.length <= LINHA_RESPOSTA_MAX;
  const resultado = l.includes(M.resultado);
  if (resultado && !curta) return null;
  const respostas = resultado && l.includes(M.respostas);
  const usuario = l.includes(M.usuario);
  const pedido = !resultado && (usuario || l.includes(M.humano) || l.includes(M.fila));
  const pergunta = querPergunta && !usuario && curta && l.includes(M.assistente) && l.includes(M.texto);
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
      return { pergunta: cortar(limpar(q), TETO_PERGUNTA), texto: cortar(limparTexto(r), TETO_ITEM) };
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
      if (Date.now() > limiteMs) return false;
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

function rotuloData(ms) {
  const d = new Date(ms);
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
}
const linhaDe = (i) => `- ${rotuloData(i.quando)}${i.pergunta ? ` | Claude perguntou: "${i.pergunta}" | usuário:` : ' |'} "${i.texto}"`;

const peso = (i) => (REGRA.test(i.texto) ? 2 : 0) + (i.texto.length > LONGO && !i.pergunta ? 1 : 0);

// `itens` vem do mais recente ao mais antigo. Devolve as linhas na mesma ordem,
// o instante do mais antigo entre os recentes e quantos ficaram de fora.
export function escolher(itens, espaco) {
  const linhas = itens.map(linhaDe);
  const custo = (l) => l.length + 1;
  if (linhas.reduce((s, l) => s + custo(l), 0) <= espaco) return { linhas, desde: null, fora: 0 };
  const postas = new Map();
  let usado = 0;
  let n = 0;
  for (; n < itens.length && usado + custo(linhas[n]) <= (n === 0 ? espaco : espaco * PARTE_RECENTE); n++) {
    usado += custo(linhas[n]);
    postas.set(n, linhas[n]);
  }
  const antigos = itens.map((item, i) => ({ item, i, p: peso(item) })).slice(n).filter((x) => x.p > 0).sort((a, b) => b.p - a.p || a.i - b.i);
  for (const { item, i } of antigos) {
    const l = linhaDe({ ...item, texto: cortarNaRegra(item.texto), pergunta: item.pergunta ? cortar(item.pergunta, TETO_PERGUNTA_ANTIGA) : item.pergunta });
    if (usado + custo(l) > espaco) continue;
    usado += custo(l);
    postas.set(i, l);
  }
  return { linhas: [...postas].sort((a, b) => a[0] - b[0]).map(([, l]) => l), desde: n > 0 ? itens[n - 1].quando : null, fora: itens.length - postas.size };
}

// O gancho se encerra aos 4 s e perderia a saída toda. Num PC lento, a leitura
// cede: usa o que sobra até 3 s desde o início do processo.
export const prazoDaLeitura = (passadosMs) => Math.max(200, Math.min(PRAZO_MS, 3_000 - passadosMs));

// O bloco pronto para o additionalContext, ou null. `teto` já vem descontado
// do resto da saída do hook.
export function blocoPedidos({ transcript, teto = TETO_PEDIDOS, prazoMs = PRAZO_MS }) {
  if (typeof transcript !== 'string' || !path.isAbsolute(transcript) || !transcript.endsWith('.jsonl')) return null;
  const max = Math.min(teto, TETO_PEDIDOS);
  const itens = []; // do mais recente ao mais antigo
  let esperando = null; // resposta curta à procura da pergunta logo antes dela
  const por = (item) => {
    itens.push(item);
    return true;
  };
  const soltar = (pergunta) => {
    if (esperando === null) return true;
    const item = { ...esperando, pergunta };
    esperando = null;
    return por(item);
  };
  let inteiro;
  try {
    inteiro = deTrasParaFrente(transcript, Date.now() + prazoMs, (l) => {
      const r = lerLinha(l, esperando !== null);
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
    soltar(null);
  } catch {
    return null;
  }
  if (itens.length === 0) return null;
  // 300: a linha do que ficou de fora.
  const { linhas, desde, fora } = escolher(itens, max - CABECALHO.length - 300);
  if (linhas.length === 0) return null;
  const notas = [];
  if (!inteiro) notas.push(`Os anteriores a ${rotuloData(itens.at(-1).quando)} não foram lidos.`);
  if (fora > 0) notas.push(`Anteriores a ${rotuloData(desde ?? itens[0].quando)}: só regras e pedidos mais longos, encurtados; ${fora} não couberam aqui, e um deles pode ter mudado uma regra antiga.`);
  return [CABECALHO, ...(notas.length === 0 ? [] : [`(${notas.join(' ')})`]), ...linhas.toReversed()].join('\n');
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
