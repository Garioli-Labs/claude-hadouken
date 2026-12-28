import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gravarJsonAtomico, lerJson } from '../estado.js';
import { apagar, ehObjeto, instante } from '../base.js';
import { textos } from '../idioma-textos.js';
import { sanear } from '../util.js';
import { lerCabeca } from './cabeca.js';

// A catraca na sessão (desenho de 21/12/2026, objetivo 4). A cada pedido, o
// gancho só lê o HEAD; se ele mudou, dispara a medida destacada e segue. O
// resultado sai num pedido seguinte, uma vez, só para a pessoa.
//
// Em <dados>/catraca/, por pasta de trabalho: <h>.json (o commit já visto,
// gravado aqui), <h>-medida.json (gravado pela medida) e <h>-aviso.json (as
// linhas a mostrar; quem consegue renomear é quem mostra).
const T = textos('saude');
const PASTA = 'catraca';
const JSON_MAX = 64 * 1024;
const AVISO_MAX_MS = 24 * 3_600_000;
const LINHAS_MAX = 6;
const TEXTO_MAX = 420;
const MEDIR = fileURLToPath(new URL('./medir-main.js', import.meta.url));

export function arquivosDaCatraca(dir, topo) {
  const chave = process.platform === 'win32' ? topo.toLowerCase() : topo;
  const base = path.join(dir, PASTA, createHash('sha256').update(chave).digest('hex').slice(0, 16));
  return { visto: `${base}.json`, medida: `${base}-medida.json`, aviso: `${base}-aviso.json`, trava: `${base}.trava` };
}

export const lerObjeto = (arquivo) => {
  const r = lerJson(arquivo, JSON_MAX);
  return r.ok && ehObjeto(r.valor) ? r.valor : null;
};

function tomarAviso(arquivo, agoraMs) {
  if (!fs.existsSync(arquivo)) return [];
  const meu = `${arquivo}.${process.pid}.lido`;
  try { fs.renameSync(arquivo, meu); } catch { return []; }
  const aviso = lerObjeto(meu);
  apagar(meu);
  const em = instante(aviso?.em, agoraMs);
  if (em === null || agoraMs - em > AVISO_MAX_MS || !Array.isArray(aviso.linhas)) return [];
  return aviso.linhas.slice(0, LINHAS_MAX).map((l) => sanear(l, TEXTO_MAX)).filter(Boolean);
}

function disparar(dir, args) {
  const filho = spawn(process.execPath, [MEDIR, ...args], { cwd: dir, detached: true, stdio: 'ignore', windowsHide: true });
  filho.on('error', () => {});
  filho.unref();
}

const existe = (...p) => fs.existsSync(path.join(...p));

// Na primeira vez num projeto JS ou TS com GitHub e sem a barreira no PR.
function ofertaDaCi({ topo, git }) {
  if (existe(topo, '.catraca') || !(existe(topo, 'package.json') || existe(topo, 'tsconfig.json'))) return [];
  try {
    const config = path.join(git, 'config');
    if (fs.statSync(config).size > JSON_MAX || !/^\s*url\s*=.*github\.com[:/]/m.test(fs.readFileSync(config, 'utf8'))) return [];
  } catch {
    return [];
  }
  return [T('hadouken: a cada commit eu confiro se o código piorou e aviso só você. Se quiser barrar também no PR: /hadouken:catraca-ci')];
}

// → as linhas para a pessoa neste pedido. `lancar` é trocado nos testes.
export function conferirCatraca({ dir, cwd, agoraMs, lancar = disparar }) {
  const cabeca = lerCabeca(cwd);
  if (cabeca === null) return [];
  const arqs = arquivosDaCatraca(dir, cabeca.topo);
  const visto = lerObjeto(arqs.visto);
  const linhas = tomarAviso(arqs.aviso, agoraMs);
  if (visto?.sha === cabeca.sha) return linhas;
  fs.mkdirSync(path.join(dir, PASTA), { recursive: true });
  if (!gravarJsonAtomico(arqs.visto, { v: 1, sha: cabeca.sha }).ok) return linhas;
  if (visto === null) return [...linhas, ...ofertaDaCi(cabeca)];
  lancar(dir, [dir, cabeca.topo, cabeca.sha, cabeca.ramo ?? '', typeof visto.sha === 'string' ? visto.sha : '']);
  return linhas;
}
