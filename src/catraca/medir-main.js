import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { gravarJsonAtomico, lerJson } from '../estado.js';
import { apagar, ehObjeto } from '../base.js';
import { resolverExecutavel } from '../executavel.js';
import { lerInstalados } from '../indice-hooks.js';
import { abrirGit, ehSha } from './git.js';
import { medirMudanca } from './mudanca.js';
import { regrasDe } from './medida.js';
import { linhasDoAviso } from './aviso.js';
import { arquivosDaCatraca, lerObjeto } from './sessao.js';

// A medida em segundo plano: node medir-main.js <dados> <topo> <sha> <ramo> <visto>.
// Passou de 20 s, sai calada. Uma por pasta de trabalho de cada vez.
const PRAZO_MS = 20_000;
const TRAVA_VELHA_MS = 60_000;
const BASE_MAX_BYTES = 8 * 1024 * 1024;
const RAMOS_MAX = 8;
const DITOS_MAX = 200;

function travar(arquivo) {
  try {
    if (Date.now() - fs.statSync(arquivo).mtimeMs > TRAVA_VELHA_MS) apagar(arquivo);
  } catch { /* não existe */ }
  try { fs.writeFileSync(arquivo, String(process.pid), { flag: 'wx' }); return true; } catch { return false; }
}

const pluginsInstalados = () => {
  const lidos = lerInstalados();
  return ehObjeto(lidos?.plugins) ? Object.keys(lidos.plugins) : [];
};

const valores = (item) => (item.regra === 'ciclos' ? item.ciclos.map((c) => [`ciclos|${c}`, 1])
  : item.regra === 'repeticao' ? [['repeticao', item.agora]]
    : item.arquivos.map((d) => [`${item.regra}|${d.arquivo}`, d.agora]));

// [[ramo, [[chave, valor]]]], do mais recente para o mais antigo.
const lerRamos = (medida) => (Array.isArray(medida?.ramos) ? medida.ramos : [])
  .filter((r) => Array.isArray(r) && typeof r[0] === 'string' && Array.isArray(r[1]) && r[1].every(Array.isArray));

// Num ramo a base não anda: o que já foi dito só volta se piorar mais, também
// depois de commits em outros arquivos ou em outro ramo. O que melhorou desce,
// e o que sumiu é esquecido, para uma piora nova ser dita.
function soNovidade(medida, resultado, ramo) {
  const ramos = lerRamos(medida);
  if (!resultado.ramoComInicio) return { piorou: resultado.piorou, grande: resultado.grande, ramos };
  const ditos = new Map(ramos.find(([nome]) => nome === ramo)?.[1]);
  const piorou = resultado.piorou.filter((i) => valores(i).some(([chave, valor]) => valor > (ditos.get(chave) ?? -1)));
  const novos = new Map(piorou.flatMap(valores));
  const lembrar = resultado.todas.flatMap(valores).filter(([chave]) => novos.has(chave) || ditos.has(chave))
    .map(([chave, valor]) => [chave, novos.get(chave) ?? Math.min(valor, ditos.get(chave))]);
  if (resultado.grande !== null) lembrar.push(['grande', 1]);
  return {
    piorou,
    grande: ditos.has('grande') ? null : resultado.grande,
    ramos: [[ramo, lembrar.slice(0, DITOS_MAX)], ...ramos.filter(([nome]) => nome !== ramo)].slice(0, RAMOS_MAX),
  };
}

// Só apaga a trava desta medida.
function soltar(arquivo) {
  try { if (fs.readFileSync(arquivo, 'utf8') === String(process.pid)) apagar(arquivo); } catch { /* já saiu */ }
}

// Estourou o prazo: solta a trava e dá o commit por medido, para a próxima
// medida não carregar este de novo.
function desistir([dir, topo, sha]) {
  try {
    const arqs = arquivosDaCatraca(dir, topo);
    if (fs.readFileSync(arqs.trava, 'utf8') !== String(process.pid)) return;
    gravarJsonAtomico(arqs.medida, { ...lerObjeto(arqs.medida), v: 1, sha });
    soltar(arqs.trava);
  } catch { /* sem trava, sem medida */ }
}

function medir([dir, topo, sha, ramo, shaVisto]) {
  if (![dir, topo].every((p) => typeof p === 'string' && path.isAbsolute(p)) || !ehSha(sha)) return;
  const executavel = resolverExecutavel('git');
  if (executavel === null) return;
  const arqs = arquivosDaCatraca(dir, topo);
  if (!travar(arqs.trava)) return;
  try {
    const medida = lerObjeto(arqs.medida);
    if (medida?.sha === sha) return;
    // O último medido, e não o último visto: medida que não rodou não se perde.
    const regras = regrasDe(lerJson(path.join(topo, '.catraca', 'base.json'), BASE_MAX_BYTES).valor);
    const resultado = medirMudanca({ git: abrirGit(topo, { executavel, cwd: dir }), sha, ramo: ramo || null, shaVisto: ehSha(medida?.sha) ? medida.sha : shaVisto, regras });
    const primeira = medida?.explicada !== true;
    if (resultado === null) {
      gravarJsonAtomico(arqs.medida, { ...medida, v: 1, sha, explicada: !primeira });
      return;
    }
    const { piorou, grande, ramos } = soNovidade(medida, resultado, ramo);
    const linhas = linhasDoAviso({ piorou, grande, limiares: regras.limiares, instalados: pluginsInstalados(), primeira });
    gravarJsonAtomico(arqs.medida, { v: 1, sha, ramos, explicada: !primeira || linhas.length > 0 });
    if (linhas.length > 0) gravarJsonAtomico(arqs.aviso, { v: 1, em: new Date().toISOString(), linhas });
  } finally {
    soltar(arqs.trava);
  }
}

// A medida é toda síncrona: roda numa thread, para o prazo valer sobre ela.
if (isMainThread) {
  const parar = setTimeout(() => { desistir(process.argv.slice(2)); process.exit(0); }, PRAZO_MS);
  new Worker(new URL(import.meta.url), { workerData: process.argv.slice(2), stdout: true, stderr: true })
    .on('error', () => {}).on('exit', () => clearTimeout(parar));
} else {
  medir(workerData);
}
