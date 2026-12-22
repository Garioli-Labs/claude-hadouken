import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Os agentes do plugin pedem a família, nunca uma versão: versão completa
// envelhece a cada lançamento (spec dos modelos novos, objetivo 1).
const AGENTES = fileURLToPath(new URL('../agents/', import.meta.url));
const ACEITOS = new Set(['haiku', 'sonnet', 'opus', 'fable', 'inherit']);

// Arquivos .md da pasta com `model` no cabeçalho fora da lista.
function foraDaLista(pasta) {
  return fs.readdirSync(pasta).filter((nome) => nome.endsWith('.md')).filter((nome) => {
    const cabecalho = /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(path.join(pasta, nome), 'utf8'))?.[1] ?? '';
    const model = /^model:(.*)$/m.exec(cabecalho)?.[1].trim();
    return model !== undefined && !ACEITOS.has(model);
  });
}

test('o verificador pega versão completa no model', (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-agentes-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  fs.writeFileSync(path.join(d, 'preso.md'), '---\r\nname: preso\r\nmodel: claude-opus-5-6\r\n---\r\ncorpo\r\n');
  fs.writeFileSync(path.join(d, 'solto.md'), '---\nname: solto\nmodel: opus\n---\nmodel: claude-opus-5-6\n');
  assert.deepEqual(foraDaLista(d), ['preso.md']);
});

test('todo agente do plugin pede só a família', () => {
  assert.ok(fs.readdirSync(AGENTES).some((n) => n.endsWith('.md')));
  assert.deepEqual(foraDaLista(AGENTES), []);
});
