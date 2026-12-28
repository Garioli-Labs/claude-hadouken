import fs from 'node:fs';
import path from 'node:path';
import { MARCAS } from '../src/idioma-textos.js';

// Acha no código as chamadas de T (src/idioma-textos.js) e as chaves delas.

const arquivos = (dir) => fs.readdirSync(dir, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.js')).map((f) => path.join(dir, f));

// O fim de um texto entre aspas ou crases que começa em i; `valores` conta os ${}.
function fimDoTexto(s, i) {
  const aspa = s[i];
  const partes = [];
  let inicio = i + 1;
  for (let j = i + 1; j < s.length; j++) {
    if (s[j] === '\\') j++;
    else if (s[j] === aspa) return { fim: j, partes: [...partes, s.slice(inicio, j)] };
    else if (aspa === '`' && s.startsWith('${', j)) {
      partes.push(s.slice(inicio, j));
      j = fimDaExpressao(s, j + 2);
      inicio = j + 1;
    }
  }
  throw new Error(`texto sem fim: ${s.slice(i, i + 60)}`);
}

function fimDaExpressao(s, i) {
  for (let j = i, abertas = 0; j < s.length; j++) {
    if (`'"\``.includes(s[j])) j = fimDoTexto(s, j).fim;
    else if (s[j] === '{') abertas++;
    else if (s[j] === '}' && abertas-- === 0) return j;
  }
  throw new Error('expressão sem fim');
}

const semEscape = (parte, aspa) => (0, eval)(`${aspa}${parte}${aspa}`);
const semComentario = (s) => s.replace(/^[ \t]*\/\/.*$/gm, '').replace(/^[ \t]*\/\*[^]*?\*\//gm, '');

// { area, chaves, naoFixas }: naoFixas são as chamadas T(variável), que o
// dicionário não teria como cobrir.
export function chavesDoArquivo(texto) {
  const s = semComentario(texto);
  const area = /const T = textos\('([\w-]+)'\)/.exec(s)?.[1] ?? null;
  const chaves = [];
  const naoFixas = [];
  for (const m of s.matchAll(/(?<![\w$.])T(\(\s*)?(?=(['"`])?)/g)) {
    const i = m.index + m[0].length;
    if (m[1] === undefined && m[2] !== '`') continue;
    if (m[2] === undefined) { naoFixas.push(s.slice(m.index, m.index + 60)); continue; }
    const { partes } = fimDoTexto(s, i);
    if (m[1] !== undefined && partes.length > 1) naoFixas.push(s.slice(m.index, m.index + 60));
    else chaves.push(partes.map((p) => semEscape(p, m[2])).reduce((a, p, n) => `${a}{${n - 1}}${p}`));
  }
  return { area, chaves, naoFixas };
}

export function chavesPorArea(raiz) {
  const areas = new Map();
  const naoFixas = [];
  for (const arquivo of arquivos(raiz)) {
    const r = chavesDoArquivo(fs.readFileSync(arquivo, 'utf8'));
    if (r.area === null) continue;
    if (!areas.has(r.area)) areas.set(r.area, new Set());
    for (const c of r.chaves) areas.get(r.area).add(c);
    naoFixas.push(...r.naoFixas.map((t) => `${path.relative(raiz, arquivo)}: ${t}`));
  }
  return { areas, naoFixas };
}

// O que sobra de um texto em idioma de prova fora das marcas: não passou por T.
export function foraDasMarcas(texto) {
  let fundo = 0;
  let fora = '';
  for (const c of texto) {
    if (c === MARCAS[0]) fundo++;
    else if (c === MARCAS[1]) fundo--;
    else if (fundo === 0) fora += c;
  }
  return fora;
}
