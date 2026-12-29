/* eslint-disable */
// Gerado por scripts/unir-barra.mjs a partir de src/. Não edite: mude src/ e rode o script.
import * as n_node_os from 'node:os';
import * as n_node_url from 'node:url';
import * as n____src_base_js from '../src/base.js';
import * as n_node_path from 'node:path';
import * as n_node_fs from 'node:fs';
import * as n_node_util from 'node:util';
import * as n_node_crypto from 'node:crypto';

// --- idioma-textos.js
let v_idioma_textos_js;
function m_idioma_textos_js() {
return v_idioma_textos_js ??= (() => {
const { default: fs } = n_node_fs;
const { default: path } = n_node_path;
const { dirDados } = n____src_base_js;


const ARQ_IDIOMA = 'idioma.json';
const IDIOMAS = Object.freeze(['pt', 'en']);
const PROVA = 'prova';
const MARCAS = Object.freeze(['⟦', '⟧']);
const LEMBRAR_MS = 2000;
const MAX_BYTES = 256 * 1024;

function ler(arquivo) {
  try {
    if (fs.statSync(arquivo).size > MAX_BYTES) return null;
    return JSON.parse(fs.readFileSync(arquivo, 'utf8').replace(/^\ufeff/, ''));
  } catch {
    return null;
  }
}

let lembrado = null;

function idiomaAtual(dir = dirDados()) {
  const forcado = process.env.HADOUKEN_IDIOMA;
  if (forcado === PROVA || IDIOMAS.includes(forcado)) return forcado;
  if (dir === null) return 'pt';
  const agora = performance.now();
  if (lembrado?.dir === dir && agora - lembrado.em < LEMBRAR_MS) return lembrado.idioma;
  const escolha = ler(path.join(dir, 'config.json'))?.geral?.idioma;
  const sistema = IDIOMAS.includes(escolha) ? null : ler(path.join(dir, ARQ_IDIOMA))?.sistema;
  const idioma = [escolha, sistema].find((x) => IDIOMAS.includes(x)) ?? 'pt';
  lembrado = { dir, em: agora, idioma };
  return idioma;
}

const esquecerIdioma = () => { lembrado = null; };

const dicionarios = new Map();
function dicionario(area) {
  if (!dicionarios.has(area)) dicionarios.set(area, new Map(Object.entries(ler(new URL(`./idioma/en/${area}.json`, new URL('../src/idioma-textos.js', import.meta.url).href)) ?? {})));
  return dicionarios.get(area);
}

const chaveDe = (partes) => partes.reduce((texto, parte, i) => `${texto}{${i - 1}}${parte}`);
const preencher = (texto, valores) => (valores.length === 0 ? texto : texto.replace(/\{(\d+)\}/g, (inteiro, i) => (i in valores ? String(valores[i]) : inteiro)));

const textos = (area) => (molde, ...valores) => {
  const partes = typeof molde === 'string' ? [molde] : molde;
  const portugues = () => partes.reduce((texto, parte, i) => `${texto}${valores[i - 1]}${parte}`);
  const idioma = idiomaAtual();
  if (idioma === 'pt') return portugues();
  if (idioma === PROVA) return `${MARCAS[0]}${portugues()}${MARCAS[1]}`;
  const traduzido = dicionario(area).get(chaveDe(partes));
  return traduzido === undefined ? portugues() : preencher(traduzido, valores);
};
return { get ARQ_IDIOMA() { return ARQ_IDIOMA; }, get IDIOMAS() { return IDIOMAS; }, get MARCAS() { return MARCAS; }, get idiomaAtual() { return idiomaAtual; }, get esquecerIdioma() { return esquecerIdioma; }, get textos() { return textos; } };
})();
}

