// Teto do parêntese de sessões ativas no aviso de projeção (spec v0.2.0 §12,
// avisos ao Claude): o de estado.sessoes, cuja casa única é estado.js; o
// outro nome o separa do MAX_SESSOES de agregacao.js. Import estático sem
// custo para o gate: todo caminho que carrega alerta.js já carrega estado.js
// (o hook de prompt e a barra no mesmo Promise.all depois do gate, o
// SessionStart, relatorio.js e hooks/alertas-gravados.js).
import { ehObjeto } from './base.js';
import { MAX_SESSOES as MAX_SESSOES_ATIVAS } from './estado.js';
import { calcularRitmo } from './ritmo.js';
import { avancarUteis, minutosUteis } from './janela.js';
import { decimal, horaLocal, quandoLocal, janelaValida, numeroFinito, TOLERANCIA_JANELA_S } from './util.js';
import { textos } from './idioma-textos.js';

const T = textos('guarda');

// Spec v0.4.0 §10, item 1: sem leitura fresca nem piso, a linha diz desde
// quando não há leitura e o último modo conhecido; sem leitura nenhuma, esta.
export const LINHA_SEM_LEITURA_NUNCA = 'Consumo ainda sem leitura nesta máquina.';
// Rótulos dos modos de 7d nas linhas ao usuário.
const NOME_MODO = Object.freeze({
  __proto__: null, normal: () => T('normal'), economico: () => T('econômico'), folga: () => T('folga'), 'so-leitura': () => T('só leitura'),
});
const semLeituraNunca = () => T('Consumo ainda sem leitura nesta máquina.');

const DIA_MS = 24 * 3600_000;
const ORDEM_5H = ['ok', 'atencao', 'serializar', 'fechar'];
const RESTRITIVAS_5H = new Set(['atencao', 'serializar', 'fechar']);
const RESTRITIVAS_7D = new Set(['economico', 'so-leitura']);
// Aviso de projeção (spec v0.2.0 §12, avisos ao Claude): faixas da distância
// até o estouro previsto (previsao.js), da mais rasa para a mais funda, com o
// limite de cada uma. Cada faixa dispara uma vez por janela e sessão.
const FAIXAS_PROJECAO = Object.freeze({
  five_hour: Object.freeze([['60', 60 * 60_000], ['30', 30 * 60_000]]),
  seven_day: Object.freeze([['24h', DIA_MS]]),
});

function mesmaJanela(guardada, resetsAt) {
  return Boolean(guardada)
    && numeroFinito(guardada.resets_at)
    && numeroFinito(resetsAt)
    && Math.abs(guardada.resets_at - resetsAt) <= TOLERANCIA_JANELA_S;
}

// Janelas das faixas (spec v0.4.0 §10, item 1). Com `leituras`
// (leiturasComPiso de estado.js): a fresca, ou o piso de até 24 h com reset
// no futuro, marcado com a idade. Sem elas, `limites` (limitesValidos), todas
// frescas: os chamadores de antes seguem iguais. Cada janela passa de novo
// por janelaValida. Devolve { five_hour, seven_day }, cada uma
// { used_percentage, resets_at, piso, idadeMs } ou null.
function janelasDasFaixas(leituras, limites) {
  const r = { five_hour: null, seven_day: null };
  const comPiso = ehObjeto(leituras);
  const fonte = comPiso ? leituras : ehObjeto(limites) ? limites : {};
  for (const k of ['five_hour', 'seven_day']) {
    const l = fonte[k];
    const j = janelaValida(l);
    if (j === null) continue;
    const piso = comPiso && l.fresca === false && numeroFinito(l.idadeMs) && l.idadeMs >= 0;
    r[k] = { ...j, piso, idadeMs: piso ? l.idadeMs : 0 };
  }
  return r;
}

export const ALERTAS_VAZIO = Object.freeze({ five_hour: null, seven_day: null, sem_leitura: {}, projecao: {} });

export function faixa5h(pct) {
  if (pct >= 90) return 'fechar';
  if (pct >= 80) return 'serializar';
  if (pct >= 70) return 'atencao';
  return 'ok';
}

