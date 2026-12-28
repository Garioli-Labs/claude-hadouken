import path from 'node:path';
import { gravarJsonAtomico, lerJson, limitesValidos } from './estado.js';
import { ehObjeto, instante } from './base.js';
import { faixa5h } from './alerta.js';
import { ultimosLimites } from './guarda/registros.js';
import { idiomaAtual } from './idioma-textos.js';
import { TOLERANCIA_JANELA_S, horaLocal, janelaValida, numeroFinito, quandoLocal } from './util.js';

// v0.9.3: resumo do consumo para outro programa DESTA máquina ler (um painel,
// um avisador no celular). Desligado por padrão (alertas.resumoLocal). O
// hadouken só grava <dados>/resumo.json: não abre porta e não usa rede. Do
// arquivo ele relê só os próprios avisos, para não repetir; o que não tem a
// forma e a frase daqui é descartado. Contrato em wiki/Avisos-e-alertas.md:
//   { v: 1, em, limites: { h5, semana }, avisos: [{ id, em, nivel, texto }] }
// O texto dos avisos sai só dos modelos fixos daqui e de números: nome de
// projeto, pedido e resposta nunca entram. As frases seguem o idioma da
// pessoa (v1.0.1), e na releitura valem as dos dois: trocar de idioma não faz
// o mesmo aviso nascer de novo.
//
// Quem grava é a barra de status e o StopFailure, que rodam sem o usuário
// pedir nada: aviso que só nasce num pedido não serve a quem saiu do PC. A
// parada vem do registro da guarda (ultimosLimites), não do gancho: se uma
// gravação se perde (arquivo preso no Windows, duas ao mesmo tempo), o próximo
// redesenho da barra a refaz.
export const ARQ_RESUMO = 'resumo.json';
const RESUMO_MAX = 16 * 1024;
const AVISOS_MAX = 10;
const DIA_MS = 24 * 3_600_000;
// Sem mudança, regrava a cada 5 min: quem lê separa "igual" de "parado".
const REGRAVAR_MS = 5 * 60_000;
const PARADA_DE_NOVO_MS = 60 * 60_000;
const NIVEL_DA_FAIXA = Object.freeze({ __proto__: null, serializar: 'atencao', fechar: 'urgente' });
const JANELAS = Object.freeze([
  {
    chave: 'five_hour', nome: 'h5', frase: /^(Limite de 5 h em \d{1,3}%\. Renova às|5h limit at \d{1,3}%\. Resets at) \d\d:\d\d\.$/,
    pt: (pct, reset) => `Limite de 5 h em ${pct}%. Renova às ${horaLocal(reset)}.`,
    en: (pct, reset) => `5h limit at ${pct}%. Resets at ${horaLocal(reset)}.`,
  },
  {
    chave: 'seven_day', nome: 'semana', frase: /^(Limite da semana em \d{1,3}%\. Renova (hoje|amanhã|ontem|[a-zá]{3} \d\d\/\d\d)|Weekly limit at \d{1,3}%\. Resets (today|tomorrow|yesterday|[A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2})) \d\d:\d\d\.$/,
    pt: (pct, reset, agoraMs) => `Limite da semana em ${pct}%. Renova ${quandoLocal(reset, agoraMs)}.`,
    en: (pct, reset, agoraMs) => `Weekly limit at ${pct}%. Resets ${quandoLocal(reset, agoraMs)}.`,
  },
]);
const TEXTO_DA_PARADA = Object.freeze({
  __proto__: null,
  geral: { pt: 'Limite de uso atingido: o Claude parou no meio do trabalho.', en: 'Usage limit reached: Claude stopped mid-task.' },
  fable: { pt: 'Limite do Fable atingido: o Claude parou no meio do trabalho.', en: 'Fable limit reached: Claude stopped mid-task.' },
});

const lingua = () => (idiomaAtual() === 'en' ? 'en' : 'pt');
const iso = (ms) => new Date(ms).toISOString();

