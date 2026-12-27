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
const cache = (c, op) => barra({ prompt_cache: c }, op).replace('Opus 5.6·high', '').replace(/^ │ /, '');
const quente = { warm: true, ttl: '1h', expires_at: em(40), hit_ratio: 0.95, recache_tokens_if_cold: 112_400 };

test('ctx é contagem regressiva: tokens que faltam até o resumo automático', () => {
  const ctx = (usado, total, tamanho) => barra({ context_window: { used_percentage: usado, total_input_tokens: total, context_window_size: tamanho } }).split(' │ ')[1];
  assert.equal(ctx(10, 40_000), 'ctx ▰▰▰▰▰▰▰▱ restam 360k');
  assert.equal(ctx(50, 200_000), 'ctx ▰▰▰▰▱▱▱▱ restam 200k');
  assert.equal(ctx(90, 360_000), 'ctx ▰▱▱▱▱▱▱▱ restam 40k');
  assert.equal(ctx(100, 400_000), 'ctx ▱▱▱▱▱▱▱▱ restam 0k');
  // O limite calculado nunca passa da janela do modelo; janela inválida não conta.
  assert.equal(ctx(2, 5_000, 200_000), 'ctx ▰▰▰▰▰▰▰▱ restam 195k');
  assert.equal(ctx(50, 200_000, 1_000_000), 'ctx ▰▰▰▰▱▱▱▱ restam 200k');
  for (const t of [undefined, null, 0, 100, 'x', NaN]) assert.equal(ctx(50, 200_000, t), 'ctx ▰▰▰▰▱▱▱▱ restam 200k', String(t));
  // Sem os tokens, ou com uso abaixo de 1%, não dá para saber o limite.
  for (const n of [undefined, null, 0, -5, NaN, Infinity, '112000', {}]) assert.equal(ctx(56, n), 'ctx ▰▰▰▰▱▱▱▱ 44% livre', String(n));
  assert.equal(ctx(0, 900), 'ctx ▰▰▰▰▰▰▰▰ 100% livre');
});

test('sem dado, o segmento some em vez de mostrar —', () => {
  assert.equal(barra({}), 'Opus 5.6·high');
  assert.equal(barra({ context_window: { used_percentage: null }, prompt_cache: { hit_ratio: null } }), 'Opus 5.6·high');
});

test('cache saudável mostra só o acerto', () => {
  assert.equal(cache(quente), `cache 95%`);
  // Sem acerto e longe de vencer, não há o que dizer; perto, a validade aparece sozinha.
  assert.equal(barra({ prompt_cache: { ...quente, hit_ratio: null } }), 'Opus 5.6·high');
  assert.equal(cache({ ...quente, hit_ratio: null, expires_at: em(8) }), 'cache vence em 8 min');
});

test('o acerto aparece sempre, com ou sem perda', () => {
  assert.equal(cache({ ...quente, hit_ratio: 0.8 }), `cache 80%`);
  assert.equal(cache({ ...quente, hit_ratio: 0.79 }), `cache 79%`);
  // Visto ao vivo: na primeira resposta de toda sessão o acerto é baixo e não
  // houve perda nenhuma (`misses` 0): o número aparece, sem cor de alerta.
  assert.equal(cache({ ...quente, hit_ratio: 0.47, misses: 0 }), `cache 47%`);
  assert.equal(cache({ ...quente, hit_ratio: 0.47, misses: 1 }), `cache 47%`);
  const faixas = { cache: { amarelo: 50, verde: 97 } };
  assert.equal(cache(quente, { faixas }), `cache 95%`);
});

test('cache vencido diz quanto a próxima mensagem regrava', () => {
  assert.equal(cache({ ...quente, warm: false, expires_at: em(-5) }), 'cache vencido · regrava 112k');
  // A hora manda, mesmo com warm de uma leitura antiga; no instante exato já venceu.
  assert.equal(cache({ ...quente, expires_at: agoraS }), 'cache vencido · regrava 112k');
  assert.equal(cache({ ...quente, expires_at: agoraS + 1 }), 'cache 95% · vence em 1 min');
  assert.equal(cache({ ...quente, expires_at: em(-5), recache_tokens_if_cold: null }), 'cache vencido');
});

test('sem validade (Claude Code antigo ou resposta sem cache) fica o acerto', () => {
  assert.equal(cache({ hit_ratio: 0.95 }), 'cache 95%');
  assert.equal(cache({ warm: false, expires_at: null, hit_ratio: 0.3 }), 'cache 30%');
  // Validade em outra unidade ou absurda: não inventa hora.
  for (const v of ['x', NaN, -1, 0, agoraMs, em(25 * 60)]) assert.equal(cache({ hit_ratio: 0.95, expires_at: v }), 'cache 95%', String(v));
  assert.equal(formatarBarra({ entrada: { ...base, prompt_cache: quente }, cor: false }), 'Opus 5.6·high │ cache 95%');
});

