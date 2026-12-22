import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { envIsolado } from './kit-env-isolado.js';

const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const FLUXO = path.join(repo, 'kit', 'hooks', 'fluxo.js');

// As 27 skills que o plugin.json do mattpocock-skills 1.3.1 registra
// (conferidas no repositório em 2026-10-14; o kit não fixa versão, e a 1.3.1
// é a que se instala). Da 1.2.0 saíram resolving-merge-conflicts e
// writing-great-skills; entraram implement-spec, pr, retro, wizard,
// to-questionnaire, wait-what e writing-for-agents. Pedido do mantenedor:
// todas com o seu momento, acionadas sozinhas.
const POCOCK = [
  'ask-matt', 'diagnosing-bugs', 'grill-with-docs', 'triage', 'improve-codebase-architecture',
  'setup-matt-pocock-skills', 'tdd', 'to-spec', 'to-tickets', 'wayfinder', 'implement', 'implement-spec',
  'prototype', 'research', 'domain-modeling', 'codebase-design', 'code-review', 'pr', 'retro', 'wizard',
  'grill-me', 'grilling', 'handoff', 'teach', 'to-questionnaire', 'wait-what', 'writing-for-agents',
].map((s) => `mattpocock-skills:${s}`);

// C1 da revisão final: estas 16 têm disable-model-invocation: true no
// frontmatter (mattpocock-skills 1.3.1, conferido em 2026-10-14); o modelo
// não as aciona, então o kit só as cita como /comando, para sugerir ao usuário.
const SO_USUARIO = ['ask-matt', 'grill-with-docs', 'implement', 'implement-spec',
  'improve-codebase-architecture', 'retro', 'setup-matt-pocock-skills', 'to-spec', 'to-tickets',
  'triage', 'wayfinder', 'grill-me', 'handoff', 'teach', 'to-questionnaire', 'wait-what',
].map((s) => `mattpocock-skills:${s}`);
// v0.5.2: depois do comando único, o cache dos terceiros fica sob o
// marketplace claude-hadouken; antes, sob o de cada um. Vale o que existir.
const primeiro = (...ps) => ps.find((p) => fs.existsSync(p)) ?? ps[0];
const CACHE_MATT = primeiro(
  path.join(os.homedir(), '.claude', 'plugins', 'cache', 'claude-hadouken', 'mattpocock-skills', '1.3.1'),
  path.join(os.homedir(), '.claude', 'plugins', 'cache', 'mattpocock', 'mattpocock-skills', '1.3.1'),
);

// Cita a skill no texto: as do usuário só com a barra; as outras só sem.
function citacoes(texto) {
  return [...texto.matchAll(/(\/?)([a-z0-9-]+:[a-z0-9-]+)/g)].map((m) => ({ barra: m[1] === '/', nome: m[2] }));
}
function conferirBarras(texto) {
  for (const c of citacoes(texto)) {
    if (!c.nome.startsWith('mattpocock-skills:')) continue;
    assert.equal(c.barra, SO_USUARIO.includes(c.nome), `${c.barra ? '/' : ''}${c.nome}`);
  }
}

// Lista conferida contra o cache instalado (superpowers pelo retrato do robô,
// mattpocock-skills 1.2.0, poka-yoke 0.2.0) e as skills do próprio kit.
const EXISTENTES = new Set([
  'superpowers:brainstorming', 'superpowers:writing-plans', 'superpowers:subagent-driven-development',
  'superpowers:executing-plans', 'superpowers:test-driven-development', 'superpowers:systematic-debugging',
  'superpowers:requesting-code-review', 'superpowers:writing-skills',
  ...POCOCK,
  'poka-yoke:retro', 'poka-yoke:audit', 'poka-yoke:authz',
  'hadouken-kit:yu-ux-web-expert', 'hadouken-kit:mutacao', 'hadouken-kit:fluxo',
  // v0.5.3 (spec roteamento §2): skill do plugin principal, no repo.
  'hadouken:roteamento',
  // v0.6.0: o agente auditor, no mapa.
  'hadouken:auditor',
]);

// v0.5.1: os nomes de superpowers e poka-yoke da lista existem no cache
// instalado (nas versões do kit/testado.json), não só na lista acima.
const CACHE = path.join(os.homedir(), '.claude', 'plugins', 'cache');
const CACHE_DE = {
  'poka-yoke': primeiro(path.join(CACHE, 'claude-hadouken', 'poka-yoke', '0.2.0'), path.join(CACHE, 'poka-yoke', 'poka-yoke', '0.2.0')),
};

// O SessionStart lê o registro de plugins de CLAUDE_CONFIG_DIR: sempre uma
// pasta vazia, nunca o ~/.claude de quem roda o teste.
const CONFIG_VAZIA = fs.mkdtempSync(path.join(os.tmpdir(), 'kit fluxo cfg '));
const CASA_VAZIA = fs.mkdtempSync(path.join(os.tmpdir(), 'kit fluxo casa '));
after(() => { for (const d of [CONFIG_VAZIA, CASA_VAZIA]) fs.rmSync(d, { recursive: true, force: true }); });
function rodar(cwd, input = '') {
  return spawnSync(process.execPath, [FLUXO], { cwd, input, encoding: 'utf8', timeout: 5000, env: envIsolado(CASA_VAZIA, { CLAUDE_CONFIG_DIR: CONFIG_VAZIA }) });
}
const contexto = () => JSON.parse(rodar(repo).stdout).hookSpecificOutput.additionalContext;

