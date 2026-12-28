import fs from 'node:fs';
import path from 'node:path';
import { deslocar, linhasEnsina, mudancasDaEdicao, trechoCitado } from './linha.js';

// Acompanha o registro de uma conversa e tira dele as lições (v1.0.0). Só texto
// do assistente na conversa principal vira lição. O formato do registro é
// interno do Claude Code: linha estranha é pulada, nunca derruba.

const TIQUE_MAX = 4 * 1024 * 1024;
const LINHA_MAX = 2 * 1024 * 1024;
const LICOES_MAX = 50;
const EDICOES_MAX = 200;
const AGENTES_MAX = 10;
const FIM_DO_AGENTE = 16 * 1024 * 1024;
const GUARDADO_MAX = 8 * 1024 * 1024; // caracteres de edições na memória
const QUEBRA = 10;

const barras = (p) => {
  const r = p.replaceAll('\\', '/').replace(/^\.\//, '');
  return process.platform === 'win32' ? r.toLowerCase() : r;
};
const mesmoArquivo = (absoluto, citado) => {
  const a = barras(absoluto);
  const c = barras(citado);
  return a === c || a.endsWith(`/${c}`);
};

function lerTrecho(arquivo, inicio, max) {
  const h = fs.openSync(arquivo, 'r');
  try {
    const b = Buffer.alloc(max);
    return b.subarray(0, fs.readSync(h, b, 0, max, inicio));
  } finally {
    fs.closeSync(h);
  }
}

// As linhas do registro que contêm `marca`, sem virar texto o resto dele.
function linhasCom(buffer, marca) {
  const linhas = [];
  for (let i = buffer.indexOf(marca); i !== -1;) {
    const de = buffer.lastIndexOf(QUEBRA, i) + 1;
    const fim = buffer.indexOf(QUEBRA, i);
    const ate = fim === -1 ? buffer.length : fim;
    linhas.push(buffer.toString('utf8', de, ate));
    i = buffer.indexOf(marca, ate);
  }
  return linhas;
}

const tamanhoDe = (e) => [...(e.velhas ?? []), ...e.novas].reduce((soma, l) => soma + l.length + 1, 0);
// As mais novas que cabem no teto da memória; a última sempre fica.
function queCabem(edicoes) {
  let soma = 0;
  return edicoes.slice(-EDICOES_MAX).reverse().filter((e, i) => {
    soma += e.tamanho;
    return i === 0 || soma <= GUARDADO_MAX;
  }).reverse();
}

const objeto = (linha) => {
  try { return JSON.parse(linha); } catch { return null; }
};
const blocos = (o) => (Array.isArray(o.message?.content) ? o.message.content : []);
const instante = (o) => {
  const ms = Date.parse(o.timestamp);
  return Number.isFinite(ms) ? ms : null;
};

const edicoesDe = (o) => mudancasDaEdicao(o?.toolUseResult).map((t) => ({ ...t, em: instante(o), tamanho: tamanhoDe(t) }));

export class Conversa {
  constructor({ sessao, transcript, cwd, desde, desdeEm = 0 }) {
    Object.assign(this, { sessao, transcript, cwd, desde, desdeEm });
    this.recomecar(desde);
  }

  recomecar(posicao) {
    this.posicao = posicao;
    this.sobra = Buffer.alloc(0);
    this.pulando = false;
    this.licoes = [];
    this.edicoes = [];
    this.doAgente = new Map(); // arquivo do agente → { size, edicoes }
    this.mensagemDe = new Map(); // tool_use de edição → mensagem
  }

  // Lê o que chegou desde a última vez, até o teto do tique.
  ler() {
    const { size } = fs.statSync(this.transcript);
    if (size < this.posicao) this.recomecar(0);
    if (size === this.posicao) return;
    const lido = lerTrecho(this.transcript, this.posicao, Math.min(size - this.posicao, TIQUE_MAX));
    this.posicao += lido.length;
    let resto = Buffer.concat([this.sobra, lido]);
    for (let fim = resto.indexOf(QUEBRA); fim !== -1; fim = resto.indexOf(QUEBRA)) {
      if (this.pulando) this.pulando = false;
      else if (fim <= LINHA_MAX) this.linha(resto.subarray(0, fim).toString('utf8'));
      resto = resto.subarray(fim + 1);
    }
    if (resto.length > LINHA_MAX) this.pulando = true;
    this.sobra = this.pulando ? Buffer.alloc(0) : Buffer.from(resto);
  }

  // O filtro de texto poupa o JSON.parse da maioria das linhas.
  linha(texto) {
    if (texto.includes('"structuredPatch"')) this.guardarEdicao(objeto(texto));
    else if (texto.includes('Ensina:') || /"name":"(?:Edit|Write|MultiEdit)"/.test(texto)) this.assistente(objeto(texto));
  }

  guardarEdicao(o) {
    if (o?.type !== 'user' || o.isSidechain === true) return;
    const mensagem = this.mensagemDe.get(blocos(o)[0]?.tool_use_id);
    const novas = edicoesDe(o);
    if (novas.length === 0) return;
    const antes = this.edicoes.map((e) => (e.arquivo === novas[0].arquivo ? deslocar(e, novas) : e));
    this.edicoes = queCabem([...antes, ...novas]);
    // A linha pode vir na mesma mensagem da edição, antes de ela terminar. A que
    // já tinha trecho só o troca por outro mais perto do número que ela cita.
    if (mensagem === undefined) return;
    for (const l of this.licoes) if (l.mensagem === mensagem && (l.edicao === null || l.perto !== null)) l.edicao = this.edicaoDe(l) ?? l.edicao;
  }

  edicaoDe(licao) {
    return trechoCitado(this.edicoes.filter((e) => mesmoArquivo(e.arquivo, licao.arquivo)), licao.perto);
  }

  assistente(o) {
    if (o?.type !== 'assistant' || o.isSidechain === true) return;
    const mensagem = o.message?.id;
    for (const [i, b] of blocos(o).entries()) {
      if (b?.type === 'tool_use') this.mensagemDe.set(b.id, mensagem);
      if (b?.type !== 'text' || typeof b.text !== 'string') continue;
      for (const [k, l] of linhasEnsina(b.text).entries()) this.ensinar({ ...l, chave: `${this.sessao}:${o.uuid}:${i}:${k}`, mensagem, em: instante(o) });
    }
  }

  ensinar(licao) {
    licao.edicao = this.edicaoDe(licao) ?? this.edicaoDeAgente(licao);
    this.licoes = [...this.licoes, licao].slice(-LICOES_MAX);
  }

  edicoesDoAgente({ arquivo, size }) {
    const antes = this.doAgente.get(arquivo);
    if (antes?.size === size) return antes.edicoes;
    const fim = lerTrecho(arquivo, Math.max(0, size - FIM_DO_AGENTE), Math.min(size, FIM_DO_AGENTE));
    const edicoes = queCabem(linhasCom(fim, '"structuredPatch"').map(objeto).flatMap(edicoesDe));
    this.doAgente.set(arquivo, { size, edicoes });
    return edicoes;
  }

  // Os agentes da conversa gravam à parte, em <conversa>/subagents/.
  edicaoDeAgente(licao) {
    const pasta = path.join(this.transcript.replace(/\.jsonl$/, ''), 'subagents');
    try {
      const recentes = fs.readdirSync(pasta).filter((n) => n.endsWith('.jsonl')).map((n) => path.join(pasta, n))
        .map((arquivo) => ({ arquivo, ...fs.statSync(arquivo) }))
        .sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, AGENTES_MAX);
      const achadas = recentes.flatMap((a) => this.edicoesDoAgente(a)
        .filter((e) => mesmoArquivo(e.arquivo, licao.arquivo) && (licao.em === null || e.em === null || e.em <= licao.em)));
      return trechoCitado(achadas.sort((a, b) => (a.em ?? 0) - (b.em ?? 0)), licao.perto);
    } catch {
      return null;
    }
  }
}
