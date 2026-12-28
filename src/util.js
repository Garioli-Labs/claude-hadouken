import { DATA_MAX_MS, numeroFinito } from './base.js';

// numeroFinito mora em base.js e sai também daqui: formato.js, alerta.js e
// hooks/linha-estado.js já importam este arquivo, e cada import novo custa
// uma resolução a mais (stat e realpath) em todo processo da barra e dos
// hooks, mesmo com o módulo já carregado.
export { numeroFinito };

// lerStdin mora em base.js desde a v0.2.0 (Task 9 do plano): a barra e os
// hooks leem o stdin antes do gate de ativação, e util.js compila as regex
// de sanear ao carregar, custo que a sessão não registrada não precisa
// pagar. Sai também daqui para quem já importava de util.js.
export { lerStdin } from './base.js';
import { idiomaAtual } from './idioma-textos.js';
import { textosDaBarra } from './textos-barra.js';

const SEM_VALOR = '—';
const emIngles = () => idiomaAtual() === 'en';
const quando = () => textosDaBarra(idiomaAtual()).quando;
const doisDigitos = (n) => String(n).padStart(2, '0');

export function normalizarEffort(e) {
  if (typeof e === 'string' && e.length > 0) return e;
  if (e && typeof e === 'object' && typeof e.level === 'string') return e.level;
  return null;
}

// Duas leituras de limite são da mesma janela se os resets_at diferem no máximo
// isto (o servidor devolve o reset com alguns segundos de variação). Uma só
// constante para alerta.js (transição de faixa) e estado.js (mescla por janela).
export const TOLERANCIA_JANELA_S = 600;

// Janela de limite da conta (spec 6.2): percentual finito em 0–100 e reset
// em segundos epoch finito, positivo e abaixo de 1e11. Devolve uma cópia só
// com os dois campos, ou null. O schema único de estado.js (gravação e
// leitura), da barra (formato.js) e da linha do SessionStart
// (hooks/linha-estado.js). Cada campo é lido uma vez só: um getter não troca
// o valor entre a checagem e o uso (a cópia da barra devolvia o próprio
// objeto e o relia). Só lança se um getter lançar (quem chama trata).
export function janelaValida(j) {
  if (j === null || typeof j !== 'object' || Array.isArray(j)) return null;
  const usado = j.used_percentage;
  const reset = j.resets_at;
  if (!numeroFinito(usado) || usado < 0 || usado > 100) return null;
  if (!numeroFinito(reset) || reset <= 0 || reset >= 1e11) return null;
  return { used_percentage: usado, resets_at: reset };
}

// Lista única dos níveis de effort aceitos (spec 8.1, S2): o estado.json e a
// barra consultam a mesma lista, então nunca divergem sobre o que é válido.
export const EFFORTS_VALIDOS = Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']);
const EFFORTS = new Set(EFFORTS_VALIDOS);

// O nível de effort se for um dos cinco, em string ou em { level }; senão null.
// Nunca lança, nem com um getter hostil.
export function effortValido(e) {
  try {
    const nivel = normalizarEffort(e);
    return EFFORTS.has(nivel) ? nivel : null;
  } catch {
    return null;
  }
}

