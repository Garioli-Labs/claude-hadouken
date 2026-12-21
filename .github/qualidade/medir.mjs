// Catraca de qualidade. Mede o código próprio do Hadouken com as
// regras da medição da v0.8.3 e compara com base.json, por arquivo e regra:
// - piorou em algum ponto: sai com 1 e diz onde;
// - só melhorou: sai com 1 e pede para gravar a base nova, para a melhora
//   não poder ser desfeita depois sem ninguém ver;
// - igual: sai com 0.
// Uso: node .github/qualidade/medir.mjs [--gravar]
// As ferramentas vêm de .github/qualidade/node_modules (npm ci --prefix
// .github/qualidade); o plugin continua sem dependências. Este módulo só as
// chama quando roda como programa: o teste importa a lógica sem elas.
// As versões são atualizadas à mão, fora do Dependabot: versão nova de
// ferramenta pode mudar a contagem e pede base nova no mesmo PR.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(aqui, '..', '..');
const BASE = path.join(aqui, 'base.json');
// Código próprio. Fora: test/ e bench/ (não vão no hot path), o graphify e o
// vendor/ do kit (de terceiros) e hooks/painel.tsx (TypeScript).
const PASTAS = ['src', 'kit/hooks', 'vscode', 'scripts', '.github/scripts', '.github/qualidade/medir.mjs'];

const relativo = (arq, raiz) => path.relative(raiz, arq).split(path.sep).join('/');

function somar(conta, arq, regra, n) {
  (conta[arq] ??= {})[regra] = (conta[arq][regra] ?? 0) + n;
}

export function contarEslint(resultados, raiz) {
  const conta = {};
  for (const r of resultados) {
    for (const m of r.messages) somar(conta, relativo(r.filePath, raiz), m.ruleId ?? 'erro-de-leitura', 1);
  }
  return conta;
}

export function contarJscpd(relatorio, raiz) {
  const conta = {};
  for (const d of relatorio.duplicates ?? []) {
    for (const lado of [d.firstFile, d.secondFile]) somar(conta, relativo(path.resolve(raiz, lado.name), raiz), 'linhas-repetidas', d.lines);
  }
  return conta;
}

export function juntar(...contas) {
  const total = {};
  for (const c of contas) for (const [arq, regras] of Object.entries(c)) for (const [r, n] of Object.entries(regras)) somar(total, arq, r, n);
  return total;
}

export function comparar(base, atual) {
  const piorou = [];
  const melhorou = [];
  const arquivos = [...new Set([...Object.keys(base), ...Object.keys(atual)])].sort();
  for (const arquivo of arquivos) {
    const regras = [...new Set([...Object.keys(base[arquivo] ?? {}), ...Object.keys(atual[arquivo] ?? {})])].sort();
    for (const regra of regras) {
      const antes = base[arquivo]?.[regra] ?? 0;
      const agora = atual[arquivo]?.[regra] ?? 0;
      if (agora > antes) piorou.push({ arquivo, regra, antes, agora });
      else if (agora < antes) melhorou.push({ arquivo, regra, antes, agora });
    }
  }
  return { piorou, melhorou };
}

function ferramenta(...partes) {
  return path.join(aqui, 'node_modules', ...partes);
}

function rodarEslint() {
  // Sai com 1 quando há achado; o JSON vem do arquivo, não do código de saída.
  const saida = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'catraca-')), 'eslint.json');
  try {
    execFileSync(process.execPath, [ferramenta('eslint', 'bin', 'eslint.js'), '--config', path.join(aqui, 'eslint.config.mjs'),
      '--no-warn-ignored', '--no-inline-config', '-f', 'json', '-o', saida, ...PASTAS], { cwd: repo, stdio: ['ignore', 'ignore', 'inherit'] });
  } catch (e) {
    if (!fs.existsSync(saida)) throw e;
  }
  return JSON.parse(fs.readFileSync(saida, 'utf8'));
}

function rodarJscpd() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catraca-'));
  execFileSync(process.execPath, [ferramenta('jscpd', 'run-jscpd.js'), '--min-tokens', '60', '--format', 'javascript',
    '--reporters', 'json', '--output', dir, ...PASTAS], { cwd: repo, stdio: ['ignore', 'ignore', 'inherit'] });
  return JSON.parse(fs.readFileSync(path.join(dir, 'jscpd-report.json'), 'utf8'));
}

export function medir() {
  return juntar(contarEslint(rodarEslint(), repo), contarJscpd(rodarJscpd(), repo));
}

function ordenado(conta) {
  return Object.fromEntries(Object.keys(conta).sort().map((a) => [a, Object.fromEntries(Object.keys(conta[a]).sort().map((r) => [r, conta[a][r]]))]));
}

function principal(args) {
  const atual = medir();
  if (args.includes('--gravar')) {
    fs.writeFileSync(BASE, `${JSON.stringify(ordenado(atual), null, 2)}\n`);
    console.log(`base gravada: ${Object.keys(atual).length} arquivos com achados`);
    return 0;
  }
  const { piorou, melhorou } = comparar(JSON.parse(fs.readFileSync(BASE, 'utf8')), atual);
  const linha = (x) => `  ${x.arquivo}: ${x.regra} ${x.antes} → ${x.agora}`;
  if (piorou.length) {
    console.log(`A qualidade piorou em ${piorou.length} ponto(s):\n${piorou.map(linha).join('\n')}`);
    console.log('Melhore o código ou, se a piora for de propósito, rode `node .github/qualidade/medir.mjs --gravar` e explique no PR.');
    return 1;
  }
  if (melhorou.length) {
    console.log(`A qualidade melhorou em ${melhorou.length} ponto(s):\n${melhorou.map(linha).join('\n')}`);
    console.log('Rode `node .github/qualidade/medir.mjs --gravar` e commite a base, para a melhora ficar presa.');
    return 1;
  }
  console.log('Qualidade igual à base.');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = principal(process.argv.slice(2));
