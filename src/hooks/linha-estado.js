import { ehObjeto } from '../base.js';
import { linhaSemLeitura } from '../alerta.js';
import { textos } from '../idioma-textos.js';
import { horaLocal, quandoLocal, janelaValida, numeroFinito, milhar } from '../util.js';
import { fraseEsgota } from '../uso/frase.js';

// Linhas que o SessionStart injeta no contexto do Claude. Spec 8.1, S1: só
// números finitos validados (com piso, como a barra e os alertas), a saída de
// horaLocal/quandoLocal e rótulos fixos deste arquivo. Nenhum texto lido de
// arquivo, stdin ou ambiente entra aqui; da frase de previsão (fraseEsgota,
// emenda E5) só passa o "quando" que casa com a lista fechada de QUANDO.

const T = textos('saude');
const JANELA_7D_MS = 7 * 24 * 3_600_000;
// As formas de momentoFalado (frase.js): "por volta das HH:MM", "<dia>
// <período>" e "em dd/mm". Qualquer outra coisa não entra na linha.
const QUANDO = String.raw`por volta das \d\d:\d\d|(?:hoje|amanhã|domingo|segunda|terça|quarta|quinta|sexta|sábado) (?:de madrugada|de manhã|à tarde|à noite)|em \d\d/\d\d`;
const ESGOTA = new RegExp(String.raw`^Nesse ritmo, esgota (${QUANDO}), antes do reinício `, 'u');
const NAO_ESGOTA = /^Nesse ritmo, não esgota antes do reinício /u;
const LIMITE = /^Limite atingido; /u;

// O "quando" reconhecido, dito no idioma da pessoa.
// Hoje e amanhã são frases inteiras; só o dia da semana entra num molde.
const PERTO_FALADO = {
  'hoje de madrugada': () => T('hoje de madrugada'), 'hoje de manhã': () => T('hoje de manhã'),
  'hoje à tarde': () => T('hoje à tarde'), 'hoje à noite': () => T('hoje à noite'),
  'amanhã de madrugada': () => T('amanhã de madrugada'), 'amanhã de manhã': () => T('amanhã de manhã'),
  'amanhã à tarde': () => T('amanhã à tarde'), 'amanhã à noite': () => T('amanhã à noite'),
};
const DIA_FALADO = {
  domingo: () => T('domingo'), segunda: () => T('segunda'), 'terça': () => T('terça'), quarta: () => T('quarta'),
  quinta: () => T('quinta'), sexta: () => T('sexta'), 'sábado': () => T('sábado'),
};
const PERIODO_FALADO = {
  'de madrugada': (dia) => T`${dia} de madrugada`, 'de manhã': (dia) => T`${dia} de manhã`,
  'à tarde': (dia) => T`${dia} à tarde`, 'à noite': (dia) => T`${dia} à noite`,
};
function quandoFalado(quando) {
  const hora = /^por volta das (.+)$/u.exec(quando);
  if (hora !== null) return T`por volta das ${hora[1]}`;
  const data = /^em (\d\d)\/(\d\d)$/u.exec(quando);
  if (data !== null) return T`em ${data[1]}/${data[2]}`;
  if (Object.hasOwn(PERTO_FALADO, quando)) return PERTO_FALADO[quando]();
  const [, dia, periodo] = /^(\S+) (.+)$/u.exec(quando);
  return PERIODO_FALADO[periodo](DIA_FALADO[dia]());
}

