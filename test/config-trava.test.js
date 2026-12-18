import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lerConfiguracao } from '../src/config/ler.js';
import { versaoConfig, gravarConfigTravado, ARQ_CONFIG as TRAVA_ARQ, CONFIG_MAX_BYTES as TRAVA_MAX } from '../src/config/trava.js';
import { ARQ_CONFIG as GUARDA_ARQ, CONFIG_MAX_BYTES as GUARDA_MAX } from '../src/guarda/config.js';
import { gravarConfiguracao } from '../src/config/gravar.js';
import { gravarAgente } from '../src/agentes/config.js';
import { gravarJanela } from '../src/janela.js';
import { gravarSubida, removerSubida } from '../src/roteamento/config.js';

// A trava, a versão e a gravação travada de config.json fora de ITENS (spec
// v0.7.0 §4.1, Fatia 3). Agentes, janela e subida gravam por aqui, sem
// backup e sem token de desfazer. Pastas temporárias; nada toca ~/.claude.

const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const AGORA = Date.UTC(2026, 11, 18, 12, 0);
const JANELA = { dias: ['seg', 'ter', 'qua', 'qui', 'sex'], inicio: '09:00', fim: '21:00' };
function novo(config) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk trava ç '));
  dirs.push(d);
  if (config !== undefined) fs.writeFileSync(path.join(d, 'config.json'), typeof config === 'string' ? config : JSON.stringify(config));
  return d;
}
const arq = (d) => path.join(d, 'config.json');
const trava = (d) => path.join(d, 'config.json.lock');
const lerArq = (d) => JSON.parse(fs.readFileSync(arq(d), 'utf8'));
const backups = (d) => fs.readdirSync(d).filter((n) => n.startsWith('config.json.bak-'));
const pegar = (d, ms = AGORA) => fs.writeFileSync(trava(d), '') || fs.utimesSync(trava(d), ms / 1000, ms / 1000);

// ------------------------------------------------------------ versaoConfig

test('versaoConfig casa com lerConfiguracao(dir).versao: ausente, ilegível e válido', () => {
  const ausente = novo();
  assert.equal(versaoConfig(ausente), 'ausente');
  assert.equal(versaoConfig(ausente), lerConfiguracao(ausente).versao);
  const quebrado = novo('{');
  assert.equal(versaoConfig(quebrado), 'ilegivel');
  assert.equal(versaoConfig(quebrado), lerConfiguracao(quebrado).versao);
  const ok = novo({ guarda: { teto5h: 80 } });
  assert.match(versaoConfig(ok), /^[0-9a-f]{16}$/);
  assert.equal(versaoConfig(ok), lerConfiguracao(ok).versao);
  assert.equal(versaoConfig(null), 'ausente');
});

// ------------------------------------------------------ gravarConfigTravado

test('gravarConfigTravado: grava o que transformar devolve e devolve a versão nova', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const r = gravarConfigTravado(d, { versao: versaoConfig(d), agoraMs: AGORA }, (c) => ({ ...c, janela: JANELA }));
  assert.equal(r.ok, true);
  assert.equal(r.versao, versaoConfig(d));
  assert.deepEqual(lerArq(d), { guarda: { teto5h: 80 }, janela: JANELA });
  assert.equal(fs.existsSync(trava(d)), false, 'a trava sai');
  assert.deepEqual(backups(d), [], 'sem backup');
});

test('gravarConfigTravado: trava recente → mudou, arquivo intacto', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const antes = fs.readFileSync(arq(d), 'utf8');
  pegar(d);
  const r = gravarConfigTravado(d, { agoraMs: AGORA + 1000 }, () => ({ janela: JANELA }));
  assert.deepEqual(r, { ok: false, motivo: 'mudou' });
  assert.equal(fs.readFileSync(arq(d), 'utf8'), antes);
  assert.equal(fs.existsSync(trava(d)), true, 'a trava alheia fica');
});

