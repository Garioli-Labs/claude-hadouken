// Confere o medidor da catraca contra as ferramentas de referência, função a
// função. Só para desenvolvimento: o plugin não usa nem instala nada disto.
//
//   node bench/catraca-corpus.mjs --ferramentas <pasta> [--diferencas N] <pasta>…
//   node bench/catraca-corpus.mjs --ferramentas <pasta> --gravar
//
// <pasta> das ferramentas: cópia de .github/qualidade/package.json e do
// lockfile, com `npm ci --ignore-scripts` e depois
// `npm i --ignore-scripts @typescript-eslint/parser typescript@5`.
// --gravar refaz a referência das fixtures de test/fixtures/catraca.
//
// Medido em 22/12/2026 com eslint 10.17.0, eslint-plugin-sonarjs 4.2.3, jscpd
// 5.4.4, @typescript-eslint/parser 8.77.0 e typescript 5.9.3, em src,
// kit/hooks, vscode e scripts daqui, express 5.1.0, hono 4.10.0, nest 11.1.0 e
// excalidraw 0.18.0: 31 mil funções, 100% iguais nas cinco medidas por função.
// Repetição: 2 287 de 2 290 blocos do jscpd, nenhum a mais. Os 3 que faltam
// são da segunda passada dele, para trechos com três ou mais cópias, que não
// foi refeita. O ESLint sem Babel não lê 4 arquivos .js com decorador do nest.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { linguagemMedida, medirFonte, repetidos } from '../src/catraca/medidor.js';

const FIXTURES = fileURLToPath(new URL('../test/fixtures/catraca/', import.meta.url));
const FORA = new Set(['node_modules', '.git', 'dist', 'venv']);
const MEDIDAS = ['complexidade', 'cognitiva', 'linhas', 'parametros', 'aninhamento'];
const REGRAS = {
  complexity: ['complexidade', /complexity of (\d+)/],
  'sonarjs/cognitive-complexity': ['cognitiva', /from (\d+) to/],
  'max-lines-per-function': ['linhas', /lines \((\d+)\)/],
  'max-params': ['parametros', /parameters \((\d+)\)/],
  'max-depth': ['aninhamento', /deeply \((\d+)\)/],
};
// Bloco static e valor de campo são contas à parte no ESLint, não funções.
const NAO_E_FUNCAO = /^Class (?:field initializer|static block)/;
const TIPO_DE_FUNCAO = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);

function listar(alvo) {
  if (fs.statSync(alvo).isFile()) return linguagemMedida(alvo) ? [alvo] : [];
  return fs.readdirSync(alvo, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory() && FORA.has(e.name)) return [];
    return e.isDirectory() || e.isFile() ? listar(path.join(alvo, e.name)) : [];
  });
}

const lerFonte = (arq) => fs.readFileSync(arq, 'utf8').replaceAll('\r\n', '\n');

async function referencia(ferramentas) {
  const pedir = createRequire(path.join(ferramentas, 'package.json'));
  const { Linter } = pedir('eslint');
  const sonarjs = pedir('eslint-plugin-sonarjs');
  const parser = pedir('@typescript-eslint/parser');
  // Uma mensagem por função e regra, com a posição do nó da função no fim.
  const funcaoDe = (no) => { while (no && !TIPO_DE_FUNCAO.has(no.type)) no = no.parent; return no; };
  let achadas;
  const lista = { create: () => ({
    ':function': (no) => {
      const membro = no.parent.value === no && (no.parent.type === 'MethodDefinition' || (no.parent.type === 'Property' && (no.parent.method || no.parent.kind !== 'init')));
      const inicio = membro ? no.parent : no;
      achadas.push({ no, ini: inicio.range[0], linha: inicio.loc.start.line, fim: inicio.loc.end.line, complexidade: 0, cognitiva: 0, linhas: 0, parametros: 0, aninhamento: 0 });
    },
  }) };
  // As regras rodam embrulhadas: o aviso de cada uma vai para a função certa.
  const embrulhar = (nome, regra) => ({
    meta: { ...regra.meta, schema: false },
    create(ctx) {
      const [medida, numero] = REGRAS[nome];
      let atual = null;
      const report = (r) => {
        const texto = (r.message ?? regra.meta.messages[r.messageId]).replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => r.data[k]);
        if (NAO_E_FUNCAO.test(texto)) return;
        const alvo = r.node && medida !== 'aninhamento' ? r.node : funcaoDe(r.node ?? atual);
        const no = alvo && ['MethodDefinition', 'Property'].includes(alvo.type) ? alvo.value : alvo;
        // Dentro de bloco static a conta não é da função em volta.
        for (let p = r.node; medida === 'aninhamento' && p && p !== no; p = p.parent) if (p.type === 'StaticBlock') return;
        const f = achadas.find((x) => x.no === no);
        if (f) f[medida] = Math.max(f[medida], Number(numero.exec(texto)[1]));
      };
      const visitas = regra.create(Object.create(ctx, { report: { value: report } }));
      const sai = visitas[':function:exit'];
      if (sai) visitas[':function:exit'] = (no) => { atual = no; sai(no); };
      return visitas;
    },
  });
  const nativas = pedir('eslint/use-at-your-own-risk').builtinRules;
  const regras = { lista };
  for (const nome of Object.keys(REGRAS)) regras[nome.replace('sonarjs/', '')] = embrulhar(nome, nome.startsWith('sonarjs/') ? sonarjs.rules['cognitive-complexity'] : nativas.get(nome));
  const linter = new Linter();
  return (texto, arquivo) => {
    achadas = [];
    const ts = /\.tsx?$/.test(arquivo);
    const mensagens = linter.verify(texto, [{
      files: ['**/*.{js,mjs,cjs,jsx,ts,tsx}'],
      languageOptions: { ecmaVersion: 'latest', sourceType: arquivo.endsWith('.cjs') ? 'commonjs' : 'module', ...(ts && { parser }), parserOptions: { ecmaFeatures: { jsx: !arquivo.endsWith('.ts') } } },
      linterOptions: { reportUnusedDisableDirectives: 'off', noInlineConfig: true },
      plugins: { c: { rules: regras } },
      rules: {
        'c/lista': 1, 'c/complexity': [1, 0], 'c/cognitive-complexity': [1, 0], 'c/max-params': [1, 0], 'c/max-depth': [1, 0],
        'c/max-lines-per-function': [1, { max: 0, skipBlankLines: true, skipComments: true }],
      },
    }], { filename: `x${path.extname(arquivo)}` });
    const fatal = mensagens.find((m) => m.fatal);
    if (fatal) return { erro: fatal.message };
    return { funcoes: achadas.sort((a, b) => a.ini - b.ini).map(({ no, ini, ...f }) => { void no; void ini; return f; }) };
  };
}

