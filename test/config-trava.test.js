import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lerConfiguracao } from '../src/config/ler.js';
import { versaoConfig, gravarConfigTravado, guardarBackupConfig, pegarTravaConfig, ARQ_CONFIG as TRAVA_ARQ, CONFIG_MAX_BYTES as TRAVA_MAX } from '../src/config/trava.js';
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

// --- Mutação (fim da v0.7.0): linhas alteradas que nenhum teste pegava -------

const carimboDe = (ms) => new Date(ms).toISOString().replace(/[-:.Z]/g, '');
const BACKUP_REAL = /^config\.json\.bak-\d{8}T\d{9}$/;

test('backup: só nome de backup inteiro entra na poda; um de fora fica (trava.js:22)', () => {
  const d = novo({ a: 1 });
  const intrusos = ['config.json.bak-20200101T000000000.keep', 'a-config.json.bak-20200101T000000000'];
  for (const n of intrusos) fs.writeFileSync(path.join(d, n), 'x');
  for (let i = 0; i < 4; i++) guardarBackupConfig(d, AGORA + i * 1000);
  const nomes = fs.readdirSync(d);
  for (const n of intrusos) assert.ok(nomes.includes(n), n);
  assert.deepEqual(nomes.filter((n) => BACKUP_REAL.test(n)), [1, 2, 3].map((i) => `config.json.bak-${carimboDe(AGORA + i * 1000)}`));
});

test('backup: a poda deixa os 3 mais novos mesmo se o readdir vier em ordem trocada (trava.js:92)', (t) => {
  const d = novo({ a: 1 });
  for (let i = 0; i < 3; i++) guardarBackupConfig(d, AGORA + i * 1000);
  const original = fs.readdirSync;
  t.mock.method(fs, 'readdirSync', (...a) => original(...a).reverse());
  guardarBackupConfig(d, AGORA + 3000);
  t.mock.restoreAll();
  assert.deepEqual(fs.readdirSync(d).filter((n) => BACKUP_REAL.test(n)), [1, 2, 3].map((i) => `config.json.bak-${carimboDe(AGORA + i * 1000)}`));
});

test('backup: dois no mesmo milissegundo ganham carimbos seguintes, o segundo mais novo (trava.js:84-86)', () => {
  const d = novo({ a: 1 });
  guardarBackupConfig(d, AGORA);
  guardarBackupConfig(d, AGORA);
  assert.deepEqual(backups(d).sort(), [`config.json.bak-${carimboDe(AGORA)}`, `config.json.bak-${carimboDe(AGORA + 1)}`]);
});

test('backup: sem config.json o erro sobe, não vira laço de 1000 tentativas (trava.js:88-89)', () => {
  const d = novo();
  assert.throws(() => guardarBackupConfig(d, AGORA), { code: 'ENOENT' });
  assert.deepEqual(backups(d), []);
});

test('trava: soltar apaga o arquivo e não lança se ele já sumiu, na pasta que existe e na que nasce (trava.js:54, 62)', () => {
  const d = novo();
  const solta = pegarTravaConfig(d, AGORA);
  assert.equal(typeof solta, 'function');
  assert.equal(fs.existsSync(trava(d)), true);
  solta();
  assert.equal(fs.existsSync(trava(d)), false);
  const de = pegarTravaConfig(d, AGORA);
  fs.rmSync(trava(d));
  assert.doesNotThrow(() => de());
  const nova = path.join(d, 'sub', 'ainda', 'nao-existe');
  const s2 = pegarTravaConfig(nova, AGORA);
  assert.equal(typeof s2, 'function');
  assert.equal(fs.existsSync(trava(nova)), true);
  s2();
  assert.equal(fs.existsSync(trava(nova)), false);
  const nova2 = path.join(d, 'outra', 'tambem', 'nao-existe');
  const s3 = pegarTravaConfig(nova2, AGORA);
  assert.equal(typeof s3, 'function');
  fs.rmSync(trava(nova2));
  assert.doesNotThrow(() => s3());
});

test('trava: com exatamente 10 s ainda vale (retém); com 10 s e 1 ms vence (trava.js:68)', () => {
  const d = novo();
  pegar(d, AGORA - 10_000);
  assert.equal(pegarTravaConfig(d, AGORA), null);
  pegar(d, AGORA - 10_001);
  const solta = pegarTravaConfig(d, AGORA);
  assert.equal(typeof solta, 'function');
  solta();
});

