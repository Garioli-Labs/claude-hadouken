import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ITENS } from '../src/config/tabela.js';
import { PALETA } from '../src/agentes/paleta.js';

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

// ---- Tarefa 5.1: CLI completo (ler ampliado, padrao, desfazer, agente, subida-remover, janela, aprendizado, modo) ----

function rodarEnv(dir, comando, dados, extra) {
  const r = spawnSync(process.execPath, [CLI, comando, JSON.stringify(dados ?? {})], { env: { ...process.env, HADOUKEN_HOME: dir, ...extra }, encoding: 'utf8' });
  assert.equal(r.status, 0, `código ${r.status}; stderr: ${r.stderr}`);
  return { saida: JSON.parse(r.stdout.split('\n').filter(Boolean)[0]), bruto: r.stdout };
}
const versaoDe = (d) => rodar(d, 'ler', {}).saida.versao;

test('ler: 10 agentes, janela, aprendizado, modo; ids de ITENS + paleta + janela', () => {
  const d = novo();
  const { saida } = rodar(d, 'ler', {});
  assert.deepEqual(saida.itens.map((i) => i.id), ITENS.map((i) => i.id));
  assert.deepEqual(saida.agentes.map((a) => a.nome), PALETA.map((p) => p.nome));
  const busca = saida.agentes.find((a) => a.nome === 'busca');
  assert.deepEqual(busca, { nome: 'busca', model: 'haiku', effort: 'low', ativo: true, padrao: { model: 'haiku', effort: 'low' }, subida: null });
  assert.deepEqual(saida.subidas, []);
  assert.deepEqual(saida.janela, { texto: null, aviso: null });
  assert.deepEqual(saida.aprendizado, { ligado: false });
  assert.deepEqual(saida.modo, { leve: false, ateMs: null });
});

test('ler: agentes com override e desligado; janela descrita; modo leve lido', () => {
  const d = novo({ agentes: { revisor: { model: 'opus', effort: 'high' }, busca: { ativo: false } }, janela: { dias: ['seg', 'ter', 'qua', 'qui', 'sex'], inicio: '09:00', fim: '21:00' } });
  fs.writeFileSync(path.join(d, 'saude-modo.json'), JSON.stringify({ v: 1, leve: true, ateMs: Date.now() + 3_600_000 }));
  const { saida } = rodar(d, 'ler', {});
  const revisor = saida.agentes.find((a) => a.nome === 'revisor');
  assert.equal(revisor.model, 'opus');
  assert.deepEqual(revisor.padrao, { model: 'sonnet', effort: 'high' });
  assert.equal(saida.agentes.find((a) => a.nome === 'busca').ativo, false);
  assert.equal(saida.janela.texto, 'seg–sex 09:00–21:00');
  assert.equal(saida.modo.leve, true);
  assert.ok(Number.isFinite(saida.modo.ateMs));
});

test('ler: subidas lista a subida de Explore (fora da paleta) e a de busca; a linha de busca traz subida', () => {
  const d = novo({ roteamento: { subir: { Explore: 'opus', busca: 'sonnet' } } });
  const { saida } = rodar(d, 'ler', {});
  assert.deepEqual(saida.subidas, [{ agente: 'Explore', familia: 'opus' }, { agente: 'busca', familia: 'sonnet' }]);
  assert.equal(saida.agentes.find((a) => a.nome === 'busca').subida, 'sonnet');
  assert.equal(saida.agentes.find((a) => a.nome === 'varredor').subida, null);
});

test('T5: inteiro com aperto do aprendizado — gravar maior devolve afrouxou com o id (fixture real)', () => {
  const d = novo({ guarda: { teto7d: 85 } });
  fs.mkdirSync(path.join(d, 'otel'), { recursive: true });
  fs.writeFileSync(path.join(d, 'otel', 'ligado.json'), JSON.stringify({ v: 1 }));
  fs.writeFileSync(path.join(d, 'ajustes.json'), JSON.stringify({ v: 1, vigentes: { 'guarda.teto7d': 75 } }));
  const lido = rodar(d, 'ler', {}).saida;
  assert.equal(lido.itens.find((i) => i.id === 'guarda.teto7d').aperto, 75);
  const { saida } = rodar(d, 'gravar', { mudancas: { 'guarda.teto7d': 95 }, versao: lido.versao });
  assert.equal(saida.ok, true);
  assert.deepEqual(saida.afrouxou, ['guarda.teto7d']);
  assert.equal(lerArq(d).guarda.teto7d, 95);
});