function compararArquivo(arq, texto, medir, conta) {
  const ref = medir(texto, arq);
  const meu = medirFonte(texto, arq);
  if (ref.erro) {
    conta.semReferencia.push(`${arq}: ${ref.erro}${meu ? '' : ' (o medidor também não entende)'}`);
    return;
  }
  conta.arquivos++;
  conta.funcoes += ref.funcoes.length;
  if (!meu) conta.diferencas.push(`${arq}: null, ${ref.funcoes.length} funções`);
  // Pela linha e pela ordem dentro dela; função a mais no medidor é erro.
  const chave = (f, i, todas) => `${f.linha}#${i - todas.findIndex((x) => x.linha === f.linha)}`;
  const minhas = new Map((meu?.funcoes ?? []).map((f, i, t) => [chave(f, i, t), f]));
  ref.funcoes.forEach((f, i, t) => {
    const k = chave(f, i, t);
    for (const m of MEDIDAS) {
      if (minhas.get(k)?.[m] === f[m]) conta.iguais[m]++;
      else if (meu) conta.diferencas.push(`${arq}:${f.linha} ${m}: referência ${f[m]}, medidor ${minhas.get(k)?.[m]}`);
    }
    minhas.delete(k);
  });
  for (const f of minhas.values()) conta.diferencas.push(`${arq}:${f.linha} função a mais: ${f.nome}`);
}

function rodarJscpd(ferramentas, arquivos, base) {
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), 'catraca-'));
  // Cópia em nomes curtos: a linha de comando não aguenta milhares de caminhos.
  for (const a of arquivos) {
    const para = path.join(saida, 'fonte', path.relative(base, a));
    fs.mkdirSync(path.dirname(para), { recursive: true });
    fs.writeFileSync(para, lerFonte(a));
  }
  try {
    execFileSync(process.execPath, [path.join(ferramentas, 'node_modules', 'jscpd', 'run-jscpd.js'), '--min-tokens', '60', '--no-gitignore', '--max-size', '10mb',
      '--format', 'javascript,jsx,typescript,tsx', '--reporters', 'json', '--output', saida, 'fonte'], { cwd: saida, stdio: ['ignore', 'ignore', 'inherit'] });
    return JSON.parse(fs.readFileSync(path.join(saida, 'jscpd-report.json'), 'utf8'));
  } finally {
    fs.rmSync(saida, { recursive: true, force: true });
  }
}

const lado = (nome, de, ate) => `${nome.replaceAll('\\', '/').replace(/^(?:\.\/)?fonte\//, '')}:${de}-${ate}`;

function blocosDoJscpd(ferramentas, arquivos, base) {
  const { duplicates } = rodarJscpd(ferramentas, arquivos, base);
  return duplicates.map(({ firstFile: a, secondFile: b }) => [lado(a.name, a.start, a.end), lado(b.name, b.start, b.end)].sort().join(' = ')).sort();
}

