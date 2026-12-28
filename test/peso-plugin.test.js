import './em-portugues.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Spec v0.5.5 §6.H (Task 14): o plugin não engorda. Os números foram medidos
// no começo da Task 14 e ficam fixos aqui; subir algum deles é decisão, não
// acidente.
// - Pacote: os arquivos do git fora de test, bench, docs e wiki (o que vai
//   para o cache do Claude Code e conta no disco de quem instala), até 1,25×
//   os 2 349 663 bytes medidos.
// - Hooks quentes: o grafo de imports estáticos de cada um (o que carrega
//   em todo evento; o import() dinâmico só carrega quando há o que dizer),
//   até o medido + 4.

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACOTE_MEDIDO = 2_349_663;
// v1.0.1: a tela inteira em dois idiomas. O segundo idioma tem a própria conta,
// para não gastar a folga do código: os dicionários (108 335 bytes medidos) e
// os pares pt/en que moram na janela do terminal e na do VS Code (~40 000).
const SEGUNDO_IDIOMA = 160_000;
// v1.0.3: pronto/barra.js repete, num arquivo só, módulos que já contam em
// src/ (204 336 bytes medidos). Conta própria pelo mesmo motivo; o que se
// paga em disco volta em tempo a cada atualização da barra.
const BARRA_PRONTA = 225_000;
const TETO_PACOTE = Math.round(PACOTE_MEDIDO * 1.25) + SEGUNDO_IDIOMA;
// .github e os *.test.* fora de test/ entraram na v0.9.0: são de
// desenvolvimento, como test/ (o teste do painel só mora em hooks/ porque o
// `claude plugin test` o procura ao lado do módulo). O teto não mudou.
const FORA = new Set(['venv', 'node_modules', '.git', '.github', 'test', 'bench', 'docs', 'wiki']);
const contaNoPeso = (a) => !FORA.has(a.split('/')[0]) && !/\.test\.[jt]sx?$/.test(a);
const MODULOS_MEDIDOS = { 'prompt-submit.js': 4, 'session-start.js': 4, 'guarda-despacho.js': 4, 'guarda-filha.js': 5 };

function arquivosDoGit() {
  try {
    return execFileSync('git', ['ls-files', '-z'], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\0').filter(Boolean);
  } catch {
    return null;
  }
}

const IMPORT = /^\s*(?:import|export)\s[^;]*?from\s+'(\.{1,2}\/[^']+)'|^\s*import\s+'(\.{1,2}\/[^']+)'/gm;
function grafo(arq, vistos = new Set()) {
  if (vistos.has(arq)) return vistos;
  vistos.add(arq);
  for (const m of fs.readFileSync(arq, 'utf8').matchAll(IMPORT)) grafo(path.resolve(path.dirname(arq), m[1] ?? m[2]), vistos);
  return vistos;
}

const arquivos = arquivosDoGit();
test('peso: o pacote fica abaixo de 1,25× o medido no começo da v0.5.5, mais o segundo idioma', { skip: arquivos === null ? 'sem git' : false }, () => {
  let total = 0;
  for (const a of arquivos) {
    if (!contaNoPeso(a) || a === 'pronto/barra.js') continue;
    try { total += fs.statSync(path.join(repo, a)).size; } catch { /* apagado e ainda não commitado */ }
  }
  assert.ok(total <= TETO_PACOTE, `pacote com ${total} bytes; teto ${TETO_PACOTE}`);
});

test('peso: a barra unida fica no limite dela', () => {
  const { size } = fs.statSync(path.join(repo, 'pronto', 'barra.js'));
  assert.ok(size <= BARRA_PRONTA, `pronto/barra.js com ${size} bytes; teto ${BARRA_PRONTA}`);
});

test('peso: os hooks quentes carregam no máximo o medido + 4 módulos sem aviso', () => {
  for (const [hook, medido] of Object.entries(MODULOS_MEDIDOS)) {
    const n = grafo(path.join(repo, 'src', 'hooks', hook)).size;
    assert.ok(n <= medido + 4, `${hook}: ${n} módulos estáticos; teto ${medido + 4}`);
  }
});

test('peso: o contador de imports enxerga um import estático novo', () => {
  // Sem isto, um regex quebrado deixaria o teste acima sempre verde.
  const n = grafo(path.join(repo, 'src', 'hooks', 'prompt-submit.js'));
  assert.ok(n.size >= 2, [...n].join('\n'));
  assert.ok([...n].some((a) => a.endsWith(`${path.sep}comum.js`)), [...n].join('\n'));
});
