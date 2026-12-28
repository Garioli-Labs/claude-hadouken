import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { aprendizadoVazio } from '../src/aprendizado/agregar.js';
import { executarComando } from '../src/aprendizado/comando.js';
import * as msg from '../src/aprendizado/mensagens.js';
import { linhasDoInicio } from '../src/aprendizado/passo.js';
import {
  ajustesVazios, anexarEventoApr, gravarAjustes, gravarLigado, gravarSugestoes, sugestoesVazias,
} from '../src/aprendizado/registro.js';
import { foraDasMarcas } from './textos-do-codigo.js';

// Tudo o que a pessoa lê do aprendizado passa por T (prova) e tem o inglês
// certo nas frases de consentimento (en).

const AGORA = Date.UTC(2026, 9, 20, 15, 0, 0);
const DIA = 86_400_000;
const HOOK = fileURLToPath(new URL('../src/hooks/aprender.js', import.meta.url));
const tmps = [];
after(() => { for (const d of tmps) fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });

function comIdioma(t, idioma) {
  const antes = process.env.HADOUKEN_IDIOMA;
  t.after(() => { if (antes === undefined) delete process.env.HADOUKEN_IDIOMA; else process.env.HADOUKEN_IDIOMA = antes; });
  process.env.HADOUKEN_IDIOMA = idioma;
}

function cenario({ ligado = true } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-idioma-apr-'));
  tmps.push(raiz);
  const dir = path.join(raiz, 'hadouken');
  fs.mkdirSync(dir);
  const arquivo = path.join(raiz, 'settings.json');
  fs.writeFileSync(arquivo, '{}\n');
  if (ligado) assert.equal(gravarLigado(dir, { chaves: {}, criouEnv: false }, AGORA).ok, true);
  return { raiz, dir, arquivo };
}

const em = new Date(AGORA - DIA).toISOString();
const ITENS = ['painel.intervaloS', 'painel.amarelo', 'painel.vermelho', 'previsao.pesoPerfil', 'guarda.fableTetoPct', 'guarda.teto7d'];
const MOTIVOS = ['fora-do-horario', 'horario-mudou', 'faixa-historico', 'perfil-por-hora', 'perfil-insuficiente', 'esgotou-2-de-3', 'sobra-4-semanas', 'desfazer', 'limites'];
const EVENTOS = ['porta-ocupada', 'pouca-ram', 'coletor-hash', 'coletor-falhou', 'coletor-ausente', 'ajuste-fora', 'erro', 'sem-otel', 'orfao', 'telemetria-corrompida', 'comando-recusado', 'parar-falhou'];
const MODELO = {
  id: 's3', estado: 'pendente', em, tipo: 'modelo', origem: 'sub:revisor',
  de: { modelo: 'claude-opus-5-5', effort: 'high' }, para: { modelo: 'claude-sonnet-5-5', effort: 'high' }, razao: 3, erroDe: 1.5, erroPara: 2,
};
const SUBIR = { id: 's5', estado: 'pendente', em, tipo: 'subir-agente', agente: 'hadouken:mecanico', para: 'sonnet', retrabalhoPct: 25 };
const PLANO = {
  versao: '0.162.0', chave: 'win32-x64', url: 'https://github.com/x/y.tar.gz', tamanhoMax: 200 * 1024 * 1024, host: '127.0.0.1', porta: 47318,
  pasta: 'C:\\h\\otel', arquivo: 'C:\\h\\settings.json', adicionar: ['CLAUDE_CODE_ENABLE_TELEMETRY'], criaEnv: false, baixar: true,
};
const DESLIGAR = {
  ligado: true, ligadoInvalido: false, remover: ['OTEL_LOGS_EXPORTER'], removeEnv: false, pasta: 'C:\\h\\otel', arquivo: 'C:\\h\\settings.json',
};
const FEITO = {
  ok: true, removidas: ['A'], backup: null, parado: true, coletorPendente: false, apagou: true, pasta: 'C:\\h\\otel', ligadoInvalido: false, registroFicou: false,
};
const reg = (id, item, antes, depois, motivo = 'fora-do-horario', origem = 'auto') => ({ id, item, antes, depois, motivo, em, origem });

function statusCheio(motivos, itens, extra = {}) {
  const aj = ajustesVazios();
  aj.vigentes['painel.intervaloS'] = 60;
  aj.registros.push(...motivos.map((m, i) => reg(`a${i + 1}`, itens[i % itens.length], null, null, m, ['auto', 'aprovado', 'desfeito', 'limites'][i % 4])));
  const sug = sugestoesVazias();
  sug.lista.push(MODELO, { id: 's4', estado: 'pendente', em, tipo: 'afrouxar', item: 'guarda.fableTetoPct', de: 80, para: 85 }, SUBIR);
  return msg.status({ ligado: true, ap: { ...aprendizadoVazio(AGORA - 3 * DIA), sessoes: 5 }, aj, sug, eventos: [], vivo: false, agoraMs: AGORA, ...extra });
}

