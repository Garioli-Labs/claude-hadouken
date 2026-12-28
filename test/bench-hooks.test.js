import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { testeDeTempo } from './tempo.js';

// bench/hooks-p95.mjs confere os textos dos ganchos em português. Num
// computador em inglês (o da CI) ele precisa fixar o idioma sozinho.
// Teste de tempo: com a máquina cheia, o gancho lento mostra o aviso de
// lentidão, que o bench não espera.

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

testeDeTempo('bench dos ganchos roda também num computador em inglês', () => {
  const r = spawnSync(process.execPath, [path.join(repo, 'bench', 'hooks-p95.mjs'), '1', '--json'], {
    cwd: repo, env: { ...process.env, HADOUKEN_IDIOMA: 'en' }, encoding: 'utf8', timeout: 180_000, windowsHide: true,
  });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).bench, 'hooks-p95');
});
