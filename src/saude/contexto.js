import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ehObjeto, idValido } from '../base.js';
import { gravarJsonAtomico, lerJson } from '../estado.js';
import { dirConfigClaude } from '../guarda/despacho.js';
import { modeloDaSessao } from '../guarda/registros.js';
import { idiomaAtual, textos } from '../idioma-textos.js';

const T = textos('saude');

// Contexto à vista (spec v0.8.0 §6, fatia 2): o limite em que o Claude Code
// compacta a conversa e quantas vezes isso já aconteceu nela. O hadouken só
// mostra e avisa o usuário; nunca muda o limite, e nada daqui vai ao contexto
// do Claude. O PostCompact só registra, porque o Claude Code descarta o
// systemMessage dele; o aviso sai no SessionStart (source compact) ou no
// prompt seguinte. Os textos são rótulos fixos e números. Nunca lança.

export const DIR_CONTEXTO = 'contexto-sessoes';
const REPETIDAS = 2;
const ENTRE_AVISOS_MS = 24 * 3_600_000;
const VELHO_MS = 30 * 24 * 3_600_000;
const APAGAR_MAX = 50;
const SETTINGS_MAX_BYTES = 1024 * 1024;
const JANELA_MIN = 100_000;
const JANELA_AUTO = 400_000;
const JANELA_CHEIA = 1_000_000;

const proprio = (o, k) => (ehObjeto(o) && Object.hasOwn(o, k) ? o[k] : undefined);
const arquivo = (dir, id) => path.join(dir, DIR_CONTEXTO, `${id}.json`);
const contagem = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : 0);
const instante = (v, agoraMs) => (Number.isSafeInteger(v) && v > 0 && v <= agoraMs ? v : null);

// { auto, manual, ultimaAutoEm, avisadoEm } da sessão; zeros sem arquivo.
export function lerCompactacoes(dir, sessionId, agoraMs) {
  const vazio = { auto: 0, manual: 0, ultimaAutoEm: null, avisadoEm: null };
  try {
    if (typeof dir !== 'string' || !idValido(sessionId)) return vazio;
    const r = lerJson(arquivo(dir, sessionId), 4096);
    if (!r.ok || !ehObjeto(r.valor)) return vazio;
    const v = r.valor;
    return {
      auto: contagem(v.auto), manual: contagem(v.manual),
      ultimaAutoEm: instante(v.ultimaAutoEm, agoraMs), avisadoEm: instante(v.avisadoEm, agoraMs),
    };
  } catch {
    return vazio;
  }
}

const gravar = (dir, id, c) => {
  fs.mkdirSync(path.join(dir, DIR_CONTEXTO), { recursive: true });
  return gravarJsonAtomico(arquivo(dir, id), { v: 1, ...c }, { compacto: true });
};

function limparVelhos(dir, agoraMs) {
  try {
    const pasta = path.join(dir, DIR_CONTEXTO);
    let n = 0;
    for (const nome of fs.readdirSync(pasta)) {
      if (n >= APAGAR_MAX) break;
      const p = path.join(pasta, nome);
      try {
        const st = fs.lstatSync(p);
        if (st.isFile() && agoraMs - st.mtimeMs > VELHO_MS) { fs.unlinkSync(p); n++; }
      } catch { /* segue para o próximo */ }
    }
  } catch { /* pasta ausente */ }
}

export function registrarCompactacao(dir, sessionId, trigger, agoraMs) {
  try {
    if (typeof dir !== 'string' || !idValido(sessionId) || !['auto', 'manual'].includes(trigger)) return { ok: false };
    limparVelhos(dir, agoraMs);
    const c = lerCompactacoes(dir, sessionId, agoraMs);
    c[trigger] += 1;
    if (trigger === 'auto') c.ultimaAutoEm = agoraMs;
    return gravar(dir, sessionId, c);
  } catch {
    return { ok: false };
  }
}

// A variável aceita "200k" e "1M"; abaixo do mínimo, o Claude Code usa 100 mil.
function janelaDoAmbiente(v) {
  const m = typeof v === 'string' ? /^\s*(\d{1,9}(?:\.\d{1,3})?)\s*([km])?\s*$/i.exec(v) : null;
  if (m === null) return null;
  const n = Math.round(Number(m[1]) * { k: 1000, m: 1_000_000 }[(m[2] ?? '').toLowerCase()] || Number(m[1]));
  return n > 0 ? Math.max(n, JANELA_MIN) : null;
}

const nomeModelo = (m) => m.toLowerCase().replace(/\[1m\]$/, '');

// A janela de um settings.json: a do modelo vale mais que a geral.
function janelaDoSettings(valor, modelo) {
  if (typeof modelo === 'string') {
    const porModelo = proprio(valor, 'modelSettings');
    const chave = ehObjeto(porModelo) ? Object.keys(porModelo).find((k) => nomeModelo(k) === nomeModelo(modelo)) : undefined;
    const n = chave === undefined ? undefined : proprio(porModelo[chave], 'autoCompactWindow');
    if (n === 'auto') return { tokens: null, origem: 'auto' };
    if (Number.isSafeInteger(n) && n >= JANELA_MIN) return { tokens: n, origem: 'modelo' };
  }
  const geral = proprio(valor, 'autoCompactWindow');
  return Number.isSafeInteger(geral) && geral >= JANELA_MIN ? { tokens: geral, origem: 'geral' } : null;
}

