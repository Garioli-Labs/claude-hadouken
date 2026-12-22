// "Não quero o mattpocock-skills" (kit 2.0.0): grava a marca que faz o kit e o
// instalador pararem de recomendar. Não é hook: o Claude o roda só depois de o
// usuário recusar. Apagar o arquivo volta a recomendar.
import fs from 'node:fs';
import path from 'node:path';
import { marcaDaRecusa } from './dependencias.js';

try {
  const arquivo = marcaDaRecusa();
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(arquivo, '{"recusado":true}\n', { flag: 'wx' });
  process.stdout.write('hadouken-kit: não recomendo mais o mattpocock-skills.\n');
} catch (e) {
  if (e.code === 'EEXIST') process.stdout.write('hadouken-kit: já estava recusado.\n');
  else { process.stderr.write('hadouken-kit: não consegui gravar a recusa.\n'); process.exitCode = 1; }
}
