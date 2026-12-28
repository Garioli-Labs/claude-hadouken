import './em-portugues.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lerConfiguracao } from '../src/config/ler.js';
import { APERTO, desfazer, gravarConfiguracao, voltarAoPadrao } from '../src/config/gravar.js';
import { BLOQUEIO_MS } from '../src/aprendizado/ajustar.js';
import { lerEventos } from '../src/guarda/registros.js';

// Gravar a configuração (spec v0.5.3 VS Code §2.1): atômico, com backup dos
// 3 mais novos, conferindo a versão lida (gravação concorrente), e soltando
// o aperto do aprendizado quando o senhor afrouxa a guarda. Pastas
// temporárias; nada toca ~/.claude.

const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const AGORA = Date.UTC(2026, 9, 20, 18, 0);
const iso = (ms) => new Date(ms).toISOString();
function novo(config) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk gravar ç '));
  dirs.push(d);
  if (config !== undefined) fs.writeFileSync(path.join(d, 'config.json'), JSON.stringify(config));
  return d;
}
const arq = (d) => path.join(d, 'config.json');
const lerArq = (d) => JSON.parse(fs.readFileSync(arq(d), 'utf8'));
const versao = (d) => lerConfiguracao(d).versao;
const backups = (d) => fs.readdirSync(d).filter((n) => n.startsWith('config.json.bak-')).sort();
function ligar(d, vigentes) {
  fs.mkdirSync(path.join(d, 'otel'), { recursive: true });
  fs.writeFileSync(path.join(d, 'otel', 'ligado.json'), JSON.stringify({ v: 1, chaves: {}, criouEnv: false, em: iso(AGORA) }));
  fs.writeFileSync(path.join(d, 'ajustes.json'), JSON.stringify({ v: 1, seq: 0, vigentes, registros: [], bloqueios: {}, perfil: {} }));
}

test('gravar: mantém repos e guarda, e grava a chave nova', () => {
  const d = novo({ repos: [{ dono: 'a', nome: 'b' }], guarda: { teto5h: 80 } });
  const r = gravarConfiguracao(d, { 'barra.ctx.amarelo': 60 }, { versao: versao(d), agoraMs: AGORA });
  assert.equal(r.ok, true);
  assert.deepEqual(lerArq(d), { repos: [{ dono: 'a', nome: 'b' }], guarda: { teto5h: 80 }, barra: { ctx: { amarelo: 60 } } });
  assert.equal(r.versao, versao(d));
  assert.deepEqual(r.afrouxou, []);
});

test('gravar: os dois avisos de 5 h vão como lista', () => {
  const d = novo();
  assert.equal(gravarConfiguracao(d, { 'alertas.projecao5hMin.1': 20 }, { versao: 'ausente', agoraMs: AGORA }).ok, true);
  assert.deepEqual(lerArq(d), { alertas: { projecao5hMin: [60, 20] } });
});

test('backup: só os 3 mais novos, com o nome config.json.bak-AAAAMMDDTHHMMSSmmm', () => {
  const d = novo({});
  for (let i = 0; i < 4; i++) {
    const r = gravarConfiguracao(d, { 'barra.ctx.amarelo': 60 + i }, { versao: versao(d), agoraMs: AGORA + i * 1000 });
    assert.equal(r.ok, true);
  }
  const b = backups(d);
  assert.equal(b.length, 3);
  for (const n of b) assert.match(n, /^config\.json\.bak-\d{8}T\d{9}$/);
  assert.deepEqual(b, ['config.json.bak-20261020T180001000', 'config.json.bak-20261020T180002000', 'config.json.bak-20261020T180003000']);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, b[2]), 'utf8')), { barra: { ctx: { amarelo: 62 } } });
});

test('gravação concorrente: versão velha devolve mudou e não mexe no arquivo', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const velha = versao(d);
  assert.equal(gravarConfiguracao(d, { 'barra.ctx.amarelo': 60 }, { versao: velha, agoraMs: AGORA }).ok, true);
  const antes = fs.readFileSync(arq(d), 'utf8');
  assert.deepEqual(gravarConfiguracao(d, { 'barra.ctx.amarelo': 65 }, { versao: velha, agoraMs: AGORA }), { ok: false, motivo: 'mudou' });
  assert.equal(fs.readFileSync(arq(d), 'utf8'), antes);
});

