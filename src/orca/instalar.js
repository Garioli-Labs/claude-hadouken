import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ehObjeto } from '../base.js';
import { gravarJsonAtomico, lerJson } from '../estado.js';
import { versaoDoPlugin } from '../painel/instalar-painel.js';
import { esperarVez } from '../painel/vez.js';
import { montarPluginOrca } from './montar.js';

// Instala, atualiza e tira o plugin do Orca (v1.1.0), pela CLI dele. O plugin
// roda código, e o Orca só o aceita com a aprovação da pessoa: aqui nunca se
// aprova nada, só se devolve o comando que ela roda. Atualizar não pede de novo
// enquanto o plugin não quiser acesso novo.
//
// <dirDados>/orca-plugin/plugin/         a pasta entregue ao Orca
// <dirDados>/orca-plugin/instalado.json  { versao, em }: a última versão que ele
//                                        aceitou (null antes da aprovação)

const CHAVE = 'local.hadouken'; // o Orca põe "local." em plugin de pasta
const PRAZO_MS = 120_000;
const DIGITAL = /^[A-Za-z0-9_-]{4,200}$/;
const MOTIVOS = Object.freeze({
  __proto__: null, approval_required: 'aprovar', approval_stale: 'aprovar', plugin_not_found: 'nao-instalado', runtime_unavailable: 'orca-fechado', plugin_system_disabled: 'plugins-desligados', plugin_invalid: 'orca-recusou', plugin_blocked: 'orca-recusou',
});

export const pastaOrca = (dir) => path.join(dir, 'orca-plugin');
export const arqInstalado = (dir) => path.join(pastaOrca(dir), 'instalado.json');

const ehArquivo = (p) => fs.statSync(p, { throwIfNoEntry: false })?.isFile() === true;

// No Linux nunca `orca`: fora do app, é o leitor de tela do GNOME.
export function acharOrca(env = process.env, plataforma = process.platform, { casa = os.homedir(), existe = ehArquivo } = {}) {
  const p = plataforma === 'win32' ? path.win32 : path.posix;
  const noPath = (nome) => (env.PATH ?? env.Path ?? '').split(p.delimiter).filter((d) => p.isAbsolute(d)).map((d) => p.join(d, nome));
  const candidatos = {
    // No PATH, só o da pasta do app: outro programa pode se chamar orca.exe.
    win32: () => [
      ...[env.LOCALAPPDATA && p.join(env.LOCALAPPDATA, 'Programs'), env.ProgramFiles].filter(Boolean).map((d) => p.join(d, 'Orca', 'resources', 'bin', 'orca.exe')),
      ...noPath('orca.exe').filter((c) => /\\resources\\bin\\orca\.exe$/i.test(c)),
    ],
    darwin: () => ['/Applications', p.join(casa, 'Applications')].map((d) => p.join(d, 'Orca.app', 'Contents', 'Resources', 'bin', 'orca')),
    linux: () => [...noPath('orca-ide'), p.join(casa, '.local', 'bin', 'orca-ide')],
  }[plataforma]?.() ?? [];
  return candidatos.find((c) => existe(c)) ?? null;
}

const entreAspas = (s, win) => `'${s.replaceAll("'", win ? "''" : "'\\''")}'`;
export function comandoAprovar({ exe, pasta, digital, plataforma = process.platform }) {
  const win = plataforma === 'win32';
  return `${win ? '& ' : ''}${entreAspas(exe, win)} plugin install ${entreAspas(pasta, win)} --approve ${digital}`;
}

// A resposta JSON da CLI: { ok: true } ou { ok: false, motivo, digital }.
function lerResposta(erro, stdout) {
  let r = null;
  try { r = JSON.parse(stdout); } catch { /* sem JSON: vale o erro do processo */ }
  if (r?.ok === true && !erro) return { ok: true };
  if (!ehObjeto(r?.error)) return { ok: false, motivo: erro?.killed === true ? 'tempo' : 'erro' };
  const { code, data } = r.error;
  const digital = data?.approvalFingerprint;
  return { ok: false, motivo: MOTIVOS[code] ?? 'erro', digital: typeof digital === 'string' && DIGITAL.test(digital) ? digital : null };
}