test('padrao sem ids volta todos os itens menos aprendizado.ligado e devolve desfazer', () => {
  const d = novo({ guarda: { teto5h: 80 }, barra: { mostrar: { sessao: true } }, agentes: { busca: { model: 'opus' } } });
  const { saida } = rodar(d, 'padrao', { versao: versaoDe(d) });
  assert.equal(saida.ok, true);
  assert.ok(saida.desfazer && typeof saida.desfazer.ate === 'number');
  const itens = rodar(d, 'ler', {}).saida.itens;
  // aprendizado.ligado vem do ligado.json (ausente: false) e não é gravável
  assert.ok(itens.filter((i) => i.id !== 'aprendizado.ligado').every((i) => i.valor === i.padrao));
  // agentes não são item de ITENS: ficam como estavam
  assert.deepEqual(lerArq(d).agentes, { busca: { model: 'opus' } });
  assert.ok(!('aprendizado' in lerArq(d)));
});

test('padrao com ids volta só os pedidos; todos já no padrão → semEfeito sem backup (T18)', () => {
  const d = novo({ guarda: { teto5h: 80, teto7d: 85 } });
  const velho = new Date(Date.UTC(2026, 0, 1));
  const { saida } = rodar(d, 'padrao', { ids: ['guarda.teto5h'], versao: versaoDe(d) });
  assert.equal(saida.ok, true);
  assert.equal(lerArq(d).guarda.teto7d, 85);
  assert.ok(!Object.hasOwn(lerArq(d).guarda ?? {}, 'teto5h'));
  fs.utimesSync(arquivo(d), velho, velho);
  const bak = backups(d).length;
  const v = versaoDe(d);
  const igual = rodar(d, 'padrao', { ids: ['guarda.teto5h'], versao: v });
  assert.deepEqual(igual.saida, { ok: true, semEfeito: true, versao: v });
  assert.equal(fs.statSync(arquivo(d)).mtimeMs, velho.getTime());
  assert.equal(backups(d).length, bak);
});

test('padrao: id inválido, aprendizado.ligado, ids vazio ou versão velha', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const v = versaoDe(d);
  for (const ids of [['nao.existe'], ['aprendizado.ligado'], ['__proto__'], 'guarda.teto5h', []]) {
    assert.deepEqual(rodar(d, 'padrao', { ids, versao: v }).saida, { ok: false, motivo: 'invalido' });
  }
  assert.deepEqual(rodar(d, 'padrao', { versao: '0000000000000000' }).saida, { ok: false, motivo: 'mudou' });
  assert.equal(lerArq(d).guarda.teto5h, 80);
});

test('desfazer com token válido volta o valor; token vencido → mudou', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const g = rodar(d, 'gravar', { mudancas: { 'guarda.teto5h': 95 }, versao: versaoDe(d) }).saida;
  assert.equal(g.ok, true);
  const vencido = { ...g.desfazer, ate: Date.now() - 1000 };
  assert.deepEqual(rodar(d, 'desfazer', { token: vencido }).saida, { ok: false, motivo: 'mudou' });
  assert.equal(lerArq(d).guarda.teto5h, 95);
  const r = rodar(d, 'desfazer', { token: g.desfazer }).saida;
  assert.equal(r.ok, true);
  assert.equal(lerArq(d).guarda.teto5h, 80);
  assert.equal(r.versao, versaoDe(d));
});

test('desfazer: arquivo mudou por fora → mudou; token que não é objeto → invalido', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const g = rodar(d, 'gravar', { mudancas: { 'guarda.teto5h': 95 }, versao: versaoDe(d) }).saida;
  fs.writeFileSync(arquivo(d), JSON.stringify({ guarda: { teto5h: 95, teto7d: 70 } }));
  assert.deepEqual(rodar(d, 'desfazer', { token: g.desfazer }).saida, { ok: false, motivo: 'mudou' });
  assert.deepEqual(rodar(d, 'desfazer', { token: 'SEGREDO50' }).saida, { ok: false, motivo: 'invalido' });
  assert.deepEqual(rodar(d, 'desfazer', {}).saida, { ok: false, motivo: 'invalido' });
});

