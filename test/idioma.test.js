import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { detectarIdioma, guardarIdiomaDoSistema, idiomaEfetivo, semIdiomaGuardado } from '../src/idioma.js';
import { textosDaBarra } from '../src/textos-barra.js';
import { formatarBarra } from '../src/formato.js';
import { segmentoBarra } from '../src/guarda/mensagens.js';
import { montarBarra } from '../src/saude/faixas.js';
import { barraDaConfig, lerConfiguracao, validar } from '../src/config/ler.js';
import { lerPedidoConfig } from '../src/config/pedido.js';
import * as mensagens from '../src/config/mensagens.js';
import { gravarConfiguracao } from '../src/config/gravar.js';
import { versaoConfig } from '../src/config/trava.js';
import { ITEM } from '../src/config/tabela.js';

const pasta = (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk idioma '));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
};
const intl = (locale) => ({ DateTimeFormat: () => ({ resolvedOptions: () => ({ locale }) }) });
const EN = { LANG: 'en_US.UTF-8' };

test('idioma do computador: português só para pt; o resto é inglês; LANG é reserva', () => {
  for (const l of ['pt-BR', 'pt-PT', 'pt']) assert.equal(detectarIdioma(EN, intl(l)), 'pt', l);
  for (const l of ['en-US', 'es-ES', 'ptx']) assert.equal(detectarIdioma({ LANG: 'pt_BR.UTF-8' }, intl(l)), 'en', l);
  // Node sem ICU não tem Intl.
  assert.equal(detectarIdioma({ LANG: 'pt_BR.UTF-8' }, null), 'pt');
  assert.equal(detectarIdioma({ LC_ALL: 'C', LANG: 'pt_BR.UTF-8' }, null), 'en');
  assert.equal(detectarIdioma({}, null), 'en');
});

test('a barra lê o idioma guardado; escolha da pessoa vence; arquivo ruim cai na reserva', (t) => {
  const d = pasta(t);
  assert.equal(idiomaEfetivo(d, 'sistema', EN), 'en');
  assert.equal(semIdiomaGuardado(d), true);
  guardarIdiomaDoSistema(d, () => 'pt');
  assert.equal(idiomaEfetivo(d, 'sistema', EN), 'pt');
  assert.equal(semIdiomaGuardado(d), false);
  assert.equal(idiomaEfetivo(d, undefined, EN), 'pt');
  assert.equal(idiomaEfetivo(d, 'en', EN), 'en');
  guardarIdiomaDoSistema(d, () => 'en');
  assert.equal(idiomaEfetivo(d, 'sistema', { LANG: 'pt_BR' }), 'en');
  fs.writeFileSync(path.join(d, 'idioma.json'), '{"sistema":"fr"}');
  assert.equal(idiomaEfetivo(d, 'sistema', EN), 'en');
  assert.equal(idiomaEfetivo(null, 'pt', EN), 'pt');
  assert.equal(idiomaEfetivo(null, 'sistema', EN), 'en');
});

test('os dois idiomas têm os mesmos textos', () => {
  const chaves = (o) => Object.entries(o).flatMap(([k, v]) => (v !== null && typeof v === 'object' ? chaves(v).map((c) => `${k}.${c}`) : [`${k}:${typeof v}`])).sort();
  assert.deepEqual(chaves(textosDaBarra('pt')), chaves(textosDaBarra('en')));
  assert.equal(textosDaBarra(undefined), textosDaBarra('en'));
});

const agoraMs = Date.UTC(2026, 11, 27, 15);
const em = (min) => agoraMs / 1000 + min * 60;
const barra = (extra, op) => formatarBarra({
  entrada: { model: { display_name: 'Opus 5.6' }, effort: { level: 'medium' }, workspace: { project_dir: '/x/loja' }, ...extra },
  cor: false, agoraMs, partes: { versao: true }, versao: '1.0.0', idioma: 'pt', ...op,
});
const cache = { hit_ratio: 0.96, ttl: '1h', expires_at: em(50) };

