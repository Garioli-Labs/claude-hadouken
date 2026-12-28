import path from 'node:path';
import { ehObjeto } from '../base.js';
import { lerJson } from '../estado.js';
import { lerAperto } from '../guarda/aperto.js';
import { CAMPOS, guardaDaConfig } from '../guarda/config.js';
import { roteamentoDaConfig } from '../roteamento/config.js';
import { desligadoNoProjeto } from '../qualidade/config.js';
import { textos } from '../idioma-textos.js';
import { ITEM, ITENS, PARES } from './tabela.js';
import { ARQ_CONFIG, CONFIG_MAX_BYTES, versaoConfig } from './trava.js';

// Leitura e validação da configuração inteira (spec v0.5.3 VS Code §2.1).
// A guarda e o roteamento seguem lidos pelos donos de hoje (guardaDaConfig,
// roteamentoDaConfig), para a janela mostrar o mesmo valor que eles usam; os
// itens novos (barra, alertas, painel, aprendizado) são lidos aqui, com a
// mesma regra: o que não passa usa o padrão e gera aviso de texto fixo.
// Nunca lança.

const T = textos('config');

const HORA_MS = 3_600_000;
const MIN_MS = 60_000;

// Só propriedade própria; numa lista, só índice dentro dela.
export function proprio(o, k) {
  if (typeof k === 'number') return Array.isArray(o) && k < o.length ? o[k] : undefined;
  return ehObjeto(o) && Object.hasOwn(o, k) ? o[k] : undefined;
}
const doItem = (id) => (typeof id === 'string' && Object.hasOwn(ITEM, id) ? ITEM[id] : null);

// id da guarda → chave em ConfigGuarda.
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

// { id: valor } de todos os itens, a partir do JSON já lido (ou null).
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
  // Par incoerente no arquivo: o par inteiro volta ao padrão. A guarda já
  // resolve o dela (padraoH limitado ao maxH), como sempre fez.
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

// O JSON do config.json e a versão (versaoConfig, em trava.js). Ausente: null e
// 'ausente'; ilegível: null, 'ilegivel' e um aviso. A versão é lida antes: se
// outro gravar no meio, quem salvar recebe conflito em vez de passar por cima.
function lerArquivo(dir) {
  const versao = versaoConfig(dir);
  if (versao === 'ausente') return { json: null, versao, avisos: [] };
  const lido = versao === 'ilegivel' ? { ok: false } : lerJson(path.join(dir, ARQ_CONFIG), CONFIG_MAX_BYTES);
  if (!lido.ok) return { json: null, versao: 'ilegivel', avisos: [T('config.json ilegível: usando os padrões')] };
  return { json: lido.valor, versao, avisos: [] };
}

export function lerConfiguracao(dir) {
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

// O valor que vale hoje: com o aperto do aprendizado, só o mínimo.
const efetivo = (l) => (l.aperto !== null && l.aperto < l.valor ? l.aperto : l.valor);

function afrouxa(item, antes, depois) {
  if (item.frouxo === 'maior') return depois > antes;
  if (item.frouxo === 'menor') return depois < antes;
  if (item.frouxo === 'desligar') return antes === true && depois === false;
  if (item.frouxo === 'ligar') return antes === false && depois === true;
  return false;
}

// mudancas = { [id]: valor }; lido = lerConfiguracao. __proto__ é ignorado.
export function validar(mudancas, lido) {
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

// Para a barra e os alertas: só os valores, sem versão e sem aperto.
function valoresDoDir(dir) {
  try {
    return valoresDe(lerArquivo(dir).json).valores;
  } catch {
    return Object.fromEntries(ITENS.map((i) => [i.id, i.padrao]));
  }
}

// A barra inteira numa leitura só do config.json: faixas de cor e caixas de
// marcar (v0.7.0 §4.4). Tipo errado ou arquivo ilegível: o padrão do item.
export function barraDaConfig(dir) {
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
    // Ilegível não é "desligado": a barra apagaria o resumo de quem ligou.
    resumoLocal: a.versao === 'ilegivel' ? undefined : v['alertas.resumoLocal'],
  };
}

export const faixasBarra = (dir) => barraDaConfig(dir).faixas;
export const partesBarra = (dir) => barraDaConfig(dir).partes;

// Spec v0.5.5 §7: a configuração da saúde, já validada, para o coletor e os hooks.
export function configSaude(dir) {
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

export const avisarCompactacoes = (dir) => valoresDoDir(dir)['alertas.compactacoes'];
export const devolverPedidos = (dir) => valoresDoDir(dir)['alertas.pedidos'];
export const gravarResumoLocal = (dir) => valoresDoDir(dir)['alertas.resumoLocal'];
export const contarConsumoAoClaude = (dir) => valoresDoDir(dir)['alertas.consumoAoClaude'];
export const mostrarDicas = (dir) => valoresDoDir(dir)['alertas.dicas'];

// No formato de FAIXAS_PROJECAO (alerta.js). O nome de cada faixa sai do
// valor desta tabela ('60', '30', '24h' nos padrões, como sempre), nunca do
// arquivo: é a chave de "já avisou" em projecao.json.
export function limiaresAlertas(dir) {
  const v = valoresDoDir(dir);
  const m0 = v['alertas.projecao5hMin.0'];
  const m1 = v['alertas.projecao5hMin.1'];
  const h = v['alertas.projecao7dH'];
  return {
    five_hour: [[String(m0), m0 * MIN_MS], [String(m1), m1 * MIN_MS]],
    seven_day: [[`${h}h`, h * HORA_MS]],
  };
}

// v0.9.0: o que vale no projeto de `cwd`, numa leitura só do config.json.
export function configQualidade(dir, cwd) {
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