// P-c (v0.6.0): com janela de trabalho, só leitura pede também ao menos
// MIN_UTEIS_SO_LEITURA_MIN minutos úteis até o reset (a mesma cobertura de 2 h
// da projeção de 7d); sem janela (null), só a regra das 24 h. Com a projeção
// em relógio (P-b: `trabalhoProjecao` null), a exigência não vale: faixa e
// projeção dizem a mesma coisa (J15).
const MIN_UTEIS_SO_LEITURA_MIN = 120;
const ateOResetTemMinutosUteis = (trabalho, agoraMs, resetMs) => trabalho === null || trabalho === undefined
  || minutosUteis(trabalho, agoraMs, resetMs) >= MIN_UTEIS_SO_LEITURA_MIN;

// A faixa de 7d é o modo de calcularRitmo (ritmo.js guarda a regra única e o
// limiar, revisão da Task 5, M-2 e N-5: inteiros exibidos, piso de usado e de
// esperado contra ±10), com uma faixa a mais: só leitura quando o uso chega a
// 90% e o reset está a mais de 24 h. O limiar de 90% é inteiro e compara o uso
// cru, o que concorda com o piso exibido. `desvio` é a distância de ritmo.js.
// Com `trabalho` (janela de trabalho, v0.6.0), só leitura pede ainda 2 h úteis
// até o reset (P-c); sem ele, as 24 h de relógio de sempre. `trabalhoProjecao`
// (previsao.js, trabalhoDaProjecao, P-b) é a janela da projeção daquele
// momento: null (uso subindo fora da janela, projeção em relógio) dispensa as
// 2 h úteis; sem ele, vale `trabalho`. `esperado` e `modo` seguem a janela.
export function faixa7d({ usado, resetsAt, agoraMs, trabalho = null, trabalhoProjecao = trabalho }) {
  const { esperado, desvio, modo } = calcularRitmo({ usado7d: usado, resetsAt7d: resetsAt, agoraMs, trabalho });
  const faixa = usado >= 90 && resetsAt * 1000 - agoraMs > DIA_MS && ateOResetTemMinutosUteis(trabalhoProjecao, agoraMs, resetsAt * 1000) ? 'so-leitura' : modo;
  return { faixa, esperado, desvio };
}

// Linha "sem leitura nova desde <quando>; trate como o último modo
// conhecido (<modo>)." (spec v0.4.0 §10, item 1). O modo é a faixa de 7d
// no instante da última leitura, se o reset daquela janela ainda não passou;
// senão, normal (decisão 3 do plano da parte 2). Só o horário de quandoLocal
// e um rótulo de NOME_MODO entram. Sem última leitura, ou entrada ilegível:
// LINHA_SEM_LEITURA_NUNCA. `trabalho`: a janela de trabalho (janela.js) da
// faixa de 7d; null, as 168 h. Nunca lança.
export function linhaSemLeitura(ultima, agoraMs, trabalho = null) {
  try {
    if (!ehObjeto(ultima) || !numeroFinito(ultima.desdeMs) || !numeroFinito(agoraMs)) return semLeituraNunca();
    const desdeMs = ultima.desdeMs;
    const f7 = janelaValida(ultima.seven_day);
    const faixa = f7 !== null && f7.resets_at * 1000 > agoraMs
      ? faixa7d({ usado: f7.used_percentage, resetsAt: f7.resets_at, agoraMs: desdeMs, trabalho }).faixa
      : 'normal';
    const quando = quandoLocal(desdeMs / 1000, agoraMs);
    return T`Consumo sem leitura nova desde ${quando}; último modo conhecido (${(NOME_MODO[faixa] ?? NOME_MODO.normal)()}).`;
  } catch {
    return semLeituraNunca();
  }
}

