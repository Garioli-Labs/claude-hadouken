import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatarBarra } from '../src/formato.js';
import { horaLocal } from '../src/util.js';

// A barra só com o que serve para agir: tokens ao lado do percentual, validade
// do cache no lugar de um acerto que quase nunca muda, e nada sem dado.
const agoraMs = 1_800_000_000_000;
const agoraS = agoraMs / 1000;
const em = (min) => agoraS + min * 60;
const base = { model: { display_name: 'Opus 5.6' }, effort: { level: 'high' } };
const barra = (extra, op = {}) => formatarBarra({ entrada: { ...base, ...extra }, cor: false, agoraMs, ...op });
const cache = (c, op) => barra({ prompt_cache: c }, op).replace('Opus 5.6 · Effort: high', '').replace(/^\n/, '');
const quente = { warm: true, ttl: '1h', expires_at: em(40), hit_ratio: 0.95, recache_tokens_if_cold: 112_400 };

test('ctx é contagem regressiva: tokens que faltam até o resumo automático', () => {
  const ctx = (usado, total, tamanho) => barra({ context_window: { used_percentage: usado, total_input_tokens: total, context_window_size: tamanho } }).split('\n')[1];
  assert.equal(ctx(10, 40_000), 'Context ▰▰▰▰▰▰▰▱ · 360k to auto-compact');
  assert.equal(ctx(50, 200_000), 'Context ▰▰▰▰▱▱▱▱ · 200k to auto-compact');
  assert.equal(ctx(90, 360_000), 'Context ▰▱▱▱▱▱▱▱ · 40k to auto-compact');
  assert.equal(ctx(100, 400_000), 'Context ▱▱▱▱▱▱▱▱ · 0k to auto-compact');
  // O limite calculado nunca passa da janela do modelo; janela inválida não conta.
  assert.equal(ctx(2, 5_000, 200_000), 'Context ▰▰▰▰▰▰▰▱ · 195k to auto-compact');
  assert.equal(ctx(50, 200_000, 1_000_000), 'Context ▰▰▰▰▱▱▱▱ · 200k to auto-compact');
  for (const t of [undefined, null, 0, 100, 'x', NaN]) assert.equal(ctx(50, 200_000, t), 'Context ▰▰▰▰▱▱▱▱ · 200k to auto-compact', String(t));
  // Sem os tokens, ou com uso abaixo de 1%, não dá para saber o limite.
  for (const n of [undefined, null, 0, -5, NaN, Infinity, '112000', {}]) assert.equal(ctx(56, n), 'Context ▰▰▰▰▱▱▱▱ · 44% left', String(n));
  assert.equal(ctx(0, 900), 'Context ▰▰▰▰▰▰▰▰ · 100% left');
});

test('sem dado, o segmento some em vez de mostrar —', () => {
  assert.equal(barra({}), 'Opus 5.6 · Effort: high');
  assert.equal(barra({ context_window: { used_percentage: null }, prompt_cache: { hit_ratio: null } }), 'Opus 5.6 · Effort: high');
});

test('cache saudável mostra só o acerto', () => {
  assert.equal(cache(quente), `Cache 95%`);
  // Sem acerto e longe de vencer, não há o que dizer; perto, a validade aparece sozinha.
  assert.equal(barra({ prompt_cache: { ...quente, hit_ratio: null } }), 'Opus 5.6 · Effort: high');
  assert.equal(cache({ ...quente, hit_ratio: null, expires_at: em(8) }), 'Cache expires in 8 min');
});

test('o acerto aparece sempre, com ou sem perda', () => {
  assert.equal(cache({ ...quente, hit_ratio: 0.8 }), `Cache 80%`);
  assert.equal(cache({ ...quente, hit_ratio: 0.79 }), `Cache 79%`);
  // Visto ao vivo: na primeira resposta de toda sessão o acerto é baixo e não
  // houve perda nenhuma (`misses` 0): o número aparece, sem cor de alerta.
  assert.equal(cache({ ...quente, hit_ratio: 0.47, misses: 0 }), `Cache 47%`);
  assert.equal(cache({ ...quente, hit_ratio: 0.47, misses: 1 }), `Cache 47%`);
  const faixas = { cache: { amarelo: 50, verde: 97 } };
  assert.equal(cache(quente, { faixas }), `Cache 95%`);
});

