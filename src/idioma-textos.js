import fs from 'node:fs';
import path from 'node:path';
import { dirDados } from './base.js';

// O que a pessoa lê, no idioma dela (v1.0.1). O texto em português mora no
// código e é a chave do dicionário inglês da área, em idioma/en/<area>.json:
//   const T = textos('guarda');
//   T`${n} agentes`   procura "{0} agentes"        T('desligada')   texto fixo
// Chave sem tradução sai em português: nunca quebra um gancho. Traduz-se no
// uso, nunca na carga do módulo, porque a extensão do VS Code fica horas aberta
// e a pessoa pode trocar o idioma nela. Só importa base.js: util.js e a barra
// dependem deste arquivo.

export const ARQ_IDIOMA = 'idioma.json';
export const IDIOMAS = Object.freeze(['pt', 'en']);
// Só para os testes: cerca cada texto, e o que sair sem marca não passou por T.
const PROVA = 'prova';
export const MARCAS = Object.freeze(['⟦', '⟧']);
const LEMBRAR_MS = 2000;
const MAX_BYTES = 256 * 1024;

function ler(arquivo) {
  try {
    if (fs.statSync(arquivo).size > MAX_BYTES) return null;
    // O PowerShell 5.1 grava um BOM no começo, que o JSON.parse recusa.
    return JSON.parse(fs.readFileSync(arquivo, 'utf8').replace(/^\ufeff/, ''));
  } catch {
    return null;
  }
}

let lembrado = null;

// 'pt', 'en' ou 'prova'. A escolha (geral.idioma) vence o idioma do sistema
// guardado pelo início da sessão; sem nenhum dos dois, português.
export function idiomaAtual(dir = dirDados()) {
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

// Depois de gravar outro idioma: a resposta seguinte já sai nele.
export const esquecerIdioma = () => { lembrado = null; };

const dicionarios = new Map();
function dicionario(area) {
  if (!dicionarios.has(area)) dicionarios.set(area, new Map(Object.entries(ler(new URL(`./idioma/en/${area}.json`, import.meta.url)) ?? {})));
  return dicionarios.get(area);
}

const chaveDe = (partes) => partes.reduce((texto, parte, i) => `${texto}{${i - 1}}${parte}`);
const preencher = (texto, valores) => (valores.length === 0 ? texto : texto.replace(/\{(\d+)\}/g, (inteiro, i) => (i in valores ? String(valores[i]) : inteiro)));

export const textos = (area) => (molde, ...valores) => {
  const partes = typeof molde === 'string' ? [molde] : molde;
  const portugues = () => partes.reduce((texto, parte, i) => `${texto}${valores[i - 1]}${parte}`);
  const idioma = idiomaAtual();
  if (idioma === 'pt') return portugues();
  if (idioma === PROVA) return `${MARCAS[0]}${portugues()}${MARCAS[1]}`;
  const traduzido = dicionario(area).get(chaveDe(partes));
  return traduzido === undefined ? portugues() : preencher(traduzido, valores);
};