test('inválido: devolve os erros e o arquivo fica igual', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const antes = fs.readFileSync(arq(d), 'utf8');
  const r = gravarConfiguracao(d, { 'barra.ctx.amarelo': 90, 'barra.ctx.vermelho': 80 }, { versao: versao(d), agoraMs: AGORA });
  assert.equal(r.ok, false);
  assert.equal(r.motivo, 'invalido');
  assert.ok(r.erros.length > 0);
  assert.equal(fs.readFileSync(arq(d), 'utf8'), antes);
  assert.deepEqual(backups(d), []);
});

test('afrouxar guarda.teto7d com aperto vigente solta só esse aperto e bloqueia 7 dias', () => {
  const d = novo({ guarda: { teto7d: 85 } });
  ligar(d, { 'guarda.teto7d': 80, 'guarda.fableTetoPct': 85 });
  const r = gravarConfiguracao(d, { 'guarda.teto7d': 95 }, { versao: versao(d), agoraMs: AGORA });
  assert.equal(r.ok, true);
  assert.deepEqual(r.afrouxou, ['guarda.teto7d']);
  const aj = JSON.parse(fs.readFileSync(path.join(d, 'ajustes.json'), 'utf8'));
  assert.equal(aj.vigentes['guarda.teto7d'], null);
  assert.equal(aj.vigentes['guarda.fableTetoPct'], 85);
  assert.equal(aj.bloqueios['guarda.teto7d'], AGORA + BLOQUEIO_MS);
  const reg = aj.registros.at(-1);
  assert.deepEqual([reg.item, reg.antes, reg.depois, reg.origem], ['guarda.teto7d', 80, null, 'limites']);
  assert.equal(lerConfiguracao(d).itens.find((i) => i.id === 'guarda.teto7d').aperto, null);
});

// Mutação (fim da v0.7.0): linhas alteradas que nenhum teste pegava.
test('APERTO liga cada item da configuração ao do aprendizado; afrouxar guarda.fable.tetoPct solta só o dele (gravar.js:25)', () => {
  assert.deepEqual({ ...APERTO }, { 'guarda.teto7d': 'guarda.teto7d', 'guarda.fable.tetoPct': 'guarda.fableTetoPct' });
  const d = novo({ guarda: { fable: { tetoPct: 85 } } });
  ligar(d, { 'guarda.teto7d': 80, 'guarda.fableTetoPct': 80 });
  const r = gravarConfiguracao(d, { 'guarda.fable.tetoPct': 95 }, { versao: versao(d), agoraMs: AGORA });
  assert.equal(r.ok, true);
  assert.deepEqual(r.afrouxou, ['guarda.fable.tetoPct']);
  const aj = JSON.parse(fs.readFileSync(path.join(d, 'ajustes.json'), 'utf8'));
  assert.equal(aj.vigentes['guarda.fableTetoPct'], null);
  assert.equal(aj.vigentes['guarda.teto7d'], 80);
});

test('gravação sem operação (só __proto__): versão em dia é sem efeito, versão velha é mudou, e o arquivo não é tocado (gravar.js:135)', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const antes = fs.readFileSync(arq(d), 'utf8');
  assert.deepEqual(gravarConfiguracao(d, { __proto__: 1 }, { versao: versao(d), agoraMs: AGORA }), { ok: true, semEfeito: true, versao: versao(d) });
  assert.deepEqual(gravarConfiguracao(d, { __proto__: 1 }, { versao: 'velha', agoraMs: AGORA }), { ok: false, motivo: 'mudou' });
  assert.equal(fs.readFileSync(arq(d), 'utf8'), antes);
  assert.deepEqual(backups(d), []);
});

test('voltar ao padrão: remove a chave e o objeto que fica vazio', () => {
  const d = novo({ repos: [], barra: { ctx: { amarelo: 60 }, cache: { verde: 90 } } });
  const r = voltarAoPadrao(d, ['barra.ctx.amarelo'], { versao: versao(d), agoraMs: AGORA });
  assert.equal(r.ok, true);
  assert.deepEqual(lerArq(d), { repos: [], barra: { cache: { verde: 90 } } });
  const r2 = voltarAoPadrao(d, ['barra.cache.verde'], { versao: r.versao, agoraMs: AGORA });
  assert.equal(r2.ok, true);
  assert.deepEqual(lerArq(d), { repos: [] });
  assert.equal(voltarAoPadrao(d, ['nao.existe'], { versao: r2.versao, agoraMs: AGORA }).motivo, 'invalido');
});

