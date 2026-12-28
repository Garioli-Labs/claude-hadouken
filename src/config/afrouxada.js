import fs from 'node:fs';
import path from 'node:path';
import { gravarJsonAtomico } from '../estado.js';
import { dois, ehObjeto, esperar, numeroFinito, renomearDeNovo } from '../base.js';
import { lerSemLink } from '../guarda/arquivo.js';
import { anexarEvento, detalheValido } from '../guarda/registros.js';
import { textos } from '../idioma-textos.js';

const T = textos('config');

// Registro do que afrouxou a config (spec v0.7.0 §3.5 e §4.4). Toda gravação
// que afrouxa pelo código do plugin grava o evento 'config-afrouxada' em
// guarda-eventos.json e atualiza o aviso pendente, que o SessionStart seguinte
// mostra à pessoa (fora do contexto do Claude) em toda sessão e só sai quando a
// pessoa abre o /hadouken:config. Mesmo desenho do aviso de reparos
// (saude/reparo.js): arquivo próprio, lstat, teto de bytes, gravação atômica. O
// aviso agrega por alvo: um alvo repetido soma `n` e não empurra outro para
// fora. A escrita direta no config.json e a remoção ou a adulteração deste
// arquivo pelo shell continuam sem rastro (SECURITY.md, R1). Nenhuma das
// funções lança.

export const ARQ_AFROUXADA_AVISAR = 'config-afrouxada-avisar.json';
// A trava do aviso: própria, para não se misturar com a do config.json
// (config/trava.js). Quem registra e quem consome leem, mudam e gravam o aviso
// por inteiro; sem ela, 24 registros juntos deixavam 20 alvos e o consumo
// apagava o alvo registrado entre a leitura e a remoção.
const ARQ_TRAVA_AVISAR = 'config-afrouxada-avisar.lock';
const TRAVA_VENCIDA_MS = 10_000;
// A espera é por dono: trava trocando de mão é fila andando, e desistir ali grava
// por cima de quem está com ela. A espera extra da fila é uma só para as chamadas
// seguidas do processo: o /hadouken:config pega a trava duas vezes, e 2 + 2 + 4
// cabem nos 10 s do hook. Volta inteira depois de FILA_RENOVA_MS sem uso.
const TRAVA_ESPERA_MS = 2_000;
const TRAVA_FILA_MS = 4_000;
const FILA_RENOVA_MS = 10_000;
const fila = { restaMs: TRAVA_FILA_MS, usadaEmMs: 0 };
const TRAVA_PASSO_MS = 10;
const AVISAR_MAX_BYTES = 16 * 1024;
const ALVOS_MAX = 64;
const SUPERFICIES_MAX = 4;
const NA_LINHA = 5;
// Alvo e superfície do aviso: texto curto de caracteres fixos; o que fugir vira estes.
const ALVO = /^[A-Za-z0-9._-]{1,40}$/;
const SUPERFICIE = /^[A-Za-z0-9._-]{1,16}$/;
const DESCONHECIDO = 'desconhecido';
const DESCONHECIDA = 'desconhecida';
// O que o aviso diz quando o caminho existe e não é um aviso válido (adulterado,
// pasta, link, acima do teto): texto fixo, nada do que estava lá.
export const LINHA_ILEGIVEL = () => T('hadouken: o aviso de config afrouxada está ilegível; revise com /hadouken:config.');

const dataValida = (s) => typeof s === 'string' && Number.isFinite(Date.parse(s));
const ehAlvo = (a) => ehObjeto(a) && typeof a.alvo === 'string' && ALVO.test(a.alvo)
  && Array.isArray(a.superficies) && a.superficies.length >= 1 && a.superficies.length <= SUPERFICIES_MAX
  && a.superficies.every((s) => typeof s === 'string' && SUPERFICIE.test(s))
  && Number.isInteger(a.n) && a.n >= 1 && dataValida(a.ultimo);

// O aviso pendente na forma da spec (§4.4), ou null: ausente, ilegível, acima
// do teto, link simbólico ou fora do formato.
function lerPendente(dir) {
  const r = lerSemLink(path.join(dir, ARQ_AFROUXADA_AVISAR), AVISAR_MAX_BYTES);
  const v = r.ok ? r.valor : null;
  if (!ehObjeto(v) || v.v !== 1 || !Array.isArray(v.alvos)) return null;
  if (v.alvos.length < 1 || v.alvos.length > ALVOS_MAX || !v.alvos.every(ehAlvo)) return null;
  if (new Set(v.alvos.map((a) => a.alvo)).size !== v.alvos.length) return null;
  return v.alvos.map(({ alvo, superficies, n, ultimo }) => ({ alvo, superficies: [...superficies], n, ultimo }));
}