test('Cache vencido diz quanto a próxima mensagem regrava', () => {
  assert.equal(cache({ ...quente, warm: false, expires_at: em(-5) }), 'Cache expired · rewrites 112k');
  // A hora manda, mesmo com warm de uma leitura antiga; no instante exato já venceu.
  assert.equal(cache({ ...quente, expires_at: agoraS }), 'Cache expired · rewrites 112k');
  assert.equal(cache({ ...quente, expires_at: agoraS + 1 }), 'Cache 95% · expires in 1 min');
  assert.equal(cache({ ...quente, expires_at: em(-5), recache_tokens_if_cold: null }), 'Cache expired');
});

test('sem validade (Claude Code antigo ou resposta sem cache) fica o acerto', () => {
  assert.equal(cache({ hit_ratio: 0.95 }), 'Cache 95%');
  assert.equal(cache({ warm: false, expires_at: null, hit_ratio: 0.3 }), 'Cache 30%');
  // Validade em outra unidade ou absurda: não inventa hora.
  for (const v of ['x', NaN, -1, 0, agoraMs, em(25 * 60)]) assert.equal(cache({ hit_ratio: 0.95, expires_at: v }), 'Cache 95%', String(v));
  assert.equal(formatarBarra({ entrada: { ...base, prompt_cache: quente }, cor: false }), 'Opus 5.6 · Effort: high\nCache 95%');
});

test('o vencimento aparece só quando falta pouco, em minutos', () => {
  assert.equal(cache({ ...quente, expires_at: em(10) + 1 }), 'Cache 95%');
  assert.equal(cache({ ...quente, expires_at: em(10) }), 'Cache 95% · expires in 10 min');
  assert.equal(cache({ ...quente, expires_at: em(7) + 1 }), 'Cache 95% · expires in 8 min');
  assert.equal(cache({ ...quente, ttl: '5m', expires_at: em(4) }), 'Cache 95%');
  assert.equal(cache({ ...quente, ttl: '5m', expires_at: em(1) }), 'Cache 95% · expires in 1 min');
});

test('projeto: nome da pasta no fim da linha de cima, limpo, e some com a caixa desligada', () => {
  const com = (workspace, op) => barra({ workspace }, op);
  assert.equal(com({ project_dir: 'E:\\Meus Projetos\\loja', current_dir: 'E:\\outra' }), 'Opus 5.6 · Effort: high │ loja');
  assert.equal(com({ project_dir: '/home/ana/loja/' }), 'Opus 5.6 · Effort: high │ loja');
  assert.equal(com({ current_dir: '/home/ana/api' }), 'Opus 5.6 · Effort: high │ api');
  assert.equal(com({ project_dir: '/x/a│b\x1b[31m▰' }), 'Opus 5.6 · Effort: high │ a b');
  assert.equal(com({ project_dir: `/x/${'n'.repeat(40)}` }), `Opus 5.6 · Effort: high │ ${'n'.repeat(24)}`);
  for (const w of [undefined, null, {}, { project_dir: 5 }, { project_dir: '/' }]) assert.equal(com(w), 'Opus 5.6 · Effort: high', JSON.stringify(w));
  assert.equal(com({ project_dir: '/x/loja' }, { partes: { projeto: false } }), 'Opus 5.6 · Effort: high');
});

test('terminal estreito: cada linha corta o seu; a de cima perde o projeto', () => {
  const dados = { workspace: { project_dir: `/x/${'p'.repeat(20)}` }, context_window: { used_percentage: 56 } };
  const cima = `Opus 5.6 · Effort: high │ ${'p'.repeat(20)}`;
  const baixo = 'Context ▰▰▰▰▱▱▱▱ · 44% left';
  assert.equal(barra(dados, { largura: cima.length + 4 }), `${cima}\n${baixo}`);
  assert.equal(barra(dados, { largura: cima.length + 3 }), `Opus 5.6 · Effort: high\n${baixo}`);
});

