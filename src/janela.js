import path from 'node:path';
import { ehObjeto, numeroFinito } from './base.js';
import { lerJson } from './estado.js';
import { isDeepStrictEqual } from 'node:util';
import { gravarConfigTravado } from './config/trava.js';
import { textos } from './idioma-textos.js';

// Janela de trabalho (spec v0.6.0 §4, Fatia 2): a chave `janela` do
// config.json do hadouken, `{ "dias": ["seg", ...], "inicio": "09:00", "fim":
// "21:00" }`. O % esperado do limite de 7 dias e as projeções de 7 dias contam
// só os minutos de dentro dela (ritmo.js, uso/frase.js, previsao.js). Sem a
// chave, ou com ela inválida, `janela` é null e o cálculo é o de 168 horas.
// Puro, fora a leitura do arquivo; hora local da máquina. Nunca lança.

const T = textos('guarda');

// Domingo é 0, como Date#getDay.
export const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
// Aceitos só no que se digita: o config.json segue com DIAS.
const DIAS_EN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const NOME_DIA = [() => T('dom'), () => T('seg'), () => T('ter'), () => T('qua'), () => T('qui'), () => T('sex'), () => T('sab')];

// Mesmo nome e teto de guarda/config.js; repetidos aqui para os hooks que só
// precisam da janela não carregarem a guarda (e o aperto) junto.
const ARQ_CONFIG = 'config.json';
const CONFIG_MAX_BYTES = 64 * 1024;
const MINUTO_MS = 60_000;
// Teto de dias que avancarUteis percorre: com ao menos um dia por semana na
// janela, 400 dias cobrem qualquer pedido que ainda caiba antes de um reset.
const DIAS_MAX = 400;
// Teto de dias que minutosUteis soma (10 anos): as chamadas reais medem 7 dias.
const DIAS_MAX_SOMA = 3660;

const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;
const invalida = () => Object.freeze({ janela: null, aviso: T('janela inválida; usando 168 h') });
const SEM_JANELA = Object.freeze({ janela: null, aviso: null });


// "09:00" → 540; qualquer outra forma → null.
function minutoDoDia(texto) {
  const m = typeof texto === 'string' ? HORA.exec(texto) : null;
  return m === null ? null : Number(m[1]) * 60 + Number(m[2]);
}

// Nome do dia → número (0 = dom). Aceita `sáb` e maiúsculas.
function numeroDoDia(nome) {
  if (typeof nome !== 'string') return null;
  const n = nome.trim().toLowerCase().replace('á', 'a');
  const i = DIAS.indexOf(n);
  return i === -1 ? null : i;
}

// Janela = { dias: number[] (0 = dom, crescente, sem repetição), inicioMin,
// fimMin } (minutos desde 00:00 local). `undefined` é "sem janela" (sem aviso);
// qualquer valor presente que não seja uma janela inteira (dias vazio ou com
// nome desconhecido, hora fora de HH:MM, inicio >= fim, J5: a janela que cruza
// a meia-noite) dá o aviso e nenhuma janela. Nunca lança.
export function validarJanela(valor) {
  try {
    if (valor === undefined) return SEM_JANELA;
    if (!ehObjeto(valor) || !Array.isArray(valor.dias) || valor.dias.length === 0) return invalida();
    const dias = new Set();
    for (const nome of valor.dias) {
      const n = numeroDoDia(nome);
      if (n === null) return invalida();
      dias.add(n);
    }
    const inicioMin = minutoDoDia(valor.inicio);
    const fimMin = minutoDoDia(valor.fim);
    if (inicioMin === null || fimMin === null || inicioMin >= fimMin) return invalida();
    return { janela: { dias: [...dias].sort((a, b) => a - b), inicioMin, fimMin }, aviso: null };
  } catch {
    return invalida();
  }
}

// A janela da chave `janela` de <dir>/config.json. `dir` que não é texto,
// arquivo ausente, ilegível ou sem a chave: sem janela e sem aviso (o config
// quebrado já é avisado pela guarda, e aqui a conta cai nas 168 h). Chave
// presente e inválida: o aviso. Nunca lança.
export function lerJanela(dir) {
  try {
    if (typeof dir !== 'string' || dir === '') return SEM_JANELA;
    const lido = lerJson(path.join(dir, ARQ_CONFIG), CONFIG_MAX_BYTES);
    if (!lido.ok || !ehObjeto(lido.valor)) return SEM_JANELA;
    return validarJanela(Object.hasOwn(lido.valor, 'janela') ? lido.valor.janela : undefined);
  } catch {
    return SEM_JANELA;
  }
}

