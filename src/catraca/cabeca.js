import fs from 'node:fs';
import path from 'node:path';

// Em que commit o projeto está, só lendo arquivos (roda a cada pedido).
// null quando não há git, commit ainda, ou o formato não é o conhecido.
const SHA = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
const REF = /^refs\/heads\/[^\0\r\n]{1,1000}$/;
const NIVEIS_MAX = 64;
const PEQUENO = 4_096;
const EMPACOTADOS_MAX = 8 * 1024 * 1024;

function ler(arquivo, max) {
  try {
    const st = fs.statSync(arquivo, { throwIfNoEntry: false });
    return st?.isFile() && st.size <= max ? fs.readFileSync(arquivo, 'utf8') : null;
  } catch {
    return null;
  }
}

function acharGit(cwd) {
  let topo = path.resolve(cwd);
  for (let i = 0; i < NIVEIS_MAX; i++) {
    const git = path.join(topo, '.git');
    let st;
    try { st = fs.statSync(git, { throwIfNoEntry: false }); } catch { return null; }
    if (st?.isDirectory()) return { topo, git };
    if (st?.isFile()) {
      const m = /^gitdir:\s*(.+?)\s*$/m.exec(ler(git, PEQUENO) ?? '');
      return m === null ? null : { topo, git: path.resolve(topo, m[1]) };
    }
    const acima = path.dirname(topo);
    if (acima === topo) return null;
    topo = acima;
  }
  return null;
}

function shaDoRef(git, ref) {
  // Numa cópia de trabalho os ramos moram no repositório principal.
  const comum = path.resolve(git, (ler(path.join(git, 'commondir'), PEQUENO) ?? '.').trim() || '.');
  if (ref.split('/').includes('..')) return null;
  const solto = (ler(path.join(comum, ...ref.split('/')), PEQUENO) ?? '').trim();
  if (SHA.test(solto)) return solto;
  const linha = (ler(path.join(comum, 'packed-refs'), EMPACOTADOS_MAX) ?? '').split('\n').find((l) => l.trimEnd().endsWith(` ${ref}`));
  const sha = linha?.split(' ')[0] ?? '';
  return SHA.test(sha) ? sha : null;
}

export function lerCabeca(cwd) {
  if (typeof cwd !== 'string' || !path.isAbsolute(cwd)) return null;
  const achado = acharGit(cwd);
  if (achado === null) return null;
  const cabeca = (ler(path.join(achado.git, 'HEAD'), PEQUENO) ?? '').trim();
  if (SHA.test(cabeca)) return { ...achado, sha: cabeca, ramo: null };
  const ref = cabeca.startsWith('ref: ') ? cabeca.slice(5).trim() : '';
  const sha = REF.test(ref) ? shaDoRef(achado.git, ref) : null;
  return sha === null ? null : { ...achado, sha, ramo: ref.slice('refs/heads/'.length) };
}
