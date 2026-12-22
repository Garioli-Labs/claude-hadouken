// Junta a leitura de um arquivo nas medidas dele.
import { Comandos } from './comandos.js';
import { contarTestes } from './testes.js';

const FIM_DE_LINHA = /\r\n|[\n\r\u2028\u2029]/g;

function iniciosDeLinha(texto) {
  const inicios = [0];
  for (const m of texto.matchAll(FIM_DE_LINHA)) inicios.push(m.index + m[0].length);
  return inicios;
}

function linhaEm(inicios, pos) {
  let [a, b] = [0, inicios.length - 1];
  while (a < b) {
    const meio = (a + b + 1) >> 1;
    if (inicios[meio] <= pos) a = meio; else b = meio - 1;
  }
  return a + 1;
}

// Quantas linhas de código há até cada linha: linha em branco não conta, nem
// a que só tem comentário (nenhum token passa por ela).
function linhasDeCodigo(texto, inicios, tokens) {
  const somas = new Uint32Array(inicios.length + 1);
  let t = 0;
  for (let l = 1; l <= inicios.length; l++) {
    while (t < tokens.fim.length && tokens.fim[t] < l) t++;
    const temToken = t < tokens.fim.length && tokens.inicio[t] <= l;
    const conta = temToken && /\S/.test(texto.slice(inicios[l - 1], inicios[l]));
    somas[l] = somas[l - 1] + (conta ? 1 : 0);
  }
  return somas;
}

function tokensComLinha(leitor, inicios) {
  const { texto } = leitor;
  const linha = (pos) => linhaEm(inicios, pos);
  return {
    valores: leitor.inicios.map((ini, i) => texto.slice(ini, leitor.fins[i])),
    inicio: leitor.inicios.map(linha),
    fim: leitor.fins.map((fim) => linha(fim - 1)),
  };
}

function medidaDaFuncao(f, inicios, somas) {
  const [linha, fim] = [linhaEm(inicios, f.ini), linhaEm(inicios, f.fim - 1)];
  return {
    nome: f.nome,
    linha,
    fim,
    complexidade: f.complexidade,
    cognitiva: f.cognitiva,
    // O ESLint não mede linhas de função chamada na hora: `(() => {…})()`.
    linhas: f.chamadaNaHora ? 0 : somas[fim] - somas[linha - 1],
    parametros: f.parametros,
    aninhamento: f.aninhamento,
  };
}

// Arquivo de textos ou de dados: quase nenhuma chamada nem função. Medido em
// arquivos grandes de quatro projetos: conteúdo até 0,07 parêntese por linha,
// código a partir de 0,22.
const PARENTESES_DE_CODIGO = 0.1;
const soConteudo = (valores, linhas) => valores.filter((v) => v === '(').length < linhas * PARENTESES_DE_CODIGO;

// Lança se não entende a sintaxe.
export function analisar(texto, linguagem) {
  const leitor = new Comandos(texto, linguagem);
  leitor.programa();
  // O decorador vem antes do nome: a função dentro dele nasce antes do método.
  leitor.funcoes.sort((a, b) => a.ini - b.ini || b.fim - a.fim);
  const inicios = iniciosDeLinha(texto);
  const tokens = tokensComLinha(leitor, inicios);
  const somas = linhasDeCodigo(texto, inicios, tokens);
  const testes = contarTestes({
    chamadas: leitor.chamadasDeTeste, valores: tokens.valores, funcoes: leitor.funcoes, imports: leitor.imports,
    trecho: (c) => texto.slice(leitor.inicios[c.ini], leitor.fins[c.fim - 1]),
  });
  testes.semAssercao = testes.semAssercao.map((t) => tokens.inicio[t]);
  return {
    funcoes: leitor.funcoes.map((f) => medidaDaFuncao(f, inicios, somas)),
    linhas: somas[inicios.length],
    conteudo: soConteudo(tokens.valores, somas[inicios.length]),
    testes,
    imports: leitor.imports.map(({ alvo, pos, tipo }) => ({ alvo, linha: linhaEm(inicios, pos), tipo: Boolean(tipo) })),
    tokens,
  };
}