// O instante (ms) da hora local `min` (minutos desde 00:00) do dia ano/mes/dia
// (J4). Hora que existe: o `Date` local, que na hora repetida (fim do horário
// de verão) é a primeira ocorrência. Hora pulada (início do horário de verão:
// 02:30 não existe): o `Date` a empurra pelo tamanho do salto (03:30), e a
// borda vale o primeiro instante válido depois do salto (03:00). Esse instante
// sai por bisseção, em minutos inteiros, sobre o deslocamento de fuso.
function instanteLocal(ano, mes, dia, min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const t = new Date(ano, mes, dia, h, m).getTime();
  const d = new Date(t);
  if (d.getHours() === h && d.getMinutes() === m) return t;
  const depois = d.getTimezoneOffset();
  let baixo = Math.floor(t / MINUTO_MS) - 24 * 60;
  let alto = Math.floor(t / MINUTO_MS);
  if (new Date(baixo * MINUTO_MS).getTimezoneOffset() === depois) return t;
  while (alto - baixo > 1) {
    const meio = Math.floor((baixo + alto) / 2);
    if (new Date(meio * MINUTO_MS).getTimezoneOffset() === depois) alto = meio;
    else baixo = meio;
  }
  return alto * MINUTO_MS;
}

// Janela inteira do dia local `d` (Date de meia-noite local) como [início,
// fim] em ms absolutos, ou null se o dia não está na janela. Em ms absolutos
// porque o dia de troca de horário tem 23 ou 25 h (J4): construir o intervalo
// pela hora local do dia e subtrair em ms trata isso sem caso especial; as
// bordas na hora pulada ou repetida seguem instanteLocal.
function intervaloDoDia(janela, ano, mes, dia) {
  const dow = new Date(ano, mes, dia).getDay();
  if (!janela.dias.includes(dow)) return null;
  return [instanteLocal(ano, mes, dia, janela.inicioMin), instanteLocal(ano, mes, dia, janela.fimMin)];
}

// Minutos de [t1Ms, t2Ms] dentro da janela, dia a dia em hora local (J4: a
// troca de horário de verão sai sozinha, porque cada dia é uma interseção em
// ms absolutos). Sem janela: os minutos corridos. Intervalo vazio ou
// invertido: 0. Entrada que não é número finito: 0. Nunca lança.
export function minutosUteis(janela, t1Ms, t2Ms) {
  try {
    if (!numeroFinito(t1Ms) || !numeroFinito(t2Ms) || t2Ms <= t1Ms) return 0;
    if (janela === null || janela === undefined) return (t2Ms - t1Ms) / MINUTO_MS;
    const primeiro = new Date(t1Ms);
    let total = 0;
    for (let k = 0; k < DIAS_MAX_SOMA; k++) {
      const dia = new Date(primeiro.getFullYear(), primeiro.getMonth(), primeiro.getDate() + k);
      const iv = intervaloDoDia(janela, dia.getFullYear(), dia.getMonth(), dia.getDate());
      if (iv !== null) {
        const ini = Math.max(iv[0], t1Ms);
        const fim = Math.min(iv[1], t2Ms);
        if (fim > ini) total += (fim - ini) / MINUTO_MS;
      }
      if (new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1).getTime() > t2Ms) break;
    }
    return total;
  } catch {
    return 0;
  }
}

// O instante de relógio (ms) depois de `minutos` úteis a partir de t0Ms: o
// tempo avança só dentro da janela, e o que cai fora dela (a noite, o fim de
// semana, J1: um t0 fora da janela) pula para o próximo início. Sem janela:
// t0Ms + minutos. `minutos` ≤ 0 devolve t0Ms. Entrada que não é número finito,
// ou pedido que não cabe em DIAS_MAX dias: NaN / Infinity (quem chama já
// trata o que não é finito). Nunca lança.
export function avancarUteis(janela, t0Ms, minutos) {
  try {
    if (!numeroFinito(t0Ms) || !numeroFinito(minutos)) return Number.NaN;
    if (minutos <= 0) return t0Ms;
    if (janela === null || janela === undefined) return t0Ms + minutos * MINUTO_MS;
    let faltaMs = minutos * MINUTO_MS;
    const primeiro = new Date(t0Ms);
    for (let k = 0; k < DIAS_MAX; k++) {
      const dia = new Date(primeiro.getFullYear(), primeiro.getMonth(), primeiro.getDate() + k);
      const iv = intervaloDoDia(janela, dia.getFullYear(), dia.getMonth(), dia.getDate());
      if (iv === null) continue;
      const ini = Math.max(iv[0], t0Ms);
      const cabe = iv[1] - ini;
      if (cabe <= 0) continue;
      if (faltaMs <= cabe) return ini + faltaMs;
      faltaMs -= cabe;
    }
    return Number.POSITIVE_INFINITY;
  } catch {
    return Number.NaN;
  }
}

// --- Comando /hadouken:config janela (spec v0.6.0 §4, Tarefa 4; prefixo da v0.7.0, R-C3) ---

const erroArgs = () => Object.freeze({
  acao: 'erro', msg: T('janela inválida. Uso: /hadouken:config janela [seg-sex 9-21 | seg,qua,sex 08:30-18:00 | off]'),
});
const ARGS_MAX = 128;
const HORA_ARG = /^(\d{1,2})(?::(\d{2}))?$/;
const par = (n) => String(n).padStart(2, '0');

// "9", "09", "9:30" → "09:00", "09:30"; qualquer outra forma → null. O
// intervalo (0–23 h, 0–59 min) é conferido depois, por validarJanela.
function normalizarHora(texto) {
  const m = HORA_ARG.exec(texto);
  return m === null ? null : `${par(Number(m[1]))}:${m[2] ?? '00'}`;
}