// Cada ramo de mensagens.js, com o nome para achar o que falhou.
function todasAsSaidas() {
  const r = [];
  const s = (nome, texto) => r.push([nome, texto]);
  for (const k of ['USO', 'RECUSADO_ENTRYPOINT', 'RECUSADO_ORIGEM', 'DESLIGADO', 'OCUPADO', 'FALHOU', 'NAO_GRAVADO', 'SEM_SUGESTAO', 'MUDOU']) {
    s(k, msg[k]());
  }
  for (const item of ITENS) {
    s(`anuncio um ${item}`, msg.anuncio([reg('a1', item, 30, 60)], 1));
    s(`anuncio dois ${item}`, msg.anuncio([reg('a1', item, 30, 60), reg('a2', item, null, null)], 2));
    s(`desfeito ${item}`, msg.desfeito({ id: 'a3', item, depois: item.startsWith('guarda') ? null : 90 }));
    s(`aprovadoAfrouxar ${item}`, msg.aprovadoAfrouxar({ id: 'a4', item, antes: 80, depois: 85 }));
  }
  for (const t of EVENTOS) if (msg.avisoColetor(t) !== null) s(`aviso ${t}`, msg.avisoColetor(t));
  for (let i = 0; i < MOTIVOS.length; i += 5) s(`status registros ${i}`, statusCheio(MOTIVOS.slice(i, i + 5), ITENS));
  for (let i = 0; i < EVENTOS.length; i += 5) s(`status eventos ${i}`, statusCheio([], ITENS, { eventos: EVENTOS.slice(i, i + 5).map((tipo) => ({ at: em, tipo })) }));
  s('status vazio', msg.status({ ligado: true, ap: { ...aprendizadoVazio(AGORA - DIA), sessoes: 1 }, aj: ajustesVazios(), sug: sugestoesVazias(), eventos: [], vivo: true, agoraMs: AGORA }));
  s('status no piso', msg.status({ ligado: true, ap: { ...aprendizadoVazio(AGORA - 10 * DIA), sessoes: 30 }, aj: ajustesVazios(), sug: sugestoesVazias(), eventos: [], vivo: true, agoraMs: AGORA }));
  s('status desligado', msg.status({ ligado: false }));
  for (const origem of ['principal', 'sub', 'outro', 'sub:revisor']) s(`modelo ${origem}`, msg.textoModelo({ ...MODELO, origem }));
  s('subir', msg.textoSubirAgente(SUBIR));
  s('previa baixar', msg.previa(PLANO, 'ab12cd34'));
  s('previa sem baixar, cria env', msg.previa({ ...PLANO, baixar: false, criaEnv: true }, 'ab12cd34'));
  s('previa sem chaves, caminho hostil', msg.previa({ ...PLANO, adicionar: [], arquivo: 'C:\\x\n' }, 'ab12cd34'));
  for (const alcance of ['nada', 'dados', 'tudo']) {
    s(`previaDesligar ${alcance}`, msg.previaDesligar(DESLIGAR, alcance, 'ab12cd34'));
    s(`desligado ${alcance}`, msg.desligado(FEITO, alcance));
    s(`desligado pendente ${alcance}`, msg.desligado({ ...FEITO, parado: false, coletorPendente: true, apagou: false, registroFicou: true, removidas: [], backup: null }, alcance));
  }
  s('previaDesligar removeEnv e forjada', msg.previaDesligar({ ...DESLIGAR, removeEnv: true, remover: ['OTEL_LOGS_EXPORTER', 'X'] }, 'nada', 'ab12cd34'));
  s('previaDesligar duas forjadas', msg.previaDesligar({ ...DESLIGAR, remover: ['X', 'Y'] }, 'nada', 'ab12cd34'));
  s('previaDesligar só env', msg.previaDesligar({ ...DESLIGAR, removeEnv: true, remover: [] }, 'nada', 'ab12cd34'));
  s('previaDesligar nada a tirar', msg.previaDesligar({ ...DESLIGAR, remover: [] }, 'nada', 'ab12cd34'));
  s('previaDesligar ilegível', msg.previaDesligar({ ...DESLIGAR, remover: [], ligadoInvalido: true }, 'nada', 'ab12cd34'));
  s('previaDesligar já desligado', msg.previaDesligar({ ...DESLIGAR, ligado: false, remover: [] }, 'dados', 'ab12cd34'));
  s('desligado ilegível', msg.desligado({ ...FEITO, ligadoInvalido: true }, 'nada'));
  s('desligado uma com cópia', msg.desligado({ ...FEITO, backup: 'C:\\h\\bak' }, 'nada'));
  s('desligado duas com cópia', msg.desligado({ ...FEITO, removidas: ['A', 'B'], backup: 'C:\\h\\bak' }, 'nada'));
  s('desligado duas', msg.desligado({ ...FEITO, removidas: ['A', 'B'] }, 'nada'));
  s('ligado', msg.ligado({ plano: PLANO, backup: null }));
  s('ligado com cópia', msg.ligado({ plano: PLANO, backup: 'C:\\h\\bak' }));
  const settings = ['settings-link', 'settings-invalido', 'settings-grande', 'settings-ilegivel', 'settings-somente-leitura', 'settings-numero-impreciso',
    'settings-mudou', 'backup-existe', 'backup', 'serializacao', 'hadouken-settings-invalido', 'config-dir-invalido', 'sem-diretorio', 'env-invalido', 'x'];
  for (const m of settings) {
    s(`falhaSettings ${m}`, msg.falhaSettings(m));
    s(`falhaLigar ${m}`, msg.falhaLigar({ motivo: m }));
    s(`falhaDesligar ${m}`, msg.falhaDesligar({ motivo: m }));
  }
  for (const m of ['ja-ligado', 'plataforma', 'codigo', 'conteudo-ligado', 'outro-endpoint', 'env-conflito', 'ocupado', 'argumentos', 'extrair', 'config', 'escrita']) {
    s(`falhaLigar ${m}`, msg.falhaLigar({ motivo: m, registroFicou: m === 'escrita' }));
  }
  for (const d of ['rede', 'http', 'host', 'grande', 'prazo', 'hash', 'escrita', 'plataforma', 'x']) s(`download ${d}`, msg.falhaLigar({ motivo: 'download', detalhe: d }));
  for (const d of ['pouca-ram', 'subindo', 'coletor-ausente', 'coletor-hash', 'config', 'x']) s(`coletor ${d}`, msg.falhaLigar({ motivo: 'coletor', detalhe: d }));
  for (const m of ['codigo', 'ocupado', 'argumentos', 'uso', 'escrita']) s(`falhaDesligar ${m}`, msg.falhaDesligar({ motivo: m }));
  for (const m of ['nada', 'nao-e-o-ultimo', 'conflito', 'nao-achou']) s(`falhaDesfazer ${m}`, msg.falhaDesfazer(m));
  s('aprovadoModelo', msg.aprovadoModelo(MODELO));
  s('aprovado mecanico', msg.aprovadoSubirAgente(SUBIR));
  s('aprovado busca', msg.aprovadoSubirAgente({ ...SUBIR, agente: 'hadouken:busca' }));
  s('recusado', msg.recusado(MODELO));
  return r;
}