test('o vencimento aparece só quando falta pouco, em minutos', () => {
  assert.equal(cache({ ...quente, expires_at: em(10) + 1 }), 'cache 95%');
  assert.equal(cache({ ...quente, expires_at: em(10) }), 'cache 95% · vence em 10 min');
  assert.equal(cache({ ...quente, expires_at: em(7) + 1 }), 'cache 95% · vence em 8 min');
  assert.equal(cache({ ...quente, ttl: '5m', expires_at: em(4) }), 'cache 95%');
  assert.equal(cache({ ...quente, ttl: '5m', expires_at: em(1) }), 'cache 95% · vence em 1 min');
});

test('projeto: nome da pasta no começo, limpo, e some com a caixa desligada', () => {
  const com = (workspace, op) => barra({ workspace }, op);
  assert.equal(com({ project_dir: 'E:\\Meus Projetos\\loja', current_dir: 'E:\\outra' }), 'loja │ Opus 5.6·high');
  assert.equal(com({ project_dir: '/home/ana/loja/' }), 'loja │ Opus 5.6·high');
  assert.equal(com({ current_dir: '/home/ana/api' }), 'api │ Opus 5.6·high');
  assert.equal(com({ project_dir: '/x/a│b\x1b[31m▰' }), 'a b │ Opus 5.6·high');
  assert.equal(com({ project_dir: `/x/${'n'.repeat(40)}` }), `${'n'.repeat(24)} │ Opus 5.6·high`);
  for (const w of [undefined, null, {}, { project_dir: 5 }, { project_dir: '/' }]) assert.equal(com(w), 'Opus 5.6·high', JSON.stringify(w));
  assert.equal(com({ project_dir: '/x/loja' }, { partes: { projeto: false } }), 'Opus 5.6·high');
});

test('terminal estreito: o projeto é o primeiro a sair', () => {
  const dados = { workspace: { project_dir: '/x/loja' }, context_window: { used_percentage: 56 } };
  const cheia = 'loja │ Opus 5.6·high │ ctx ▰▰▰▰▱▱▱▱ 44% livre';
  assert.equal(barra(dados, { largura: cheia.length + 4 }), cheia);
  assert.equal(barra(dados, { largura: cheia.length + 3 }), 'Opus 5.6·high │ ctx ▰▰▰▰▱▱▱▱ 44% livre');
});

test('ordem: hadouken, projeto, modelo, ctx e cache', () => {
  const tudo = { workspace: { project_dir: '/x/loja' }, context_window: { used_percentage: 50, total_input_tokens: 200_000 }, prompt_cache: quente };
  assert.equal(barra(tudo, { versao: '1.2.3', partes: { versao: true } }), '≡◉ HADOUKEN 1.2.3 │ loja │ Opus 5.6·high │ ctx ▰▰▰▰▱▱▱▱ restam 200k │ cache 95%');
});

test('projeto com hadouken no nome não repete a marca da versão', () => {
  const com = (pasta, op) => barra({ workspace: { project_dir: `/x/${pasta}` } }, op);
  const versao = { versao: '1.2.3', partes: { versao: true } };
  for (const p of ['Claude Hadouken', 'claude-hadouken']) assert.equal(com(p, versao), '≡◉ HADOUKEN 1.2.3 │ Opus 5.6·high', p);
  assert.equal(com('loja', versao), '≡◉ HADOUKEN 1.2.3 │ loja │ Opus 5.6·high');
  assert.equal(com('Claude Hadouken'), 'Claude Hadouken │ Opus 5.6·high');
});

test('símbolo: bola azul com rastro antes da versão, sem contar as cores na largura', () => {
  const op = { versao: '1.2.3', partes: { versao: true } };
  assert.equal(barra({}, op), '≡◉ HADOUKEN 1.2.3 │ Opus 5.6·high');
  assert.equal(barra({}, { ...op, cor: true }), '\x1b[38;5;27m≡\x1b[38;5;39m◉\x1b[0m HADOUKEN 1.2.3 │ Opus 5.6·high');
  const dados = { context_window: { used_percentage: 56 } };
  const cheia = barra(dados, op);
  assert.ok(barra(dados, { ...op, cor: true, largura: cheia.length + 4 }).includes('▰'));
});

test('cor do cache: verde, amarelo perto de vencer ou vencido, vermelho no acerto baixo', () => {
  const cor = (c) => /\x1b\[(\d+)mcache/.exec(cache(c, { cor: true }))?.[1];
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
  const cheia = 'Opus 5.6·high │ ctx ▰▰▰▰▱▱▱▱ restam 88k │ cache 95%';
  const minima = 'Opus 5.6·high │ ctx restam 88k │ cache 95%';
  const com = (largura, op) => barra(extra, { largura, ...op });
  for (const l of [undefined, null, 0, NaN, 'x', cheia.length + 4]) assert.equal(com(l), cheia, String(l));
  assert.equal(com(cheia.length + 3), minima);
  assert.equal(com(10), minima);
  assert.equal(com(10, { guarda: 'guarda: 7d' }), `${minima} │ guarda: 7d`);
  // As cores não ocupam coluna.
  assert.ok(com(cheia.length + 4, { cor: true }).includes('▰'));
});

test('versão fora do padrão; quem marcou a caixa continua vendo', () => {
  assert.equal(barra({}, { versao: '0.9.8' }), 'Opus 5.6·high');
  assert.equal(barra({}, { versao: '0.9.8', partes: { versao: true } }), '≡◉ HADOUKEN 0.9.8 │ Opus 5.6·high');
});