// --- textos-barra.js
let v_textos_barra_js;
function m_textos_barra_js() {
return v_textos_barra_js ??= (() => {
const doisDigitos = (n) => String(n).padStart(2, '0');
const DIAS = Object.freeze(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']);

const QUANDO_PT = Object.freeze({
  hoje: 'hoje', amanha: 'amanhã', ontem: 'ontem',
  dia: (d) => DIAS[d.getDay()],
  data: (d) => `${DIAS[d.getDay()]} ${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}`,
});

const PT = Object.freeze({
  modelo: 'Modelo',
  esforco: 'Esforço',
  esforcos: Object.freeze({ low: 'baixo', medium: 'médio', high: 'alto', xhigh: 'muito alto', max: 'máximo' }),
  projeto: 'Projeto',
  contexto: 'Contexto',
  ateCompactar: 'até auto-compactar',
  livre: 'livre',
  cache: 'Cache',
  vencido: 'vencido',
  regrava: 'regrava',
  venceEm: (min) => `vence em ${min} min`,
  marcas: Object.freeze({ '↑ effort high': '↑ esforço alto' }),
  guarda: Object.freeze({
    semGuarda: 'sem guarda nesta sessão',
    desligada: 'guarda desligada',
    erro: 'guarda com erro',
    semLeitura: 'guarda sem leitura',
    guarda: 'guarda',
    ilegivel: 'ilegível',
    liberadaAte: 'liberada até',
    semOrigem: 'liberação sem origem',
    despachos: (n, max, horas) => `Fable ${n}/${max} em ${horas}h`,
    semLeituraFable: 'sem leitura oficial',
    semanaFable: 'semana Fable',
    leituraDe: (idade) => `(leitura de ${idade})`,
  }),
  saude: Object.freeze({ disco: 'disco', bateria: 'bateria', leve: 'leve' }),
  quando: QUANDO_PT,
});

const MESES_EN = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

const DIAS_EN = Object.freeze(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);

const EN = Object.freeze({
  modelo: 'Model',
  esforco: 'Effort',
  esforcos: Object.freeze({ low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' }),
  projeto: 'Project',
  contexto: 'Context',
  ateCompactar: 'to auto-compact',
  livre: 'left',
  cache: 'Cache',
  vencido: 'expired',
  regrava: 'rewrites',
  venceEm: (min) => `expires in ${min} min`,
  marcas: Object.freeze({ '↑ effort high': '↑ effort high' }),
  guarda: Object.freeze({
    semGuarda: 'no guard in this session',
    desligada: 'guard off',
    erro: 'guard error',
    semLeitura: 'guard has no reading',
    guarda: 'guard',
    ilegivel: 'unreadable',
    liberadaAte: 'released until',
    semOrigem: 'release of unknown origin',
    despachos: (n, max, horas) => `Fable ${n}/${max} in ${horas}h`,
    semLeituraFable: 'no official reading',
    semanaFable: 'Fable week',
    leituraDe: (idade) => `(read ${idade} ago)`,
  }),
  saude: Object.freeze({ disco: 'disk', bateria: 'battery', leve: 'light' }),
  quando: Object.freeze({
    hoje: 'today', amanha: 'tomorrow', ontem: 'yesterday',
    dia: (d) => DIAS_EN[d.getDay()],
    data: (d) => `${DIAS_EN[d.getDay()]} ${MESES_EN[d.getMonth()]} ${d.getDate()}`,
  }),
});

const textosDaBarra = (idioma) => (idioma === 'pt' ? PT : EN);
return { get QUANDO_PT() { return QUANDO_PT; }, get textosDaBarra() { return textosDaBarra; } };
})();
}

// --- util.js
let v_util_js;
function m_util_js() {
return v_util_js ??= (() => {
const { DATA_MAX_MS, numeroFinito } = n____src_base_js;




const { idiomaAtual } = m_idioma_textos_js();
const { textosDaBarra } = m_textos_barra_js();

const SEM_VALOR = '—';
const emIngles = () => idiomaAtual() === 'en';
const quando = () => textosDaBarra(idiomaAtual()).quando;
const doisDigitos = (n) => String(n).padStart(2, '0');

function normalizarEffort(e) {
  if (typeof e === 'string' && e.length > 0) return e;
  if (e && typeof e === 'object' && typeof e.level === 'string') return e.level;
  return null;
}

const TOLERANCIA_JANELA_S = 600;

function janelaValida(j) {
  if (j === null || typeof j !== 'object' || Array.isArray(j)) return null;
  const usado = j.used_percentage;
  const reset = j.resets_at;
  if (!numeroFinito(usado) || usado < 0 || usado > 100) return null;
  if (!numeroFinito(reset) || reset <= 0 || reset >= 1e11) return null;
  return { used_percentage: usado, resets_at: reset };
}

const EFFORTS_VALIDOS = Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']);
const EFFORTS = new Set(EFFORTS_VALIDOS);

function effortValido(e) {
  try {
    const nivel = normalizarEffort(e);
    return EFFORTS.has(nivel) ? nivel : null;
  } catch {
    return null;
  }
}

function horaLocal(epochS) {
  if (!numeroFinito(epochS)) return SEM_VALOR;
  const d = new Date(epochS * 1000);
  return `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`;
}

function diaHora(epochS) {
  if (!numeroFinito(epochS)) return SEM_VALOR;
  const d = new Date(epochS * 1000);
  return `${quando().dia(d)} ${horaLocal(epochS)}`;
}

const inicioDoDia = (ms) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

function quandoLocal(epochS, agoraMs, nomes = quando()) {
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

const GRUPOS_MILHAR = /\B(?=(\d{3})+(?!\d))/g;
const agrupar = (inteiro) => inteiro.replace(GRUPOS_MILHAR, emIngles() ? ',' : ' ');

function milhar(n) {
  if (!Number.isSafeInteger(n) || n < 0) return SEM_VALOR;
  return agrupar(String(n));
}

function decimal(n, casas) {
  if (!numeroFinito(n) || n < 0 || n >= 1e21) return SEM_VALOR;
  if (!Number.isInteger(casas) || casas < 0 || casas > 100) return SEM_VALOR;
  const [int, frac] = n.toFixed(casas).split('.');
  const agrupado = agrupar(int);
  return frac === undefined ? agrupado : `${agrupado}${emIngles() ? '.' : ','}${frac}`;
}

function formatarTokens(n) {
  if (!numeroFinito(n) || n < 0) return SEM_VALOR;
  if (n < 999.5) return String(Math.round(n));
  if (n < 999_500) return `${Math.round(n / 1_000)}k`;
  if (n < 999_950_000) return `${decimal(n / 1_000_000, 1)}M`;
  return `${decimal(n / 1_000_000_000, 2)}G`;
}

const GLIFOS_BARRA = /[│↻·▰▱┃→]/gu;

function regexOu(fonte, flags, reserva) {
  try {
    return new RegExp(fonte, flags);
  } catch {
    return reserva;
  }
}

const ESCAPES = new RegExp([
  '\\x1b\\[[0-?]*[ -/]*[@-~]',
  '\\u009b[0-?]*[ -/]*[@-~]',
  '\\x1b[\\]PX^_][^\\x07\\x1b\\u009c]*(?:\\x07|\\x1b\\\\|\\u009c)',
  '[\\u0090\\u0098\\u009d\\u009e\\u009f][^\\x07\\x1b\\u009c]*(?:\\x07|\\x1b\\\\|\\u009c)',
  '\\x1b[\\s\\S]?',
].join('|'), 'gu');

const INVISIVEIS_FONTE = String.raw`[\p{C}\p{Zl}\p{Zp}|\x60]`;
const INVISIVEIS_RESERVA = /[^\u{20}-\u{7E}\u{A0}-\u{AC}\u{AE}-\u{24F}]|[|`]/gu;
const INVISIVEIS = regexOu(INVISIVEIS_FONTE, 'gu', INVISIVEIS_RESERVA);
const MARCAS_FONTE = String.raw`(\p{M}{2})\p{M}+`;
const MARCAS_RESERVA = /(?!)()/gu;
const MARCAS_EXCESSO = regexOu(MARCAS_FONTE, 'gu', MARCAS_RESERVA);
const SANEAR_MAX_PADRAO = 64;
const SANEAR_MAX_ENTRADA = 1_048_576;

function sanear(valor, max = SANEAR_MAX_PADRAO) {
  if (typeof valor !== 'string') return null;
  try {
    const limite = Number.isInteger(max) && max > 0 ? max : SANEAR_MAX_PADRAO;
    const bruto = valor.length > SANEAR_MAX_ENTRADA ? valor.slice(0, SANEAR_MAX_ENTRADA) : valor;
    const limpo = bruto.replace(ESCAPES, '').replace(INVISIVEIS, '').replace(MARCAS_EXCESSO, '$1').trim();
    const cortado = Array.from(limpo.slice(0, limite * 2)).slice(0, limite).join('').trimEnd();
    return cortado.length > 0 ? cortado : null;
  } catch {
    return null;
  }
}

const JSON_SEGURO_FONTE = String.raw`[\u{7F}-\u{9F}\p{Cf}\p{Co}\p{Cn}\p{Cs}\p{Zl}\p{Zp}]`;
const JSON_SEGURO_RESERVA = /[^\n\u{20}-\u{7E}\u{A0}-\u{AC}\u{AE}-\u{24F}]/gu;
let escaparJson = null;
const hex4 = (u) => `\\u${u.toString(16).padStart(4, '0')}`;
function jsonSeguro(valor) {
  escaparJson ??= regexOu(JSON_SEGURO_FONTE, 'gu', JSON_SEGURO_RESERVA);
  return JSON.stringify(valor, null, 2).replace(escaparJson, (c) => {
    const cp = c.codePointAt(0);
    if (cp <= 0xffff) return hex4(cp);
    const v = cp - 0x10000;
    return hex4(0xd800 + (v >> 10)) + hex4(0xdc00 + (v & 0x3ff));
  });
}

const REGRA_JSON_SEGURO = Object.freeze({ fonte: JSON_SEGURO_FONTE, flags: 'gu', reserva: JSON_SEGURO_RESERVA });

const _reservas = Object.freeze({
  INVISIVEIS: Object.freeze({ fonte: INVISIVEIS_FONTE, flags: 'gu', reserva: INVISIVEIS_RESERVA }),
  MARCAS_EXCESSO: Object.freeze({ fonte: MARCAS_FONTE, flags: 'gu', reserva: MARCAS_RESERVA }),
});
return { get lerStdin() { return n____src_base_js.lerStdin; }, get normalizarEffort() { return normalizarEffort; }, get TOLERANCIA_JANELA_S() { return TOLERANCIA_JANELA_S; }, get janelaValida() { return janelaValida; }, get EFFORTS_VALIDOS() { return EFFORTS_VALIDOS; }, get effortValido() { return effortValido; }, get horaLocal() { return horaLocal; }, get diaHora() { return diaHora; }, get quandoLocal() { return quandoLocal; }, get milhar() { return milhar; }, get decimal() { return decimal; }, get formatarTokens() { return formatarTokens; }, get GLIFOS_BARRA() { return GLIFOS_BARRA; }, get regexOu() { return regexOu; }, get sanear() { return sanear; }, get jsonSeguro() { return jsonSeguro; }, get REGRA_JSON_SEGURO() { return REGRA_JSON_SEGURO; }, get _reservas() { return _reservas; }, get numeroFinito() { return numeroFinito; } };
})();
}

// --- estado.js
let v_estado_js;
function m_estado_js() {
return v_estado_js ??= (() => {
const { default: fs } = n_node_fs;
const { default: path } = n_node_path;
const { effortValido, janelaValida, sanear, TOLERANCIA_JANELA_S } = m_util_js();
const { apagar, codigoErro, DATA_MAX_MS, dirDados, ehObjeto, esperar, idValido, instante, numeroFinito, RENOMEAR_ESPERA_MS, RENOMEAR_TENTATIVAS, renomearDeNovo, varrerTmpVelhos } = n____src_base_js;




const LIMITE_VELHO_MS = 3_600_000;
const ARQ_ESTADO = 'estado.json';
const SESSAO_MAX_MS = 24 * 3_600_000;
const MAX_SESSOES = 50;
const ATIVA_RECENTE_MS = 5 * 60_000;
const MTIME_FOLGA_MS = 5_000;
const HISTORICO_MAX = 90;
const HISTORICO_PASSO_MS = 2 * 60_000;
const HISTORICO_IDADE_MS = 3 * 3_600_000;

const VERSAO = 1;
const MAX_BYTES_PADRAO = 1_048_576;
const MAX_MODEL = 40;
const MAX_CWD = 200;
const JANELAS = ['five_hour', 'seven_day'];
const DURACAO_S = { five_hour: 5 * 3600, seven_day: 7 * 86_400 };
const COLUNA = { five_hour: 'h5', seven_day: 'd7' };
const QUEDA_TROCA = 1;

const ABRIR_LEITURA = fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0);
const PEDACO_LEITURA = 65_536;
const MEIO_TMP = /^\d+\.\d+\.\d+$/;

const noIntervalo = (n, min, max) => (numeroFinito(n) && n >= min && n <= max ? n : null);

function lerJson(arquivo, maxBytes = MAX_BYTES_PADRAO) {
  const limite = numeroFinito(maxBytes) && maxBytes >= 0 ? Math.floor(maxBytes) : MAX_BYTES_PADRAO;
  const lido = lerLimitado(arquivo, limite);
  if (!lido.ok) return lido;
  let texto = lido.bytes.toString('utf8');
  if (texto.charCodeAt(0) === 0xfeff) texto = texto.slice(1);
  try { return { ok: true, valor: JSON.parse(texto) }; } catch { return { ok: false, motivo: 'invalido' }; }
}

function lerLimitado(arquivo, limite) {
  let fd;
  try {
    fd = fs.openSync(arquivo, ABRIR_LEITURA);
  } catch (e) {
    return { ok: false, motivo: motivoSemAbrir(arquivo, limite, e) };
  }
  try {
    const info = fs.fstatSync(fd);
    if (!info.isFile()) return { ok: false, motivo: 'invalido' };
    if (info.size > limite) return { ok: false, motivo: 'grande' };
    const partes = [];
    const pedaco = Buffer.allocUnsafe(PEDACO_LEITURA);
    let total = 0;
    for (;;) {
      const n = fs.readSync(fd, pedaco, 0, pedaco.length, null);
      if (n === 0) break;
      total += n;
      if (total > limite) return { ok: false, motivo: 'grande' };
      partes.push(Buffer.from(pedaco.subarray(0, n)));
    }
    return { ok: true, bytes: Buffer.concat(partes, total) };
  } catch {
    return { ok: false, motivo: 'ausente' };
  } finally {
    try { fs.closeSync(fd); } catch { /* já fechado */ }
  }
}

function motivoSemAbrir(arquivo, limite, erro) {
  if (erro?.code === 'ENOENT' || erro?.code === 'ENOTDIR') return 'ausente';
  try {
    const info = fs.statSync(arquivo);
    if (!info.isFile()) return 'invalido';
    return info.size > limite ? 'grande' : 'ausente';
  } catch {
    return 'ausente';
  }
}

let sequenciaTmp = 0;

function gravarJsonAtomico(arquivo, valor, opcoes) {
  let compacto = false;
  try { compacto = opcoes?.compacto === true; } catch { /* opção ilegível: indentado */ }
  let texto;
  try { texto = compacto ? JSON.stringify(valor) : JSON.stringify(valor, null, 2); } catch { return { ok: false, motivo: 'serializacao' }; }
  if (typeof texto !== 'string') return { ok: false, motivo: 'serializacao' };
  let tmp = null;
  try {
    tmp = `${arquivo}.${process.pid}.${Date.now()}.${sequenciaTmp++}.tmp`;
    escreverTmp(arquivo, tmp, texto);
  } catch (e) {
    if (tmp !== null && e?.code !== 'EEXIST') apagar(tmp);
    return { ok: false, motivo: codigoErro(e, 'escrita') };
  }
  let erro;
  for (let tentativa = 1; tentativa <= RENOMEAR_TENTATIVAS; tentativa++) {
    try {
      fs.renameSync(tmp, arquivo);
      varrerTmpVelhos(path.dirname(arquivo), tmpDe(arquivo));
      return { ok: true };
    } catch (e) {
      erro = e;
      if (!renomearDeNovo(e, tentativa)) break;
      esperar(RENOMEAR_ESPERA_MS);
    }
  }
  apagar(tmp);
  return { ok: false, motivo: codigoErro(erro, 'rename') };
}

function escreverTmp(arquivo, tmp, texto) {
  try {
    fs.writeFileSync(tmp, texto, { flag: 'wx' });
  } catch (e) {
    if (e?.code !== 'ENOENT' && e?.code !== 'ENOTDIR') throw e;
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    fs.writeFileSync(tmp, texto, { flag: 'wx' });
  }
}

function tmpDe(arquivo) {
  const prefixo = `${path.basename(arquivo)}.`;
  return (nome) => nome.startsWith(prefixo) && nome.endsWith('.tmp')
    && MEIO_TMP.test(nome.slice(prefixo.length, -'.tmp'.length));
}

function estadoVazio() {
  return { versao: VERSAO, at: null, five_hour: null, seven_day: null, sessoes: Object.create(null), historico: [] };
}

const valorHistorico = (v) => (v === null ? null : numeroFinito(v) && v >= 0 && v <= 100 ? v : undefined);

function historicoValido(bruto, agoraMs) {
  if (!Array.isArray(bruto)) return [];
  const pontos = [];
  let anterior = -Infinity;
  for (const p of bruto.slice(-HISTORICO_MAX)) {
    if (!ehObjeto(p)) continue;
    const t = instante(p.at, agoraMs);
    if (t === null || agoraMs - t > HISTORICO_IDADE_MS || t - anterior < HISTORICO_PASSO_MS) continue;
    const h5 = valorHistorico(p.h5);
    const d7 = valorHistorico(p.d7);
    if (h5 === undefined || d7 === undefined || (h5 === null && d7 === null)) continue;
    pontos.push({ at: new Date(t).toISOString(), h5, d7 });
    anterior = t;
  }
  return pontos;
}

function ultimoValor(pontos, coluna) {
  for (let i = pontos.length - 1; i >= 0; i--) if (pontos[i][coluna] !== null) return pontos[i][coluna];
  return null;
}

function historicoDepois(anterior, entraram, agoraMs, agoraIso) {
  let pontos = anterior.historico.map((p) => ({ ...p }));
  for (const [k, nova] of Object.entries(entraram)) {
    const guardada = anterior[k];
    const ultimo = ultimoValor(pontos, COLUNA[k]);
    const troca = guardada === null
      || Math.abs(guardada.resets_at - nova.resets_at) > TOLERANCIA_JANELA_S
      || (ultimo !== null && nova.used_percentage < ultimo - QUEDA_TROCA);
    if (troca) for (const p of pontos) p[COLUNA[k]] = null;
  }
  pontos = pontos.filter((p) => p.h5 !== null || p.d7 !== null);
  if (Object.keys(entraram).length === 0) return pontos;
  const ultimoAt = pontos.length === 0 ? -Infinity : Date.parse(pontos[pontos.length - 1].at);
  if (agoraMs - ultimoAt >= HISTORICO_PASSO_MS) {
    pontos.push({
      at: agoraIso,
      h5: entraram.five_hour ? entraram.five_hour.used_percentage : null,
      d7: entraram.seven_day ? entraram.seven_day.used_percentage : null,
    });
  }
  return pontos.slice(-HISTORICO_MAX);
}

function janelaGuardada(j, tTopo, agoraMs) {
  const base = janelaValida(j);
  if (base === null) return null;
  const bruto = Object.hasOwn(j, 'at') ? j.at : undefined;
  if (bruto === undefined || bruto === null) return tTopo === null ? null : { ...base, at: null };
  const t = instante(bruto, agoraMs);
  return t === null ? null : { ...base, at: new Date(t).toISOString() };
}

const leituraDe = (j, tTopo) => (j.at === null ? tTopo : Date.parse(j.at));

function atDoTopo(janelas, tTopo) {
  let menor = null;
  for (const j of janelas) {
    const t = j === null ? null : leituraDe(j, tTopo);
    if (numeroFinito(t) && (menor === null || t < menor)) menor = t;
  }
  return menor === null ? null : new Date(menor).toISOString();
}

function limitesDaSessao(bruto) {
  if (!ehObjeto(bruto)) return null;
  const limites = { five_hour: janelaValida(bruto.five_hour), seven_day: janelaValida(bruto.seven_day) };
  return limites.five_hour === null && limites.seven_day === null ? null : limites;
}

function sessaoValida(bruta, agoraMs) {
  if (!ehObjeto(bruta)) return null;
  const t = instante(bruta.at, agoraMs);
  if (t === null || agoraMs - t > SESSAO_MAX_MS) return null;
  const tt = instante(bruta.trabalho, agoraMs);
  const limites = limitesDaSessao(bruta.limites);
  return {
    at: new Date(t).toISOString(),
    trabalho: tt === null ? null : new Date(tt).toISOString(),
    model: sanear(bruta.model, MAX_MODEL),
    effort: effortValido(bruta.effort),
    cwd: sanear(bruta.cwd, MAX_CWD),
    context_pct: noIntervalo(bruta.context_pct, 0, 100),
    cache_hit: noIntervalo(bruta.cache_hit, 0, 1),
    ...(limites === null ? {} : { limites }),
  };
}

function sessoesValidas(bruto, agoraMs) {
  if (!ehObjeto(bruto)) return [];
  const lista = [];
  for (const [id, s] of Object.entries(bruto)) {
    if (!idValido(id)) continue;
    const v = sessaoValida(s, agoraMs);
    if (v) lista.push([id, v]);
  }
  return lista;
}

function juntarSessoes(lista, atual) {
  const outras = lista
    .filter(([id]) => atual === null || id !== atual[0])
    .map(([id, s]) => [id, s, Date.parse(s.at)])
    .sort((a, b) => b[2] - a[2]);
  const escolhidas = atual === null ? outras.slice(0, MAX_SESSOES) : [atual, ...outras.slice(0, MAX_SESSOES - 1)];
  const sessoes = Object.create(null);
  for (const [id, s] of escolhidas) sessoes[id] = s;
  return sessoes;
}

function sessaoDaEntrada(e, agoraIso, agoraMs, anteriores, rl, lerM) {
  if (!idValido(e.session_id)) return null;
  const prev = ehObjeto(anteriores) && Object.hasOwn(anteriores, e.session_id) ? anteriores[e.session_id] : null;
  const prevT = ehObjeto(prev) ? instante(prev.trabalho ?? prev.at, agoraMs) : null;
  let trabalho = agoraIso;
  if (prevT !== null) {
    const m = lerM();
    if (m !== undefined && !escritoDepois(m, prevT, agoraMs)) trabalho = new Date(prevT).toISOString();
  }
  const apresentadas = ehObjeto(prev) && ehObjeto(prev.limites) ? prev.limites : {};
  const limites = {};
  for (const k of JANELAS) limites[k] = janelaValida(rl[k]) ?? apresentadas[k] ?? null;
  const s = sessaoValida({
    at: agoraIso,
    trabalho,
    limites,
    model: ehObjeto(e.model) ? e.model.display_name : undefined,
    effort: e.effort,
    cwd: e.cwd,
    context_pct: ehObjeto(e.context_window) ? e.context_window.used_percentage : undefined,
    cache_hit: ehObjeto(e.prompt_cache) ? e.prompt_cache.hit_ratio : undefined,
  }, agoraMs);
  return s === null ? null : [e.session_id, s];
}

function validarEstado(valor, agoraMs) {
  try {
    if (!ehObjeto(valor) || valor.versao !== VERSAO || !numeroFinito(agoraMs)) return null;
    const estado = estadoVazio();
    const tTopo = instante(valor.at, agoraMs);
    estado.five_hour = janelaGuardada(valor.five_hour, tTopo, agoraMs);
    estado.seven_day = janelaGuardada(valor.seven_day, tTopo, agoraMs);
    estado.at = atDoTopo([estado.five_hour, estado.seven_day], tTopo);
    estado.sessoes = juntarSessoes(sessoesValidas(valor.sessoes, agoraMs), null);
    estado.historico = historicoValido(valor.historico, agoraMs);
    return estado;
  } catch {
    return null;
  }
}

function mantemGuardada(guardada, nova, duracaoS, agoraMs, sessao = null) {
  if (!ehObjeto(guardada) || !numeroFinito(guardada.resets_at) || !numeroFinito(guardada.used_percentage)) return false;
  const lidaEm = typeof guardada.at === 'string' ? instante(guardada.at, agoraMs) : null;
  if (lidaEm === null || agoraMs - lidaEm > LIMITE_VELHO_MS) return false;
  const agoraS = agoraMs / 1000;
  if (guardada.resets_at <= agoraS || guardada.resets_at > agoraS + duracaoS + TOLERANCIA_JANELA_S) return false;
  if (nova.resets_at <= agoraS) return true;
  const delta = nova.resets_at - guardada.resets_at;
  if (Math.abs(delta) > TOLERANCIA_JANELA_S) return delta <= -(duracaoS - TOLERANCIA_JANELA_S);
  const menor = nova.used_percentage < guardada.used_percentage;
  const m = sessao === null ? undefined : sessao.mtime();
  if (m === undefined) return menor;
  const { apresentada } = sessao;
  const repetida = apresentada !== null && mesmaLeitura(apresentada, nova) && !escritoDepois(m, sessao.prevT, agoraMs);
  if (repetida) return true;
  if (!menor) return false;
  const viuMudar = apresentada !== null && !mesmaLeitura(apresentada, nova);
  return !(viuMudar && sessao.prevAt !== null && sessao.prevAt >= lidaEm);
}

const mesmaLeitura = (a, b) => a.used_percentage === b.used_percentage && Math.abs(a.resets_at - b.resets_at) <= TOLERANCIA_JANELA_S;

const escritoDepois = (m, deMs, agoraMs) => deMs !== null && numeroFinito(m) && m > deMs && m <= agoraMs + MTIME_FOLGA_MS;


const TRANSCRIPT_MAX = 4096;

function mtimeTranscript(bruto) {
  if (typeof bruto !== 'string' || bruto.length === 0 || bruto.length > TRANSCRIPT_MAX || bruto.includes('\0')) return undefined;
  if (!path.isAbsolute(bruto) || !bruto.toLowerCase().endsWith('.jsonl')) return undefined;
  try {
    const st = fs.lstatSync(bruto, { throwIfNoEntry: false });
    return st?.isFile() === true && numeroFinito(st.mtimeMs) ? st.mtimeMs : null;
  } catch {
    return null;
  }
}

function lerUmaVez(f) {
  let lido = false;
  let valor;
  return () => {
    if (!lido) { valor = f(); lido = true; }
    return valor;
  };
}

function contextoSessao(e, anteriores, agoraMs, lerM) {
  if (!idValido(e.session_id)) return null;
  const prev = ehObjeto(anteriores) && Object.hasOwn(anteriores, e.session_id) ? anteriores[e.session_id] : null;
  return {
    apresentadas: ehObjeto(prev) && ehObjeto(prev.limites) ? prev.limites : {},
    prevT: ehObjeto(prev) ? instante(prev.trabalho ?? prev.at, agoraMs) : null,
    prevAt: ehObjeto(prev) ? instante(prev.at, agoraMs) : null,
    mtime: lerM,
  };
}

function stdinRepetido(anterior, rl, lerMtime, agoraMs) {
  let maisVelho = null;
  for (const k of JANELAS) {
    const nova = janelaValida(rl[k]);
    if (nova === null) continue;
    const g = anterior[k];
    if (!ehObjeto(g) || typeof g.at !== 'string') return false;
    const lidaEm = instante(g.at, agoraMs);
    if (lidaEm === null) return false;
    if (nova.used_percentage !== g.used_percentage || Math.abs(nova.resets_at - g.resets_at) > TOLERANCIA_JANELA_S) return false;
    if (maisVelho === null || lidaEm < maisVelho) maisVelho = lidaEm;
  }
  if (maisVelho === null) return false;
  const m = lerMtime();
  if (m === undefined) return false;
  return m === null || m <= maisVelho;
}

function atualizarEstado(entrada, agoraMs) {
  try {
    const agoraIso = numeroFinito(agoraMs) && Math.abs(agoraMs) <= DATA_MAX_MS ? new Date(agoraMs).toISOString() : null;
    if (agoraIso === null) return { ok: false, motivo: 'agora', estado: estadoVazio() };
    const dir = dirDados();
    if (dir === null) return { ok: false, motivo: 'sem_diretorio', estado: estadoVazio() };
    const arq = path.join(dir, ARQ_ESTADO);
    const lido = lerJson(arq);
    const anterior = (lido.ok && validarEstado(lido.valor, agoraMs)) || estadoVazio();
    const e = ehObjeto(entrada) ? entrada : {};
    const rl = ehObjeto(e.rate_limits) ? e.rate_limits : {};
    const estado = estadoVazio();
    const novas = {};
    const entraram = {};
    let entrou = false;
    const lerM = lerUmaVez(() => mtimeTranscript(e.transcript_path));
    const repetido = stdinRepetido(anterior, rl, lerM, agoraMs);
    const sessao = contextoSessao(e, anterior.sessoes, agoraMs, lerM);
    for (const k of JANELAS) {
      const nova = janelaValida(rl[k]);
      const fica = nova !== null && (repetido || mantemGuardada(anterior[k], nova, DURACAO_S[k], agoraMs, sessao && { ...sessao, apresentada: sessao.apresentadas[k] ?? null }));
      if (fica) novas[k] = anterior[k];
      else novas[k] = nova === null ? null : { ...nova, at: agoraIso };
      if (nova !== null && !fica) {
        entrou = true;
        entraram[k] = nova;
      }
    }
    if (entrou) Object.assign(estado, { at: atDoTopo([novas.five_hour, novas.seven_day], null), ...novas });
    else Object.assign(estado, { at: anterior.at, five_hour: anterior.five_hour, seven_day: anterior.seven_day });
    estado.sessoes = juntarSessoes(Object.entries(anterior.sessoes), sessaoDaEntrada(e, agoraIso, agoraMs, anterior.sessoes, rl, lerM));
    estado.historico = historicoDepois(anterior, entraram, agoraMs, agoraIso);
    const r = gravarJsonAtomico(arq, estado);
    return r.ok ? { ok: true, estado } : { ok: false, motivo: r.motivo, estado };
  } catch {
    return { ok: false, motivo: 'inesperado', estado: estadoVazio() };
  }
}

function sessoesAtivas(estado, agoraMs, atual) {
  try {
    if (!numeroFinito(agoraMs)) return 0;
    const sessoes = ehObjeto(estado) && ehObjeto(estado.sessoes) ? estado.sessoes : {};
    let n = 0;
    let contouAtual = false;
    for (const [id, s] of Object.entries(sessoes)) {
      if (!idValido(id) || !ehObjeto(s)) continue;
      const t = instante(s.trabalho ?? s.at, agoraMs);
      if (t === null || agoraMs - t > ATIVA_RECENTE_MS) continue;
      n++;
      if (id === atual) contouAtual = true;
    }
    if (!contouAtual && idValido(atual)) n++;
    return Math.min(n, MAX_SESSOES);
  } catch {
    return 0;
  }
}

function limitesValidos(estado, agoraMs) {
  try {
    if (!ehObjeto(estado) || estado.versao !== VERSAO || !numeroFinito(agoraMs)) return null;
    const tTopo = instante(estado.at, agoraMs);
    const limites = {};
    for (const k of JANELAS) {
      const j = janelaGuardada(estado[k], tTopo, agoraMs);
      if (j === null || agoraMs - leituraDe(j, tTopo) > LIMITE_VELHO_MS || j.resets_at * 1000 <= agoraMs) continue;
      limites[k] = { used_percentage: j.used_percentage, resets_at: j.resets_at };
    }
    return limites.five_hour || limites.seven_day ? limites : null;
  } catch {
    return null;
  }
}

const LEITURA_PISO_MAX_MS = 24 * 3_600_000;

function leiturasComPiso(estado, agoraMs) {
  const vazio = { five_hour: null, seven_day: null };
  try {
    if (!ehObjeto(estado) || estado.versao !== VERSAO || !numeroFinito(agoraMs)) return vazio;
    const tTopo = instante(estado.at, agoraMs);
    const r = { five_hour: null, seven_day: null };
    for (const k of JANELAS) {
      const j = janelaGuardada(estado[k], tTopo, agoraMs);
      if (j === null) continue;
      const lidaEm = leituraDe(j, tTopo);
      if (!numeroFinito(lidaEm) || j.resets_at * 1000 <= agoraMs) continue;
      const idadeMs = Math.max(0, agoraMs - lidaEm);
      if (idadeMs > LEITURA_PISO_MAX_MS) continue;
      r[k] = { used_percentage: j.used_percentage, resets_at: j.resets_at, idadeMs, fresca: idadeMs <= LIMITE_VELHO_MS };
    }
    return r;
  } catch {
    return vazio;
  }
}

function ultimaLeitura(estado, agoraMs) {
  try {
    if (!ehObjeto(estado) || estado.versao !== VERSAO || !numeroFinito(agoraMs)) return null;
    const tTopo = instante(estado.at, agoraMs);
    const r = { desdeMs: null, five_hour: null, seven_day: null };
    for (const k of JANELAS) {
      const j = janelaGuardada(estado[k], tTopo, agoraMs);
      if (j === null) continue;
      const lidaEm = leituraDe(j, tTopo);
      if (!numeroFinito(lidaEm)) continue;
      r[k] = { used_percentage: j.used_percentage, resets_at: j.resets_at };
      if (r.desdeMs === null || lidaEm > r.desdeMs) r.desdeMs = lidaEm;
    }
    return r.desdeMs === null ? null : r;
  } catch {
    return null;
  }
}
return { get dirDados() { return n____src_base_js.dirDados; }, get idValido() { return n____src_base_js.idValido; }, get instante() { return n____src_base_js.instante; }, get LIMITE_VELHO_MS() { return LIMITE_VELHO_MS; }, get ARQ_ESTADO() { return ARQ_ESTADO; }, get SESSAO_MAX_MS() { return SESSAO_MAX_MS; }, get MAX_SESSOES() { return MAX_SESSOES; }, get ATIVA_RECENTE_MS() { return ATIVA_RECENTE_MS; }, get HISTORICO_MAX() { return HISTORICO_MAX; }, get HISTORICO_PASSO_MS() { return HISTORICO_PASSO_MS; }, get HISTORICO_IDADE_MS() { return HISTORICO_IDADE_MS; }, get lerJson() { return lerJson; }, get lerLimitado() { return lerLimitado; }, get gravarJsonAtomico() { return gravarJsonAtomico; }, get validarEstado() { return validarEstado; }, get atualizarEstado() { return atualizarEstado; }, get sessoesAtivas() { return sessoesAtivas; }, get limitesValidos() { return limitesValidos; }, get LEITURA_PISO_MAX_MS() { return LEITURA_PISO_MAX_MS; }, get leiturasComPiso() { return leiturasComPiso; }, get ultimaLeitura() { return ultimaLeitura; } };
})();
}

// --- config/trava.js
let v_config_trava_js;
function m_config_trava_js() {
return v_config_trava_js ??= (() => {
const { default: crypto } = n_node_crypto;
const { default: fs } = n_node_fs;
const { default: path } = n_node_path;
const { ehObjeto } = n____src_base_js;
const { gravarJsonAtomico, lerJson } = m_estado_js();


const ARQ_CONFIG = 'config.json';
const CONFIG_MAX_BYTES = 64 * 1024;
const BACKUPS = 3;
const BACKUP = /^config\.json\.bak-\d{8}T\d{9}$/;

function versaoConfig(dir) {
  try {
    if (typeof dir !== 'string') return 'ausente';
    const arquivo = path.join(dir, ARQ_CONFIG);
    const lido = lerJson(arquivo, CONFIG_MAX_BYTES);
    if (!lido.ok) {
      let existe = true;
      try { fs.lstatSync(arquivo); } catch (e) { existe = !(e?.code === 'ENOENT' || e?.code === 'ENOTDIR'); }
      return existe ? 'ilegivel' : 'ausente';
    }
    return crypto.createHash('sha256').update(fs.readFileSync(arquivo)).digest('hex').slice(0, 16);
  } catch {
    return 'ilegivel';
  }
}

const ARQ_TRAVA_CONFIG = 'config.json.lock';
const TRAVA_CONFIG_VENCIDA_MS = 10_000;
function pegarTravaConfig(dir, agoraMs) {
  const arquivo = path.join(dir, ARQ_TRAVA_CONFIG);
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    try {
      fs.closeSync(fs.openSync(arquivo, 'wx'));
      return () => fs.rmSync(arquivo, { force: true });
    } catch (e) {
      if (e?.code === 'ENOENT' || e?.code === 'ENOTDIR') {
        try {
          fs.mkdirSync(dir, { recursive: true });
          fs.closeSync(fs.openSync(arquivo, 'wx'));
          return () => fs.rmSync(arquivo, { force: true });
        } catch { return null; }
      }
      if (e?.code !== 'EEXIST' || tentativa > 0) return null;
      try {
        const info = fs.lstatSync(arquivo);
        if (!info.isFile() || Math.abs(agoraMs - info.mtimeMs) <= TRAVA_CONFIG_VENCIDA_MS) return null;
        fs.rmSync(arquivo, { force: true });
      } catch {
        return null;
      }
    }
  }
  return null;
}

const carimbo = (ms) => new Date(ms).toISOString().replace(/[-:.Z]/g, '');

function guardarBackupConfig(dir, agoraMs) {
  const arquivo = path.join(dir, ARQ_CONFIG);
  for (let i = 0; i < 1000; i++) {
    try {
      fs.copyFileSync(arquivo, path.join(dir, `${ARQ_CONFIG}.bak-${carimbo(agoraMs + i)}`), fs.constants.COPYFILE_EXCL);
      break;
    } catch (e) {
      if (e?.code !== 'EEXIST') throw e;
    }
  }
  const nomes = fs.readdirSync(dir).filter((n) => BACKUP.test(n) && fs.lstatSync(path.join(dir, n)).isFile()).sort();
  for (const n of nomes.slice(0, -BACKUPS)) fs.rmSync(path.join(dir, n), { force: true });
}

function lerAtual(dir) {
  const arquivo = path.join(dir, ARQ_CONFIG);
  const lido = lerJson(arquivo, CONFIG_MAX_BYTES);
  if (lido.ok) return ehObjeto(lido.valor) ? { json: lido.valor, existe: true } : { motivo: 'formato' };
  if (lido.motivo === 'ausente' && !fs.existsSync(arquivo)) return { json: {}, existe: false };
  return { motivo: 'ilegivel' };
}

function gravarConfigTravado(dir, opcoes, transformar) {
  try {
    if (typeof dir !== 'string' || dir === '' || !ehObjeto(opcoes) || !Number.isFinite(opcoes.agoraMs) || typeof transformar !== 'function') {
      return { ok: false, motivo: 'erro' };
    }
    const soltar = pegarTravaConfig(dir, opcoes.agoraMs);
    if (soltar === null) return { ok: false, motivo: 'mudou' };
    try {
      const atual = lerAtual(dir);
      if (atual.motivo !== undefined) return { ok: false, motivo: atual.motivo };
      if (typeof opcoes.versao === 'string' && opcoes.versao !== versaoConfig(dir)) return { ok: false, motivo: 'mudou' };
      const novo = transformar(JSON.parse(JSON.stringify(atual.json)));
      if (novo === null) return { ok: true, versao: versaoConfig(dir), semEfeito: true };
      if (typeof novo === 'string') return { ok: false, motivo: novo };
      if (!ehObjeto(novo)) return { ok: false, motivo: 'erro' };
      if (!gravarJsonAtomico(path.join(dir, ARQ_CONFIG), novo).ok) return { ok: false, motivo: 'erro' };
      return { ok: true, versao: versaoConfig(dir) };
    } finally {
      soltar();
    }
  } catch {
    return { ok: false, motivo: 'erro' };
  }
}
return { get ARQ_CONFIG() { return ARQ_CONFIG; }, get CONFIG_MAX_BYTES() { return CONFIG_MAX_BYTES; }, get versaoConfig() { return versaoConfig; }, get pegarTravaConfig() { return pegarTravaConfig; }, get guardarBackupConfig() { return guardarBackupConfig; }, get gravarConfigTravado() { return gravarConfigTravado; } };
})();
}

// --- janela.js
let v_janela_js;
function m_janela_js() {
return v_janela_js ??= (() => {
const { default: path } = n_node_path;
const { ehObjeto, numeroFinito } = n____src_base_js;
const { lerJson } = m_estado_js();
const { isDeepStrictEqual } = n_node_util;
const { gravarConfigTravado } = m_config_trava_js();
const { textos } = m_idioma_textos_js();


const T = textos('guarda');

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const DIAS_EN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const NOME_DIA = [() => T('dom'), () => T('seg'), () => T('ter'), () => T('qua'), () => T('qui'), () => T('sex'), () => T('sab')];

const ARQ_CONFIG = 'config.json';
const CONFIG_MAX_BYTES = 64 * 1024;
const MINUTO_MS = 60_000;
const DIAS_MAX = 400;
const DIAS_MAX_SOMA = 3660;

const HORA = /^([01]\d|2[0-3]):([0-5]\d)$/;
const invalida = () => Object.freeze({ janela: null, aviso: T('janela inválida; usando 168 h') });
const SEM_JANELA = Object.freeze({ janela: null, aviso: null });


function minutoDoDia(texto) {
  const m = typeof texto === 'string' ? HORA.exec(texto) : null;
  return m === null ? null : Number(m[1]) * 60 + Number(m[2]);
}

function numeroDoDia(nome) {
  if (typeof nome !== 'string') return null;
  const n = nome.trim().toLowerCase().replace('á', 'a');
  const i = DIAS.indexOf(n);
  return i === -1 ? null : i;
}

function validarJanela(valor) {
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

function lerJanela(dir) {
  try {
    if (typeof dir !== 'string' || dir === '') return SEM_JANELA;
    const lido = lerJson(path.join(dir, ARQ_CONFIG), CONFIG_MAX_BYTES);
    if (!lido.ok || !ehObjeto(lido.valor)) return SEM_JANELA;
    return validarJanela(Object.hasOwn(lido.valor, 'janela') ? lido.valor.janela : undefined);
  } catch {
    return SEM_JANELA;
  }
}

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

function intervaloDoDia(janela, ano, mes, dia) {
  const dow = new Date(ano, mes, dia).getDay();
  if (!janela.dias.includes(dow)) return null;
  return [instanteLocal(ano, mes, dia, janela.inicioMin), instanteLocal(ano, mes, dia, janela.fimMin)];
}

function minutosUteis(janela, t1Ms, t2Ms) {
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

function avancarUteis(janela, t0Ms, minutos) {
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


const erroArgs = () => Object.freeze({
  acao: 'erro', msg: T('janela inválida. Uso: /hadouken:config janela [seg-sex 9-21 | seg,qua,sex 08:30-18:00 | off]'),
});
const ARGS_MAX = 128;
const HORA_ARG = /^(\d{1,2})(?::(\d{2}))?$/;
const par = (n) => String(n).padStart(2, '0');

function normalizarHora(texto) {
  const m = HORA_ARG.exec(texto);
  return m === null ? null : `${par(Number(m[1]))}:${m[2] ?? '00'}`;
}

const diaDigitado = (nome) => (DIAS_EN.includes(nome) ? DIAS_EN.indexOf(nome) : numeroDoDia(nome));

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

function lerArgsJanela(texto) {
  try {
    if (texto === undefined || texto === null || texto === '') return { acao: 'mostrar' };
    if (typeof texto !== 'string' || texto.length > ARGS_MAX) return erroArgs();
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

function descreverJanela(janela) {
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

function gravarJanela(dir, valor, opcoes) {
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
return { get DIAS() { return DIAS; }, get validarJanela() { return validarJanela; }, get lerJanela() { return lerJanela; }, get minutosUteis() { return minutosUteis; }, get avancarUteis() { return avancarUteis; }, get lerArgsJanela() { return lerArgsJanela; }, get descreverJanela() { return descreverJanela; }, get gravarJanela() { return gravarJanela; } };
})();
}

// --- previsao.js
let v_previsao_js;
function m_previsao_js() {
return v_previsao_js ??= (() => {
const { numeroFinito } = n____src_base_js;
const { avancarUteis, minutosUteis } = m_janela_js();


const JANELA_5H_MS = 20 * 60_000;
const JANELA_7D_MS = 3 * 3_600_000;
const PONTOS_MIN = 3;
const COBERTURA_MIN_MS = 6 * 60_000;
const REGRAS_JANELA = Object.freeze({
  five_hour: Object.freeze({ pontosMin: PONTOS_MIN, coberturaMinMs: COBERTURA_MIN_MS }),
  seven_day: Object.freeze({ pontosMin: 10, coberturaMinMs: 2 * 3_600_000 }),
});
const MINUTO_MS = 60_000;
const SUBIDA_FORA_MS = 2 * 3_600_000;
const PESO_PERFIL_MAX = 0.5;
const FUTURO_MS = 5 * 60_000;
const ALCANCE = Object.freeze({
  five_hour: ['h5', JANELA_5H_MS, REGRAS_JANELA.five_hour],
  seven_day: ['d7', JANELA_7D_MS, REGRAS_JANELA.seven_day],
});

function regrasValidas(regras) {
  try {
    const { pontosMin, coberturaMinMs } = regras ?? {};
    if (Number.isInteger(pontosMin) && pontosMin >= 2 && numeroFinito(coberturaMinMs) && coberturaMinMs > 0) {
      return { pontosMin, coberturaMinMs };
    }
  } catch { /* getter hostil: padrão */ }
  return REGRAS_JANELA.five_hour;
}

function inclinacao(pontos, regras = REGRAS_JANELA.five_hour) {
  try {
    const { pontosMin, coberturaMinMs } = regrasValidas(regras);
    if (!Array.isArray(pontos) || pontos.length < pontosMin) return null;
    let somaT = 0;
    let somaP = 0;
    let menor = Infinity;
    let maior = -Infinity;
    for (const ponto of pontos) {
      if (!Array.isArray(ponto)) return null;
      const [t, p] = ponto;
      if (!numeroFinito(t) || !numeroFinito(p)) return null;
      somaT += t;
      somaP += p;
      if (t < menor) menor = t;
      if (t > maior) maior = t;
    }
    if (!(maior - menor >= coberturaMinMs)) return null;
    const mediaT = somaT / pontos.length;
    const mediaP = somaP / pontos.length;
    let sxy = 0;
    let sxx = 0;
    for (const [t, p] of pontos) {
      const x = (t - mediaT) / MINUTO_MS;
      sxy += x * (p - mediaP);
      sxx += x * x;
    }
    const b = sxy / sxx;
    return numeroFinito(b) ? b : null;
  } catch {
    return null;
  }
}

function pontosDaColuna(historico, coluna, alcance, agoraMs) {
  const pontos = [];
  for (const p of historico) {
    if (p === null || typeof p !== 'object') continue;
    const t = typeof p.at === 'string' ? Date.parse(p.at) : Number.NaN;
    const v = p[coluna];
    if (!numeroFinito(t) || t < agoraMs - alcance || t > agoraMs + FUTURO_MS) continue;
    if (!numeroFinito(v) || v < 0 || v > 100) continue;
    pontos.push([t, v]);
  }
  return pontos;
}

function ritmoMisturado(b, perfil, coluna, agoraMs, trabalho = null) {
  try {
    if (!numeroFinito(b) || b <= 0 || perfil === null || typeof perfil !== 'object') return b;
    const { peso } = perfil;
    if (!numeroFinito(peso) || peso <= 0 || peso > PESO_PERFIL_MAX) return b;
    const serie = perfil[coluna];
    if (!Array.isArray(serie) || serie.length !== 24 || !numeroFinito(agoraMs)) return b;
    if (trabalho !== null && trabalho !== undefined && !(minutosUteis(trabalho, agoraMs, agoraMs + MINUTO_MS) > 0)) return b;
    const tipico = serie[new Date(agoraMs).getHours()];
    if (!numeroFinito(tipico) || tipico <= 0) return b;
    const r = (1 - peso) * b + peso * tipico;
    return numeroFinito(r) ? r : b;
  } catch {
    return b;
  }
}

function inclinacaoPorMinutoUtil(pontos, regras, trabalho, agoraMs) {
  const b = inclinacao(pontos, regras);
  if (trabalho === null || trabalho === undefined || b === null) return b;
  const inicioMs = Math.min(...pontos.map((p) => p[0]));
  const uteis = minutosUteis(trabalho, inicioMs, agoraMs);
  if (!(uteis >= regras.coberturaMinMs / MINUTO_MS)) return null;
  return b * ((agoraMs - inicioMs) / MINUTO_MS / uteis);
}

function trabalhoDaProjecao(opcoes) {
  let trabalho = null;
  try {
    const { historico, agoraMs } = opcoes ?? {};
    trabalho = opcoes?.trabalho ?? null;
    if (trabalho === null || trabalho === undefined) return null;
    if (!Array.isArray(historico) || !numeroFinito(agoraMs)) return trabalho;
    if (minutosUteis(trabalho, agoraMs, agoraMs + MINUTO_MS) > 0) return trabalho;
    const pontos = pontosDaColuna(historico, 'd7', SUBIDA_FORA_MS, agoraMs).sort((a, b) => a[0] - b[0]);
    if (pontos.length >= 2 && pontos[pontos.length - 1][1] > pontos[0][1]) return null;
    return trabalho;
  } catch {
    return trabalho;
  }
}

function preverJanela(historico, coluna, alcance, regras, janela, agoraMs, perfil = null, trabalho = null, janelaMistura = null) {
  if (janela === null || typeof janela !== 'object') return null;
  const usado = janela.used_percentage;
  const resetS = janela.resets_at;
  if (!numeroFinito(usado) || usado < 0 || usado >= 100 || !numeroFinito(resetS)) return null;
  const resetMs = resetS * 1000;
  if (!numeroFinito(resetMs) || resetMs <= agoraMs) return null;
  let b = inclinacaoPorMinutoUtil(pontosDaColuna(historico, coluna, alcance, agoraMs), regras, trabalho, agoraMs);
  b = ritmoMisturado(b, perfil, coluna, agoraMs, janelaMistura);
  if (b === null || b <= 0) return null;
  const faltaMin = (100 - usado) / b;
  const quando = Math.round(trabalho === null ? agoraMs + faltaMin * MINUTO_MS : avancarUteis(trabalho, agoraMs, faltaMin));
  return numeroFinito(quando) && quando > agoraMs && quando < resetMs ? quando : null;
}

function preverEstouro(opcoes) {
  const previsao = { five_hour: null, seven_day: null };
  try {
    const { historico, limites, agoraMs, perfil = null, trabalho = null } = opcoes ?? {};
    if (!Array.isArray(historico) || !numeroFinito(agoraMs) || limites === null || typeof limites !== 'object') return previsao;
    const trabalho7d = trabalhoDaProjecao({ historico, agoraMs, trabalho });
    for (const [k, [coluna, alcance, regras]] of Object.entries(ALCANCE)) {
      previsao[k] = preverJanela(historico, coluna, alcance, regras, limites[k], agoraMs, perfil, k === 'seven_day' ? trabalho7d : null, k === 'seven_day' ? trabalho : null);
    }
    return previsao;
  } catch {
    return { five_hour: null, seven_day: null };
  }
}

function ritmo7dPorHora(opcoes) {
  try {
    const { historico, agoraMs, trabalho = null } = opcoes ?? {};
    if (!Array.isArray(historico) || !numeroFinito(agoraMs)) return null;
    const [coluna, alcance, regras] = ALCANCE.seven_day;
    const b = inclinacaoPorMinutoUtil(pontosDaColuna(historico, coluna, alcance, agoraMs), regras, trabalhoDaProjecao({ historico, agoraMs, trabalho }), agoraMs);
    return b === null ? null : Math.max(0, b * 60);
  } catch {
    return null;
  }
}
return { get JANELA_5H_MS() { return JANELA_5H_MS; }, get JANELA_7D_MS() { return JANELA_7D_MS; }, get PONTOS_MIN() { return PONTOS_MIN; }, get COBERTURA_MIN_MS() { return COBERTURA_MIN_MS; }, get REGRAS_JANELA() { return REGRAS_JANELA; }, get inclinacao() { return inclinacao; }, get ritmoMisturado() { return ritmoMisturado; }, get trabalhoDaProjecao() { return trabalhoDaProjecao; }, get preverEstouro() { return preverEstouro; }, get ritmo7dPorHora() { return ritmo7dPorHora; } };
})();
}

// --- uso/ler-uso.js
let v_uso_ler_uso_js;
function m_uso_ler_uso_js() {
return v_uso_ler_uso_js ??= (() => {
const { default: path } = n_node_path;
const { DATA_MAX_MS, ehObjeto, instante, numeroFinito } = n____src_base_js;
const { lerJson } = m_estado_js();


const ARQ_USO = 'uso-oficial.json';
const BLOQUEIO_CUSTO_MS = 24 * 3_600_000;

const VERSAO = 1;
const MAX_USO_BYTES = 16 * 1024;
const FOLGA_RELOGIO_MS = 5 * 60_000;
const MAX_ISO = 64;

const MOTIVOS_RODAR = new Set(['sem-claude', 'tempo', 'saida', 'custo', 'formato', 'erro']);
const MOTIVOS_GRAVADOS = new Set(['ok', ...MOTIVOS_RODAR]);

const naFaixaDoDate = (ms) => numeroFinito(ms) && Math.abs(ms) <= DATA_MAX_MS;

function janelaGravada(j) {
  if (!ehObjeto(j) || !Object.hasOwn(j, 'resetsAtMs')) return null;
  const pct = j.pct;
  const resetsAtMs = j.resetsAtMs;
  if (!numeroFinito(pct) || pct < 0 || pct > 100) return null;
  if (resetsAtMs !== null && !(naFaixaDoDate(resetsAtMs) && resetsAtMs > 0)) return null;
  return { pct, resetsAtMs };
}

function estadoGravado(e, agoraMs) {
  if (!ehObjeto(e)) return null;
  const motivo = e.motivo;
  const em = instante(e.em, agoraMs);
  if (!MOTIVOS_GRAVADOS.has(motivo) || em === null) return null;
  return { motivo, em: new Date(em).toISOString() };
}

function bloqueioGravado(b, agoraMs) {
  if (!ehObjeto(b) || b.motivo !== 'custo' || typeof b.ate !== 'string' || b.ate.length > MAX_ISO) return null;
  const ate = Date.parse(b.ate);
  if (!naFaixaDoDate(ate) || ate > agoraMs + BLOQUEIO_CUSTO_MS + FOLGA_RELOGIO_MS) return null;
  return { motivo: 'custo', ate: new Date(ate).toISOString() };
}

function lerUso(dir, agoraMs) {
  try {
    if (typeof dir !== 'string' || dir === '' || !naFaixaDoDate(agoraMs)) return null;
    const lido = lerJson(path.join(dir, ARQ_USO), MAX_USO_BYTES);
    if (!lido.ok || !ehObjeto(lido.valor) || lido.valor.versao !== VERSAO) return null;
    const v = lido.valor;
    const lidoMs = instante(v.lidoEm, agoraMs);
    const comLeitura = lidoMs !== null;
    const modelos = {};
    const fable = comLeitura && ehObjeto(v.modelos) ? janelaGravada(v.modelos.fable) : null;
    if (fable !== null) modelos.fable = fable;
    return {
      versao: VERSAO,
      lidoEm: comLeitura ? new Date(lidoMs).toISOString() : null,
      sessao: comLeitura ? janelaGravada(v.sessao) : null,
      semana: comLeitura ? janelaGravada(v.semana) : null,
      modelos,
      estado: estadoGravado(v.estado, agoraMs),
      bloqueado: bloqueioGravado(v.bloqueado, agoraMs),
    };
  } catch {
    return null;
  }
}
return { get ARQ_USO() { return ARQ_USO; }, get BLOQUEIO_CUSTO_MS() { return BLOQUEIO_CUSTO_MS; }, get VERSAO() { return VERSAO; }, get MOTIVOS_RODAR() { return MOTIVOS_RODAR; }, get naFaixaDoDate() { return naFaixaDoDate; }, get janelaGravada() { return janelaGravada; }, get lerUso() { return lerUso; } };
})();
}

// --- guarda/arquivo.js
let v_guarda_arquivo_js;
function m_guarda_arquivo_js() {
return v_guarda_arquivo_js ??= (() => {
const { default: fs } = n_node_fs;
const { lerJson, lerLimitado } = m_estado_js();

function lerSemLink(arquivo, maxBytes) {
  try {
    const info = fs.lstatSync(arquivo, { throwIfNoEntry: false });
    if (!info) return { ok: false, motivo: 'ausente' };
    if (!info.isFile()) return { ok: false, motivo: 'invalido' };
    if (info.size > maxBytes) return { ok: false, motivo: 'grande' };
    const lido = lerJson(arquivo, maxBytes);
    return !lido.ok && lido.motivo === 'ausente' ? { ok: false, motivo: 'invalido' } : lido;
  } catch {
    return { ok: false, motivo: 'invalido' };
  }
}

function lerTextoSemLink(arquivo, maxBytes) {
  try {
    const info = fs.lstatSync(arquivo, { throwIfNoEntry: false });
    if (!info) return { ok: false, motivo: 'ausente' };
    if (!info.isFile()) return { ok: false, motivo: 'invalido' };
    if (info.size > maxBytes) return { ok: false, motivo: 'grande' };
    const lido = lerLimitado(arquivo, maxBytes);
    if (!lido.ok) return { ok: false, motivo: lido.motivo === 'grande' ? 'grande' : 'invalido' };
    return { ok: true, texto: lido.bytes.toString('utf8') };
  } catch {
    return { ok: false, motivo: 'invalido' };
  }
}
return { get lerSemLink() { return lerSemLink; }, get lerTextoSemLink() { return lerTextoSemLink; } };
})();
}

// --- aprendizado/arquivos.js
let v_aprendizado_arquivos_js;
function m_aprendizado_arquivos_js() {
return v_aprendizado_arquivos_js ??= (() => {
const { default: fs } = n_node_fs;
const { default: path } = n_node_path;
const { numeroFinito } = n____src_base_js;


const DIR_OTEL = 'otel';
const ARQ = Object.freeze({
  aprendizado: 'aprendizado.json', ajustes: 'ajustes.json', sugestoes: 'sugestoes.json',
  cursor: 'aprendizado-cursor.json', eventos: 'aprendizado-eventos.json', trava: 'aprendizado.lock',
});
const ARQ_OTEL = Object.freeze({
  bin: 'bin', ligado: 'ligado.json', pid: 'coletor.pid', log: 'coletor.log', config: 'config.yaml', subindo: 'subindo.lock', instalado: 'instalado.json',
  encerradas: 'encerradas',
});
const TETO = Object.freeze({
  aprendizado: 256 * 1024, ajustes: 64 * 1024, sugestoes: 16 * 1024, cursor: 4 * 1024, eventos: 16 * 1024,
  ligado: 4 * 1024, instalado: 4 * 1024, pid: 1024,
});

const ITENS = Object.freeze({
  'painel.intervaloS': Object.freeze({ padrao: 30, min: 30, max: 300, tipo: 'conforto' }),
  'painel.amarelo': Object.freeze({ padrao: 75, min: 60, max: 85, tipo: 'conforto' }),
  'painel.vermelho': Object.freeze({ padrao: 90, min: 85, max: 95, tipo: 'conforto' }),
  'previsao.pesoPerfil': Object.freeze({ padrao: 0, min: 0, max: 0.5, tipo: 'conforto', decimal: true }),
  'guarda.fableTetoPct': Object.freeze({ padrao: null, min: 70, max: 100, tipo: 'guarda', campo: 'fableTetoPct', janela: 'fable' }),
  'guarda.teto7d': Object.freeze({ padrao: null, min: 70, max: 100, tipo: 'guarda', campo: 'teto7d', janela: 'd7' }),
});

function caminhos(dir) {
  const otel = path.join(dir, DIR_OTEL);
  const bin = path.join(otel, ARQ_OTEL.bin);
  return {
    otel,
    bin,
    ligado: path.join(otel, ARQ_OTEL.ligado),
    pid: path.join(otel, ARQ_OTEL.pid),
    log: path.join(otel, ARQ_OTEL.log),
    config: path.join(otel, ARQ_OTEL.config),
    subindo: path.join(otel, ARQ_OTEL.subindo),
    encerradas: path.join(otel, ARQ_OTEL.encerradas),
    instalado: path.join(bin, ARQ_OTEL.instalado),
    aprendizado: path.join(dir, ARQ.aprendizado),
    ajustes: path.join(dir, ARQ.ajustes),
    sugestoes: path.join(dir, ARQ.sugestoes),
    cursor: path.join(dir, ARQ.cursor),
    eventos: path.join(dir, ARQ.eventos),
    trava: path.join(dir, ARQ.trava),
  };
}

function valorDoItem(item, v) {
  if (typeof item !== 'string' || !Object.hasOwn(ITENS, item)) return undefined;
  const d = ITENS[item];
  if (v === null) return d.padrao === null ? null : undefined;
  if (!numeroFinito(v) || v < d.min || v > d.max) return undefined;
  if (d.decimal) return Math.abs(Math.round(v * 10) - v * 10) < 1e-9 ? v : undefined;
  return Number.isInteger(v) ? v : undefined;
}

const SUBIR_AGENTE = Object.freeze({
  'hadouken:mecanico': Object.freeze({ de: 'haiku', para: 'sonnet', substituto: 'hadouken:implementador', uso: 'tarefas mecânicas' }),
  'hadouken:busca': Object.freeze({ de: 'haiku', para: 'sonnet', substituto: 'hadouken:implementador', uso: 'buscas' }),
});

function chaveSugestao(s) {
  if (s.tipo === 'afrouxar') return `afrouxar:${s.item}`;
  if (s.tipo === 'subir-agente') return `subir-agente:${s.agente}`;
  return `modelo:${s.origem}|${s.de.modelo}|${s.de.effort}|${s.para.modelo}|${s.para.effort}`;
}

function ligadoExiste(dir) {
  try {
    if (typeof dir !== 'string') return false;
    const info = fs.lstatSync(path.join(dir, DIR_OTEL, ARQ_OTEL.ligado), { throwIfNoEntry: false });
    return Boolean(info) && info.isFile() && info.size <= TETO.ligado;
  } catch {
    return false;
  }
}
return { get DIR_OTEL() { return DIR_OTEL; }, get ARQ() { return ARQ; }, get ARQ_OTEL() { return ARQ_OTEL; }, get TETO() { return TETO; }, get ITENS() { return ITENS; }, get caminhos() { return caminhos; }, get valorDoItem() { return valorDoItem; }, get SUBIR_AGENTE() { return SUBIR_AGENTE; }, get chaveSugestao() { return chaveSugestao; }, get ligadoExiste() { return ligadoExiste; } };
})();
}

// --- guarda/aperto.js
let v_guarda_aperto_js;
function m_guarda_aperto_js() {
return v_guarda_aperto_js ??= (() => {
const { lerSemLink } = m_guarda_arquivo_js();
const { TETO, caminhos, ligadoExiste, valorDoItem } = m_aprendizado_arquivos_js();


const ITEM_DO_CAMPO = Object.freeze({ fableTetoPct: 'guarda.fableTetoPct', teto7d: 'guarda.teto7d' });
const nenhum = () => ({ fableTetoPct: null, teto7d: null });

function lerAperto(dir) {
  try {
    if (!ligadoExiste(dir)) return nenhum();
    const l = lerSemLink(caminhos(dir).ajustes, TETO.ajustes);
    const vig = l.ok && l.valor !== null && typeof l.valor === 'object' && l.valor.v === 1 ? l.valor.vigentes : null;
    if (vig === null || typeof vig !== 'object' || Array.isArray(vig)) return nenhum();
    const r = nenhum();
    for (const [campo, item] of Object.entries(ITEM_DO_CAMPO)) {
      if (!Object.hasOwn(vig, item)) continue;
      const v = valorDoItem(item, vig[item]);
      if (Number.isInteger(v)) r[campo] = v;
    }
    return r;
  } catch {
    return nenhum();
  }
}

function aplicarAperto(config, aperto) {
  const c = { ...config };
  for (const [campo, item] of Object.entries(ITEM_DO_CAMPO)) {
    const v = valorDoItem(item, aperto?.[campo]);
    if (Number.isInteger(v) && Number.isFinite(c[campo]) && v < c[campo]) c[campo] = v;
  }
  return c;
}
return { get lerAperto() { return lerAperto; }, get aplicarAperto() { return aplicarAperto; } };
})();
}

// --- guarda/config.js
let v_guarda_config_js;
function m_guarda_config_js() {
return v_guarda_config_js ??= (() => {
const { default: fs } = n_node_fs;
const { default: path } = n_node_path;
const { lerJson } = m_estado_js();
const { lerAperto, aplicarAperto } = m_guarda_aperto_js();
const { ehObjeto, esperar } = n____src_base_js;
const { gravarConfigTravado } = m_config_trava_js();
const { textos } = m_idioma_textos_js();


const T = textos('guarda');

const ARQ_CONFIG = 'config.json';
const CONFIG_MAX_BYTES = 64 * 1024;

const LIBERACAO_TETO_H = 24;

const PADRAO_GUARDA = Object.freeze({
  ligada: true, interromper: false, perguntar: true, teto5h: 90, horizonte5hMin: 90, margemReset5hMin: 15, teto7d: 85, horizonte7dH: 24,
  fableDespachosMax: 4, fableDespachosHoras: 5, liberacaoPadraoH: 2, liberacaoMaxH: LIBERACAO_TETO_H, liberacaoTetoPontos7d: 10,
  fableTetoPct: 90,
});

const CAMPOS = Object.freeze([
  ['teto5h', ['teto5h'], 'teto5h', 50, 100],
  ['horizonte5hMin', ['horizonte5hMin'], 'horizonte5hMin', 10, 300],
  ['margemReset5hMin', ['margemReset5hMin'], 'margemReset5hMin', 0, 60],
  ['teto7d', ['teto7d'], 'teto7d', 50, 100],
  ['horizonte7dH', ['horizonte7dH'], 'horizonte7dH', 1, 72],
  ['fableDespachosMax', ['fableDespachos', 'max'], 'fableDespachos.max', 0, 50],
  ['fableDespachosHoras', ['fableDespachos', 'horas'], 'fableDespachos.horas', 1, 24],
  ['liberacaoPadraoH', ['liberacao', 'padraoH'], 'liberacao.padraoH', 1, LIBERACAO_TETO_H],
  ['liberacaoMaxH', ['liberacao', 'maxH'], 'liberacao.maxH', 1, LIBERACAO_TETO_H],
  ['liberacaoTetoPontos7d', ['liberacao', 'tetoPontos7d'], 'liberacao.tetoPontos7d', 1, 50],
  ['fableTetoPct', ['fable', 'tetoPct'], 'fable.tetoPct', 50, 100],
]);

const proprio = (o, k) => (ehObjeto(o) && Object.hasOwn(o, k) ? o[k] : undefined);

function guardaDaConfig(valor) {
  const config = { ...PADRAO_GUARDA };
  const avisos = [];
  try {
    const g = proprio(valor, 'guarda');
    if (g === undefined) return { config, avisos };
    if (!ehObjeto(g)) return { config, avisos: [T('config.json: guarda inválida, usando os padrões')] };
    const ligada = proprio(g, 'ligada');
    if (ligada !== undefined) {
      if (typeof ligada === 'boolean') config.ligada = ligada;
      else avisos.push(T('config.json: guarda.ligada inválido, usando true'));
    }
    const perguntar = proprio(g, 'perguntar');
    if (perguntar !== undefined) {
      if (typeof perguntar === 'boolean') config.perguntar = perguntar;
      else avisos.push(T('config.json: guarda.perguntar inválido, usando true'));
    }
    if (perguntar === false) config.interromper = true;
    const interromper = proprio(g, 'interromper');
    if (interromper !== undefined) {
      if (typeof interromper === 'boolean') config.interromper = interromper;
      else avisos.push(T`config.json: guarda.interromper inválido, usando ${config.interromper}`);
    }
    for (const [chave, caminho, rotulo, min, max] of CAMPOS) {
      let v = g;
      for (const parte of caminho) v = proprio(v, parte);
      if (v === undefined) continue;
      if (Number.isInteger(v) && v >= min && v <= max) config[chave] = v;
      else avisos.push(T`config.json: guarda.${rotulo} inválido, usando ${PADRAO_GUARDA[chave]}`);
    }
    if (config.liberacaoPadraoH > config.liberacaoMaxH) config.liberacaoPadraoH = config.liberacaoMaxH;
    return { config, avisos };
  } catch {
    return { config: { ...PADRAO_GUARDA }, avisos: [T('config.json: guarda inválida, usando os padrões')] };
  }
}

function existe(arquivo) {
  try {
    fs.lstatSync(arquivo);
    return true;
  } catch (e) {
    return !(e?.code === 'ENOENT' || e?.code === 'ENOTDIR');
  }
}

function lerConfigGuardaBase(dir) {
  try {
    if (typeof dir !== 'string') return { config: { ...PADRAO_GUARDA }, avisos: [] };
    const arquivo = path.join(dir, ARQ_CONFIG);
    const lido = lerJson(arquivo, CONFIG_MAX_BYTES);
    if (!lido.ok) {
      return lido.motivo === 'ausente' && !existe(arquivo)
        ? { config: { ...PADRAO_GUARDA }, avisos: [] }
        : { config: { ...PADRAO_GUARDA }, avisos: [T('config.json ilegível: guarda com os padrões')] };
    }
    return guardaDaConfig(lido.valor);
  } catch {
    return { config: { ...PADRAO_GUARDA }, avisos: [T('config.json ilegível: guarda com os padrões')] };
  }
}

const TENTATIVAS_LIGADA = 5;
const ESPERA_LIGADA_MS = 20;
function gravarGuardaLigada(dir, ligada) {
  try {
    if (typeof dir !== 'string' || typeof ligada !== 'boolean') return { ok: false };
    for (let t = 0; t < TENTATIVAS_LIGADA; t++) {
      const r = gravarConfigTravado(dir, { agoraMs: Date.now() }, (valor) => {
        const g = proprio(valor, 'guarda');
        if (g !== undefined && !ehObjeto(g)) return 'formato';
        return { ...valor, guarda: { ...(g ?? {}), ligada } };
      });
      if (r.ok) return { ok: true };
      if (r.motivo !== 'mudou') return { ok: false };
      esperar(ESPERA_LIGADA_MS);
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

function lerConfigGuarda(dir) {
  const base = lerConfigGuardaBase(dir);
  try {
    return { config: aplicarAperto(base.config, lerAperto(dir)), avisos: base.avisos };
  } catch {
    return base;
  }
}
return { get ARQ_CONFIG() { return ARQ_CONFIG; }, get CONFIG_MAX_BYTES() { return CONFIG_MAX_BYTES; }, get LIBERACAO_TETO_H() { return LIBERACAO_TETO_H; }, get PADRAO_GUARDA() { return PADRAO_GUARDA; }, get CAMPOS() { return CAMPOS; }, get guardaDaConfig() { return guardaDaConfig; }, get lerConfigGuardaBase() { return lerConfigGuardaBase; }, get gravarGuardaLigada() { return gravarGuardaLigada; }, get lerConfigGuarda() { return lerConfigGuarda; } };
})();
}

// --- guarda/gatilhos.js
let v_guarda_gatilhos_js;
function m_guarda_gatilhos_js() {
return v_guarda_gatilhos_js ??= (() => {
const { numeroFinito } = n____src_base_js;


const MIN = 60_000;
const H = 60 * MIN;
const SEMANA_S = 7 * 86_400;
const vazio = () => ({ five_hour: null, seven_day: null, fable: null, 'fable-despachos': null });

const FRESCA_FABLE_MS = 15 * MIN;

function fableFresco(u, agoraMs) {
  if (u === null || typeof u !== 'object') return null;
  const { pct, resetsAtMs, idadeMs } = u;
  if (!numeroFinito(pct) || pct < 0 || pct > 100) return null;
  if (!numeroFinito(idadeMs) || idadeMs < 0 || idadeMs > FRESCA_FABLE_MS) return null;
  if (resetsAtMs !== null && !(numeroFinito(resetsAtMs) && resetsAtMs > agoraMs)) return null;
  return { pct, resetsAtMs, idadeMs };
}

const resetDoFable = (u) => (u.resetsAtMs === null ? null : Math.ceil(u.resetsAtMs / 1000));

function teto(l, tetoPct, gatilho, margemMs, agoraMs) {
  if (!l || !numeroFinito(l.used_percentage) || l.used_percentage < tetoPct) return null;
  if (l.resets_at * 1000 - agoraMs < margemMs) return null;
  return { gatilho, resets_at: l.resets_at, dados: { usado: l.used_percentage, teto: tetoPct, fresca: l.fresca === true, idadeMs: l.idadeMs } };
}

function projecao(l, quandoMs, horizonteMs, gatilho, margemMs, agoraMs) {
  if (!l || l.fresca !== true || !numeroFinito(quandoMs) || quandoMs <= agoraMs) return null;
  if (quandoMs - agoraMs > horizonteMs) return null;
  if (l.resets_at * 1000 - agoraMs < margemMs) return null;
  return { gatilho, resets_at: l.resets_at, dados: { quandoMs } };
}

function contarNaJanela(despachos, horas, agoraMs) {
  const janela = horas * H;
  return (Array.isArray(despachos) ? despachos : [])
    .filter((t) => numeroFinito(t) && t > agoraMs - janela && t <= agoraMs + 5 * MIN)
    .sort((a, b) => a - b);
}

function fimDaContagem(r, max, horas) {
  return max === 0 ? null : Math.ceil((r[r.length - max] + horas * H) / 1000);
}

function g7(despachos, max, horas, agoraMs, piso = null) {
  const r = contarNaJanela(despachos, horas, agoraMs);
  if (piso !== null) return { gatilho: 'G7', resets_at: piso.resets_at, dados: { n: r.length, max: 0, horas, pct: piso.pct } };
  if (r.length < max) return null;
  return { gatilho: 'G7', resets_at: fimDaContagem(r, max, horas), dados: { n: r.length, max, horas } };
}

function g6(limite, l7, agoraMs) {
  if (!limite || !numeroFinito(limite.atMs) || limite.atMs > agoraMs + 5 * MIN) return null;
  const atS = Math.floor(limite.atMs / 1000);
  let reset = numeroFinito(limite.resets_at) ? limite.resets_at : null;
  if (reset === null && l7 && numeroFinito(l7.resets_at) && l7.resets_at > atS) reset = l7.resets_at;
  if (reset === null) reset = atS + SEMANA_S;
  if (reset * 1000 <= agoraMs) return null;
  return { gatilho: 'G6', resets_at: reset, dados: { atMs: limite.atMs, fonte: 'local' } };
}

function g6Oficial(u, l7, agoraMs) {
  if (u === null || u.pct < 100) return null;
  const atMs = agoraMs - u.idadeMs;
  const reset = resetDoFable(u);
  if (reset !== null) return { gatilho: 'G6', resets_at: reset, dados: { atMs, fonte: 'oficial' } };
  const d = g6({ atMs, resets_at: null }, l7, agoraMs);
  return d === null ? null : { ...d, dados: { atMs, fonte: 'oficial' } };
}

function avaliarGatilhos({ leituras, previsao, config, agoraMs, despachosFable, limiteFable, usoFable } = {}) {
  try {
    if (!numeroFinito(agoraMs) || config === null || typeof config !== 'object') return vazio();
    const l5 = leituras?.five_hour ?? null;
    const l7 = leituras?.seven_day ?? null;
    const margem5 = config.margemReset5hMin * MIN;
    const r = vazio();
    r.five_hour = teto(l5, config.teto5h, 'G3', margem5, agoraMs)
      ?? projecao(l5, previsao?.five_hour, config.horizonte5hMin * MIN, 'G1', margem5, agoraMs);
    r.seven_day = teto(l7, config.teto7d, 'G4', 0, agoraMs)
      ?? projecao(l7, previsao?.seven_day, config.horizonte7dH * H, 'G2', 0, agoraMs);
    const u = fableFresco(usoFable ?? null, agoraMs);
    r.fable = g6(limiteFable, l7, agoraMs) ?? g6Oficial(u, l7, agoraMs);
    const piso = u !== null && u.pct >= config.fableTetoPct ? { pct: u.pct, resets_at: resetDoFable(u) } : null;
    r['fable-despachos'] = g7(despachosFable, config.fableDespachosMax, config.fableDespachosHoras, agoraMs, piso);
    return r;
  } catch {
    return vazio();
  }
}
return { get FRESCA_FABLE_MS() { return FRESCA_FABLE_MS; }, get contarNaJanela() { return contarNaJanela; }, get avaliarGatilhos() { return avaliarGatilhos; } };
})();
}

// --- guarda/travas.js
let v_guarda_travas_js;
function m_guarda_travas_js() {
return v_guarda_travas_js ??= (() => {
const { default: path } = n_node_path;
const { gravarJsonAtomico } = m_estado_js();
const { ehObjeto, instante, numeroFinito } = n____src_base_js;
const { lerSemLink } = m_guarda_arquivo_js();


const ARQ_GUARDA = 'guarda.json';
const GUARDA_MAX_BYTES = 16 * 1024;
const CHAVES_TRAVA = Object.freeze(['five_hour', 'seven_day', 'fable', 'fable-despachos']);
const GATILHOS = new Set(['G1', 'G2', 'G3', 'G4', 'G6', 'G7']);
const VERSAO = 1;

const travasVazias = () => ({ five_hour: null, seven_day: null, fable: null, 'fable-despachos': null });

function travaValida(t, agoraMs) {
  if (t === null) return null;
  if (!ehObjeto(t) || !GATILHOS.has(t.gatilho)) return undefined;
  const r = t.resets_at;
  if (r !== null && (!numeroFinito(r) || r <= 0 || r >= 1e11)) return undefined;
  const desde = instante(t.desde, agoraMs);
  if (desde === null) return undefined;
  if (r !== null && r * 1000 <= agoraMs) return null;
  return { resets_at: r, gatilho: t.gatilho, desde: new Date(desde).toISOString() };
}

function travasValidas(valor, agoraMs) {
  try {
    if (!ehObjeto(valor) || valor.v !== VERSAO || !ehObjeto(valor.travas) || !numeroFinito(agoraMs)) return null;
    const t = travasVazias();
    for (const k of CHAVES_TRAVA) {
      if (!Object.hasOwn(valor.travas, k)) continue;
      const v = travaValida(valor.travas[k], agoraMs);
      if (v === undefined) return null;
      t[k] = v;
    }
    return t;
  } catch {
    return null;
  }
}

function lerTravas(dir, agoraMs) {
  try {
    const lido = lerSemLink(path.join(dir, ARQ_GUARDA), GUARDA_MAX_BYTES);
    if (!lido.ok) return { estado: lido.motivo === 'ausente' ? 'ausente' : 'ilegivel', travas: travasVazias() };
    const t = travasValidas(lido.valor, agoraMs);
    return t === null ? { estado: 'ilegivel', travas: travasVazias() } : { estado: 'ok', travas: t };
  } catch {
    return { estado: 'ilegivel', travas: travasVazias() };
  }
}

function unirTravas(a, b) {
  const r = travasVazias();
  for (const k of CHAVES_TRAVA) r[k] = a?.[k] ?? b?.[k] ?? null;
  return r;
}

const iguais = (a, b) => CHAVES_TRAVA.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));

function gravarTravas(dir, novas, agoraMs) {
  try {
    const lido = lerTravas(dir, agoraMs);
    if (lido.estado === 'ilegivel') return { ok: false, motivo: 'ilegivel', gravou: false };
    const novasValidas = travasValidas({ v: VERSAO, travas: ehObjeto(novas) ? novas : {} }, agoraMs);
    if (novasValidas === null) return { ok: false, motivo: 'invalida', gravou: false };
    const uniao = unirTravas(lido.travas, novasValidas);
    if (iguais(uniao, lido.travas)) return { ok: true, gravou: false };
    const r = gravarJsonAtomico(path.join(dir, ARQ_GUARDA), { v: VERSAO, travas: uniao });
    return r.ok ? { ok: true, gravou: true } : { ok: false, motivo: r.motivo, gravou: false };
  } catch {
    return { ok: false, motivo: 'inesperado', gravou: false };
  }
}

function limparTravas(dir, chaves, agoraMs, { soSeLegivel = false } = {}) {
  try {
    const lido = lerTravas(dir, agoraMs);
    if (soSeLegivel && lido.estado !== 'ok') return { ok: false };
    const t = lido.estado === 'ok' ? { ...lido.travas } : travasVazias();
    for (const k of Array.isArray(chaves) ? chaves : []) if (CHAVES_TRAVA.includes(k)) t[k] = null;
    return { ok: gravarJsonAtomico(path.join(dir, ARQ_GUARDA), { v: VERSAO, travas: t }).ok };
  } catch {
    return { ok: false };
  }
}
return { get ARQ_GUARDA() { return ARQ_GUARDA; }, get GUARDA_MAX_BYTES() { return GUARDA_MAX_BYTES; }, get CHAVES_TRAVA() { return CHAVES_TRAVA; }, get travasVazias() { return travasVazias; }, get travasValidas() { return travasValidas; }, get lerTravas() { return lerTravas; }, get unirTravas() { return unirTravas; }, get gravarTravas() { return gravarTravas; }, get limparTravas() { return limparTravas; } };
})();
}

// --- guarda/liberacao.js
let v_guarda_liberacao_js;
function m_guarda_liberacao_js() {
return v_guarda_liberacao_js ??= (() => {
const { default: path } = n_node_path;
const { gravarJsonAtomico } = m_estado_js();
const { ehObjeto, idValido, instante, numeroFinito } = n____src_base_js;
const { lerSemLink } = m_guarda_arquivo_js();
const { LIBERACAO_TETO_H } = m_guarda_config_js();


const ARQ_LIBERACAO = 'liberacao.json';
const LIBERACAO_MAX_BYTES = 4096;
const SOLTA_BASE = Object.freeze(['five_hour', 'seven_day', 'fable-despachos', 'ilegivel']);
const SOLTA_CONHECIDAS = Object.freeze([...SOLTA_BASE, 'fable', 'despacho-caro']);
const H = 3_600_000;
const ARGS_MAX = 64;
const ID = /^[0-9a-f]{8}$/;
const nenhuma = () => ({ ativa: false, solta: new Set(), fim: null });

function lerPedido(args, config) {
  try {
    if (typeof args !== 'string' || args.length > ARGS_MAX) return { ok: false };
    const tokens = args.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length > 3) return { ok: false };
    const p = { ok: true, horas: null, janela: false, noite: false, fable: false, caro: false };
    let temPrazo = false;
    for (const t of tokens) {
      const m = /^(\d{1,2})h$/.exec(t);
      if (m) {
        const n = Number(m[1]);
        if (temPrazo || n < 1 || n > config.liberacaoMaxH) return { ok: false };
        p.horas = n;
        temPrazo = true;
      } else if (t === 'janela' || t === 'noite') {
        if (temPrazo) return { ok: false };
        p[t] = true;
        temPrazo = true;
      } else if (t === 'fable' || t === 'caro') {
        if (p[t]) return { ok: false };
        p[t] = true;
      } else {
        return { ok: false };
      }
    }
    if (!temPrazo) p.horas = config.liberacaoPadraoH;
    return p;
  } catch {
    return { ok: false };
  }
}

function prazoJanela(travas, agoraMs, config) {
  let reset = null;
  for (const k of ['five_hour', 'seven_day']) {
    const r = travas?.[k]?.resets_at;
    if (numeroFinito(r) && r * 1000 > agoraMs && (reset === null || r > reset)) reset = r;
  }
  const teto = agoraMs + config.liberacaoMaxH * H;
  return reset === null ? agoraMs + config.liberacaoPadraoH * H : Math.min(reset * 1000, teto);
}

const NOITE_MIN_MS = 15 * 60_000;
function prazoNoite(agoraMs, config) {
  const d = new Date(agoraMs);
  d.setHours(7, 0, 0, 0);
  if (d.getTime() <= agoraMs) d.setDate(d.getDate() + 1);
  return Math.min(Math.max(d.getTime(), agoraMs + NOITE_MIN_MS), agoraMs + config.liberacaoMaxH * H);
}

function montarLiberacao({ pedido, agoraMs, usado7d, travas, config, sessionId, id }) {
  if (pedido?.ok !== true) return null;
  let ate = agoraMs + pedido.horas * H;
  if (pedido.janela) ate = prazoJanela(travas, agoraMs, config);
  else if (pedido.noite) ate = prazoNoite(agoraMs, config);
  const solta = [...SOLTA_BASE];
  if (pedido.fable) solta.push('fable');
  if (pedido.caro) solta.push('despacho-caro');
  return {
    v: 1, id, criadaEm: new Date(agoraMs).toISOString(), ate: new Date(ate).toISOString(), solta,
    base7d: numeroFinito(usado7d) && usado7d >= 0 && usado7d <= 100 ? usado7d : null,
    tetoPontos7d: config.liberacaoTetoPontos7d, sessao: sessionId, avisada: false,
  };
}

const MINUTOS_MAX = 24 * 60;
function detalheEscopo(lib, pedido) {
  try {
    if (!ehObjeto(lib) || !ehObjeto(pedido) || pedido.ok !== true) return null;
    const minutos = Math.round((Date.parse(lib.ate) - Date.parse(lib.criadaEm)) / 60_000);
    if (!Number.isFinite(minutos)) return null;
    let prazo = null;
    if (pedido.janela === true) prazo = 'janela';
    else if (pedido.noite === true) prazo = 'noite';
    else if (Number.isInteger(pedido.horas) && pedido.horas >= 1 && pedido.horas <= 24) prazo = `${pedido.horas}h`;
    if (prazo === null) return null;
    const partes = [prazo, String(Math.min(MINUTOS_MAX, Math.max(0, minutos)))];
    if (pedido.fable === true) partes.push('fable');
    if (pedido.caro === true) partes.push('caro');
    return partes.join(':');
  } catch {
    return null;
  }
}

function liberacaoValida(valor, agoraMs) {
  try {
    if (!ehObjeto(valor) || valor.v !== 1 || !numeroFinito(agoraMs)) return null;
    if (typeof valor.id !== 'string' || !ID.test(valor.id)) return null;
    const criada = instante(valor.criadaEm, agoraMs);
    const ate = typeof valor.ate === 'string' && valor.ate.length <= 64 ? Date.parse(valor.ate) : NaN;
    if (criada === null || !numeroFinito(ate) || ate < criada) return null;
    if (ate - criada > LIBERACAO_TETO_H * H) return null;
    const s = valor.solta;
    if (!Array.isArray(s) || s.length > SOLTA_CONHECIDAS.length || new Set(s).size !== s.length) return null;
    if (!s.every((x) => SOLTA_CONHECIDAS.includes(x))) return null;
    const b = valor.base7d;
    if (b !== null && (!numeroFinito(b) || b < 0 || b > 100)) return null;
    const t = valor.tetoPontos7d;
    if (!Number.isInteger(t) || t < 1 || t > 50) return null;
    if (!idValido(valor.sessao) || typeof valor.avisada !== 'boolean') return null;
    return {
      v: 1, id: valor.id, criadaEm: new Date(criada).toISOString(), ate: new Date(ate).toISOString(), solta: [...s],
      base7d: b, tetoPontos7d: t, sessao: valor.sessao, avisada: valor.avisada,
    };
  } catch {
    return null;
  }
}

function coberturaAtual(lib, agoraMs, usado7d) {
  try {
    const v = liberacaoValida(lib, agoraMs);
    if (v === null) return nenhuma();
    if (Date.parse(v.ate) <= agoraMs) return { ativa: false, solta: new Set(), fim: 'prazo' };
    if (v.base7d !== null && numeroFinito(usado7d) && usado7d >= v.base7d + v.tetoPontos7d) {
      return { ativa: false, solta: new Set(), fim: 'pontos' };
    }
    return { ativa: true, solta: new Set(v.solta), fim: null };
  } catch {
    return nenhuma();
  }
}

function lerLiberacao(dir, agoraMs) {
  try {
    const lido = lerSemLink(path.join(dir, ARQ_LIBERACAO), LIBERACAO_MAX_BYTES);
    return lido.ok ? liberacaoValida(lido.valor, agoraMs) : null;
  } catch {
    return null;
  }
}

function gravarLiberacao(dir, lib) {
  try {
    return { ok: gravarJsonAtomico(path.join(dir, ARQ_LIBERACAO), lib).ok };
  } catch {
    return { ok: false };
  }
}
return { get ARQ_LIBERACAO() { return ARQ_LIBERACAO; }, get LIBERACAO_MAX_BYTES() { return LIBERACAO_MAX_BYTES; }, get SOLTA_CONHECIDAS() { return SOLTA_CONHECIDAS; }, get lerPedido() { return lerPedido; }, get montarLiberacao() { return montarLiberacao; }, get detalheEscopo() { return detalheEscopo; }, get liberacaoValida() { return liberacaoValida; }, get coberturaAtual() { return coberturaAtual; }, get lerLiberacao() { return lerLiberacao; }, get gravarLiberacao() { return gravarLiberacao; } };
})();
}

// --- ativas.js
let v_ativas_js;
function m_ativas_js() {
return v_ativas_js ??= (() => {
const { default: fs } = n_node_fs;
const { default: path } = n_node_path;
const { DATA_MAX_MS, dirDados, idValido, numeroFinito } = n____src_base_js;


const DIR_ATIVAS = 'ativas';
const ATIVA_MAX_MS = 30 * 24 * 3_600_000;
const RENOVAR_APOS_MS = 3_600_000;

const PODA_LISTAR_MAX = 5000;
const PODA_CHECAR_MAX = 64;
const PODA_APAGAR_MAX = 50;
const NOME_ATIVA = /^(?:[0-9a-f]{2}){1,64}$/;

const agoraValido = (ms) => numeroFinito(ms) && Math.abs(ms) <= DATA_MAX_MS;
const nomeDe = (id) => Buffer.from(id, 'utf8').toString('hex');
const idadeDe = (info, agoraMs) => agoraMs - Math.round(info.mtimeMs);

function pasta() {
  const dir = dirDados();
  return dir === null ? null : path.join(dir, DIR_ATIVAS);
}

function infoDaSessao(sessionId, agoraMs) {
  if (!idValido(sessionId) || !agoraValido(agoraMs)) return null;
  const dir = pasta();
  if (dir === null) return null;
  const arq = path.join(dir, nomeDe(sessionId));
  const info = fs.lstatSync(arq, { throwIfNoEntry: false });
  return info && info.isFile() ? { arq, info } : null;
}

function gravarRegistro(arq, s) {
  const info = fs.lstatSync(arq, { throwIfNoEntry: false });
  if (info) {
    if (!info.isFile()) return 'invalido';
    try {
      fs.lutimesSync(arq, s, s);
    } catch (e) {
      if (e?.code === 'ENOENT') return 'corrida';
      throw e;
    }
    return 'ok';
  }
  let fd;
  try {
    fd = fs.openSync(arq, 'wx');
  } catch (e) {
    return e?.code === 'EEXIST' ? 'corrida' : 'criar';
  }
  try {
    if (!fs.fstatSync(fd).isFile()) return 'invalido';
    fs.futimesSync(fd, s, s);
    return 'ok';
  } finally {
    fs.closeSync(fd);
  }
}

function registrarSessao(sessionId, agoraMs) {
  try {
    if (!idValido(sessionId)) return { ok: false, motivo: 'id_invalido' };
    if (!agoraValido(agoraMs)) return { ok: false, motivo: 'agora' };
    const dir = pasta();
    if (dir === null) return { ok: false, motivo: 'sem_diretorio' };
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {
      return { ok: false, motivo: 'pasta' };
    }
    const infoPasta = fs.lstatSync(dir, { throwIfNoEntry: false });
    if (!infoPasta || !infoPasta.isDirectory()) return { ok: false, motivo: 'invalido' };
    const arq = path.join(dir, nomeDe(sessionId));
    let r = gravarRegistro(arq, agoraMs / 1000);
    if (r === 'corrida') r = gravarRegistro(arq, agoraMs / 1000);
    if (r === 'corrida') r = 'criar';
    if (r !== 'ok') return { ok: false, motivo: r };
    podar(dir, agoraMs);
    return { ok: true };
  } catch {
    return { ok: false, motivo: 'inesperado' };
  }
}

function podar(dir, agoraMs) {
  let d = null;
  try {
    const nomes = [];
    d = fs.opendirSync(dir);
    for (let lidas = 0; lidas < PODA_LISTAR_MAX; lidas++) {
      const e = d.readSync();
      if (e === null) break;
      if (NOME_ATIVA.test(e.name)) nomes.push(e.name);
    }
    const inicio = Math.floor(Math.random() * nomes.length);
    const checar = Math.min(nomes.length, PODA_CHECAR_MAX);
    let apagados = 0;
    for (let i = 0; i < checar && apagados < PODA_APAGAR_MAX; i++) {
      const nome = nomes[(inicio + i) % nomes.length];
      const id = Buffer.from(nome, 'hex').toString('utf8');
      if (!idValido(id) || nomeDe(id) !== nome) continue;
      const caminho = path.join(dir, nome);
      try {
        const info = fs.lstatSync(caminho);
        if (!info.isFile() || idadeDe(info, agoraMs) <= ATIVA_MAX_MS) continue;
        fs.unlinkSync(caminho);
        apagados++;
      } catch { /* sumiu ou sem permissão: segue */ }
    }
  } catch { /* pasta ilegível: fica para o próximo registro */ } finally {
    try { d?.closeSync(); } catch { /* já fechada */ }
  }
}

function idadeSessao(sessionId, agoraMs) {
  try {
    const r = infoDaSessao(sessionId, agoraMs);
    return r === null ? null : idadeDe(r.info, agoraMs);
  } catch {
    return null;
  }
}

function sessaoAtiva(sessionId, agoraMs) {
  const idade = idadeSessao(sessionId, agoraMs);
  return idade !== null && idade <= ATIVA_MAX_MS;
}

function renovarSessao(sessionId, agoraMs) {
  try {
    const r = infoDaSessao(sessionId, agoraMs);
    if (r === null) return false;
    const idade = idadeDe(r.info, agoraMs);
    if (idade > ATIVA_MAX_MS || idade < RENOVAR_APOS_MS) return false;
    fs.lutimesSync(r.arq, agoraMs / 1000, agoraMs / 1000);
    return true;
  } catch {
    return false;
  }
}
return { get DIR_ATIVAS() { return DIR_ATIVAS; }, get ATIVA_MAX_MS() { return ATIVA_MAX_MS; }, get RENOVAR_APOS_MS() { return RENOVAR_APOS_MS; }, get registrarSessao() { return registrarSessao; }, get podar() { return podar; }, get idadeSessao() { return idadeSessao; }, get sessaoAtiva() { return sessaoAtiva; }, get renovarSessao() { return renovarSessao; } };
})();
}

// --- eventos/eventos.js
let v_eventos_eventos_js;
function m_eventos_eventos_js() {
return v_eventos_eventos_js ??= (() => {
const { default: path } = n_node_path;
const { lerJson, gravarJsonAtomico } = m_estado_js();

const ARQ_EVENTO = 'ultimo-evento.json';
const TIPOS = new Set(['leitura', 'guarda', 'alerta', 'aprendizado']);
const URGENCIAS = new Set(['calma', 'atencao', 'urgente']);

function registrarEvento(dir, tipo, urgencia, agoraMs) {
  try {
    if (typeof dir !== 'string' || !TIPOS.has(tipo) || !URGENCIAS.has(urgencia) || !Number.isSafeInteger(agoraMs)) return false;
    return gravarJsonAtomico(path.join(dir, ARQ_EVENTO), { tipo, urgencia, em: agoraMs }).ok === true;
  } catch {
    return false;
  }
}

function ultimoEvento(dir) {
  try {
    if (typeof dir !== 'string') return null;
    const l = lerJson(path.join(dir, ARQ_EVENTO), 1024);
    const v = l.ok ? l.valor : null;
    return v && TIPOS.has(v.tipo) && URGENCIAS.has(v.urgencia) && Number.isSafeInteger(v.em) ? { tipo: v.tipo, urgencia: v.urgencia, em: v.em } : null;
  } catch {
    return null;
  }
}
return { get ARQ_EVENTO() { return ARQ_EVENTO; }, get registrarEvento() { return registrarEvento; }, get ultimoEvento() { return ultimoEvento; } };
})();
}

// --- guarda/registros.js
let v_guarda_registros_js;
function m_guarda_registros_js() {
return v_guarda_registros_js ??= (() => {
const { default: fs } = n_node_fs;
const { default: path } = n_node_path;
const { gravarJsonAtomico } = m_estado_js();
const { ehObjeto, fechar, idValido, instante, numeroFinito } = n____src_base_js;
const { lerSemLink } = m_guarda_arquivo_js();
const { podar } = m_ativas_js();
const { registrarEvento } = m_eventos_eventos_js();


const ARQ_EVENTOS = 'guarda-eventos.json';
const ARQ_DESPACHOS = 'despachos-fable.json';
const ARQ_LIMITES = 'limites-atingidos.json';
const ARQ_MODELOS = 'modelos.json';
const DIR_MARCAS = 'guarda-sessoes';
const EVENTOS_MAX_BYTES = 64 * 1024;
const PEQUENO_MAX_BYTES = 16 * 1024;
const EVENTOS_MAX = 200;
const DESPACHOS_MAX = 200;
const MODELOS_MAX = 50;
const H = 3_600_000;
const DESPACHOS_IDADE_MS = 24 * H;
const LIMITE_IDADE_MS = 7 * 24 * H;
const FUTURO_MS = 5 * 60_000;
const TIPOS_EVENTO = Object.freeze([
  'disparo', 'negado', 'prompt-bloqueado', 'troca-bloqueada', 'liberacao', 'liberacao-recusada',
  'filha-negada', 'arquivo-negado', 'desconhecido', 'erro',
  'liberacao-escopo',
  'config-bloqueada',
  'guarda-ligada',
  'roteamento-negado', 'roteamento-aviso',
  'perguntado',
  'projecao-solta',
  'reparo',
  'config-afrouxada',
]);
const DETALHE_MAX = 40;
const DETALHE = new RegExp(`^[A-Za-z0-9:._-]{0,${DETALHE_MAX}}$`);
const detalheValido = (d) => {
  if (typeof d !== 'string') return null;
  const c = d.slice(0, DETALHE_MAX);
  return DETALHE.test(c) ? c : null;
};
const MODELO_VALIDO = /^[A-Za-z0-9._:[\]-]{1,80}$/;

function normalizarModelo(bruto) {
  if (typeof bruto !== 'string' || bruto.length === 0) return null;
  if (MODELO_VALIDO.test(bruto)) return bruto;
  return /fable/i.test(bruto.slice(0, 200)) ? 'fable' : 'outro';
}
const nomeMarca = (id) => Buffer.from(id, 'utf8').toString('hex');

function ler(dir, arq, max) {
  const lido = lerSemLink(path.join(dir, arq), max);
  return lido.ok && ehObjeto(lido.valor) && lido.valor.v === 1 ? lido.valor : null;
}
const gravar = (dir, arq, valor) => ({ ok: gravarJsonAtomico(path.join(dir, arq), { v: 1, ...valor }).ok });

function lerEventos(dir, agoraMs) {
  try {
    const v = ler(dir, ARQ_EVENTOS, EVENTOS_MAX_BYTES);
    if (!v || !Array.isArray(v.eventos)) return [];
    const r = [];
    for (const e of v.eventos.slice(-EVENTOS_MAX)) {
      if (!ehObjeto(e) || !TIPOS_EVENTO.includes(e.tipo)) continue;
      const t = instante(e.at, agoraMs);
      if (t === null) continue;
      const detalhe = typeof e.detalhe === 'string' && DETALHE.test(e.detalhe) ? e.detalhe : null;
      r.push({ at: new Date(t).toISOString(), tipo: e.tipo, detalhe });
    }
    return r;
  } catch {
    return [];
  }
}

const TIPOS_ATENCAO = Object.freeze([
  'negado', 'prompt-bloqueado', 'troca-bloqueada', 'liberacao-recusada', 'filha-negada', 'arquivo-negado',
  'config-bloqueada', 'roteamento-negado', 'roteamento-aviso', 'perguntado', 'reparo',
]);

function anexarEvento(dir, tipo, detalhe, agoraMs) {
  try {
    if (!TIPOS_EVENTO.includes(tipo) || !numeroFinito(agoraMs)) return { ok: false };
    const d = detalheValido(detalhe);
    const eventos = [...lerEventos(dir, agoraMs), { at: new Date(agoraMs).toISOString(), tipo, detalhe: d }];
    const r = gravar(dir, ARQ_EVENTOS, { eventos: eventos.slice(-EVENTOS_MAX) });
    if (TIPOS_ATENCAO.includes(tipo)) registrarEvento(dir, 'guarda', 'atencao', agoraMs);
    return r;
  } catch {
    return { ok: false };
  }
}

function temEventoLiberacao(dir, id, agoraMs) {
  return lerEventos(dir, agoraMs).some((e) => e.tipo === 'liberacao' && e.detalhe === id);
}

const ERRO_RECENTE_MS = 15 * 60_000;
function sinaisDaBarra(dir, idLiberacao, agoraMs) {
  const eventos = lerEventos(dir, agoraMs);
  return {
    origemConhecida: idLiberacao === null || eventos.some((e) => e.tipo === 'liberacao' && e.detalhe === idLiberacao),
    erroRecente: eventos.some((e) => e.tipo === 'erro' && agoraMs - Date.parse(e.at) <= ERRO_RECENTE_MS),
  };
}

function despachosFableRecentes(dir, agoraMs) {
  try {
    const v = ler(dir, ARQ_DESPACHOS, PEQUENO_MAX_BYTES);
    if (!v || !Array.isArray(v.at) || !numeroFinito(agoraMs)) return [];
    return v.at
      .filter((t) => numeroFinito(t) && t > agoraMs - DESPACHOS_IDADE_MS && t <= agoraMs + FUTURO_MS)
      .sort((a, b) => a - b)
      .slice(-DESPACHOS_MAX);
  } catch {
    return [];
  }
}

function registrarDespachoFable(dir, agoraMs) {
  try {
    if (!numeroFinito(agoraMs)) return { ok: false };
    const at = [...despachosFableRecentes(dir, agoraMs), agoraMs].sort((a, b) => a - b).slice(-DESPACHOS_MAX);
    return gravar(dir, ARQ_DESPACHOS, { at });
  } catch {
    return { ok: false };
  }
}

function ultimoLimiteFable(dir, agoraMs) {
  try {
    const v = ler(dir, ARQ_LIMITES, PEQUENO_MAX_BYTES);
    const t = v?.fable;
    if (!numeroFinito(t) || !numeroFinito(agoraMs) || t > agoraMs + FUTURO_MS || agoraMs - t > LIMITE_IDADE_MS) return null;
    return { atMs: t, resets_at: null };
  } catch {
    return null;
  }
}

function registrarLimite(dir, tipo, agoraMs) {
  try {
    if ((tipo !== 'fable' && tipo !== 'geral') || !numeroFinito(agoraMs)) return { ok: false };
    const v = ler(dir, ARQ_LIMITES, PEQUENO_MAX_BYTES);
    const atual = { fable: numeroFinito(v?.fable) ? v.fable : null, geral: numeroFinito(v?.geral) ? v.geral : null };
    atual[tipo] = agoraMs;
    return gravar(dir, ARQ_LIMITES, atual);
  } catch {
    return { ok: false };
  }
}

function ultimosLimites(dir, agoraMs) {
  const r = { fable: null, geral: null };
  try {
    if (!numeroFinito(agoraMs)) return r;
    const v = ler(dir, ARQ_LIMITES, PEQUENO_MAX_BYTES);
    for (const k of ['fable', 'geral']) {
      const t = v?.[k];
      if (numeroFinito(t) && t <= agoraMs + FUTURO_MS && agoraMs - t <= LIMITE_IDADE_MS) r[k] = t;
    }
    return r;
  } catch {
    return { fable: null, geral: null };
  }
}

function modelosValidos(v, agoraMs) {
  const r = [];
  if (!ehObjeto(v?.sessoes)) return r;
  for (const [id, s] of Object.entries(v.sessoes)) {
    if (!idValido(id) || !ehObjeto(s) || typeof s.modelo !== 'string' || !MODELO_VALIDO.test(s.modelo)) continue;
    const t = instante(s.at, agoraMs);
    if (t !== null) r.push([id, { modelo: s.modelo, at: new Date(t).toISOString() }]);
  }
  return r;
}

function modeloDaSessao(dir, sessionId, agoraMs) {
  try {
    if (!idValido(sessionId)) return null;
    const achado = modelosValidos(ler(dir, ARQ_MODELOS, PEQUENO_MAX_BYTES), agoraMs).find(([id]) => id === sessionId);
    return achado ? achado[1].modelo : null;
  } catch {
    return null;
  }
}

function gravarModeloSessao(dir, sessionId, modelo, agoraMs) {
  try {
    if (!idValido(sessionId) || typeof modelo !== 'string' || !MODELO_VALIDO.test(modelo) || !numeroFinito(agoraMs)) return { ok: false };
    const lista = modelosValidos(ler(dir, ARQ_MODELOS, PEQUENO_MAX_BYTES), agoraMs).filter(([id]) => id !== sessionId);
    lista.push([sessionId, { modelo, at: new Date(agoraMs).toISOString() }]);
    lista.sort((a, b) => Date.parse(a[1].at) - Date.parse(b[1].at));
    const sessoes = Object.create(null);
    for (const [id, s] of lista.slice(-MODELOS_MAX)) sessoes[id] = s;
    return gravar(dir, ARQ_MODELOS, { sessoes });
  } catch {
    return { ok: false };
  }
}

function pastaMarcas(dir, criar) {
  const pasta = path.join(dir, DIR_MARCAS);
  if (criar) fs.mkdirSync(pasta, { recursive: true });
  return fs.lstatSync(pasta, { throwIfNoEntry: false })?.isDirectory() === true ? pasta : null;
}

const ehArquivo = (arq) => fs.lstatSync(arq, { throwIfNoEntry: false })?.isFile() === true;

function marcarSessao(dir, sessionId) {
  try {
    if (!idValido(sessionId)) return { ok: false };
    const pasta = pastaMarcas(dir, true);
    if (pasta === null) return { ok: false };
    const arq = path.join(pasta, nomeMarca(sessionId));
    const info = fs.lstatSync(arq, { throwIfNoEntry: false });
    if (info) return { ok: info.isFile() };
    let fd;
    try {
      fd = fs.openSync(arq, 'wx');
    } catch (e) {
      return { ok: e?.code === 'EEXIST' && ehArquivo(arq) };
    }
    let ok;
    try {
      ok = fs.fstatSync(fd).isFile();
    } finally {
      fechar(fd);
    }
    if (ok) podar(pasta, Date.now());
    return { ok };
  } catch {
    return { ok: false };
  }
}

function sessaoMarcada(dir, sessionId) {
  try {
    if (!idValido(sessionId)) return false;
    const pasta = pastaMarcas(dir, false);
    return pasta !== null && ehArquivo(path.join(pasta, nomeMarca(sessionId)));
  } catch {
    return false;
  }
}
return { get ARQ_EVENTOS() { return ARQ_EVENTOS; }, get ARQ_DESPACHOS() { return ARQ_DESPACHOS; }, get ARQ_LIMITES() { return ARQ_LIMITES; }, get ARQ_MODELOS() { return ARQ_MODELOS; }, get DIR_MARCAS() { return DIR_MARCAS; }, get EVENTOS_MAX() { return EVENTOS_MAX; }, get TIPOS_EVENTO() { return TIPOS_EVENTO; }, get detalheValido() { return detalheValido; }, get MODELO_VALIDO() { return MODELO_VALIDO; }, get normalizarModelo() { return normalizarModelo; }, get lerEventos() { return lerEventos; }, get anexarEvento() { return anexarEvento; }, get temEventoLiberacao() { return temEventoLiberacao; }, get ERRO_RECENTE_MS() { return ERRO_RECENTE_MS; }, get sinaisDaBarra() { return sinaisDaBarra; }, get despachosFableRecentes() { return despachosFableRecentes; }, get registrarDespachoFable() { return registrarDespachoFable; }, get ultimoLimiteFable() { return ultimoLimiteFable; }, get registrarLimite() { return registrarLimite; }, get ultimosLimites() { return ultimosLimites; }, get modeloDaSessao() { return modeloDaSessao; }, get gravarModeloSessao() { return gravarModeloSessao; }, get marcarSessao() { return marcarSessao; }, get sessaoMarcada() { return sessaoMarcada; } };
})();
}

// --- guarda/avaliar.js
let v_guarda_avaliar_js;
function m_guarda_avaliar_js() {
return v_guarda_avaliar_js ??= (() => {
const { default: path } = n_node_path;
const { ARQ_ESTADO, lerJson, validarEstado, limitesValidos, leiturasComPiso } = m_estado_js();
const { numeroFinito } = n____src_base_js;
const { preverEstouro } = m_previsao_js();
const { lerJanela } = m_janela_js();
const { lerUso } = m_uso_ler_uso_js();
const { lerConfigGuarda, PADRAO_GUARDA } = m_guarda_config_js();
const { avaliarGatilhos } = m_guarda_gatilhos_js();
const { CHAVES_TRAVA, lerTravas, gravarTravas, unirTravas, limparTravas } = m_guarda_travas_js();
const { lerLiberacao, coberturaAtual } = m_guarda_liberacao_js();
const { despachosFableRecentes, ultimoLimiteFable, modeloDaSessao, anexarEvento } = m_guarda_registros_js();


const CHAVES_MOTIVO = Object.freeze(['ilegivel', 'seven_day', 'five_hour', 'fable', 'fable-despachos']);

const vazia = (status, config = PADRAO_GUARDA) => ({
  status, ativas: [], motivos: [], cobertura: { ativa: false, solta: new Set(), fim: null }, liberacao: null,
  config, leituras: { five_hour: null, seven_day: null }, despachosFable: [], modeloSessao: null, usoFable: null,
});

function fableOficial(uso, agoraMs) {
  const f = uso?.modelos?.fable;
  const lidoMs = typeof uso?.lidoEm === 'string' ? Date.parse(uso.lidoEm) : Number.NaN;
  if (!f || !numeroFinito(lidoMs)) return null;
  return { pct: f.pct, resetsAtMs: f.resetsAtMs, idadeMs: Math.max(0, agoraMs - lidoMs) };
}

function modeloNoEstado(estado, sessionId) {
  const sessao = estado?.sessoes?.[sessionId];
  return typeof sessao?.model === 'string' && sessao.model.length > 0 ? sessao.model : null;
}

const FOLGA_PROJECAO = 1.5;
function soltarProjecoes(dir, travas, disparos, leituras, previsao, config, agoraMs) {
  const soltas = [];
  for (const [k, gatilho, horizonteMs] of [
    ['five_hour', 'G1', config.horizonte5hMin * 60_000],
    ['seven_day', 'G2', config.horizonte7dH * 3_600_000],
  ]) {
    if (travas[k]?.gatilho !== gatilho || disparos[k] || leituras[k]?.fresca !== true) continue;
    const quando = previsao?.[k];
    if (numeroFinito(quando) && quando - agoraMs <= FOLGA_PROJECAO * horizonteMs) continue;
    soltas.push(k);
  }
  if (soltas.length === 0 || !limparTravas(dir, soltas, agoraMs, { soSeLegivel: true }).ok) return;
  for (const k of soltas) {
    travas[k] = null;
    anexarEvento(dir, 'projecao-solta', k, agoraMs);
  }
}

function avaliarGuarda({ dir, agoraMs, sessionId } = {}) {
  try {
    if (typeof dir !== 'string' || !numeroFinito(agoraMs)) return vazia('erro');
    const { config } = lerConfigGuarda(dir);
    if (!config.ligada) return vazia('desligada', config);

    const lidoEstado = lerJson(path.join(dir, ARQ_ESTADO));
    const estado = lidoEstado.ok ? validarEstado(lidoEstado.valor, agoraMs) : null;
    const leituras = leiturasComPiso(estado, agoraMs);
    const { janela: trabalho } = lerJanela(dir);
    const previsao = preverEstouro({ historico: estado?.historico, limites: limitesValidos(estado, agoraMs), agoraMs, trabalho });
    const despachosFable = despachosFableRecentes(dir, agoraMs);
    const usoFable = fableOficial(lerUso(dir, agoraMs), agoraMs);
    const disparos = avaliarGatilhos({
      leituras, previsao, config, agoraMs, despachosFable, limiteFable: ultimoLimiteFable(dir, agoraMs), usoFable,
    });

    const liberacao = lerLiberacao(dir, agoraMs);
    const cobertura = coberturaAtual(liberacao, agoraMs, leituras.seven_day?.used_percentage);
    const lidas = lerTravas(dir, agoraMs);
    let ilegivel = lidas.estado === 'ilegivel';
    if (lidas.estado === 'ok') soltarProjecoes(dir, lidas.travas, disparos, leituras, previsao, config, agoraMs);
    const desde = new Date(agoraMs).toISOString();
    const novas = {};
    for (const k of CHAVES_TRAVA) {
      const dp = disparos[k];
      if (dp && !cobertura.solta.has(k) && !lidas.travas[k]) novas[k] = { resets_at: dp.resets_at, gatilho: dp.gatilho, desde };
    }
    if (Object.keys(novas).length > 0 && !ilegivel) {
      const r = gravarTravas(dir, novas, agoraMs);
      if (r.motivo === 'ilegivel') ilegivel = true;
      if (r.gravou) for (const k of Object.keys(novas)) anexarEvento(dir, 'disparo', novas[k].gatilho, agoraMs);
    }
    const travas = unirTravas(lidas.travas, novas);

    const ativas = [];
    const motivos = [];
    for (const k of CHAVES_MOTIVO) {
      if (k === 'ilegivel') {
        if (ilegivel && !cobertura.solta.has(k)) {
          ativas.push(k);
          motivos.push({ trava: k, gatilho: null, resets_at: null, dados: null, desde: null });
        }
        continue;
      }
      const t = travas[k];
      if (!t || cobertura.solta.has(k)) continue;
      const dp = disparos[k];
      const atual = dp && dp.gatilho === t.gatilho ? dp.dados : null;
      ativas.push(k);
      motivos.push({ trava: k, gatilho: t.gatilho, resets_at: t.resets_at, dados: atual, desde: t.desde });
    }

    const semLeitura = !leituras.five_hour && !leituras.seven_day;
    let status = 'armada';
    if (ativas.length > 0) status = 'disparada';
    else if (cobertura.ativa) status = 'liberada';
    else if (semLeitura) status = 'sem-leitura';

    const modeloSessao = modeloDaSessao(dir, sessionId, agoraMs) ?? modeloNoEstado(estado, sessionId);

    return { status, ativas, motivos, cobertura, liberacao, config, leituras, despachosFable, modeloSessao, usoFable };
  } catch {
    return vazia('erro');
  }
}
return { get CHAVES_MOTIVO() { return CHAVES_MOTIVO; }, get modeloNoEstado() { return modeloNoEstado; }, get avaliarGuarda() { return avaliarGuarda; } };
})();
}

// --- guarda/mensagens.js
let v_guarda_mensagens_js;
function m_guarda_mensagens_js() {
return v_guarda_mensagens_js ??= (() => {
const { effortValido, horaLocal, quandoLocal } = m_util_js();
const { numeroFinito } = n____src_base_js;
const { FRESCA_FABLE_MS, contarNaJanela } = m_guarda_gatilhos_js();
const { QUANDO_PT, textosDaBarra } = m_textos_barra_js();
const { textos } = m_idioma_textos_js();


const T = textos('guarda');
const H = 3_600_000;
const ROTULO = Object.freeze({ five_hour: '5h', seven_day: '7d', fable: 'Fable', 'fable-despachos': 'Fable', ilegivel: 'ilegível' });
const TRAVA_DESDE = Object.freeze({
  __proto__: null,
  five_hour: (q) => T`trava de 5h desde ${q}`,
  seven_day: (q) => T`trava de 7d desde ${q}`,
  fable: (q) => T`trava do Fable desde ${q}`,
  'fable-despachos': (q) => T`trava dos despachos Fable desde ${q}`,
});
const daGuardaDesde = (q) => T`trava da guarda desde ${q}`;
const pct = (n) => (numeroFinito(n) ? String(Math.floor(n)) : '—');
const inteiro = (n) => (Number.isInteger(n) && n >= 0 ? String(n) : '—');
const segundos = (ms) => (numeroFinito(ms) ? ms / 1000 : NaN);

function teto(janela, d) {
  if (d.fresca) return T`${janela} em ${pct(d.usado)}%, teto ${inteiro(d.teto)}%`;
  const horas = numeroFinito(d.idadeMs) ? Math.max(1, Math.floor(d.idadeMs / H)) : 1;
  return T`${janela} ≥ ${pct(d.usado)}% (leitura de ${horas} h)`;
}

function textoMotivo(mo, agoraMs) {
  try {
    if (mo.trava === 'ilegivel') return T('estado da guarda ilegível');
    const d = mo.dados;
    if (d) {
      switch (mo.gatilho) {
        case 'G1': return T`5h chega a 100% às ${horaLocal(segundos(d.quandoMs))}, antes do reset das ${horaLocal(mo.resets_at)}`;
        case 'G2': return T`7d chega a 100% ${quandoLocal(segundos(d.quandoMs), agoraMs)}, antes do reset ${quandoLocal(mo.resets_at, agoraMs)}`;
        case 'G3': return teto('5h', d);
        case 'G4': return teto('7d', d);
        case 'G6': return T`limite do Fable atingido ${quandoLocal(segundos(d.atMs), agoraMs)}`;
        case 'G7': return numeroFinito(d.pct)
          ? T`Fable em ${pct(d.pct)}% da semana: todo despacho Fable pede liberação`
          : T`${inteiro(d.n)} despachos Fable em ${inteiro(d.horas)} h, teto ${inteiro(d.max)}`;
        default: break;
      }
    }
    const desde = Date.parse(mo.desde);
    return (TRAVA_DESDE[mo.trava] ?? daGuardaDesde)(quandoLocal(segundos(desde), agoraMs));
  } catch {
    return T('guarda ativa');
  }
}

const textoMotivos = (motivos, agoraMs) => motivos.map((mo) => textoMotivo(mo, agoraMs)).join('; ');

const sufixoLiberar = (ativas) => (ativas.includes('fable') ? ' fable' : '');

const p1Claude = (motivos, agoraMs) => T`hadouken: guarda ativa: ${textoMotivos(motivos, agoraMs)}. Despacho de subagente bloqueado. Pare e pergunte ao usuário se ele libera; só ele libera, digitando /hadouken:liberar. Não mude o plano dele por conta própria, não repita o despacho e não mexa nos arquivos do hadouken.`;
const p1Usuario = (motivos, ativas, agoraMs) => T`hadouken parou o turno: ${textoMotivos(motivos, agoraMs)}. Para seguir, digite /hadouken:liberar${sufixoLiberar(ativas)}.`;
const p1Subagente = (motivos, agoraMs) => T`hadouken: guarda ativa: ${textoMotivos(motivos, agoraMs)}. Novo despacho bloqueado. Termine sua tarefa sem abrir subagentes e relate o bloqueio.`;

function caroMotivo(perfil) {
  const effort = effortValido(perfil?.effort) ?? '—';
  return perfil?.modelo === 'fable' ? T`despacho caro: Fable com effort ${effort}` : T`despacho caro: effort ${effort}`;
}
const caroClaude = (perfil) => T`hadouken: ${caroMotivo(perfil)}. Despacho bloqueado. Pare e pergunte ao usuário se ele libera ou prefere um modelo ou effort mais barato; só ele libera, digitando /hadouken:liberar caro. Não repita o despacho e não mexa nos arquivos do hadouken.`;
const caroUsuario = (perfil) => T`hadouken parou o turno: ${caroMotivo(perfil)}. Para seguir, digite /hadouken:liberar caro.`;
const rodape = () => T('Aprove para seguir agora, ou recuse e mantenha a trava. Para nunca perguntar, desligue "Perguntar em vez de bloquear" na aba Guarda.');
const p1Perguntar = (motivos, agoraMs) => T`hadouken: ${textoMotivos(motivos, agoraMs)}. Este despacho de subagente pode gastar mais. ${rodape()}`;
const caroPerguntar = (perfil) => `hadouken: ${caroMotivo(perfil)}. ${rodape()}`;
const p3Perguntar = (motivos, agoraMs) => T`hadouken: ${textoMotivos(motivos, agoraMs)}. Trocar para o Fable gasta mais. ${rodape()}`;
const p2Aviso = (motivos, agoraMs) => `hadouken: guarda ativa (${textoMotivos(motivos, agoraMs)}) e esta sessão está no Fable. O usuário decidiu seguir com ela; /model sonnet gasta menos.`;
const caroSubagente = (perfil) => T`hadouken: ${caroMotivo(perfil)}. Despacho bloqueado. Termine sua tarefa sem abrir esse subagente e relate o bloqueio.`;

const p2Usuario = (motivos, ativas, agoraMs) => T`hadouken: guarda ativa: ${textoMotivos(motivos, agoraMs)}. Esta sessão está no Fable. Troque com /model ou libere com /hadouken:liberar${sufixoLiberar(ativas)}.`;
const p3Usuario = (motivos, ativas, agoraMs) => T`hadouken: guarda ativa: ${textoMotivos(motivos, agoraMs)}. Troca para o Fable bloqueada; libere com /hadouken:liberar${sufixoLiberar(ativas)}.`;
const P4_TEXTO = () => T('hadouken: bloqueado: sessões claude filhas ficam fechadas com a guarda ativa.');
const P5_TEXTO = () => T('hadouken: bloqueado: arquivos do hadouken só o usuário edita.');

const N1_CLAUDE = () => T('hadouken: busca não usa Opus/Fable nem effort alto. Relance o mesmo agente sem model/effort explícitos. Se o usuário quiser mesmo assim, só ele libera com /hadouken:liberar.');
const N2_CLAUDE = () => T('hadouken: este agente existe para ser barato. Use hadouken:implementador ou hadouken:revisor se a tarefa pede mais. Se o usuário quiser mesmo assim, só ele libera com /hadouken:liberar.');
const N_SUBAGENTE = () => T('hadouken: despacho negado pelo roteamento (modelo ou effort caro para esta tarefa). Relance com o agente barato indicado ou termine sem ele e relate.');
const N1_AVISO = 'hadouken (aviso): este despacho de busca usa Opus/Fable ou effort alto; o padrão da paleta para busca é Haiku. O despacho seguiu: numa busca difícil, o modelo maior se justifica.';
const N2_AVISO = 'hadouken (aviso): este agente foi feito para trabalho simples e recebeu Opus/Fable. O despacho seguiu; hadouken:implementador e hadouken:revisor têm instruções para tarefas que pedem mais.';
const A1_CLAUDE = 'hadouken (aviso): despacho em Fable ou effort max, a opção mais cara. O que a justifica é a tarefa de cada agente (segurança, autenticação, dinheiro, arquitetura, ou algo que o Opus já errou), não o lote; sem esse motivo, os próximos saem em Opus. Se o usuário pediu Fable, vale o pedido dele.';
const consumoClaude = (motivos, agoraMs) => `hadouken (aviso): ${textoMotivos(motivos, agoraMs)}. O trabalho segue, com o mesmo modelo, effort e conferência. Daqui em diante, lance só os agentes de que a entrega precisa e evite refazer em lote o que ainda não foi conferido num primeiro.`;
const A2_CLAUDE = 'hadouken (aviso): parece busca em Opus/Fable; hadouken:busca (Haiku) costuma bastar para busca simples.';
const A3_CLAUDE = 'hadouken (aviso): mais de 5 despachos curtos em 10 min; cada agente recomeça sem o contexto da conversa.';
const P5_PROTEGIDO_TEXTO = () => T('hadouken: bloqueado: o hadouken não deixa o Claude editar este arquivo (settings do Claude Code ou o próprio plugin). Mostre a mudança na conversa; o usuário a aplica à mão.');
const P5_GANCHOS_PERGUNTA = () => T('hadouken: o Claude quer acrescentar ganchos ao settings do projeto, sem remover, desligar nem estreitar nenhum. Confira o diff: aprove ou recuse. Vale a partir da próxima sessão.');
const P5_SETTINGS_PROJETO_TEXTO = () => T('hadouken: bloqueado: o hadouken não deixa o Claude mexer em hooks, disableAllHooks, enabledPlugins nem no hadouken nos settings do projeto. Mostre a mudança na conversa; o usuário a aplica à mão. O resto do arquivo segue editável.');
const P5_GRANDE_TEXTO = () => T('hadouken: bloqueado: esta edição passa de 1 MiB e cita settings ou o hadouken; grande assim, o hadouken não a confere. Divida a edição em partes menores.');
const CONFIG_BLOQUEADA_TEXTO = () => T('hadouken: bloqueado: uma mudança em disableAllHooks, enabledPlugins ou hooks nos settings não vale nesta sessão. Se foi o usuário, ela passa a valer na próxima sessão; o Claude não deve repetir a mudança.');
const P4_LIBERAR_TEXTO = () => T('hadouken: bloqueado: uma sessão claude filha não libera a guarda. Pare e pergunte ao usuário; só ele libera, digitando /hadouken:liberar. Se o texto só cita o comando (numa mensagem de commit, por exemplo), use git commit -F <arquivo>.');
const AGENDA_LIBERAR_TEXTO = () => T('hadouken: bloqueado: uma tarefa agendada, um loop ou uma rotina não libera a guarda, não mexe no aprendizado, não muda os limites, a janela de trabalho nem os agentes. Pare e pergunte ao usuário; só ele faz isso, digitando /hadouken:liberar, /hadouken:aprender, /hadouken:limites ou /hadouken:config. Se o texto só cita o comando, tire-o do prompt agendado.');

const JANELA_AGENDA = Object.freeze({ __proto__: null, seven_day: () => T('7 dias'), five_hour: () => T('5 horas') });
const QUANDO_COM_HORA = /^(hoje|amanhã|today|tomorrow|\S+ \d\d\/\d\d|[A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}) (\d\d:\d\d)$/u;
function textoAgendaTrava(motivo, ferramenta, agoraMs) {
  const janela = JANELA_AGENDA[motivo?.trava];
  if (janela === undefined) return null;
  const m = QUANDO_COM_HORA.exec(quandoLocal(motivo.resets_at, agoraMs));
  const ate = m ? T`até o reset de ${m[1]} às ${m[2]}` : T('até a janela voltar a ter folga');
  const [comHora, semHora] = ferramenta === 'CronCreate'
    ? [() => T('Prefira um ScheduleWakeup depois desse horário a um intervalo fixo: cada disparo antes dele gasta cota sem destravar nada.'),
      () => T('Prefira um ScheduleWakeup mais tarde a um intervalo fixo: cada disparo antes da folga gasta cota sem destravar nada.')]
    : [() => T('Agende a próxima volta para depois desse horário (um ScheduleWakeup espera no máximo 1 h; repita a espera).'),
      () => T('Agende a próxima volta para mais tarde (um ScheduleWakeup espera no máximo 1 h; repita a espera).')];
  return T`hadouken: a guarda está travada (janela de ${janela()}) ${ate}; acordar antes disso não destrava nada. ${(m ? comHora : semHora)()}`;
}

function prazo(lib, agoraMs, nomes) {
  const q = quandoLocal(segundos(Date.parse(lib.ate)), agoraMs, nomes);
  return numeroFinito(lib.base7d) ? { q, pontos: `7d ${pct(lib.base7d + lib.tetoPontos7d)}%` } : { q, pontos: null };
}
function extrasUsuario(lib) {
  const fable = lib.solta.includes('fable');
  const caro = lib.solta.includes('despacho-caro');
  if (fable && caro) return T(', com Fable (pode consumir créditos de uso) e despacho caro');
  if (fable) return T(', com Fable (pode consumir créditos de uso)');
  return caro ? T(', com despacho caro') : '';
}
function extrasClaude(lib) {
  const e = [];
  if (lib.solta.includes('fable')) e.push('Fable');
  if (lib.solta.includes('despacho-caro')) e.push('despacho caro');
  return e.length ? `, com ${e.join(' e ')}` : '';
}
function liberado(lib, agoraMs) {
  const { q, pontos } = prazo(lib, agoraMs);
  return T`hadouken: liberado até ${q}${pontos ? T` (ou até ${pontos})` : ''}${extrasUsuario(lib)}.`;
}
function posLiberacao(lib, agoraMs) {
  const { q, pontos } = prazo(lib, agoraMs, QUANDO_PT);
  return `hadouken: o usuário liberou a guarda até ${q}${pontos ? ` ou até ${pontos}` : ''}${extrasClaude(lib)}.`;
}
const recusadoArgs = (maxH) => T`hadouken: nada liberado. Use /hadouken:liberar [Nh | janela | noite] [fable] [caro], com N de 1 a ${inteiro(maxH)}.`;
const RECUSADO_ENTRYPOINT = () => T('hadouken: nada liberado. A liberação só vale digitada pelo usuário numa sessão interativa.');
const RECUSADO_ORIGEM = () => T('hadouken: nada liberado. A liberação só vale digitada pelo usuário na conversa; tarefa agendada, /loop e ferramenta não liberam.');
const NAO_GRAVADO = () => T('hadouken: nada liberado. A liberação não pôde ser gravada.');
const GUARDA_DESLIGADA = () => T('hadouken: guarda de consumo desligada. Nada mais trava por consumo até você digitar /hadouken:liberar on.');
const GUARDA_LIGADA = () => T('hadouken: guarda de consumo ligada de novo.');
const GUARDA_NAO_ALTERADA = () => T('hadouken: nada mudou. O config.json do hadouken não pôde ser lido ou gravado; corrija o arquivo e tente de novo.');

function semanaFable(u, agoraMs, t) {
  const SEM = t.semLeituraFable;
  if (u === null || typeof u !== 'object') return SEM;
  if (!numeroFinito(u.pct) || u.pct < 0 || u.pct > 100 || !numeroFinito(u.idadeMs) || u.idadeMs < 0) return SEM;
  if (u.resetsAtMs !== null && !(numeroFinito(u.resetsAtMs) && u.resetsAtMs > agoraMs)) return SEM;
  if (u.idadeMs <= FRESCA_FABLE_MS) return `${t.semanaFable} ${pct(u.pct)}%`;
  const idade = u.idadeMs < H ? `${Math.floor(u.idadeMs / 60_000)} min` : `${Math.floor(u.idadeMs / H)} h`;
  return `${t.semanaFable} ≥ ${pct(u.pct)}% ${t.leituraDe(idade)}`;
}

function segmentoBarra(o, agoraMs, textos = textosDaBarra('pt')) {
  const t = textos.guarda;
  try {
    if (!o.marcada) return t.semGuarda;
    const partes = [];
    const valendo = o.status !== 'desligada' && o.status !== 'erro';
    if (o.status === 'desligada') partes.push(t.desligada);
    else if (o.status === 'erro') partes.push(t.erro);
    else if (o.status === 'sem-leitura') partes.push(t.semLeitura);
    else if (o.status === 'disparada') partes.push(`${t.guarda}: ${[...new Set(o.ativas.map((k) => (k === 'ilegivel' ? t.ilegivel : ROTULO[k] ?? t.guarda)))].join(' + ')}`);
    if (valendo && o.erroRecente === true) partes.push(t.erro);
    if (valendo && o.liberacao) {
      partes.push(`${t.liberadaAte} ${quandoLocal(segundos(Date.parse(o.liberacao.ate)), agoraMs, textos.quando)}`);
      if (!o.origemConhecida) partes.push(t.semOrigem);
    }
    if (o.fableSessao) {
      const horas = o.config.fableDespachosHoras;
      const n = contarNaJanela(o.despachosFable, horas, agoraMs).length;
      partes.push(t.despachos(n, inteiro(o.config.fableDespachosMax), inteiro(horas)), semanaFable(o.usoFable ?? null, agoraMs, t));
    }
    return partes.join(' · ');
  } catch {
    return t.erro;
  }
}
return { get textoMotivo() { return textoMotivo; }, get textoMotivos() { return textoMotivos; }, get sufixoLiberar() { return sufixoLiberar; }, get p1Claude() { return p1Claude; }, get p1Usuario() { return p1Usuario; }, get p1Subagente() { return p1Subagente; }, get caroMotivo() { return caroMotivo; }, get caroClaude() { return caroClaude; }, get caroUsuario() { return caroUsuario; }, get p1Perguntar() { return p1Perguntar; }, get caroPerguntar() { return caroPerguntar; }, get p3Perguntar() { return p3Perguntar; }, get p2Aviso() { return p2Aviso; }, get caroSubagente() { return caroSubagente; }, get p2Usuario() { return p2Usuario; }, get p3Usuario() { return p3Usuario; }, get P4_TEXTO() { return P4_TEXTO; }, get P5_TEXTO() { return P5_TEXTO; }, get N1_CLAUDE() { return N1_CLAUDE; }, get N2_CLAUDE() { return N2_CLAUDE; }, get N_SUBAGENTE() { return N_SUBAGENTE; }, get N1_AVISO() { return N1_AVISO; }, get N2_AVISO() { return N2_AVISO; }, get A1_CLAUDE() { return A1_CLAUDE; }, get consumoClaude() { return consumoClaude; }, get A2_CLAUDE() { return A2_CLAUDE; }, get A3_CLAUDE() { return A3_CLAUDE; }, get P5_PROTEGIDO_TEXTO() { return P5_PROTEGIDO_TEXTO; }, get P5_GANCHOS_PERGUNTA() { return P5_GANCHOS_PERGUNTA; }, get P5_SETTINGS_PROJETO_TEXTO() { return P5_SETTINGS_PROJETO_TEXTO; }, get P5_GRANDE_TEXTO() { return P5_GRANDE_TEXTO; }, get CONFIG_BLOQUEADA_TEXTO() { return CONFIG_BLOQUEADA_TEXTO; }, get P4_LIBERAR_TEXTO() { return P4_LIBERAR_TEXTO; }, get AGENDA_LIBERAR_TEXTO() { return AGENDA_LIBERAR_TEXTO; }, get textoAgendaTrava() { return textoAgendaTrava; }, get liberado() { return liberado; }, get posLiberacao() { return posLiberacao; }, get recusadoArgs() { return recusadoArgs; }, get RECUSADO_ENTRYPOINT() { return RECUSADO_ENTRYPOINT; }, get RECUSADO_ORIGEM() { return RECUSADO_ORIGEM; }, get NAO_GRAVADO() { return NAO_GRAVADO; }, get GUARDA_DESLIGADA() { return GUARDA_DESLIGADA; }, get GUARDA_LIGADA() { return GUARDA_LIGADA; }, get GUARDA_NAO_ALTERADA() { return GUARDA_NAO_ALTERADA; }, get segmentoBarra() { return segmentoBarra; } };
})();
}

// --- ritmo.js
let v_ritmo_js;
function m_ritmo_js() {
return v_ritmo_js ??= (() => {
const { minutosUteis } = m_janela_js();

const HORA_MS = 3600_000;
const JANELA_H = 168;
const LIMIAR_PONTOS = 10;

const arred = (x) => Math.round(x * 10) / 10;

function calcularRitmo({ usado7d, resetsAt7d, agoraMs, trabalho = null }) {
  const inicioMs = resetsAt7d * 1000 - JANELA_H * HORA_MS;
  const horas = (agoraMs - inicioMs) / HORA_MS;
  const util = trabalho === null ? 0 : minutosUteis(trabalho, inicioMs, resetsAt7d * 1000);
  const razao = util > 0 ? minutosUteis(trabalho, inicioMs, agoraMs) / util : horas / JANELA_H;
  const esperado = arred(Math.min(100, Math.max(0, razao * 100)));
  const desvio = Math.floor(usado7d) - Math.floor(esperado);
  let modo = 'normal';
  if (desvio > LIMIAR_PONTOS) modo = 'economico';
  else if (desvio < -LIMIAR_PONTOS) modo = 'folga';
  return { esperado, desvio, modo };
}
return { get LIMIAR_PONTOS() { return LIMIAR_PONTOS; }, get calcularRitmo() { return calcularRitmo; } };
})();
}

// --- alerta.js
let v_alerta_js;
function m_alerta_js() {
return v_alerta_js ??= (() => {
const { ehObjeto } = n____src_base_js;
const { MAX_SESSOES: MAX_SESSOES_ATIVAS } = m_estado_js();
const { calcularRitmo } = m_ritmo_js();
const { avancarUteis, minutosUteis } = m_janela_js();
const { decimal, horaLocal, quandoLocal, janelaValida, numeroFinito, TOLERANCIA_JANELA_S } = m_util_js();
const { textos } = m_idioma_textos_js();

const T = textos('guarda');

const NOME_MODO = Object.freeze({
  __proto__: null, normal: () => T('normal'), economico: () => T('econômico'), folga: () => T('folga'), 'so-leitura': () => T('só leitura'),
});
const semLeituraNunca = () => T('Consumo ainda sem leitura nesta máquina.');

const DIA_MS = 24 * 3600_000;
const ORDEM_5H = ['ok', 'atencao', 'serializar', 'fechar'];
const RESTRITIVAS_5H = new Set(['atencao', 'serializar', 'fechar']);
const RESTRITIVAS_7D = new Set(['economico', 'so-leitura']);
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

const ALERTAS_VAZIO = Object.freeze({ five_hour: null, seven_day: null, sem_leitura: {}, projecao: {} });

function faixa5h(pct) {
  if (pct >= 90) return 'fechar';
  if (pct >= 80) return 'serializar';
  if (pct >= 70) return 'atencao';
  return 'ok';
}

const MIN_UTEIS_SO_LEITURA_MIN = 120;
const ateOResetTemMinutosUteis = (trabalho, agoraMs, resetMs) => trabalho === null || trabalho === undefined
  || minutosUteis(trabalho, agoraMs, resetMs) >= MIN_UTEIS_SO_LEITURA_MIN;

function faixa7d({ usado, resetsAt, agoraMs, trabalho = null, trabalhoProjecao = trabalho }) {
  const { esperado, desvio, modo } = calcularRitmo({ usado7d: usado, resetsAt7d: resetsAt, agoraMs, trabalho });
  const faixa = usado >= 90 && resetsAt * 1000 - agoraMs > DIA_MS && ateOResetTemMinutosUteis(trabalhoProjecao, agoraMs, resetsAt * 1000) ? 'so-leitura' : modo;
  return { faixa, esperado, desvio };
}

function linhaSemLeitura(ultima, agoraMs, trabalho = null) {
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

const pct = (x) => `${Math.floor(x)}%`;
const RESET_PERTO_MIN = 15;
const minutosAte = (resetsAt, agoraMs) => {
  const ms = resetsAt * 1000 - agoraMs;
  return numeroFinito(ms) ? Math.max(1, Math.floor(ms / 60_000)) : null;
};
const VOLTA_S = 120;
const HORA_MS = 3_600_000;
const idade = (ms) => (numeroFinito(ms) ? `${Math.max(1, Math.floor(ms / HORA_MS))} h` : null);

function em(j, extra = null) {
  const partes = [];
  const lida = j.piso === true ? idade(j.idadeMs) : null;
  if (lida !== null) partes.push(T`leitura de ${lida}`);
  if (extra !== null) partes.push(extra);
  const valor = j.piso === true ? `≥ ${pct(j.used_percentage)}` : pct(j.used_percentage);
  return partes.length === 0 ? valor : `${valor} (${partes.join('; ')})`;
}

function parteRitmo(f7, ritmoH, agoraMs, trabalho = null) {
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

function faixaProjecao(tabela, faltaMs) {
  let faixa = null;
  for (const [nome, limite] of tabela) if (faltaMs <= limite) faixa = nome;
  return faixa;
}

const profundidade = (tabela, faixa) => tabela.findIndex(([nome]) => nome === faixa);

const NOME_FAIXA = /^\d{1,3}h?$/;
function tabelaProjecao(limiares, janela) {
  const t = limiares !== null && typeof limiares === 'object' ? limiares[janela] : undefined;
  const ok = Array.isArray(t) && t.length >= 1 && t.length <= 4
    && t.every((f, i) => Array.isArray(f) && typeof f[0] === 'string' && NOME_FAIXA.test(f[0])
      && numeroFinito(f[1]) && f[1] > 0 && (i === 0 || f[1] < t[i - 1][1]));
  return ok ? t : FAIXAS_PROJECAO[janela];
}

function linhaProjecao(janela, quandoMs, resetsAt, sessoes, agoraMs) {
  const n = Number.isInteger(sessoes) && sessoes >= 2 && sessoes <= MAX_SESSOES_ATIVAS ? T` (${sessoes} sessões ativas)` : '';
  return janela === 'five_hour'
    ? T`hadouken: no ritmo atual${n}, 5h chega a 100% às ${horaLocal(quandoMs / 1000)}, antes do reset das ${horaLocal(resetsAt)}. Para durar mais, peça menos trabalho em paralelo.`
    : T`hadouken: no ritmo atual${n}, 7d chega a 100% ${quandoLocal(quandoMs / 1000, agoraMs)}, antes do reset ${quandoLocal(resetsAt, agoraMs)}. Para durar mais, peça menos trabalho em paralelo.`;
}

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

function avaliarAlertas(entrada) {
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

  try {
    const guardada = Object.hasOwn(novos.projecao, sessionId) ? novos.projecao[sessionId] : null;
    const projecao = avaliarProjecao({ limites: ehObjeto(limites) ? limites : {}, guardada, previsao, sessoesAtivas, agoraMs, limiares });
    if (JSON.stringify(projecao.memoria) !== JSON.stringify(guardada)) {
      delete novos.projecao[sessionId];
      if (projecao.memoria !== null) novos.projecao[sessionId] = projecao.memoria;
    }
    linhas.push(...projecao.linhas);
  } catch {
  }
  return { linhas, novos };
}
return { get ALERTAS_VAZIO() { return ALERTAS_VAZIO; }, get faixa5h() { return faixa5h; }, get faixa7d() { return faixa7d; }, get linhaSemLeitura() { return linhaSemLeitura; }, get parteRitmo() { return parteRitmo; }, get avaliarAlertas() { return avaliarAlertas; } };
})();
}

// --- resumo-local.js
let v_resumo_local_js;
function m_resumo_local_js() {
return v_resumo_local_js ??= (() => {
const { default: path } = n_node_path;
const { gravarJsonAtomico, lerJson, limitesValidos } = m_estado_js();
const { ehObjeto, instante } = n____src_base_js;
const { faixa5h } = m_alerta_js();
const { ultimosLimites } = m_guarda_registros_js();
const { idiomaAtual } = m_idioma_textos_js();
const { TOLERANCIA_JANELA_S, horaLocal, janelaValida, numeroFinito, quandoLocal } = m_util_js();

const ARQ_RESUMO = 'resumo.json';
const RESUMO_MAX = 16 * 1024;
const AVISOS_MAX = 10;
const DIA_MS = 24 * 3_600_000;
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

const jaAvisou = (avisos, nome, faixa, reset) => [faixa, 'fechar'].some((f) => {
  const prefixo = `${nome}-${f}-`;
  return avisos.some((a) => a.id.startsWith(prefixo) && Math.abs(Number(a.id.slice(prefixo.length)) - reset) <= TOLERANCIA_JANELA_S);
});

function montarResumo({ limites, anterior = null, agoraMs, paradas = null }) {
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
    if (!numeroFinito(t) || agoraMs - t > PARADA_DE_NOVO_MS) continue;
    const prefixo = `limite-${tipo}-`;
    if (avisos.some((a) => a.id.startsWith(prefixo) && t - Date.parse(a.em) < PARADA_DE_NOVO_MS)) continue;
    avisos.push({ id: `${prefixo}${Math.floor(t / 1000)}`, em: iso(t), nivel: 'urgente', texto: TEXTO_DA_PARADA[tipo][idioma] });
  }
  return { v: 1, em: iso(agoraMs), limites: saida, avisos: avisos.slice(-AVISOS_MAX) };
}

const semHora = (r) => JSON.stringify([r?.limites, r?.avisos]);

function atualizarResumo({ dir, estado, agoraMs }) {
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
return { get ARQ_RESUMO() { return ARQ_RESUMO; }, get montarResumo() { return montarResumo; }, get atualizarResumo() { return atualizarResumo; } };
})();
}

// --- barrinha.js
let v_barrinha_js;
function m_barrinha_js() {
return v_barrinha_js ??= (() => {
const { numeroFinito } = n____src_base_js;


const CASAS = 8;
const CHEIA = '▰';
const VAZIA = '▱';
const MARCA = '┃';
const PONTOS_POR_CASA = 100 / CASAS;

const noIntervalo = (n) => numeroFinito(n) && n >= 0 && n <= 100;

function cheias(pct) {
  const n = Math.round(pct / PONTOS_POR_CASA);
  if (n === 0 && pct >= 1) return 1;
  if (n === CASAS && pct < 100) return CASAS - 1;
  return n;
}

function barrinha(pct, opcoes) {
  if (!noIntervalo(pct)) return null;
  const n = cheias(pct);
  const casas = CHEIA.repeat(n) + VAZIA.repeat(CASAS - n);
  let marca;
  try {
    marca = opcoes !== null && typeof opcoes === 'object' ? opcoes.marca : undefined;
  } catch {
    marca = undefined;
  }
  if (!noIntervalo(marca)) return casas;
  const k = Math.round(marca / PONTOS_POR_CASA);
  return casas.slice(0, k) + MARCA + casas.slice(k);
}
return { get CASAS() { return CASAS; }, get CHEIA() { return CHEIA; }, get VAZIA() { return VAZIA; }, get MARCA() { return MARCA; }, get barrinha() { return barrinha; } };
})();
}

// --- formato.js
let v_formato_js;
function m_formato_js() {
return v_formato_js ??= (() => {
const { barrinha } = m_barrinha_js();
const { ehObjeto, idValido } = n____src_base_js;
const { textosDaBarra } = m_textos_barra_js();
const { effortValido, GLIFOS_BARRA, numeroFinito, regexOu, sanear } = m_util_js();


const COR = { verde: '\x1b[32m', amarelo: '\x1b[33m', vermelho: '\x1b[31m', fim: '\x1b[0m' };
const SIMBOLO = '≡≡≡◉';
const SIMBOLO_COR = `\x1b[38;5;25m≡\x1b[38;5;26m≡\x1b[38;5;33m≡\x1b[38;5;39m◉${COR.fim}`;
const FAIXAS_CTX = Object.freeze({ amarelo: 70, vermelho: 85 });
const FAIXAS_CACHE = Object.freeze({ amarelo: 50, verde: 80 });
const VENCENDO_S = 600;
const VENCENDO_CURTO_S = 60;
const FOLGA_COLUNAS = 4;
const corCtx = (n, f = FAIXAS_CTX) => (n >= f.vermelho ? 'vermelho' : n >= f.amarelo ? 'amarelo' : 'verde');
const corCache = (n, f = FAIXAS_CACHE) => (n >= f.verde ? 'verde' : n >= f.amarelo ? 'amarelo' : 'vermelho');
const parValido = (o, a, b) => ehObjeto(o) && noIntervalo(o[a], 0, 100) && noIntervalo(o[b], 0, 100) && o[a] < o[b];
const faixasCtx = (f) => (ehObjeto(f) && parValido(f.ctx, 'amarelo', 'vermelho') ? f.ctx : FAIXAS_CTX);
const faixasCache = (f) => (ehObjeto(f) && parValido(f.cache, 'amarelo', 'verde') ? f.cache : FAIXAS_CACHE);
const MAX_MODELO = 40;
const MAX_PROJETO = 24;
const MAX_SESSAO = 40;
const SEM_VALOR = '—';
const SEPARADOR = ' │ ';
const GUARDA_MAX = 120;
const SAUDE_MAX = 24;
const VERSAO = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const noIntervalo = (n, min, max) => numeroFinito(n) && n >= min && n <= max;
const EMOJI = regexOu(String.raw`\p{Emoji_Presentation}`, 'gu', /(?!)/gu);
const colunas = (texto) => [...texto.replace(/\x1b\[[\d;]+m/g, '').replace(EMOJI, '  ')].length;
const pinta = (texto, cor, ligado) => (ligado ? `${COR[cor]}${texto}${COR.fim}` : texto);

const emPontos = (r) => Math.round(r * 1e6) / 1e4;

const PARTES_BARRA = Object.freeze(['versao', 'modelo', 'projeto', 'ctx', 'cache', 'sessao']);

const PARTES_PADRAO = Object.freeze({ versao: false, modelo: true, projeto: true, ctx: true, cache: true, sessao: false });

const marcada = (partes, nome) => (ehObjeto(partes) && typeof partes[nome] === 'boolean' ? partes[nome] : PARTES_PADRAO[nome]);

const emMil = (n) => (noIntervalo(n, 1000, Number.MAX_SAFE_INTEGER) ? `${Math.floor(n / 1000)}k` : null);

const nomeLimpo = (texto, max) => (sanear(texto, max) ?? '').replace(GLIFOS_BARRA, ' ').replace(/ {2,}/g, ' ').trim();

const mesmaPasta = (a, b) => [a, b].map((p) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()).reduce((x, y) => x === y);
function nomeDoProjeto({ workspace, session_name: nomeDaSessao }, casa) {
  const w = ehObjeto(workspace) ? workspace : {};
  const pasta = [w.project_dir, w.current_dir].find((p) => typeof p === 'string');
  if (pasta !== undefined && typeof casa === 'string' && mesmaPasta(pasta, casa)) return { nome: nomeLimpo(nomeDaSessao, MAX_SESSAO), daPasta: false };
  return { nome: nomeLimpo(pasta?.split(/[\\/]/).findLast((p) => p !== ''), MAX_PROJETO), daPasta: true };
}

function tokensRestantes(janela, usado) {
  const total = janela.total_input_tokens;
  if (usado < 1 || !noIntervalo(total, 1, Number.MAX_SAFE_INTEGER)) return null;
  const limite = (total * 100) / usado;
  const teto = janela.context_window_size;
  const cabe = noIntervalo(teto, total, Number.MAX_SAFE_INTEGER) ? Math.min(limite, teto) : limite;
  return `${Math.floor(Math.round(cabe - total) / 1000)}k`;
}

function segmentoCtx(janela, faixas, completo, t) {
  const usado = ehObjeto(janela) ? janela.used_percentage : undefined;
  if (!noIntervalo(usado, 0, 100)) return null;
  const restam = tokensRestantes(janela, usado);
  const texto = restam === null ? `${100 - Math.floor(usado)}% ${t.livre}` : `${restam}${completo ? ` ${t.ateCompactar}` : ''}`;
  return { texto: `${t.contexto} ${completo ? `${barrinha(100 - usado)} · ` : ''}${texto}`, cor: corCtx(Math.floor(usado), faixas) };
}

function segmentoCache(c, faixas, agoraMs, t) {
  if (!ehObjeto(c)) return null;
  const restaS = numeroFinito(agoraMs) && numeroFinito(c.expires_at) && c.expires_at > 0 ? c.expires_at - agoraMs / 1000 : Infinity;
  if (restaS <= 0) {
    const regrava = emMil(c.recache_tokens_if_cold);
    return { texto: `${t.cache} ${t.vencido}${regrava ? ` · ${t.regrava} ${regrava}` : ''}`, cor: 'amarelo' };
  }
  const acerto = noIntervalo(c.hit_ratio, 0, 1) ? Math.floor(emPontos(c.hit_ratio)) : null;
  const vence = restaS <= (c.ttl === '5m' ? VENCENDO_CURTO_S : VENCENDO_S) ? t.venceEm(Math.ceil(restaS / 60)) : null;
  const texto = [acerto === null ? null : `${acerto}%`, vence].filter(Boolean).join(' · ');
  if (texto === '') return null;
  const cor = acerto === null || c.misses === 0 ? 'verde' : corCache(acerto, faixas);
  return { texto: `${t.cache} ${texto}`, cor: cor === 'verde' && vence ? 'amarelo' : cor };
}

const MARCAS_VALIDAS = Object.freeze(['↑ effort high']);

function avisos({ guarda, saude, marca, sessao, partes: caixas }, t) {
  const partes = [];
  const g = typeof guarda === 'string' && guarda.length > 0 ? sanear(guarda, GUARDA_MAX) : null;
  if (g) partes.push(g);

  const s = typeof saude === 'string' && saude.length > 0 ? sanear(saude, SAUDE_MAX)?.replace(GLIFOS_BARRA, ' ').trim() : null;
  if (s) partes.push(s);

  if (MARCAS_VALIDAS.includes(marca)) partes.push(t.marcas[marca]);

  if (marcada(caixas, 'sessao') && idValido(sessao)) partes.push(sessao);
  return partes;
}

function abertura({ versao, casa, partes: caixas }, entrada, ligado) {
  const comVersao = marcada(caixas, 'versao') && typeof versao === 'string' && VERSAO.test(versao);
  const marcaVersao = comVersao ? `${ligado ? SIMBOLO_COR : SIMBOLO} HADOUKEN ${versao}` : null;
  const { nome, daPasta } = marcada(caixas, 'projeto') ? nomeDoProjeto(entrada, casa) : { nome: '' };
  const repetido = comVersao && daPasta && /hadouken/i.test(nome);
  return { marcaVersao, projeto: nome === '' || repetido ? null : nome };
}

function formatarBarra(opcoes) {
  try {
    const dados = opcoes ?? {};
    const { entrada, cor, faixas, partes: caixas, agoraMs, largura } = dados;
    const e = ehObjeto(entrada) ? entrada : {};
    const ligado = cor === true;
    const t = textosDaBarra(dados.idioma);

    const nome = nomeLimpo(ehObjeto(e.model) ? e.model.display_name : undefined, MAX_MODELO) || SEM_VALOR;
    const effort = effortValido(e.effort);
    const { marcaVersao, projeto } = abertura(dados, e, ligado);
    const cache = marcada(caixas, 'cache') ? segmentoCache(e.prompt_cache, faixasCache(faixas), agoraMs, t) : null;
    const fim = [cache && pinta(cache.texto, cache.cor, ligado), ...avisos(dados, t)];
    const modelo = marcada(caixas, 'modelo') ? [nome, effort && `${t.esforco}: ${t.esforcos[effort]}`].filter(Boolean).join(' · ') : null;

    const cabe = (texto) => !(numeroFinito(largura) && largura > 0) || colunas(texto) <= largura - FOLGA_COLUNAS;
    const junta = (segmentos) => segmentos.filter(Boolean).join(SEPARADOR);
    const cheiaOuCurta = (monta) => (cabe(monta(true)) ? monta(true) : monta(false));
    const comRotulo = junta([marcaVersao, modelo && `${t.modelo}: ${modelo}`, projeto && `${t.projeto}: ${projeto}`]);
    const onde = cabe(comRotulo) ? comRotulo : cheiaOuCurta((tudo) => junta([marcaVersao, modelo, tudo && projeto]));
    const como = cheiaOuCurta((tudo) => {
      const ctx = marcada(caixas, 'ctx') ? segmentoCtx(e.context_window, faixasCtx(faixas), tudo, t) : null;
      return junta([ctx && pinta(ctx.texto, ctx.cor, ligado), ...fim]);
    });
    return [onde, como].filter(Boolean).join('\n');
  } catch {
    return '';
  }
}
return { get PARTES_BARRA() { return PARTES_BARRA; }, get PARTES_PADRAO() { return PARTES_PADRAO; }, get MARCAS_VALIDAS() { return MARCAS_VALIDAS; }, get formatarBarra() { return formatarBarra; } };
})();
}

// --- roteamento/fila.js
let v_roteamento_fila_js;
function m_roteamento_fila_js() {
return v_roteamento_fila_js ??= (() => {
const { default: fs } = n_node_fs;
const { default: path } = n_node_path;
const { idValido } = n____src_base_js;
const { lerJson, gravarJsonAtomico } = m_estado_js();

const DIR_SESSOES = 'roteamento-sessoes';
const INTERVALO_MS = 30 * 60_000;
const VELHO_MS = 24 * 3_600_000;
const APAGAR_MAX = 50;

const TEXTOS = Object.freeze({
  'effort-high': Object.freeze({ linha: 'hadouken: sinais de dificuldade nas últimas respostas (comando falhando de novo ou edição desfeita). O usuário pode subir o effort com /effort high.', marca: '↑ effort high' }),
  O1: Object.freeze({ linha: 'hadouken: o mesmo arquivo grande foi lido inteiro várias vezes; o Read aceita offset e limit, e o Grep acha o trecho.', marca: null }),
  O2: Object.freeze({ linha: 'hadouken: um comando devolveu mais de 30 KB; filtrada ou gravada em arquivo, a saída ocupa menos contexto.', marca: null }),
});

const arquivo = (dir, id) => path.join(dir, DIR_SESSOES, `${id}.json`);

function gravado(dir, id, agoraMs) {
  const lido = lerJson(arquivo(dir, id), 4096);
  if (!lido.ok || lido.valor === null || typeof lido.valor !== 'object') return null;
  const { em, chave } = lido.valor;
  if (!Number.isSafeInteger(em) || em > agoraMs || !Object.hasOwn(TEXTOS, chave)) return null;
  return { em, chave };
}

function limparVelhos(dir, agoraMs) {
  try {
    const pasta = path.join(dir, DIR_SESSOES);
    let n = 0;
    for (const nome of fs.readdirSync(pasta)) {
      if (n >= APAGAR_MAX) break;
      const p = path.join(pasta, nome);
      try {
        const st = fs.lstatSync(p);
        if (st.isFile() && agoraMs - st.mtimeMs > VELHO_MS) { fs.unlinkSync(p); n++; }
      } catch { /* segue para o próximo */ }
    }
  } catch { /* pasta ausente: nada a limpar */ }
}

function escolher(entrada) {
  try {
    const { dir, sessionId, candidatas, agoraMs } = entrada;
    if (typeof dir !== 'string' || !idValido(sessionId) || !Array.isArray(candidatas) || !Number.isFinite(agoraMs)) return null;
    limparVelhos(dir, agoraMs);
    const antes = gravado(dir, sessionId, agoraMs);
    if (antes !== null && agoraMs - antes.em < INTERVALO_MS) return null;
    const c = candidatas
      .filter((x) => x !== null && typeof x === 'object' && Object.hasOwn(TEXTOS, x.chave) && Number.isFinite(x.economia))
      .sort((a, b) => b.economia - a.economia)
      .find((x) => x.chave !== antes?.chave);
    if (c === undefined) return null;
    fs.mkdirSync(path.join(dir, DIR_SESSOES), { recursive: true });
    if (!gravarJsonAtomico(arquivo(dir, sessionId), { em: agoraMs, chave: c.chave }, { compacto: true }).ok) return null;
    return { chave: c.chave, linha: TEXTOS[c.chave].linha, marca: TEXTOS[c.chave].marca };
  } catch {
    return null;
  }
}

function marcaDaSessao(dir, sessionId, agoraMs) {
  try {
    if (typeof dir !== 'string' || !idValido(sessionId)) return null;
    const g = gravado(dir, sessionId, agoraMs);
    return g !== null && agoraMs - g.em < INTERVALO_MS ? TEXTOS[g.chave].marca : null;
  } catch {
    return null;
  }
}
return { get DIR_SESSOES() { return DIR_SESSOES; }, get TEXTOS() { return TEXTOS; }, get escolher() { return escolher; }, get marcaDaSessao() { return marcaDaSessao; } };
})();
}

// --- roteamento/config.js
let v_roteamento_config_js;
function m_roteamento_config_js() {
return v_roteamento_config_js ??= (() => {
const { default: path } = n_node_path;
const { ehObjeto } = n____src_base_js;
const { lerJson } = m_estado_js();
const { gravarConfigTravado } = m_config_trava_js();
const { ARQ_CONFIG } = m_guarda_config_js();
const { textos } = m_idioma_textos_js();

const T = textos('guarda');
const CONFIG_MAX_BYTES = 64 * 1024;
const PADRAO_ROTEAMENTO = Object.freeze({
  negarN1: false, negarN2: false, avisos: true, sugerirSessao: true,
  otimizacoes: Object.freeze({ leiturasRepetidas: true, saidaGrande: true, mcpOciosos: true, contextoFixo: true }),
  subir: Object.freeze({}),
});
const proprio = (o, k) => (ehObjeto(o) && Object.hasOwn(o, k) ? o[k] : undefined);
const copia = () => ({ ...PADRAO_ROTEAMENTO, otimizacoes: { ...PADRAO_ROTEAMENTO.otimizacoes }, subir: {} });
const AGENTE_SUBIDA = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,63}$/;
const FAMILIAS_SUBIDA = new Set(['haiku', 'sonnet', 'opus']);

function roteamentoDaConfig(valor) {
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

function gravarSubida(dir, agente, familia, opcoes) {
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

function removerSubida(dir, agente, opcoes) {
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

function lerConfigRoteamento(dir) {
  try {
    if (typeof dir !== 'string') return { config: copia(), avisos: [] };
    const lido = lerJson(path.join(dir, ARQ_CONFIG), CONFIG_MAX_BYTES);
    if (!lido.ok) return lido.motivo === 'ausente' ? { config: copia(), avisos: [] } : { config: copia(), avisos: [T('config.json ilegível: roteamento com os padrões')] };
    return roteamentoDaConfig(lido.valor);
  } catch {
    return { config: copia(), avisos: [] };
  }
}
return { get PADRAO_ROTEAMENTO() { return PADRAO_ROTEAMENTO; }, get AGENTE_SUBIDA() { return AGENTE_SUBIDA; }, get roteamentoDaConfig() { return roteamentoDaConfig; }, get gravarSubida() { return gravarSubida; }, get removerSubida() { return removerSubida; }, get lerConfigRoteamento() { return lerConfigRoteamento; } };
})();
}

// --- qualidade/projeto.js
let v_qualidade_projeto_js;
function m_qualidade_projeto_js() {
return v_qualidade_projeto_js ??= (() => {
const { default: fs } = n_node_fs;
const { default: path } = n_node_path;

const GIT_MAX_BYTES = 4_096;
const NIVEIS_MAX = 64;

function principalDaCopia(arquivoGit, pasta) {
  if (fs.statSync(arquivoGit).size > GIT_MAX_BYTES) return pasta;
  const m = /^gitdir:\s*(.+?)\s*$/m.exec(fs.readFileSync(arquivoGit, 'utf8'));
  if (m === null) return pasta;
  const alvo = path.resolve(pasta, m[1]);
  const pai = path.dirname(alvo);
  if (path.basename(pai) !== 'worktrees' || path.basename(path.dirname(pai)) !== '.git') return pasta;
  return path.dirname(path.dirname(pai));
}

function raizDoProjeto(cwd) {
  if (typeof cwd !== 'string' || !path.isAbsolute(cwd)) return null;
  const inicio = path.resolve(cwd);
  let pasta = inicio;
  for (let i = 0; i < NIVEIS_MAX; i++) {
    const git = path.join(pasta, '.git');
    try {
      const st = fs.statSync(git, { throwIfNoEntry: false });
      if (st?.isDirectory()) return pasta;
      if (st?.isFile()) return principalDaCopia(git, pasta);
    } catch {
      return inicio;
    }
    const acima = path.dirname(pasta);
    if (acima === pasta) return inicio;
    pasta = acima;
  }
  return inicio;
}

const chave = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));

const mesmoProjeto = (a, b) => chave(a) === chave(b);
return { get raizDoProjeto() { return raizDoProjeto; }, get mesmoProjeto() { return mesmoProjeto; } };
})();
}

// --- qualidade/config.js
let v_qualidade_config_js;
function m_qualidade_config_js() {
return v_qualidade_config_js ??= (() => {
const { ehObjeto } = n____src_base_js;
const { gravarConfigTravado } = m_config_trava_js();
const { mesmoProjeto, raizDoProjeto } = m_qualidade_projeto_js();

const RECURSOS = Object.freeze({ praticas: 'praticasDesligadas', catraca: 'catracaDesligada' });
const PROJETOS_MAX = 500;
const CAMINHO_MAX = 4_096;

function projetosDesligados(json, recurso) {
  if (!Object.hasOwn(RECURSOS, recurso) || !ehObjeto(json)) return [];
  const lista = Object.hasOwn(json, RECURSOS[recurso]) ? json[RECURSOS[recurso]] : null;
  if (!Array.isArray(lista)) return [];
  return lista.slice(0, PROJETOS_MAX).filter((p) => typeof p === 'string' && p.length > 0 && p.length <= CAMINHO_MAX);
}

function desligadoNoProjeto(json, recurso, cwd) {
  const raiz = raizDoProjeto(cwd);
  return raiz !== null && projetosDesligados(json, recurso).some((p) => mesmoProjeto(p, raiz));
}

function gravarNoProjeto(dir, { recurso, ligar, cwd }, { versao, agoraMs }) {
  const raiz = raizDoProjeto(cwd);
  if (raiz === null || !Object.hasOwn(RECURSOS, recurso)) return { ok: false, motivo: 'sem-projeto' };
  return gravarConfigTravado(dir, { versao, agoraMs }, (json) => {
    const outros = projetosDesligados(json, recurso).filter((p) => !mesmoProjeto(p, raiz));
    const lista = ligar ? outros : [...outros, raiz].slice(-PROJETOS_MAX);
    const { [RECURSOS[recurso]]: _antes, ...resto } = json;
    return lista.length === 0 ? resto : { ...resto, [RECURSOS[recurso]]: lista };
  });
}
return { get RECURSOS() { return RECURSOS; }, get projetosDesligados() { return projetosDesligados; }, get desligadoNoProjeto() { return desligadoNoProjeto; }, get gravarNoProjeto() { return gravarNoProjeto; } };
})();
}

// --- config/tabela.js
let v_config_tabela_js;
function m_config_tabela_js() {
return v_config_tabela_js ??= (() => {
const { CAMPOS, PADRAO_GUARDA } = m_guarda_config_js();
const { PADRAO_ROTEAMENTO } = m_roteamento_config_js();
const { textos } = m_idioma_textos_js();

const T = textos('config');


const GUARDA = Object.freeze({
  teto5h: [() => T('Teto da janela de 5 h'), '%', 'maior'],
  horizonte5hMin: [() => T('Horizonte da projeção de 5 h'), 'min', 'menor'],
  margemReset5hMin: [() => T('Margem antes do reset de 5 h'), 'min', 'maior'],
  teto7d: [() => T('Teto da semana'), '%', 'maior'],
  horizonte7dH: [() => T('Horizonte da projeção da semana'), 'h', 'menor'],
  fableDespachosMax: [() => T('Despachos Fable por janela'), 'despachos', 'maior'],
  fableDespachosHoras: [() => T('Janela dos despachos Fable'), 'h', 'menor'],
  liberacaoPadraoH: [() => T('Liberação padrão'), 'h', 'maior'],
  liberacaoMaxH: [() => T('Liberação máxima'), 'h', 'maior'],
  liberacaoTetoPontos7d: [() => T('Pontos de liberação na semana'), 'pontos', 'maior'],
  fableTetoPct: [() => T('Teto da semana do Fable'), '%', 'maior'],
});

const UNIDADES = Object.freeze({ despachos: () => T('despachos'), pontos: () => T('pontos') });

const inteiro = (id, caminho, grupo, rotulo, unidade, min, max, padrao, frouxo) => Object.freeze({
  id, caminho: Object.freeze(caminho), grupo,
  get rotulo() { return rotulo(); },
  get unidade() { return Object.hasOwn(UNIDADES, unidade) ? UNIDADES[unidade]() : unidade; },
  tipo: 'inteiro', min, max, padrao, frouxo,
});
const booleano = (id, caminho, grupo, rotulo, padrao, frouxo = null) => Object.freeze({
  id, caminho: Object.freeze(caminho), grupo,
  get rotulo() { return rotulo(); },
  unidade: '', tipo: 'booleano', padrao, frouxo,
});

const opcao = ({ rotulo, opcoes, ...item }) => Object.freeze({
  ...item,
  get rotulo() { return rotulo(); },
  get opcoes() { return Object.freeze(opcoes()); },
  unidade: '', tipo: 'opcao', frouxo: null,
});

const ITENS = Object.freeze([
  booleano('guarda.ligada', ['guarda', 'ligada'], 'guarda', () => T('Guarda ligada'), PADRAO_GUARDA.ligada, 'desligar'),
  booleano('guarda.interromper', ['guarda', 'interromper'], 'guarda', () => T('Parar o trabalho por cota'), PADRAO_GUARDA.interromper, 'desligar'),
  booleano('guarda.perguntar', ['guarda', 'perguntar'], 'guarda', () => T('Perguntar em vez de bloquear'), PADRAO_GUARDA.perguntar, 'ligar'),
  ...CAMPOS.map(([chave, caminho, rotulo, min, max]) => {
    const [nome, unidade, frouxo] = GUARDA[chave];
    return inteiro(`guarda.${rotulo}`, ['guarda', ...caminho], 'guarda', nome, unidade, min, max, PADRAO_GUARDA[chave], frouxo);
  }),
  inteiro('barra.ctx.amarelo', ['barra', 'ctx', 'amarelo'], 'barra', () => T('Contexto: amarelo a partir de'), '%', 30, 95, 70, 'maior'),
  inteiro('barra.ctx.vermelho', ['barra', 'ctx', 'vermelho'], 'barra', () => T('Contexto: vermelho a partir de'), '%', 40, 99, 85, 'maior'),
  inteiro('barra.cache.amarelo', ['barra', 'cache', 'amarelo'], 'barra', () => T('Cache: amarelo a partir de'), '%', 10, 90, 50, 'menor'),
  inteiro('barra.cache.verde', ['barra', 'cache', 'verde'], 'barra', () => T('Cache: verde a partir de'), '%', 20, 99, 80, 'menor'),
  booleano('barra.mostrar.modelo', ['barra', 'mostrar', 'modelo'], 'barra', () => T('Barra: mostrar modelo'), true),
  booleano('barra.mostrar.projeto', ['barra', 'mostrar', 'projeto'], 'barra', () => T('Barra: mostrar nome do projeto'), true),
  booleano('barra.mostrar.ctx', ['barra', 'mostrar', 'ctx'], 'barra', () => T('Barra: mostrar contexto'), true),
  booleano('barra.mostrar.cache', ['barra', 'mostrar', 'cache'], 'barra', () => T('Barra: mostrar cache'), true),
  booleano('barra.mostrar.sessao', ['barra', 'mostrar', 'sessao'], 'barra', () => T('Barra: mostrar id da sessão'), false),
  booleano('barra.mostrar.versao', ['barra', 'mostrar', 'versao'], 'barra', () => T('Barra: mostrar versão'), false),
  inteiro('alertas.projecao5hMin.0', ['alertas', 'projecao5hMin', 0], 'alertas', () => T('Projeção de 5 h: primeiro aviso'), 'min', 10, 180, 60, 'menor'),
  inteiro('alertas.projecao5hMin.1', ['alertas', 'projecao5hMin', 1], 'alertas', () => T('Projeção de 5 h: segundo aviso'), 'min', 5, 120, 30, 'menor'),
  inteiro('alertas.projecao7dH', ['alertas', 'projecao7dH'], 'alertas', () => T('Projeção da semana: aviso'), 'h', 1, 72, 24, 'menor'),
  booleano('alertas.compactacoes', ['alertas', 'compactacoes'], 'alertas', () => T('Avisar compactações repetidas'), true),
  booleano('alertas.pedidos', ['alertas', 'pedidos'], 'alertas', () => T('Devolver seus pedidos após cada resumo'), true),
  booleano('alertas.consumoAoClaude', ['alertas', 'consumoAoClaude'], 'alertas', () => T('Contar ao Claude quando a cota aperta'), true),
  booleano('alertas.dicas', ['alertas', 'dicas'], 'alertas', () => T('Mostrar dicas de boas práticas'), true),
  booleano('alertas.resumoLocal', ['alertas', 'resumoLocal'], 'alertas', () => T('Gravar resumo do consumo para outro programa'), false),
  booleano('qualidade.praticas', ['qualidade', 'praticas'], 'qualidade', () => T('Práticas de engenharia herdadas'), true),
  booleano('qualidade.cards', ['qualidade', 'cards'], 'qualidade', () => T('Cards que explicam a prática usada'), true),
  booleano('qualidade.cardsCurtos', ['qualidade', 'cardsCurtos'], 'qualidade', () => T('Cards de uma linha só'), false),
  booleano('qualidade.catraca', ['qualidade', 'catraca'], 'qualidade', () => T('Avisar quando o código piora'), true),
  booleano('qualidade.modelos', ['qualidade', 'modelos'], 'qualidade', () => T('Avisar agente em modelo antigo'), true),
  opcao({
    id: 'geral.idioma', caminho: ['geral', 'idioma'], grupo: 'geral', rotulo: () => T('Idioma do Hadouken'),
    opcoes: () => ({ sistema: T('o do sistema'), pt: T('português'), en: T('inglês') }), padrao: 'sistema',
  }),
  booleano('painel.avisarVersaoNova', ['painel', 'avisarVersaoNova'], 'painel', () => T('Avisar versão nova'), true),
  booleano('painel.animarLogo', ['painel', 'animarLogo'], 'painel', () => T('Animar o logo'), true),
  booleano('aprendizado.ligado', ['aprendizado', 'ligado'], 'aprendizado', () => T('Aprendizado ligado'), true),
  booleano('roteamento.negarN1', ['roteamento', 'negarN1'], 'roteamento', () => T('Bloquear modelo forte em busca (N1)'), PADRAO_ROTEAMENTO.negarN1, 'desligar'),
  booleano('roteamento.negarN2', ['roteamento', 'negarN2'], 'roteamento', () => T('Bloquear modelo forte em agente simples (N2)'), PADRAO_ROTEAMENTO.negarN2, 'desligar'),
  booleano('roteamento.avisos', ['roteamento', 'avisos'], 'roteamento', () => T('Roteamento: avisos'), PADRAO_ROTEAMENTO.avisos),
  booleano('roteamento.sugerirSessao', ['roteamento', 'sugerirSessao'], 'roteamento', () => T('Roteamento: sugerir sessão'), PADRAO_ROTEAMENTO.sugerirSessao),
  ...[
    ['leiturasRepetidas', () => T('Otimização: arquivo lido várias vezes')],
    ['saidaGrande', () => T('Otimização: comando com saída enorme')],
    ['mcpOciosos', () => T('Otimização: servidores MCP parados')],
    ['contextoFixo', () => T('Otimização: contexto fixo caro')],
  ].map(([chave, rotulo]) => booleano(`roteamento.otimizacoes.${chave}`, ['roteamento', 'otimizacoes', chave], 'roteamento', rotulo, PADRAO_ROTEAMENTO.otimizacoes[chave])),
  booleano('protecoes.sessaoFilha', ['protecoes', 'sessaoFilha'], 'protecoes', () => T('Bloquear sessão claude filha'), true, 'desligar'),
  booleano('protecoes.arquivos', ['protecoes', 'arquivos'], 'protecoes', () => T('Proteger os arquivos do hadouken'), true, 'desligar'),
  booleano('protecoes.hooks', ['protecoes', 'hooks'], 'protecoes', () => T('Segurar mudança de hooks'), true, 'desligar'),
  booleano('protecoes.agenda', ['protecoes', 'agenda'], 'protecoes', () => T('Bloquear liberar por tarefa agendada'), true, 'desligar'),
  booleano('saude.ligado', ['saude', 'ligado'], 'saude', () => T('Saúde do PC ligada'), true, 'desligar'),
  inteiro('saude.ram.amarelo', ['saude', 'ram', 'amarelo'], 'saude', () => T('RAM: aviso a partir de'), '%', 50, 98, 85, 'maior'),
  inteiro('saude.ram.vermelho', ['saude', 'ram', 'vermelho'], 'saude', () => T('RAM: modo leve a partir de'), '%', 55, 99, 93, 'maior'),
  booleano('saude.liberarProprios', ['saude', 'liberarProprios'], 'saude', () => T('Encerrar processos órfãos do hadouken'), true, 'desligar'),
  inteiro('saude.gpu.max', ['saude', 'gpu', 'max'], 'saude', () => T('GPU: aviso a partir de'), '°C', 60, 105, 85, 'maior'),
  inteiro('saude.cpu.max', ['saude', 'cpu', 'max'], 'saude', () => T('CPU: aviso a partir de'), '°C', 60, 105, 90, 'maior'),
  inteiro('saude.bateria.min', ['saude', 'bateria', 'min'], 'saude', () => T('Bateria: aviso abaixo de'), '%', 5, 50, 15, 'menor'),
  inteiro('saude.disco.minGB', ['saude', 'disco', 'minGB'], 'saude', () => T('Disco: aviso abaixo de'), 'GB', 1, 100, 5, 'menor'),
  booleano('saude.tetoHooks', ['saude', 'tetoHooks', 'ligado'], 'saude', () => T('Teto de tempo dos hooks'), true, 'desligar'),
  inteiro('saude.tetoHooks.ms', ['saude', 'tetoHooks', 'ms'], 'saude', () => T('Teto de tempo dos hooks'), 'ms', 10, 500, 40, 'maior'),
  booleano('saude.compat', ['saude', 'compat'], 'saude', () => T('Checar compatibilidade'), true, 'desligar'),
  booleano('saude.conflitos', ['saude', 'conflitos'], 'saude', () => T('Checar conflitos com outros plugins'), true, 'desligar'),
  booleano('saude.limpeza', ['saude', 'limpeza', 'ligada'], 'saude', () => T('Limpeza dos dados antigos'), true, 'desligar'),
  inteiro('saude.limpeza.mb', ['saude', 'limpeza', 'mb'], 'saude', () => T('Limpeza: teto dos dados'), 'MB', 10, 1000, 50, 'maior'),
  booleano('saude.economia', ['saude', 'economia'], 'saude', () => T('Relatório de economia'), true, 'desligar'),
]);

const PARES = Object.freeze([
  Object.freeze(['barra.ctx.amarelo', 'barra.ctx.vermelho', true]),
  Object.freeze(['barra.cache.amarelo', 'barra.cache.verde', true]),
  Object.freeze(['alertas.projecao5hMin.1', 'alertas.projecao5hMin.0', true]),
  Object.freeze(['guarda.liberacao.padraoH', 'guarda.liberacao.maxH', false]),
  Object.freeze(['saude.ram.amarelo', 'saude.ram.vermelho', true]),
]);

const ITEM = Object.freeze(Object.fromEntries(ITENS.map((i) => [i.id, i])));
return { get ITENS() { return ITENS; }, get PARES() { return PARES; }, get ITEM() { return ITEM; } };
})();
}

// --- config/ler.js
let v_config_ler_js;
function m_config_ler_js() {
return v_config_ler_js ??= (() => {
const { default: path } = n_node_path;
const { ehObjeto } = n____src_base_js;
const { lerJson } = m_estado_js();
const { lerAperto } = m_guarda_aperto_js();
const { CAMPOS, guardaDaConfig } = m_guarda_config_js();
const { roteamentoDaConfig } = m_roteamento_config_js();
const { desligadoNoProjeto } = m_qualidade_config_js();
const { textos } = m_idioma_textos_js();
const { ITEM, ITENS, PARES } = m_config_tabela_js();
const { ARQ_CONFIG, CONFIG_MAX_BYTES, versaoConfig } = m_config_trava_js();


const T = textos('config');

const HORA_MS = 3_600_000;
const MIN_MS = 60_000;

function proprio(o, k) {
  if (typeof k === 'number') return Array.isArray(o) && k < o.length ? o[k] : undefined;
  return ehObjeto(o) && Object.hasOwn(o, k) ? o[k] : undefined;
}
const doItem = (id) => (typeof id === 'string' && Object.hasOwn(ITEM, id) ? ITEM[id] : null);

const CHAVE_GUARDA = Object.freeze({
  'guarda.ligada': 'ligada',
  'guarda.interromper': 'interromper',
  'guarda.perguntar': 'perguntar',
  ...Object.fromEntries(CAMPOS.map(([chave, , rotulo]) => [`guarda.${rotulo}`, chave])),
});
const CHAVE_APERTO = Object.freeze({ 'guarda.teto7d': 'teto7d', 'guarda.fable.tetoPct': 'fableTetoPct' });

function valido(item, v) {
  if (item.tipo === 'booleano') return typeof v === 'boolean';
  if (item.tipo === 'opcao') return typeof v === 'string' && Object.hasOwn(item.opcoes, v);
  return Number.isInteger(v) && v >= item.min && v <= item.max;
}

function textoDoErro(item) {
  if (item.tipo === 'booleano') return T`${item.rotulo} precisa ser ligado ou desligado`;
  if (item.tipo === 'opcao') return T`${item.rotulo} precisa ser ${Object.keys(item.opcoes).join(', ')}`;
  return T`${item.rotulo} fora da faixa ${item.min}–${item.max}`;
}

const formatar = (item, v) => (item.tipo === 'booleano' ? (v ? T('ligado') : T('desligado')) : String(v));

function valoresDe(json) {
  const valores = {};
  const avisos = [];
  const guarda = guardaDaConfig(json);
  const roteamento = roteamentoDaConfig(json);
  avisos.push(...guarda.avisos, ...roteamento.avisos);
  for (const item of ITENS) {
    if (item.grupo === 'guarda') valores[item.id] = guarda.config[CHAVE_GUARDA[item.id]];
    else if (item.grupo === 'roteamento') valores[item.id] = item.caminho.slice(1).reduce((v, parte) => v[parte], roteamento.config);
    else {
      let v = json;
      for (const parte of item.caminho) v = proprio(v, parte);
      if (v === undefined) valores[item.id] = item.padrao;
      else if (valido(item, v)) valores[item.id] = v;
      else {
        valores[item.id] = item.padrao;
        avisos.push(T`config.json: ${item.id} inválido, usando ${formatar(item, item.padrao)}`);
      }
    }
  }
  for (const [menor, maior, estrito] of PARES) {
    if (ITEM[menor].grupo === 'guarda') continue;
    const a = valores[menor];
    const b = valores[maior];
    if (estrito ? a < b : a <= b) continue;
    valores[menor] = ITEM[menor].padrao;
    valores[maior] = ITEM[maior].padrao;
    avisos.push(T`config.json: ${ITEM[maior].rotulo} precisa ser maior que ${ITEM[menor].rotulo}, usando os padrões`);
  }
  return { valores, avisos };
}

function lerArquivo(dir) {
  const versao = versaoConfig(dir);
  if (versao === 'ausente') return { json: null, versao, avisos: [] };
  const lido = versao === 'ilegivel' ? { ok: false } : lerJson(path.join(dir, ARQ_CONFIG), CONFIG_MAX_BYTES);
  if (!lido.ok) return { json: null, versao: 'ilegivel', avisos: [T('config.json ilegível: usando os padrões')] };
  return { json: lido.valor, versao, avisos: [] };
}

function lerConfiguracao(dir) {
  try {
    const a = lerArquivo(dir);
    const { valores, avisos } = valoresDe(a.json);
    const aperto = lerAperto(dir);
    const itens = ITENS.map((i) => ({
      id: i.id, grupo: i.grupo, rotulo: i.rotulo, unidade: i.unidade, tipo: i.tipo,
      min: i.min ?? null, max: i.max ?? null, opcoes: i.opcoes ?? null, padrao: i.padrao, valor: valores[i.id], frouxo: i.frouxo ?? null,
      aperto: Object.hasOwn(CHAVE_APERTO, i.id) && Number.isInteger(aperto[CHAVE_APERTO[i.id]]) ? aperto[CHAVE_APERTO[i.id]] : null,
    }));
    return { itens, versao: a.versao, avisos: [...a.avisos, ...avisos] };
  } catch {
    const itens = ITENS.map((i) => ({
      id: i.id, grupo: i.grupo, rotulo: i.rotulo, unidade: i.unidade, tipo: i.tipo,
      min: i.min ?? null, max: i.max ?? null, opcoes: i.opcoes ?? null, padrao: i.padrao, valor: i.padrao, frouxo: i.frouxo ?? null, aperto: null,
    }));
    return { itens, versao: 'ilegivel', avisos: [T('config.json ilegível: usando os padrões')] };
  }
}

const efetivo = (l) => (l.aperto !== null && l.aperto < l.valor ? l.aperto : l.valor);

function afrouxa(item, antes, depois) {
  if (item.frouxo === 'maior') return depois > antes;
  if (item.frouxo === 'menor') return depois < antes;
  if (item.frouxo === 'desligar') return antes === true && depois === false;
  if (item.frouxo === 'ligar') return antes === false && depois === true;
  return false;
}

function validar(mudancas, lido) {
  const erros = [];
  const lista = [];
  try {
    if (!ehObjeto(mudancas)) return { ok: false, erros: [{ id: null, texto: T('mudanças inválidas') }], afrouxa: [] };
    const atual = new Map(lido.itens.map((l) => [l.id, l]));
    const novos = Object.fromEntries(lido.itens.map((l) => [l.id, l.valor]));
    for (const id of Object.keys(mudancas)) {
      if (id === '__proto__') continue;
      const item = doItem(id);
      if (item === null) {
        erros.push({ id: null, texto: T('item desconhecido') });
        continue;
      }
      const v = mudancas[id];
      if (!valido(item, v)) {
        erros.push({ id, texto: textoDoErro(item) });
        continue;
      }
      novos[id] = v;
      if (afrouxa(item, efetivo(atual.get(id)), v)) lista.push(id);
    }
    for (const [menor, maior, estrito] of PARES) {
      if (!Object.hasOwn(mudancas, menor) && !Object.hasOwn(mudancas, maior)) continue;
      const a = novos[menor];
      const b = novos[maior];
      if (estrito ? a < b : a <= b) continue;
      erros.push({ id: maior, texto: estrito ? T`${ITEM[maior].rotulo} precisa ser maior que ${ITEM[menor].rotulo}` : T`${ITEM[maior].rotulo} precisa ser maior ou igual a ${ITEM[menor].rotulo}` });
    }
  } catch {
    return { ok: false, erros: [{ id: null, texto: T('mudanças inválidas') }], afrouxa: [] };
  }
  return { ok: erros.length === 0, erros, afrouxa: lista };
}

function valoresDoDir(dir) {
  try {
    return valoresDe(lerArquivo(dir).json).valores;
  } catch {
    return Object.fromEntries(ITENS.map((i) => [i.id, i.padrao]));
  }
}

function barraDaConfig(dir) {
  const a = lerArquivo(dir);
  const v = valoresDe(a.json).valores;
  return {
    faixas: {
      ctx: { amarelo: v['barra.ctx.amarelo'], vermelho: v['barra.ctx.vermelho'] },
      cache: { amarelo: v['barra.cache.amarelo'], verde: v['barra.cache.verde'] },
    },
    partes: {
      modelo: v['barra.mostrar.modelo'],
      projeto: v['barra.mostrar.projeto'],
      ctx: v['barra.mostrar.ctx'],
      cache: v['barra.mostrar.cache'],
      sessao: v['barra.mostrar.sessao'],
      versao: v['barra.mostrar.versao'],
    },
    idioma: v['geral.idioma'],
    resumoLocal: a.versao === 'ilegivel' ? undefined : v['alertas.resumoLocal'],
  };
}

const faixasBarra = (dir) => barraDaConfig(dir).faixas;
const partesBarra = (dir) => barraDaConfig(dir).partes;

function configSaude(dir) {
  const v = valoresDoDir(dir);
  return {
    ligado: v['saude.ligado'],
    ram: { amarelo: v['saude.ram.amarelo'], vermelho: v['saude.ram.vermelho'] },
    gpuMax: v['saude.gpu.max'],
    cpuMax: v['saude.cpu.max'],
    bateriaMin: v['saude.bateria.min'],
    discoMinGB: v['saude.disco.minGB'],
    liberarProprios: v['saude.liberarProprios'],
    tetoHooks: { ligado: v['saude.tetoHooks'], ms: v['saude.tetoHooks.ms'] },
    compat: v['saude.compat'],
    conflitos: v['saude.conflitos'],
    limpeza: { ligada: v['saude.limpeza'], mb: v['saude.limpeza.mb'] },
    economia: v['saude.economia'],
  };
}

const avisarCompactacoes = (dir) => valoresDoDir(dir)['alertas.compactacoes'];
const devolverPedidos = (dir) => valoresDoDir(dir)['alertas.pedidos'];
const gravarResumoLocal = (dir) => valoresDoDir(dir)['alertas.resumoLocal'];
const contarConsumoAoClaude = (dir) => valoresDoDir(dir)['alertas.consumoAoClaude'];
const mostrarDicas = (dir) => valoresDoDir(dir)['alertas.dicas'];

function limiaresAlertas(dir) {
  const v = valoresDoDir(dir);
  const m0 = v['alertas.projecao5hMin.0'];
  const m1 = v['alertas.projecao5hMin.1'];
  const h = v['alertas.projecao7dH'];
  return {
    five_hour: [[String(m0), m0 * MIN_MS], [String(m1), m1 * MIN_MS]],
    seven_day: [[`${h}h`, h * HORA_MS]],
  };
}

function configQualidade(dir, cwd) {
  let json = null;
  try {
    if (typeof dir === 'string') json = lerArquivo(dir).json;
  } catch { /* os padrões */ }
  const { valores: v } = valoresDe(json);
  const ligado = (recurso) => v[`qualidade.${recurso}`] && !desligadoNoProjeto(json, recurso, cwd);
  const tamanho = v['qualidade.cardsCurtos'] ? 'curto' : 'completo';
  return {
    praticas: ligado('praticas'),
    cards: v['qualidade.cards'] ? tamanho : 'desligado',
    catraca: ligado('catraca'),
    modelos: v['qualidade.modelos'],
  };
}
return { get proprio() { return proprio; }, get lerConfiguracao() { return lerConfiguracao; }, get validar() { return validar; }, get barraDaConfig() { return barraDaConfig; }, get faixasBarra() { return faixasBarra; }, get partesBarra() { return partesBarra; }, get configSaude() { return configSaude; }, get avisarCompactacoes() { return avisarCompactacoes; }, get devolverPedidos() { return devolverPedidos; }, get gravarResumoLocal() { return gravarResumoLocal; }, get contarConsumoAoClaude() { return contarConsumoAoClaude; }, get mostrarDicas() { return mostrarDicas; }, get limiaresAlertas() { return limiaresAlertas; }, get configQualidade() { return configQualidade; } };
})();
}

// --- idioma.js
let v_idioma_js;
function m_idioma_js() {
return v_idioma_js ??= (() => {
const { default: fs } = n_node_fs;
const { default: path } = n_node_path;
const { gravarJsonAtomico, lerJson } = m_estado_js();
const { ARQ_IDIOMA, esquecerIdioma, IDIOMAS } = m_idioma_textos_js();


const LIDO_MAX_BYTES = 1024;

const deLocale = (texto) => (typeof texto === 'string' && texto !== '' ? (/^pt\b|^pt_/i.test(texto) ? 'pt' : 'en') : null);

const doAmbiente = (env) => deLocale(env.LC_ALL || env.LC_MESSAGES || env.LANG) ?? 'en';

function detectarIdioma(env = process.env, intl = globalThis.Intl) {
  try {
    return deLocale(intl.DateTimeFormat().resolvedOptions().locale) ?? doAmbiente(env);
  } catch {
    return doAmbiente(env);
  }
}

const gravado = (dir) => {
  const r = lerJson(path.join(dir, ARQ_IDIOMA), LIDO_MAX_BYTES);
  return r.ok && IDIOMAS.includes(r.valor?.sistema) ? r.valor.sistema : null;
};

const semIdiomaGuardado = (dir) => gravado(dir) === null;

function guardarIdiomaDoSistema(dir, detectar = detectarIdioma) {
  const sistema = detectar();
  if (gravado(dir) === sistema) return;
  gravarJsonAtomico(path.join(dir, ARQ_IDIOMA), { v: 1, sistema });
  esquecerIdioma();
}

function descobrirIdioma(dir, detectar = detectarIdioma) {
  try {
    if (dir === null || process.env.HADOUKEN_IDIOMA !== undefined) return;
    if (!fs.existsSync(dir)) process.env.HADOUKEN_IDIOMA = detectar();
    else if (semIdiomaGuardado(dir)) guardarIdiomaDoSistema(dir, detectar);
  } catch { /* sem onde gravar: português */ }
}

function idiomaEfetivo(dir, escolha, env = process.env) {
  if (IDIOMAS.includes(escolha)) return escolha;
  return (dir === null ? null : gravado(dir)) ?? doAmbiente(env);
}
return { get detectarIdioma() { return detectarIdioma; }, get semIdiomaGuardado() { return semIdiomaGuardado; }, get guardarIdiomaDoSistema() { return guardarIdiomaDoSistema; }, get descobrirIdioma() { return descobrirIdioma; }, get idiomaEfetivo() { return idiomaEfetivo; } };
})();
}

// --- saude/faixas.js
let v_saude_faixas_js;
function m_saude_faixas_js() {
return v_saude_faixas_js ??= (() => {
const { ehObjeto } = n____src_base_js;
const { textosDaBarra } = m_textos_barra_js();


const TIPOS = Object.freeze(['ram', 'gpu', 'cpu', 'disco', 'bateria']);
const GB = 1024 ** 3;
const BARRA_MAX = 24;
const NOME_MAX = 60;
const PARADA_MIN_MS = 30 * 60_000;
const SID = /^[A-Za-z0-9-]{1,16}$/;

const entre = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
const gbInteiro = (bytes) => Math.floor(bytes / GB);

const CONTROLE = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

function sanearNome(nome) {
  if (typeof nome !== 'string') return '';
  return nome.replace(CONTROLE, '').trim().slice(0, NOME_MAX);
}

function sid(sessao) {
  const s = typeof sessao === 'string' ? sessao.slice(0, 16) : '';
  return SID.test(s) ? s : 'sem-sessao';
}
const sidValido = (s) => typeof s === 'string' && SID.test(s);

function medidasNaFaixa(l, c) {
  const fora = {};
  if (!ehObjeto(l) || !ehObjeto(c)) return fora;
  const ram = l.ram?.usadaPct;
  if (entre(ram, 0, 100) && ram >= c.ram?.vermelho) fora.ram = { nivel: 2, valor: ram };
  else if (entre(ram, 0, 100) && ram >= c.ram?.amarelo) fora.ram = { nivel: 1, valor: ram };
  const gpu = l.gpu?.tempC;
  if (entre(gpu, -50, 150) && gpu >= c.gpuMax) fora.gpu = { nivel: 2, valor: gpu };
  const cpu = l.cpu?.tempC;
  if (entre(cpu, -50, 150) && cpu >= c.cpuMax) fora.cpu = { nivel: 2, valor: cpu };
  const livres = [l.disco?.dadosLivreBytes, l.disco?.projetoLivreBytes].filter((b) => entre(b, 0, Number.MAX_SAFE_INTEGER));
  if (livres.length > 0 && Math.min(...livres) < c.discoMinGB * GB) fora.disco = { nivel: 2, valor: Math.min(...livres) };
  const b = l.bateria;
  if (ehObjeto(b) && b.naTomada === false && entre(b.pct, 0, 100) && b.pct <= c.bateriaMin) fora.bateria = { nivel: 2, valor: b.pct };
  return fora;
}

const porGravidade = (fora) => TIPOS.filter((t) => fora[t]).sort((a, b) => fora[b].nivel - fora[a].nivel);

function barraTipo(tipo, valor, t) {
  switch (tipo) {
    case 'ram': return `PC: RAM ${valor}%`;
    case 'gpu':
    case 'cpu': return `PC: ${tipo.toUpperCase()} ${valor}°C`;
    case 'disco': return `PC: ${t.disco} ${gbInteiro(valor)} GB`;
    case 'bateria': return `PC: ${t.bateria} ${valor}%`;
    default: return null;
  }
}

function montarBarra(fora, leve, t = textosDaBarra('pt').saude) {
  const tipo = porGravidade(fora)[0];
  const partes = [];
  if (tipo !== undefined) partes.push(barraTipo(tipo, fora[tipo].valor, t));
  if (leve) partes.push(t.leve);
  const barra = partes.join(', ');
  return barra === '' ? null : barra.slice(0, BARRA_MAX);
}

function semNovidade({ leitura, config, registro, modo, sessao }) {
  if (!ehObjeto(config) || !config.ligado) return false;
  if (ehObjeto(leitura) && Object.keys(medidasNaFaixa(leitura, config)).length > 0) return false;
  if (registro !== undefined && !ehObjeto(registro)) return false;
  const r = registro ?? {};
  if (r.paradas !== undefined) return false;
  if (ehObjeto(leitura) && Array.isArray(leitura.ociosas) && leitura.ociosas.some((o) => leitura.em - o?.desdeMs >= PARADA_MIN_MS)) return false;
  if (r.episodios !== undefined && !(ehObjeto(r.episodios) && Object.keys(r.episodios).length === 0)) return false;
  const leve = modo?.leve === true && Number.isFinite(modo.ateMs);
  const anunciado = ehObjeto(r.modoAnunciado) ? r.modoAnunciado[sid(sessao)] : undefined;
  return leve ? anunciado === 'leve' : anunciado !== 'leve';
}
return { get TIPOS() { return TIPOS; }, get gbInteiro() { return gbInteiro; }, get sanearNome() { return sanearNome; }, get sid() { return sid; }, get sidValido() { return sidValido; }, get medidasNaFaixa() { return medidasNaFaixa; }, get porGravidade() { return porGravidade; }, get montarBarra() { return montarBarra; }, get semNovidade() { return semNovidade; } };
})();
}

// --- saude/modo.js
let v_saude_modo_js;
function m_saude_modo_js() {
return v_saude_modo_js ??= (() => {
const { default: path } = n_node_path;
const { gravarJsonAtomico, lerJson } = m_estado_js();


const ARQ_MODO = 'saude-modo.json';
const ARQ_AVISOS = 'saude-avisos.json';
const MODO_LEVE_MS = 4 * 3_600_000;
const FOLGA_RELOGIO_MS = 5 * 60_000;
const AVISOS_MAX_BYTES = 64 * 1024;
const NORMAL = Object.freeze({ leve: false, ateMs: null });

function lerModo(dir, agoraMs) {
  try {
    const r = lerJson(path.join(dir, ARQ_MODO), 4096);
    const v = r.ok ? r.valor : null;
    if (v === null || typeof v !== 'object' || v.leve !== true || !Number.isFinite(v.ateMs)) return { ...NORMAL };
    if (v.ateMs <= agoraMs || v.ateMs > agoraMs + MODO_LEVE_MS + FOLGA_RELOGIO_MS) return { ...NORMAL };
    return { leve: true, ateMs: v.ateMs };
  } catch {
    return { ...NORMAL };
  }
}

function gravarModo(dir, leve, agoraMs) {
  try {
    const ateMs = leve ? agoraMs + MODO_LEVE_MS : null;
    const r = gravarJsonAtomico(path.join(dir, ARQ_MODO), { v: 1, leve: leve === true, ateMs });
    return r.ok ? { ok: true, ateMs } : { ok: false, ateMs: null };
  } catch {
    return { ok: false, ateMs: null };
  }
}

function lerRegistroAvisos(dir) {
  try {
    const r = lerJson(path.join(dir, ARQ_AVISOS), AVISOS_MAX_BYTES);
    return r.ok ? r.valor : undefined;
  } catch {
    return undefined;
  }
}

function gravarRegistroAvisos(dir, registro) {
  try {
    return gravarJsonAtomico(path.join(dir, ARQ_AVISOS), registro, { compacto: true });
  } catch {
    return { ok: false };
  }
}
return { get ARQ_MODO() { return ARQ_MODO; }, get ARQ_AVISOS() { return ARQ_AVISOS; }, get MODO_LEVE_MS() { return MODO_LEVE_MS; }, get lerModo() { return lerModo; }, get gravarModo() { return gravarModo; }, get lerRegistroAvisos() { return lerRegistroAvisos; }, get gravarRegistroAvisos() { return gravarRegistroAvisos; } };
})();
}

// --- saude/trava-pid.js
let v_saude_trava_pid_js;
function m_saude_trava_pid_js() {
return v_saude_trava_pid_js ??= (() => {
const { default: path } = n_node_path;
const { lerTextoSemLink } = m_guarda_arquivo_js();


const TRAVA_MAX_BYTES = 1024;
const SCRIPT = /^[a-z0-9-]{1,40}$/;

function scriptAtual(argv1 = process.argv[1]) {
  if (typeof argv1 !== 'string') return null;
  const nome = path.basename(argv1.replaceAll('\\', '/')).replace(/\.[cm]?js$/i, '').toLowerCase();
  return SCRIPT.test(nome) ? nome : null;
}

function conteudoTrava({ token, prazoMs, agoraMs = Date.now(), pid = process.pid, script = scriptAtual() }) {
  return JSON.stringify({ token, pid, script, inicioMs: agoraMs, prazoMs });
}

function comoObjeto(texto) {
  try {
    const j = JSON.parse(texto);
    return j !== null && typeof j === 'object' && !Array.isArray(j) ? j : null;
  } catch {
    return null;
  }
}

function tokenDaTrava(texto) {
  if (typeof texto !== 'string') return null;
  const j = comoObjeto(texto);
  return j === null ? texto : typeof j.token === 'string' ? j.token : null;
}

function lerTravaPid(arquivo) {
  try {
    const l = lerTextoSemLink(arquivo, TRAVA_MAX_BYTES);
    if (!l.ok) return null;
    const j = comoObjeto(l.texto);
    if (j === null) return null;
    const { pid, script, inicioMs, prazoMs } = j;
    if (!Number.isInteger(pid) || pid <= 0 || typeof script !== 'string' || !SCRIPT.test(script)) return null;
    if (!Number.isFinite(inicioMs) || !Number.isFinite(prazoMs) || prazoMs <= 0) return null;
    return { pid, script, inicioMs, prazoMs };
  } catch {
    return null;
  }
}
return { get scriptAtual() { return scriptAtual; }, get conteudoTrava() { return conteudoTrava; }, get tokenDaTrava() { return tokenDaTrava; }, get lerTravaPid() { return lerTravaPid; } };
})();
}

// --- saude/ler.js
let v_saude_ler_js;
function m_saude_ler_js() {
return v_saude_ler_js ??= (() => {
const { default: fs } = n_node_fs;
const { default: path } = n_node_path;
const { fileURLToPath } = n_node_url;
const { ehObjeto } = n____src_base_js;
const { lerJson } = m_estado_js();
const { configSaude } = m_config_ler_js();
const { lerTravaPid } = m_saude_trava_pid_js();
const { sanearNome } = m_saude_faixas_js();


const ARQ_SAUDE = 'saude.json';
const ARQ_TRAVA_SAUDE = 'saude.lock';
const INTERVALO_COLETA_MS = 60_000;
const LEITURA_VALE_MS = 5 * 60_000;
const TRAVA_SAUDE_VENCE_MS = 30_000;
const SAUDE_MAX_BYTES = 256 * 1024;
const PROCESSOS_MAX = 80;
const OCIOSAS_MAX = 20;
const CLASSES = new Set(['sistema', 'claude', 'hadouken', 'vscode', 'navegador', 'node-dev', 'outro']);
const FONTES = ['processos', 'cpuCarga', 'cpuTemp', 'gpu', 'bateria', 'disco'];

const naFaixa = (v, min, max) => (Number.isFinite(v) && v >= min && v <= max ? v : null);
const bytes = (v) => naFaixa(v, 0, Number.MAX_SAFE_INTEGER);
const fonte = (v) => (v === 'ok' || v === 'prazo' ? v : 'na');

function processoValido(p) {
  if (!ehObjeto(p) || !Number.isInteger(p.pid) || p.pid < 0 || typeof p.nome !== 'string') return null;
  const item = {
    pid: p.pid,
    ppid: Number.isInteger(p.ppid) && p.ppid >= 0 ? p.ppid : 0,
    nome: sanearNome(p.nome),
    rssBytes: bytes(p.rssBytes) ?? 0,
    cpuPct: naFaixa(p.cpuPct, 0, 100_000) ?? 0,
    cpuMs: Number.isInteger(p.cpuMs) && p.cpuMs >= 0 ? p.cpuMs : null,
    classe: CLASSES.has(p.classe) ? p.classe : 'outro',
  };
  if (item.classe === 'hadouken') item.script = typeof p.script === 'string' && /^[a-z0-9-]{1,40}$/.test(p.script) ? p.script : null;
  return item;
}

function ociosaValida(o) {
  if (!ehObjeto(o) || !Number.isInteger(o.pid) || o.pid < 0 || !Number.isFinite(o.desdeMs)) return null;
  if (!Number.isInteger(o.cpuMs) || o.cpuMs < 0 || bytes(o.rssBytes) === null) return null;
  return { pid: o.pid, desdeMs: o.desdeMs, cpuMs: o.cpuMs, rssBytes: o.rssBytes };
}

function validarLeitura(j) {
  if (!ehObjeto(j) || j.versao !== 1 || !Number.isFinite(j.em)) return null;
  const ram = ehObjeto(j.ram) ? j.ram : {};
  const cpu = ehObjeto(j.cpu) ? j.cpu : {};
  const gpu = ehObjeto(j.gpu) ? j.gpu : {};
  const disco = ehObjeto(j.disco) ? j.disco : {};
  const fontes = ehObjeto(j.fontes) ? j.fontes : {};
  const bat = ehObjeto(j.bateria) ? j.bateria : null;
  return {
    versao: 1,
    em: j.em,
    ram: { totalBytes: bytes(ram.totalBytes), livreBytes: bytes(ram.livreBytes), usadaPct: naFaixa(ram.usadaPct, 0, 100) },
    cpu: { cargaPct: naFaixa(cpu.cargaPct, 0, 100), tempC: naFaixa(cpu.tempC, -50, 150) },
    gpu: {
      nome: typeof gpu.nome === 'string' ? sanearNome(gpu.nome) || null : null,
      tempC: naFaixa(gpu.tempC, -50, 150),
      usoPct: naFaixa(gpu.usoPct, 0, 100),
    },
    bateria: bat === null ? null : { pct: naFaixa(bat.pct, 0, 100), naTomada: typeof bat.naTomada === 'boolean' ? bat.naTomada : null },
    disco: { dadosLivreBytes: bytes(disco.dadosLivreBytes), projetoLivreBytes: bytes(disco.projetoLivreBytes) },
    processos: (Array.isArray(j.processos) ? j.processos.slice(0, PROCESSOS_MAX) : []).map(processoValido).filter(Boolean),
    fontes: Object.fromEntries(FONTES.map((k) => [k, fonte(fontes[k])])),
    ociosas: (Array.isArray(j.ociosas) ? j.ociosas.slice(0, OCIOSAS_MAX) : []).map(ociosaValida).filter(Boolean),
  };
}

function lerSaude(dir, agoraMs) {
  try {
    const r = lerJson(path.join(dir, ARQ_SAUDE), SAUDE_MAX_BYTES);
    if (!r.ok) return { leitura: null, idadeMs: null };
    const leitura = validarLeitura(r.valor);
    if (leitura === null) return { leitura: null, idadeMs: null };
    const idadeMs = agoraMs - leitura.em;
    if (idadeMs < 0) return { leitura: null, idadeMs: null };
    return { leitura: idadeMs > LEITURA_VALE_MS ? null : leitura, idadeMs };
  } catch {
    return { leitura: null, idadeMs: null };
  }
}

function mtimeMs(arq) {
  try { return fs.statSync(arq).mtimeMs; } catch { return null; }
}

function travaViva(dir, agoraMs) {
  const arq = path.join(dir, ARQ_TRAVA_SAUDE);
  const inicio = lerTravaPid(arq)?.inicioMs ?? mtimeMs(arq);
  return inicio !== null && agoraMs - inicio < TRAVA_SAUDE_VENCE_MS;
}

function talvezColetar(dir, agoraMs, { disparar = dispararColetor, ligado, dirProjeto } = {}) {
  try {
    if (typeof dir !== 'string' || !Number.isFinite(agoraMs)) return false;
    if (!(ligado ?? configSaude(dir).ligado)) return false;
    const m = mtimeMs(path.join(dir, ARQ_SAUDE));
    if (m !== null && m <= agoraMs && agoraMs - m < INTERVALO_COLETA_MS) return false;
    if (travaViva(dir, agoraMs)) return false;
    const p = disparar(dirProjeto === undefined ? {} : { dirProjeto });
    if (typeof p?.catch === 'function') p.catch(() => {});
    return true;
  } catch {
    return false;
  }
}

const COLETOR_MAIN = path.join(path.dirname(fileURLToPath(new URL('../src/saude/ler.js', import.meta.url).href)), 'coletor-main.js');

async function dispararColetor({ dirProjeto } = {}) {
  const { spawn } = await import('node:child_process');
  const args = [COLETOR_MAIN];
  if (typeof dirProjeto === 'string' && dirProjeto !== '') args.push(dirProjeto);
  const filho = spawn(process.execPath, args, { cwd: path.dirname(COLETOR_MAIN), detached: true, stdio: 'ignore', windowsHide: true });
  filho.on('error', () => {});
  filho.unref();
}

const MARCA_DISPARO = 'saude-disparo.marca';

async function dispararDoHook(dir, pedido) {
  try {
    const v = process.env.HADOUKEN_SAUDE_DISPARAR;
    if (v === '0') fs.writeFileSync(path.join(dir, MARCA_DISPARO), String(Date.now()));
    else if (v === '1' || process.env.NODE_TEST_CONTEXT === undefined) await dispararColetor(pedido);
  } catch { /* sem coleta agora; o próximo hook tenta */ }
}
return { get ARQ_SAUDE() { return ARQ_SAUDE; }, get ARQ_TRAVA_SAUDE() { return ARQ_TRAVA_SAUDE; }, get INTERVALO_COLETA_MS() { return INTERVALO_COLETA_MS; }, get LEITURA_VALE_MS() { return LEITURA_VALE_MS; }, get TRAVA_SAUDE_VENCE_MS() { return TRAVA_SAUDE_VENCE_MS; }, get validarLeitura() { return validarLeitura; }, get lerSaude() { return lerSaude; }, get travaViva() { return travaViva; }, get talvezColetar() { return talvezColetar; }, get dispararColetor() { return dispararColetor; }, get MARCA_DISPARO() { return MARCA_DISPARO; }, get dispararDoHook() { return dispararDoHook; } };
})();
}

// --- saude/barra.js
let v_saude_barra_js;
function m_saude_barra_js() {
return v_saude_barra_js ??= (() => {
const { default: fs } = n_node_fs;
const { default: path } = n_node_path;
const { configSaude } = m_config_ler_js();
const { lerJson } = m_estado_js();
const { medidasNaFaixa, montarBarra } = m_saude_faixas_js();
const { lerModo } = m_saude_modo_js();


const ARQ_SAUDE = 'saude.json';
const INTERVALO_COLETA_MS = 60_000;
const LEITURA_VALE_MS = 5 * 60_000;
const SAUDE_MAX_BYTES = 256 * 1024;

const NADA = Object.freeze({ barra: null, depois: async () => {} });

function mtimeMs(arq) {
  try { return fs.statSync(arq).mtimeMs; } catch { return null; }
}

function saudeNaBarra(dir, agoraMs, textos) {
  try {
    const config = configSaude(dir);
    if (!config.ligado) return NADA;
    const arq = path.join(dir, ARQ_SAUDE);
    const m = mtimeMs(arq);
    const velha = m === null || m > agoraMs || agoraMs - m >= INTERVALO_COLETA_MS;
    let fora = {};
    const r = lerJson(arq, SAUDE_MAX_BYTES);
    const j = r.ok ? r.valor : null;
    if (j !== null && typeof j === 'object' && j.versao === 1 && Number.isFinite(j.em)
      && agoraMs >= j.em && agoraMs - j.em <= LEITURA_VALE_MS) {
      fora = medidasNaFaixa(j, config);
    }
    const barra = montarBarra(fora, lerModo(dir, agoraMs).leve === true, textos?.saude);
    const depois = !velha ? NADA.depois : async () => {
      try {
        const ler = await Promise.resolve().then(() => m_saude_ler_js());
        let pedido = null;
        ler.talvezColetar(dir, agoraMs, { ligado: true, disparar: (o) => { pedido = o; } });
        if (pedido !== null) await ler.dispararDoHook(dir, pedido);
      } catch { /* o próximo redesenho tenta */ }
    };
    return { barra, depois };
  } catch {
    return NADA;
  }
}
return { get saudeNaBarra() { return saudeNaBarra; } };
})();
}

// --- barra-da-sessao.js
let v_barra_da_sessao_js;
function m_barra_da_sessao_js() {
return v_barra_da_sessao_js ??= (() => {
const { homedir } = n_node_os;
const { fileURLToPath } = n_node_url;
const { apagar, dirDados } = n____src_base_js;


async function segmentoDaGuarda(dir, entrada, agoraMs, textos) {
  try {
    if (dir === null) return '';
    const [{ avaliarGuarda }, reg, { segmentoBarra }] = await Promise.all([
      Promise.resolve().then(() => m_guarda_avaliar_js()),
      Promise.resolve().then(() => m_guarda_registros_js()),
      Promise.resolve().then(() => m_guarda_mensagens_js()),
    ]);
    const g = avaliarGuarda({ dir, agoraMs, sessionId: entrada.session_id });
    const m = entrada.model !== null && typeof entrada.model === 'object' ? entrada.model : {};
    const nomeModelo = [m.id, m.display_name].filter((x) => typeof x === 'string').join(' ').slice(0, 200);
    const liberacao = g.cobertura?.ativa === true && g.liberacao ? g.liberacao : null;
    const sinais = reg.sinaisDaBarra(dir, liberacao ? liberacao.id : null, agoraMs);
    return segmentoBarra({
      marcada: reg.sessaoMarcada(dir, entrada.session_id), status: g.status, ativas: g.ativas, liberacao,
      origemConhecida: sinais.origemConhecida, erroRecente: sinais.erroRecente,
      fableSessao: /fable/i.test(nomeModelo), despachosFable: g.despachosFable, config: g.config, usoFable: g.usoFable,
    }, agoraMs, textos);
  } catch {
    return '';
  }
}

function versaoDoPlugin(lerJson) {
  const plugin = lerJson(fileURLToPath(new URL('../.claude-plugin/plugin.json', new URL('../src/barra-da-sessao.js', import.meta.url).href)), 64 * 1024);
  return plugin.ok ? plugin.valor?.version : undefined;
}

async function resumirNoPc({ dir, resumoLocal, estado, agoraMs, lerJson }) {
  if (resumoLocal === true) {
    (await Promise.resolve().then(() => m_resumo_local_js())).atualizarResumo({ dir, estado, agoraMs });
    return;
  }
  if (resumoLocal !== false) return;
  const { valor } = lerJson(`${dir}/resumo.json`, 16 * 1024);
  if (valor?.v === 1 && valor.limites && Array.isArray(valor.avisos)) apagar(`${dir}/resumo.json`);
}

async function desenharBarra(entrada, agoraMs) {
  const [{ atualizarEstado, lerJson }, { formatarBarra }] = await Promise.all([
    Promise.resolve().then(() => m_estado_js()),
    Promise.resolve().then(() => m_formato_js()),
  ]);
  const { estado } = atualizarEstado(entrada, agoraMs);
  let marca = null;
  try {
    marca = (await Promise.resolve().then(() => m_roteamento_fila_js())).marcaDaSessao(dirDados(), entrada.session_id, agoraMs);
  } catch { /* sem marca */ }
  const cor = !process.env.NO_COLOR;
  let faixas;
  let partes;
  let resumoLocal;
  let escolha;
  try {
    ({ faixas, partes, resumoLocal, idioma: escolha } = (await Promise.resolve().then(() => m_config_ler_js())).barraDaConfig(dirDados()));
  } catch { /* faixas e partes de sempre */ }
  const [{ guardarIdiomaDoSistema, idiomaEfetivo, semIdiomaGuardado }, { textosDaBarra }] = await Promise.all([Promise.resolve().then(() => m_idioma_js()), Promise.resolve().then(() => m_textos_barra_js())]);
  const idioma = idiomaEfetivo(dirDados(), escolha);
  const textos = textosDaBarra(idioma);
  const guarda = await segmentoDaGuarda(dirDados(), entrada, agoraMs, textos);
  const versao = partes?.versao === true ? versaoDoPlugin(lerJson) : undefined;
  let saude = { barra: null, depois: async () => {} };
  try {
    saude = (await Promise.resolve().then(() => m_saude_barra_js())).saudeNaBarra(dirDados(), agoraMs, textos);
  } catch { /* sem o segmento */ }
  process.stdout.write(formatarBarra({ entrada, cor, idioma, guarda, versao, marca, faixas, partes, sessao: entrada.session_id, casa: homedir(), saude: saude.barra, agoraMs, largura: Number(process.env.COLUMNS) }));
  const dir = dirDados();
  if (dir !== null) await resumirNoPc({ dir, resumoLocal, estado, agoraMs, lerJson });
  if (dir !== null && semIdiomaGuardado(dir)) guardarIdiomaDoSistema(dir);
  await saude.depois();
}
return { get desenharBarra() { return desenharBarra; } };
})();
}

export const desenharBarra = (...a) => m_barra_da_sessao_js().desenharBarra(...a);
