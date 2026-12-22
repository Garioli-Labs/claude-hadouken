// Comparação da catraca (desenho de 21/12/2026, revisão 4): só contas sobre o
// que o medidor devolve. Cada medida vale pela soma do que passa do limiar:
// função que já estava acima e cresce piora, passar por uma linha pesa pouco,
// e dividir um arquivo só piora se a soma subir. Os limiares são do Hadouken;
// nenhum livro dá um número para barrar.

export const LIMIARES = Object.freeze({
  complexidade: 20, cognitiva: 20, linhas: 80, parametros: 5, aninhamento: 4, linhasArquivo: 400,
});
export const TOLERANCIA = 0.1;
// Linhas repetidas a mais que ainda não contam: um bloco pequeno.
export const FOLGA_REPETICAO = 10;

const POR_FUNCAO = Object.freeze(['complexidade', 'cognitiva', 'linhas', 'parametros', 'aninhamento']);

export const REGRAS = Object.freeze({
  complexidade: { nome: 'complexidade', conserto: 'Extrair função ou Decompor condicional', skill: 'desenho' },
  cognitiva: { nome: 'esforço para ler', conserto: 'Extrair função ou Cláusulas de guarda', skill: 'desenho' },
  linhas: { nome: 'linhas da função', conserto: 'Extrair função', skill: 'desenho' },
  parametros: { nome: 'parâmetros', conserto: 'Introduzir objeto de parâmetros', skill: 'desenho' },
  aninhamento: { nome: 'aninhamento', conserto: 'Cláusulas de guarda', skill: 'desenho' },
  linhasArquivo: { nome: 'linhas do arquivo', conserto: 'Extrair módulo', skill: 'desenho' },
  testesPulados: { nome: 'testes desligados', conserto: 'Religar o teste ou apagar com o motivo', skill: 'testes' },
  semAssercao: { nome: 'testes sem verificação', conserto: 'Escrever a verificação que falharia sem a mudança', skill: 'testes' },
  repeticao: { nome: 'linhas repetidas', conserto: 'Extrair função, se for o mesmo conhecimento', skill: 'desenho' },
  ciclos: { nome: 'dependência em ciclo', conserto: 'Mover a parte comum para um módulo que os dois usem', skill: 'desenho' },
});

const PASTA_DE_TESTE = /(^|\/)(tests?|__tests__|spec|e2e)\//;
const NOME_DE_TESTE = /\.(test|spec)\.[cm]?[jt]sx?$/;
export const ehTeste = (arquivo) => PASTA_DE_TESTE.test(arquivo) || NOME_DE_TESTE.test(arquivo);

const acima = (valor, limiar) => Math.max(0, valor - limiar);

// { regra: excesso } de um arquivo; regra sem excesso fica fora. Em arquivo de
// teste só valem as regras de teste: um `describe` é uma função comprida por
// natureza, e clareza vale mais que reuso.
export function resumir(medida, arquivo, limiares = LIMIARES) {
  const r = {};
  const somar = (regra, n) => { if (n > 0) r[regra] = (r[regra] ?? 0) + n; };
  somar('testesPulados', medida.testes.pulados);
  somar('semAssercao', medida.testes.semAssercao.length);
  if (ehTeste(arquivo)) return r;
  for (const f of medida.funcoes) for (const regra of POR_FUNCAO) somar(regra, acima(f[regra], limiares[regra]));
  // Tradução e tabela crescem com o conteúdo: dividir não as deixa mais claras.
  if (medida.conteudo !== true) somar('linhasArquivo', acima(medida.linhas, limiares.linhasArquivo));
  return r;
}

const pasta = (arquivo) => arquivo.slice(0, arquivo.lastIndexOf('/') + 1);
const chaveDoCiclo = (ciclo) => [...ciclo].sort().join(' > ');

// medidas: Map<arquivo, medida>; repetidos e ciclos, como o medidor devolve.
// Ciclo dentro de uma pasta só não conta: os autores tratam ciclo como regra
// entre componentes. O resultado é JSON puro: é ele que vai para base.json.
export function resumirProjeto({ medidas, repetidos = [], ciclos = [] }, limiares = LIMIARES) {
  const arquivos = {};
  let testes = 0;
  for (const [arquivo, medida] of medidas) {
    testes += medida.testes.total;
    const r = resumir(medida, arquivo, limiares);
    if (Object.keys(r).length > 0) arquivos[arquivo] = r;
  }
  return {
    arquivos,
    testes,
    repeticao: repetidos.filter((c) => !ehTeste(c.a.arquivo) && !ehTeste(c.b.arquivo)).reduce((s, c) => s + c.linhas, 0),
    ciclos: ciclos.filter((c) => new Set(c.map(pasta)).size > 1).map(chaveDoCiclo).sort(),
  };
}

const valorDe = (resumo, arquivo, regra) => (Object.hasOwn(resumo.arquivos, arquivo) ? resumo.arquivos[arquivo][regra] ?? 0 : 0);

function diferencaPorArquivo(antes, agora, regra) {
  const nomes = new Set([...Object.keys(antes.arquivos), ...Object.keys(agora.arquivos)]);
  return [...nomes]
    .map((arquivo) => ({ arquivo, antes: valorDe(antes, arquivo, regra), agora: valorDe(agora, arquivo, regra) }))
    .filter((d) => d.antes !== d.agora)
    .sort((a, b) => (b.agora - b.antes) - (a.agora - a.antes) || (a.arquivo < b.arquivo ? -1 : 1));
}

