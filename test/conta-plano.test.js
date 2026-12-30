import './em-portugues.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ARQ_PLANO, arquivoClaudeJson, atualizarPlano, planoDoClaude, planoEfetivo, ROTULO_PLANO, semCincoHoras, textoPlano,
} from '../src/conta/plano.js';
import { rodarColetor } from '../src/saude/coletor-main.js';

// Plano v0.5.6, Task 2 (decisão 3): o plano da conta vem só do campo
// organizationRateLimitTier do .claude.json, lido pelo coletor no máximo uma
// vez a cada 24 h e guardado em conta-plano.json.

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-conta-plano-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const novoDir = () => fs.mkdirSync(path.join(tmp, `d${n++}`), { recursive: true });
const AGORA = Date.UTC(2026, 9, 28, 12);
const H = 3600_000;
const claudeJson = (tier) => JSON.stringify({ oauthAccount: { emailAddress: 'a@b.c', organizationRateLimitTier: tier }, organizationRateLimitTier: tier });

test('planoDoClaude: os três planos e o resto', () => {
  assert.equal(planoDoClaude(JSON.stringify({ organizationRateLimitTier: 'default_claude_max_20x' })), 'ultra');
  assert.equal(planoDoClaude(JSON.stringify({ organizationRateLimitTier: 'default_claude_max_5x' })), 'max');
  assert.equal(planoDoClaude(JSON.stringify({ organizationRateLimitTier: 'default_claude_pro' })), 'pro');
  assert.equal(planoDoClaude(JSON.stringify({ organizationRateLimitTier: 'enterprise_x' })), null);
  assert.equal(planoDoClaude(JSON.stringify({ outro: 1 })), null);
  assert.equal(planoDoClaude(JSON.stringify({ organizationRateLimitTier: null })), null);
  assert.equal(planoDoClaude(JSON.stringify({ organizationRateLimitTier: { max_20x: 1 } })), null);
  assert.equal(planoDoClaude('{quebrado'), null);
  assert.equal(planoDoClaude('null'), null);
  assert.equal(planoDoClaude(undefined), null);
});

test('planoDoClaude: BOM no início é aceito', () => {
  const bom = String.fromCodePoint(0xfeff);
  assert.equal(planoDoClaude(bom + JSON.stringify({ organizationRateLimitTier: 'default_claude_max_20x' })), 'ultra');
});

test('planoDoClaude: só devolve rótulo fixo, nunca outro campo do arquivo', () => {
  const r = planoDoClaude(claudeJson('default_claude_max_5x'));
  assert.equal(r, 'max');
  for (const t of ['x', 'a@b.c', 'default_claude_max_20x_a@b.c']) {
    assert.ok([null, 'pro', 'max', 'ultra'].includes(planoDoClaude(claudeJson(t))));
  }
});

test('arquivoClaudeJson: CLAUDE_CONFIG_DIR absoluto, senão a pasta do usuário', () => {
  const abs = path.resolve('/x');
  const home = path.resolve('/h');
  assert.equal(arquivoClaudeJson({ CLAUDE_CONFIG_DIR: abs }, home), path.join(abs, '.claude.json'));
  assert.equal(arquivoClaudeJson({}, home), path.join(home, '.claude.json'));
  assert.equal(arquivoClaudeJson({ CLAUDE_CONFIG_DIR: 'relativo' }, home), path.join(home, '.claude.json'));
  assert.equal(arquivoClaudeJson({}, ''), null);
  assert.equal(arquivoClaudeJson({}, 'relativo'), null);
  assert.equal(arquivoClaudeJson(null, home), path.join(home, '.claude.json'));
});