// Piso, nunca arredondamento: 89.6 não pode aparecer como "90%" numa linha
// que ainda está na faixa abaixo de 90.
const pct = (x) => `${Math.floor(x)}%`;
// Spec v0.4.0 §10, item 5: minutos inteiros até o reset (piso), no mínimo 1.
// Abaixo de RESET_PERTO_MIN, atenção e serializar não mudam o ritmo: o reset
// chega antes de a mudança render.
const RESET_PERTO_MIN = 15;
// null quando a conta não dá número finito (agora ou reset inválido): a linha
// sai sem os minutos, nunca com "NaN".
const minutosAte = (resetsAt, agoraMs) => {
  const ms = resetsAt * 1000 - agoraMs;
  return numeroFinito(ms) ? Math.max(1, Math.floor(ms / 60_000)) : null;
};
// "Se agendar a volta" (§10, item 4; decisão 7 do plano da parte 2): reset +
// 2 min, para a volta cair na janela nova e não no último minuto da velha.
const VOLTA_S = 120;
const HORA_MS = 3_600_000;
// Idade de uma leitura-piso em horas inteiras (o piso só existe com mais de 1 h).
// null sem idade finita: a linha sai sem a idade, nunca com "NaN".
const idade = (ms) => (numeroFinito(ms) ? `${Math.max(1, Math.floor(ms / HORA_MS))} h` : null);

// O valor de uma janela numa linha: "74%" ou "74% (reset em 40 min)"; com
// piso (spec v0.4.0 §10, item 1), "≥ 74% (leitura de 3 h)" ou "≥ 74% (leitura
// de 3 h; reset em 40 min)". `j` vem de janelasDasFaixas (Task 6 do plano) ou
// tem só used_percentage e resets_at (sem piso). Só números validados e texto
// fixo.
function em(j, extra = null) {
  const partes = [];
  const lida = j.piso === true ? idade(j.idadeMs) : null;
  if (lida !== null) partes.push(T`leitura de ${lida}`);
  if (extra !== null) partes.push(extra);
  const valor = j.piso === true ? `≥ ${pct(j.used_percentage)}` : pct(j.used_percentage);
  return partes.length === 0 ? valor : `${valor} (${partes.join('; ')})`;
}

// Parte concreta da linha econômica (spec v0.4.0 §10, item 6): "; ritmo 3,3
// pt/h, sustentável 0,6 pt/h; nesse ritmo acaba amanhã 13:30". Só com leitura
// fresca e ritmo numérico ≥ 0 (ritmo7dPorHora dá null sem as 2 h de
// cobertura). Sustentável = (100 − usado) ÷ horas até o reset (decisão 2 do
// plano da parte 2). Só números validados e o horário de quandoLocal. Com
// `trabalho` (janela de trabalho, janela.js), o ritmo vem em pontos por hora
// útil: sustentável = (100 − usado) ÷ horas úteis de agora ao reset, e "acaba"
// avança (100 − usado) ÷ ritmo em minutos úteis; zero hora útil até o reset,
// sem a parte do ritmo.
export function parteRitmo(f7, ritmoH, agoraMs, trabalho = null) {
  if (f7.piso === true || typeof ritmoH !== 'number' || !numeroFinito(ritmoH) || ritmoH < 0) return '';
  const resetMs = f7.resets_at * 1000;
  const faltaMs = resetMs - agoraMs;
  if (!(faltaMs > 0)) return '';
  const resta = 100 - f7.used_percentage;
  let sustentavel;
  let acabaMs;
  if (trabalho === null || trabalho === undefined) {
    sustentavel = resta / (faltaMs / HORA_MS);
    acabaMs = ritmoH > 0 ? Math.round(agoraMs + (resta / ritmoH) * HORA_MS) : Infinity;
  } else {
    const horasUteis = minutosUteis(trabalho, agoraMs, resetMs) / 60;
    if (!(horasUteis > 0)) return '';
    sustentavel = resta / horasUteis;
    acabaMs = ritmoH > 0 ? Math.round(avancarUteis(trabalho, agoraMs, (resta / ritmoH) * 60)) : Infinity;
  }
  const fim = acabaMs < resetMs
    ? T`nesse ritmo acaba ${quandoLocal(acabaMs / 1000, agoraMs)}`
    : T('nesse ritmo não acaba antes do reset');
  return T`; ritmo ${decimal(ritmoH, 1)} pt/h, sustentável ${decimal(sustentavel, 1)} pt/h; ${fim}`;
}