test('gravarConfigTravado: trava com mtime de 11 s atrás é tomada', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  pegar(d, AGORA - 11_000);
  const r = gravarConfigTravado(d, { agoraMs: AGORA }, (c) => ({ ...c, janela: JANELA }));
  assert.equal(r.ok, true);
  assert.deepEqual(lerArq(d).janela, JANELA);
  assert.equal(fs.existsSync(trava(d)), false);
});

test('gravarConfigTravado: versão diferente → mudou, arquivo intacto, trava solta', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const antes = fs.readFileSync(arq(d), 'utf8');
  const r = gravarConfigTravado(d, { versao: '0000000000000000', agoraMs: AGORA }, () => ({ janela: JANELA }));
  assert.deepEqual(r, { ok: false, motivo: 'mudou' });
  assert.equal(fs.readFileSync(arq(d), 'utf8'), antes);
  assert.equal(fs.existsSync(trava(d)), false);
});

test('gravarConfigTravado: sem versão, só a trava vale', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  assert.equal(gravarConfigTravado(d, { agoraMs: AGORA }, (c) => ({ ...c, janela: JANELA })).ok, true);
  assert.deepEqual(lerArq(d).janela, JANELA);
});

test('gravarConfigTravado: transformar devolve null → semEfeito, mtime intacto, nenhum backup (T18)', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const velho = new Date(AGORA - 3_600_000);
  fs.utimesSync(arq(d), velho, velho);
  const mtime = fs.statSync(arq(d)).mtimeMs;
  const v = versaoConfig(d);
  const r = gravarConfigTravado(d, { versao: v, agoraMs: AGORA }, () => null);
  assert.deepEqual(r, { ok: true, versao: v, semEfeito: true });
  assert.equal(fs.statSync(arq(d)).mtimeMs, mtime);
  assert.deepEqual(backups(d), []);
  assert.equal(fs.existsSync(trava(d)), false);
});

test('gravarConfigTravado: sem config.json, transformar recebe {} e null não cria o arquivo', () => {
  const d = novo();
  let recebido;
  const r = gravarConfigTravado(d, { versao: 'ausente', agoraMs: AGORA }, (c) => { recebido = c; return null; });
  assert.deepEqual(r, { ok: true, versao: 'ausente', semEfeito: true });
  assert.deepEqual(recebido, {});
  assert.equal(fs.existsSync(arq(d)), false);
});

test('gravarConfigTravado: arquivo ilegível → ilegivel, nunca sobrescrito; fora do formato → formato', () => {
  const d = novo('{ quebrado');
  assert.deepEqual(gravarConfigTravado(d, { agoraMs: AGORA }, () => ({ a: 1 })), { ok: false, motivo: 'ilegivel' });
  assert.equal(fs.readFileSync(arq(d), 'utf8'), '{ quebrado');
  const lista = novo('[1]');
  assert.deepEqual(gravarConfigTravado(lista, { agoraMs: AGORA }, () => ({ a: 1 })), { ok: false, motivo: 'formato' });
  assert.equal(fs.readFileSync(arq(lista), 'utf8'), '[1]');
  assert.equal(fs.existsSync(trava(d)), false);
});

test('gravarConfigTravado: transformar que devolve texto recusa com esse motivo; que lança vira erro; opções ruins → erro', () => {
  const d = novo({ agentes: [1] });
  assert.deepEqual(gravarConfigTravado(d, { agoraMs: AGORA }, () => 'formato'), { ok: false, motivo: 'formato' });
  assert.deepEqual(gravarConfigTravado(d, { agoraMs: AGORA }, () => { throw new Error('x'); }), { ok: false, motivo: 'erro' });
  assert.equal(fs.existsSync(trava(d)), false);
  assert.deepEqual(lerArq(d), { agentes: [1] });
  assert.deepEqual(gravarConfigTravado(d, {}, () => null), { ok: false, motivo: 'erro' });
  assert.deepEqual(gravarConfigTravado(d, { agoraMs: AGORA }, 'x'), { ok: false, motivo: 'erro' });
  assert.deepEqual(gravarConfigTravado(null, { agoraMs: AGORA }, () => null), { ok: false, motivo: 'erro' });
});