test('planoEfetivo: arquivo ausente, corrompido ou plano estranho → desconhecido', () => {
  const d = novoDir();
  assert.equal(planoEfetivo(d), 'desconhecido');
  fs.writeFileSync(path.join(d, ARQ_PLANO), '{x');
  assert.equal(planoEfetivo(d), 'desconhecido');
  fs.writeFileSync(path.join(d, ARQ_PLANO), JSON.stringify({ v: 1, plano: 'platina', em: AGORA }));
  assert.equal(planoEfetivo(d), 'desconhecido');
  fs.writeFileSync(path.join(d, ARQ_PLANO), JSON.stringify({ v: 1, plano: 'max20', em: AGORA }));
  assert.equal(planoEfetivo(d), 'ultra');
  fs.writeFileSync(path.join(d, ARQ_PLANO), JSON.stringify({ v: 1, plano: 'max5', em: AGORA }));
  assert.equal(planoEfetivo(d), 'max');
  assert.equal(planoEfetivo(null), 'desconhecido');
});

test('ROTULO_PLANO', () => {
  assert.deepEqual(ROTULO_PLANO, { pro: 'Pro', max: 'Max', ultra: 'Ultra' });
});

test('atualizarPlano: grava, não relê em 24 h, relê depois', () => {
  const d = novoDir();
  let leituras = 0;
  const ler = () => { leituras++; return { ok: true, texto: claudeJson('default_claude_max_20x') }; };
  assert.deepEqual(atualizarPlano({ dir: d, agoraMs: AGORA, arquivo: '/c/.claude.json', ler }), { lido: true });
  assert.equal(planoEfetivo(d), 'ultra');
  const gravado = JSON.parse(fs.readFileSync(path.join(d, ARQ_PLANO), 'utf8'));
  assert.deepEqual(gravado, { v: 2, plano: 'ultra', em: AGORA });
  assert.deepEqual(atualizarPlano({ dir: d, agoraMs: AGORA + 23 * H, arquivo: '/c/.claude.json', ler }), { lido: false });
  assert.equal(leituras, 1);
  assert.deepEqual(atualizarPlano({ dir: d, agoraMs: AGORA + 25 * H, arquivo: '/c/.claude.json', ler }), { lido: true });
  assert.equal(leituras, 2);
});

test('atualizarPlano: arquivo sem o campo grava desconhecido (o padrão vale)', () => {
  const d = novoDir();
  atualizarPlano({ dir: d, agoraMs: AGORA, arquivo: '/c/.claude.json', ler: () => ({ ok: true, texto: '{}' }) });
  assert.equal(planoEfetivo(d), 'desconhecido');
});

test('atualizarPlano: ler que lança, falha ou arquivo null → nada lido, e a tentativa conta para as 24 h', () => {
  const d = novoDir();
  assert.deepEqual(atualizarPlano({ dir: d, agoraMs: AGORA, arquivo: '/c/.claude.json', ler: () => { throw new Error('x'); } }), { lido: false });
  assert.equal(fs.existsSync(path.join(d, ARQ_PLANO)), false, 'ler que lança: nada gravado');
  let leituras = 0;
  const falha = () => { leituras++; return { ok: false, motivo: 'grande' }; };
  assert.deepEqual(atualizarPlano({ dir: d, agoraMs: AGORA, arquivo: '/c/.claude.json', ler: falha }), { lido: false });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, ARQ_PLANO), 'utf8')), { v: 2, plano: 'desconhecido', em: AGORA });
  atualizarPlano({ dir: d, agoraMs: AGORA + H, arquivo: '/c/.claude.json', ler: falha });
  assert.equal(leituras, 1, 'a falha não relê a cada rodada do coletor');
  // Plano conhecido fica numa falha depois de 24 h; arquivo null também.
  const k = novoDir();
  fs.writeFileSync(path.join(k, ARQ_PLANO), JSON.stringify({ v: 1, plano: 'max20', em: AGORA - 25 * H }));
  assert.deepEqual(atualizarPlano({ dir: k, agoraMs: AGORA, arquivo: null, ler: () => ({ ok: true, texto: '{}' }) }), { lido: false });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(k, ARQ_PLANO), 'utf8')), { v: 2, plano: 'ultra', em: AGORA });
});

