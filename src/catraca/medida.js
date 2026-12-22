import { ciclos, linguagemMedida, medirFonte, repetidos } from './medidor.js';
import { LIMIARES, TOLERANCIA, resumirProjeto } from './comparar.js';

// O que a catraca mede num conjunto de arquivos, igual na sessão e na CI.
export const FONTE_MAX_BYTES = 512 * 1024;
const PASTA_DE_FORA = /(^|\/)(node_modules|vendor|third_party|dist|build|out|coverage|\.next|\.svelte-kit|\.catraca|\.yarn)\//;
const NOME_DE_FORA = /\.min\.[cm]?js$|\.d\.[cm]?ts$|[.-](generated|gen)\.[cm]?[jt]sx?$/;
const GERADO = /@generated\b|\bDO NOT EDIT\b|\bauto-?generated (?:file|by)\b/i;
const LINHA_DE_MINIFICADO = 5_000;

export const mensuravel = (arquivo) => linguagemMedida(arquivo) && !PASTA_DE_FORA.test(arquivo) && !NOME_DE_FORA.test(arquivo);

function escritoPorMaquina(texto) {
  if (GERADO.test(texto.slice(0, 1_000))) return true;
  return texto.length > LINHA_DE_MINIFICADO && texto.split('\n', 50).some((l) => l.length > LINHA_DE_MINIFICADO);
}

// Map<arquivo, texto> → Map<arquivo, medida>, sem o que não é código da pessoa.
export function medirTextos(textos) {
  const medidas = new Map();
  for (const [arquivo, texto] of textos) {
    const medida = escritoPorMaquina(texto) ? null : medirFonte(texto, arquivo);
    if (medida !== null) medidas.set(arquivo, medida);
  }
  return medidas;
}

export const acharRepetidos = (medidas) => repetidos([...medidas].map(([arquivo, m]) => ({ arquivo, tokens: m.tokens })));
export const acharCiclos = (medidas) => ciclos(new Map([...medidas].map(([arquivo, m]) => [arquivo, m.imports])));

// → { medidas, repetidos, resumo } de um projeto inteiro.
export function resumoDe(medidas, limiares) {
  const repetidos = acharRepetidos(medidas);
  return { medidas, repetidos, resumo: resumirProjeto({ medidas, repetidos, ciclos: acharCiclos(medidas) }, limiares) };
}

const numero = (v, padrao, min, max) => (Number.isFinite(v) && v >= min && v <= max ? v : padrao);

// Limiares e tolerância de um .catraca/base.json; o que faltar ou não prestar
// vale o padrão.
export function regrasDe(json) {
  const proprio = json !== null && typeof json === 'object' ? json : {};
  const lidos = proprio.limiares !== null && typeof proprio.limiares === 'object' ? proprio.limiares : {};
  return {
    limiares: Object.fromEntries(Object.entries(LIMIARES).map(([k, v]) => [k, numero(Object.hasOwn(lidos, k) ? lidos[k] : null, v, 0, 100_000)])),
    tolerancia: numero(proprio.tolerancia, TOLERANCIA, 0, 10),
  };
}
