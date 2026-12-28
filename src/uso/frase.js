import { numeroFinito, DATA_MAX_MS, dois } from '../base.js';
import { idiomaAtual, textos } from '../idioma-textos.js';
import { avancarUteis, minutosUteis } from '../janela.js';
import { REGRAS_JANELA } from '../previsao.js';
import { textosDaBarra } from '../textos-barra.js';

const T = textos('consumo');

// Frase de previsão no estilo da aba Uso do claude.ai (spec, emenda E5):
// ritmo médio da janela inteira, não a regressão das últimas horas
// (previsao.js, que continua por dentro para os alertas e a guarda). Tudo em
// hora local. Nenhuma função daqui lança.

// Com menos que isto decorrido na janela, o ritmo médio ainda é ruído (E5).
export const DECORRIDO_MIN_MS = 30 * 60_000;

const MIN_MS = 60_000;
const HORA_MS = 60 * MIN_MS;
const SETE_DIAS_MS = 7 * 24 * HORA_MS;
// Abaixo disto, "por volta das HH:MM"; daí em diante, o período do dia.
const PERTO_MS = 6 * HORA_MS;


// Instante que o Date representa (finito e dentro da faixa do ECMAScript).
const instanteValido = (ms) => numeroFinito(ms) && Math.abs(ms) <= DATA_MAX_MS;

const horaMinuto = (d) => `${dois(d.getHours())}:${dois(d.getMinutes())}`;
const diaMes = (d) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;

// A frase em português é dado: hooks/linha-estado.js a lê por regex. A tela
// (uso/painel.js) pede a mesma frase no idioma da pessoa. `fala` diz qual.
const cru = (partes, ...v) => (typeof partes === 'string' ? partes : partes.reduce((texto, p, i) => `${texto}${v[i - 1]}${p}`));
const DADO = Object.freeze({ T: cru, data: diaMes });
const daTela = () => ({ T, data: idiomaAtual() === 'en' ? textosDaBarra('en').quando.data : diaMes });

const diaDaSemana = (n, T) => [() => T('domingo'), () => T('segunda'), () => T('terça'), () => T('quarta'), () => T('quinta'), () => T('sexta'), () => T('sábado')][n]();

// Madrugada 0–5, manhã 6–11, tarde 12–17, noite 18–23 (E5). Uma frase inteira
// por caso: o inglês não se monta juntando dia e período.
function noPeriodo(alvo, dias, T) {
  const h = alvo.getHours();
  const p = h < 6 ? 0 : h < 12 ? 1 : h < 18 ? 2 : 3;
  if (dias === 0) return [() => T('hoje de madrugada'), () => T('hoje de manhã'), () => T('hoje à tarde'), () => T('hoje à noite')][p]();
  if (dias === 1) return [() => T('amanhã de madrugada'), () => T('amanhã de manhã'), () => T('amanhã à tarde'), () => T('amanhã à noite')][p]();
  const dia = diaDaSemana(alvo.getDay(), T);
  return [() => T`${dia} de madrugada`, () => T`${dia} de manhã`, () => T`${dia} à tarde`, () => T`${dia} à noite`][p]();
}

// Dias de calendário local de `a` até `b` (0 no mesmo dia). O arredondamento
// absorve a hora a mais ou a menos de uma troca de horário de verão.
function diasDeCalendario(a, b) {
  const inicio = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const fim = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((fim - inicio) / (24 * HORA_MS));
}

// Quando, em palavras (E5): "por volta das 20:30" a menos de 6 h; senão
// "hoje/amanhã/<dia da semana> <período>" até 6 dias de calendário e "em
// dd/mm" depois disso. Alvo no passado ou entrada não finita: null.
export function momentoFalado(alvoMs, agoraMs, fala = DADO) {
  const { T, data } = fala;
  try {
    if (!instanteValido(alvoMs) || !instanteValido(agoraMs) || alvoMs < agoraMs) return null;
    const alvo = new Date(alvoMs);
    if (alvoMs - agoraMs < PERTO_MS) return T`por volta das ${horaMinuto(alvo)}`;
    const dias = diasDeCalendario(new Date(agoraMs), alvo);
    if (dias <= 6) return noPeriodo(alvo, dias, T);
    return T`em ${data(alvo)}`;
  } catch {
    return null;
  }
}


