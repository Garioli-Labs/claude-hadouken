import fs from 'node:fs';
import path from 'node:path';
import { dirDados } from '../base.js';
import { barraDaConfig } from '../config/ler.js';
import { gravarJsonAtomico, lerJson } from '../estado.js';
import { idiomaEfetivo } from '../idioma.js';
import { lerCatalogo } from '../praticas/catalogo.js';
import { avisarAberto, avisarFechado, conversasDe, limparVelhos, pastasAbertas } from './aberto.js';
import { Conversa } from './conversa.js';

// O que a extensão do VS Code chama para o painel Hadouken Ensina (v1.0.0). A
// posição de leitura de cada conversa fica na memória deste módulo.

const ARQ_SABIDAS = 'ensina.json';
const SABIDAS_MAX_BYTES = 64 * 1024;
const LIMPAR_MS = 3_600_000;
const CONVERSAS_MAX = 5;
const RENOVAR_MS = 30_000; // o aviso de painel aberto vale 3 min (aberto.js)
const RECENTE_MS = 12 * 3_600_000;
let limpoEm = 0;
const conversas = new Map();
const renovado = new Map(); // janela → { em, pastas, dir }
const catalogos = new Map();

const catalogo = (idioma) => {
  if (!catalogos.has(idioma)) catalogos.set(idioma, lerCatalogo(idioma));
  return catalogos.get(idioma);
};

export function sabidas(dir) {
  const r = lerJson(path.join(dir, ARQ_SABIDAS), SABIDAS_MAX_BYTES);
  return new Set(r.ok && Array.isArray(r.valor?.sabidas) ? r.valor.sabidas.filter((x) => typeof x === 'string') : []);
}

// saber: true guarda, false tira; id null volta a mostrar todas.
export function marcarSabida(id, saber, dir = dirDados()) {
  if (id !== null && !catalogo('pt').has(id)) return false;
  const atuais = id === null ? new Set() : sabidas(dir);
  if (id !== null && saber) atuais.add(id);
  else atuais.delete(id);
  return gravarJsonAtomico(path.join(dir, ARQ_SABIDAS), { v: 1, sabidas: [...atuais] }).ok === true;
}

function acompanhar(c) {
  let conversa = conversas.get(c.sessao);
  if (conversa === undefined || conversa.transcript !== c.transcript) {
    conversa = new Conversa(c);
    conversas.set(c.sessao, conversa);
  }
  try { conversa.ler(); } catch { /* registro ainda não criado ou já apagado */ }
  return conversa;
}

const mexidaEm = (arquivo) => {
  try { return fs.statSync(arquivo).mtimeMs; } catch { return 0; }
};
// As conversas em uso; as paradas há horas não voltam ao painel.
const emUso = (lista, agoraMs) => lista.map((c) => ({ ...c, mexida: mexidaEm(c.transcript) }))
  .filter((c) => agoraMs - c.mexida < RECENTE_MS).sort((a, b) => b.mexida - a.mexida).slice(0, CONVERSAS_MAX);

const absoluto = (cwd, l) => l.edicao?.arquivo ?? path.resolve(cwd, l.arquivo);

function renovarAberto(dir, { janela, pastas, agoraMs }) {
  const antes = renovado.get(janela);
  const mesmas = antes?.dir === dir && antes.pastas === pastas.join('\n');
  if (mesmas && Math.abs(agoraMs - antes.em) < RENOVAR_MS) return;
  avisarAberto(dir, { janela, pastas, agoraMs });
  renovado.set(janela, { em: agoraMs, pastas: pastas.join('\n'), dir });
}

// As lições das conversas destas pastas, da mais nova para a mais velha.
export function estadoEnsina({ pastas, janela, visivel, agoraMs = Date.now(), dir = dirDados() }) {
  renovarAberto(dir, { janela, pastas, agoraMs });
  return visivel ? lerLicoes({ pastas, agoraMs, dir }) : { idioma: idiomaDe(dir), licoes: null };
}

// v1.2.0: as lições para quem só as mostra no código (o servidor do Zed). Quem
// liga o Ensina é o painel: sem um aberto nesta pasta, null.
export function licoesDoAberto({ pasta, agoraMs = Date.now(), dir = dirDados() }) {
  const pastas = pastasAbertas(dir, pasta, agoraMs);
  return pastas.length === 0 ? null : lerLicoes({ pastas, agoraMs, dir });
}

const idiomaDe = (dir) => idiomaEfetivo(dir, barraDaConfig(dir).idioma);

function lerLicoes({ pastas, agoraMs, dir }) {
  const idioma = idiomaDe(dir);
  if (agoraMs - limpoEm > LIMPAR_MS) {
    limpoEm = agoraMs;
    limparVelhos(dir, agoraMs);
  }
  const praticas = catalogo(idioma);
  const jaSabe = sabidas(dir);
  const emCurso = emUso(conversasDe(dir, pastas), agoraMs);
  for (const sessao of conversas.keys()) if (!emCurso.some((c) => c.sessao === sessao)) conversas.delete(sessao);
  const licoes = emCurso.map(acompanhar).flatMap((c) => c.licoes.filter((l) => praticas.has(l.id) && !jaSabe.has(l.id) && (l.em ?? Infinity) >= c.desdeEm).map((l) => {
    const { nome, naoVale, fonte } = praticas.get(l.id);
    return {
      chave: l.chave, id: l.id, nome, naoVale, fonte, porque: l.porque, em: l.em,
      arquivo: path.basename(l.arquivo.replaceAll('\\', '/')), caminho: absoluto(c.cwd, l),
      linha: l.edicao?.linha ?? null, inicio: l.edicao?.inicio ?? null, antes: l.edicao?.antes ?? null, depois: l.edicao?.depois ?? null,
    };
  }));
  return { idioma, licoes: licoes.sort((a, b) => (b.em ?? 0) - (a.em ?? 0)), escondidas: jaSabe.size };
}

export function fecharEnsina(janela, dir = dirDados()) {
  renovado.delete(janela);
  avisarFechado(dir, janela);
}