// ------------------------------------------- agentes, janela e subida

const COM_TRAVA = {
  agente: (d, opcoes) => gravarAgente(d, 'busca', { model: 'opus' }, opcoes),
  janela: (d, opcoes) => gravarJanela(d, JANELA, opcoes),
  subida: (d, opcoes) => gravarSubida(d, 'Explore', 'sonnet', opcoes),
  'remover subida': (d, opcoes) => removerSubida(d, 'Explore', opcoes),
};
for (const [nome, gravar] of Object.entries(COM_TRAVA)) {
  test(`${nome}: trava ocupada → mudou; versão diferente → mudou; arquivo intacto`, () => {
    const d = novo({ guarda: { teto5h: 80 }, roteamento: { subir: { Explore: 'haiku' } } });
    const antes = fs.readFileSync(arq(d), 'utf8');
    pegar(d);
    assert.deepEqual(gravar(d, { agoraMs: AGORA + 1000 }), { ok: false, motivo: 'mudou' });
    fs.rmSync(trava(d));
    assert.deepEqual(gravar(d, { versao: '0000000000000000', agoraMs: AGORA }), { ok: false, motivo: 'mudou' });
    assert.equal(fs.readFileSync(arq(d), 'utf8'), antes);
    assert.deepEqual(backups(d), []);
  });
}

test('gravarAgente: mesmo valor → semEfeito sem regravar (mtime); remover ausente → semEfeito', () => {
  const d = novo({ agentes: { busca: { model: 'opus' } } });
  const velho = new Date(AGORA - 3_600_000);
  fs.utimesSync(arq(d), velho, velho);
  const mtime = fs.statSync(arq(d)).mtimeMs;
  const r = gravarAgente(d, 'busca', { model: 'opus' }, { agoraMs: AGORA });
  assert.equal(r.ok, true);
  assert.equal(r.semEfeito, true);
  assert.equal(fs.statSync(arq(d)).mtimeMs, mtime);
  const s = gravarAgente(d, 'revisor', null, { agoraMs: AGORA });
  assert.equal(s.ok, true);
  assert.equal(s.semEfeito, true);
  assert.equal(fs.statSync(arq(d)).mtimeMs, mtime);
  assert.deepEqual(backups(d), []);
});

test('gravarJanela: mesmo valor → semEfeito sem regravar; remover ausente → semEfeito sem criar arquivo', () => {
  const d = novo({ janela: JANELA });
  const velho = new Date(AGORA - 3_600_000);
  fs.utimesSync(arq(d), velho, velho);
  const mtime = fs.statSync(arq(d)).mtimeMs;
  const r = gravarJanela(d, JANELA, { agoraMs: AGORA });
  assert.equal(r.ok && r.semEfeito, true);
  assert.equal(fs.statSync(arq(d)).mtimeMs, mtime);
  const vazio = novo();
  const s = gravarJanela(vazio, null, { agoraMs: AGORA });
  assert.equal(s.ok && s.semEfeito, true);
  assert.equal(fs.existsSync(arq(vazio)), false);
});

test('gravarSubida: mesma família → semEfeito; família nova troca e preserva roteamento.negarN1', () => {
  const d = novo({ roteamento: { negarN1: false, subir: { Explore: 'sonnet' } } });
  const r = gravarSubida(d, 'Explore', 'sonnet', { agoraMs: AGORA });
  assert.equal(r.ok && r.semEfeito, true);
  assert.equal(gravarSubida(d, 'Explore', 'opus', { agoraMs: AGORA }).ok, true);
  assert.deepEqual(lerArq(d).roteamento, { negarN1: false, subir: { Explore: 'opus' } });
});

test('removerSubida: tira a chave e preserva roteamento.negarN1', () => {
  const d = novo({ roteamento: { negarN1: false, subir: { Explore: 'sonnet', busca: 'opus' } } });
  assert.equal(removerSubida(d, 'Explore', { agoraMs: AGORA }).ok, true);
  assert.deepEqual(lerArq(d).roteamento, { negarN1: false, subir: { busca: 'opus' } });
});

