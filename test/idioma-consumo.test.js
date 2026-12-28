import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { formatarMarkdown, montarRelatorio, AVISO_CONFIG, CLAUDE_SEM_HOME, CLAUDE_SEM_TRANSCRIPTS, CLAUDE_SEM_RECENTES, CLAUDE_RAIZ_RECUSADA, CLAUDE_ILEGIVEIS } from '../src/relatorio.js';
import { instalar as instalarComando, painel, rodarCli, jsonSeguro } from '../src/comandos.js';
import { estadoPainel } from '../src/uso/painel.js';
import * as frase from '../src/uso/frase.js';
import { linhaEstado } from '../src/hooks/linha-estado.js';
import { instalarTudo, lerOpcoes, main } from '../src/instalar-tudo.js';
import { formatarResumo, item } from '../src/instalar/itens.js';
import { ID_KIT, listarPlugins, passoDedup } from '../src/instalar/claude-cli.js';
import { TERCEIROS_KIT } from '../src/instalar/dedup.js';
import { linhaSessaoAntiga, textoInstalacao } from '../src/instalacao.js';
import { rodarFalso } from './dados/instalador/claude-falso.mjs';
import { foraDasMarcas } from './textos-do-codigo.js';

// v1.0.1: as saídas da área "consumo" em idioma de prova (nada fora das marcas
// além de nomes, comandos e valores) e em inglês.

function emIdioma(t, idioma) {
  const antes = process.env.HADOUKEN_IDIOMA;
  t.after(() => { if (antes === undefined) delete process.env.HADOUKEN_IDIOMA; else process.env.HADOUKEN_IDIOMA = antes; });
  process.env.HADOUKEN_IDIOMA = idioma;
}

function comAmbiente(t, valores) {
  for (const [k, v] of Object.entries(valores)) {
    const antes = process.env[k];
    t.after(() => { if (antes === undefined) delete process.env[k]; else process.env[k] = antes; });
    process.env[k] = v;
  }
}

const novoTmp = (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk idioma consumo '));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
};

// Palavras que ficam fora das marcas por regra: nomes, comandos e valores; o
// dia e o mês saem em inglês de quandoLocal (util.js, outra área).
const VALORES = 'today tomorrow yesterday Sun Mon Tue Wed Thu Fri Sat Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec';
function sobra(texto, extras = '') {
  const ok = new Set(`${VALORES} ${extras}`.split(/\s+/));
  return (foraDasMarcas(String(texto)).match(/[A-Za-zÀ-ÿ]{2,}/g) ?? []).filter((p) => !ok.has(p));
}

// ------------------------------------------------------------------ relatório