export function horaLocal(epochS) {
  if (!numeroFinito(epochS)) return SEM_VALOR;
  const d = new Date(epochS * 1000);
  return `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

export function diaHora(epochS) {
  if (!numeroFinito(epochS)) return SEM_VALOR;
  const d = new Date(epochS * 1000);
  return `${quando().dia(d)} ${horaLocal(epochS)}`;
}

// Início do dia local de um instante, em ms (a meia-noite pelo relógio da
// máquina, sem Intl: sem-icu.test.js).
const inicioDoDia = (ms) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

// Horário de 7d sem ambiguidade (spec v0.4.0 §10, item 7): "hoje 13:31",
// "amanhã 13:31", "ontem 23:50" ou "qui 02/10 13:31". Nunca só o dia da
// semana, que repete 7 dias à frente. A diferença de dias sai das meias-noites
// locais, arredondada (o horário de verão muda um dia para 23 ou 25 h).
// Entrada não finita vira —. Nunca lança. `nomes`: as palavras do idioma da
// barra (textos-barra.js); sem ele, o idioma da pessoa.
export function quandoLocal(epochS, agoraMs, nomes = quando()) {
  if (!numeroFinito(epochS) || !numeroFinito(agoraMs)) return SEM_VALOR;
  const ms = epochS * 1000;
  if (!numeroFinito(ms) || Math.abs(ms) > DATA_MAX_MS || Math.abs(agoraMs) > DATA_MAX_MS) return SEM_VALOR;
  const dias = Math.round((inicioDoDia(ms) - inicioDoDia(agoraMs)) / 86_400_000);
  const hora = horaLocal(epochS);
  if (dias === 0) return `${nomes.hoje} ${hora}`;
  if (dias === 1) return `${nomes.amanha} ${hora}`;
  if (dias === -1) return `${nomes.ontem} ${hora}`;
  return `${nomes.data(new Date(ms))} ${hora}`;
}

// Números do /consumo em markdown (spec v0.2.0 §6.2): milhar separado por
// espaço ("19 628") e vírgula decimal ("97,1"); em inglês, "19,628" e "97.1". Só o relatório os usa; a
// barra mostra percentuais inteiros e o --json, os números crus.
const GRUPOS_MILHAR = /\B(?=(\d{3})+(?!\d))/g;
const agrupar = (inteiro) => inteiro.replace(GRUPOS_MILHAR, emIngles() ? ',' : ' ');

// Inteiro seguro e não negativo com milhar separado por espaço; outro valor
// vira —. Nunca lança.
export function milhar(n) {
  if (!Number.isSafeInteger(n) || n < 0) return SEM_VALOR;
  return agrupar(String(n));
}

// Número finito de 0 até 1e21 (fora disso, toFixed sairia em notação
// científica) com `casas` decimais, vírgula e milhar na parte inteira; outro
// valor vira —, e `casas` que não é inteiro de 0 a 100 (o limite de toFixed)
// também. Nunca lança.
export function decimal(n, casas) {
  if (!numeroFinito(n) || n < 0 || n >= 1e21) return SEM_VALOR;
  if (!Number.isInteger(casas) || casas < 0 || casas > 100) return SEM_VALOR;
  const [int, frac] = n.toFixed(casas).split('.');
  const agrupado = agrupar(int);
  return frac === undefined ? agrupado : `${agrupado}${emIngles() ? '.' : ','}${frac}`;
}

// Tokens do relatório: até 999 inteiro; k sem casa; M com uma casa; a partir
// de 999,95M (que arredondaria para "1000,0M") G com duas. Da mesma forma,
// a partir de 999 500 o k daria "1000k" e vira M. Fração abaixo de 999,5
// arredonda para o inteiro (999,4 → "999"; 999,5 já é "1k"); negativo vira —,
// como em milhar. Nunca lança.
export function formatarTokens(n) {
  if (!numeroFinito(n) || n < 0) return SEM_VALOR;
  if (n < 999.5) return String(Math.round(n));
  if (n < 999_500) return `${Math.round(n / 1_000)}k`;
  if (n < 999_950_000) return `${decimal(n / 1_000_000, 1)}M`;
  return `${decimal(n / 1_000_000_000, 2)}G`;
}

// Glifos que a própria barra usa (separador, reset, effort e previsão de
// estouro; formato.js) e os da barrinha (cheia, vazia e marca; barrinha.js,
// v0.2.0). Um nome com eles forjaria segmentos ("Opus │ 5h 3% ↻09:00"), uma
// previsão ("→100% 14:40"), um effort ou uma barrinha com marca falsa, e o ·
// da chave modelo·effort do relatório é só o que ele põe:
// a barra, o histórico e o relatório os tiram antes de exibir ou gravar.
// Regex global e compartilhada: só com replace, que começa do zero e deixa o
// lastIndex em 0 (test e exec andariam com ele de uma chamada para outra).
export const GLIFOS_BARRA = /[│↻·▰▱┃→]/gu;

// Compila `fonte` com `flags` ou, se o Node recusar a expressão, devolve
// `reserva`, uma regex já compilada. Um Node compilado sem ICU (tabela de
// https://nodejs.org/api/intl.html, coluna none) recusa todo escape de
// propriedade \p{...}: numa regex literal isso é erro antecipado e o módulo
// inteiro deixaria de carregar (a barra e os hooks sairiam com código 1).
// Por isso toda expressão com \p do plugin passa por aqui, com a fonte num
// String.raw e uma reserva literal sem \p, sempre mais restrita que a
// principal, nunca mais frouxa. Roda uma vez por expressão, na carga do
// módulo (a de jsonSeguro, no primeiro uso). Nunca lança.
export function regexOu(fonte, flags, reserva) {
  try {
    return new RegExp(fonte, flags);
  } catch {
    return reserva;
  }
}

// Sequências de escape de terminal (ECMA-48), nas formas de 7 e de 8 bits, em
// ordem de tentativa: CSI com parâmetros e byte final; cadeias OSC, DCS, SOS,
// PM e APC até BEL ou ST; e, por fim, qualquer outro ESC mais um caractere
// (pega também CSI/OSC sem terminador). As classes negadas mantêm a busca
// linear mesmo em texto hostil com milhares de ESC.
const ESCAPES = new RegExp([
  '\\x1b\\[[0-?]*[ -/]*[@-~]',
  '\\u009b[0-?]*[ -/]*[@-~]',
  '\\x1b[\\]PX^_][^\\x07\\x1b\\u009c]*(?:\\x07|\\x1b\\\\|\\u009c)',
  '[\\u0090\\u0098\\u009d\\u009e\\u009f][^\\x07\\x1b\\u009c]*(?:\\x07|\\x1b\\\\|\\u009c)',
  '\\x1b[\\s\\S]?',
].join('|'), 'gu');

// O que sobra depois das sequências: toda a categoria C do Unicode (\p{C} =
// controles Cc, inclusive quebras de linha e tab; formato Cf, que traz os
// controles bidi, largura zero, ZWJ, soft hyphen, BOM e os caracteres de tag
// U+E0000–U+E007F capazes de esconder uma frase inteira; surrogates soltos Cs;
// uso privado Co; não atribuídos Cn), os separadores de linha e de parágrafo
// (Zl, Zp) e os caracteres | e crase (\x60 na fonte: num String.raw a crase
// escapada guardaria a barra, escape inválido com a flag u). Trade-offs, só
// de exibição: sequências de emoji unidas por ZWJ viram seus componentes, e
// um caractere atribuído depois da versão do Unicode do Node em uso conta
// como Cn e sai.
//
// Sem ICU (regexOu), a reserva é uma lista do que fica: espaço e ASCII
// visível (U+0020–U+007E) menos | e crase, e o latim de U+00A0 a U+024F
// menos o soft hyphen (U+00AD, Cf). Todo o resto sai: nomes em outros
// alfabetos (grego, cirílico, CJK), emoji e marcas combinantes somem da
// barra, mas nada invisível passa.
const INVISIVEIS_FONTE = String.raw`[\p{C}\p{Zl}\p{Zp}|\x60]`;
const INVISIVEIS_RESERVA = /[^\u{20}-\u{7E}\u{A0}-\u{AC}\u{AE}-\u{24F}]|[|`]/gu;
const INVISIVEIS = regexOu(INVISIVEIS_FONTE, 'gu', INVISIVEIS_RESERVA);
// Uma enxurrada de marcas combinantes (\p{M}) empilha num glifo só e vaza
// para as linhas vizinhas em alguns terminais. Duas seguidas bastam para o
// texto real (vietnamita, NFD, keycap de emoji); o resto sai. Roda depois de
// INVISIVEIS, então marcas separadas por invisíveis também contam juntas.
// Sem ICU, a reserva de INVISIVEIS já tirou toda marca combinante (nenhuma
// fica entre U+00A0 e U+024F): esta reserva nunca casa ((?!) falha em toda
// posição), e o grupo vazio mantém o '$1' do replace com o mesmo sentido.
const MARCAS_FONTE = String.raw`(\p{M}{2})\p{M}+`;
const MARCAS_RESERVA = /(?!)()/gu;
const MARCAS_EXCESSO = regexOu(MARCAS_FONTE, 'gu', MARCAS_RESERVA);
const SANEAR_MAX_PADRAO = 64;
// Teto da entrada (unidades UTF-16) antes das expressões. O resultado é no
// máximo `max` pontos de código do começo, e um corte no meio de uma sequência
// só deixa texto comum, porque a segunda passada remove o controle que sobrar.
const SANEAR_MAX_ENTRADA = 1_048_576;