// Relato de 27/12: sessão aberta na pasta do usuário mostrava o nome da pasta.
test('na pasta do usuário vale o nome da sessão; em pasta de projeto, a pasta', () => {
  const com = (project_dir, session_name, casa) => barra({ workspace: { project_dir }, session_name }, { casa });
  assert.equal(com('C:\\Users\\ana', 'Loja nova', 'C:\\Users\\ana'), 'Opus 5.6 · Effort: high │ Loja nova');
  assert.equal(com('c:/users/ANA/', 'Loja nova', 'C:\\Users\\ana'), 'Opus 5.6 · Effort: high │ Loja nova');
  assert.equal(com('/home/ana', 'a│b\x1b[31m▰', '/home/ana'), 'Opus 5.6 · Effort: high │ a b');
  assert.equal(com('/home/ana', 'n'.repeat(60), '/home/ana'), `Opus 5.6 · Effort: high │ ${'n'.repeat(40)}`);
  for (const n of [undefined, null, '', 5, {}]) assert.equal(com('/home/ana', n, '/home/ana'), 'Opus 5.6 · Effort: high', String(n));
  assert.equal(com('/home/ana/loja', 'Outro nome', '/home/ana'), 'Opus 5.6 · Effort: high │ loja');
  for (const c of [undefined, null, 5, '']) assert.equal(com('/home/ana', 'x', c), 'Opus 5.6 · Effort: high │ ana', String(c));
  // O nome da sessão é escolha da pessoa: aparece mesmo citando o hadouken.
  assert.equal(barra({ workspace: { project_dir: '/home/ana' }, session_name: 'Ajuste no hadouken' }, { casa: '/home/ana', versao: '1.2.3', partes: { versao: true } }), '≡◉ HADOUKEN 1.2.3 │ Opus 5.6 · Effort: high │ Ajuste no hadouken');
});

test('ordem: hadouken, modelo e projeto em cima; ctx e cache embaixo', () => {
  const tudo = { workspace: { project_dir: '/x/loja' }, context_window: { used_percentage: 50, total_input_tokens: 200_000 }, prompt_cache: quente };
  assert.equal(barra(tudo, { versao: '1.2.3', partes: { versao: true } }), '≡◉ HADOUKEN 1.2.3 │ Opus 5.6 · Effort: high │ loja\nContext ▰▰▰▰▱▱▱▱ · 200k to auto-compact │ Cache 95%');
});

test('projeto com hadouken no nome não repete a marca da versão', () => {
  const com = (pasta, op) => barra({ workspace: { project_dir: `/x/${pasta}` } }, op);
  const versao = { versao: '1.2.3', partes: { versao: true } };
  for (const p of ['Claude Hadouken', 'claude-hadouken']) assert.equal(com(p, versao), '≡◉ HADOUKEN 1.2.3 │ Opus 5.6 · Effort: high', p);
  assert.equal(com('loja', versao), '≡◉ HADOUKEN 1.2.3 │ Opus 5.6 · Effort: high │ loja');
  assert.equal(com('Claude Hadouken'), 'Opus 5.6 · Effort: high │ Claude Hadouken');
});