test('barra em português', () => {
  const ctx = { used_percentage: 74, total_input_tokens: 148_000 };
  assert.equal(barra({ context_window: ctx, prompt_cache: cache }), '≡≡≡◉ HADOUKEN 1.0.0 │ Opus 5.6 · Esforço: médio │ Projeto: loja\nContexto ▰▰▱▱▱▱▱▱ · 52k até auto-compactar │ Cache 96%');
  assert.match(barra({ context_window: { used_percentage: 56 } }), /Contexto ▰+▱+ · 44% livre$/);
  assert.match(barra({ prompt_cache: { ...cache, expires_at: em(8) } }), /Cache 96% · vence em 8 min$/);
  assert.match(barra({ prompt_cache: { ...cache, expires_at: em(-5) }, context_window: ctx }), /Cache vencido/);
  for (const [nivel, nome] of [['low', 'baixo'], ['high', 'alto'], ['xhigh', 'muito alto'], ['max', 'máximo']]) assert.ok(barra({ effort: { level: nivel } }).includes(`Esforço: ${nome} │`), nivel);
  assert.ok(barra({}, { marca: '↑ effort high' }).includes('↑ esforço alto'));
  assert.ok(barra({}, { marca: '↑ effort high', idioma: 'en' }).includes('↑ effort high'));
});

test('avisos da guarda e da saúde seguem o idioma; sem ele, português', () => {
  const en = textosDaBarra('en');
  assert.equal(segmentoBarra({ status: 'sem-marca' }, agoraMs), segmentoBarra({ status: 'sem-marca' }, agoraMs, textosDaBarra('pt')));
  const fora = { disco: { nivel: 2, valor: 3 * 1024 ** 3 } };
  assert.match(montarBarra(fora, true), /^PC: disco 3 GB, leve$/);
  assert.match(montarBarra(fora, true, en.saude), /^PC: disk 3 GB, light$/);
});

test('geral.idioma: lê, valida e recusa o que não está na lista', (t) => {
  const d = pasta(t);
  const lido = () => lerConfiguracao(d).itens.find((i) => i.id === 'geral.idioma').valor;
  const gravar = (idioma) => gravarConfiguracao(d, { 'geral.idioma': idioma }, { versao: versaoConfig(d), agoraMs: Date.now() });
  assert.equal(lido(), 'sistema');
  assert.equal(gravar('en').ok, true);
  assert.equal(lido(), 'en');
  assert.equal(barraDaConfig(d).idioma, 'en');
  for (const ruim of ['fr', 'toString', true, 1, null, ['pt']]) assert.notEqual(gravar(ruim).ok, true, String(ruim));
  assert.equal(lido(), 'en');
  fs.writeFileSync(path.join(d, 'config.json'), '{"geral":{"idioma":"fr"}}');
  assert.equal(lido(), 'sistema');
  assert.equal(validar({ 'geral.idioma': 'fr' }, lerConfiguracao(d)).erros[0].texto, 'Idioma da barra e do Hadouken Ensina precisa ser sistema, pt, en');
});

test('geral.idioma pelo comando digitado', () => {
  assert.deepEqual(lerPedidoConfig('geral.idioma pt'), { acao: 'gravar', id: 'geral.idioma', valor: 'pt' });
  for (const ruim of ['fr', '1', 'liga', 'constructor']) assert.equal(lerPedidoConfig(`geral.idioma ${ruim}`).acao, 'invalido', ruim);
  assert.equal(mensagens.gravado(ITEM['geral.idioma'], 'pt', false), 'hadouken: Idioma da barra e do Hadouken Ensina agora é português.');
  assert.match(mensagens.tabela([{ ...ITEM['geral.idioma'], valor: 'en', aperto: null }], [], 'config'), /\| inglês \| o do sistema \| sistema\/pt\/en \| — \|/);
});