test('agente: opus em agente desligado religa (R-P3)', () => {
  const d = novo({ agentes: { busca: { ativo: false } } });
  const { saida } = rodar(d, 'agente', { nome: 'busca', escolha: { model: 'opus' }, versao: versaoDe(d) });
  assert.equal(saida.ok, true);
  assert.deepEqual(lerArq(d).agentes, { busca: { model: 'opus' } });
});

test('agente: off, padrao remove a entrada, model troca e mantém ativo', () => {
  const d = novo({ agentes: { revisor: { model: 'opus', effort: 'high' } } });
  assert.equal(rodar(d, 'agente', { nome: 'revisor', escolha: { model: 'off' }, versao: versaoDe(d) }).saida.ok, true);
  assert.deepEqual(lerArq(d).agentes, { revisor: { model: 'opus', effort: 'high', ativo: false } });
  assert.equal(rodar(d, 'agente', { nome: 'revisor', escolha: { model: 'padrao' }, versao: versaoDe(d) }).saida.ok, true);
  assert.ok(!('agentes' in lerArq(d)));
  const sem = rodar(d, 'agente', { nome: 'revisor', escolha: { model: 'padrao' }, versao: versaoDe(d) }).saida;
  assert.equal(sem.semEfeito, true);
});

test('agente: effort sem model usa o modelo efetivo (padrão da paleta ou o gravado)', () => {
  const d = novo();
  rodar(d, 'agente', { nome: 'revisor', escolha: { effort: 'max' }, versao: versaoDe(d) });
  assert.deepEqual(lerArq(d).agentes, { revisor: { model: 'sonnet', effort: 'max' } });
  rodar(d, 'agente', { nome: 'revisor', escolha: { model: 'opus' }, versao: versaoDe(d) });
  rodar(d, 'agente', { nome: 'revisor', escolha: { effort: 'low' }, versao: versaoDe(d) });
  assert.deepEqual(lerArq(d).agentes, { revisor: { model: 'opus', effort: 'low' } });
});

test('agente: nome fora da paleta, escolha inválida e versão velha; nada ecoa', () => {
  const d = novo();
  const v = versaoDe(d);
  for (const dados of [
    { nome: 'SEGREDO60', escolha: { model: 'opus' }, versao: v },
    { nome: '__proto__', escolha: { model: 'opus' }, versao: v },
    { nome: 'busca', escolha: { model: 'SEGREDO61' }, versao: v },
    { nome: 'busca', escolha: { effort: 'SEGREDO62' }, versao: v },
    { nome: 'busca', escolha: { model: 'opus', effort: 'low' }, versao: v },
    { nome: 'busca', escolha: 'opus', versao: v },
    { nome: 'busca', escolha: { model: 'opus' } },
  ]) {
    const r = rodar(d, 'agente', dados);
    assert.deepEqual(r.saida, { ok: false, motivo: 'invalido' });
    assert.ok(!/SEGREDO6/.test(r.bruto));
  }
  assert.equal(fs.existsSync(arquivo(d)), false);
  assert.deepEqual(rodar(d, 'agente', { nome: 'busca', escolha: { model: 'opus' }, versao: '0000000000000000' }).saida, { ok: false, motivo: 'mudou' });
});

test('subida-remover: tira a subida de Explore; inexistente → semEfeito sem backup (T18)', () => {
  const d = novo({ roteamento: { subir: { Explore: 'opus', busca: 'sonnet' } } });
  const r = rodar(d, 'subida-remover', { agente: 'Explore', versao: versaoDe(d) }).saida;
  assert.equal(r.ok, true);
  assert.deepEqual(lerArq(d).roteamento.subir, { busca: 'sonnet' });
  const velho = new Date(Date.UTC(2026, 0, 1));
  fs.utimesSync(arquivo(d), velho, velho);
  const v = versaoDe(d);
  assert.deepEqual(rodar(d, 'subida-remover', { agente: 'Explore', versao: v }).saida, { ok: true, semEfeito: true, versao: v });
  assert.equal(fs.statSync(arquivo(d)).mtimeMs, velho.getTime());
  assert.deepEqual(backups(d), []);
});

