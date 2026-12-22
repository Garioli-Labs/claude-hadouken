import fs from 'node:fs';
import path from 'node:path';
import { apagar, ehObjeto, esperar, fechar, numeroFinito, renomearDeNovo } from '../base.js';
import { gravarJsonAtomico, lerJson } from '../estado.js';
import { CONHECIDAS, FAMILIAS, comparar, lerVersao } from './versao.js';

// Em que modelo os agentes rodaram, em <dir>/modelos-agentes.json. Só entra o
// que foi reconstruído de listas fechadas e números (nunca o ID cru nem valor
// de variável), então o arquivo tem tamanho limitado. Versões em texto
// 'maior.menor'. Ilegível vale como vazio.

export const ARQ_MODELOS_AGENTES = 'modelos-agentes.json';
const MAX_BYTES = 16 * 1024;
const AVISOS_MAX = 40;
// Os ganchos de agentes lançados juntos rodam ao mesmo tempo: ler e regravar
// só com a trava, senão dois avisam e um apaga o que o outro anotou.
const ARQ_TRAVA = `${ARQ_MODELOS_AGENTES}.lock`;
const TRAVA_VENCIDA_MS = 10_000;
const TRAVA_PRAZO_MS = 2_000;
const TRAVA_ESPERA_MS = 20;
// No Windows, criar sobre um arquivo ainda sendo apagado dá EPERM ou EACCES.
const ocupada = (e) => e?.code === 'EEXIST' || renomearDeNovo(e, 0);
const PROVEDORES = Object.freeze(['anthropic', 'bedrock', 'vertex', 'foundry', 'outro']);
const DE_NUVEM = Object.freeze([['CLAUDE_CODE_USE_BEDROCK', 'bedrock'], ['CLAUDE_CODE_USE_VERTEX', 'vertex'], ['CLAUDE_CODE_USE_FOUNDRY', 'foundry']]);
const NUMERO = /^(\d{1,2})\.(\d{1,2})$/;
const AVISO = /^(?:opus|sonnet|haiku|fable):\d{1,2}\.\d{1,2}:[a-z-]{1,30}$/;

const ligada = (v) => typeof v === 'string' && /^(1|true|yes|on)$/i.test(v.trim());
const daAnthropic = (url) => {
  try {
    const host = new URL(url).hostname;
    return host === 'anthropic.com' || host.endsWith('.anthropic.com');
  } catch {
    return false;
  }
};

export function provedorDe(env) {
  const nuvem = DE_NUVEM.find(([nome]) => ligada(env?.[nome]));
  if (nuvem !== undefined) return nuvem[1];
  const base = env?.ANTHROPIC_BASE_URL;
  return typeof base === 'string' && base !== '' && !daAnthropic(base) ? 'outro' : 'anthropic';
}

// '5.6' → { maior: 5, menor: 6 }, ou null.
export function deTexto(texto) {
  const m = typeof texto === 'string' ? NUMERO.exec(texto) : null;
  return m === null ? null : { maior: Number(m[1]), menor: Number(m[2]) };
}
const emTexto = (v) => `${v.maior}.${v.menor}`;

function vistasValidas(bruto) {
  const r = {};
  for (const provedor of PROVEDORES) {
    for (const familia of FAMILIAS) {
      const v = deTexto(bruto?.[provedor]?.[familia]);
      if (v !== null) (r[provedor] ??= {})[familia] = emTexto(v);
    }
  }
  return r;
}

function usadasValidas(bruto) {
  const r = {};
  for (const familia of FAMILIAS) {
    const u = bruto?.[familia];
    const v = deTexto(u?.versao);
    if (v !== null && PROVEDORES.includes(u.provedor) && numeroFinito(u.quando)) {
      r[familia] = { provedor: u.provedor, versao: emTexto(v), quando: u.quando };
    }
  }
  return r;
}

// Sempre o arquivo inteiro, reconstruído: quem grava regrava tudo e não apaga
// o que é de outra função.
function ler(dir) {
  const lido = lerJson(path.join(dir, ARQ_MODELOS_AGENTES), MAX_BYTES);
  const v = lido.ok && ehObjeto(lido.valor) && lido.valor.v === 1 ? lido.valor : {};
  const lista = (x) => (Array.isArray(x) ? x : []);
  return {
    vistas: vistasValidas(v.vistas),
    usadas: usadasValidas(v.usadas),
    avisos: lista(v.avisos).filter((a) => typeof a === 'string' && AVISO.test(a)).slice(-AVISOS_MAX),
    manter: FAMILIAS.filter((f) => lista(v.manter).includes(f)),
  };
}
const gravar = (dir, dados) => gravarJsonAtomico(path.join(dir, ARQ_MODELOS_AGENTES), { v: 1, ...dados }).ok;