// Frase de previsão de uma janela (E5): ritmo = usado / decorrido e esgota =
// agora + (100 − usado) / ritmo. `usado` em (0, 100], `janelaMs` > 0 e
// reinício no futuro; com menos de DECORRIDO_MIN_MS decorridos, null.
// `trabalho` (janela.js, v0.6.0), só na janela de 7 dias: o decorrido e o
// ritmo contam minutos úteis, e o instante avança só dentro da janela de
// trabalho, e o mínimo sobe para o da projeção de 7 dias (REGRAS_JANELA, 2 h
// úteis). Decorrido útil zero (J3: o início da semana fora da janela) é "sem
// frase", como o decorrido curto.
export const fraseEsgota = (entrada) => previsao(entrada, DADO);

// A mesma frase, no idioma da pessoa.
export const fraseEsgotaNaTela = (entrada) => previsao(entrada, daTela());

function entradaValida({ usado, resetsAtMs, janelaMs, agoraMs }) {
  if (!numeroFinito(usado) || usado <= 0 || usado > 100) return false;
  if (!numeroFinito(janelaMs) || janelaMs <= 0) return false;
  return instanteValido(resetsAtMs) && instanteValido(agoraMs) && resetsAtMs > agoraMs;
}

function previsao(entrada, fala) {
  const { T, data } = fala;
  try {
    const { usado, resetsAtMs, janelaMs, agoraMs } = entrada;
    const trabalho = janelaMs === SETE_DIAS_MS ? (entrada.trabalho ?? null) : null;
    if (!entradaValida(entrada)) return null;
    // Limite atingido vale mesmo nos primeiros 30 min: não é previsão.
    // "reinicia às 17:20" / "reinicia em 05/10 às 22:00".
    // O reinício no mesmo dia local de agora sai só com a hora.
    const r = new Date(resetsAtMs);
    const hoje = diasDeCalendario(new Date(agoraMs), r) === 0;
    const hora = horaMinuto(r);
    if (usado >= 100) {
      return hoje ? T`Limite atingido; reinicia às ${hora}.` : T`Limite atingido; reinicia em ${data(r)} às ${hora}.`;
    }
    const decorrido = trabalho === null
      ? janelaMs - (resetsAtMs - agoraMs)
      : minutosUteis(trabalho, resetsAtMs - janelaMs, agoraMs) * MIN_MS;
    // Com janela, o mínimo é o da projeção de 7 dias em minutos úteis (2 h):
    // 30 min úteis são só o começo do expediente, e o ritmo médio vira ruído.
    const minimo = trabalho === null ? DECORRIDO_MIN_MS : REGRAS_JANELA.seven_day.coberturaMinMs;
    if (!(decorrido >= minimo)) return null;
    const ritmo = usado / decorrido;
    const faltaMs = (100 - usado) / ritmo;
    const esgotaMs = trabalho === null ? agoraMs + faltaMs : avancarUteis(trabalho, agoraMs, faltaMs / MIN_MS);
    if (esgotaMs < resetsAtMs) {
      const quando = momentoFalado(esgotaMs, agoraMs, fala);
      if (quando === null) return null;
      return hoje
        ? T`Nesse ritmo, esgota ${quando}, antes do reinício das ${hora}.`
        : T`Nesse ritmo, esgota ${quando}, antes do reinício de ${data(r)} às ${hora}.`;
    }
    return hoje ? T`Nesse ritmo, não esgota antes do reinício das ${hora}.` : T`Nesse ritmo, não esgota antes do reinício de ${data(r)} às ${hora}.`;
  } catch {
    return null;
  }
}