// Texto externo pronto para exibir numa linha (spec 8.1, S2/S3): sem
// sequências de terminal, sem controles nem caracteres invisíveis, sem | nem
// crase, aparado e cortado em `max` pontos de código sem partir par surrogate.
// Não-string, `max` inválido (usa 64), resultado vazio (vira null) e qualquer
// falha interna (vira null) nunca lançam.
export function sanear(valor, max = SANEAR_MAX_PADRAO) {
  if (typeof valor !== 'string') return null;
  try {
    const limite = Number.isInteger(max) && max > 0 ? max : SANEAR_MAX_PADRAO;
    const bruto = valor.length > SANEAR_MAX_ENTRADA ? valor.slice(0, SANEAR_MAX_ENTRADA) : valor;
    const limpo = bruto.replace(ESCAPES, '').replace(INVISIVEIS, '').replace(MARCAS_EXCESSO, '$1').trim();
    // 2 unidades por ponto de código bastam para `limite` pontos inteiros e
    // poupam o Array.from de percorrer um texto enorme.
    const cortado = Array.from(limpo.slice(0, limite * 2)).slice(0, limite).join('').trimEnd();
    return cortado.length > 0 ? cortado : null;
  } catch {
    return null;
  }
}

// Escapa no JSON o que um terminal ou o modelo leriam como controle: DEL e
// C1, formato (bidi, largura zero, tags), uso privado, não atribuídos,
// surrogates soltos e separadores de linha e de parágrafo. O JSON.stringify
// já escapa C0 e os surrogates soltos; estes ficam em \uXXXX (acima de FFFF,
// o par de surrogates: a flag u casa um ponto de código inteiro, então um
// emoji chega ao replacer como par e sai como dois \u). Uma regra só para o
// /consumo --json (comandos.js) e para o instalar (instalar-cli.js): das
// duas cópias de antes, fica a mais restrita, a do instalar, que também
// escapava Cs (redundante depois do JSON.stringify, e nunca mais frouxa).
// Os nomes já chegam saneados; isto é a última barreira. Pode lançar só se
// o valor não for serializável (o chamador trata).
//
// Sem ICU (regexOu), a reserva escapa tudo o que não for quebra de linha,
// ASCII visível ou o latim de U+00A0 a U+024F (menos o soft hyphen,
// U+00AD): nomes em outros alfabetos e emoji saem em \u. Fora das strings o
// JSON é só ASCII e a quebra de linha da indentação, que a reserva deixa
// como estão; dentro delas o escape \u mantém o JSON válido e o valor igual.
//
// Compilada no primeiro uso, não na carga: a barra e os hooks carregam este
// arquivo e nunca escrevem JSON, e montar a classe com \p{Cn} custa perto de
// 0,5 ms.
const JSON_SEGURO_FONTE = String.raw`[\u{7F}-\u{9F}\p{Cf}\p{Co}\p{Cn}\p{Cs}\p{Zl}\p{Zp}]`;
const JSON_SEGURO_RESERVA = /[^\n\u{20}-\u{7E}\u{A0}-\u{AC}\u{AE}-\u{24F}]/gu;
let escaparJson = null;
const hex4 = (u) => `\\u${u.toString(16).padStart(4, '0')}`;
export function jsonSeguro(valor) {
  escaparJson ??= regexOu(JSON_SEGURO_FONTE, 'gu', JSON_SEGURO_RESERVA);
  return JSON.stringify(valor, null, 2).replace(escaparJson, (c) => {
    const cp = c.codePointAt(0);
    if (cp <= 0xffff) return hex4(cp);
    const v = cp - 0x10000;
    return hex4(0xd800 + (v >> 10)) + hex4(0xdc00 + (v & 0x3ff));
  });
}

// Só para os testes (test/sem-icu.test.js, pelos _reservas de comandos.js
// e de instalar-cli.js): fonte, flags e reserva da regra de jsonSeguro.
// Nada do plugin lê isto.
export const REGRA_JSON_SEGURO = Object.freeze({ fonte: JSON_SEGURO_FONTE, flags: 'gu', reserva: JSON_SEGURO_RESERVA });

// Só para os testes (test/sem-icu.test.js): fonte, flags e reserva de
// INVISIVEIS e MARCAS_EXCESSO, para provar que a fonte compila num Node com
// ICU e que a reserva tira tudo o que a principal tira (a de jsonSeguro
// está em REGRA_JSON_SEGURO, acima). Nada do plugin lê isto.
export const _reservas = Object.freeze({
  INVISIVEIS: Object.freeze({ fonte: INVISIVEIS_FONTE, flags: 'gu', reserva: INVISIVEIS_RESERVA }),
  MARCAS_EXCESSO: Object.freeze({ fonte: MARCAS_FONTE, flags: 'gu', reserva: MARCAS_RESERVA }),
});