const agora = Date.UTC(2026, 8, 25, 18, 0);
const s = Math.floor(agora / 1000);
const iso = (ms) => new Date(ms).toISOString();
const estado = {
  versao: 1, at: iso(agora - 60_000),
  five_hour: { used_percentage: 42, resets_at: s + 3600 },
  seven_day: { used_percentage: 48, resets_at: s + 86400 },
  sessoes: {},
};
const soma = { respostas: 3, input: 30, output: 300, cacheRead: 2700, cacheCreate: 10, cacheCreate1h: 0, cacheCreate5m: 0, cacheCreateSemDetalhe: 10, acertoCache: 0.989 };
const sessao = { ...soma, projetos: ['Demo'], modelos: ['claude-opus-5'] };
const muitos = (n, v) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`Demo${i}`, v]));
const agregado = () => ({
  total: soma, porProjeto: muitos(26, soma), porModeloEffort: { 'claude-opus-5·high': soma },
  principalVsSubagente: { principal: soma, subagente: soma }, porSessao: muitos(11, sessao), sessoesOmitidas: 0, detalheIncoerente: 2,
});
const vazio = () => ({ ...agregado(), total: { ...soma, respostas: 0 } });
const repo = {
  publico: true, runs7: { total: 1, porEvento: { push: 1 } }, runs30: { total: 2, porEvento: { outro: 1, schedule: 1 } },
  conclusoes30: { em_andamento: 2 }, minutos30: { linux: 4, windows: 5, macos: 1, ponderado: 22.68 },
  naoClassificado: { jobs: 2, minutos: 7 }, cache: { bytes: 664824301, limiteBytes: 10737418240 },
  totalApi30: 5, truncado: true, pendentes: 2,
};
const rica = {
  estado, agoraMs: agora, plano: 'max', avisos: [AVISO_CONFIG],
  claude: {
    hoje: agregado(), sete_dias: agregado(), semana: vazio(), abertas: agregado(),
    sete_dias_desde: iso(agora - 7 * 86400_000), semana_desde: iso(agora - 3 * 86400_000), semana_origem: 'janela_7d',
    linhasInvalidas: 2, arquivos: 4, ilegiveis: 1, truncado: true,
  },
  github: { 'o/r': repo, 'p/q': { ...repo, publico: false, pendentes: 0 }, 'a/b': { indisponivel: 'gh ausente' }, 'c/d': { indisponivel: 'truncado' } },
  guarda: {
    desde: iso(agora), disparos: { G1: 1 }, negados: 1, negadosCaro: 1, prompts: 1, trocas: 1, liberacoes: 1, recusadas: 1,
    escopos: [{ at: iso(agora), prazo: 'janela', minutos: 30, fable: true, caro: true }, { at: iso(agora), prazo: '2h', minutos: 120, fable: false, caro: false }],
    desconhecidos: 1, filhas: 1, arquivos: 1, protegidos: 1, configs: 1, erros: 1, limites: { fable: iso(agora), geral: null }, parcial: true,
  },
  custoHooks: {
    plugins: ['(outros)', '(ambíguo)'].map((plugin) => ({ plugin, execucoes: 1, injecoes: 1, caracteres: 1, p50: 1, p95: 2, timeouts: 0 })),
    omitidos: 1, compactacoes: { sessao: 1, subagente: 2 },
  },
  roteamento: {
    porAgente: [{ agente: 'hadouken:busca', familia: 'desconhecido', despachos: 1, negados: 0, avisados: 0, retrabalhoPct: 0 }],
    porRegra: {}, custoEvitado: { tokens: 100 },
    mcpParados: [{ servidor: 'svelte', sobDemanda: true }, { servidor: 'rea', sobDemanda: null }],
    contextoFixo: { medianaTokens: 5000, maiores: [{ item: 'CLAUDE.md do usuário', tokensEstimados: 10 }, { item: 'CLAUDE.md do projeto', tokensEstimados: 9 }, { item: 'CLAUDE.md do projeto (.claude)', tokensEstimados: 8 }, { item: 'agente a:b', tokensEstimados: 5 }] },
  },
};
const relatorio = (entrada) => formatarMarkdown(montarRelatorio(entrada));
const NOMES_REL = 'Claude GitHub Code Opus high Demo hadouken busca svelte rea plugin tokens ms min GB HTTP Linux Windows macOS Fable Max push schedule CLAUDE md claude timeouts';

test('relatório: tudo passa por T, em todos os blocos e motivos', (t) => {
  emIdioma(t, 'prova');
  assert.deepEqual(sobra(relatorio(rica), NOMES_REL), []);
  const semNada = { agoraMs: agora, claude: null, guarda: { escopos: [] }, custoHooks: { plugins: [] }, roteamento: { porAgente: [], mcpParados: [], contextoFixo: null } };
  assert.deepEqual(sobra(relatorio(semNada), NOMES_REL), []);
  assert.deepEqual(sobra(formatarMarkdown({ limites_motivo: 'indisponiveis_na_conta' }), NOMES_REL), []);
  for (const indisponivel of [CLAUDE_SEM_HOME, CLAUDE_SEM_TRANSCRIPTS, CLAUDE_SEM_RECENTES, CLAUDE_RAIZ_RECUSADA, CLAUDE_ILEGIVEIS, 'x']) {
    assert.deepEqual(sobra(relatorio({ agoraMs: agora, claude: { indisponivel } }), NOMES_REL), [], indisponivel);
  }
  const motivos = ['gh ausente', 'gh sem login', 'tempo esgotado', 'limite da API', 'resposta grande', 'resposta inválida', 'gh falhou', 'agora inválido', 'invalido', 'truncado'];
  for (const indisponivel of motivos) assert.deepEqual(sobra(relatorio({ agoraMs: agora, github: { 'o/r': { indisponivel } } }), NOMES_REL), [], indisponivel);
});

