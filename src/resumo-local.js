import path from 'node:path';
import { gravarJsonAtomico, lerJson, limitesValidos } from './estado.js';
import { ehObjeto, instante } from './base.js';
import { faixa5h } from './alerta.js';
import { TOLERANCIA_JANELA_S, horaLocal, janelaValida, quandoLocal } from './util.js';

// v0.9.3: resumo do consumo para outro programa DESTA máquina ler (um painel,
// um avisador no celular). Desligado por padrão (alertas.resumoLocal). O
// hadouken só grava <dados>/resumo.json: não abre porta, não usa rede e não lê
// nada de volta de quem o consome. Contrato em wiki/Avisos-e-alertas.md:
//   { v: 1, em, limites: { h5, semana }, avisos: [{ id, em, nivel, texto }] }
// O texto dos avisos sai só dos modelos fixos daqui e de números: nome de
// projeto, pedido e resposta nunca entram.
//
// Quem grava é a barra de status e o StopFailure, que rodam sem o usuário
// pedir nada: aviso que só nasce num pedido não serve a quem saiu do PC.
export const ARQ_RESUMO = 'resumo.json';
const RESUMO_MAX = 16 * 1024;
const AVISOS_MAX = 10;
const AVISO_MAX_MS = 24 * 3_600_000;
const TEXTO_MAX = 200;
// Sem mudança, regrava a cada 5 min: quem lê separa "igual" de "parado".
const REGRAVAR_MS = 5 * 60_000;
const LIMITE_DE_NOVO_MS = 60 * 60_000;
const ID = /^[a-z0-9-]{1,64}$/;
const NIVEL_DA_FAIXA = Object.freeze({ __proto__: null, serializar: 'atencao', fechar: 'urgente' });
const JANELAS = Object.freeze([
  ['five_hour', 'h5', (pct, reset) => `Limite de 5 h em ${pct}%. Renova às ${horaLocal(reset)}.`],
  ['seven_day', 'semana', (pct, reset, agoraMs) => `Limite da semana em ${pct}%. Renova ${quandoLocal(reset, agoraMs)}.`],
]);
const TEXTO_DO_LIMITE = Object.freeze({
  __proto__: null,
  geral: 'Limite de uso atingido: o Claude parou no meio do trabalho.',
  fable: 'Limite do Fable atingido: o Claude parou no meio do trabalho.',
});

const iso = (ms) => new Date(ms).toISOString();

function avisosGuardados(anterior, agoraMs) {
  const lista = ehObjeto(anterior) && Array.isArray(anterior.avisos) ? anterior.avisos.slice(-AVISOS_MAX) : [];
  return lista.filter((a) => {
    const em = ehObjeto(a) ? instante(a.em, agoraMs) : null;
    return em !== null && agoraMs - em <= AVISO_MAX_MS && typeof a.id === 'string' && ID.test(a.id)
      && (a.nivel === 'atencao' || a.nivel === 'urgente') && typeof a.texto === 'string' && a.texto.length <= TEXTO_MAX;
  }).map(({ id, em, nivel, texto }) => ({ id, em, nivel, texto }));
}

// O reset da mesma janela varia uns segundos entre leituras.
const jaAvisou = (avisos, prefixo, reset) => avisos.some((a) => a.id.startsWith(prefixo)
  && Math.abs(Number(a.id.slice(prefixo.length)) - reset) <= TOLERANCIA_JANELA_S);

// limites: o que limitesValidos devolve. limite: 'geral' ou 'fable', quando a
// sessão acabou de parar no limite.
export function montarResumo({ limites, anterior = null, agoraMs, limite = null }) {
  const avisos = avisosGuardados(anterior, agoraMs);
  const saida = { h5: null, semana: null };
  for (const [chave, nome, texto] of JANELAS) {
    const j = janelaValida(limites?.[chave]);
    if (j === null) continue;
    const pct = Math.min(100, Math.floor(j.used_percentage));
    const reset = Math.floor(j.resets_at);
    saida[nome] = { pct, reset: iso(reset * 1000) };
    const faixa = faixa5h(pct);
    const nivel = NIVEL_DA_FAIXA[faixa];
    if (nivel === undefined || jaAvisou(avisos, `${nome}-${faixa}-`, reset)) continue;
    avisos.push({ id: `${nome}-${faixa}-${reset}`, em: iso(agoraMs), nivel, texto: texto(pct, reset, agoraMs) });
  }
  if (TEXTO_DO_LIMITE[limite] !== undefined) {
    const prefixo = `limite-${limite}-`;
    const ha = avisos.some((a) => a.id.startsWith(prefixo) && agoraMs - Date.parse(a.em) < LIMITE_DE_NOVO_MS);
    if (!ha) avisos.push({ id: `${prefixo}${Math.floor(agoraMs / 1000)}`, em: iso(agoraMs), nivel: 'urgente', texto: TEXTO_DO_LIMITE[limite] });
  }
  return { v: 1, em: iso(agoraMs), limites: saida, avisos: avisos.slice(-AVISOS_MAX) };
}

const semHora = (r) => JSON.stringify([r?.limites, r?.avisos]);

// Só é chamado com a opção ligada; desligada, a barra apaga o arquivo (ausente
// é o sinal de "desligado"). Nunca lança: quem chama é a barra e um gancho.
export function atualizarResumo({ dir, estado, agoraMs, limite = null }) {
  try {
    const arquivo = path.join(dir, ARQ_RESUMO);
    const lido = lerJson(arquivo, RESUMO_MAX);
    const anterior = lido.ok && ehObjeto(lido.valor) ? lido.valor : null;
    const novo = montarResumo({ limites: limitesValidos(estado, agoraMs), anterior, agoraMs, limite });
    const em = instante(anterior?.em, agoraMs);
    if (anterior?.v === 1 && em !== null && agoraMs - em < REGRAVAR_MS && semHora(anterior) === semHora(novo)) return;
    gravarJsonAtomico(arquivo, novo, { compacto: true });
  } catch { /* o resumo nunca atrapalha a sessão */ }
}