// Quanto menor, mais importante: o que a linha mostra primeiro.
function prioridade(alvo) {
  if (alvo.startsWith('guarda.')) return 0;
  if (alvo.startsWith('protecoes.')) return 1;
  if (alvo.startsWith('roteamento.')) return 2;
  if (alvo.startsWith('agente.')) return 3;
  if (alvo === 'janela') return 4;
  if (alvo === 'aprendizado') return 5;
  return 6;
}
const maisImportante = (a, b) => prioridade(a.alvo) - prioridade(b.alvo) || Date.parse(b.ultimo) - Date.parse(a.ultimo);

// No Windows, criar um arquivo que outro processo está apagando dá EPERM,
// EACCES ou EBUSY em vez de EEXIST: a trava está de saída, e vale esperar.
const saindo = (e) => process.platform === 'win32' && renomearDeNovo(e, 1);

// Pega a trava do aviso, esperando até TRAVA_ESPERA_MS por dono e, com a fila
// andando, o que resta de TRAVA_FILA_MS além da primeira espera; vencida em 10 s (de processo que morreu). Devolve a função que a solta, ou null se não veio.
function pegarTravaAviso(dir) {
  const fimDaEspera = Date.now() + TRAVA_ESPERA_MS;
  if (Date.now() - fila.usadaEmMs > FILA_RENOVA_MS) fila.restaMs = TRAVA_FILA_MS;
  try {
    return esperarTrava(path.join(dir, ARQ_TRAVA_AVISAR), dir, fimDaEspera, fimDaEspera + fila.restaMs);
  } finally {
    const extraMs = Date.now() - fimDaEspera;
    if (extraMs > 0) {
      fila.restaMs = Math.max(0, fila.restaMs - extraMs);
      fila.usadaEmMs = Date.now();
    }
  }
}

function esperarTrava(arquivo, dir, fimDaEspera, fimDaFila) {
  let limite = fimDaEspera;
  let dono = null;
  let criouPasta = false;
  for (;;) {
    try {
      fs.closeSync(fs.openSync(arquivo, 'wx'));
      return () => fs.rmSync(arquivo, { force: true });
    } catch (e) {
      if (!criouPasta && (e?.code === 'ENOENT' || e?.code === 'ENOTDIR')) {
        criouPasta = true;
        try { fs.mkdirSync(dir, { recursive: true }); } catch { return null; }
        continue;
      }
      if (e?.code !== 'EEXIST' && !saindo(e)) return null;
      try {
        const info = fs.lstatSync(arquivo);
        if (info.isFile() && Date.now() - info.mtimeMs > TRAVA_VENCIDA_MS) {
          fs.rmSync(arquivo, { force: true });
          continue;
        }
        const atual = `${info.ino}:${info.mtimeMs}`;
        if (dono !== null && atual !== dono) limite = Math.min(Date.now() + TRAVA_ESPERA_MS, fimDaFila);
        dono = atual;
      } catch { /* a trava saiu entre o open e o lstat: tenta de novo */ }
      if (Date.now() >= limite) return null;
      esperar(TRAVA_PASSO_MS);
    }
  }
}

// Roda `fn` com a trava. Sem conseguir a trava, `semTrava` diz o que fazer:
// 'segue' (o registro não se perde) ou 'recusa' (o consumo não apaga às cegas).
function comTravaAviso(dir, semTrava, fn) {
  const soltar = pegarTravaAviso(dir);
  if (soltar === null && semTrava === 'recusa') return false;
  try {
    return fn();
  } finally {
    if (soltar !== null) { try { soltar(); } catch { /* a trava vence sozinha */ } }
  }
}

function somar(alvos, alvo, superficie, at) {
  const i = alvos.findIndex((a) => a.alvo === alvo);
  if (i < 0) return [...alvos, { alvo, superficies: [superficie], n: 1, ultimo: at }];
  const a = alvos[i];
  const superficies = [...a.superficies.filter((s) => s !== superficie), superficie].slice(-SUPERFICIES_MAX);
  return alvos.map((x, j) => (j === i ? { alvo, superficies, n: a.n + 1, ultimo: at } : x));
}

// `superficie` e `alvo` são texto fixo do plugin ou autodeclarados pelo CLI do
// painel; o que fugir da regra DETALHE vira null no evento e, no aviso,
// 'desconhecida' (superfície) ou 'desconhecido' (alvo). Devolve { ok } e nunca
// lança: a gravação da config já aconteceu e a resposta ao usuário não muda por
// falha aqui (E5).
export function registrarAfrouxada(dir, superficie, alvo, agoraMs) {
  try {
    if (typeof dir !== 'string' || !numeroFinito(agoraMs)) return { ok: false };
    const origem = typeof superficie === 'string' ? superficie : DESCONHECIDA;
    const alvoAviso = typeof alvo === 'string' && ALVO.test(alvo) ? alvo : DESCONHECIDO;
    const superficieAviso = SUPERFICIE.test(origem) ? origem : DESCONHECIDA;
    // O evento vai na mesma trava: fora dela, registros juntos se apagavam no histórico.
    let evento = { ok: false };
    const aviso = comTravaAviso(dir, 'segue', () => {
      evento = anexarEvento(dir, 'config-afrouxada', detalheValido(`${origem}:${alvo}`), agoraMs);
      let alvos = somar(lerPendente(dir) ?? [], alvoAviso, superficieAviso, new Date(agoraMs).toISOString());
      // Passou do teto: sai o menos importante e mais antigo.
      if (alvos.length > ALVOS_MAX) alvos = [...alvos].sort(maisImportante).slice(0, ALVOS_MAX);
      return gravarJsonAtomico(path.join(dir, ARQ_AFROUXADA_AVISAR), { v: 1, alvos }, { compacto: true });
    });
    return { ok: evento.ok === true && aviso.ok === true };
  } catch {
    return { ok: false };
  }
}