test('fluxo.js: sai 0 com stdin vazio e imprime JSON de SessionStart', () => {
  const r = rodar(repo);
  assert.equal(r.status, 0, r.stderr);
  const j = JSON.parse(r.stdout);
  assert.equal(j.hookSpecificOutput.hookEventName, 'SessionStart');
  const t = j.hookSpecificOutput.additionalContext;
  assert.ok(t.length <= 750, `${t.length} caracteres`);
  assert.ok(t.split('\n').length <= 5);
  assert.doesNotMatch(t, /→|alt\.:|régua|graphify/i);
  assert.match(t, /hadouken-kit:fluxo/);
  // v0.8.0: consumo é só do usuário; o kit não manda o Claude lê-lo.
  assert.doesNotMatch(t, /consumo/);
});

test('fluxo.js: mesma saída com stdin de verdade e com cwd com espaço', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit fluxo '));
  try {
    const a = rodar(repo).stdout;
    const b = rodar(tmp, JSON.stringify({ session_id: 'x', source: 'startup' })).stdout;
    assert.equal(a, b);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('fluxo.js: fronteira estática (spec §5.2)', () => {
  const texto = fs.readFileSync(FLUXO, 'utf8');
  assert.doesNotMatch(texto, /\b(?:import|require)\b[^\n]*['"](?:node:)?(?:fs|child_process|net|http|https|dgram)(?:\/[^'"]*)?['"]/);
  assert.doesNotMatch(texto, /process\.stdin|readFileSync|process\.env/);
});

test('hooks.json: SessionStart em forma exec com args e timeout 5, e nenhum outro hook', () => {
  const h = JSON.parse(fs.readFileSync(path.join(repo, 'kit', 'hooks', 'hooks.json'), 'utf8'));
  assert.deepEqual(Object.keys(h.hooks), ['SessionStart']);
  const c = h.hooks.SessionStart[0].hooks[0];
  assert.deepEqual(c, { type: 'command', command: 'node',
    args: ['${CLAUDE_PLUGIN_ROOT}/hooks/fluxo.js'], timeout: 5 });
});

test('SKILL fluxo: todo plugin:skill citado existe', () => {
  const s = fs.readFileSync(path.join(repo, 'kit', 'skills', 'fluxo', 'SKILL.md'), 'utf8');
  const citados = [...s.matchAll(/`\/?([a-z0-9-]+:[a-z0-9-]+)`/g)].map((m) => m[1]);
  assert.ok(citados.length >= 15);
  for (const c of citados) assert.ok(EXISTENTES.has(c), c);
});

// v0.9.2: o retrato que o robô regera (test/dados/superpowers.json) vale em
// qualquer máquina, sem depender do cache de quem roda.
test('EXISTENTES: as superpowers:* existem na versão acompanhada, e o Claude pode chamá-las', () => {
  const r = JSON.parse(fs.readFileSync(path.join(repo, 'test', 'dados', 'superpowers.json'), 'utf8'));
  const livres = new Set(r.skills.filter((s) => !s.soUsuario).map((s) => `superpowers:${s.nome}`));
  const nossas = [...EXISTENTES].filter((e) => e.startsWith('superpowers:'));
  assert.ok(nossas.length >= 8);
  for (const e of nossas) assert.ok(livres.has(e), e);
});

for (const [plugin, pasta] of Object.entries(CACHE_DE)) {
  test(`EXISTENTES: as ${plugin}:* existem no cache instalado`, { skip: !fs.existsSync(pasta) && `sem ${pasta}` }, () => {
    const nomes = new Set(fs.readdirSync(pasta, { recursive: true })
      .filter((f) => path.basename(f) === 'SKILL.md').map((f) => path.basename(path.dirname(f))));
    const nossos = [...EXISTENTES].filter((e) => e.startsWith(`${plugin}:`));
    assert.ok(nossos.length >= 3);
    for (const e of nossos) assert.ok(nomes.has(e.slice(plugin.length + 1)), e);
  });
}

test('SKILL fluxo: cada uma das 27 skills do Matt Pocock tem o seu momento na tabela', () => {
  const s = fs.readFileSync(path.join(repo, 'kit', 'skills', 'fluxo', 'SKILL.md'), 'utf8');
  for (const p of POCOCK) assert.ok(s.includes(`\`${p}\``) || s.includes(`\`/${p}\``), p);
  // Nenhuma citação do Matt fora da lista registrada (as que saíram na 1.3.1).
  for (const t of [s, contexto()]) {
    for (const c of citacoes(t)) if (c.nome.startsWith('mattpocock-skills:')) assert.ok(POCOCK.includes(c.nome), c.nome);
  }
  conferirBarras(s);
  assert.match(s, /sugira/);
});

// v0.5.1 (revisão): sem cache 1.3.1, o teste abaixo pula, inclusive no CI.
// A lista registrada e o disable-model-invocation de cada skill ficam num
// retrato do repositório mattpocock/skills, que o robô (kit-atualizar) regera
// no sha novo; a versão e o commit do retrato são os do testado.json e do
// marketplace. Skill que sumir ou mudar faz a suíte do ramo do robô ficar
// vermelha, e nada é publicado (revisão final, Important 4).
test('POCOCK e SO_USUARIO batem com o retrato do mattpocock-skills testado', () => {
  const r = JSON.parse(fs.readFileSync(path.join(repo, 'test', 'dados', 'mattpocock-skills.json'), 'utf8'));
  const t = JSON.parse(fs.readFileSync(path.join(repo, 'kit', 'testado.json'), 'utf8'));
  assert.equal(r.versao, t.dependencias['mattpocock-skills@claude-hadouken']);
  const m = JSON.parse(fs.readFileSync(path.join(repo, '.claude-plugin', 'marketplace.json'), 'utf8'));
  assert.equal(r.commit, m.plugins.find((p) => p.name === 'mattpocock-skills').source.sha, 'o robô regera o retrato no sha novo');
  assert.deepEqual(r.skills.map((s) => `mattpocock-skills:${s.nome}`).sort(), [...POCOCK].sort());
  assert.deepEqual(r.skills.filter((s) => s.soUsuario).map((s) => `mattpocock-skills:${s.nome}`).sort(), [...SO_USUARIO].sort());
});

// Toda skill de terceiro que o fluxo cita existe no retrato daquele terceiro
// (test/dados/<nome>.json), que o robô regera no sha novo, com a versão e o
// commit do testado.json e do marketplace.
test('as skills de terceiros citadas existem no retrato do sha testado', () => {
  const t = JSON.parse(fs.readFileSync(path.join(repo, 'kit', 'testado.json'), 'utf8'));
  const m = JSON.parse(fs.readFileSync(path.join(repo, '.claude-plugin', 'marketplace.json'), 'utf8'));
  const terceiros = new Set(m.plugins.filter((p) => typeof p.source !== 'string').map((p) => p.name));
  const citadas = [...EXISTENTES].filter((n) => terceiros.has(n.split(':')[0]));
  assert.ok(citadas.some((n) => n.startsWith('poka-yoke:')));
  for (const nome of new Set(citadas.map((n) => n.split(':')[0]))) {
    const r = JSON.parse(fs.readFileSync(path.join(repo, 'test', 'dados', `${nome}.json`), 'utf8'));
    assert.equal(r.versao, t.dependencias[`${nome}@claude-hadouken`], nome);
    assert.equal(r.commit, m.plugins.find((p) => p.name === nome).source.sha, nome);
    const tem = new Set(r.skills.map((s) => `${nome}:${s.nome}`));
    for (const c of citadas.filter((n) => n.startsWith(`${nome}:`))) assert.ok(tem.has(c), c);
  }
});

test('SO_USUARIO bate com o frontmatter do mattpocock-skills instalado', { skip: !fs.existsSync(CACHE_MATT) && 'sem o cache 1.3.1' }, () => {
  const arquivos = fs.readdirSync(path.join(CACHE_MATT, 'skills'), { recursive: true })
    .filter((f) => path.basename(f) === 'SKILL.md' && !String(f).startsWith('deprecated'));
  let conferidas = 0;
  for (const f of arquivos) {
    const texto = fs.readFileSync(path.join(CACHE_MATT, 'skills', f), 'utf8');
    const nome = `mattpocock-skills:${/^name:\s*(\S+)/m.exec(texto)?.[1]}`;
    if (!POCOCK.includes(nome)) continue;
    conferidas++;
    assert.equal(/^disable-model-invocation:\s*true\s*$/m.test(texto), SO_USUARIO.includes(nome), nome);
  }
  assert.equal(conferidas, POCOCK.length, `${conferidas} conferidas`);
});

test('o resumo do hook cita só nomes existentes, diz a situação das do kit e que as de terceiros são opcionais', () => {
  const t = contexto();
  for (const m of t.matchAll(/([a-z0-9-]+:[a-z0-9-]+)/g)) assert.ok(EXISTENTES.has(m[1]), m[1]);
  // Kit 2.0.0: as do kit entram pela situação; as de terceiros são opcionais.
  assert.match(t, /página, tela ou componente web: hadouken-kit:yu-ux-web-expert/);
  assert.match(t, /antes do PR: hadouken-kit:mutacao/);
  assert.ok(t.indexOf('hadouken-kit:mutacao') < t.indexOf('Opcionais') && t.indexOf('Opcionais') < t.indexOf('superpowers'));
  assert.doesNotMatch(t, /\b(acione|carregue|sugira|siga|use|sempre|nunca)\b/i);
  conferirBarras(t);
  for (const g of ['superpowers', 'mattpocock-skills', 'poka-yoke', 'hadouken-kit:mutacao', 'hadouken-kit:yu-ux-web-expert', 'hadouken-kit:fluxo']) assert.ok(t.includes(g), g);
});