test('relatório em inglês; o JSON não muda com o idioma', (t) => {
  emIdioma(t, 'pt');
  const json = jsonSeguro(montarRelatorio(rica));
  process.env.HADOUKEN_IDIOMA = 'en';
  assert.equal(jsonSeguro(montarRelatorio(rica)), json);
  const en = relatorio(rica);
  for (const pedaco of ['## Limits and pace', 'Plan: Max (from Claude Code)', 'cache hit 98.9%', '## Guard (7 days)', 'CLAUDE.md (user)']) assert.ok(en.includes(pedaco), pedaco);
  assert.equal(en.match(/indisponível|Sessões|despachos|fora da tabela|até o reset/g), null);
});

// ------------------------------------------------------------------ uso

const H = 3_600_000;
const agoraLocal = new Date(2026, 8, 29, 17, 4).getTime();

function painelCom(t, { p5 = 25, p7 = 41, fable = 57, ultimoMotivo } = {}) {
  const dir = novoTmp(t);
  const r5 = agoraLocal + 16 * 60_000;
  const r7 = new Date(2026, 9, 5, 22, 0).getTime();
  const lidoEm = iso(agoraLocal - 10_000);
  fs.writeFileSync(path.join(dir, 'uso-oficial.json'), JSON.stringify({
    versao: 1, lidoEm, sessao: { pct: p5, resetsAtMs: r5 }, semana: { pct: p7, resetsAtMs: r7 },
    modelos: { fable: { pct: fable, resetsAtMs: r7 } }, estado: { motivo: 'ok', em: lidoEm }, bloqueado: null,
  }));
  return estadoPainel({ dir, agoraMs: agoraLocal, ultimoMotivo });
}
const NOMES_PAINEL = 'Claude Code claude usage local bin PATH HADOUKEN_SEM_PAINEL Fable';

test('painel do VS Code: texto e dica passam por T', (t) => {
  emIdioma(t, 'prova');
  for (const ultimoMotivo of [undefined, 'pouca-ram', 'bloqueado', 'custo', 'sem-claude', 'desligado', 'tempo', 'saida', 'formato']) {
    const e = painelCom(t, { ultimoMotivo });
    assert.deepEqual(sobra(`${e.texto}\n${e.dica}`, NOMES_PAINEL), [], String(ultimoMotivo));
  }
  assert.deepEqual(sobra(painelCom(t, { p5: 100, p7: 100, fable: 99 }).dica, NOMES_PAINEL), []);
  assert.deepEqual(sobra(estadoPainel({ dir: novoTmp(t), agoraMs: agoraLocal }).texto, NOMES_PAINEL), []);
});