// Fica fora de T por regra: chaves do env, ids (aN, sN) e a unidade de segundos.
const semPermitidos = (texto) => foraDasMarcas(texto)
  .replace(/^ {3}[+-] [A-Z_]+(=\S*)?$/gm, '')
  .replace(/\b[as]\d+\b|\d s\b/g, '');

test('prova: nenhuma palavra do aprendizado sai sem passar por T', (t) => {
  comIdioma(t, 'prova');
  const soltas = todasAsSaidas().filter(([, texto]) => /[A-Za-zÀ-ÿ]/.test(semPermitidos(texto))).map(([nome, texto]) => `${nome}: ${semPermitidos(texto).trim()}`);
  assert.deepEqual(soltas, []);
});

test('en: nenhuma saída fica em português', (t) => {
  comIdioma(t, 'en');
  // "ligar", "desligar", "dados" e os nomes de arquivo se digitam como estão.
  const PORTUGUES = /\b(não|nada foi|aprendizado está|você|sessão|sessões|semanas|dias|ajustes? novos?|sugest\w+|chaves?|apagad\w+|binário|próxim\w+|prévia|teto|faixa)\b|[ãõçéíóúáâê]/i;
  const comPortugues = todasAsSaidas().filter(([, texto]) => PORTUGUES.test(texto.replace(/\b\w+\.json\b/g, ''))).map(([nome, texto]) => `${nome}: ${texto}`);
  assert.deepEqual(comPortugues, []);
});

