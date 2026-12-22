import { test } from 'node:test';
import assert from 'node:assert/strict';
import { medirFonte } from '../src/catraca/medidor.js';
import { LIMIARES, comparar, ehTeste, localizar, resumir, resumirProjeto } from '../src/catraca/comparar.js';

const fn = (extra = {}) => ({ nome: 'f', linha: 1, fim: 9, complexidade: 1, cognitiva: 0, linhas: 5, parametros: 0, aninhamento: 0, ...extra });
const medida = (funcoes = [], extra = {}) => ({ funcoes, linhas: 50, testes: { total: 0, pulados: 0, semAssercao: [] }, imports: [], tokens: [], ...extra });
const projeto = (arquivos, extra = {}) => resumirProjeto({ medidas: new Map(Object.entries(arquivos)), ...extra });
const regras = (r) => r.piorou.map((i) => i.regra);

test('resumir: só o que passa do limiar, somado; no limiar exato não conta', () => {
  const noLimite = Object.fromEntries(Object.entries(LIMIARES).filter(([k]) => k !== 'linhasArquivo'));
  assert.deepEqual(resumir(medida([fn(noLimite)], { linhas: 400 }), 'src/a.js'), {});
  assert.deepEqual(resumir(medida([fn({ complexidade: 23 }), fn({ complexidade: 21 })], { linhas: 410 }), 'src/a.js'), { complexidade: 4, linhasArquivo: 10 });
});

test('arquivo só de textos não é acusado de grande; código do mesmo tamanho é', () => {
  const textos = `export default {\n${Array.from({ length: 900 }, (_, i) => `  frase${i}: 'Texto (com parêntese) ${i}',`).join('\n')}\n  total: (n) => \`\${n} itens\`,\n};\n`;
  const codigo = Array.from({ length: 900 }, (_, i) => `rodar(${i});`).join('\n');
  assert.deepEqual(resumir(medirFonte(textos, 'src/pt.js'), 'src/pt.js'), {});
  assert.deepEqual(resumir(medirFonte(codigo, 'src/a.js'), 'src/a.js'), { linhasArquivo: 500 });
});

test('em arquivo de teste só valem as regras de teste', () => {
  const m = medida([fn({ linhas: 900 })], { linhas: 2_000, testes: { total: 3, pulados: 1, semAssercao: [7, 9] } });
  assert.deepEqual(resumir(m, 'test/a.test.js'), { testesPulados: 1, semAssercao: 2 });
  for (const a of ['test/a.js', 'src/__tests__/x.ts', 'src/a.spec.tsx', 'a.test.mjs']) assert.ok(ehTeste(a), a);
  for (const a of ['src/teste.js', 'src/latest/a.js', 'src/contest.js', 'src/spec.js']) assert.ok(!ehTeste(a), a);
});

test('função que já estava acima e cresce piora; crescer dentro da folga não', () => {
  const antes = projeto({ 'a.js': medida([fn({ linhas: 100 })]) });
  assert.deepEqual(regras(comparar(antes, projeto({ 'a.js': medida([fn({ linhas: 120 })]) }))), ['linhas']);
  assert.deepEqual(regras(comparar(antes, projeto({ 'a.js': medida([fn({ linhas: 108 })]) }))), []);
  assert.deepEqual(regras(comparar(antes, projeto({ 'a.js': medida([fn({ linhas: 109 })]) }))), ['linhas']);
  assert.deepEqual(regras(comparar(antes, projeto({ 'a.js': medida([fn({ linhas: 101 })]) }), { tolerancia: 0 })), ['linhas']);
});

test('renomear e dividir não pioram; dividir com soma maior piora', () => {
  const grande = medida([fn({ complexidade: 30 })], { linhas: 600 });
  const antes = projeto({ 'a.js': grande });
  assert.deepEqual(comparar(antes, projeto({ 'b.js': grande })), { piorou: [], melhorou: [] });
  const dividido = comparar(antes, projeto({ 'a.js': medida([], { linhas: 300 }), 'b.js': medida([fn({ complexidade: 30 })], { linhas: 300 }) }));
  assert.deepEqual(regras(dividido), []);
  assert.deepEqual(dividido.melhorou, [{ regra: 'linhasArquivo', antes: 200, agora: 0 }]);
  const pior = projeto({ 'a.js': medida([fn({ complexidade: 30 })]), 'b.js': medida([fn({ complexidade: 30 })]) });
  assert.deepEqual(comparar(antes, pior).piorou, [{ regra: 'complexidade', antes: 10, agora: 20, arquivos: [{ arquivo: 'b.js', antes: 0, agora: 10 }] }]);
});

test('teste desligado ou sem verificação piora sem folga', () => {
  const com = (testes) => projeto({ 'a.test.js': medida([], { testes: { total: 5, pulados: 0, semAssercao: [], ...testes } }) });
  assert.deepEqual(regras(comparar(com({}), com({ pulados: 1 }))), ['testesPulados']);
  assert.deepEqual(regras(comparar(com({}), com({ semAssercao: [3] }))), ['semAssercao']);
  assert.deepEqual(comparar(com({ pulados: 1 }), com({})).melhorou, [{ regra: 'testesPulados', antes: 1, agora: 0 }]);
});

test('repetição: fora de testes e só acima da folga', () => {
  const clone = (a, b, linhas) => ({ a: { arquivo: a, inicio: 1, fim: linhas }, b: { arquivo: b, inicio: 1, fim: linhas }, linhas });
  const com = (...repetidos) => projeto({}, { repetidos });
  assert.deepEqual(regras(comparar(com(), com(clone('a.js', 'b.js', 10)))), []);
  assert.deepEqual(regras(comparar(com(), com(clone('a.js', 'b.js', 11)))), ['repeticao']);
  assert.deepEqual(regras(comparar(com(), com(clone('a.js', 'test/b.js', 99)))), []);
});