test('painel em inglês: o mesmo formato de linhas que a janela lê', (t) => {
  emIdioma(t, 'en');
  const e = painelCom(t);
  assert.equal(e.texto, '5h 25% · week 41% · Fable 57%');
  const rotulos = e.dica.split('\n\n').flatMap((l) => /^\*\*(.+):\*\* /.exec(l)?.[1] ?? []);
  assert.deepEqual(rotulos, ['Session (5h)', 'Week (all models)', 'Week (Fable)']);
  assert.match(e.dica, /^\*\*Session \(5h\):\*\* 25% · resets 17:20 · At this pace, you won't run out before the 17:20 reset\.$/m);
  assert.ok(e.dica.includes('Official reading: 10 s ago'));
  assert.equal(estadoPainel({ dir: novoTmp(t), agoraMs: agoraLocal }).texto, 'Hadouken: no reading');
});

test('frase na tela: todos os dias e períodos; a linha da sessão acompanha', (t) => {
  emIdioma(t, 'en');
  assert.equal(typeof frase.fraseEsgotaNaTela, 'function');
  const janelaMs = 7 * 24 * H;
  const casos = [];
  for (let x = 1; x < 168; x += 5) {
    const dec = 30 * 60_000;
    casos.push({ usado: (100 * dec) / (dec + x * H), resetsAtMs: agoraLocal + janelaMs - dec, janelaMs, agoraMs: agoraLocal });
  }
  for (const usado of [100, 10]) {
    casos.push({ usado, resetsAtMs: agoraLocal + H, janelaMs, agoraMs: agoraLocal }, { usado, resetsAtMs: agoraLocal + 3 * 24 * H, janelaMs, agoraMs: agoraLocal });
  }
  for (const c of casos) {
    process.env.HADOUKEN_IDIOMA = 'pt';
    const pt = frase.fraseEsgotaNaTela(c);
    assert.equal(pt, frase.fraseEsgota(c));
    process.env.HADOUKEN_IDIOMA = 'prova';
    assert.deepEqual(sobra(frase.fraseEsgotaNaTela(c)), [], pt);
    process.env.HADOUKEN_IDIOMA = 'en';
    assert.doesNotMatch(frase.fraseEsgotaNaTela(c), /Nesse|Limite|esgota|hoje|amanh|domingo|segunda|terça|quarta|quinta|sexta|sábado|madrugada|manhã|tarde|noite| às |\d\d\/\d\d/, pt);
    assert.equal(frase.fraseEsgota(c), pt, 'o dado não muda com o idioma');
  }
  const leitura = { used_percentage: 90, resets_at: (agoraLocal + 3 * 24 * H) / 1000, fresca: true };
  assert.match(linhaEstado({ seven_day: leitura }, agoraLocal), /; at this pace, runs out /);
});

test('barra da saúde no VS Code segue o idioma', async (t) => {
  const dir = novoTmp(t);
  comAmbiente(t, { HADOUKEN_HOME: dir });
  emIdioma(t, 'en');
  const { barraSaude } = await import('../src/uso/painel-api.js');
  const { gravarModo } = await import('../src/saude/modo.js');
  gravarModo(dir, true, Date.now());
  assert.match(await barraSaude(), /light/);
});

// ------------------------------------------------------------------ CLI e instalador

const URL_INSTALAR = new URL('../src/instalar-cli.js', import.meta.url).href;
function rodarInstalar(dir, idioma, args) {
  const env = { ...process.env, HADOUKEN_IDIOMA: idioma, HADOUKEN_HOME: path.join(dir, 'hadouken'), HADOUKEN_SETTINGS: path.join(dir, 'settings.json') };
  delete env.CLAUDE_CONFIG_DIR;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(URL_INSTALAR)}); await m.instalar(${JSON.stringify(args)});`], { env, encoding: 'utf8', windowsHide: true });
  return JSON.parse(r.stdout);
}

test('instalar (CLI): mensagem no idioma, chaves e motivos iguais', (t) => {
  const dir = novoTmp(t);
  const arq = path.join(dir, 'settings.json');
  const prova = (args) => {
    const r = rodarInstalar(dir, 'prova', args);
    assert.deepEqual(sobra(r.mensagem ?? ''), [], args.join(' '));
    return r;
  };
  fs.writeFileSync(arq, JSON.stringify({ statusLine: { type: 'command', command: 'x'.repeat(3000) } }));
  assert.deepEqual(sobra(prova([]).atual, 'statusLine'), []);
  const perguntas = () => { const p = prova([]); return [p.pergunta, ...p.opcoes.map((o) => o.rotulo)]; };
  for (const texto of perguntas()) assert.deepEqual(sobra(texto), []);
  assert.equal(prova(['--aplicar']).motivo, 'conflito');
  assert.equal(prova(['--remover']).motivo, 'outra-barra');
  assert.equal(prova(['--substituir']).motivo, 'uso');
  assert.equal(prova(['--aplicar', '--substituir']).acao, 'substituir');
  assert.equal(prova(['--aplicar']).acao, 'ja-instalado');
  assert.equal(prova(['--remover']).acao, 'remover');
  assert.equal(prova(['--remover']).acao, 'nao-instalado');
  assert.equal(prova(['--aplicar']).acao, 'instalar');
  fs.writeFileSync(arq, '{}');
  for (const texto of perguntas()) assert.deepEqual(sobra(texto), []);
  const novo = rodarInstalar(dir, 'en', []);
  assert.match(novo.pergunta, /^The bar will point to .+ Save the hadouken status line to .+settings\.json\? /);
  assert.deepEqual(novo.opcoes, [{ rotulo: 'Yes, save', faz: 'gravar' }, { rotulo: 'Do not save', faz: 'nada' }]);
  fs.writeFileSync(arq, '[');
  assert.equal(prova([]).motivo, 'settings-invalido');
  const en = rodarInstalar(dir, 'en', ['--aplicar']);
  assert.deepEqual([en.ok, en.motivo, en.mensagem], [false, 'settings-invalido', 'settings.json is not a valid UTF-8 JSON object; nothing changed.']);
});

test('comandos: uso, indisponível e erro interno no idioma; o JSON do painel não muda', async (t) => {
  emIdioma(t, 'prova');
  const cli = 'cli js consumo json instalar aplicar substituir remover painel';
  assert.deepEqual(sobra((await painel([])).texto, cli), []);
  assert.deepEqual(sobra((await instalarComando([], { url: new URL('./nao-existe.js', import.meta.url).href })).texto, cli), []);
  const saidas = [];
  const comandos = { x: async () => { throw new Error('x'); } };
  await rodarCli(['x'], { escrever: (s2) => saidas.push(s2), sair: () => {}, comandos });
  await rodarCli(['nada'], { escrever: (s2) => saidas.push(s2), sair: () => {} });
  for (const saida of saidas) assert.deepEqual(sobra(saida, `${cli} desconhecido`), []);
  assert.equal((await painel(['instalar'], { instalarPainel: async () => ({ ok: true }) })).texto, '{"ok":true}\n');
  process.env.HADOUKEN_IDIOMA = 'en';
  assert.match((await painel([])).texto, /^usage: cli\.js consumo /);
});

test('instalar-tudo: itens, perguntas, resumo e erros de uso', async (t) => {
  const casa = novoTmp(t);
  const dirHd = path.join(casa, 'hadouken');
  comAmbiente(t, { HADOUKEN_HOME: dirHd, HADOUKEN_SETTINGS: path.join(casa, 'settings.json') });
  emIdioma(t, 'prova');
  fs.writeFileSync(path.join(casa, 'settings.json'), JSON.stringify({ statusLine: { type: 'command', command: 'outra' } }));
  const perguntas = [];
  const perguntar = async (texto) => { perguntas.push(texto); return false; };
  const apr = { ligadoExiste: () => false, previa: () => ({ ok: true, codigo: 'x' }), ligar: async () => ({ ok: true }) };
  const rodar = (argv, instalar = async () => ({ ok: true })) => instalarTudo({
    opcoes: lerOpcoes(argv), rodar: rodarFalso({ plugins: [], log: [], raiz: casa }), ambiente: { CLAUDE_CONFIG_DIR: casa },
    perguntar, deps: { instalar, aprendizado: apr, bash: null },
  });
  const nomes = 'claude plugin install superpowers claude-plugins-official mattpocock-skills claude-hadouken poka-yoke hadouken-rea hadouken-kit kit hadouken HADOUKEN_SEM_PAINEL sem-aprender';
  const itens = await rodar([]);
  assert.deepEqual(sobra(formatarResumo(itens), nomes), []);
  assert.equal(perguntas.length, 2);
  for (const p of perguntas) assert.deepEqual(sobra(p, 'barra hadouken'), [], p);
  assert.deepEqual(sobra(formatarResumo(await rodar(['--sim', '--sem-aprender'], async () => ({ ok: false, motivo: 'sem-vscode' }))), nomes), []);
  process.env.HADOUKEN_IDIOMA = 'en';
  const en = formatarResumo(await rodar(['--sim']));
  for (const linha of ['= learning: already set', '– status bar: skipped (another status bar; run again with --substituir-barra)', 'Open a new Claude Code session.']) {
    assert.ok(en.includes(linha) || en.includes(linha.replace('= learning: already set', '✓ learning: on')), linha);
  }
  const erros = [];
  const original = process.stderr.write;
  process.stderr.write = (x) => { erros.push(String(x)); return true; };
  try {
    process.env.HADOUKEN_IDIOMA = 'prova';
    assert.equal(await main(['--x'], {}), 2);
    assert.equal(await main([], {}), 2);
  } finally {
    process.stderr.write = original;
  }
  const opcoes = 'instalar-tudo sim substituir-barra sem-extras com-aprendizado sem-aprender';
  for (const e of erros) assert.deepEqual(sobra(e, opcoes), [], e);
});

test('cópias em dobro, itens e a seção de instalação', async (t) => {
  emIdioma(t, 'prova');
  const MATT = 'mattpocock-skills@claude-hadouken';
  const UP = 'mattpocock-skills@mattpocock';
  const entrada = (id, version) => ({ id, version, scope: 'user', enabled: true, installPath: `/r/${id.split('@')[0]}` });
  const dedup = async (versaoKit, autos, extra = {}) => {
    const plugins = [entrada(ID_KIT, versaoKit), entrada(MATT, '1.3.2'), entrada(UP, '1.3.1'), ...TERCEIROS_KIT.filter((d) => d !== MATT).map((d) => entrada(d, '1.0.0'))];
    const estadoCli = { plugins, log: [], raiz: '/r' };
    const lista = await listarPlugins(rodarFalso(estadoCli));
    return passoDedup(rodarFalso(estadoCli), { entrada: lista.get(ID_KIT), lista, autos, lerTestado: () => ({ [MATT]: '1.3.0' }), ...extra });
  };
  const nomes = 'hadouken-kit hadouken-rea claude plugin disable scope user list mattpocock-skills mattpocock claude-hadouken superpowers skills';
  const dependente = (raiz, id) => (id === UP ? [MATT] : []);
  const casos = [
    await dedup('1.2.0', new Set([MATT])), await dedup('1.2.0', new Set()), await dedup('1.0.0', new Set([MATT])),
    await dedup('1.2.0', new Set([MATT]), { lerDependencias: dependente }), await dedup('1.2.0', new Set(), { lerDependencias: dependente }),
  ];
  for (const r of casos) assert.deepEqual(sobra(formatarResumo([r.item]), nomes), [], r.item.detalhe);
  const resumo = formatarResumo([item.igual('x'), item.sugerido('y', 'z'), item.pulado('w', 'k'), item.falhou('v', 'u', 'r')]);
  assert.deepEqual(sobra(resumo, 'x y z w k v u r'), []);
  const conferido = { sessao: '1.0.0', registrada: '1.0.1', extensao: null, atalhos: ['1.0.0'], restos: ['a@b'], faltam: ['poka-yoke'] };
  const cmd = 'node claude hadouken bin cli mjs painel instalar plugin uninstall poka-yoke exit';
  for (const c of [conferido, { ...conferido, extensao: '1.0.0' }, { sessao: '1.0.1', registrada: '1.0.1', extensao: '1.0.1', atalhos: [], restos: [] }, null]) {
    assert.deepEqual(sobra(textoInstalacao(c), cmd), []);
  }
  assert.deepEqual(sobra(linhaSessaoAntiga('1.0.0', '1.0.1'), 'hadouken claude exit'), []);
  process.env.HADOUKEN_IDIOMA = 'en';
  assert.equal(textoInstalacao({ sessao: '1.0.1', registrada: '1.0.1', extensao: '1.0.1', atalhos: [], restos: [] }), 'up to date (plugin, VS Code extension, and shortcuts on 1.0.1)');
});