// dd/mm HH:MM no fuso local.
const quando = (iso) => {
  const d = new Date(iso);
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
};

const descreverAlvo = ({ alvo, superficies, n, ultimo }) => `${alvo} (${superficies.join(', ')}, ${quando(ultimo)})${n > 1 ? ` (×${n})` : ''}`;

const mesmo = (a, b) => a.alvo === b.alvo && a.n === b.n && a.ultimo === b.ultimo;

// Apaga o que estiver no caminho: arquivo e link por unlink, pasta só se vazia
// (nunca recursivo). Devolve se o caminho ficou livre.
function removerDoCaminho(arq) {
  const info = fs.lstatSync(arq, { throwIfNoEntry: false });
  if (info === undefined) return true;
  if (info.isDirectory()) fs.rmdirSync(arq);
  else fs.unlinkSync(arq);
  return true;
}

// Marca o aviso como visto. Só um caminho de pessoa chama (spec §3.5, decisão do
// mantenedor de 18/12): o /hadouken:config digitado e a abertura do painel
// (painel-cli `ler` com `visto`). Nunca lança; devolve se o que foi visto saiu.
//   - `vistos` (de lerAvisoAfrouxadas): sob a trava, sai só o que foi lido (mesmo
//     alvo, n e ultimo); o que chegou depois fica. `vistos: null` é o aviso que
//     estava ilegível: sai o que estiver no caminho, a menos que um aviso válido
//     já o tenha substituído.
//   - sem `vistos`: apaga tudo o que estiver no caminho.
export function marcarAfrouxadasVistas(dir, ...resto) {
  try {
    if (typeof dir !== 'string') return false;
    const arq = path.join(dir, ARQ_AFROUXADA_AVISAR);
    if (fs.lstatSync(arq, { throwIfNoEntry: false }) === undefined) return true;
    if (resto.length === 0) return comTravaAviso(dir, 'recusa', () => removerDoCaminho(arq));
    const vistos = resto[0];
    return comTravaAviso(dir, 'recusa', () => {
      const atual = lerPendente(dir);
      if (vistos === null) return atual === null ? removerDoCaminho(arq) : false;
      if (!Array.isArray(vistos)) return false;
      if (atual === null) return removerDoCaminho(arq);
      const ficam = atual.filter((a) => !vistos.some((v) => mesmo(a, v)));
      if (ficam.length === 0) return removerDoCaminho(arq);
      return gravarJsonAtomico(arq, { v: 1, alvos: ficam }, { compacto: true }).ok === true;
    });
  } catch {
    return false;
  }
}

function linhaDe(pendente) {
  const mostrados = [...pendente].sort(maisImportante).slice(0, NA_LINHA);
  const resto = pendente.length - mostrados.length;
  const lista = [...mostrados.map(descreverAlvo), ...(resto > 0 ? [T`e mais ${resto}`] : [])].join('; ');
  return T`hadouken: a config foi afrouxada desde a última sessão: ${lista}. Para revisar: /hadouken:config.`;
}

// A linha da R-E3 e o que ela mostra: { linha, vistos }. `vistos` é a lista de
// alvos lida, que marcarAfrouxadasVistas consome (null: nada ou ilegível).
// Só leitura: o aviso fica até a pessoa abrir o /hadouken:config; o SessionStart
// mostra a linha em toda sessão, e uma sessão sem pessoa (-p, SDK, tarefa
// agendada) nunca a consome. Caminho que existe e não é um aviso válido
// (adulterado, pasta, link, acima do teto) dá a linha fixa LINHA_ILEGIVEL. Sem
// nada no caminho, custa um lstat. Nunca lança.
export function lerAvisoAfrouxadas(dir) {
  try {
    if (typeof dir !== 'string') return { linha: null, vistos: null };
    if (fs.lstatSync(path.join(dir, ARQ_AFROUXADA_AVISAR), { throwIfNoEntry: false }) === undefined) return { linha: null, vistos: null };
    const pendente = lerPendente(dir);
    if (pendente === null) return { linha: LINHA_ILEGIVEL(), vistos: null };
    return { linha: linhaDe(pendente), vistos: pendente };
  } catch {
    return { linha: null, vistos: null };
  }
}

// Só a linha (ou null).
export function avisoAfrouxadas(dir) {
  return lerAvisoAfrouxadas(dir).linha;
}
