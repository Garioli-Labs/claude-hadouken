// Roda só os testes de tempo (test/tempo.js), um arquivo por vez.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arquivos = fs.readdirSync(path.join(repo, 'test'))
  .filter((n) => n.endsWith('.test.js') && /^testeDeTempo\(/m.test(fs.readFileSync(path.join(repo, 'test', n), 'utf8')))
  .map((n) => path.join('test', n));
if (arquivos.length === 0) {
  console.error('nenhum teste de tempo encontrado');
  process.exit(1);
}
const r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-name-pattern=^\\[tempo\\]', ...arquivos], {
  cwd: repo, stdio: 'inherit', env: { ...process.env, HADOUKEN_TEMPO: '1' },
});
process.exit(r.status ?? 1);