// { tokens | null, origem }: 'desligada', 'ambiente', 'modelo', 'geral' ou
// 'auto' (nada configurado). Ordem da documentação: variável, settings local,
// do projeto e do usuário. Não enxerga o --autocompact nem as managed settings.
export function janelaCompactacao({ env = process.env, dirConfig, cwd, modelo = null } = {}) {
  try {
    const arquivos = [];
    if (typeof cwd === 'string' && path.isAbsolute(cwd)) {
      arquivos.push(path.join(cwd, '.claude', 'settings.local.json'), path.join(cwd, '.claude', 'settings.json'));
    }
    if (typeof dirConfig === 'string') arquivos.push(path.join(dirConfig, 'settings.json'));
    const lidos = arquivos.map((a) => lerJson(a, SETTINGS_MAX_BYTES)).filter((r) => r.ok).map((r) => r.valor);
    const ligada = lidos.map((v) => proprio(v, 'autoCompactEnabled')).find((v) => typeof v === 'boolean');
    if (/^(1|true|yes|on)$/i.test(env.DISABLE_AUTO_COMPACT ?? '') || ligada === false) return { tokens: null, origem: 'desligada' };
    const doAmbiente = janelaDoAmbiente(env.CLAUDE_CODE_AUTO_COMPACT_WINDOW);
    if (doAmbiente !== null) return { tokens: doAmbiente, origem: 'ambiente' };
    for (const v of lidos) {
      const j = janelaDoSettings(v, modelo);
      if (j !== null) return j;
    }
  } catch { /* sem como saber: o automático */ }
  return { tokens: null, origem: 'auto' };
}

function janelaDaSessao({ dir, sessionId, agoraMs, cwd, env = process.env, dirConfig }) {
  return janelaCompactacao({
    env, cwd, modelo: modeloDaSessao(dir, sessionId, agoraMs),
    dirConfig: dirConfig === undefined ? dirConfigClaude(env, os.homedir()) : dirConfig,
  });
}

const ORIGEM = {
  ambiente: () => T('variável CLAUDE_CODE_AUTO_COMPACT_WINDOW'),
  modelo: () => T('salvo para este modelo'),
  geral: () => T('autoCompactWindow no settings.json'),
};

function textoJanela(j) {
  if (j.origem === 'desligada') return T('compactação automática desligada');
  if (j.tokens === null) return T('limite automático do Claude Code (perto de 400 mil tokens na maioria dos modelos de 1M)');
  const origem = ORIGEM[j.origem]();
  if (j.tokens < JANELA_CHEIA) return T`limite de ${Math.round(j.tokens / 1000)} mil tokens (${origem})`;
  const milhoes = String(Math.round(j.tokens / 10_000) / 100).replace('.', idiomaAtual() === 'pt' ? ',' : '.');
  return T`limite de ${milhoes} milhão de tokens (${origem})`;
}

function conselho(j) {
  if (j.tokens !== null && j.tokens >= JANELA_CHEIA) return T('O limite já é o maior. Se o assunto mudou, /clear começa limpo.');
  if (j.origem === 'ambiente') return T('Para mudar, ajuste essa variável: com ela, o /autocompact não vale.');
  const alvo = j.tokens !== null && j.tokens < JANELA_AUTO ? T('/autocompact 400k ou /autocompact 1M') : '/autocompact 1M';
  return T`Se a entrega estiver piorando, ${alvo} aumenta o limite neste modelo. Se o assunto mudou, /clear começa limpo.`;
}

// O aviso ao usuário, ou null. Da 2ª compactação automática em diante, no
// máximo um por dia em cada conversa, e só com uma compactação nova desde o
// anterior.
export function avisoContexto(entrada) {
  try {
    const { dir, sessionId, agoraMs } = entrada;
    const c = lerCompactacoes(dir, sessionId, agoraMs);
    if (c.auto < REPETIDAS || c.ultimaAutoEm === null) return null;
    if (c.avisadoEm !== null && (c.ultimaAutoEm <= c.avisadoEm || agoraMs - c.avisadoEm < ENTRE_AVISOS_MS)) return null;
    const j = janelaDaSessao(entrada);
    // Sem conseguir gravar, cala: melhor que repetir a cada prompt.
    if (!gravar(dir, sessionId, { ...c, avisadoEm: agoraMs }).ok) return null;
    return T`hadouken: o Claude Code já resumiu esta conversa ${c.auto} vezes para caber no contexto; ${textoJanela(j)}. Cada resumo deixa detalhes para trás e gasta tempo e tokens. ${conselho(j)}`;
  } catch {
    return null;
  }
}

// A linha do /hadouken:saude. Sem sessão conhecida, só o limite.
export function linhaContexto(entrada) {
  const { dir, sessionId, agoraMs } = entrada;
  const partes = [textoJanela(janelaDaSessao(entrada))];
  if (idValido(sessionId)) {
    const c = lerCompactacoes(dir, sessionId, agoraMs);
    const d = c.ultimaAutoEm === null ? null : new Date(c.ultimaAutoEm);
    const hora = d === null ? null : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const ultima = hora === null ? '' : T`, última às ${hora}`;
    const vezes = c.auto === 1 ? T('1 compactação automática nesta conversa') : T`${c.auto} compactações automáticas nesta conversa`;
    partes.push(`${vezes}${ultima}`);
  }
  partes.push(T('/autocompact mostra e muda'));
  return partes.join(' · ');
}
