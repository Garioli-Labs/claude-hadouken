import fs from 'node:fs';
import path from 'node:path';

// O projeto de uma pasta: a raiz do repositório git que a contém. Numa cópia
// de trabalho (worktree), é o repositório principal, para uma escolha valer nas
// duas. Sem git, é a própria pasta. Só lê arquivos; nunca chama o git.
const GIT_MAX_BYTES = 4_096;
const NIVEIS_MAX = 64;

function principalDaCopia(arquivoGit, pasta) {
  if (fs.statSync(arquivoGit).size > GIT_MAX_BYTES) return pasta;
  const m = /^gitdir:\s*(.+?)\s*$/m.exec(fs.readFileSync(arquivoGit, 'utf8'));
  if (m === null) return pasta;
  const alvo = path.resolve(pasta, m[1]);
  const pai = path.dirname(alvo);
  if (path.basename(pai) !== 'worktrees' || path.basename(path.dirname(pai)) !== '.git') return pasta;
  return path.dirname(path.dirname(pai));
}

export function raizDoProjeto(cwd) {
  if (typeof cwd !== 'string' || !path.isAbsolute(cwd)) return null;
  const inicio = path.resolve(cwd);
  let pasta = inicio;
  for (let i = 0; i < NIVEIS_MAX; i++) {
    const git = path.join(pasta, '.git');
    try {
      const st = fs.statSync(git, { throwIfNoEntry: false });
      if (st?.isDirectory()) return pasta;
      if (st?.isFile()) return principalDaCopia(git, pasta);
    } catch {
      return inicio;
    }
    const acima = path.dirname(pasta);
    if (acima === pasta) return inicio;
    pasta = acima;
  }
  return inicio;
}

const chave = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));

export const mesmoProjeto = (a, b) => chave(a) === chave(b);