// O aviso guardado que o hadouken teria escrito, ou null. O de janela fica até
// a janela renovar (o da semana passa de 24 h): se saísse antes, nasceria de
// novo para o mesmo fato.
function avisoValido(a, agoraMs) {
  const em = ehObjeto(a) ? instante(a.em, agoraMs) : null;
  if (em === null || typeof a.id !== 'string' || typeof a.texto !== 'string') return null;
  const [, nome, tipo, n] = /^(h5|semana|limite)-([a-z]+)-(\d{1,12})$/.exec(a.id) ?? [];
  const recente = agoraMs - em <= DIA_MS;
  const janela = JANELAS.find((j) => j.nome === nome);
  const bom = janela === undefined
    ? nome === 'limite' && recente && a.nivel === 'urgente' && Object.values(TEXTO_DA_PARADA[tipo] ?? {}).includes(a.texto)
    : (recente || (Number(n) * 1000 > agoraMs && agoraMs - em <= 8 * DIA_MS)) && a.nivel === NIVEL_DA_FAIXA[tipo] && janela.frase.test(a.texto);
  return bom ? { id: a.id, em: a.em, nivel: a.nivel, texto: a.texto } : null;
}

const guardados = (anterior, agoraMs) => (Array.isArray(anterior?.avisos) ? anterior.avisos.slice(-AVISOS_MAX) : [])
  .map((a) => avisoValido(a, agoraMs)).filter((a) => a !== null);

// O reset da mesma janela pode variar uns segundos entre leituras. Quem já
// recebeu o urgente não recebe depois o de atenção da mesma janela.
const jaAvisou = (avisos, nome, faixa, reset) => [faixa, 'fechar'].some((f) => {
  const prefixo = `${nome}-${f}-`;
  return avisos.some((a) => a.id.startsWith(prefixo) && Math.abs(Number(a.id.slice(prefixo.length)) - reset) <= TOLERANCIA_JANELA_S);
});

// limites: o que limitesValidos devolve. paradas: o que ultimosLimites devolve
// ({ geral, fable }, em ms ou null).
export function montarResumo({ limites, anterior = null, agoraMs, paradas = null }) {
  const avisos = guardados(anterior, agoraMs);
  const saida = { h5: null, semana: null };
  const idioma = lingua();
  for (const { chave, nome, [idioma]: texto } of JANELAS) {
    const j = janelaValida(limites?.[chave]);
    if (j === null) continue;
    const pct = Math.min(100, Math.floor(j.used_percentage));
    const reset = Math.floor(j.resets_at);
    saida[nome] = { pct, reset: iso(reset * 1000) };
    const faixa = faixa5h(pct);
    const nivel = NIVEL_DA_FAIXA[faixa];
    if (nivel === undefined || jaAvisou(avisos, nome, faixa, reset)) continue;
    avisos.push({ id: `${nome}-${faixa}-${reset}`, em: iso(agoraMs), nivel, texto: texto(pct, reset, agoraMs) });
  }
  for (const tipo of Object.keys(TEXTO_DA_PARADA)) {
    const t = paradas?.[tipo];
    // Parada antiga não vira aviso novo (a opção pode ter sido ligada agora).
    if (!numeroFinito(t) || agoraMs - t > PARADA_DE_NOVO_MS) continue;
    const prefixo = `limite-${tipo}-`;
    if (avisos.some((a) => a.id.startsWith(prefixo) && t - Date.parse(a.em) < PARADA_DE_NOVO_MS)) continue;
    avisos.push({ id: `${prefixo}${Math.floor(t / 1000)}`, em: iso(t), nivel: 'urgente', texto: TEXTO_DA_PARADA[tipo][idioma] });
  }
  return { v: 1, em: iso(agoraMs), limites: saida, avisos: avisos.slice(-AVISOS_MAX) };
}

const semHora = (r) => JSON.stringify([r?.limites, r?.avisos]);

// Só é chamado com a opção ligada; desligada, a barra apaga o arquivo (ausente
// é o sinal de "desligado"). Nunca lança: quem chama é a barra e um gancho.
export function atualizarResumo({ dir, estado, agoraMs }) {
  try {
    const arquivo = path.join(dir, ARQ_RESUMO);
    const lido = lerJson(arquivo, RESUMO_MAX);
    const anterior = lido.ok && ehObjeto(lido.valor) ? lido.valor : null;
    const novo = montarResumo({ limites: limitesValidos(estado, agoraMs), anterior, agoraMs, paradas: ultimosLimites(dir, agoraMs) });
    const em = instante(anterior?.em, agoraMs);
    if (anterior?.v === 1 && em !== null && agoraMs - em < REGRAVAR_MS && semHora(anterior) === semHora(novo)) return;
    gravarJsonAtomico(arquivo, novo, { compacto: true });
  } catch { /* o resumo nunca atrapalha a sessão */ }
}
