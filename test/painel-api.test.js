import './em-portugues.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ARQ_DESLIGADO_USUARIO, desligar } from '../src/aprendizado/ligar.js';

// A API do painel (spec v0.5.3 VS Code §2.2): o que o shim painel.mjs expõe
// à extensão, já com a pasta de dados aplicada. HADOUKEN_HOME temporário.

const homeOriginal = process.env.HADOUKEN_HOME;
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk painel-api ç '));
process.env.HADOUKEN_HOME = home;
after(() => {
  if (homeOriginal === undefined) delete process.env.HADOUKEN_HOME;
  else process.env.HADOUKEN_HOME = homeOriginal;
  fs.rmSync(home, { recursive: true, force: true });
});

const NOMES = [
  'estadoPainel', 'talvezAtualizar', 'lerConfiguracao', 'validar', 'gravarConfiguracao', 'voltarAoPadrao', 'desfazer',
  'talvezConsultarVersao', 'estadoVersao', 'comandoAtualizar', 'ultimoEvento', 'ligarAprendizado', 'desligarAprendizado',
  'resumoRoteamento7d', 'estadoSaude', 'barraSaude', 'mudarModo', 'raizDoPlugin', 'versionadoNoGit',
];

test('painel-api exporta os nomes da spec §2.2, todos funções', async () => {
  const m = await import('../src/uso/painel-api.js');
  for (const n of NOMES) assert.equal(typeof m[n], 'function', n);
});

test('sem argumento, lê e grava na pasta do HADOUKEN_HOME', async () => {
  const m = await import('../src/uso/painel-api.js');
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ barra: { ctx: { amarelo: 60 } } }));
  const lido = await m.lerConfiguracao();
  assert.equal(lido.itens.find((i) => i.id === 'barra.ctx.amarelo').valor, 60);
  assert.equal((await m.validar({ 'barra.ctx.amarelo': 5 })).ok, false);
  const g = await m.gravarConfiguracao({ 'barra.ctx.amarelo': 65 }, { versao: lido.versao });
  assert.equal(g.ok, true);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home, 'config.json'), 'utf8')), { barra: { ctx: { amarelo: 65 } } });
  assert.equal((await m.desfazer(g.desfazer)).ok, true);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(home, 'config.json'), 'utf8')), { barra: { ctx: { amarelo: 60 } } });
  const v = (await m.lerConfiguracao()).versao;
  assert.equal((await m.voltarAoPadrao(['barra.ctx.amarelo'], { versao: v })).ok, true);
  assert.equal(await m.ultimoEvento(), null);
  assert.equal((await m.comandoAtualizar('win32')).shell, 'powershell');
  assert.equal((await m.estadoVersao()).nova, null);
  assert.notEqual(await m.resumoRoteamento7d(), undefined);
});

test('revisão do branch, achado 4: o interruptor do aprendizado mostra o ligado.json', async () => {
  const m = await import('../src/uso/painel-api.js');
  const valor = async () => (await m.lerConfiguracao()).itens.find((i) => i.id === 'aprendizado.ligado').valor;
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ aprendizado: { ligado: true } }));
  assert.equal(await valor(), false);
  fs.mkdirSync(path.join(home, 'otel'), { recursive: true });
  fs.writeFileSync(path.join(home, 'otel', 'ligado.json'), '{}');
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ aprendizado: { ligado: false } }));
  assert.equal(await valor(), true);
  fs.rmSync(path.join(home, 'otel'), { recursive: true, force: true });
});

test('desligar grava o marcador de desligado pelo usuário', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk desligar ç '));
  try {
    const d = desligar({ dir, arquivo: path.join(dir, 'settings.json'), agoraMs: Date.UTC(2026, 9, 20), apagar: 'tudo', parar: () => ({ ok: true, motivo: 'sem-pid' }) });
    assert.equal(d.ok, true);
    assert.equal(ARQ_DESLIGADO_USUARIO, 'aprendizado-desligado-pelo-usuario');
    assert.ok(fs.existsSync(path.join(dir, ARQ_DESLIGADO_USUARIO)));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Task 13 (v0.5.5): mudarModo liga e desliga o leve; estadoSaude mostra; argumento estranho não grava', async () => {
  const m = await import('../src/uso/painel-api.js');
  fs.rmSync(path.join(home, 'config.json'), { force: true });
  assert.deepEqual(await m.mudarModo(true), { ok: true });
  const s = await m.estadoSaude();
  assert.equal(s.leve, true);
  assert.equal(s.acaoLeve, 'desligar');
  assert.equal(typeof s.resumo, 'string');
  assert.equal(await m.barraSaude(), 'leve');
  assert.deepEqual(await m.mudarModo(false), { ok: true });
  assert.equal(await m.barraSaude(), null);
  assert.equal((await m.estadoSaude()).leve, false);
  assert.deepEqual(await m.mudarModo('sim'), { ok: false, motivo: 'invalido' });
  assert.equal((await m.estadoSaude()).leve, false);
});