const diaDigitado = (nome) => (DIAS_EN.includes(nome) ? DIAS_EN.indexOf(nome) : numeroDoDia(nome));

// "seg-sex", "seg,qua,sex" ou uma mistura ("seg-qua,sex") → números dos dias em
// ordem de DIAS, sem repetição; null se algum item é desconhecido ou se um
// intervalo a-b tem a depois de b na ordem de DIAS (sex-seg não dá a volta).
function lerDiasArg(texto) {
  const dias = new Set();
  for (const item of texto.split(',')) {
    const [de, ate, resto] = item.split('-');
    const a = diaDigitado(de);
    const b = ate === undefined ? a : diaDigitado(ate);
    if (resto !== undefined || a === null || b === null || a > b) return null;
    for (let d = a; d <= b; d++) dias.add(d);
  }
  return [...dias].sort((x, y) => x - y).map((d) => DIAS[d]);
}

// O texto digitado depois de /hadouken:config janela. Vazio → mostrar; `off` →
// remover; `<dias> <início>-<fim>` → gravar o valor já normalizado (dias por
// nome, HH:MM) e conferido por validarJanela; o resto → erro com o uso. O
// texto digitado nunca volta na mensagem. Nunca lança.
export function lerArgsJanela(texto) {
  try {
    if (texto === undefined || texto === null || texto === '') return { acao: 'mostrar' };
    if (typeof texto !== 'string' || texto.length > ARGS_MAX) return erroArgs();
    // NFC antes de validar: "sáb" decomposto (a + acento combinante, como o
    // macOS e alguns teclados entregam) não casaria com o `á` de numeroDoDia.
    const t = texto.normalize('NFC').trim().toLowerCase();
    if (t === '') return { acao: 'mostrar' };
    if (t === 'off') return { acao: 'remover' };
    const partes = t.split(/\s+/);
    if (partes.length !== 2) return erroArgs();
    const dias = lerDiasArg(partes[0]);
    const horas = partes[1].split('-');
    if (dias === null || horas.length !== 2) return erroArgs();
    const valor = { dias, inicio: normalizarHora(horas[0]), fim: normalizarHora(horas[1]) };
    return validarJanela(valor).janela === null ? erroArgs() : { acao: 'gravar', valor };
  } catch {
    return erroArgs();
  }
}

// Janela validada (validarJanela: dias numéricos, inicioMin, fimMin) → texto:
// 'seg–sex 09:00–21:00'. Três ou mais dias seguidos viram `a–b`; o resto, a
// lista separada por vírgula. Nunca lança (entrada que não é janela: '').
export function descreverJanela(janela) {
  try {
    const partes = [];
    for (let i = 0; i < janela.dias.length;) {
      let j = i;
      while (j + 1 < janela.dias.length && janela.dias[j + 1] === janela.dias[j] + 1) j++;
      if (j - i >= 2) partes.push(`${NOME_DIA[janela.dias[i]]()}–${NOME_DIA[janela.dias[j]]()}`);
      else for (let k = i; k <= j; k++) partes.push(NOME_DIA[janela.dias[k]]());
      i = j + 1;
    }
    const hora = (min) => `${par(Math.floor(min / 60))}:${par(min % 60)}`;
    return `${partes.join(',')} ${hora(janela.inicioMin)}–${hora(janela.fimMin)}`;
  } catch {
    return '';
  }
}

// Troca só a chave `janela` do config.json de <dir>, preservando as outras
// (guarda, agentes), pela trava e pela versão de config/trava.js
// (gravarConfigTravado: sem backup, sem token de desfazer). `valor` null
// remove a chave. `opcoes = { versao?, agoraMs? }`: com `versao`, outro
// gravador entre a leitura e esta gravação dá { ok: false, motivo: 'mudou' };
// sem `versao`, só a trava vale. Sem efeito (remover o que não há, valor igual
// ao gravado): { ok: true, semEfeito: true }, sem tocar no arquivo e sem
// criar config.json. Arquivo presente mas ilegível ('ilegivel') ou que não é
// objeto ('formato'): não grava, para não apagar o que o usuário escreveu.
// `valor` que validarJanela recusa: { ok: false, motivo: 'valor' }. Nunca
// lança.
export function gravarJanela(dir, valor, opcoes) {
  try {
    if (typeof dir !== 'string' || dir === '') return { ok: false, motivo: 'dir' };
    if (valor !== null && validarJanela(valor).janela === null) return { ok: false, motivo: 'valor' };
    const agoraMs = Number.isFinite(opcoes?.agoraMs) ? opcoes.agoraMs : Date.now();
    return gravarConfigTravado(dir, { versao: opcoes?.versao, agoraMs }, (config) => {
      if (valor === null) {
        if (!Object.hasOwn(config, 'janela')) return null;
        const { janela: _removida, ...resto } = config;
        return resto;
      }
      const novo = { ...config, janela: valor };
      return isDeepStrictEqual(novo, config) ? null : novo;
    });
  } catch {
    return { ok: false, motivo: 'erro' };
  }
}
