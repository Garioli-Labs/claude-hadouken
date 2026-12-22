import fs from 'node:fs';
import path from 'node:path';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { gravarJsonAtomico } from '../estado.js';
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

// Num ramo a base não anda: o que já foi dito só volta se piorar mais.
function soNovidade(medida, resultado, ramo) {
  const ditos = resultado.ramoComInicio && medida?.ramo === ramo && ehObjeto(medida.ditos) ? medida.ditos : {};
  const dito = (chave) => (Object.hasOwn(ditos, chave) ? ditos[chave] : -1);
  return {
    piorou: resultado.piorou.filter((i) => valores(i).some(([chave, valor]) => valor > dito(chave))),
    grande: dito('grande') > 0 ? null : resultado.grande,
    ditos: Object.fromEntries([...resultado.piorou.flatMap(valores), ...(resultado.grande === null ? [] : [['grande', 1]])].slice(0, 200)),
  };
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
    const regras = regrasDe(lerObjeto(path.join(topo, '.catraca', 'base.json')));
    const resultado = medirMudanca({ git: abrirGit(topo, { executavel, cwd: dir }), sha, ramo: ramo || null, shaVisto, regras });
    const primeira = medida?.explicada !== true;
    if (resultado === null) {
      gravarJsonAtomico(arqs.medida, { ...medida, v: 1, sha, explicada: !primeira });
      return;
    }
    const { piorou, grande, ditos } = soNovidade(medida, resultado, ramo);
    const linhas = linhasDoAviso({ piorou, grande, limiares: regras.limiares, instalados: pluginsInstalados(), primeira });
    gravarJsonAtomico(arqs.medida, { v: 1, sha, ramo, ditos, explicada: !primeira || linhas.length > 0 });
    if (linhas.length > 0) gravarJsonAtomico(arqs.aviso, { v: 1, em: new Date().toISOString(), linhas });
  } finally {
    apagar(arqs.trava);
  }
}

// A medida é toda síncrona: roda numa thread, para o prazo valer sobre ela.
if (isMainThread) {
  const parar = setTimeout(() => process.exit(0), PRAZO_MS);
  new Worker(new URL(import.meta.url), { workerData: process.argv.slice(2), stdout: true, stderr: true })
    .on('error', () => {}).on('exit', () => clearTimeout(parar));
} else {
  medir(workerData);
}