function linha5h(faixa, anterior, f5, agoraMs) {
  const min = minutosAte(f5.resets_at, agoraMs);
  const reset = min === null ? null : T`reset em ${min} min`;
  const perto = min !== null && min < RESET_PERTO_MIN && (faixa === 'atencao' || faixa === 'serializar');
  const subiu = anterior === null || ORDEM_5H.indexOf(faixa) > ORDEM_5H.indexOf(anterior);
  if (!subiu) {
    if (perto) return T`5h voltou a ${em(f5, reset)}: sem mudança de ritmo.`;
    switch (faixa) {
      case 'atencao': return T`5h voltou a ${em(f5, reset)}: faixa atenção.`;
      case 'serializar': return T`5h voltou a ${em(f5, reset)}: ainda uso alto; para poupar, peça uma tarefa por vez.`;
      default: return T`5h voltou a ${em(f5)}: faixa normal.`;
    }
  }
  if (perto) return T`5h em ${em(f5, reset)}: sem mudança de ritmo.`;
  switch (faixa) {
    case 'atencao': return T`5h em ${em(f5, reset)}: atenção ao ritmo.`;
    case 'serializar': return T`5h em ${em(f5, reset)}: uso alto; para poupar, peça uma tarefa por vez.`;
    case 'fechar': return T`5h em ${em(f5)}: perto do limite, bom momento para fechar a tarefa em curso; reset às ${horaLocal(f5.resets_at)} (opções em /rate-limit-options). Se agendar a volta, marque ${horaLocal(f5.resets_at + VOLTA_S)}.`;
    default: return null;
  }
}

function linha7d(faixa, f7, esperado, agoraMs, ritmoH, trabalho) {
  switch (faixa) {
    case 'economico': return T`7d ${em(f7)} vs ${pct(esperado)} esperado → modo econômico: semana adiantada; o Claude segue no mesmo modelo e effort, só você decide poupar${parteRitmo(f7, ritmoH, agoraMs, trabalho)}.`;
    case 'folga': return T`7d ${em(f7)} vs ${pct(esperado)} esperado → modo folga: sobra cota na semana; dá para pedir modelo maior, mais effort ou uma review extra.`;
    case 'so-leitura': return T`7d em ${em(f7)} com reset ${quandoLocal(f7.resets_at, agoraMs)}: quase no limite; para poupar, deixe só leitura até o reset.`;
    default: return T`7d ${em(f7)} vs ${pct(esperado)} esperado → modo normal.`;
  }
}

// A faixa de projeção de uma janela para a distância `faltaMs` (> 0) até o
// estouro: a mais funda cujo limite a contém, ou null.
function faixaProjecao(tabela, faltaMs) {
  let faixa = null;
  for (const [nome, limite] of tabela) if (faltaMs <= limite) faixa = nome;
  return faixa;
}

const profundidade = (tabela, faixa) => tabela.findIndex(([nome]) => nome === faixa);

// v0.5.4: limiares do config.json (limiaresAlertas, src/config/ler.js). Aqui
// só a forma: lista não vazia de [nome curto, ms > 0], do mais raso para o
// mais fundo; o que não passa usa a tabela de sempre.
const NOME_FAIXA = /^\d{1,3}h?$/;
function tabelaProjecao(limiares, janela) {
  const t = limiares !== null && typeof limiares === 'object' ? limiares[janela] : undefined;
  const ok = Array.isArray(t) && t.length >= 1 && t.length <= 4
    && t.every((f, i) => Array.isArray(f) && typeof f[0] === 'string' && NOME_FAIXA.test(f[0])
      && numeroFinito(f[1]) && f[1] > 0 && (i === 0 || f[1] < t[i - 1][1]));
  return ok ? t : FAIXAS_PROJECAO[janela];
}