test('figura: as mãos à esquerda das duas linhas, alinhadas; sem cor ou sem espaço, o símbolo', () => {
  const op = { versao: '1.2.3', partes: { versao: true }, cor: true };
  const dados = { context_window: { used_percentage: 56 } };
  const limpa = (s) => s.replace(/\x1b\[[\d;]+m/g, '');
  const cima = `${'█'.repeat(2)}▀██▀▀▄▀▀▀▄ HADOUKEN 1.2.3 │ Opus 5.6 · Effort: high`;
  const baixo = `${'█'.repeat(2)}▀██▄▄▀▀▀▀▀ Context ▰▰▰▰▱▱▱▱ · 44% left`;
  assert.equal(limpa(barra(dados, op)), `${cima}\n${baixo}`);
  // Sessão recém-aberta, ainda sem contexto nem cache: a figura já está inteira.
  assert.equal(limpa(barra({}, op)), `${cima}\n██▀██▄▄▀▀▀▀▀`);
  assert.equal(barra(dados, { ...op, cor: false }), '≡◉ HADOUKEN 1.2.3 │ Opus 5.6 · Effort: high\nContext ▰▰▰▰▱▱▱▱ · 44% left');
  assert.equal(limpa(barra(dados, { ...op, largura: cima.length + 4 })), `${cima}\n${baixo}`);
  assert.equal(barra(dados, { ...op, largura: cima.length + 3 }), '\x1b[38;5;27m≡\x1b[38;5;39m◉\x1b[0m HADOUKEN 1.2.3 │ Opus 5.6 · Effort: high\n\x1b[32mContext ▰▰▰▰▱▱▱▱ · 44% left\x1b[0m');
  // Sem a caixa da versão, nenhuma marca.
  assert.ok(!barra(dados, { ...op, partes: {} }).includes('█'));
});

test('largura: o símbolo entra na conta e um emoji vale duas colunas', () => {
  const op = { versao: '1.2.3', partes: { versao: true } };
  const com = (nome, largura) => barra({ workspace: { project_dir: `/x/${nome}` } }, { ...op, largura });
  const cheia = '≡◉ HADOUKEN 1.2.3 │ Opus 5.6 · Effort: high │ loja';
  assert.equal(com('loja', cheia.length + 4), cheia);
  assert.equal(com('loja', cheia.length + 3), '≡◉ HADOUKEN 1.2.3 │ Opus 5.6 · Effort: high');
  assert.equal(com('📁aj', cheia.length + 4), cheia.replace('loja', '📁aj'));
  assert.equal(com('📁aj', cheia.length + 3), '≡◉ HADOUKEN 1.2.3 │ Opus 5.6 · Effort: high');
});

test('cor do cache: verde, amarelo perto de vencer ou vencido, vermelho no acerto baixo', () => {
  const cor = (c) => /\x1b\[(\d+)mCache/.exec(cache(c, { cor: true }))?.[1];
  assert.equal(cor(quente), '32');
  assert.equal(cor({ ...quente, expires_at: em(10) + 1 }), '32');
  assert.equal(cor({ ...quente, expires_at: em(10) }), '33');
  assert.equal(cor({ ...quente, ttl: '5m', expires_at: em(4) }), '32');
  assert.equal(cor({ ...quente, ttl: '5m', expires_at: em(1) + 1 }), '32');
  assert.equal(cor({ ...quente, ttl: '5m', expires_at: em(1) }), '33');
  assert.equal(cor({ ...quente, expires_at: em(-5) }), '33');
  assert.equal(cor({ ...quente, hit_ratio: 0.6 }), '33');
  assert.equal(cor({ ...quente, hit_ratio: 0.2, misses: 0 }), '32');
  assert.equal(cor({ ...quente, hit_ratio: 0.2, expires_at: em(5) }), '31');
});

test('terminal estreito: sai a barrinha; número e aviso nunca', () => {
  const extra = { context_window: { used_percentage: 56, total_input_tokens: 112_000 }, prompt_cache: quente };
  const baixo = 'Context ▰▰▰▰▱▱▱▱ · 88k to auto-compact │ Cache 95%';
  const cheia = `Opus 5.6 · Effort: high\n${baixo}`;
  const minima = 'Opus 5.6 · Effort: high\nContext 88k │ Cache 95%';
  const com = (largura, op) => barra(extra, { largura, ...op });
  for (const l of [undefined, null, 0, NaN, 'x', baixo.length + 4]) assert.equal(com(l), cheia, String(l));
  assert.equal(com(baixo.length + 3), minima);
  assert.equal(com(10), minima);
  assert.equal(com(10, { guarda: 'guarda: 7d' }), `${minima} │ guarda: 7d`);
  // As cores não ocupam coluna.
  assert.ok(com(baixo.length + 4, { cor: true }).includes('▰'));
});

test('versão fora do padrão; quem marcou a caixa continua vendo', () => {
  assert.equal(barra({}, { versao: '0.9.8' }), 'Opus 5.6 · Effort: high');
  assert.equal(barra({}, { versao: '0.9.8', partes: { versao: true } }), '≡◉ HADOUKEN 0.9.8 │ Opus 5.6 · Effort: high');
});