test('atualizarPlano: lê com teto de 8 MB', () => {
  const d = novoDir();
  let teto = null;
  atualizarPlano({ dir: d, agoraMs: AGORA, arquivo: '/c/.claude.json', ler: (_a, max) => { teto = max; return { ok: false, motivo: 'grande' }; } });
  assert.equal(teto, 8 * 1024 * 1024);
});

test('rodarColetor: chama o plano depois do saude.json, e erro nele não derruba a coleta', async () => {
  const d = novoDir();
  let viuSaude = null;
  const config = { liberarProprios: false, conflitos: false, limpeza: { ligada: false } };
  const leitura = { v: 1, em: AGORA, processos: [], fontes: {} };
  const plano = ({ dir }) => { viuSaude = fs.existsSync(path.join(dir, 'saude.json')); throw new Error('x'); };
  const r = await rodarColetor({ dir: d, agoraMs: AGORA, coletar: async () => leitura, matar: () => {}, config, plano });
  assert.equal(viuSaude, true);
  assert.equal(r.ok, true);
});

test('v0.5.9: nomes novos Max e Ultra', () => {
  assert.equal(planoDoClaude(JSON.stringify({ organizationRateLimitTier: 'default_claude_ultra' })), 'ultra');
  assert.equal(planoDoClaude(JSON.stringify({ organizationRateLimitTier: 'default_claude_max' })), 'max');
  assert.equal(textoPlano('ultra'), 'Ultra (do Claude Code)');
  assert.equal(textoPlano('max'), 'Max (do Claude Code)');
  assert.equal(semCincoHoras('ultra', null), true);
  assert.equal(semCincoHoras('ultra', { pct: 3 }), false);
  assert.equal(semCincoHoras('max', null), false);
});

// v1.2.1: o Claude Code guarda o campo dentro de oauthAccount. O exemplo
// claudeJson acima o repete no topo, e por isso não pegava a falta.
const soNaConta = (tier) => JSON.stringify({ numStartups: 3, oauthAccount: { emailAddress: 'a@b.c', organizationRateLimitTier: tier } });

test('v1.2.1: o plano dentro de oauthAccount é lido, nos três planos', () => {
  assert.equal(planoDoClaude(soNaConta('default_claude_max_20x')), 'ultra');
  assert.equal(planoDoClaude(soNaConta('default_claude_max_5x')), 'max');
  assert.equal(planoDoClaude(soNaConta('default_claude_pro')), 'pro');
  assert.equal(planoDoClaude(soNaConta('enterprise_x')), null);
});

test('v1.2.1: o da conta vale mais que o do topo; sem ele, vale o do topo', () => {
  const com = (oauthAccount) => planoDoClaude(JSON.stringify({ oauthAccount, organizationRateLimitTier: 'default_claude_pro' }));
  assert.equal(com({ organizationRateLimitTier: 'default_claude_max_20x' }), 'ultra');
  for (const conta of [null, 'x', {}, { organizationRateLimitTier: null }]) assert.equal(com(conta), 'pro');
});

test('v1.2.1: a leitura gravada por versão anterior é refeita na hora, uma vez só', () => {
  const d = novoDir();
  fs.writeFileSync(path.join(d, ARQ_PLANO), JSON.stringify({ v: 1, plano: 'desconhecido', em: AGORA - H }));
  const ler = () => ({ ok: true, texto: soNaConta('default_claude_max_20x') });
  assert.deepEqual(atualizarPlano({ dir: d, agoraMs: AGORA, arquivo: '/c/.claude.json', ler }), { lido: true });
  assert.equal(planoEfetivo(d), 'ultra');
  assert.deepEqual(atualizarPlano({ dir: d, agoraMs: AGORA + H, arquivo: '/c/.claude.json', ler }), { lido: false });
});