test('subida-remover: nome inválido (proto, vazio, tipo) → invalido; versão velha → mudou', () => {
  const d = novo({ roteamento: { subir: { Explore: 'opus' } } });
  const v = versaoDe(d);
  for (const agente of ['__proto__', '', 7, 'com espaço SEGREDO70']) {
    const r = rodar(d, 'subida-remover', { agente, versao: v });
    assert.deepEqual(r.saida, { ok: false, motivo: 'invalido' });
    assert.ok(!r.bruto.includes('SEGREDO70'));
  }
  assert.deepEqual(rodar(d, 'subida-remover', { agente: 'Explore', versao: '0000000000000000' }).saida, { ok: false, motivo: 'mudou' });
});

test("janela: 'seg-sex 9-21' grava; 'xpto' → invalido sem eco; 'off' remove", () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const r = rodar(d, 'janela', { texto: 'seg-sex 9-21', versao: versaoDe(d) }).saida;
  assert.equal(r.ok, true);
  assert.equal(rodar(d, 'ler', {}).saida.janela.texto, 'seg–sex 09:00–21:00');
  const ruim = rodar(d, 'janela', { texto: 'xpto SEGREDO80', versao: versaoDe(d) });
  assert.deepEqual(ruim.saida, { ok: false, motivo: 'invalido' });
  assert.ok(!ruim.bruto.includes('SEGREDO80'));
  assert.equal(rodar(d, 'janela', { texto: 'OFF', versao: versaoDe(d) }).saida.ok, true);
  assert.ok(!('janela' in lerArq(d)));
  assert.equal(lerArq(d).guarda.teto5h, 80);
  assert.equal(rodar(d, 'janela', { texto: 'off', versao: versaoDe(d) }).saida.semEfeito, true);
});

test('janela: sem texto → invalido; versão velha → mudou', () => {
  const d = novo();
  assert.deepEqual(rodar(d, 'janela', { versao: versaoDe(d) }).saida, { ok: false, motivo: 'invalido' });
  assert.deepEqual(rodar(d, 'janela', { texto: 'seg-sex 9-21', versao: '0000000000000000' }).saida, { ok: false, motivo: 'mudou' });
});

test('aprendizado com HADOUKEN_SETTINGS inválido → ok false com o motivo, ligado.json ausente (T11)', () => {
  const d = novo();
  for (const ligar of [true, false]) {
    const { saida, bruto } = rodarEnv(d, 'aprendizado', { ligar }, { HADOUKEN_SETTINGS: 'relativo/settings.json' });
    assert.equal(saida.ok, false);
    assert.equal(saida.motivo, 'hadouken-settings-invalido');
    assert.ok(!bruto.includes('relativo'));
  }
  assert.equal(fs.existsSync(path.join(d, 'otel', 'ligado.json')), false);
  assert.deepEqual(rodar(d, 'aprendizado', { ligar: 'sim' }).saida, { ok: false, motivo: 'invalido' });
});

test('modo leve true → ok e ateMs ≈ agora + 4 h; false desliga', () => {
  const d = novo();
  const antes = Date.now();
  const { saida } = rodar(d, 'modo', { leve: true });
  assert.equal(saida.ok, true);
  assert.ok(Math.abs(saida.ateMs - (antes + 4 * 3_600_000)) < 60_000);
  assert.equal(rodar(d, 'ler', {}).saida.modo.leve, true);
  assert.equal(rodar(d, 'modo', { leve: false }).saida.ok, true);
  assert.deepEqual(rodar(d, 'ler', {}).saida.modo, { leve: false, ateMs: null });
  assert.deepEqual(rodar(d, 'modo', { leve: 1 }).saida, { ok: false, motivo: 'invalido' });
});

