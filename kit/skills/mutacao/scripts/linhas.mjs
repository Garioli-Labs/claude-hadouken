#!/usr/bin/env node
// Linhas de código alteradas no ramo, para o teste de mutação.
// Uso: node linhas.mjs [base]   (sem base: o ponto em que o ramo saiu da principal)
// Saída: uma linha `arquivo:ini-fim[,ini-fim]` por arquivo e, havendo JS ou
// TS, o argumento --mutate do StrykerJS já montado.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const CODIGO = /\.(?:[cm]?[jt]sx?|py|cs|java|kt|scala|groovy)$/i;
const JS = /\.[cm]?[jt]sx?$/i;
const TESTE = /(?:^|\/)(?:tests?|specs?|__tests__|__mocks__)\/|(?:^|\/)test_[^/]+$|(?:[._-]test|[._-]spec|Tests?)\.[^./]+$|\.d\.[cm]?ts$/;

// Lê o `git diff -U0`: só o lado novo conta; trecho só de remoção não tem
// linha para mutar.
export function faixasDoDiff(diff) {
  const porArquivo = new Map();
  let arquivo = null;
  let restam = 0;
  for (const linha of diff.split('\n')) {
    // Dentro de um trecho, uma linha que começa por "+++ " é conteúdo.
    if (restam > 0 && /^[-+]/.test(linha)) { restam -= 1; continue; }
    if (linha.startsWith('+++ ')) {
      const nome = linha.slice(4).replace(/\t$/, '');
      arquivo = nome.startsWith('b/') && CODIGO.test(nome) && !TESTE.test(nome.slice(2)) ? nome.slice(2) : null;
      continue;
    }
    const m = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(linha);
    if (m === null) continue;
    const quantas = Number(m[3] ?? 1);
    restam = Number(m[1] ?? 1) + quantas;
    if (arquivo === null || quantas === 0) continue;
    const ini = Number(m[2]);
    if (!porArquivo.has(arquivo)) porArquivo.set(arquivo, []);
    porArquivo.get(arquivo).push([ini, ini + quantas - 1]);
  }
  return porArquivo;
}

export function relatorio(porArquivo) {
  if (porArquivo.size === 0) return 'Nenhuma linha de código alterada (fora testes): não há o que mutar.';
  const linhas = [...porArquivo].map(([a, fs]) => `${a}:${fs.map(([i, f]) => `${i}-${f}`).join(',')}`);
  const js = [...porArquivo].filter(([a]) => JS.test(a)).flatMap(([a, fs]) => fs.map(([i, f]) => `${a}:${i}-${f}`));
  if (js.length > 0) linhas.push('', `StrykerJS: --mutate "${js.join(',')}"`);
  return linhas.join('\n');
}

function git(args) {
  const r = spawnSync('git', ['-c', 'core.quotePath=false', ...args], { encoding: 'utf8', timeout: 30_000, maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}

function acharBase() {
  for (const ref of ['origin/HEAD', 'origin/main', 'origin/master', 'main', 'master']) {
    const base = git(['merge-base', ref, 'HEAD'])?.trim();
    if (base) return base;
  }
  return null;
}

function main([pedida]) {
  if (pedida?.startsWith('-')) { process.stderr.write('uso: node linhas.mjs [base]\n'); return 2; }
  const base = pedida ? git(['merge-base', pedida, 'HEAD'])?.trim() : acharBase();
  if (!base) { process.stderr.write('linhas: não achei a base; passe o ramo ou o commit de partida\n'); return 2; }
  const diff = git(['diff', '-U0', '--no-color', '--no-ext-diff', '--src-prefix=a/', '--dst-prefix=b/', '--diff-filter=d', base, 'HEAD']);
  if (diff === null) { process.stderr.write('linhas: o git diff falhou\n'); return 2; }
  process.stdout.write(`${relatorio(faixasDoDiff(diff))}\n`);
  if (git(['status', '--porcelain'])) process.stderr.write('aviso: há mudança sem commit; ela não entrou na lista\n');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2));
