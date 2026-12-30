import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Onde o Zed mora neste computador (v1.2.0).

const ehArquivo = (p) => fs.statSync(p, { throwIfNoEntry: false })?.isFile() === true;

// A linha de comando do Zed, ou null. No Linux, algumas distribuições a chamam
// de zeditor; `zed` no PATH pode ser outro programa (o ZFS tem um), então ali só
// vale a pasta que o instalador do Zed usa.
export function acharZed(env = process.env, plataforma = process.platform, { casa = os.homedir(), existe = ehArquivo } = {}) {
  const p = plataforma === 'win32' ? path.win32 : path.posix;
  const noPath = (nome) => (env.PATH ?? '').split(p.delimiter).filter((d) => p.isAbsolute(d)).map((d) => p.join(d, nome));
  const candidatos = {
    win32: () => [env.LOCALAPPDATA && p.join(env.LOCALAPPDATA, 'Programs'), env.ProgramFiles].filter(Boolean).map((d) => p.join(d, 'Zed', 'bin', 'zed.exe')),
    darwin: () => ['/Applications', p.join(casa, 'Applications')].map((d) => p.join(d, 'Zed.app', 'Contents', 'MacOS', 'cli')),
    linux: () => [p.join(casa, '.local', 'bin', 'zed'), ...noPath('zeditor'), ...noPath('zedit')],
  }[plataforma]?.() ?? [];
  return candidatos.find((c) => existe(c)) ?? null;
}

// As pastas do Zed: configuração e extensões (crates/paths do Zed).
export function pastasDoZed(env = process.env, plataforma = process.platform, { casa = os.homedir() } = {}) {
  const p = plataforma === 'win32' ? path.win32 : path.posix;
  const xdg = (nome, padrao) => (env[nome] && p.isAbsolute(env[nome]) ? env[nome] : p.join(casa, padrao));
  if (plataforma === 'win32') {
    if (!env.APPDATA || !env.LOCALAPPDATA) return null;
    return { config: p.join(env.APPDATA, 'Zed'), extensoes: p.join(env.LOCALAPPDATA, 'Zed', 'extensions') };
  }
  if (plataforma === 'darwin') return { config: p.join(casa, '.config', 'zed'), extensoes: p.join(casa, 'Library', 'Application Support', 'Zed', 'extensions') };
  return { config: p.join(xdg('XDG_CONFIG_HOME', '.config'), 'zed'), extensoes: p.join(xdg('XDG_DATA_HOME', p.join('.local', 'share')), 'zed', 'extensions') };
}