// A linha fixa do aviso de projeção: só rótulos do código, horários
// formatados e o número de sessões ativas (spec v0.2.0 §12.7). 5h com a hora
// local; 7d com quandoLocal (spec v0.4.0 §10, item 7: nunca só o dia da
// semana). v0.8.0: todo texto deste arquivo é para o usuário, nunca para o
// Claude (systemMessage): informa e sugere, não dá ordem de trabalho.
function linhaProjecao(janela, quandoMs, resetsAt, sessoes, agoraMs) {
  const n = Number.isInteger(sessoes) && sessoes >= 2 && sessoes <= MAX_SESSOES_ATIVAS ? T` (${sessoes} sessões ativas)` : '';
  return janela === 'five_hour'
    ? T`hadouken: no ritmo atual${n}, 5h chega a 100% às ${horaLocal(quandoMs / 1000)}, antes do reset das ${horaLocal(resetsAt)}. Para durar mais, peça menos trabalho em paralelo.`
    : T`hadouken: no ritmo atual${n}, 7d chega a 100% ${quandoLocal(quandoMs / 1000, agoraMs)}, antes do reset ${quandoLocal(resetsAt, agoraMs)}. Para durar mais, peça menos trabalho em paralelo.`;
}

// Aviso de projeção da sessão (spec v0.2.0 §12, avisos ao Claude).
// `guardada` é a memória da sessão ({ five_hour, seven_day }, cada uma
// { resets_at, faixa } ou null) ou null. Janela sem leitura agora fica como está; janela nova esquece a faixa
// da anterior; a linha sai só quando a faixa atual é mais funda que a
// guardada na mesma janela, então sair de faixa e voltar não repete o aviso.
// Devolve { linhas, memoria }, com memoria null quando as duas janelas ficam
// sem faixa.
function avaliarProjecao({ limites, guardada, previsao, sessoesAtivas, agoraMs, limiares }) {
  const linhas = [];
  const memoria = { five_hour: guardada?.five_hour ?? null, seven_day: guardada?.seven_day ?? null };
  const p = previsao !== null && typeof previsao === 'object' ? previsao : {};
  for (const janela of ['five_hour', 'seven_day']) {
    const f = limites[janela];
    if (!f) continue;
    const anterior = memoria[janela];
    const mesma = mesmaJanela(anterior, f.resets_at);
    const quando = p[janela];
    const antesDoReset = numeroFinito(quando) && numeroFinito(agoraMs) && quando > agoraMs && quando < f.resets_at * 1000;
    const tabela = tabelaProjecao(limiares, janela);
    const faixa = antesDoReset ? faixaProjecao(tabela, quando - agoraMs) : null;
    if (faixa !== null && (!mesma || profundidade(tabela, faixa) > profundidade(tabela, anterior.faixa))) {
      linhas.push(linhaProjecao(janela, quando, f.resets_at, sessoesAtivas, agoraMs));
      memoria[janela] = { resets_at: f.resets_at, faixa };
    } else if (!mesma) {
      memoria[janela] = null;
    }
  }
  return { linhas, memoria: memoria.five_hour || memoria.seven_day ? memoria : null };
}

// Spec v0.2.0 §12 (avisos ao Claude): `previsao` (preverEstouro de
// previsao.js) e `sessoesAtivas` (sessoesAtivas de estado.js) alimentam o
// aviso de projeção, guardado por sessão em `projecao` (o hook de prompt o
// guarda em projecao.json, fora de alertas.json; ver hooks/alertas-gravados.js);
// sem eles, nenhum aviso de projeção. `leituras` (leiturasComPiso) e `ultima`
// (ultimaLeitura), de estado.js, dão as faixas com piso e a linha sem leitura
// nova (spec v0.4.0 §10, item 1); a projeção continua só com `limites`, os
// frescos. `trabalho` é a janela de trabalho da faixa de 7d; `trabalhoProjecao`
// (previsao.js, trabalhoDaProjecao, P-b), a da parte de ritmo da linha
// econômica, e sem ela vale `trabalho`. Nunca lança (restrição global do
// plano v0.2.0): entrada ilegível (sem objeto, getter que lança, Proxy) não
// dá aviso nenhum e devolve memória vazia, o lado seguro de
// alertas-gravados.js (a faixa atual é anunciada de novo, nunca uma descida
// falsa).
export function avaliarAlertas(entrada) {
  try {
    return avaliar(entrada);
  } catch {
    return { linhas: [], novos: { five_hour: null, seven_day: null, sem_leitura: {}, projecao: {} } };
  }
}