test('removerSubida: a última subida tira subir; sem mais nada, roteamento sai', () => {
  const d = novo({ guarda: { teto5h: 80 }, roteamento: { subir: { Explore: 'sonnet' } } });
  assert.equal(removerSubida(d, 'Explore', { agoraMs: AGORA }).ok, true);
  assert.deepEqual(lerArq(d), { guarda: { teto5h: 80 } });
  const e = novo({ roteamento: { negarN1: false, subir: { Explore: 'sonnet' } } });
  removerSubida(e, 'Explore', { agoraMs: AGORA });
  assert.deepEqual(lerArq(e), { roteamento: { negarN1: false } });
});

test('removerSubida: inexistente → semEfeito sem backup nem regravação (T18); sem arquivo não cria; ilegível não grava', () => {
  const d = novo({ roteamento: { subir: { busca: 'opus' } } });
  const velho = new Date(AGORA - 3_600_000);
  fs.utimesSync(arq(d), velho, velho);
  const mtime = fs.statSync(arq(d)).mtimeMs;
  const r = removerSubida(d, 'Explore', { agoraMs: AGORA });
  assert.equal(r.ok && r.semEfeito, true);
  assert.equal(fs.statSync(arq(d)).mtimeMs, mtime);
  assert.deepEqual(backups(d), []);
  const vazio = novo();
  assert.equal(removerSubida(vazio, 'Explore', { agoraMs: AGORA }).semEfeito, true);
  assert.equal(fs.existsSync(arq(vazio)), false);
  const ruim = novo('{ x');
  assert.equal(removerSubida(ruim, 'Explore', { agoraMs: AGORA }).ok, false);
  assert.equal(fs.readFileSync(arq(ruim), 'utf8'), '{ x');
  assert.equal(removerSubida(d, 42, { agoraMs: AGORA }).ok, false);
});

test('chamadas de 3 argumentos seguem valendo (agoraMs padrão)', () => {
  const d = novo();
  assert.equal(gravarJanela(d, JANELA).ok, true);
  assert.equal(gravarAgente(d, 'busca', { model: 'opus' }).ok, true);
  assert.equal(gravarSubida(d, 'Explore', 'sonnet').ok, true);
  assert.deepEqual(lerArq(d), { janela: JANELA, agentes: { busca: { model: 'opus' } }, roteamento: { subir: { Explore: 'sonnet' } } });
});

test('RF1: o VS Code grava guarda.teto7d entre a leitura e a gravação da janela → mudou, nenhuma chave perdida; com a versão nova grava as duas', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const v0 = versaoConfig(d);
  assert.equal(gravarConfiguracao(d, { 'guarda.teto7d': 80 }, { versao: v0, agoraMs: AGORA }).ok, true);
  assert.deepEqual(gravarJanela(d, JANELA, { versao: v0, agoraMs: AGORA }), { ok: false, motivo: 'mudou' });
  assert.deepEqual(lerArq(d), { guarda: { teto5h: 80, teto7d: 80 } });
  assert.equal(gravarJanela(d, JANELA, { versao: versaoConfig(d), agoraMs: AGORA }).ok, true);
  assert.deepEqual(lerArq(d), { guarda: { teto5h: 80, teto7d: 80 }, janela: JANELA });
});

test('RF1 (agente e subida): a mesma corrida recusa com mudou e nada se perde', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const v0 = versaoConfig(d);
  assert.equal(gravarConfiguracao(d, { 'guarda.teto7d': 80 }, { versao: v0, agoraMs: AGORA }).ok, true);
  assert.equal(gravarAgente(d, 'busca', { model: 'opus' }, { versao: v0, agoraMs: AGORA }).motivo, 'mudou');
  assert.equal(gravarSubida(d, 'Explore', 'sonnet', { versao: v0, agoraMs: AGORA }).motivo, 'mudou');
  assert.deepEqual(lerArq(d), { guarda: { teto5h: 80, teto7d: 80 } });
});

// ------------------------------------------------- Ajustes da revisão da Fatia 3

