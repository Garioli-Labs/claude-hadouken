import path from 'node:path';
import { ehObjeto } from '../base.js';
import { lerJson } from '../estado.js';
import { gravarConfigTravado } from '../config/trava.js';
import { ARQ_CONFIG } from '../guarda/config.js';
import { textos } from '../idioma-textos.js';

// Chave `roteamento` do config.json (spec roteamento §6.3 e §9), no mesmo
// jeito de guardaDaConfig: só propriedade própria, só booleano; o que não
// passa usa o padrão e gera aviso de texto fixo com o nome vindo desta
// tabela. Nunca lança. v0.8.0 (decisão do mantenedor, 2026-12-18): N1 e N2
// avisam por padrão; negar é opção de quem liga.
const T = textos('guarda');
const CONFIG_MAX_BYTES = 64 * 1024;
export const PADRAO_ROTEAMENTO = Object.freeze({
  negarN1: false, negarN2: false, avisos: true, sugerirSessao: true,
  otimizacoes: Object.freeze({ leiturasRepetidas: true, saidaGrande: true, mcpOciosos: true, contextoFixo: true }),
  subir: Object.freeze({}),
});
const proprio = (o, k) => (ehObjeto(o) && Object.hasOwn(o, k) ? o[k] : undefined);
const copia = () => ({ ...PADRAO_ROTEAMENTO, otimizacoes: { ...PADRAO_ROTEAMENTO.otimizacoes }, subir: {} });
export const AGENTE_SUBIDA = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,63}$/;
const FAMILIAS_SUBIDA = new Set(['haiku', 'sonnet', 'opus']);

export function roteamentoDaConfig(valor) {
  const config = copia();
  const avisos = [];
  try {
    const r = proprio(valor, 'roteamento');
    if (r === undefined) return { config, avisos };
    if (!ehObjeto(r)) return { config, avisos: [T('config.json: roteamento inválido, usando os padrões')] };
    for (const k of ['negarN1', 'negarN2', 'avisos', 'sugerirSessao']) {
      const v = proprio(r, k);
      if (v === undefined) continue;
      if (typeof v === 'boolean') config[k] = v;
      else avisos.push(T`config.json: roteamento.${k} inválido, usando ${PADRAO_ROTEAMENTO[k]}`);
    }
    const o = proprio(r, 'otimizacoes');
    if (o !== undefined && !ehObjeto(o)) avisos.push(T('config.json: roteamento.otimizacoes inválido, usando os padrões'));
    else if (o !== undefined) {
      for (const k of Object.keys(PADRAO_ROTEAMENTO.otimizacoes)) {
        const v = proprio(o, k);
        if (v === undefined) continue;
        if (typeof v === 'boolean') config.otimizacoes[k] = v;
        else avisos.push(T`config.json: roteamento.otimizacoes.${k} inválido, usando true`);
      }
    }
    // As subidas aprovadas (gravarSubida): só agente de nome conhecido e
    // família conhecida; o resto é ignorado em silêncio (revisão, achado 13).
    const s = proprio(r, 'subir');
    if (ehObjeto(s)) {
      for (const [agente, familia] of Object.entries(s)) {
        if (AGENTE_SUBIDA.test(agente) && FAMILIAS_SUBIDA.has(familia)) config.subir[agente] = familia;
      }
    }
    return { config, avisos };
  } catch {
    return { config: copia(), avisos: [T('config.json: roteamento inválido, usando os padrões')] };
  }
}

// Aprovar "subir agente" (spec roteamento §8) grava roteamento.subir[agente]
// no config.json pela trava e pela versão de config/trava.js
// (gravarConfigTravado: sem backup), preserva o resto e não sobrescreve um
// arquivo que existe mas não abre. `opcoes = { versao?, agoraMs? }`; com
// `versao`, outro gravador no meio dá { ok: false, motivo: 'mudou' }. Mesma
// família já gravada: { ok: true, semEfeito: true }. Nunca lança.
export function gravarSubida(dir, agente, familia, opcoes) {
  try {
    if (typeof dir !== 'string' || typeof agente !== 'string' || typeof familia !== 'string') return { ok: false, motivo: 'valor' };
    const agoraMs = Number.isFinite(opcoes?.agoraMs) ? opcoes.agoraMs : Date.now();
    return gravarConfigTravado(dir, { versao: opcoes?.versao, agoraMs }, (valor) => {
      const r = proprio(valor, 'roteamento');
      if (r !== undefined && !ehObjeto(r)) return 'formato';
      const s = proprio(r, 'subir');
      if (s !== undefined && !ehObjeto(s)) return 'formato';
      if (s !== undefined && Object.hasOwn(s, agente) && s[agente] === familia) return null;
      return { ...valor, roteamento: { ...(r ?? {}), subir: { ...(s ?? {}), [agente]: familia } } };
    });
  } catch {
    return { ok: false, motivo: 'erro' };
  }
}

// Tira roteamento.subir[agente] (o "remover" da lista de subidas aprovadas).
// `subir` que fica vazio sai; `roteamento` que fica vazio sai. Agente sem
// subida: { ok: true, semEfeito: true }, sem tocar no arquivo. Mesmas opções e
// motivos de gravarSubida. Nunca lança.
export function removerSubida(dir, agente, opcoes) {
  try {
    if (typeof dir !== 'string' || typeof agente !== 'string') return { ok: false, motivo: 'valor' };
    const agoraMs = Number.isFinite(opcoes?.agoraMs) ? opcoes.agoraMs : Date.now();
    return gravarConfigTravado(dir, { versao: opcoes?.versao, agoraMs }, (valor) => {
      const r = proprio(valor, 'roteamento');
      if (r === undefined) return null;
      if (!ehObjeto(r)) return 'formato';
      const s = proprio(r, 'subir');
      if (s === undefined) return null;
      if (!ehObjeto(s)) return 'formato';
      if (!Object.hasOwn(s, agente)) return null;
      const { [agente]: _tirada, ...sobraSubir } = s;
      const { subir: _antigas, ...restoRoteamento } = r;
      const roteamento = Object.keys(sobraSubir).length === 0 ? restoRoteamento : { ...restoRoteamento, subir: sobraSubir };
      const { roteamento: _antigo, ...resto } = valor;
      return Object.keys(roteamento).length === 0 ? resto : { ...resto, roteamento };
    });
  } catch {
    return { ok: false, motivo: 'erro' };
  }
}

export function lerConfigRoteamento(dir) {
  try {
    if (typeof dir !== 'string') return { config: copia(), avisos: [] };
    const lido = lerJson(path.join(dir, ARQ_CONFIG), CONFIG_MAX_BYTES);
    if (!lido.ok) return lido.motivo === 'ausente' ? { config: copia(), avisos: [] } : { config: copia(), avisos: [T('config.json ilegível: roteamento com os padrões')] };
    return roteamentoDaConfig(lido.valor);
  } catch {
    return { config: copia(), avisos: [] };
  }
}
