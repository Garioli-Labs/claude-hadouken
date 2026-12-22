import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ARQ_DICAS, dicaDaSessao } from '../src/dicas.js';

const DIA = 24 * 3_600_000;
const AGORA = Date.UTC(2026, 11, 19, 12);

function cena(t, { settings = { advisorModel: 'fable' }, md = null, mdProjeto = null } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'hadouken-dicas-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const [dir, dirConfig, cwd] = ['dados', 'casa', 'projeto'].map((p) => path.join(raiz, p));
  for (const p of [dir, dirConfig, cwd]) fs.mkdirSync(p);
  fs.writeFileSync(path.join(dirConfig, 'settings.json'), JSON.stringify(settings));
  if (md !== null) fs.writeFileSync(path.join(dirConfig, 'CLAUDE.md'), md);
  if (mdProjeto !== null) fs.writeFileSync(path.join(cwd, 'CLAUDE.md'), mdProjeto);
  return (extra = {}) => dicaDaSessao({ dir, dirConfig, cwd, sessionId: 'sessao-1', agoraMs: AGORA, modelo: 'claude-opus-5-5', env: {}, ...extra });
}

test('advisor desligado: Fable para o Opus; Opus ou Fable para Sonnet e Haiku; nada para o Fable', (t) => {
  assert.match(cena(t, { settings: {} })(), /\/advisor fable .*Opus.*custo dobrou/);
  assert.match(cena(t, { settings: {} })({ modelo: 'claude-sonnet-5-5' }), /\/advisor opus \(ou fable\), o Sonnet/);
  assert.match(cena(t, { settings: {} })({ modelo: 'claude-haiku-5-5' }), /o Haiku consulta/);
  assert.equal(cena(t, { settings: {} })({ modelo: 'claude-fable-5-2' }), null);
  assert.equal(cena(t, { settings: {} })({ modelo: null }), null);
});

test('advisor ligado ou indisponível: sem dica', (t) => {
  assert.equal(cena(t)(), null);
  for (const k of ['CLAUDE_CODE_DISABLE_ADVISOR_TOOL', 'CLAUDE_CODE_USE_BEDROCK', 'DISABLE_TELEMETRY']) {
    assert.equal(cena(t, { settings: {} })({ env: { [k]: '1' } }), null, k);
  }
});

test('CLAUDE.md longo, ordens em maiúsculas e esforço fixo no alto', (t) => {
  assert.match(cena(t, { mdProjeto: 'linha\n'.repeat(201) })(), /tem 201 linhas/);
  assert.equal(cena(t, { mdProjeto: 'linha\n'.repeat(200) })(), null);
  assert.match(cena(t, { md: 'IMPORTANT: a\nNUNCA b\nSEMPRE c' })(), /3 ordens em maiúsculas/);
  assert.equal(cena(t, { md: 'nunca, sempre, importante, MUSTARD' })(), null);
  assert.match(cena(t, { settings: { advisorModel: 'opus', effortLevel: 'xhigh' } })(), /fixo em xhigh/);
  assert.equal(cena(t, { settings: { advisorModel: 'opus', effortLevel: 'high' } })(), null);
});

test('.env aberto, linguagem sem o plugin de tipos e projeto sem CLAUDE.md', (t) => {
  const com = (settings, arquivos, doProjeto = null) => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'hadouken-dicas-'));
    t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
    const [dir, dirConfig, cwd] = ['dados', 'casa', 'projeto'].map((p) => path.join(raiz, p));
    for (const p of [dir, dirConfig, cwd]) fs.mkdirSync(p);
    fs.writeFileSync(path.join(dirConfig, 'settings.json'), JSON.stringify({ advisorModel: 'fable', ...settings }));
    for (const a of arquivos) a.endsWith('/') ? fs.mkdirSync(path.join(cwd, a)) : fs.writeFileSync(path.join(cwd, a), 'x');
    if (doProjeto !== null) {
      fs.mkdirSync(path.join(cwd, '.claude'));
      fs.writeFileSync(path.join(cwd, '.claude', 'settings.json'), JSON.stringify(doProjeto));
    }
    return dicaDaSessao({ dir, dirConfig, cwd, sessionId: 's', agoraMs: AGORA, modelo: 'claude-opus-5-6', env: {} });
  };
  assert.match(com({}, ['.env']), /tem um \.env .*"Read\(\.\/\.env\)"/);
  assert.equal(com({ permissions: { deny: ['Read(./.env)'] } }, ['.env']), null);
  assert.equal(com({}, ['.env/']), null);
  assert.match(com({}, ['tsconfig.json']), /typescript-language-server .*\/plugin install typescript-lsp@claude-plugins-official/);
  assert.match(com({}, ['go.mod']), /gopls-lsp@/);
  assert.equal(com({ enabledPlugins: { 'typescript-lsp@claude-plugins-official': false } }, ['tsconfig.json']), null, 'desligado de propósito');
  assert.equal(com({}, ['.env'], { permissions: { deny: ['Read(./.env)'] } }), null, 'negado no projeto');
  assert.match(com({}, ['.env'], { permissions: { deny: [5, 'Read(./x)'] } }), /tem um \.env/);
  assert.match(com({}, ['.git/']), /\/init/);
  assert.equal(com({}, ['.git/', 'AGENTS.md']), null);
});

test('uma por sessão; a mesma dica só volta depois de 14 dias', (t) => {
  const dica = cena(t, { settings: { effortLevel: 'max' } });
  assert.match(dica(), /advisor/);
  assert.equal(dica(), null);
  assert.match(dica({ sessionId: 'sessao-2' }), /fixo em max/);
  assert.equal(dica({ sessionId: 'sessao-3' }), null);
  assert.match(dica({ sessionId: 'sessao-4', agoraMs: AGORA + 14 * DIA }), /advisor/);
});

test('memória estragada ou impossível de gravar não derruba nada', (t) => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'hadouken-dicas-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const base = { dir: raiz, dirConfig: raiz, cwd: raiz, sessionId: 's1', agoraMs: AGORA, modelo: 'claude-opus-5-5', env: {} };
  fs.writeFileSync(path.join(raiz, ARQ_DICAS), '{"vistas":[1],');
  assert.match(dicaDaSessao(base), /advisor/);
  fs.rmSync(path.join(raiz, ARQ_DICAS));
  fs.mkdirSync(path.join(raiz, ARQ_DICAS));
  assert.equal(dicaDaSessao(base), null);
  assert.equal(dicaDaSessao({ ...base, sessionId: '../x' }), null);
});