function criarRodar({ exe, cwd, executar }) {
  return (args) => new Promise((resolve) => {
    executar(exe, ['plugin', ...args, '--json'], { cwd, windowsHide: true, timeout: PRAZO_MS, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }, (erro, stdout) => resolve(lerResposta(erro, stdout)));
  });
}

async function instalarNaVez({ dir, raizPlugin, soAtualizar, agoraMs, exe, executar, plataforma }) {
  const versao = versaoDoPlugin(raizPlugin);
  if (versao === null) return { ok: false, motivo: 'plugin-invalido' };
  const pasta = path.join(pastaOrca(dir), 'plugin');
  // A tentativa fica marcada antes: o início de sessão não insiste a cada conversa.
  const antes = lerJson(arqInstalado(dir), 4096);
  const anotar = (v) => gravarJsonAtomico(arqInstalado(dir), { versao: v, em: new Date(agoraMs).toISOString() });
  if (!anotar(antes.ok && typeof antes.valor?.versao === 'string' ? antes.valor.versao : null).ok) return { ok: false, motivo: 'escrita' };
  montarPluginOrca({ raiz: raizPlugin, destino: pasta, versao });
  const rodar = criarRodar({ exe, cwd: pastaOrca(dir), executar });
  let r = await rodar(['update', CHAVE]);
  if (r.motivo === 'nao-instalado' && !soAtualizar) r = await rodar(['install', pasta]);
  if (r.ok) {
    anotar(versao);
    return { ok: true, motivo: 'ok' };
  }
  if (r.motivo !== 'aprovar') return { ok: false, motivo: r.motivo };
  return r.digital === null ? { ok: false, motivo: 'erro' } : { ok: false, motivo: 'aprovar', comando: comandoAprovar({ exe, pasta, digital: r.digital, plataforma }) };
}

const naVez = async (dir, espera, f) => {
  const vez = await esperarVez(pastaOrca(dir), espera);
  if (vez === null) return { ok: false, motivo: 'ocupado' };
  try {
    return await f();
  } catch {
    return { ok: false, motivo: 'erro' };
  } finally {
    vez.soltar();
  }
};

// Nunca rejeita. `soAtualizar`: não instala em quem não tem (início de sessão).
export async function instalarNoOrca({ dir, raizPlugin, soAtualizar = false, agoraMs = Date.now(), plataforma = process.platform, exe = acharOrca(process.env, plataforma), executar = execFile, espera }) {
  if (dir === null) return { ok: false, motivo: 'sem-pasta' };
  if (exe === null) return { ok: false, motivo: 'sem-orca' };
  return naVez(dir, espera, () => instalarNaVez({ dir, raizPlugin, soAtualizar, agoraMs, exe, executar, plataforma }));
}

// Tira do Orca e apaga a pasta. Com o Orca fechado, nada muda: ele ficaria com o
// plugin e nós sem o registro dele. Sem achar o Orca, a pasta sai e o motivo diz
// que ninguém falou com ele. Nunca rejeita.
export async function removerDoOrca({ dir, exe = acharOrca(), executar = execFile, espera }) {
  if (dir === null) return { ok: false, motivo: 'sem-pasta' };
  const apagarPasta = (p) => fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  const r = await naVez(dir, espera, async () => {
    const saiu = exe === null ? { ok: true } : await criarRodar({ exe, cwd: pastaOrca(dir), executar })(['uninstall', CHAVE]);
    if (!saiu.ok && saiu.motivo !== 'nao-instalado') return { ok: false, motivo: saiu.motivo };
    try {
      for (const nome of ['plugin', 'instalado.json']) apagarPasta(path.join(pastaOrca(dir), nome));
    } catch {
      return { ok: false, motivo: 'pasta-presa' };
    }
    return { ok: true, motivo: exe === null ? 'sem-orca' : 'ok' };
  });
  if (r.ok) try { apagarPasta(pastaOrca(dir)); } catch { /* sobra uma pasta vazia */ }
  return r;
}