// Trava de um processo morto há mais de 10 s não prende ninguém.
function soltarVencida(arquivo) {
  try {
    const info = fs.lstatSync(arquivo);
    if (info.isFile() && Date.now() - info.mtimeMs > TRAVA_VENCIDA_MS) apagar(arquivo);
  } catch { /* já saiu */ }
}

function pegarTrava(arquivo) {
  const fim = Date.now() + TRAVA_PRAZO_MS;
  do {
    try {
      fechar(fs.openSync(arquivo, 'wx'));
      return true;
    } catch (e) {
      if (!ocupada(e)) return false;
      soltarVencida(arquivo);
      esperar(TRAVA_ESPERA_MS);
    }
  } while (Date.now() < fim);
  return false;
}

// fn(dados) com a trava na mão; sem consegui-la, devolve `semTrava`.
function comTrava(dir, fn, semTrava) {
  try { fs.mkdirSync(dir, { recursive: true }); } catch { return semTrava; }
  const arquivo = path.join(dir, ARQ_TRAVA);
  if (!pegarTrava(arquivo)) return semTrava;
  try {
    return fn(ler(dir));
  } finally {
    apagar(arquivo);
  }
}

function maisNova(dados, provedor, familia) {
  const vista = deTexto(dados.vistas[provedor]?.[familia]);
  const tabela = provedor === 'anthropic' ? CONHECIDAS[familia] : null;
  if (vista === null) return tabela;
  return tabela !== null && comparar(tabela, vista) > 0 ? tabela : vista;
}

// Anota o modelo em que um agente rodou. Devolve { familia, usada, maisNova,
// defasada } ou null (ID, provedor ou instante que não vale).
export function anotar(dir, { modelo, provedor, agoraMs } = {}) {
  const v = lerVersao(modelo);
  if (v === null || !PROVEDORES.includes(provedor) || !numeroFinito(agoraMs)) return null;
  const somar = (d) => {
    const vista = deTexto(d.vistas[provedor]?.[v.familia]);
    if (vista === null || comparar(v, vista) > 0) (d.vistas[provedor] ??= {})[v.familia] = emTexto(v);
    d.usadas[v.familia] = { provedor, versao: emTexto(v), quando: agoraMs };
    return d;
  };
  // Sem a trava não grava, mas a comparação continua valendo.
  const dados = comTrava(dir, (d) => { gravar(dir, somar(d)); return d; }, null) ?? somar(ler(dir));
  const nova = maisNova(dados, provedor, v.familia);
  return { familia: v.familia, usada: emTexto(v), maisNova: emTexto(nova), defasada: comparar(v, nova) < 0 };
}

// Por família, a última versão usada e a mais nova conhecida no provedor dela.
export function resumo(dir) {
  const dados = ler(dir);
  return Object.keys(dados.usadas).sort().map((familia) => {
    const u = dados.usadas[familia];
    return { familia, usada: u.versao, maisNova: emTexto(maisNova(dados, u.provedor, familia)), quando: u.quando, manter: dados.manter.includes(familia) };
  });
}

// A pessoa fixou a versão de propósito: cala o aviso dessa família.
export function marcarManter(dir, familia, ligado) {
  if (!FAMILIAS.includes(familia)) return { ok: false };
  const ok = comTrava(dir, (dados) => {
    dados.manter = dados.manter.filter((f) => f !== familia);
    if (ligado === true) dados.manter.push(familia);
    return gravar(dir, dados);
  }, false);
  return { ok };
}

// true = avisar agora. Grava a memória antes: sem conseguir gravar não avisa,
// para uma pasta sem escrita não repetir o aviso a cada agente.
export function lembrarAviso(dir, { familia, usada, causa } = {}) {
  const chave = `${familia}:${usada}:${causa}`;
  if (!AVISO.test(chave)) return false;
  return comTrava(dir, (dados) => {
    if (dados.manter.includes(familia) || dados.avisos.includes(chave)) return false;
    dados.avisos = [...dados.avisos, chave].slice(-AVISOS_MAX);
    return gravar(dir, dados);
  }, false);
}