test('D1: pasta de dados inexistente → gravarJanela, gravarAgente e gravarSubida criam a pasta e o arquivo', () => {
  const base = novo();
  const d = path.join(base, 'ainda', 'nao', 'existe');
  assert.equal(gravarJanela(d, JANELA, { agoraMs: AGORA }).ok, true);
  assert.deepEqual(lerArq(d).janela, JANELA);
  const a = path.join(base, 'a1');
  assert.equal(gravarAgente(a, 'busca', { model: 'opus' }, { agoraMs: AGORA }).ok, true);
  assert.equal(lerArq(a).agentes.busca.model, 'opus');
  const s = path.join(base, 's1');
  assert.equal(gravarSubida(s, 'Explore', 'sonnet', { agoraMs: AGORA }).ok, true);
  assert.equal(lerArq(s).roteamento.subir.Explore, 'sonnet');
});

test('D1: pasta inexistente + remoção → semEfeito e nenhum arquivo de config', () => {
  const d = path.join(novo(), 'x', 'y');
  const r = gravarJanela(d, null, { agoraMs: AGORA });
  assert.equal(r.ok && r.semEfeito, true);
  assert.equal(fs.existsSync(arq(d)), false);
  const a = path.join(novo(), 'x');
  const s = gravarAgente(a, 'revisor', null, { agoraMs: AGORA });
  assert.equal(s.ok && s.semEfeito, true);
  assert.equal(fs.existsSync(arq(a)), false);
  const u = path.join(novo(), 'x');
  const t = removerSubida(u, 'Explore', { agoraMs: AGORA });
  assert.equal(t.ok && t.semEfeito, true);
  assert.equal(fs.existsSync(arq(u)), false);
});

test('sucesso de gravarAgente, gravarJanela, gravarSubida e removerSubida não cria backup', () => {
  const d = novo({ guarda: { teto5h: 80 }, roteamento: { subir: { Explore: 'haiku' } } });
  assert.equal(gravarAgente(d, 'busca', { model: 'opus' }, { agoraMs: AGORA }).ok, true);
  assert.equal(gravarJanela(d, JANELA, { agoraMs: AGORA + 20_000 }).ok, true);
  assert.equal(gravarSubida(d, 'Explore', 'sonnet', { agoraMs: AGORA + 40_000 }).ok, true);
  assert.equal(removerSubida(d, 'Explore', { agoraMs: AGORA + 60_000 }).ok, true);
  assert.deepEqual(backups(d), []);
});

test('gravarJsonAtomico falha por serialização → trava solta, gravação seguinte não dá mudou', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const r = gravarConfigTravado(d, { agoraMs: AGORA }, () => ({ x: 1n }));
  assert.deepEqual(r, { ok: false, motivo: 'erro' });
  assert.equal(fs.existsSync(trava(d)), false);
  assert.equal(gravarJanela(d, JANELA, { agoraMs: AGORA + 1000 }).ok, true);
});

// Pasta só leitura (chmod 0o500) não serve: nela a própria trava não se apaga
// (unlink exige escrita na pasta) e só vence em 10 s. O rename falha de outro
// jeito: config.json vira pasta entre a leitura e a gravação.
test('gravarJsonAtomico falha (rename) → trava solta, gravação seguinte não dá mudou', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const r = gravarConfigTravado(d, { agoraMs: AGORA }, (c) => {
    fs.rmSync(arq(d));
    fs.mkdirSync(arq(d));
    return { ...c, janela: JANELA };
  });
  assert.deepEqual(r, { ok: false, motivo: 'erro' });
  assert.equal(fs.existsSync(trava(d)), false);
  fs.rmSync(arq(d), { recursive: true });
  assert.equal(gravarJanela(d, JANELA, { agoraMs: AGORA + 1000 }).ok, true);
});

test('paridade: ARQ_CONFIG e CONFIG_MAX_BYTES de trava.js iguais aos de guarda/config.js', () => {
  assert.equal(TRAVA_ARQ, GUARDA_ARQ);
  assert.equal(TRAVA_MAX, GUARDA_MAX);
});