function linhasRepetidas(pares) {
  const linhas = new Set();
  for (const par of pares) for (const l of par.split(' = ')) {
    const [, arq, de, ate] = /^(.*):(\d+)-(\d+)$/.exec(l);
    for (let i = Number(de); i <= Number(ate); i++) linhas.add(`${arq}:${i}`);
  }
  return linhas;
}

function compararRepeticao(ferramentas, arquivos, base, diferencas) {
  const rel = (a) => path.relative(base, a).replaceAll('\\', '/');
  const medidos = arquivos.map((a) => ({ arquivo: rel(a), ...medirFonte(lerFonte(a), a) })).filter((a) => a.tokens);
  const meus = new Set(repetidos(medidos).map(({ a, b }) => [lado(a.arquivo, a.inicio, a.fim), lado(b.arquivo, b.inicio, b.fim)].sort().join(' = ')));
  const dele = new Set(blocosDoJscpd(ferramentas, arquivos, base));
  const comuns = [...dele].filter((p) => meus.has(p)).length;
  const [lm, ld] = [linhasRepetidas(meus), linhasRepetidas(dele)];
  let funcoes = 0;
  let iguais = 0;
  for (const m of medidos) for (const f of m.funcoes) {
    funcoes++;
    let igual = true;
    for (let i = f.linha; i <= f.fim && igual; i++) igual = lm.has(`${m.arquivo}:${i}`) === ld.has(`${m.arquivo}:${i}`);
    if (igual) iguais++;
  }
  for (const p of dele) if (!meus.has(p)) diferencas.push(`só no jscpd: ${p}`);
  for (const p of meus) if (!dele.has(p)) diferencas.push(`só no medidor: ${p}`);
  return { blocosJscpd: dele.size, blocosMedidor: meus.size, comuns, funcoes, iguais, linhasJscpd: ld.size, linhasComuns: [...ld].filter((l) => lm.has(l)).length };
}

// As fixtures terminam em .txt para o `node --test` não as executar.
function gravarFixtures(medir, ferramentas) {
  const nomes = (pasta) => fs.readdirSync(pasta).filter((n) => n.endsWith('.txt')).sort();
  const pares = nomes(FIXTURES).map((nome) => {
    const { funcoes, erro } = medir(lerFonte(path.join(FIXTURES, nome)), nome.slice(0, -4));
    if (erro) throw new Error(`${nome}: ${erro}`);
    return [nome, funcoes];
  });
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'catraca-'));
  const pasta = path.join(FIXTURES, 'repeticao');
  const copias = nomes(pasta).map((n) => path.join(base, n.slice(0, -4)));
  for (const c of copias) fs.writeFileSync(c, lerFonte(path.join(pasta, `${path.basename(c)}.txt`)));
  pares.push(['repeticao', blocosDoJscpd(ferramentas, copias, base)]);
  fs.rmSync(base, { recursive: true, force: true });
  const linhas = pares.map(([nome, itens]) => `  ${JSON.stringify(nome)}: [\n${itens.map((f) => `    ${JSON.stringify(f)}`).join(',\n')}\n  ]`);
  fs.writeFileSync(path.join(FIXTURES, 'referencia.json'), `{\n${linhas.join(',\n')}\n}\n`);
}

const args = process.argv.slice(2);
const valorDe = (nome) => (args.includes(nome) ? args.splice(args.indexOf(nome), 2)[1] : undefined);
const ferramentas = path.resolve(valorDe('--ferramentas') ?? '.');
const mostrar = Number(valorDe('--diferencas') ?? 40);
const medir = await referencia(ferramentas);
if (args.includes('--gravar')) gravarFixtures(medir, ferramentas);
else {
  const pct = (a, b) => `${((100 * a) / (b || 1)).toFixed(2)}%`;
  for (const base of args) {
    const conta = { arquivos: 0, funcoes: 0, iguais: Object.fromEntries(MEDIDAS.map((m) => [m, 0])), diferencas: [], semReferencia: [] };
    const arquivos = listar(base);
    for (const a of arquivos) compararArquivo(a, lerFonte(a), medir, conta);
    const rep = compararRepeticao(ferramentas, arquivos, base, conta.diferencas);
    console.log(`\n${path.basename(base)}: ${conta.arquivos} arquivos, ${conta.funcoes} funções`);
    for (const m of MEDIDAS) console.log(`  ${m.padEnd(12)} ${conta.iguais[m]} ${pct(conta.iguais[m], conta.funcoes)}`);
    console.log(`  repetição    ${rep.iguais}/${rep.funcoes} funções ${pct(rep.iguais, rep.funcoes)}; blocos ${rep.comuns} iguais de ${rep.blocosJscpd} (medidor achou ${rep.blocosMedidor}); linhas ${rep.linhasComuns}/${rep.linhasJscpd}`);
    for (const d of [...conta.semReferencia.map((x) => `sem referência: ${x}`), ...conta.diferencas].slice(0, mostrar)) console.log(`  - ${d}`);
  }
}