// ---- Fatia 5, revisão: desfazer vazio, registro que ficou, agente sem efeito, subir hostil ----

test('desfazer: token com antes vazio, antes com aprendizado.ligado ou id fora de ITEM → invalido, nada gravado', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const v = versaoDe(d);
  const ate = Date.now() + 600_000;
  for (const antes of [{}, { 'aprendizado.ligado': true }, { 'nao.existe': 1 }]) {
    const r = rodar(d, 'desfazer', { token: { antes, versaoDepois: v, ate } });
    assert.deepEqual(r.saida, { ok: false, motivo: 'invalido' });
  }
  assert.equal(versaoDe(d), v);
  assert.deepEqual(backups(d), []);
  assert.equal(lerArq(d).guarda.teto5h, 80);
});

test('aprendizado desligar com o ligado.json que não saiu → motivo registro', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
  const d = novo();
  const otel = path.join(d, 'otel');
  // ligado.json ilegível (o settings.json não é tocado) numa pasta sem permissão de escrita: o unlink falha.
  fs.mkdirSync(otel, { recursive: true });
  fs.writeFileSync(path.join(otel, 'ligado.json'), '{}');
  fs.chmodSync(otel, 0o555);
  try {
    const r = rodarEnv(d, 'aprendizado', { ligar: false }, { HADOUKEN_SETTINGS: path.join(d, 'settings.json') });
    assert.deepEqual(r.saida, { ok: false, motivo: 'registro' });
  } finally {
    fs.chmodSync(otel, 0o755);
  }
});

test('agente: modelo ou effort que já valem → semEfeito sem gravar entrada redundante (R-P4)', () => {
  const d = novo();
  const v = versaoDe(d);
  // revisor: padrão sonnet high. Escolher sonnet ou high não muda nada.
  for (const escolha of [{ model: 'sonnet' }, { effort: 'high' }]) {
    assert.deepEqual(rodar(d, 'agente', { nome: 'revisor', escolha, versao: v }).saida, { ok: true, semEfeito: true, versao: v });
    assert.equal(fs.existsSync(arquivo(d)), false);
  }
  // entrada explícita igual ao que vale: também sem escrever
  fs.writeFileSync(arquivo(d), JSON.stringify({ agentes: { revisor: { model: 'opus', effort: 'low' } } }));
  const velho = new Date(Date.UTC(2026, 0, 1));
  fs.utimesSync(arquivo(d), velho, velho);
  const v2 = versaoDe(d);
  assert.deepEqual(rodar(d, 'agente', { nome: 'revisor', escolha: { effort: 'low' }, versao: v2 }).saida, { ok: true, semEfeito: true, versao: v2 });
  assert.equal(fs.statSync(arquivo(d)).mtimeMs, velho.getTime());
  // versão velha continua 'mudou', mesmo com valor igual
  assert.deepEqual(rodar(d, 'agente', { nome: 'revisor', escolha: { effort: 'low' }, versao: '0000000000000000' }).saida, { ok: false, motivo: 'mudou' });
  // agente desligado: escolher o mesmo modelo religa, então grava
  fs.writeFileSync(arquivo(d), JSON.stringify({ agentes: { busca: { ativo: false } } }));
  const religa = rodar(d, 'agente', { nome: 'busca', escolha: { model: 'haiku' }, versao: versaoDe(d) }).saida;
  assert.equal(religa.ok, true);
  assert.equal(religa.semEfeito, undefined);
  assert.notEqual(lerArq(d).agentes.busca.ativo, false);
});

test('ler: subir hostil no config.json (__proto__, nome com /) não quebra e não lista o hostil', () => {
  const d = novo();
  fs.writeFileSync(arquivo(d), '{"roteamento":{"subir":{"__proto__":"opus","a/b":"opus","../x":"sonnet","Explore":"opus"}}}');
  const { saida, bruto } = rodar(d, 'ler', {});
  assert.equal(saida.ok, true);
  assert.deepEqual(saida.subidas, [{ agente: 'Explore', familia: 'opus' }]);
  assert.ok(saida.agentes.every((a) => a.subida === null));
  assert.ok(!bruto.includes('a/b') && !bruto.includes('../x'));
});