test('versaoConfig: pasta dentro de um arquivo é ausente; pasta sem permissão de leitura é ilegível; erro na leitura dos bytes é ilegível (trava.js:34, 39)', (t) => {
  const d = novo({ a: 1 });
  assert.equal(versaoConfig(path.join(arq(d), 'dentro')), 'ausente');
  if (process.platform !== 'win32' && process.getuid() !== 0) { // no Windows o chmod não fecha a pasta
    const fechada = novo({ a: 1 });
    fs.chmodSync(fechada, 0o000);
    try { assert.equal(versaoConfig(fechada), 'ilegivel'); } finally { fs.chmodSync(fechada, 0o755); }
  }
  const original = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (...a) => {
    if (a.length === 1 && String(a[0]).endsWith('config.json')) throw new Error('some entre a leitura e o hash');
    return original(...a);
  });
  assert.equal(versaoConfig(d), 'ilegivel');
});

test('gravarConfigTravado: config.json que não é objeto (lista, null, número, texto, booleano) → formato, sem gravar (trava.js:23, 102)', () => {
  for (const bruto of ['[]', 'null', '5', '"x"', 'true']) {
    const d = novo(bruto);
    let chamou = false;
    const r = gravarConfigTravado(d, { agoraMs: AGORA }, () => { chamou = true; return { a: 1 }; });
    assert.deepEqual(r, { ok: false, motivo: 'formato' }, bruto);
    assert.equal(chamou, false, bruto);
    assert.equal(fs.readFileSync(arq(d), 'utf8'), bruto);
    assert.equal(fs.existsSync(trava(d)), false);
  }
});

test('gravarConfigTravado: entrada inválida responde erro sem tocar em nada (trava.js:114)', () => {
  const d = novo('{ não é json');
  const livre = () => ({ a: 1 });
  for (const opcoes of [null, undefined, [], 'x', 5, {}, { agoraMs: 'x' }]) {
    assert.deepEqual(gravarConfigTravado(d, opcoes, livre), { ok: false, motivo: 'erro' }, JSON.stringify(opcoes));
  }
  // transformar que não é função: erro, e não o motivo do arquivo ilegível.
  for (const transformar of [null, undefined, 'x', {}]) {
    assert.deepEqual(gravarConfigTravado(d, { agoraMs: AGORA }, transformar), { ok: false, motivo: 'erro' });
  }
  assert.equal(fs.existsSync(trava(d)), false);
  // pasta '' é o cwd: nada pode ser criado nele.
  const cwd = process.cwd();
  const vazio = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk cwd '));
  dirs.push(vazio);
  process.chdir(vazio);
  try {
    assert.deepEqual(gravarConfigTravado('', { agoraMs: AGORA }, livre), { ok: false, motivo: 'erro' });
    assert.deepEqual(gravarConfigTravado(5, { agoraMs: AGORA }, livre), { ok: false, motivo: 'erro' });
    assert.deepEqual(fs.readdirSync(vazio), []);
  } finally { process.chdir(cwd); }
});

test('gravarConfigTravado: transformar que devolve lista, número, booleano ou nada → erro, arquivo intacto (trava.js:126)', () => {
  for (const devolvido of [[], 5, true, undefined]) {
    const d = novo({ a: 1 });
    const antes = fs.readFileSync(arq(d), 'utf8');
    assert.deepEqual(gravarConfigTravado(d, { agoraMs: AGORA }, () => devolvido), { ok: false, motivo: 'erro' }, String(devolvido));
    assert.equal(fs.readFileSync(arq(d), 'utf8'), antes);
    assert.equal(fs.existsSync(trava(d)), false);
  }
});

// --- Mutação (fim da v0.7.0): gravarSubida e removerSubida (roteamento/config.js:67-105) ---

test('gravarSubida e removerSubida: dir, agente ou família que não é texto → valor, sem tocar em nada', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const antes = fs.readFileSync(arq(d), 'utf8');
  const ruim = [5, null, undefined, {}, ['x']];
  for (const v of ruim) {
    assert.deepEqual(gravarSubida(v, 'Explore', 'opus', { agoraMs: AGORA }), { ok: false, motivo: 'valor' }, `dir ${String(v)}`);
    assert.deepEqual(gravarSubida(d, v, 'opus', { agoraMs: AGORA }), { ok: false, motivo: 'valor' }, `agente ${String(v)}`);
    assert.deepEqual(gravarSubida(d, 'Explore', v, { agoraMs: AGORA }), { ok: false, motivo: 'valor' }, `familia ${String(v)}`);
    assert.deepEqual(removerSubida(v, 'Explore', { agoraMs: AGORA }), { ok: false, motivo: 'valor' }, `remover dir ${String(v)}`);
    assert.deepEqual(removerSubida(d, v, { agoraMs: AGORA }), { ok: false, motivo: 'valor' }, `remover agente ${String(v)}`);
  }
  assert.equal(fs.readFileSync(arq(d), 'utf8'), antes);
  assert.equal(fs.existsSync(trava(d)), false);
});

