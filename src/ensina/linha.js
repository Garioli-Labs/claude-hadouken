// A linha `Ensina:` que o Claude escreve e o trecho de código de uma edição
// (v1.0.0). Só funções puras.

export const PORQUE_MAX = 400;
const TRECHO_LINHAS = 12;
const COLUNAS_MAX = 200;
const ANTES_DA_MUDANCA = 2;
const ARQUIVO_MAX = 300;

// Lista, citação, negrito ou crase em volta da linha não atrapalham.
const LINHA = /^[\s>*_`-]*Ensina:[\s*_`]*([a-z0-9-]{2,60})[\s`*]*\|([^|]+)\|(.+)$/;
const semMarcacao = (t) => t.replace(/^[\s`*_]+|[\s`*_]+$/g, '');

export function linhasEnsina(texto) {
  return texto.split(/\r?\n/).flatMap((l) => {
    const m = LINHA.exec(l);
    if (m === null) return [];
    const arquivo = semMarcacao(m[2]).replace(/:\d+(?:-\d+)?$/, '');
    const porque = semMarcacao(m[3]).slice(0, PORQUE_MAX);
    return arquivo === '' || arquivo.length > ARQUIVO_MAX || porque === '' ? [] : [{ id: m[1], arquivo, porque }];
  });
}

const cortar = (linhas) => linhas.slice(0, TRECHO_LINHAS).map((l) => l.slice(0, COLUNAS_MAX)).join('\n');

// O resultado de Edit ou Write (toolUseResult) em { arquivo, linha, antes,
// depois, inicio }, ou null. `linha` é a da mudança; `inicio`, a primeira do
// trecho. Arquivo criado não tem "antes".
export function trechoDaEdicao(resultado) {
  if (typeof resultado?.filePath !== 'string') return null;
  const arquivo = resultado.filePath;
  const bloco = Array.isArray(resultado.structuredPatch) ? resultado.structuredPatch[0] : undefined;
  if (bloco === undefined) {
    return resultado.type === 'create' && typeof resultado.content === 'string' ? { arquivo, linha: 1, inicio: 1, antes: null, depois: cortar(resultado.content.split(/\r?\n/)) } : null;
  }
  if (!Array.isArray(bloco.lines) || !Number.isSafeInteger(bloco.newStart)) return null;
  const linhas = bloco.lines.filter((l) => typeof l === 'string' && !l.startsWith('\\'));
  const primeira = Math.max(0, linhas.findIndex((l) => /^[+-]/.test(l)));
  const comeco = Math.max(0, primeira - ANTES_DA_MUDANCA);
  const visiveis = linhas.slice(comeco);
  const lado = (tirar) => cortar(visiveis.filter((l) => !l.startsWith(tirar)).map((l) => l.slice(1)));
  return { arquivo, linha: bloco.newStart + primeira, inicio: bloco.newStart + comeco, antes: lado('+'), depois: lado('-') };
}