// Cauda curta da linha (E5), da frase da janela de 7 d: "; nesse ritmo,
// esgota amanhã à noite", "; nesse ritmo, não esgota antes do reinício" ou
// "; limite semanal atingido". A data do reinício sai (já está no reset da
// linha): o texto entra no contexto do modelo, e cada palavra custa token.
// Sem frase (menos de 30 min decorridos, uso zero) ou fora das formas
// conhecidas: nenhuma cauda.
function cauda7d(f7, agoraMs, trabalho) {
  const frase = fraseEsgota({ usado: f7.used_percentage, resetsAtMs: f7.resets_at * 1000, janelaMs: JANELA_7D_MS, agoraMs, trabalho });
  if (typeof frase !== 'string') return '';
  if (LIMITE.test(frase)) return T('; limite semanal atingido');
  if (NAO_ESGOTA.test(frase)) return T('; nesse ritmo, não esgota antes do reinício');
  const m = ESGOTA.exec(frase);
  return m === null ? '' : T`; nesse ritmo, esgota ${quandoFalado(m[1])}`;
}

// Motivos que sincronizarShims (shim.js) devolve: os próprios e os códigos de
// erro de sistema que a escrita de um arquivo pode dar. Qualquer outro valor
// vira 'erro'.
const MOTIVOS_SHIM = new Set([
  'sem_diretorio', 'raiz_invalida', 'bin_invalido', 'shim_invalido', 'tmp_invalido', 'shim',
  'EACCES', 'EPERM', 'EBUSY', 'ENOENT', 'EEXIST', 'ENOTDIR', 'EISDIR', 'ELOOP', 'ENAMETOOLONG',
  'ENOSPC', 'EDQUOT', 'EROFS', 'EMFILE', 'ENFILE', 'EIO', 'EINVAL', 'EXDEV',
]);
// Motivos de falha de registrarSessao (ativas.js) que chegam até a linha: id,
// relógio e diretório de dados já foram conferidos pelo hook antes.
const MOTIVOS_REGISTRO = new Set(['invalido', 'pasta', 'criar', 'inesperado']);

const pct = (x) => `${Math.floor(x)}%`;
const motivoFixo = (motivo, lista) => (typeof motivo === 'string' && lista.has(motivo) ? motivo : 'erro');

const HORA_MS = 3_600_000;

// Uma janela na linha: "25% (reset 17:20)" ou, com piso (spec v0.4.0 §10,
// item 1), "≥ 25% (leitura de 2 h; reset 17:20)".
function parte(nome, l, reset) {
  const piso = l.fresca === false && numeroFinito(l.idadeMs);
  const valor = piso ? `≥ ${pct(l.used_percentage)}` : pct(l.used_percentage);
  if (!piso) return T`${nome} ${valor} (reset ${reset})`;
  return T`${nome} ${valor} (leitura de ${Math.max(1, Math.floor(l.idadeMs / HORA_MS))} h; reset ${reset})`;
}

// "Consumo: 5h 25% (reset 17:20) · 7d 41% (reset qui 02/10 22:00); nesse
// ritmo, esgota amanhã à noite." (E5: saem o "esperado" e o modo). O reset de
// 7d sai de quandoLocal (spec v0.4.0 §10, item 7; decisão 4 do plano da parte
// 2). `leituras` é a saída de leiturasComPiso (fresca ou piso de até 24 h) ou
// a de limitesValidos (tudo fresco). Janela ausente aparece como "sem
// leitura", nunca como 0; sem nenhuma, a linha "sem leitura nova" de
// alerta.js, com `ultima` (ultimaLeitura). A cauda de 7d só com a leitura
// fresca. Nunca lança.
// v0.5.9: no Ultra sem leitura de 5 h, a parte do 5h sai (plano 'ultra').
// v0.6.0: `trabalho` (janela.js) é a janela de trabalho, que a faixa da linha
// "sem leitura nova" usa; null, as 168 h. A cauda de 7d usa `trabalhoProjecao`
// (previsao.js, trabalhoDaProjecao, P-b: null quando o uso sobe fora da
// janela), e sem ele vale `trabalho`.
export function linhaEstado(leituras, agoraMs, ultima = null, plano = null, trabalho = null, trabalhoProjecao = trabalho) {
  try {
    const l = ehObjeto(leituras) ? leituras : {};
    // Cada janela passa de novo por janelaValida (util.js). Sem agora
    // válido, a janela de 7 d não tem como ter horário nem ritmo.
    const j5 = janelaValida(l.five_hour);
    const j7 = numeroFinito(agoraMs) ? janelaValida(l.seven_day) : null;
    if (j5 === null && j7 === null) return linhaSemLeitura(ultima, agoraMs, trabalho);
    const sem5h = plano === 'ultra' && j5 === null;
    // Os dois números conferidos por cima; `fresca` e `idadeMs` ficam.
    const f5 = j5 === null ? null : { ...l.five_hour, ...j5 };
    const f7 = j7 === null ? null : { ...l.seven_day, ...j7 };
    const partes = [
      f5 ? parte('5h', f5, horaLocal(f5.resets_at)) : T('5h sem leitura'),
      f7 ? parte('7d', f7, quandoLocal(f7.resets_at, agoraMs)) : T('7d sem leitura'),
    ].slice(sem5h ? 1 : 0);
    const cauda = f7 && f7.fresca !== false ? cauda7d(f7, agoraMs, trabalhoProjecao) : '';
    return T`Consumo: ${partes.join(' · ')}${cauda}.`;
  } catch {
    return linhaSemLeitura(null, agoraMs);
  }
}

