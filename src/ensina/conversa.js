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
const FIM_DO_AGENTE = 1024 * 1024;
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

const objeto = (linha) => {
  try { return JSON.parse(linha); } catch { return null; }
};
const blocos = (o) => (Array.isArray(o.message?.content) ? o.message.content : []);
const instante = (o) => {
  const ms = Date.parse(o.timestamp);
  return Number.isFinite(ms) ? ms : null;
};

const edicoesDe = (o) => mudancasDaEdicao(o?.toolUseResult).map((t) => ({ ...t, em: instante(o) }));

export class Conversa {
  constructor({ sessao, transcript, cwd, desde }) {
    Object.assign(this, { sessao, transcript, cwd, desde });
    this.recomecar(desde);
  }

  recomecar(posicao) {
    this.posicao = posicao;
    this.sobra = Buffer.alloc(0);
    this.pulando = false;
    this.licoes = [];
    this.edicoes = [];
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
      else this.linha(resto.subarray(0, fim).toString('utf8'));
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
    const novas = edicoesDe(o).map((e) => ({ ...e, mensagem }));
    if (novas.length === 0) return;
    const antes = this.edicoes.map((e) => (e.arquivo === novas[0].arquivo ? deslocar(e, novas) : e));
    this.edicoes = [...antes, ...novas].slice(-EDICOES_MAX);
    // A linha pode vir na mesma mensagem da edição, antes de ela terminar.
    if (mensagem === undefined) return;
    for (const l of this.licoes) if (l.mensagem === mensagem) l.edicao = this.edicaoDe(l, (e) => e.mensagem === mensagem) ?? l.edicao;
  }

  edicaoDe(licao, vale = () => true) {
    return trechoCitado(this.edicoes.filter((e) => vale(e) && mesmoArquivo(e.arquivo, licao.arquivo)), licao.perto);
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

  // Os agentes da conversa gravam à parte, em <conversa>/subagents/.
  edicaoDeAgente(licao) {
    const pasta = path.join(this.transcript.replace(/\.jsonl$/, ''), 'subagents');
    try {
      const recentes = fs.readdirSync(pasta).filter((n) => n.endsWith('.jsonl')).map((n) => path.join(pasta, n))
        .map((arquivo) => ({ arquivo, ...fs.statSync(arquivo) }))
        .sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, AGENTES_MAX);
      const achadas = recentes.flatMap(({ arquivo, size }) => lerTrecho(arquivo, Math.max(0, size - FIM_DO_AGENTE), Math.min(size, FIM_DO_AGENTE)).toString('utf8').split('\n')
        .filter((l) => l.includes('"structuredPatch"')).map(objeto).flatMap(edicoesDe)
        .filter((e) => mesmoArquivo(e.arquivo, licao.arquivo) && (licao.em === null || e.em === null || e.em <= licao.em)));
      return trechoCitado(achadas.sort((a, b) => (a.em ?? 0) - (b.em ?? 0)), licao.perto);
    } catch {
      return null;
    }
  }
}