test('ciclo: só o novo e entre pastas; trocar um por outro ainda piora', () => {
  const com = (...ciclos) => projeto({}, { ciclos });
  assert.deepEqual(regras(comparar(com(), com(['x/a.js', 'x/b.js']))), []);
  const r = comparar(com(['x/a.js', 'y/b.js']), com(['x/a.js', 'z/c.js']));
  assert.deepEqual(r.piorou.map((i) => i.ciclos), [['x/a.js > z/c.js']]);
  assert.deepEqual(regras(comparar(com(['x/a.js', 'y/b.js']), com(['y/b.js', 'x/a.js']))), [], 'a ordem não importa');
  assert.deepEqual(comparar(com(['x/a.js', 'y/b.js']), com()).melhorou.map((i) => i.regra), ['ciclos']);
});

test('localizar: a função que mais cresceu, com o valor de antes', () => {
  const velha = new Map([['a.js', medida([fn({ nome: 'x', complexidade: 40 }), fn({ nome: 'y', complexidade: 18 })])]]);
  const nova = new Map([['a.js', medida([fn({ nome: 'x', complexidade: 41 }), fn({ nome: 'y', linha: 30, complexidade: 35 })])]]);
  const [item] = comparar(resumirProjeto({ medidas: velha }), resumirProjeto({ medidas: nova })).piorou;
  assert.deepEqual(localizar(item, nova, velha), { arquivo: 'a.js', nome: 'y', linha: 30, antes: 18, agora: 35 });
  const doZero = new Map();
  const [novo] = comparar(resumirProjeto({ medidas: doZero }), resumirProjeto({ medidas: nova })).piorou;
  assert.equal(localizar(novo, nova, doZero).antes, null);
});

test('o resumo é JSON puro e aceita nome de arquivo hostil', () => {
  const r = resumirProjeto({ medidas: new Map([['__proto__', medida([fn({ complexidade: 30 })])], ['constructor', medida()]]) });
  assert.deepEqual(comparar(JSON.parse(JSON.stringify(r)), r), { piorou: [], melhorou: [] });
});

test('localizar: tamanho do arquivo e teste sem verificação', () => {
  const ver = (a, b) => {
    const [velha, nova] = [a, b].map((o) => new Map(Object.entries(o)));
    const r = comparar(resumirProjeto({ medidas: velha }), resumirProjeto({ medidas: nova }));
    return localizar(r.piorou[0], nova, velha);
  };
  const grande = (linhas) => medida([], { linhas });
  assert.deepEqual(ver({ 'a.js': grande(300) }, { 'a.js': grande(500) }), { arquivo: 'a.js', nome: null, linha: null, antes: 300, agora: 500 });
  assert.equal(ver({}, { 'a.js': grande(500) }).antes, null);
  const testes = (semAssercao, pulados = 0) => medida([], { testes: { total: 5, pulados, semAssercao } });
  assert.equal(ver({}, { 'a.test.js': testes([7, 9]) }).linha, 7);
  assert.equal(ver({}, { 'a.test.js': testes([], 1) }).linha, null);
});

test('o item lista só os arquivos que pioraram, do pior para o melhor', () => {
  const com = (v) => projeto(Object.fromEntries(Object.entries(v).map(([a, complexidade]) => [a, medida([fn({ complexidade })])])));
  const antes = com({ 'a.js': 30, 'b.js': 30, 'c.js': 30, 'e.js': 5 });
  assert.deepEqual(Object.keys(antes.arquivos), ['a.js', 'b.js', 'c.js']);
  const [item] = comparar(antes, com({ 'a.js': 31, 'b.js': 30, 'c.js': 25, 'd.js': 40, 'e.js': 31 })).piorou;
  assert.deepEqual(item.arquivos.map((d) => d.arquivo), ['d.js', 'e.js', 'a.js']);
});

test('localizar: acusa a função que mudou, mesmo com nome repetido ou sem nome', () => {
  const ver = (a, b) => {
    const [velha, nova] = [a, b].map((o) => new Map(Object.entries(o).map(([k, fs]) => [k, medida(fs.map(([nome, complexidade], i) => fn({ nome, complexidade, linha: i + 1 })))])));
    const { nome, linha, antes, agora, arquivo } = localizar(comparar(resumirProjeto({ medidas: velha }), resumirProjeto({ medidas: nova })).piorou[0], nova, velha);
    return [arquivo, nome, linha, antes, agora];
  };
  const x = '(anônima)';
  assert.deepEqual(ver({ 'r.js': [[x, 41], [x, 11]] }, { 'r.js': [[x, 41], [x, 31]] }), ['r.js', x, 2, 11, 31]);
  assert.deepEqual(ver({ 'a.js': [['render', 41]], 'b.js': [['render', 11]] }, { 'a.js': [['render', 41]], 'b.js': [['render', 31]] }), ['b.js', 'render', 1, 11, 31]);
  assert.deepEqual(ver({ 'a.js': [['f', 25]] }, { 'a.js': [], 'b.js': [['f', 35]] }), ['b.js', 'f', 1, 25, 35], 'mudou de arquivo e cresceu');
  assert.deepEqual(ver({ 'a.js': [['f', 25]] }, { 'a.js': [['f', 25]], 'b.js': [['f', 35]] }), ['b.js', 'f', 1, null, 35], 'a outra f continua lá');
  assert.deepEqual(ver({ 'r.js': [[x, 5], [x, 11]] }, { 'r.js': [[x, 31]] }), ['r.js', x, 1, null, 31], 'sem par certo não inventa o antes');
});
