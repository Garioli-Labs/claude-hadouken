import './em-portugues.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ITENS } from '../src/config/tabela.js';
import { PALETA } from '../src/agentes/paleta.js';
import { lerEventos } from '../src/guarda/registros.js';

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
// Os comandos que gravam recebem `superficie` (Fatia 6, R-P7); sem a chave o
// helper manda 'terminal'. Texto cru (string) segue como veio.
const GRAVAM = new Set(['gravar', 'padrao', 'desfazer', 'agente', 'subida-remover', 'janela', 'aprendizado', 'modo', 'digitado']);
const comSuperficie = (comando, dados) => (GRAVAM.has(comando) && dados !== null && typeof dados === 'object' && !('superficie' in dados) ? { ...dados, superficie: 'terminal' } : dados);
function rodar(dir, comando, dados) {
  const arg = typeof dados === 'string' ? dados : JSON.stringify(comSuperficie(comando, dados) ?? {});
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
  assert.deepEqual(Object.keys(sessao).sort(), ['aperto', 'grupo', 'id', 'max', 'min', 'opcoes', 'padrao', 'rotulo', 'tipo', 'unidade', 'valor']);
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
  const r = spawnSync(process.execPath, [CLI, comando, JSON.stringify(comSuperficie(comando, dados) ?? {})], { env: { ...process.env, HADOUKEN_HOME: dir, ...extra }, encoding: 'utf8' });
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
  assert.deepEqual(busca, { nome: 'busca', model: 'haiku', effort: 'low', ativo: true, padrao: { model: 'haiku', effort: 'low' }, subida: null, subidaChave: null });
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

test('subida do aprendizado (chave hadouken:<nome>): a linha do agente mostra a subida e remover pela chave da linha remove (auditoria v0.7.0, achado 4)', () => {
  const d = novo({ roteamento: { subir: { 'hadouken:mecanico': 'sonnet' } } });
  const { saida } = rodar(d, 'ler', {});
  assert.deepEqual(saida.subidas, [{ agente: 'hadouken:mecanico', familia: 'sonnet' }]);
  const linha = saida.agentes.find((a) => a.nome === 'mecanico');
  assert.equal(linha.subida, 'sonnet');
  assert.equal(linha.subidaChave, 'hadouken:mecanico');
  assert.equal(saida.agentes.find((a) => a.nome === 'busca').subidaChave, null);
  const r = rodar(d, 'subida-remover', { agente: linha.subidaChave, versao: saida.versao }).saida;
  assert.equal(r.ok, true);
  assert.notEqual(r.semEfeito, true);
  assert.equal(lerArq(d).roteamento, undefined);
});

test('subida: chave curta e hadouken:<nome> no arquivo; a linha mostra a do aprendizado, a chave curta segue lida', () => {
  const d = novo({ roteamento: { subir: { busca: 'sonnet', 'hadouken:varredor': 'opus', 'hadouken:revisor': 'opus', revisor: 'haiku' } } });
  const { agentes } = rodar(d, 'ler', {}).saida;
  const por = (n) => agentes.find((a) => a.nome === n);
  assert.deepEqual([por('busca').subida, por('busca').subidaChave], ['sonnet', 'busca']);
  assert.deepEqual([por('varredor').subida, por('varredor').subidaChave], ['opus', 'hadouken:varredor']);
  assert.deepEqual([por('revisor').subida, por('revisor').subidaChave], ['opus', 'hadouken:revisor']);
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

test('agente: religar desligado em mobile recusa por superficie; no terminal grava (auditoria v0.7.0, achado 2)', () => {
  const d = novo({ agentes: { auditor: { ativo: false } } });
  const antes = fs.readFileSync(arquivo(d), 'utf8');
  for (const escolha of [{ model: 'padrao' }, { model: 'fable' }]) {
    assert.deepEqual(rodar(d, 'agente', { nome: 'auditor', escolha, versao: versaoDe(d), superficie: 'mobile' }).saida, { ok: false, motivo: 'superficie' }, JSON.stringify(escolha));
  }
  assert.equal(fs.readFileSync(arquivo(d), 'utf8'), antes);
  assert.equal(rodar(d, 'agente', { nome: 'auditor', escolha: { model: 'padrao' }, versao: versaoDe(d), superficie: 'terminal' }).saida.ok, true);
  assert.ok(!('agentes' in lerArq(d)));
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
  // agente desligado: escolher o mesmo modelo religa; o resultado é o padrão, então a entrada sai (e2e F5 b)
  fs.writeFileSync(arquivo(d), JSON.stringify({ agentes: { busca: { ativo: false } } }));
  const religa = rodar(d, 'agente', { nome: 'busca', escolha: { model: 'haiku' }, versao: versaoDe(d) }).saida;
  assert.equal(religa.ok, true);
  assert.equal(religa.semEfeito, undefined);
  assert.equal(lerArq(d).agentes, undefined);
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

// ---- Fatia 6, Tarefa 6.2: portão de afrouxar por superfície (R-P7, A6) ----

const SUPERFICIE = { ok: false, motivo: 'superficie' };
const ate = () => Date.now() + 600_000;

test('portão: superfície ausente em todo comando que grava → invalido, nada gravado', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const v = versaoDe(d);
  const antes = fs.readFileSync(arquivo(d), 'utf8');
  const textos = {
    gravar: { mudancas: { 'guarda.teto5h': 70 }, versao: v },
    padrao: { versao: v },
    desfazer: { token: { antes: { 'guarda.teto5h': 90 }, versaoDepois: v, ate: ate() } },
    agente: { nome: 'busca', escolha: { model: 'haiku' }, versao: v },
    'subida-remover': { agente: 'Explore', versao: v },
    janela: { texto: 'off', versao: v },
    aprendizado: { ligar: false },
    modo: { leve: false },
    digitado: { comando: 'limites', args: 'guarda.teto5h 70' },
  };
  for (const [comando, dados] of Object.entries(textos)) {
    assert.deepEqual(rodar(d, comando, JSON.stringify(dados)).saida, { ok: false, motivo: 'invalido' }, comando);
  }
  assert.equal(fs.readFileSync(arquivo(d), 'utf8'), antes);
  assert.deepEqual(backups(d), []);
});

test('portão em mobile: afrouxar recusa (superficie), apertar e o que só aperta gravam', () => {
  const d = novo({ guarda: { teto5h: 80, perguntar: false }, roteamento: { negarN1: true, subir: { Explore: 'opus' } } });
  const mobile =(comando, dados) => rodar(d, comando, { ...dados, superficie: 'mobile' }).saida;
  const v = () => versaoDe(d);
  const antes = fs.readFileSync(arquivo(d), 'utf8');
  assert.deepEqual(mobile('gravar', { mudancas: { 'guarda.teto5h': 95 }, versao: v() }), SUPERFICIE);
  assert.deepEqual(mobile('gravar', { mudancas: { 'roteamento.negarN1': false }, versao: v() }), SUPERFICIE);
  assert.deepEqual(mobile('gravar', { mudancas: { 'guarda.perguntar': true }, versao: v() }), SUPERFICIE);
  assert.deepEqual(mobile('padrao', { ids: ['guarda.teto5h'], versao: v() }), SUPERFICIE);
  assert.deepEqual(mobile('padrao', { versao: v() }), SUPERFICIE);
  assert.deepEqual(mobile('agente', { nome: 'busca', escolha: { model: 'opus' }, versao: v() }), SUPERFICIE);
  assert.deepEqual(mobile('agente', { nome: 'varredor', escolha: { effort: 'max' }, versao: v() }), SUPERFICIE);
  assert.deepEqual(mobile('janela', { texto: 'seg-sex 9-21', versao: v() }), SUPERFICIE);
  assert.deepEqual(mobile('aprendizado', { ligar: true }), SUPERFICIE);
  assert.deepEqual(mobile('aprendizado', { ligar: false }), SUPERFICIE);
  assert.equal(fs.readFileSync(arquivo(d), 'utf8'), antes);
  assert.equal(fs.existsSync(path.join(d, 'otel', 'ligado.json')), false);
  assert.deepEqual(backups(d), []);
  // aperta: grava
  assert.equal(mobile('gravar', { mudancas: { 'guarda.teto5h': 70 }, versao: v() }).ok, true);
  assert.equal(lerArq(d).guarda.teto5h, 70);
  assert.equal(mobile('agente', { nome: 'busca', escolha: { model: 'padrao' }, versao: v() }).ok, true);
  assert.deepEqual(mobile('janela', { texto: 'off', versao: v() }), SUPERFICIE);
  assert.equal(mobile('modo', { leve: true }).ok, true);
  assert.equal(mobile('subida-remover', { agente: 'Explore', versao: v() }).ok, true);
  assert.equal(lerArq(d).roteamento?.subir?.Explore, undefined);
  assert.equal(mobile('gravar', { mudancas: { 'guarda.perguntar': false }, versao: v() }).semEfeito, true);
});

test('portão: agente que já era forte só aperta ao baixar; opus·xhigh → opus não afrouxa (A6)', () => {
  const d = novo({ agentes: { busca: { model: 'opus', effort: 'xhigh' } } });
  const r = rodar(d, 'agente', { nome: 'busca', escolha: { effort: 'low' }, versao: versaoDe(d), superficie: 'mobile' }).saida;
  assert.equal(r.ok, true);
  assert.deepEqual(rodar(d, 'agente', { nome: 'busca', escolha: { effort: 'xhigh' }, versao: versaoDe(d), superficie: 'mobile' }).saida, SUPERFICIE);
});

test('portão: desfazer de um aperto em mobile recusa; no terminal volta (P9)', () => {
  const d = novo({ guarda: { teto5h: 95 } });
  const g = rodar(d, 'gravar', { mudancas: { 'guarda.teto5h': 70 }, versao: versaoDe(d), superficie: 'mobile' }).saida;
  assert.equal(g.ok, true);
  assert.deepEqual(rodar(d, 'desfazer', { token: g.desfazer, superficie: 'mobile' }).saida, SUPERFICIE);
  assert.equal(lerArq(d).guarda.teto5h, 70);
  assert.equal(rodar(d, 'desfazer', { token: g.desfazer, superficie: 'terminal' }).saida.ok, true);
  assert.equal(lerArq(d).guarda.teto5h, 95);
});

test('portão: token de desfazer forjado não desliga a guarda em mobile nem em superfície desconhecida', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const antes = fs.readFileSync(arquivo(d), 'utf8');
  const forjado = (extra) => ({ token: { antes: { 'guarda.ligada': false, 'guarda.teto5h': 100 }, versaoDepois: versaoDe(d), ...extra } });
  // sem `ate` o token já morria em 'mudou'; com `ate` é o buraco real
  for (const extra of [{}, { ate: ate() }]) {
    for (const superficie of ['mobile', 'xpto']) {
      assert.deepEqual(rodar(d, 'desfazer', { ...forjado(extra), superficie }).saida, SUPERFICIE, `${superficie} ${JSON.stringify(Object.keys(extra))}`);
    }
  }
  assert.equal(fs.readFileSync(arquivo(d), 'utf8'), antes);
  assert.deepEqual(backups(d), []);
});

test('portão: terminal, desktop e vscode afrouxam; superfície desconhecida e vazia valem como mobile (P8)', () => {
  for (const superficie of ['terminal', 'desktop', 'vscode']) {
    const d = novo({ guarda: { teto5h: 80 } });
    assert.equal(rodar(d, 'gravar', { mudancas: { 'guarda.teto5h': 95 }, versao: versaoDe(d), superficie }).saida.ok, true, superficie);
    assert.equal(rodar(d, 'agente', { nome: 'busca', escolha: { model: 'opus' }, versao: versaoDe(d), superficie }).saida.ok, true, superficie);
    assert.equal(rodar(d, 'janela', { texto: 'seg-sex 9-21', versao: versaoDe(d), superficie }).saida.ok, true, superficie);
    assert.equal(lerArq(d).guarda.teto5h, 95);
  }
  for (const [superficie, esperado] of [['xpto', SUPERFICIE], ['', SUPERFICIE], ['Terminal', SUPERFICIE], [7, { ok: false, motivo: 'invalido' }], [null, { ok: false, motivo: 'invalido' }]]) {
    const d = novo({ guarda: { teto5h: 80 } });
    assert.deepEqual(rodar(d, 'gravar', { mudancas: { 'guarda.teto5h': 95 }, versao: versaoDe(d), superficie }).saida, esperado, JSON.stringify(superficie));
    assert.equal(lerArq(d).guarda.teto5h, 80);
  }
});

test('digitado: limites e config pela forma digitada, com a superfície (P7, P10)', () => {
  const d = novo({ guarda: { teto7d: 70 } });
  const RECUSADO = 'hadouken: nada mudado. Afrouxar só vale no terminal, no Desktop ou no VS Code; daqui só dá para apertar.';
  const a = rodar(d, 'digitado', { comando: 'limites', args: 'guarda.teto7d 100', superficie: 'mobile' });
  assert.deepEqual(a.saida, { ok: true, texto: RECUSADO });
  assert.equal(lerArq(d).guarda.teto7d, 70);
  const b = rodar(d, 'digitado', { comando: 'limites', args: 'guarda.teto7d 60', superficie: 'mobile' });
  assert.equal(b.saida.ok, true);
  assert.match(b.saida.texto, /agora é 60 %/);
  assert.equal(lerArq(d).guarda.teto7d, 60);
  const c = rodar(d, 'digitado', { comando: 'config', args: 'agentes busca opus', superficie: 'mobile' });
  assert.deepEqual(c.saida, { ok: true, texto: RECUSADO });
  const e = rodar(d, 'digitado', { comando: 'config', args: 'guarda.teto7d 99', superficie: 'terminal' });
  assert.match(e.saida.texto, /agora é 99 %/);
});

test('digitado: comando fora de config e limites, args que não é texto ou sem superfície → invalido; nada ecoa', () => {
  const d = novo();
  for (const dados of [{ comando: 'liberar', args: '1h', superficie: 'mobile' }, { comando: 'config', args: 7, superficie: 'mobile' }, { comando: 'aprender', args: 'ligar', superficie: 'terminal' }, { comando: 'config', args: '', superficie: 'xpto SEGREDO90' }]) {
    const r = rodar(d, 'digitado', dados);
    assert.ok(r.saida.ok === false || !r.bruto.includes('SEGREDO90'), JSON.stringify(dados));
  }
  assert.deepEqual(rodar(d, 'digitado', { comando: 'liberar', args: '1h', superficie: 'mobile' }).saida, { ok: false, motivo: 'invalido' });
  assert.deepEqual(rodar(d, 'digitado', { comando: 'config', args: 7, superficie: 'mobile' }).saida, { ok: false, motivo: 'invalido' });
  const eco = rodar(d, 'digitado', { comando: 'limites', args: 'guarda.teto5h 99999 SEGREDO91', superficie: 'mobile' });
  assert.equal(eco.saida.ok, true);
  assert.ok(!eco.bruto.includes('SEGREDO91'));
});

// --- Auditoria da Fatia 6: afrouxar agente e janela por valor (A6, spec §3.4) ---

test('portão em mobile: trocar modelo forte por outro (busca opus → fable) afrouxa por valor (A6)', () => {
  const d = novo({ agentes: { busca: { model: 'opus' } } });
  const antes = fs.readFileSync(arquivo(d), 'utf8');
  assert.deepEqual(rodar(d, 'agente', { nome: 'busca', escolha: { model: 'fable' }, versao: versaoDe(d), superficie: 'mobile' }).saida, SUPERFICIE);
  assert.equal(fs.readFileSync(arquivo(d), 'utf8'), antes);
  assert.equal(rodar(d, 'agente', { nome: 'busca', escolha: { model: 'fable' }, versao: versaoDe(d), superficie: 'terminal' }).saida.ok, true);
});

test('portão em mobile: janela off também afrouxa (§3.4); no terminal grava', () => {
  const d = novo();
  assert.equal(rodar(d, 'janela', { texto: 'seg-sex 9-21', versao: versaoDe(d), superficie: 'terminal' }).saida.ok, true);
  assert.ok(lerArq(d).janela, 'janela gravada');
  assert.deepEqual(rodar(d, 'janela', { texto: 'off', versao: versaoDe(d), superficie: 'mobile' }).saida, SUPERFICIE);
  assert.ok(lerArq(d).janela, 'janela segue gravada');
  assert.equal(rodar(d, 'janela', { texto: 'off', versao: versaoDe(d), superficie: 'terminal' }).saida.ok, true);
  assert.equal(lerArq(d).janela, undefined);
});

test('digitado em mobile: agentes busca opus → fable recusa (bridge, A6)', () => {
  const d = novo({ agentes: { busca: { model: 'opus' } } });
  const r = rodar(d, 'digitado', { comando: 'config', args: 'agentes busca fable', superficie: 'mobile' }).saida;
  assert.equal(r.ok, true);
  assert.match(r.texto, /Afrouxar só vale/);
  assert.equal(lerArq(d).agentes.busca.model, 'opus');
});

test('o CLI real concorda com o portão do kit: busca → opus recusa em mobile; revisor → opus grava (A6)', () => {
  const d = novo();
  assert.deepEqual(rodar(d, 'agente', { nome: 'busca', escolha: { model: 'opus' }, versao: versaoDe(d), superficie: 'mobile' }).saida, SUPERFICIE);
  assert.equal(rodar(d, 'agente', { nome: 'revisor', escolha: { model: 'opus' }, versao: versaoDe(d), superficie: 'mobile' }).saida.ok, true);
});

function comAperto() {
  const d = novo({ guarda: { teto7d: 85 } });
  fs.mkdirSync(path.join(d, 'otel'), { recursive: true });
  fs.writeFileSync(path.join(d, 'otel', 'ligado.json'), JSON.stringify({ v: 1 }));
  fs.writeFileSync(path.join(d, 'ajustes.json'), JSON.stringify({ v: 1, vigentes: { 'guarda.teto7d': 75 } }));
  assert.equal(rodar(d, 'ler', {}).saida.itens.find((i) => i.id === 'guarda.teto7d').aperto, 75);
  return d;
}

test('gravar o valor igual ao gravado com aperto ativo solta o aperto no terminal (auditoria v0.7.0, achado 3)', () => {
  const d = comAperto();
  const { saida } = rodar(d, 'gravar', { mudancas: { 'guarda.teto7d': 85 }, versao: versaoDe(d) });
  assert.equal(saida.ok, true);
  assert.notEqual(saida.semEfeito, true);
  assert.deepEqual(saida.afrouxou, ['guarda.teto7d']);
  assert.equal(rodar(d, 'ler', {}).saida.itens.find((i) => i.id === 'guarda.teto7d').aperto, null);
});

test('gravar o valor igual ao gravado com aperto ativo em mobile recusa por superficie e o aperto fica', () => {
  const d = comAperto();
  assert.deepEqual(rodar(d, 'gravar', { mudancas: { 'guarda.teto7d': 85 }, versao: versaoDe(d), superficie: 'mobile' }).saida, SUPERFICIE);
  assert.equal(rodar(d, 'ler', {}).saida.itens.find((i) => i.id === 'guarda.teto7d').aperto, 75);
});

function comApertoNoPadrao() {
  const d = novo({ barra: { mostrar: { sessao: true } } });
  fs.mkdirSync(path.join(d, 'otel'), { recursive: true });
  fs.writeFileSync(path.join(d, 'otel', 'ligado.json'), JSON.stringify({ v: 1 }));
  fs.writeFileSync(path.join(d, 'ajustes.json'), JSON.stringify({ v: 1, vigentes: { 'guarda.teto7d': 75 } }));
  const item = rodar(d, 'ler', {}).saida.itens.find((i) => i.id === 'guarda.teto7d');
  assert.deepEqual([item.valor, item.padrao, item.aperto], [85, 85, 75]);
  return d;
}

test('padrao de item já no padrão com aperto ativo solta o aperto no terminal (auditoria v0.7.0, mesmo furo do achado 3)', () => {
  const d = comApertoNoPadrao();
  const { saida } = rodar(d, 'padrao', { ids: ['guarda.teto7d'], versao: versaoDe(d) });
  assert.equal(saida.ok, true);
  assert.notEqual(saida.semEfeito, true);
  assert.deepEqual(saida.afrouxou, ['guarda.teto7d']);
  assert.equal(rodar(d, 'ler', {}).saida.itens.find((i) => i.id === 'guarda.teto7d').aperto, null);
});

test('padrao de item já no padrão com aperto ativo em mobile recusa por superficie e o aperto fica', () => {
  const d = comApertoNoPadrao();
  assert.deepEqual(rodar(d, 'padrao', { ids: ['guarda.teto7d'], versao: versaoDe(d), superficie: 'mobile' }).saida, SUPERFICIE);
  assert.equal(rodar(d, 'ler', {}).saida.itens.find((i) => i.id === 'guarda.teto7d').aperto, 75);
});

test('padrao de item já no padrão sem aperto segue sem efeito', () => {
  const d = novo({ barra: { mostrar: { sessao: true } } });
  assert.equal(rodar(d, 'padrao', { ids: ['guarda.teto7d'], versao: versaoDe(d) }).saida.semEfeito, true);
});

test('digitado: "guarda.teto7d padrao" com aperto ativo solta o aperto no terminal e recusa em mobile', () => {
  const d = comApertoNoPadrao();
  const m = rodar(d, 'digitado', { comando: 'config', args: 'guarda.teto7d padrao', superficie: 'mobile' }).saida;
  assert.match(m.texto, /Afrouxar só vale/);
  assert.equal(rodar(d, 'ler', {}).saida.itens.find((i) => i.id === 'guarda.teto7d').aperto, 75);
  rodar(d, 'digitado', { comando: 'config', args: 'guarda.teto7d padrao', superficie: 'terminal' });
  assert.equal(rodar(d, 'ler', {}).saida.itens.find((i) => i.id === 'guarda.teto7d').aperto, null);
});

test('gravar o valor igual ao gravado sem aperto segue sem efeito (R-P4, T18)', () => {
  const d = novo({ guarda: { teto7d: 85 } });
  const { saida } = rodar(d, 'gravar', { mudancas: { 'guarda.teto7d': 85 }, versao: versaoDe(d) });
  assert.equal(saida.semEfeito, true);
});

test('afrouxou só lista item que tinha aperto; teto afrouxado sem aperto devolve [] (e2e F5 a)', () => {
  const d = novo({ guarda: { teto7d: 85 } });
  const lido = rodar(d, 'ler', {}).saida;
  const { saida } = rodar(d, 'gravar', { mudancas: { 'guarda.teto7d': 95 }, versao: lido.versao });
  assert.equal(saida.ok, true);
  assert.deepEqual(saida.afrouxou, []);
});

test('agente: escolha cujo resultado é o padrão do agente remove a entrada em vez de gravar redundante (e2e F5 b)', () => {
  // busca padrão = haiku·low. Religar com haiku (agente desligado) volta ao padrão: sem entrada.
  const d = novo({ agentes: { busca: { ativo: false }, varredor: { model: 'sonnet' } } });
  const a = rodar(d, 'agente', { nome: 'busca', escolha: { model: 'haiku' }, versao: versaoDe(d), superficie: 'terminal' }).saida;
  assert.equal(a.ok, true);
  assert.deepEqual(lerArq(d).agentes, { varredor: { model: 'sonnet' } });
  // varredor padrão = haiku·medium; sonnet → haiku volta ao padrão: sai a entrada e a chave agentes.
  const b = rodar(d, 'agente', { nome: 'varredor', escolha: { model: 'haiku' }, versao: versaoDe(d), superficie: 'terminal' }).saida;
  assert.equal(b.ok, true);
  assert.equal(lerArq(d).agentes, undefined);
});

// --- Mutação (fim da v0.7.0): linhas alteradas que nenhum teste pegava ------

const INVALIDO_CLI = { ok: false, motivo: 'invalido' };
const ERRO_CLI = { ok: false, motivo: 'erro' };
const MUDOU_CLI = { ok: false, motivo: 'mudou' };
function rodarComEnv(env, argv) {
  const r = spawnSync(process.execPath, [CLI, ...argv], { env: { ...process.env, ...env }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout.split('\n').filter(Boolean)[0]);
}

test('sem pasta de dados (HADOUKEN_HOME relativo): ler, agente, subida-remover, janela e digitado respondem erro (painel-cli.js:60, 161, 198, 210, 244)', () => {
  const env = { HADOUKEN_HOME: 'pasta-relativa' };
  const dados = { versao: 'v', superficie: 'terminal' };
  const casos = [
    ['ler', {}],
    ['agente', { ...dados, nome: 'busca', escolha: { model: 'opus' } }],
    ['subida-remover', { ...dados, agente: 'busca' }],
    ['janela', { ...dados, texto: 'seg-sex 9-21' }],
    ['digitado', { superficie: 'terminal', comando: 'config', args: '' }],
    ['modo', { superficie: 'terminal', leve: true }],
  ];
  for (const [comando, corpo] of casos) assert.deepEqual(rodarComEnv(env, [comando, JSON.stringify(corpo)]), ERRO_CLI, comando);
});

test('argumento ausente vale {}; JSON que não é objeto (null, lista, número, texto) é invalido (painel-cli.js:28, 254, 258)', () => {
  const d = novo();
  assert.equal(rodarComEnv({ HADOUKEN_HOME: d }, ['ler']).ok, true);
  for (const bruto of ['null', '[]', '5', '"x"', 'true']) {
    assert.deepEqual(rodarComEnv({ HADOUKEN_HOME: d }, ['ler', bruto]), INVALIDO_CLI, bruto);
  }
});

test('entradas de tipo ou forma errada em gravar, padrao, desfazer, agente, janela, aprendizado e modo → invalido (painel-cli.js:85-87, 108-110, 127, 196-208, 252)', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const v = versaoDe(d);
  const casos = [
    ['gravar', { mudancas: [], versao: v }], ['gravar', { mudancas: null, versao: v }], ['gravar', { mudancas: 'x', versao: v }],
    ['gravar', { mudancas: { 'barra.mostrar.sessao': true }, versao: 5 }], ['gravar', { mudancas: {}, versao: v }],
    ['gravar', { mudancas: { 'barra.mostrar.sessao': true, 'nao.existe': 1 }, versao: v }],
    ['gravar', { mudancas: { 'barra.mostrar.sessao': true, 'aprendizado.ligado': true }, versao: v }],
    ['padrao', { ids: ['barra.mostrar.sessao'], versao: 5 }], ['padrao', { ids: [], versao: v }], ['padrao', { ids: 'x', versao: v }],
    ['padrao', { ids: [['guarda.teto5h']], versao: v }], ['padrao', { ids: [5], versao: v }],
    ['padrao', { ids: ['barra.mostrar.sessao', 'nao.existe'], versao: v }], ['padrao', { ids: ['guarda.teto5h', 'aprendizado.ligado'], versao: v }],
    ['desfazer', { token: { antes: { 'guarda.teto5h': 50, 'nao.existe': 1 } } }],
    ['desfazer', { token: { antes: { 'guarda.teto5h': 50 } }, superficie: 5 }],
    ['agente', { nome: 5, escolha: { model: 'opus' }, versao: v }], ['agente', { nome: 'busca', escolha: [], versao: v }],
    ['agente', { nome: 'busca', escolha: null, versao: v }], ['agente', { nome: 'busca', escolha: {}, versao: v }],
    ['agente', { nome: 'busca', escolha: { model: 'opus', effort: 'low' }, versao: v }], ['agente', { nome: 'busca', escolha: { model: 'opus' }, versao: 7 }],
    ['agente', { nome: 'busca', escolha: { model: 'xpto' }, versao: v }], ['agente', { nome: 'busca', escolha: { effort: 'xpto' }, versao: v }],
    ['agente', { nome: 'busca', escolha: { model: 5 }, versao: v }], ['agente', { nome: 'busca', escolha: { effort: 5 }, versao: v }],
    ['agente', { nome: 'busca', escolha: { cor: 'azul' }, versao: v }],
    ['subida-remover', { agente: 'Explore', versao: 5 }], ['subida-remover', { agente: 'Explore' }],
    ['janela', { texto: 'xpto', versao: v, superficie: 'mobile' }], ['janela', { texto: '', versao: v }], ['janela', { texto: 'seg-sex 9-21', versao: 5 }], ['janela', { texto: 5, versao: v }],
    ['aprendizado', { ligar: 'sim' }], ['aprendizado', {}], ['modo', { leve: 'sim' }], ['modo', {}],
  ];
  for (const [comando, corpo] of casos) assert.deepEqual(rodar(d, comando, corpo).saida, INVALIDO_CLI, `${comando} ${JSON.stringify(corpo)}`);
  assert.deepEqual(lerArq(d), { guarda: { teto5h: 80 } });
});

test('gravar com um valor igual ao lido e outro diferente grava os dois; padrao com versão velha → mudou (painel-cli.js:94, 115)', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const g = rodar(d, 'gravar', { mudancas: { 'guarda.teto5h': 80, 'barra.mostrar.sessao': true }, versao: versaoDe(d) }).saida;
  assert.equal(g.ok, true);
  assert.equal(g.semEfeito, undefined);
  assert.deepEqual(lerArq(d), { guarda: { teto5h: 80 }, barra: { mostrar: { sessao: true } } });
  assert.deepEqual(rodar(d, 'padrao', { ids: ['barra.mostrar.sessao'], versao: 'velha' }).saida, MUDOU_CLI);
  assert.deepEqual(rodar(d, 'padrao', { versao: 'velha' }).saida, MUDOU_CLI);
  assert.equal(lerArq(d).barra.mostrar.sessao, true);
  // tudo já no padrão com versão velha: mudou, não semEfeito (painel-cli.js:115)
  const limpo = novo({ guarda: { teto5h: 80 } });
  assert.deepEqual(rodar(limpo, 'padrao', { ids: ['barra.mostrar.sessao'], versao: 'velha' }).saida, MUDOU_CLI);
});

test('padrao e desfazer em mobile: o que só aperta grava (painel-cli.js:111, 130)', () => {
  const d = novo({ protecoes: { arquivos: false } });
  const p = rodar(d, 'padrao', { ids: ['protecoes.arquivos'], versao: versaoDe(d), superficie: 'mobile' }).saida;
  assert.equal(p.ok, true);
  assert.equal(lerArq(d).protecoes?.arquivos === false, false);
  const e = novo({ guarda: { teto5h: 70 } });
  const g = rodar(e, 'gravar', { mudancas: { 'guarda.teto5h': 95 }, versao: versaoDe(e), superficie: 'terminal' }).saida;
  assert.equal(g.ok, true);
  const u = rodar(e, 'desfazer', { token: g.desfazer, superficie: 'mobile' }).saida;
  assert.equal(u.ok, true);
  assert.equal(lerArq(e).guarda.teto5h, 70);
});

test('aprendizado em mobile é recusado antes de qualquer coisa (painel-cli.js:230)', () => {
  const d = novo();
  for (const ligar of [true, false]) assert.deepEqual(rodar(d, 'aprendizado', { ligar, superficie: 'mobile' }).saida, SUPERFICIE);
  assert.equal(fs.existsSync(path.join(d, 'otel')), false);
});

test('agente: failure que não é de versão nem de valor responde erro; off grava {ativo:false}; igual ao atual é semEfeito só com a versão em dia (painel-cli.js:53-54, 152, 173, 182-186)', () => {
  const quebrado = novo();
  fs.writeFileSync(arquivo(quebrado), '{ não é json');
  assert.deepEqual(rodar(quebrado, 'agente', { nome: 'busca', escolha: { model: 'opus' }, versao: 'ilegivel' }).saida, ERRO_CLI);
  assert.equal(fs.readFileSync(arquivo(quebrado), 'utf8'), '{ não é json');

  const d = novo({ agentes: { busca: { model: 'opus' } } });
  assert.equal(rodar(d, 'agente', { nome: 'busca', escolha: { model: 'off' }, versao: versaoDe(d) }).saida.ok, true);
  assert.deepEqual(lerArq(d).agentes.busca, { model: 'opus', ativo: false });
  const e = novo({ agentes: { busca: { model: 'opus' } } });
  assert.deepEqual(rodar(e, 'agente', { nome: 'busca', escolha: { model: 'opus' }, versao: versaoDe(e) }).saida, { ok: true, semEfeito: true, versao: versaoDe(e) });
  assert.deepEqual(rodar(e, 'agente', { nome: 'busca', escolha: { model: 'opus' }, versao: 'velha' }).saida, MUDOU_CLI);
  // mesmo modelo e outro effort, outro modelo e mesmo effort, e religar: gravam.
  assert.equal(rodar(e, 'agente', { nome: 'busca', escolha: { effort: 'medium' }, versao: versaoDe(e) }).saida.semEfeito, undefined);
  assert.deepEqual(lerArq(e).agentes.busca, { model: 'opus', effort: 'medium' });
  assert.equal(rodar(e, 'agente', { nome: 'busca', escolha: { model: 'sonnet' }, versao: versaoDe(e) }).saida.semEfeito, undefined);
  assert.equal(lerArq(e).agentes.busca.model, 'sonnet');
  // effort escolhido já é o efetivo (low, o da paleta) com entrada que não o traz: semEfeito, arquivo intacto (painel-cli.js:173)
  const g = novo({ agentes: { busca: { model: 'opus' } } });
  const antesG = fs.readFileSync(arquivo(g), 'utf8');
  assert.deepEqual(rodar(g, 'agente', { nome: 'busca', escolha: { effort: 'low' }, versao: versaoDe(g) }).saida, { ok: true, semEfeito: true, versao: versaoDe(g) });
  assert.equal(fs.readFileSync(arquivo(g), 'utf8'), antesG);
  const f = novo({ agentes: { busca: { model: 'opus', ativo: false } } });
  assert.equal(rodar(f, 'agente', { nome: 'busca', escolha: { model: 'opus' }, versao: versaoDe(f) }).saida.semEfeito, undefined);
  assert.equal(lerArq(f).agentes.busca.ativo, undefined);
});

test('portão em mobile: toda gravação de janela recusa, inclusive gravar; subida-remover só aperta e passa (painel-cli.js:199-211)', () => {
  const d = novo({ roteamento: { subir: { Explore: 'opus' } } });
  assert.deepEqual(rodar(d, 'janela', { texto: 'seg-sex 9-21', versao: versaoDe(d), superficie: 'mobile' }).saida, SUPERFICIE);
  assert.equal(lerArq(d).janela, undefined);
  assert.equal(rodar(d, 'subida-remover', { agente: 'Explore', versao: versaoDe(d), superficie: 'mobile' }).saida.ok, true);
  assert.equal(lerArq(d).roteamento, undefined);
});

test('aprendizado desligar com o ligado.json: ok true e o arquivo sai (painel-cli.js:223)', () => {
  const d = novo();
  fs.mkdirSync(path.join(d, 'otel'), { recursive: true });
  fs.writeFileSync(path.join(d, 'otel', 'ligado.json'), JSON.stringify({ v: 1 }));
  const r = rodarEnv(d, 'aprendizado', { ligar: false }, { HADOUKEN_SETTINGS: path.join(d, 'settings.json') });
  assert.deepEqual(r.saida, { ok: true });
  assert.equal(fs.existsSync(path.join(d, 'otel', 'ligado.json')), false);
});

test('agente: off num agente que está no padrão grava {ativo:false}, não remove a entrada (painel-cli.js:152)', () => {
  const d = novo();
  assert.equal(rodar(d, 'agente', { nome: 'busca', escolha: { model: 'off' }, versao: versaoDe(d) }).saida.ok, true);
  assert.deepEqual(lerArq(d).agentes, { busca: { ativo: false } });
  assert.equal(rodar(d, 'ler', {}).saida.agentes.find((a) => a.nome === 'busca').ativo, false);
});

test('modo: gravação que falha → erro, não ok com ateMs nulo (painel-cli.js:233)', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
  const d = novo();
  fs.chmodSync(d, 0o555);
  try {
    assert.deepEqual(rodar(d, 'modo', { leve: true, superficie: 'terminal' }).saida, ERRO_CLI);
  } finally {
    fs.chmodSync(d, 0o755);
  }
});

test('ler: aprendizado.ligado do painel e subidas em ordem alfabética (painel-cli.js:67, 78)', () => {
  const d = novo({ roteamento: { subir: { zeta: 'opus', Explore: 'opus', alfa: 'sonnet', beta: 'opus' } } });
  assert.deepEqual(rodar(d, 'ler', {}).saida.aprendizado, { ligado: false });
  assert.deepEqual(rodar(d, 'ler', {}).saida.subidas.map((s) => s.agente), ['Explore', 'alfa', 'beta', 'zeta']);
  fs.mkdirSync(path.join(d, 'otel'), { recursive: true });
  fs.writeFileSync(path.join(d, 'otel', 'ligado.json'), JSON.stringify({ v: 1 }));
  assert.deepEqual(rodar(d, 'ler', {}).saida.aprendizado, { ligado: true });
});

// ---- Fatia 8: registro do que afrouxou (spec v0.7.0 §3.5 e §4.5, R-E1, R-E2, R-E4, E1, E2, E5) ----

const afrouxadas = (d) => lerEventos(d, Date.now() + 60_000).filter((e) => e.tipo === 'config-afrouxada').map((e) => e.detalhe);
const avisoPendente = (d) => path.join(d, 'config-afrouxada-avisar.json');
const lerAviso = (d) => JSON.parse(fs.readFileSync(avisoPendente(d), 'utf8'));
const APERTADA = { guarda: { teto5h: 80, teto7d: 70 } };

test('registro: gravar, padrao, agente, janela e digitado que afrouxam em terminal, desktop e vscode gravam o evento e o aviso', () => {
  for (const superficie of ['terminal', 'desktop', 'vscode']) {
    const casos = [
      ['gravar', () => ({ mudancas: { 'guarda.teto5h': 95 } }), 'guarda.teto5h'],
      ['padrao', () => ({ ids: ['guarda.teto5h'] }), 'guarda.teto5h'],
      ['agente', () => ({ nome: 'varredor', escolha: { model: 'opus' } }), 'agente.varredor'],
      ['janela', () => ({ texto: 'seg-sex 9-21' }), 'janela'],
      ['janela', () => ({ texto: 'off' }), 'janela'],
      ['digitado', () => ({ comando: 'config', args: 'guarda.teto5h 95' }), 'guarda.teto5h'],
    ];
    for (const [comando, dados, alvo] of casos) {
      const d = novo({ ...APERTADA, janela: { dias: [1, 2, 3, 4, 5], de: 9, ate: 21 } });
      const r = rodar(d, comando, { ...dados(), versao: versaoDe(d), superficie }).saida;
      assert.equal(r.ok, true, `${superficie} ${comando} ${alvo}: ${JSON.stringify(r)}`);
      assert.deepEqual(afrouxadas(d), [`${superficie}:${alvo}`], `${superficie} ${comando}`);
      const aviso = lerAviso(d);
      assert.deepEqual(aviso.alvos.map((a) => [a.alvo, a.superficies, a.n]), [[alvo, [superficie], 1]]);
    }
  }
});

test('registro: desfazer de um aperto não registra; desfazer que solta registra o id', () => {
  const d = novo({ guarda: { teto5h: 95 } });
  const aperta = rodar(d, 'gravar', { mudancas: { 'guarda.teto5h': 80 }, versao: versaoDe(d) }).saida;
  assert.equal(aperta.ok, true);
  assert.deepEqual(afrouxadas(d), []);
  assert.equal(rodar(d, 'desfazer', { token: aperta.desfazer }).saida.ok, true);
  assert.equal(lerArq(d).guarda.teto5h, 95);
  assert.deepEqual(afrouxadas(d), ['terminal:guarda.teto5h']);
  const e = novo({ guarda: { teto5h: 80 } });
  const solta = rodar(e, 'gravar', { mudancas: { 'guarda.teto5h': 95 }, versao: versaoDe(e) }).saida;
  assert.deepEqual(afrouxadas(e), ['terminal:guarda.teto5h']);
  assert.equal(rodar(e, 'desfazer', { token: solta.desfazer }).saida.ok, true);
  assert.equal(lerArq(e).guarda.teto5h, 80);
  assert.deepEqual(afrouxadas(e), ['terminal:guarda.teto5h']);
});

test('registro: aprendizado desligado pelo painel grava o evento; ligar/desligar sem mudança de estado e recusa em mobile não', () => {
  const d = novo();
  fs.mkdirSync(path.join(d, 'otel'), { recursive: true });
  fs.writeFileSync(path.join(d, 'otel', 'ligado.json'), JSON.stringify({ v: 1 }));
  const env = { HADOUKEN_SETTINGS: path.join(d, 'settings.json') };
  assert.deepEqual(rodarEnv(d, 'aprendizado', { ligar: false, superficie: 'mobile' }, env).saida, SUPERFICIE);
  assert.deepEqual(afrouxadas(d), []);
  assert.deepEqual(rodarEnv(d, 'aprendizado', { ligar: false }, env).saida, { ok: true });
  assert.equal(fs.existsSync(path.join(d, 'otel', 'ligado.json')), false);
  assert.deepEqual(afrouxadas(d), ['terminal:aprendizado']);
  // já desligado: desligar de novo não muda o estado e não registra
  fs.rmSync(avisoPendente(d));
  rodarEnv(d, 'aprendizado', { ligar: false }, env);
  assert.deepEqual(afrouxadas(d), ['terminal:aprendizado']);
  assert.equal(fs.existsSync(avisoPendente(d)), false);
});

test('registro: apertar, sem efeito, inválido, mudou e recusa por superfície não registram (R-E4, E1, E2)', () => {
  const sem = (comando, dados) => {
    const d = novo({ ...APERTADA, agentes: { busca: { model: 'opus' } }, roteamento: { subir: { Explore: 'opus' } } });
    rodar(d, comando, { versao: versaoDe(d), ...dados });
    assert.deepEqual(afrouxadas(d), [], `${comando} ${JSON.stringify(dados)}`);
    assert.equal(fs.existsSync(avisoPendente(d)), false);
  };
  sem('gravar', { mudancas: { 'guarda.teto5h': 70 } });
  sem('gravar', { mudancas: { 'guarda.teto5h': 80 } });
  sem('gravar', { mudancas: { 'guarda.teto5h': 12345 } });
  sem('gravar', { mudancas: { 'guarda.teto5h': 95 }, versao: '0000000000000000' });
  sem('gravar', { mudancas: { 'guarda.teto5h': 95 }, superficie: 'mobile' });
  sem('padrao', { ids: ['guarda.teto5h'], superficie: 'mobile' });
  sem('padrao', { ids: ['guarda.teto5h'], versao: '0000000000000000' });
  sem('agente', { nome: 'busca', escolha: { model: 'haiku' } });
  sem('agente', { nome: 'busca', escolha: { model: 'fable' }, superficie: 'mobile' });
  sem('janela', { texto: 'off' });
  sem('janela', { texto: 'seg-sex 9-21', superficie: 'mobile' });
  sem('janela', { texto: 'seg-sex 9-21', versao: '0000000000000000' });
  sem('subida-remover', { agente: 'Explore' });
  sem('modo', { leve: true });
  sem('digitado', { comando: 'config', args: 'guarda.teto5h 70' });
  sem('digitado', { comando: 'config', args: 'guarda.teto5h 95', superficie: 'mobile' });
});

test('registro: falha ao registrar não muda a resposta nem a gravação (E5)', () => {
  const d = novo(APERTADA);
  fs.mkdirSync(avisoPendente(d));
  const r = rodar(d, 'gravar', { mudancas: { 'guarda.teto5h': 95 }, versao: versaoDe(d) }).saida;
  assert.deepEqual(Object.keys(r).sort(), ['afrouxou', 'desfazer', 'ok', 'versao']);
  assert.equal(r.ok, true);
  assert.equal(lerArq(d).guarda.teto5h, 95);
});

// ---- Consumo do aviso (decisão do mantenedor, 18/12): só `ler` com `visto: true`, na abertura do painel ----

const LINHA_AFROUXADAS = /^hadouken: a config foi afrouxada desde a última sessão: guarda\.teto5h \(terminal, \d\d\/\d\d \d\d:\d\d\)\. Para revisar: \/hadouken:config\.$/;
const LINHA_ILEGIVEL = 'hadouken: o aviso de config afrouxada está ilegível; revise com /hadouken:config.';
function avisoValido(d) {
  fs.writeFileSync(avisoPendente(d), JSON.stringify({ v: 1, alvos: [{ alvo: 'guarda.teto5h', superficies: ['terminal'], n: 1, ultimo: '2026-12-18T15:30:00.000Z' }] }));
}

test('ler: afrouxadas é null sem aviso e a linha com aviso; sem visto o aviso fica, em quantas leituras forem', () => {
  const d = novo();
  assert.equal(rodar(d, 'ler', {}).saida.afrouxadas, null);
  avisoValido(d);
  const original = fs.readFileSync(avisoPendente(d), 'utf8');
  for (let i = 0; i < 3; i++) assert.match(rodar(d, 'ler', {}).saida.afrouxadas, LINHA_AFROUXADAS);
  assert.equal(fs.readFileSync(avisoPendente(d), 'utf8'), original);
  for (const visto of [false, 'true', 1, null, 'sim']) {
    rodar(d, 'ler', { visto });
    assert.equal(fs.existsSync(avisoPendente(d)), true, `visto ${JSON.stringify(visto)} não consome`);
  }
});

test('ler com visto true devolve a linha e consome; a leitura seguinte vem sem linha', () => {
  const d = novo();
  avisoValido(d);
  assert.match(rodar(d, 'ler', { visto: true }).saida.afrouxadas, LINHA_AFROUXADAS);
  assert.equal(fs.existsSync(avisoPendente(d)), false);
  assert.equal(rodar(d, 'ler', {}).saida.afrouxadas, null);
  assert.equal(rodar(d, 'ler', { visto: true }).saida.afrouxadas, null);
});

test('ler: aviso ilegível dá a linha fixa; visto tira (pasta só se vazia), pasta com conteúdo segue avisando', () => {
  const d = novo();
  fs.writeFileSync(avisoPendente(d), '{quebrado');
  assert.equal(rodar(d, 'ler', {}).saida.afrouxadas, LINHA_ILEGIVEL);
  assert.equal(rodar(d, 'ler', { visto: true }).saida.afrouxadas, LINHA_ILEGIVEL);
  assert.equal(fs.existsSync(avisoPendente(d)), false);
  const p = novo();
  fs.mkdirSync(avisoPendente(p));
  fs.writeFileSync(path.join(avisoPendente(p), 'x'), 'conteudo');
  for (let i = 0; i < 2; i++) assert.equal(rodar(p, 'ler', { visto: true }).saida.afrouxadas, LINHA_ILEGIVEL);
  assert.equal(fs.readFileSync(path.join(avisoPendente(p), 'x'), 'utf8'), 'conteudo');
});

test('nenhum outro comando do CLI consome o aviso (gravar, padrao, agente, janela, modo, digitado)', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  avisoValido(d);
  const v = () => versaoDe(d);
  rodar(d, 'gravar', { mudancas: { 'guarda.teto5h': 70 }, versao: v() });
  rodar(d, 'padrao', { ids: ['guarda.teto7d'], versao: v() });
  rodar(d, 'agente', { nome: 'busca', escolha: { model: 'haiku' }, versao: v() });
  rodar(d, 'janela', { texto: 'seg-sex 9-21', versao: v() });
  rodar(d, 'modo', { leve: true });
  rodar(d, 'digitado', { comando: 'config', args: '', superficie: 'mobile' });
  rodar(d, 'digitado', { comando: 'limites', args: '', superficie: 'mobile' });
  // A janela afrouxou e entrou no aviso; o que estava lá segue, nada foi consumido.
  assert.deepEqual(lerAviso(d).alvos.map((a) => a.alvo).sort(), ['guarda.teto5h', 'janela']);
});

test('registro: voltar tudo ao padrão registra um alvo por id que afrouxou (nada de padrao-tudo)', () => {
  for (const [comando, dados] of [['padrao', () => ({})], ['digitado', () => ({ comando: 'limites', args: 'padrao' })]]) {
    const d = novo(APERTADA);
    const r = rodar(d, comando, { ...dados(), versao: versaoDe(d), superficie: 'terminal' }).saida;
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.deepEqual(afrouxadas(d).slice().sort(), ['terminal:guarda.teto5h', 'terminal:guarda.teto7d'], comando);
    assert.deepEqual(lerAviso(d).alvos.map((a) => a.alvo).sort(), ['guarda.teto5h', 'guarda.teto7d'], comando);
  }
});
