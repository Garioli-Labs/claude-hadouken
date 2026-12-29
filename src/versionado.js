import { execFile } from 'node:child_process';
import path from 'node:path';
import { absolutoCompleto, resolverExecutavel } from './executavel.js';

const PRAZO_MS = 3_000;

// O arquivo (caminho relativo a `pasta`) está no git dela? A pasta é o projeto
// aberto no VS Code e pode ser hostil: o git é o do PATH, por caminho absoluto
// (executavel.js), roda na pasta dele mesmo e recebe o projeto pelo -C, e o
// fsmonitor da configuração do projeto não roda. Sem git, fora de um
// repositório ou no prazo: false. Nunca rejeita.
export function versionadoNoGit(pasta, arquivo) {
  return new Promise((resolve) => {
    try {
      const git = absolutoCompleto(pasta) ? resolverExecutavel('git') : null;
      if (git === null) {
        resolve(false);
        return;
      }
      execFile(git, ['-c', 'core.fsmonitor=false', '-C', pasta, 'ls-files', '--error-unmatch', '--', arquivo], {
        cwd: path.dirname(git), timeout: PRAZO_MS, windowsHide: true, shell: false,
        env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
      }, (erro) => resolve(erro === null));
    } catch {
      resolve(false);
    }
  });
}
