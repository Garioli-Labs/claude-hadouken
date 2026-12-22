// Ciclos entre arquivos pelos imports relativos, sem contar `import type`.
import path from 'node:path';

const FINAIS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
// Em TypeScript se escreve `./a.js` para o arquivo `a.ts`.
const DE_JS = /\.(?:js|jsx|mjs|cjs)$/;

function resolver(de, alvo, arquivos) {
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(de), alvo)).replace(/\/$/, '');
  const candidatos = FINAIS.map((f) => base + f);
  if (DE_JS.test(base)) candidatos.push(base.replace(DE_JS, '.ts'), base.replace(DE_JS, '.tsx'));
  candidatos.push(...FINAIS.slice(1).map((f) => path.posix.join(base, `index${f}`)));
  return candidatos.find((c) => arquivos.has(c));
}

function ligacoes(porArquivo) {
  const nomes = new Map([...porArquivo.keys()].map((a) => [a.replaceAll('\\', '/'), a]));
  const grafo = new Map();
  for (const [nome, original] of nomes) {
    const alvos = (porArquivo.get(original) ?? []).filter((i) => !i.tipo && i.alvo.startsWith('.')).map((i) => resolver(nome, i.alvo, nomes));
    grafo.set(original, [...new Set(alvos.filter(Boolean).map((a) => nomes.get(a)))]);
  }
  return grafo;
}

// Ordem de saída de uma busca em profundidade, com pilha própria: um projeto
// grande estouraria a recursão.
function visitar(grafo, raiz, vistos) {
  const saida = [];
  if (vistos.has(raiz)) return saida;
  vistos.add(raiz);
  const pilha = [[raiz, 0]];
  while (pilha.length) {
    const topo = pilha.at(-1);
    const proximo = grafo.get(topo[0])[topo[1]++];
    if (proximo === undefined) saida.push(pilha.pop()[0]);
    else if (!vistos.has(proximo)) {
      vistos.add(proximo);
      pilha.push([proximo, 0]);
    }
  }
  return saida;
}

// Cada grupo de arquivos que se alcançam uns aos outros, em ordem de nome.
export function ciclos(porArquivo) {
  const grafo = ligacoes(porArquivo);
  const inverso = new Map([...grafo.keys()].map((a) => [a, []]));
  for (const [de, alvos] of grafo) for (const para of alvos) inverso.get(para).push(de);
  const vistos = new Set();
  const ordem = [...grafo.keys()].flatMap((a) => visitar(grafo, a, vistos));
  vistos.clear();
  return ordem.reverse().map((a) => visitar(inverso, a, vistos))
    .filter((g) => g.length > 1 || (g.length === 1 && grafo.get(g[0]).includes(g[0])))
    .map((g) => g.sort()).sort((x, y) => (x[0] < y[0] ? -1 : 1));
}