test('desfazer: volta os valores (inclusive a ausência); de novo ou vencido dá mudou', () => {
  const d = novo({ barra: { ctx: { vermelho: 90 } } });
  const original = fs.readFileSync(arq(d), 'utf8');
  const r = gravarConfiguracao(d, { 'barra.ctx.amarelo': 60, 'barra.ctx.vermelho': 95 }, { versao: versao(d), agoraMs: AGORA });
  assert.equal(r.ok, true);
  assert.deepEqual(r.desfazer.antes, { 'barra.ctx.amarelo': null, 'barra.ctx.vermelho': 90 });
  const tokenJson = JSON.parse(JSON.stringify(r.desfazer));
  const v = desfazer(d, tokenJson, { agoraMs: AGORA + 60_000 });
  assert.equal(v.ok, true);
  assert.deepEqual(lerArq(d), JSON.parse(original));
  assert.deepEqual(desfazer(d, tokenJson, { agoraMs: AGORA + 60_000 }), { ok: false, motivo: 'mudou' });
  const r2 = gravarConfiguracao(d, { 'barra.ctx.amarelo': 61 }, { versao: versao(d), agoraMs: AGORA });
  assert.deepEqual(desfazer(d, r2.desfazer, { agoraMs: AGORA + 15 * 60_000 + 1 }), { ok: false, motivo: 'mudou' });
});

test('revisão do branch, achado 18: desfazer valida; a trava segura o segundo gravador', () => {
  const d = novo({ barra: { ctx: { amarelo: 60 } } });
  const r = gravarConfiguracao(d, { 'barra.ctx.amarelo': 65 }, { versao: versao(d), agoraMs: AGORA });
  const forjado = { ...r.desfazer, antes: { 'barra.ctx.amarelo': 5000 } };
  assert.equal(desfazer(d, forjado, { agoraMs: AGORA + 1000 }).motivo, 'invalido');
  assert.equal(lerArq(d).barra.ctx.amarelo, 65);
  fs.writeFileSync(path.join(d, 'config.json.lock'), '');
  fs.utimesSync(path.join(d, 'config.json.lock'), AGORA / 1000, AGORA / 1000);
  assert.deepEqual(gravarConfiguracao(d, { 'barra.ctx.amarelo': 66 }, { versao: versao(d), agoraMs: AGORA + 1000 }), { ok: false, motivo: 'mudou' });
  // Vencida (mais de 10 s), é tomada.
  assert.equal(gravarConfiguracao(d, { 'barra.ctx.amarelo': 66 }, { versao: versao(d), agoraMs: AGORA + 60_000 }).ok, true);
  assert.equal(fs.existsSync(path.join(d, 'config.json.lock')), false);
});

test('config.json pasta, link ou quebrado: erro, sem lançar e sem sobrescrever', () => {
  const pasta = novo();
  fs.mkdirSync(arq(pasta));
  assert.deepEqual(gravarConfiguracao(pasta, { 'barra.ctx.amarelo': 60 }, { versao: versao(pasta), agoraMs: AGORA }), { ok: false, motivo: 'erro' });
  const quebrado = novo();
  fs.writeFileSync(arq(quebrado), '{');
  assert.deepEqual(gravarConfiguracao(quebrado, { 'barra.ctx.amarelo': 60 }, { versao: versao(quebrado), agoraMs: AGORA }), { ok: false, motivo: 'erro' });
  assert.equal(fs.readFileSync(arq(quebrado), 'utf8'), '{');
  const link = novo();
  const alvo = path.join(novo({}), 'config.json');
  try {
    fs.symlinkSync(alvo, arq(link));
  } catch {
    return; // sem permissão de criar link (Windows sem modo de desenvolvedor)
  }
  assert.deepEqual(gravarConfiguracao(link, { 'barra.ctx.amarelo': 60 }, { versao: versao(link), agoraMs: AGORA }), { ok: false, motivo: 'erro' });
  assert.equal(fs.readFileSync(alvo, 'utf8'), '{}');
});