test('raizDoPlugin: a raiz do repositório, com o install.ps1 e o install.sh (v0.5.9)', async () => {
  const r = await (await import('../src/uso/painel-api.js')).raizDoPlugin();
  assert.equal(fs.existsSync(path.join(r, 'install.ps1')), true);
  assert.equal(fs.existsSync(path.join(r, 'install.sh')), true);
});

// Fatia 8, achado da auditoria: a janela do VS Code grava por esta API e deixa o rastro de afrouxar (spec v0.7.0 §3.5).
const afrouxadas = async () => (await import('../src/guarda/registros.js')).lerEventos(home, Date.now() + 60_000).filter((e) => e.tipo === 'config-afrouxada').map((e) => e.detalhe);
const arquivoAviso = path.join(home, 'config-afrouxada-avisar.json');

test('painel-api: gravar, voltar ao padrão e desfazer que afrouxam gravam o evento vscode:<alvo> e o aviso', async () => {
  const m = await import('../src/uso/painel-api.js');
  fs.rmSync(path.join(home, 'guarda-eventos.json'), { force: true });
  fs.rmSync(arquivoAviso, { force: true });
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ guarda: { teto5h: 80 } }));
  const g = await m.gravarConfiguracao({ 'guarda.ligada': false, 'guarda.teto5h': 99 }, { versao: (await m.lerConfiguracao()).versao });
  assert.deepEqual(g.afrouxou.slice().sort(), ['guarda.ligada', 'guarda.teto5h']);
  assert.deepEqual((await afrouxadas()).sort(), ['vscode:guarda.ligada', 'vscode:guarda.teto5h']);
  assert.deepEqual(JSON.parse(fs.readFileSync(arquivoAviso, 'utf8')).alvos.map((a) => a.alvo).sort(), ['guarda.ligada', 'guarda.teto5h']);
  fs.rmSync(arquivoAviso);
  const antes = (await afrouxadas()).length;
  const p = await m.gravarConfiguracao({ 'guarda.teto5h': 70 }, { versao: (await m.lerConfiguracao()).versao });
  assert.equal(p.ok, true);
  assert.equal((await afrouxadas()).length, antes, 'apertar não registra');
  assert.equal((await m.desfazer(p.desfazer)).ok, true);
  assert.equal((await afrouxadas()).length, antes + 1, 'desfazer um aperto solta');
  assert.ok((await afrouxadas()).includes('vscode:guarda.teto5h'));
  fs.rmSync(arquivoAviso);
  await m.gravarConfiguracao({ 'guarda.teto5h': 50 }, { versao: (await m.lerConfiguracao()).versao });
  const v = (await m.lerConfiguracao()).versao;
  assert.equal((await m.voltarAoPadrao(['guarda.teto5h'], { versao: v })).ok, true);
  assert.equal((await afrouxadas()).at(-1), 'vscode:guarda.teto5h');
});

test('painel-api: a superfície de opcoes vale no lugar de vscode (o CLI do painel passa a da sessão)', async () => {
  const m = await import('../src/uso/painel-api.js');
  fs.rmSync(path.join(home, 'guarda-eventos.json'), { force: true });
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ guarda: { teto5h: 80 } }));
  await m.gravarConfiguracao({ 'guarda.teto5h': 99 }, { versao: (await m.lerConfiguracao()).versao, superficie: 'desktop' });
  assert.deepEqual(await afrouxadas(), ['desktop:guarda.teto5h']);
});

test('painel-api: desligar o aprendizado grava vscode:aprendizado; desligar o que já está desligado não', async () => {
  const m = await import('../src/uso/painel-api.js');
  fs.rmSync(path.join(home, 'guarda-eventos.json'), { force: true });
  fs.mkdirSync(path.join(home, 'otel'), { recursive: true });
  fs.writeFileSync(path.join(home, 'otel', 'ligado.json'), JSON.stringify({ v: 1 }));
  const antes = process.env.HADOUKEN_SETTINGS;
  process.env.HADOUKEN_SETTINGS = path.join(home, 'settings-aprendizado.json');
  try {
    assert.equal((await m.desligarAprendizado()).ok, true);
    assert.deepEqual(await afrouxadas(), ['vscode:aprendizado']);
    await m.desligarAprendizado();
    assert.deepEqual(await afrouxadas(), ['vscode:aprendizado']);
  } finally {
    if (antes === undefined) delete process.env.HADOUKEN_SETTINGS;
    else process.env.HADOUKEN_SETTINGS = antes;
  }
});
