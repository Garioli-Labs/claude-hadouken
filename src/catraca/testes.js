// Testes de um arquivo: quantos são, quantos estão pulados e quais não
// conferem nada. Na dúvida, não acusa.
import { COMECA_NOME } from './letras.js';

const CONFERE = /^(?:assert|expect|should|verifica|confere)/i;
const CHAMA = new Set(['(', '.', '?.', '[', '<', '!']);
const PULA = new Set(['skip', 'todo']);
const VARIANTES = new Set(['only', 'skip', 'todo', 'concurrent', 'sequential', 'failing', 'fails', 'serial']);
const TABELA = new Set(['each', 'for', 'skipIf', 'runIf']);
const NOMES_DE_TESTE = new Set(['test', 'it', 'xit', 'xtest', 'fit']);
const SUITES = new Set(['describe', 'suite', 'xdescribe']);
const DE_APOIO = /help|util|support|ajud|apoio|fixture|common|setup|test/i;

const ehNomeSolto = (v) => COMECA_NOME.test(v);
const ehTexto = (v) => /^['"`]/.test(v);

// `test`, `it.skip`, `test.only.each([…])`, `t.test`; nada de `describe`.
function ehChamadaDeTeste({ caminho }) {
  const passos = caminho[0] === 't' ? caminho.slice(1) : caminho;
  if (!NOMES_DE_TESTE.has(passos[0]) || (caminho[0] === 't' && passos[0] !== 'test')) return false;
  for (let i = 1; i < passos.length; i++) {
    if (TABELA.has(passos[i]) && passos[i + 1] === '()') i++;
    else if (!VARIANTES.has(passos[i])) return false;
  }
  return true;
}

// `{ skip: true }` ou `{ todo: 'motivo' }`; condição (`skip: !temGit`) não.
function opcaoPula(valores, de, ate) {
  for (let i = de; i < ate && valores[i] !== '=>' && valores[i] !== 'function'; i++) {
    if (!PULA.has(valores[i]) || valores[i + 1] !== ':') continue;
    if ((valores[i + 2] === 'true' || ehTexto(valores[i + 2])) && (valores[i + 3] === ',' || valores[i + 3] === '}')) return true;
  }
  return false;
}

// Marca o que confere, direto ou por função do próprio arquivo, até parar de
// crescer. Devolve quantas marcas há antes de cada token.
function somasDeConferencia(valores, funcoes) {
  const conferem = new Set();
  const somas = new Uint32Array(valores.length + 1);
  for (;;) {
    for (let i = 0; i < valores.length; i++) {
      const v = valores[i];
      const marca = conferem.has(v) || (CONFERE.test(v) && (CHAMA.has(valores[i + 1]) || valores[i - 1] === '.'));
      somas[i + 1] = somas[i] + (marca ? 1 : 0);
    }
    const antes = conferem.size;
    for (const f of funcoes) if (somas[f.tokenFim] > somas[f.token]) conferem.add(f.nome);
    conferem.delete('(anônima)');
    if (conferem.size === antes) return somas;
  }
}

const NAO_SAO_NOMES = new Set(['from', 'as', 'require', 'await', 'import', 'type', 'default']);
const DECLARA = new Set(['import', 'const', 'let', 'var']);

// Nomes vindos de arquivo de apoio (`./helpers`): podem conferir sem dizer.
function nomesDeApoio(valores, imports) {
  const nomes = new Set();
  const alvos = new Set(imports.map((i) => i.alvo).filter((a) => a.startsWith('.') && DE_APOIO.test(a)));
  if (!alvos.size) return nomes;
  let inicio = 0;
  for (let i = 1; i < valores.length; i++) {
    if (DECLARA.has(valores[i]) && valores[i + 1] !== '(') inicio = i;
    const origem = ehTexto(valores[i]) && (valores[i - 1] === 'from' || valores[i - 1] === '(');
    if (!origem || !alvos.has(valores[i].slice(1, -1))) continue;
    for (const v of valores.slice(inicio, i)) if (ehNomeSolto(v) && !NAO_SAO_NOMES.has(v)) nomes.add(v);
  }
  return nomes;
}

function temFuncao(valores, de, ate) {
  for (let i = de; i < ate; i++) if (valores[i] === '=>' || valores[i] === 'function') return true;
  return false;
}

const ehPulado = ({ caminho }) => caminho[0].startsWith('x') || caminho.some((p) => PULA.has(p));

// `trecho(c)` dá o texto da chamada, com comentários.
export function contarTestes({ chamadas, valores, funcoes, imports, trecho }) {
  const locais = new Map(funcoes.map((f) => [f.nome, f]));
  const testes = chamadas.filter((c) => ehChamadaDeTeste(c) && !locais.has(c.caminho[0]))
    .map((c) => ({ ...c, comFuncao: temFuncao(valores, c.abre, c.fim) }))
    .filter((c) => c.comFuncao || ehTexto(valores[c.abre + 1] ?? ''));
  const r = { total: testes.length, pulados: 0, semAssercao: [] };
  if (!testes.length) return r;
  const suitesPuladas = chamadas.filter((c) => SUITES.has(c.caminho[0]) && ehPulado(c));
  const somas = somasDeConferencia(valores, funcoes);
  const apoio = nomesDeApoio(valores, imports);
  for (const c of testes) {
    const soTitulo = c.abre + 3 >= c.fim;
    const naSuite = suitesPuladas.some((s) => s.ini < c.ini && c.fim <= s.fim);
    if (soTitulo || naSuite || ehPulado(c) || opcaoPula(valores, c.abre, c.fim)) r.pulados++;
    else if (somas[c.fim] === somas[c.abre] && !duvidoso(c, valores, locais, apoio) && !trecho(c).includes('@ts-expect-error')) r.semAssercao.push(c.ini);
  }
  return r;
}

// O corpo vem de fora do arquivo, chama ajuda de fora ou espera `done`, que só
// chega se o teste passar.
function duvidoso(c, valores, locais, apoio) {
  for (let i = c.abre; i < c.fim; i++) if (valores[i] === 'done' || apoio.has(valores[i])) return true;
  return !c.comFuncao && !valores.slice(c.abre + 2, c.fim).some((v) => locais.has(v));
}
