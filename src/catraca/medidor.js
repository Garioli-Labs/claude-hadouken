// Porta do medidor da catraca: mede JS e TS sem dependência nenhuma. As
// contas são as do ESLint (complexity, max-lines-per-function, max-params,
// max-depth), do sonarjs (cognitive-complexity) e do jscpd (60 tokens);
// bench/catraca-corpus.mjs refaz a comparação com as ferramentas.
import { analisar } from './analise.js';

export { ciclos } from './ciclos.js';
export { repetidos } from './repeticao.js';

const LINGUAGENS = {
  '.js': { ts: false, jsx: true },
  '.mjs': { ts: false, jsx: true },
  '.cjs': { ts: false, jsx: true },
  '.jsx': { ts: false, jsx: true },
  '.ts': { ts: true, jsx: false },
  '.mts': { ts: true, jsx: false },
  '.cts': { ts: true, jsx: false },
  '.tsx': { ts: true, jsx: true },
};

function linguagemDe(arquivo) {
  const ext = /\.[a-z]+$/i.exec(String(arquivo))?.[0].toLowerCase();
  return Object.hasOwn(LINGUAGENS, ext ?? '') ? LINGUAGENS[ext] : null;
}

export function linguagemMedida(arquivo) { return linguagemDe(arquivo) !== null; }

// null quando a linguagem não é medida ou o arquivo não é entendido, até por
// aninhamento que estoura a pilha.
export function medirFonte(texto, arquivo) {
  const linguagem = linguagemDe(arquivo);
  if (!linguagem || typeof texto !== 'string') return null;
  try {
    return analisar(texto, linguagem);
  } catch {
    return null;
  }
}
