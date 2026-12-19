import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Fatia 3 da v0.7.0: /hadouken:agentes e /hadouken:janela saíram (viraram
// /hadouken:config agentes … e janela …). Nenhum arquivo de código, skill,
// hook, agente ou extensão cita os nomes antigos, salvo onde a guarda ainda
// precisa reconhecê-los: VIGIA (guarda-agenda.js), pedeLiberacao (caminho.js)
// e linhas de comentário.

const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const PASTAS = ['src', 'skills', 'hooks', 'agents', 'vscode'];
const IGNORAR = new Set(['node_modules', 'dist', 'out', '.vscode-test']);
const ANTIGO = /hadouken:(agentes|janela)/;
const COMENTARIO = /^\s*(\/\/|\/\*|\*)/;

function* arquivos(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORAR.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* arquivos(p);
    else if (e.isFile() && fs.statSync(p).size < 2_000_000) yield p;
  }
}

// Linhas permitidas: a constante VIGIA e o corpo de pedeLiberacao.
function permitida(rel, linhas, i) {
  if (rel === 'src/hooks/guarda-agenda.js' && /^\s*const VIGIA\s*=/.test(linhas[i])) return true;
  if (rel === 'src/guarda/caminho.js') {
    let ini = i;
    while (ini >= 0 && !/^export function /.test(linhas[ini])) ini--;
    return ini >= 0 && /^export function pedeLiberacao\(/.test(linhas[ini]);
  }
  return false;
}

test('nenhum arquivo de src, skills, hooks, agents e vscode cita hadouken:agentes ou hadouken:janela fora de VIGIA, pedeLiberacao e comentários', () => {
  const achados = [];
  for (const pasta of PASTAS) {
    for (const arq of arquivos(path.join(repo, pasta))) {
      let texto;
      try { texto = fs.readFileSync(arq, 'utf8'); } catch { continue; }
      if (!ANTIGO.test(texto)) continue;
      const rel = path.relative(repo, arq).split(path.sep).join('/');
      const linhas = texto.split('\n');
      linhas.forEach((l, i) => {
        if (ANTIGO.test(l) && !COMENTARIO.test(l) && !permitida(rel, linhas, i)) achados.push(`${rel}:${i + 1}: ${l.trim().slice(0, 100)}`);
      });
    }
  }
  assert.deepEqual(achados, []);
});
