import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

// O núcleo das telas (v1.1.0) sem o `vscode`: é assim que o Orca o carrega.
// O comportamento dentro do VS Code continua nos testes da extensão.

const requireDaqui = createRequire(import.meta.url);
const ARQ = requireDaqui.resolve('../vscode/nucleo.cjs');
const n = requireDaqui(ARQ);

test('núcleo: só pede módulos node:', () => {
  const pedidos = [...fs.readFileSync(ARQ, 'utf8').matchAll(/require\(\s*['"]([^'"]+)/g)].map((m) => m[1]);
  assert.ok(pedidos.length > 0);
  assert.deepEqual(pedidos.filter((p) => !p.startsWith('node:')), []);
});

test('núcleo: mensagem fora da forma vira null; a boa sai só com os campos previstos', () => {
  const versao = '0123456789abcdef';
  for (const ruim of [
    null, 'pronto', [], { tipo: 'apagarTudo' }, { tipo: 'salvar' }, { tipo: 'salvar', mudancas: {}, versao },
    { tipo: 'salvar', mudancas: { 'a;b': 1 }, versao }, { tipo: 'salvar', mudancas: { a: 'Com Espaço' }, versao },
    { tipo: 'salvar', mudancas: { a: 1.5 }, versao }, { tipo: 'salvar', mudancas: { a: 1 }, versao: '../x' },
    { tipo: 'voltarPadrao', ids: [], versao }, { tipo: 'voltarPadrao', ids: [1], versao },
  ]) assert.equal(n.mensagemValida(ruim), null, JSON.stringify(ruim));
  assert.deepEqual(n.mensagemValida({ tipo: 'pronto', sobra: 1 }), { tipo: 'pronto' });
  assert.deepEqual(n.mensagemValida({ tipo: 'salvar', mudancas: { 'a.b': true }, versao, sobra: 1 }), { tipo: 'salvar', mudancas: { 'a.b': true }, versao });
});

test('núcleo: desfazer vale uma vez, e só depois de salvar', async () => {
  const postadas = [];
  const m = {
    lerConfiguracao: () => ({ itens: [{ id: 'a.b' }] }),
    gravarConfiguracao: () => ({ ok: true, desfazer: 'recibo' }),
    desfazer: (t) => ({ ok: t === 'recibo' }),
  };
  const { gravar, desfazer } = n.criarGravador({ postar: (x) => postadas.push(x), enviarEstado: async () => postadas.push({ tipo: 'estado' }), itemDesconhecido: () => 'desconhecido' });
  assert.equal(await desfazer(m), false);
  await gravar(m, 'gravarConfiguracao', { 'a.b': 1 }, 'ausente');
  assert.equal(await desfazer(m), true);
  assert.equal(await desfazer(m), false);
  await gravar(m, 'gravarConfiguracao', { 'c.d': 1 }, 'ausente');
  assert.deepEqual(postadas.map((p) => p.motivo ?? p.tipo), ['mudou', 'salvo', 'estado', 'mudou', 'invalido']);
});

test('núcleo: o carregador troca de módulo quando o plugin atualiza', async (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk núcleo ç '));
  const antes = process.env.HADOUKEN_HOME;
  process.env.HADOUKEN_HOME = home;
  t.after(() => {
    if (antes === undefined) delete process.env.HADOUKEN_HOME;
    else process.env.HADOUKEN_HOME = antes;
    fs.rmSync(home, { recursive: true, force: true });
  });
  fs.mkdirSync(path.join(home, 'bin'));
  const gravar = (v) => fs.writeFileSync(path.join(home, 'bin', 'painel.mjs'), `export const v = '${v}'; export const estadoPainel = () => ({}); export const talvezAtualizar = async () => ({});`);
  const c = n.criarCarregador();
  assert.equal(await c.carregar(false), null);
  gravar('velha');
  assert.equal(await c.carregar(false), null, 'depois de falhar, espera');
  assert.equal((await c.carregar(true)).v, 'velha');
  gravar('nova');
  assert.equal((await c.carregar(false)).v, 'velha');
  c.trocarSeShimMudou();
  assert.equal((await c.carregar(false)).v, 'nova');
});