test('otimizações do roteamento: lidas da chave aninhada e gravadas sem tocar nas irmãs', () => {
  const d = novo({ roteamento: { negarN1: false, otimizacoes: { mcpOciosos: false } } });
  const l = lerConfiguracao(d);
  const v = (id) => l.itens.find((i) => i.id === id).valor;
  assert.equal(v('roteamento.otimizacoes.mcpOciosos'), false);
  assert.equal(v('roteamento.otimizacoes.saidaGrande'), true);
  assert.equal(v('roteamento.negarN1'), false);
  const r = gravarConfiguracao(d, { 'roteamento.otimizacoes.saidaGrande': false }, { versao: l.versao, agoraMs: AGORA });
  assert.equal(r.ok, true);
  assert.deepEqual(lerArq(d).roteamento, { negarN1: false, otimizacoes: { mcpOciosos: false, saidaGrande: false } });
});

test('Tarefa 6.1: desligar negarN1 afrouxa mas não solta aperto do aprendizado (soltarApertos filtra APERTO)', () => {
  const d = novo({ guarda: { teto7d: 85 }, roteamento: { negarN1: true } });
  ligar(d, { 'guarda.teto7d': 80, 'guarda.fableTetoPct': 85 });
  const antes = fs.readFileSync(path.join(d, 'ajustes.json'), 'utf8');
  const r = gravarConfiguracao(d, { 'roteamento.negarN1': false }, { versao: versao(d), agoraMs: AGORA });
  assert.equal(r.ok, true);
  assert.deepEqual(r.afrouxou, ['roteamento.negarN1']);
  assert.equal(fs.readFileSync(path.join(d, 'ajustes.json'), 'utf8'), antes);
});

test('Tarefa 6.1: vscode/janela/janela.js COM_APERTO tem as mesmas chaves de APERTO e reconhece frouxo ligar', () => {
  const fonte = fs.readFileSync(new URL('../vscode/janela/janela.js', import.meta.url), 'utf8');
  const m = /const COM_APERTO = \[([^\]]*)\]/.exec(fonte);
  assert.notEqual(m, null, 'COM_APERTO ausente em janela.js');
  const chaves = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  assert.deepEqual(chaves.sort(), Object.keys(APERTO).sort());
  assert.match(fonte, /i\.frouxo === 'ligar'/);
});

// --- Pendente 1 (revisão da Fatia 4): ops vazio não grava nem gira backup ---

test('gravarConfiguracao com só __proto__ (ops vazio): semEfeito, sem reescrever o config.json nem girar backup', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const velho = new Date(Date.UTC(2026, 0, 1));
  fs.utimesSync(arq(d), velho, velho);
  const bytes = fs.readFileSync(arq(d), 'utf8');
  const r = gravarConfiguracao(d, JSON.parse('{"__proto__":true}'), { versao: versao(d), agoraMs: AGORA });
  assert.equal(r.ok, true);
  assert.equal(r.semEfeito, true);
  assert.equal(r.desfazer, undefined);
  assert.equal(fs.statSync(arq(d)).mtimeMs, velho.getTime());
  assert.equal(fs.readFileSync(arq(d), 'utf8'), bytes);
  assert.deepEqual(backups(d), []);
});

test('voltarAoPadrao com ids vazio e desfazer com antes vazio: semEfeito, sem gravar nem girar backup', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const velho = new Date(Date.UTC(2026, 0, 1));
  fs.utimesSync(arq(d), velho, velho);
  const v = versao(d);
  const a = voltarAoPadrao(d, [], { versao: v, agoraMs: AGORA });
  const b = desfazer(d, { antes: {}, versaoDepois: v, ate: AGORA + 1000 }, { agoraMs: AGORA });
  assert.deepEqual([a.ok, a.semEfeito, b.ok, b.semEfeito], [true, true, true, true]);
  assert.equal(fs.statSync(arq(d)).mtimeMs, velho.getTime());
  assert.deepEqual(backups(d), []);
});

// --- Fatia 8, achado da auditoria: o registro de itens mora no gravador comum
// (spec v0.7.0 §3.5): qualquer caminho do código que afrouxa deixa o rastro ---

const afrouxadas = (d) => lerEventos(d, AGORA + 60_000).filter((e) => e.tipo === 'config-afrouxada').map((e) => e.detalhe);
const lerAviso = (d) => JSON.parse(fs.readFileSync(path.join(d, 'config-afrouxada-avisar.json'), 'utf8'));

test('registro no gravador: afrouxar por import direto grava desconhecida:<id> e o aviso; vários ids, um evento cada', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  const r = gravarConfiguracao(d, { 'guarda.ligada': false, 'guarda.teto5h': 99 }, { versao: versao(d), agoraMs: AGORA });
  assert.equal(r.ok, true);
  assert.deepEqual([...afrouxadas(d)].sort(), ['desconhecida:guarda.ligada', 'desconhecida:guarda.teto5h']);
  assert.deepEqual(lerAviso(d).alvos.map((a) => a.alvo).sort(), ['guarda.ligada', 'guarda.teto5h']);
});