test('en: a prévia do ligar diz o mesmo que o português, com o mesmo código', (t) => {
  comIdioma(t, 'en');
  const linhas = msg.previa(PLANO, 'ab12cd34').split('\n');
  assert.equal(linhas[0], 'hadouken: preview of local learning. Nothing has been changed yet.');
  assert.match(linhas[1], /^1\. Download otelcol-contrib 0\.162\.0 \(win32-x64\) from https:\/\/github\.com\/x\/y\.tar\.gz, up to 200 MiB, check the SHA-256 pinned in the code, extract only the binary to .+ with the system tar and delete the \.tar\.gz\.$/);
  assert.equal(linhas[2], `2. Generate the Collector configuration: it listens only on 127.0.0.1:47318 (HTTP, no gRPC), deletes the identity fields and writes to ${path.join(PLANO.pasta, 'telemetria.jsonl')}.`);
  assert.equal(linhas[3], '3. Add to the env in C:\\h\\settings.json, with a backup copy next to it (settings.json.bak-hadouken-<timestamp>), without touching anything else:');
  assert.equal(linhas[4], '   + CLAUDE_CODE_ENABLE_TELEMETRY=1');
  assert.equal(linhas[5], '4. Telemetry takes effect from the next session. Prompts, tool details and responses stay out of it.');
  assert.equal(linhas[6], 'To confirm: /hadouken:aprender ligar ab12cd34');
});

test('en: a prévia do desligar diz o que sai e o que se apaga', (t) => {
  comIdioma(t, 'en');
  const linhas = msg.previaDesligar({ ...DESLIGAR, removeEnv: true }, 'dados', '0f0f0f0f').split('\n');
  assert.deepEqual(linhas, [
    'hadouken: preview of turning learning off. Nothing has been changed yet.',
    '1. Remove from the env in C:\\h\\settings.json, with a backup copy next to it (settings.json.bak-hadouken-<timestamp>), only the keys that ligar added and that still have the value it set:',
    '   - OTEL_LOGS_EXPORTER',
    '   The env ends up empty and is removed entirely, because ligar is what created it.',
    '2. Stop the Collector, if it is running.',
    '3. Delete the learning data (aprendizado.json, ajustes.json, sugestoes.json, the cursor and the events) and what is in C:\\h\\otel, except the binary.',
    '4. Telemetry stops from the next session.',
    'To confirm: /hadouken:aprender desligar dados 0f0f0f0f',
  ]);
});

test('en: o comando, o gancho e o aviso do início de sessão reais', async (t) => {
  comIdioma(t, 'en');
  const c = cenario();
  const base = { dir: c.dir, agoraMs: AGORA, entrypoint: 'cli', ambiente: {}, arquivo: c.arquivo, fonte: 'plugin', expansao: 'slash_command' };
  assert.equal(await executarComando({ ...base, texto: 'lixo' }), 'hadouken: usage: /hadouken:aprender [status | ligar [code] | desligar [dados | tudo] [code] | desfazer [aN] | aprovar sN | recusar sN]. Nothing was changed.');
  assert.match(await executarComando({ ...base, texto: 'status' }), /^hadouken: learning on\.\nData: /);

  const aj = ajustesVazios();
  aj.seq = 1;
  aj.vigentes['painel.intervaloS'] = 60;
  aj.registros.push(reg('a1', 'painel.intervaloS', 30, 60));
  assert.equal(gravarAjustes(c.dir, aj).ok, true);
  assert.equal(gravarSugestoes(c.dir, sugestoesVazias()).ok, true);
  anexarEventoApr(c.dir, 'porta-ocupada', AGORA);
  assert.deepEqual(linhasDoInicio({ dir: c.dir, agoraMs: AGORA }), [
    'Learning: 1 new adjustment (panel 30→60 s outside active hours) (use /hadouken:aprender status).',
    'Learning: the Collector did not start because port 127.0.0.1:47318 is taken by another program. It carries on with the hook data only.',
  ]);

  const d = cenario({ ligado: false });
  const env = {
    ...process.env, HADOUKEN_HOME: d.dir, HADOUKEN_SETTINGS: d.arquivo, CLAUDE_CONFIG_DIR: d.raiz, HADOUKEN_SEM_PAINEL: '1', CLAUDE_CODE_ENTRYPOINT: 'cli',
  };
  const entrada = { command_name: 'hadouken:aprender', command_args: 'status', command_source: 'plugin', expansion_type: 'slash_command' };
  const r = spawnSync(process.execPath, [HOOK], { input: JSON.stringify(entrada), env, encoding: 'utf8', timeout: 30_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).reason, 'hadouken: learning is off. To turn it on: /hadouken:aprender ligar.');
});
