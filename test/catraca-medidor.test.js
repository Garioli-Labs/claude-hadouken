import { test } from 'node:test';
import { testeDeTempo } from './tempo.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { linguagemMedida, medirFonte } from '../src/catraca/medidor.js';

const FIXTURES = fileURLToPath(new URL('./fixtures/catraca/', import.meta.url));
const ler = (nome) => fs.readFileSync(path.join(FIXTURES, nome), 'utf8').replaceAll('\r\n', '\n');
const referencia = JSON.parse(ler('referencia.json'));
const DIFICEIS = ['sintaxe.js.txt', 'tipos.ts.txt', 'tela.tsx.txt'];
const medir = (texto, arquivo = 'a.js') => medirFonte(texto, arquivo);
const unica = (texto, arquivo) => medir(texto, arquivo).funcoes[0];
const semNome = (m) => m.funcoes.map(({ nome, ...f }) => { assert.equal(typeof nome, 'string'); return f; });

for (const nome of DIFICEIS) {
  test(`medidor: ${nome} dá os números do ESLint e do sonarjs`, () => {
    const medida = medirFonte(ler(nome), nome.slice(0, -4));
    assert.ok(medida, 'não entendeu o arquivo');
    assert.ok(referencia[nome].length > 5);
    assert.deepEqual(semNome(medida), referencia[nome]);
  });

  test(`medidor: ${nome} dá o mesmo com CRLF e com BOM`, () => {
    const lf = ler(nome);
    const arquivo = nome.slice(0, -4);
    const { tokens, ...esperado } = medirFonte(lf, arquivo);
    assert.ok(tokens.valores.length > 100);
    for (const texto of [lf.replaceAll('\n', '\r\n'), `\uFEFF${lf}`]) {
      const { tokens: outros, ...medida } = medirFonte(texto, arquivo);
      assert.deepEqual(medida, esperado);
      assert.deepEqual([outros.inicio, outros.fim], [tokens.inicio, tokens.fim]);
    }
  });
}

test('medidor: cada desvio soma um, e o ternário e o && pesam na cognitiva', () => {
  const f = unica('function f(a, b = 1) {\n  // só comentário\n\n  if (a && b) { for (;;) { if (b) break; } } else a?.b;\n  return a ? 1 : 2;\n}');
  assert.deepEqual(f, { nome: 'f', linha: 1, fim: 6, complexidade: 8, cognitiva: 9, linhas: 4, parametros: 2, aninhamento: 3 });
});

test('medidor: nomeia a função por onde ela é guardada', () => {
  const { funcoes } = medir('const a = () => 1; let b; b.c = function () {}; const o = { d: () => 1, e() {} }; class K { f = () => 1; #g() {} } x(() => 1); export default () => 1;');
  assert.deepEqual(funcoes.map((f) => f.nome), ['a', 'c', 'd', 'e', 'f', '#g', '(anônima)', 'default']);
});

test('medidor: linhas do arquivo não contam branco nem comentário', () => {
  assert.equal(medir('// a\n\nconst a = 1; // b\n/* c\nd */\nconst t = `\n\n x`;\n').linhas, 3);
  assert.equal(medir('').linhas, 0);
});

test('medidor: só mede JS e TS', () => {
  for (const a of ['a.js', 'x/a.mjs', 'a.cjs', 'a.jsx', 'a.ts', 'C:\\x y\\ação.TSX', 'a.test.js']) assert.equal(linguagemMedida(a), true, a);
  for (const a of ['a.py', 'a', '.js.txt', 'a.json', 'a.constructor', '', undefined, null]) assert.equal(linguagemMedida(a), false, String(a));
  assert.equal(medirFonte('x', 'a.py'), null);
});

test('medidor: o que não entende vira null, sem lançar', () => {
  const ruins = ['function (', 'const a = ;', 'a b', '"sem fim', '`sem ${fim', '/sem fim', 'class {', '}', 'if (a', '<a>', '<a></b>', '((((', 'x = {a b}', '\0', '#', '\\'];
  for (const r of ruins) assert.equal(medir(r), null, r);
  for (const r of [undefined, null, 1, {}, Buffer.from('x')]) assert.equal(medir(r), null);
  assert.equal(medir('const a: number = 1;'), null);
  assert.equal(medir(`${'('.repeat(200_000)}1${')'.repeat(200_000)}`), null);
});

test('medidor: arquivo cortado em qualquer ponto nunca lança', () => {
  for (const nome of DIFICEIS) {
    const texto = ler(nome);
    for (let i = 0; i < texto.length; i += 23) {
      const m = medirFonte(texto.slice(0, i), nome.slice(0, -4));
      assert.ok(m === null || Array.isArray(m.funcoes));
    }
  }
});

test('medidor: 1 MB, minificado ou não, e texto hostil não travam', () => {
  const minificado = 'var a=function(b,c){return b?c&&b[0]/2:(c,b)=>`${b}`},d=/[/]/g.test("x");for(;;){if(a)break}';
  const hostis = {
    normal: ler('sintaxe.js.txt').replace(/^#!.*/, '').replace(/^(?:import|export) .*$/gm, '').repeat(200),
    minificado: `${minificado};`.repeat(11_000),
    soma: `x=${'a+'.repeat(500_000)}a`,
    string: `x="${'a\\n'.repeat(350_000)}"`,
    comentario: `/*${' *\n'.repeat(350_000)}*/`,
    parenteses: `${'('.repeat(400)}a${')'.repeat(400)};`.repeat(1_200),
    setas: `x=${'(a=('.repeat(300)}1${'))'.repeat(300)}`,
    menores: `x=${'a<'.repeat(300_000)}a`,
    abertos: '`${'.repeat(300_000),
    ses: `${'if(a)b;else '.repeat(80_000)}c`,
  };
  for (const [nome, texto] of Object.entries(hostis)) {
    for (const arquivo of ['a.js', 'a.ts', 'a.tsx']) {
      const inicio = performance.now();
      const m = medirFonte(texto, arquivo);
      const ms = performance.now() - inicio;
      // Leva cerca de 1 s. O limite folgado aguenta CI cheia e ainda pega crescimento quadrático, que levaria minutos.
      assert.ok(ms < 20_000, `${nome} em ${arquivo}: ${Math.round(ms)} ms`);
      if (process.env.CATRACA_TEMPO) console.log(nome, arquivo, Math.round(ms), 'ms', m ? 'ok' : 'null');
    }
  }
  assert.equal(medir(hostis.minificado).funcoes.length, 22_000);
  assert.equal(medir(hostis.ses).funcoes.length, 0);
});

testeDeTempo('medidor: mede o src/ deste repositório em menos de 3 s, sem null', () => {
  const src = fileURLToPath(new URL('../src/', import.meta.url));
  const arquivos = fs.readdirSync(src, { recursive: true }).filter(linguagemMedida).map((a) => [a, fs.readFileSync(path.join(src, a), 'utf8')]);
  const inicio = performance.now();
  const nulos = arquivos.filter(([a, texto]) => medirFonte(texto, a) === null).map(([a]) => a);
  const ms = performance.now() - inicio;
  if (process.env.CATRACA_TEMPO) console.log('src', arquivos.length, 'arquivos', Math.round(ms), 'ms');
  assert.deepEqual(nulos, []);
  assert.ok(arquivos.length > 100);
  assert.ok(ms < 3000, `${Math.round(ms)} ms`);
});