// Linha fixa quando sincronizarShims falha (adendo B da Task 7).
export function linhaShimIndisponivel(motivo) {
  return T`hadouken: barra indisponível (${motivoFixo(motivo, MOTIVOS_SHIM)})`;
}

// Linha fixa quando registrarSessao falha com id válido: a sessão fica sem
// barra e sem alertas (spec 8.2), e isso aparece em vez de ficar calado.
export function linhaSemRegistro(motivo) {
  return T`hadouken: sessão não registrada (${motivoFixo(motivo, MOTIVOS_REGISTRO)}); barra e alertas desligados nesta sessão.`;
}

// v0.5.2: a instalação do item do VS Code falhou e a versão atual não está
// instalada (painel/falha.js). Motivos da lista de instalarPainel depois da
// tentativa marcada; o conserto é fixo por motivo.
export const MOTIVOS_PAINEL = new Set(['plugin-invalido', 'extensao-invalida', 'escrita', 'sem-vscode', 'caminho-inseguro', 'tempo', 'erro']);
const consertoSemVscode = () => T("no VS Code, rode Shell Command: Install 'code' command in PATH");
const consertoPainel = () => T('rode node ~/.claude/hadouken/bin/cli.mjs painel instalar');
export function linhaPainel(motivo) {
  const m = motivoFixo(motivo, MOTIVOS_PAINEL);
  const conserto = m === 'sem-vscode' ? consertoSemVscode() : consertoPainel();
  return T`hadouken: item do VS Code não instalado (${m}); ${conserto}. Sem VS Code, defina HADOUKEN_SEM_PAINEL=1.`;
}

// Custo de retomar uma sessão parada (spec v0.4.0 §10, item 11; C24; decisão
// 8 do plano da parte 2): "hadouken: retomar reescreve ~182 k tokens de
// cache.", ao usuário. Só com source 'resume', prompt_cache_likely_expired
// === true e context_tokens inteiro de RETOMADA_MIN a RETOMADA_MAX. Só
// tokens: o valor em dólar do Claude Code não entra (a assinatura não cobra
// por token). Qualquer outra entrada: null. Nunca lança.
const RETOMADA_MIN = 20_000;
const RETOMADA_MAX = 10_000_000;
export function linhaRetomada(entrada) {
  try {
    if (!ehObjeto(entrada) || entrada.source !== 'resume' || entrada.prompt_cache_likely_expired !== true) return null;
    const t = entrada.context_tokens;
    if (!Number.isInteger(t) || t < RETOMADA_MIN || t > RETOMADA_MAX) return null;
    return T`hadouken: retomar reescreve ~${milhar(Math.round(t / 1000))} k tokens de cache.`;
  } catch {
    return null;
  }
}
