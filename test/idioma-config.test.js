import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARQ_AFROUXADA_AVISAR, avisoAfrouxadas, registrarAfrouxada } from '../src/config/afrouxada.js';
import { executarPedidoConfig } from '../src/config/comando.js';
import { lerConfiguracao, validar } from '../src/config/ler.js';
import * as msg from '../src/config/mensagens.js';
import { ITEM, ITENS } from '../src/config/tabela.js';
import { textoPlano } from '../src/conta/plano.js';
import { esquecerIdioma, idiomaAtual } from '../src/idioma-textos.js';
import { foraDasMarcas } from './textos-do-codigo.js';

// A área config inteira no idioma da pessoa (v1.0.1): a tabela, as respostas,
// os avisos, o aviso de config afrouxada e o plano.

const AGORA = Date.UTC(2026, 11, 18, 12, 0, 0);
const painelCli = fileURLToPath(new URL('../src/painel-cli.js', import.meta.url));

const pasta = (t, config) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk idioma config '));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  if (config !== undefined) fs.writeFileSync(path.join(d, 'config.json'), typeof config === 'string' ? config : JSON.stringify(config));
  return d;
};

// Roda o teste num idioma e devolve o ambiente como estava.
const noIdioma = (t, idioma, dir) => {
  const antes = { HADOUKEN_IDIOMA: process.env.HADOUKEN_IDIOMA, HADOUKEN_HOME: process.env.HADOUKEN_HOME };
  t.after(() => {
    for (const [k, v] of Object.entries(antes)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    esquecerIdioma();
  });
  if (idioma === null) delete process.env.HADOUKEN_IDIOMA;
  else process.env.HADOUKEN_IDIOMA = idioma;
  process.env.HADOUKEN_HOME = dir;
  esquecerIdioma();
};

const pedir = (dir, args, extra = {}) => executarPedidoConfig({ dir, comando: 'config', args, agoraMs: AGORA, superficie: 'terminal', ...extra });

// Cada resposta da área, numa pasta com itens inválidos para os avisos saírem.
async function saidas(t) {
  const dir = pasta(t, { barra: { ctx: { amarelo: 90, vermelho: 50 }, cache: { amarelo: 'x' }, mostrar: { modelo: 1 } } });
  const textos = [];
  const juntar = async (args, extra) => textos.push(await pedir(dir, args, extra));
  await juntar('');
  await juntar('', { comando: 'limites' });
  await juntar('guarda.teto7d 80');
  await juntar('guarda.teto7d 95', { superficie: 'mobile' });
  await juntar('guarda.teto7d padrao');
  await juntar('padrao');
  await juntar('padrao', { comando: 'limites' });
  await juntar('nada disso');
  await juntar('nada disso', { comando: 'limites' });
  await juntar('guarda.ligada 3', { comando: 'limites' });
  await juntar('aprendizado.ligado liga');
  await juntar('agentes');
  await juntar('agentes revisor off');
  await juntar('agentes revisor padrao');
  await juntar('janela');
  await juntar('janela off');
  await juntar('modelos');
  await juntar('projeto', { cwd: dir });
  await juntar('projeto');
  textos.push(...lerConfiguracao(pasta(t, '{')).avisos);
  textos.push(...lerConfiguracao(dir).avisos);
  const lido = lerConfiguracao(dir);
  for (const mudancas of [null, { nada: 1 }, { 'guarda.teto7d': 1 }, { 'guarda.ligada': 1 }, { 'geral.idioma': 'fr' }, { 'barra.ctx.amarelo': 90, 'barra.ctx.vermelho': 50 }, { 'guarda.liberacao.padraoH': 9, 'guarda.liberacao.maxH': 1 }]) {
    textos.push(...validar(mudancas, lido).erros.map((e) => e.texto));
  }
  const r = registrarAfrouxada(dir, 'terminal', 'janela', AGORA);
  assert.equal(r.ok, true);
  textos.push(avisoAfrouxadas(dir));
  fs.writeFileSync(path.join(dir, ARQ_AFROUXADA_AVISAR), '{');
  textos.push(avisoAfrouxadas(dir), textoPlano('max'), textoPlano(null));
  for (const i of ITENS) textos.push(i.rotulo, ...Object.values(i.opcoes ?? {}));
  return textos;
}

// O que fica em português por regra: comandos, ids, nomes, unidades e o que se digita.
const FICA = [
  ...ITENS.map((i) => i.id).sort((a, b) => b.length - a.length),
  'hadouken', 'sistema/pt/en', 'liga/desliga', 'mecanico', 'revisor', 'auditor', 'busca', 'varredor', 'redator', 'pesquisa', 'implementador-mecanico', 'implementador', 'e2e',
  'sonnet', 'haiku', 'opus', 'fable', 'low', 'medium', 'high', 'xhigh', 'max', 'min', 'ms', 'GB', 'MB', '°C',
];
const sobra = (texto) => {
  let fora = foraDasMarcas(texto).replace(/\/hadouken:[a-z]+/g, ' ');
  for (const palavra of FICA) fora = fora.split(palavra).join(' ');
  return fora.match(/[A-Za-zÀ-ÿ]{2,}/g) ?? [];
};

test('em idioma de prova nada da área sai fora de T', async (t) => {
  noIdioma(t, 'prova', pasta(t));
  for (const texto of await saidas(t)) assert.deepEqual(sobra(texto), [], texto);
});

test('em inglês não sobra palavra com acento nem rótulo em português', async (t) => {
  noIdioma(t, 'pt', pasta(t));
  const rotulos = ITENS.map((i) => i.rotulo);
  process.env.HADOUKEN_IDIOMA = 'en';
  for (const texto of await saidas(t)) assert.doesNotMatch(texto, /[ãõáàâéêíóôúç]/i, texto);
  assert.deepEqual(ITENS.filter((i, n) => i.rotulo === rotulos[n]).map((i) => i.id), []);
});

test('frases em inglês', async (t) => {
  const dir = pasta(t);
  noIdioma(t, 'en', dir);
  assert.equal(await pedir(dir, 'guarda.teto7d 80'), 'hadouken: Weekly limit is now 80 %.');
  assert.equal(await pedir(dir, 'nada disso'), 'hadouken: nothing changed. Usage: /hadouken:config [<item> <value> | <item> padrao | padrao | agentes … | janela … | projeto … | modelos …].');
  assert.equal(validar({ 'guarda.teto7d': 1 }, lerConfiguracao(dir)).erros[0].texto, 'Weekly limit out of range 50–100');
  assert.equal(textoPlano('max'), 'Max (from Claude Code)');
  assert.equal(ITEM['guarda.liberacao.tetoPontos7d'].unidade, 'points');
});

test('gravar geral.idioma responde já no idioma novo', async (t) => {
  const dir = pasta(t);
  noIdioma(t, null, dir);
  assert.equal(idiomaAtual(), 'pt');
  assert.equal(await pedir(dir, 'geral.idioma en'), 'hadouken: Hadouken language is now English.');
  assert.equal(await pedir(dir, 'geral.idioma padrao'), 'hadouken: Idioma do Hadouken voltou ao padrão (o do sistema).');
});

test('voltar tudo ao padrão também responde já no idioma que vale depois', async (t) => {
  const dir = pasta(t);
  noIdioma(t, null, dir);
  await pedir(dir, 'geral.idioma en');
  assert.equal(idiomaAtual(), 'en');
  assert.equal(await pedir(dir, 'padrao'), 'hadouken: tudo voltou ao padrão, menos o aprendizado (/hadouken:aprender) e o que você desligou só num projeto (/hadouken:config projeto).');
});

test('os cinco textos que os ganchos leem como constante têm a versão traduzida', (t) => {
  noIdioma(t, 'pt', pasta(t));
  assert.equal(msg.naoGravado(), msg.NAO_GRAVADO);
  assert.equal(msg.recusadoEntrypoint(), msg.RECUSADO_ENTRYPOINT);
  assert.equal(msg.recusadoOrigem(), msg.RECUSADO_ORIGEM);
  assert.equal(msg.configRecusadoEntrypoint(), msg.CONFIG_RECUSADO_ENTRYPOINT);
  assert.equal(msg.configRecusadoOrigem(), msg.CONFIG_RECUSADO_ORIGEM);
});

test('o painel-cli diz o idioma à janela: pt ou en, e prova vira pt', (t) => {
  const dir = pasta(t);
  noIdioma(t, 'pt', dir);
  for (const [idioma, esperado] of [['pt', 'pt'], ['en', 'en'], ['prova', 'pt']]) {
    const r = spawnSync(process.execPath, [painelCli, 'ler', '{}'], {
      env: { ...process.env, HADOUKEN_IDIOMA: idioma, HADOUKEN_HOME: dir, HADOUKEN_SEM_PAINEL: '1', CLAUDE_CONFIG_DIR: dir }, encoding: 'utf8', timeout: 15_000,
    });
    assert.equal(JSON.parse(r.stdout).idioma, esperado, idioma);
  }
});

// A janela corta do rótulo o que o título da seção já diz (hooks/painel-grade.ts,
// `tira` e `tiraEn`); os rótulos em inglês vêm do dicionário daqui.
test('o tiraEn da janela é o começo do rótulo em inglês de cada ajuste que o tira corta', (t) => {
  const fonte = fs.readFileSync(new URL('../hooks/painel-grade.ts', import.meta.url), 'utf8');
  const pares = [...fonte.matchAll(/tira: '([^']+)', tiraEn: '([^']+)' \}/g)].map(([, pt, en]) => ({ pt, en }));
  assert.equal(pares.length, [...fonte.matchAll(/\btira: '/g)].length);
  assert.ok(pares.length >= 3, `li ${pares.length} pares`);
  noIdioma(t, 'pt', pasta(t));
  const rotulos = ITENS.map((i) => i.rotulo);
  process.env.HADOUKEN_IDIOMA = 'en';
  for (const par of pares) {
    const cortados = ITENS.filter((i, n) => rotulos[n].startsWith(par.pt));
    assert.ok(cortados.length > 0, par.pt);
    assert.deepEqual(cortados.filter((i) => !i.rotulo.startsWith(par.en)).map((i) => i.id), [], par.en);
  }
});
