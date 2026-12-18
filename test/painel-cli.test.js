import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ITENS } from '../src/config/tabela.js';

// CLI do painel do /hadouken:config (spec v0.7.0 §4.1; plano, Tarefa 4.3): um
// comando por chamada, JSON no argumento, uma linha JSON no stdout, sai
// sempre com 0. Pastas temporárias com HADOUKEN_HOME; nada toca ~/.claude.

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'painel-cli.js');
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

function novo(config) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk painel-cli ç '));
  dirs.push(d);
  if (config !== undefined) fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify(config));
  return d;
}
function rodar(dir, comando, dados) {
  const arg = typeof dados === 'string' ? dados : JSON.stringify(dados ?? {});
  const r = spawnSync(process.execPath, [CLI, comando, arg], { env: { ...process.env, HADOUKEN_HOME: dir }, encoding: 'utf8' });
  assert.equal(r.status, 0, `código ${r.status}; stderr: ${r.stderr}`);
  const linhas = r.stdout.split('\n').filter(Boolean);
  assert.equal(linhas.length, 1, `stdout: ${r.stdout}`);
  return { saida: JSON.parse(linhas[0]), bruto: r.stdout };
}
const arquivo = (d) => path.join(d, 'config.json');
const lerArq = (d) => JSON.parse(fs.readFileSync(arquivo(d), 'utf8'));
const backups = (d) => fs.readdirSync(d).filter((n) => n.startsWith('config.json.bak-'));

test('ler sem config.json: ids iguais aos de ITENS e versao ausente', () => {
  const d = novo();
  const { saida } = rodar(d, 'ler', {});
  assert.equal(saida.ok, true);
  assert.equal(saida.versao, 'ausente');
  assert.deepEqual(saida.itens.map((i) => i.id), ITENS.map((i) => i.id));
  assert.deepEqual(saida.avisos, []);
  const sessao = saida.itens.find((i) => i.id === 'barra.mostrar.sessao');
  assert.deepEqual(Object.keys(sessao).sort(), ['aperto', 'grupo', 'id', 'max', 'min', 'padrao', 'rotulo', 'tipo', 'unidade', 'valor']);
  assert.equal(sessao.valor, false);
});

test('ler: aprendizado.ligado vem do ligado.json, não do config.json', () => {
  const d = novo({ aprendizado: { ligado: false } });
  const valor = () => rodar(d, 'ler', {}).saida.itens.find((i) => i.id === 'aprendizado.ligado').valor;
  assert.equal(valor(), false);
  fs.mkdirSync(path.join(d, 'otel'), { recursive: true });
  fs.writeFileSync(path.join(d, 'otel', 'ligado.json'), JSON.stringify({ v: 1 }));
  assert.equal(valor(), true);
});

test('gravar barra.mostrar.sessao true grava e devolve versao nova e desfazer', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const { versao } = rodar(d, 'ler', {}).saida;
  const { saida } = rodar(d, 'gravar', { mudancas: { 'barra.mostrar.sessao': true }, versao });
  assert.equal(saida.ok, true);
  assert.notEqual(saida.versao, versao);
  assert.equal(saida.versao, rodar(d, 'ler', {}).saida.versao);
  assert.equal(saida.desfazer.antes['barra.mostrar.sessao'], null);
  assert.deepEqual(saida.afrouxou, []);
  assert.deepEqual(lerArq(d), { guarda: { teto5h: 80 }, barra: { mostrar: { sessao: true } } });
});

test('T4: gravar com versao velha devolve mudou e não toca o arquivo', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const antes = fs.readFileSync(arquivo(d), 'utf8');
  const { saida } = rodar(d, 'gravar', { mudancas: { 'barra.mostrar.sessao': true }, versao: '0000000000000000' });
  assert.deepEqual(saida, { ok: false, motivo: 'mudou' });
  assert.equal(fs.readFileSync(arquivo(d), 'utf8'), antes);
});

test('T18: gravar valor igual ao lido devolve semEfeito, sem gravar nem girar backup', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const velho = new Date(Date.UTC(2026, 0, 1));
  fs.utimesSync(arquivo(d), velho, velho);
  const { versao } = rodar(d, 'ler', {}).saida;
  const { saida } = rodar(d, 'gravar', { mudancas: { 'guarda.teto5h': 80 }, versao });
  assert.deepEqual(saida, { ok: true, semEfeito: true, versao });
  assert.equal(fs.statSync(arquivo(d)).mtimeMs, velho.getTime());
  assert.deepEqual(backups(d), []);
});

test('T7: inteiro fora da faixa devolve invalido com erros e nada gravado', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const antes = fs.readFileSync(arquivo(d), 'utf8');
  const { versao } = rodar(d, 'ler', {}).saida;
  const { saida } = rodar(d, 'gravar', { mudancas: { 'guarda.teto5h': 5 }, versao });
  assert.equal(saida.ok, false);
  assert.equal(saida.motivo, 'invalido');
  assert.ok(Array.isArray(saida.erros) && saida.erros.length === 1 && typeof saida.erros[0].texto === 'string');
  assert.equal(fs.readFileSync(arquivo(d), 'utf8'), antes);
});

test('T15: gravar aprendizado.ligado devolve invalido', () => {
  const d = novo();
  const { saida } = rodar(d, 'gravar', { mudancas: { 'aprendizado.ligado': false }, versao: 'ausente' });
  assert.deepEqual(saida, { ok: false, motivo: 'invalido' });
  assert.equal(fs.existsSync(arquivo(d)), false);
});

for (const chave of ['__proto__', 'constructor']) {
  test(`gravar com chave ${chave} em mudancas devolve invalido, sem gravar nem girar backup`, () => {
    const d = novo({ guarda: { teto5h: 80 } });
    const velho = new Date(Date.UTC(2026, 0, 1));
    fs.utimesSync(arquivo(d), velho, velho);
    const { versao } = rodar(d, 'ler', {}).saida;
    // texto cru: JSON.parse cria __proto__ como chave própria.
    const { saida } = rodar(d, 'gravar', `{"mudancas":{"${chave}":true},"versao":"${versao}"}`);
    assert.equal(saida.ok, false);
    assert.equal(saida.motivo, 'invalido');
    assert.equal(fs.statSync(arquivo(d)).mtimeMs, velho.getTime());
    assert.deepEqual(backups(d), []);
  });
}

test('valor igual com versao velha devolve mudou, não semEfeito', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const { saida } = rodar(d, 'gravar', { mudancas: { 'guarda.teto5h': 80 }, versao: '0000000000000000' });
  assert.deepEqual(saida, { ok: false, motivo: 'mudou' });
});

test('comando desconhecido e JSON quebrado: invalido, código 0, stdout sem o texto enviado', () => {
  const d = novo();
  const desconhecido = rodar(d, 'apagar-tudo-SEGREDO42', {});
  assert.deepEqual(desconhecido.saida, { ok: false, motivo: 'invalido' });
  assert.ok(!desconhecido.bruto.includes('SEGREDO42'));
  const quebrado = rodar(d, 'gravar', '{"mudancas": SEGREDO43');
  assert.deepEqual(quebrado.saida, { ok: false, motivo: 'invalido' });
  assert.ok(!quebrado.bruto.includes('SEGREDO43'));
  const tipoErrado = rodar(d, 'gravar', { mudancas: 'SEGREDO44', versao: 7 });
  assert.deepEqual(tipoErrado.saida, { ok: false, motivo: 'invalido' });
  assert.ok(!tipoErrado.bruto.includes('SEGREDO44'));
});