function avaliar({ limites, leituras, ultima, anteriores, sessionId, agoraMs, previsao, sessoesAtivas, ritmo7dH, limiares, trabalho = null, trabalhoProjecao = trabalho }) {
  const ant = anteriores ?? ALERTAS_VAZIO;
  const novos = {
    five_hour: ant.five_hour, seven_day: ant.seven_day, sem_leitura: { ...ant.sem_leitura }, projecao: { ...ant.projecao },
  };
  const linhas = [];
  const janelas = janelasDasFaixas(leituras, limites);

  // Nem fresca nem piso: uma linha por sessão, e nenhuma faixa neste prompt
  // (spec v0.4.0 §10, item 1: nunca "sem leitura" e uma faixa juntos).
  if (!janelas.five_hour && !janelas.seven_day) {
    if (!novos.sem_leitura[sessionId]) {
      linhas.push(linhaSemLeitura(ultima, agoraMs, trabalho));
      novos.sem_leitura[sessionId] = true;
    }
    return { linhas, novos };
  }
  delete novos.sem_leitura[sessionId];

  const f5 = janelas.five_hour;
  if (f5) {
    const faixa = faixa5h(f5.used_percentage);
    const guardada = ant.five_hour;
    const mesma = mesmaJanela(guardada, f5.resets_at);
    const anterior = mesma ? guardada.faixa : null;
    if (!mesma && guardada && RESTRITIVAS_5H.has(guardada.faixa) && faixa === 'ok') {
      linhas.push(T`5h: janela nova em ${em(f5)}, faixa normal — restrições anteriores suspensas.`);
    } else if (anterior !== faixa && !(anterior === null && faixa === 'ok')) {
      const l = linha5h(faixa, anterior, f5, agoraMs);
      if (l) linhas.push(l);
    }
    novos.five_hour = { resets_at: f5.resets_at, faixa };
  }

  const f7 = janelas.seven_day;
  if (f7) {
    const calculada = faixa7d({ usado: f7.used_percentage, resetsAt: f7.resets_at, agoraMs, trabalho, trabalhoProjecao });
    const esperado = calculada.esperado;
    // O piso é "pelo menos X%": folga com leitura velha pode ser falsa, vale
    // como normal (menor M-3 do portão v0.4.0).
    const faixa = f7.piso === true && calculada.faixa === 'folga' ? 'normal' : calculada.faixa;
    const guardada = ant.seven_day;
    const mesma = mesmaJanela(guardada, f7.resets_at);
    const anterior = mesma ? guardada.faixa : null;
    if (!mesma && guardada && RESTRITIVAS_7D.has(guardada.faixa) && faixa === 'normal') {
      linhas.push(T`7d: janela nova, ${em(f7)} vs ${pct(esperado)} esperado → modo normal — restrições anteriores suspensas.`);
    } else if (anterior !== faixa && !(anterior === null && faixa === 'normal')) {
      linhas.push(linha7d(faixa, f7, esperado, agoraMs, ritmo7dH, trabalhoProjecao));
    }
    novos.seven_day = { resets_at: f7.resets_at, faixa };
  }

  // O aviso de projeção por último e à parte: previsão ou memória de
  // projeção ilegível (getter que lança, Proxy) cala só esse aviso e deixa a
  // memória da sessão como estava; os avisos de faixa acima saem igual.
  try {
    const guardada = Object.hasOwn(novos.projecao, sessionId) ? novos.projecao[sessionId] : null;
    const projecao = avaliarProjecao({ limites: ehObjeto(limites) ? limites : {}, guardada, previsao, sessoesAtivas, agoraMs, limiares });
    // Só mexe na memória quando ela muda: a sessão alterada vai para o fim da
    // ordem, de onde projecaoParaGravar (hooks/alertas-gravados.js) corta o teto.
    if (JSON.stringify(projecao.memoria) !== JSON.stringify(guardada)) {
      delete novos.projecao[sessionId];
      if (projecao.memoria !== null) novos.projecao[sessionId] = projecao.memoria;
    }
    linhas.push(...projecao.linhas);
  } catch {
    // Nenhum aviso de projeção.
  }
  return { linhas, novos };
}