test('gravarSubida: roteamento ou subir que não é objeto → formato; subir existente com outras chaves é preservado', () => {
  for (const config of [{ roteamento: 5 }, { roteamento: [] }, { roteamento: { subir: 'x' } }, { roteamento: { subir: [] } }]) {
    const d = novo(config);
    assert.deepEqual(gravarSubida(d, 'Explore', 'opus', { agoraMs: AGORA }), { ok: false, motivo: 'formato' }, JSON.stringify(config));
    assert.deepEqual(lerArq(d), config);
  }
  const e = novo({ roteamento: { subir: { busca: 'opus' } } });
  assert.equal(gravarSubida(e, 'Explore', 'sonnet', { agoraMs: AGORA }).ok, true);
  assert.deepEqual(lerArq(e).roteamento.subir, { busca: 'opus', Explore: 'sonnet' });
  const f = novo({ guarda: { teto5h: 80 } });
  assert.equal(gravarSubida(f, 'Explore', 'sonnet', { agoraMs: AGORA }).ok, true);
  assert.deepEqual(lerArq(f), { guarda: { teto5h: 80 }, roteamento: { subir: { Explore: 'sonnet' } } });
});

test('removerSubida: roteamento ou subir que não é objeto → formato; sem opcoes usa o relógio e a versão livre', () => {
  for (const config of [{ roteamento: 5 }, { roteamento: [] }, { roteamento: { subir: 'x' } }, { roteamento: { subir: [] } }]) {
    const d = novo(config);
    assert.deepEqual(removerSubida(d, 'Explore', { agoraMs: AGORA }), { ok: false, motivo: 'formato' }, JSON.stringify(config));
    assert.deepEqual(lerArq(d), config);
  }
  const g = novo({ roteamento: { subir: { Explore: 'opus' } } });
  assert.equal(gravarSubida(g, 'busca', 'sonnet').ok, true);
  assert.equal(removerSubida(g, 'Explore').ok, true);
  assert.deepEqual(lerArq(g).roteamento.subir, { busca: 'sonnet' });
  assert.equal(gravarSubida(g, 'busca', 'opus', undefined).ok, true);
  assert.equal(removerSubida(g, 'busca', null).ok, true);
});

test('removerSubida: roteamento sem subir, ou sem roteamento → semEfeito, arquivo intacto (roteamento/config.js:86)', () => {
  const d = novo({ roteamento: { negarN1: false } });
  const antes = fs.readFileSync(arq(d), 'utf8');
  assert.deepEqual(removerSubida(d, 'Explore', { agoraMs: AGORA }), { ok: true, semEfeito: true, versao: versaoConfig(d) });
  assert.equal(fs.readFileSync(arq(d), 'utf8'), antes);
});

test('gravarSubida e removerSubida nunca lançam: opcoes que explode vira erro', () => {
  const d = novo({ roteamento: { subir: { Explore: 'opus' } } });
  const explode = { get agoraMs() { throw new Error('boom'); } };
  assert.deepEqual(gravarSubida(d, 'busca', 'sonnet', explode), { ok: false, motivo: 'erro' });
  assert.deepEqual(removerSubida(d, 'Explore', explode), { ok: false, motivo: 'erro' });
  assert.deepEqual(lerArq(d), { roteamento: { subir: { Explore: 'opus' } } });
});

test('removerSubida e gravarSubida com versão: a versão velha → mudou; a em dia grava', () => {
  const d = novo({ roteamento: { subir: { Explore: 'opus' } } });
  assert.deepEqual(removerSubida(d, 'Explore', { versao: 'velha', agoraMs: AGORA }), { ok: false, motivo: 'mudou' });
  assert.deepEqual(gravarSubida(d, 'busca', 'opus', { versao: 'velha', agoraMs: AGORA }), { ok: false, motivo: 'mudou' });
  assert.equal(removerSubida(d, 'Explore', { versao: versaoConfig(d), agoraMs: AGORA }).ok, true);
});
