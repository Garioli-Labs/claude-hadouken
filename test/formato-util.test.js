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

test('ctx mostra os tokens ao lado do percentual', () => {
  const ctx = (n) => barra({ context_window: { used_percentage: 56, total_input_tokens: n } }).split(' │ ')[1];
  assert.equal(ctx(112_999), 'ctx ▰▰▰▰▱▱▱▱ 56% · 112k');
  assert.equal(ctx(1000), 'ctx ▰▰▰▰▱▱▱▱ 56% · 1k');
  assert.equal(ctx(1_250_000), 'ctx ▰▰▰▰▱▱▱▱ 56% · 1250k');
  for (const n of [undefined, null, 0, 999, -5, NaN, Infinity, '112000', {}]) assert.equal(ctx(n), 'ctx ▰▰▰▰▱▱▱▱ 56%', String(n));
});

test('sem dado, o segmento some em vez de mostrar —', () => {
  assert.equal(barra({}), 'Opus 5.6·high');
  assert.equal(barra({ context_window: { used_percentage: null }, prompt_cache: { hit_ratio: null } }), 'Opus 5.6·high');
});

test('cache saudável mostra o acerto e até que horas vale', () => {
  assert.equal(cache(quente), `cache 95% · até ${horaLocal(em(40))}`);
  // Acerto ausente não atrapalha a validade.
  assert.equal(cache({ ...quente, hit_ratio: null }), `cache até ${horaLocal(em(40))}`);
});

test('o acerto aparece sempre, com ou sem perda', () => {
  assert.equal(cache({ ...quente, hit_ratio: 0.8 }), `cache 80% · até ${horaLocal(em(40))}`);
  assert.equal(cache({ ...quente, hit_ratio: 0.79 }), `cache 79% · até ${horaLocal(em(40))}`);
  // Visto ao vivo: na primeira resposta de toda sessão o acerto é baixo e não
  // houve perda nenhuma (`misses` 0): o número aparece, sem cor de alerta.
  assert.equal(cache({ ...quente, hit_ratio: 0.47, misses: 0 }), `cache 47% · até ${horaLocal(em(40))}`);
  assert.equal(cache({ ...quente, hit_ratio: 0.47, misses: 1 }), `cache 47% · até ${horaLocal(em(40))}`);
  const faixas = { cache: { amarelo: 50, verde: 97 } };
  assert.equal(cache(quente, { faixas }), `cache 95% · até ${horaLocal(em(40))}`);
});

test('cache vencido diz quanto a próxima mensagem regrava', () => {
  assert.equal(cache({ ...quente, warm: false, expires_at: em(-5) }), 'cache vencido · regrava 112k');
  // A hora manda, mesmo com warm de uma leitura antiga; no instante exato já venceu.
  assert.equal(cache({ ...quente, expires_at: agoraS }), 'cache vencido · regrava 112k');
  assert.equal(cache({ ...quente, expires_at: agoraS + 1 }), `cache 95% · até ${horaLocal(agoraS + 1)}`);
  assert.equal(cache({ ...quente, expires_at: em(-5), recache_tokens_if_cold: null }), 'cache vencido');
});

test('sem validade (Claude Code antigo ou resposta sem cache) fica o acerto', () => {
  assert.equal(cache({ hit_ratio: 0.95 }), 'cache 95%');
  assert.equal(cache({ warm: false, expires_at: null, hit_ratio: 0.3 }), 'cache 30%');
  // Validade em outra unidade ou absurda: não inventa hora.
  for (const v of ['x', NaN, -1, 0, agoraMs, em(25 * 60)]) assert.equal(cache({ hit_ratio: 0.95, expires_at: v }), 'cache 95%', String(v));
  assert.equal(formatarBarra({ entrada: { ...base, prompt_cache: quente }, cor: false }), 'Opus 5.6·high │ cache 95%');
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

test('terminal estreito: sai a barrinha, depois os tokens; número e aviso nunca', () => {
  const extra = { context_window: { used_percentage: 56, total_input_tokens: 112_000 }, prompt_cache: quente };
  const h = horaLocal(em(40));
  const cheia = `Opus 5.6·high │ ctx ▰▰▰▰▱▱▱▱ 56% · 112k │ cache 95% · até ${h}`;
  const semBarrinha = `Opus 5.6·high │ ctx 56% · 112k │ cache 95% · até ${h}`;
  const minima = `Opus 5.6·high │ ctx 56% │ cache 95% · até ${h}`;
  const com = (largura, op) => barra(extra, { largura, ...op });
  for (const l of [undefined, null, 0, NaN, 'x', cheia.length + 4]) assert.equal(com(l), cheia, String(l));
  assert.equal(com(cheia.length + 3), semBarrinha);
  assert.equal(com(semBarrinha.length + 4), semBarrinha);
  assert.equal(com(semBarrinha.length + 3), minima);
  assert.equal(com(10), minima);
  assert.equal(com(10, { guarda: 'guarda: 7d' }), `${minima} │ guarda: 7d`);
  // As cores não ocupam coluna.
  assert.ok(com(cheia.length + 4, { cor: true }).includes('▰'));
});

test('versão fora do padrão; quem marcou a caixa continua vendo', () => {
  assert.equal(barra({}, { versao: '0.9.8' }), 'Opus 5.6·high');
  assert.equal(barra({}, { versao: '0.9.8', partes: { versao: true } }), 'Opus 5.6·high │ hadouken 0.9.8');
});