test('registro no gravador: a superfície vem de opcoes.superficie', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  gravarConfiguracao(d, { 'guarda.teto5h': 99 }, { versao: versao(d), agoraMs: AGORA, superficie: 'vscode' });
  assert.deepEqual(afrouxadas(d), ['vscode:guarda.teto5h']);
});

test('registro no gravador: apertar e gravar o mesmo valor sem aperto não registram', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  gravarConfiguracao(d, { 'guarda.teto5h': 70 }, { versao: versao(d), agoraMs: AGORA });
  gravarConfiguracao(d, { 'guarda.teto5h': 70 }, { versao: versao(d), agoraMs: AGORA });
  assert.deepEqual(afrouxadas(d), []);
  assert.equal(fs.existsSync(path.join(d, 'config-afrouxada-avisar.json')), false);
});

test('registro no gravador: voltarAoPadrao registra os ids que afrouxaram, um por id; desfazer registra os ids que soltam', () => {
  const um = novo({ guarda: { teto5h: 80 } });
  voltarAoPadrao(um, ['guarda.teto5h'], { versao: versao(um), agoraMs: AGORA, superficie: 'terminal' });
  assert.deepEqual(afrouxadas(um), ['terminal:guarda.teto5h']);
  const varios = novo({ guarda: { teto5h: 80, teto7d: 70 } });
  voltarAoPadrao(varios, ['guarda.teto5h', 'guarda.teto7d'], { versao: versao(varios), agoraMs: AGORA, superficie: 'terminal' });
  assert.deepEqual(afrouxadas(varios), ['terminal:guarda.teto5h', 'terminal:guarda.teto7d']);
  const aperta = novo({ guarda: { teto5h: 95 } });
  const a = gravarConfiguracao(aperta, { 'guarda.teto5h': 80 }, { versao: versao(aperta), agoraMs: AGORA, superficie: 'terminal' });
  assert.deepEqual(afrouxadas(aperta), []);
  desfazer(aperta, a.desfazer, { agoraMs: AGORA + 1000, superficie: 'terminal' });
  assert.deepEqual(afrouxadas(aperta), ['terminal:guarda.teto5h']);
  const solta = novo({ guarda: { teto5h: 80 } });
  const s = gravarConfiguracao(solta, { 'guarda.teto5h': 95 }, { versao: versao(solta), agoraMs: AGORA, superficie: 'terminal' });
  desfazer(solta, s.desfazer, { agoraMs: AGORA + 1000, superficie: 'terminal' });
  assert.deepEqual(afrouxadas(solta), ['terminal:guarda.teto5h']);
});

test('registro no gravador: falha ao registrar não muda o resultado da gravação (E5)', () => {
  const d = novo({ guarda: { teto5h: 80 } });
  fs.mkdirSync(path.join(d, 'config-afrouxada-avisar.json'));
  const r = gravarConfiguracao(d, { 'guarda.teto5h': 99 }, { versao: versao(d), agoraMs: AGORA });
  assert.equal(r.ok, true);
  assert.equal(lerArq(d).guarda.teto5h, 99);
});

test('registro no gravador: 5 agentes no aviso e voltar ao padrão de dois tetos: a linha começa por guarda.* (D)', async () => {
  const { registrarAfrouxada, avisoAfrouxadas } = await import('../src/config/afrouxada.js');
  const d = novo({ guarda: { teto5h: 80, teto7d: 70 } });
  for (const a of ['busca', 'revisor', 'varredor', 'redator', 'e2e']) registrarAfrouxada(d, 'terminal', `agente.${a}`, AGORA);
  const r = voltarAoPadrao(d, ['guarda.teto5h', 'guarda.teto7d'], { versao: versao(d), agoraMs: AGORA + 1000, superficie: 'terminal' });
  assert.equal(r.ok, true);
  assert.match(avisoAfrouxadas(d), /^hadouken: a config foi afrouxada desde a última sessão: guarda\.teto(5h|7d) \(terminal, /);
  assert.deepEqual(lerAviso(d).alvos.map((a) => a.alvo).filter((a) => a.startsWith('guarda.')).sort(), ['guarda.teto5h', 'guarda.teto7d']);
});