const total = (resumo, regra) => Object.keys(resumo.arquivos).reduce((s, a) => s + valorDe(resumo, a, regra), 0);

// Dois resumos → { piorou, melhorou }, itens { regra, antes, agora, arquivos }.
// A tolerância é uma fração do limiar; teste desligado ou vazio não tem folga.
export function comparar(antes, agora, { limiares = LIMIARES, tolerancia = TOLERANCIA, folgaRepeticao = FOLGA_REPETICAO } = {}) {
  const piorou = [];
  const melhorou = [];
  const julgar = (regra, a, b, folga, extra) => {
    if (b - a > folga) piorou.push({ regra, antes: a, agora: b, ...extra() });
    else if (b < a) melhorou.push({ regra, antes: a, agora: b });
  };
  for (const regra of Object.keys(REGRAS)) {
    if (regra === 'repeticao' || regra === 'ciclos') continue;
    const folga = Object.hasOwn(limiares, regra) ? limiares[regra] * tolerancia : 0;
    julgar(regra, total(antes, regra), total(agora, regra), folga, () => ({
      arquivos: diferencaPorArquivo(antes, agora, regra).filter((d) => d.agora > d.antes),
    }));
  }
  julgar('repeticao', antes.repeticao, agora.repeticao, folgaRepeticao, () => ({ arquivos: [] }));
  const novos = agora.ciclos.filter((c) => !antes.ciclos.includes(c));
  if (novos.length > 0) piorou.push({ regra: 'ciclos', antes: antes.ciclos.length, agora: agora.ciclos.length, arquivos: [], ciclos: novos });
  else if (agora.ciclos.length < antes.ciclos.length) melhorou.push({ regra: 'ciclos', antes: antes.ciclos.length, agora: agora.ciclos.length });
  return { piorou, melhorou };
}

export const ANONIMA = '(anônima)';
const igual = (a, b) => a.nome === b.nome && POR_FUNCAO.every((r) => a[r] === b[r]);

// As funções de `de` sem par idêntico em `contra`: as que mudaram.
function mudadas(de, contra = []) {
  const livres = [...contra];
  return de.filter((f) => {
    const i = livres.findIndex((g) => igual(f, g));
    if (i !== -1) livres.splice(i, 1);
    return i === -1;
  });
}

// O valor anterior de cada função mudada do arquivo. O par sai do mesmo
// arquivo, pela ordem entre as de mesmo nome; de outro arquivo, só se a função
// saiu de lá. Sem par certo, null: melhor calar o "antes" que errar.
function paresDeAntes(arquivo, nova, velha) {
  const agora = mudadas(nova.get(arquivo).funcoes, velha.get(arquivo)?.funcoes);
  const saiu = (a) => mudadas(velha.get(a)?.funcoes ?? [], nova.get(a)?.funcoes);
  const daqui = saiu(arquivo);
  const deFora = [...velha.keys()].filter((a) => a !== arquivo).flatMap(saiu);
  return agora.map((f) => {
    const mesmas = daqui.filter((v) => v.nome === f.nome);
    const irmas = agora.filter((v) => v.nome === f.nome);
    if (mesmas.length > 0) return { f, antes: mesmas.length === irmas.length ? mesmas[irmas.indexOf(f)] : null };
    return { f, antes: deFora.find((v) => igual(v, f)) ?? (f.nome === ANONIMA ? null : deFora.find((v) => v.nome === f.nome) ?? null) };
  });
}

// Aponta a função que mais explica a piora, com o valor dela antes e agora
// (null = nova ou sem par). `nova` tem as medidas de agora e `velha`, as de antes.
export function localizar(item, nova, velha, limiares = LIMIARES) {
  const arquivo = item.arquivos[0]?.arquivo ?? null;
  const medida = arquivo === null ? undefined : nova.get(arquivo);
  if (medida === undefined) return { arquivo, nome: null, linha: null, antes: item.antes, agora: item.agora };
  if (item.regra === 'linhasArquivo') return { arquivo, nome: null, linha: null, antes: velha.get(arquivo)?.linhas ?? null, agora: medida.linhas };
  if (!POR_FUNCAO.includes(item.regra)) {
    const linha = item.regra === 'semAssercao' ? medida.testes.semAssercao[0] ?? null : null;
    return { arquivo, nome: null, linha, antes: item.antes, agora: item.agora };
  }
  const candidatas = paresDeAntes(arquivo, nova, velha).filter(({ f }) => f[item.regra] > limiares[item.regra])
    .map(({ f, antes }) => ({ arquivo, nome: f.nome, linha: f.linha, antes: antes?.[item.regra] ?? null, agora: f[item.regra] }));
  const cresceu = (c) => c.agora - Math.max(c.antes ?? 0, limiares[item.regra]);
  candidatas.sort((a, b) => cresceu(b) - cresceu(a) || b.agora - a.agora);
  return candidatas[0] ?? { arquivo, nome: null, linha: null, antes: item.antes, agora: item.agora };
}
