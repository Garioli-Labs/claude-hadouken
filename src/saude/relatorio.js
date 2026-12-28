import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ehObjeto } from '../base.js';
import { planoEfetivo, textoPlano } from '../conta/plano.js';
import { textos } from '../idioma-textos.js';
import { lerJson } from '../estado.js';
import { configSaude } from '../config/ler.js';
import { lerEventos } from '../guarda/registros.js';
import { decimal } from '../util.js';
import { dirConfigClaude } from '../guarda/despacho.js';
import { mapaDePlugins, resumirCusto } from '../custo-hooks.js';
import { lerHooksDoPlugin, lerInstalados, lerItensDoIndice } from '../indice-hooks.js';
import { respostasSubagenteDoIndice } from '../transcripts.js';
import { lerSaude } from './ler.js';
import { lerModo } from './modo.js';
import { abrirTetos } from './tetos.js';
import { sugerirFechar } from './processos.js';
import { paradas } from './ociosas.js';
import { medidasNaFaixa } from './faixas.js';
import { medirDados } from './limpeza.js';
import { conferirCompat, descreverItem } from './compat.js';
import { lerArquivoConflitos, lerConflitos } from './aviso-compat.js';
import { resumoEconomia } from './economia.js';
import { linhaContexto } from './contexto.js';
import { ROTULO_PARTE } from './mensagens.js';
import { resumo as modelosDosAgentes } from '../modelos/registro.js';
import { conferirInstalacao, textoInstalacao } from '../instalacao.js';

// O texto do /hadouken:saude (spec v0.5.5 §6.D), no formato do terminal do
// protótipo: rótulos de 6 colunas. Só lê arquivos (os índices que já
// existem; nunca indexa). Vai só ao usuário (decision: block), então pode
// trazer nomes de app e de plugin, já saneados por quem os gravou e
// conferidos de novo pelos leitores. Cada seção no seu try: a que falha vira
// "não deu para ler" e o resto sai.

const T = textos('saude');
const SEMANA_MS = 7 * 86_400_000;
const GB = 1024 ** 3;
const MB = 1024 ** 2;
const PLUGINS_HOOKS_MAX = 4;

const hhmm = (ms) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const gbTexto = (bytes) => decimal(bytes / GB, 1);
const idade = (ms) => (ms < 60_000 ? `${Math.max(0, Math.round(ms / 1000))} s` : `${Math.round(ms / 60_000)} min`);
// Sem o espaço de milhar do português: o KB vai até 1023,9 e sempre saiu junto.
const numero = (n) => decimal(n, 1).replace(/\s/g, '');
const tamanho = (b) => (b >= MB ? `${numero(b / MB)} MB` : `${numero(b / 1024)} KB`);

function secao(rotulo, fn) {
  let t;
  try { t = fn(); } catch { t = T('não deu para ler agora'); }
  return `${rotulo.padEnd(6)} ${t}`;
}

// Em que versão os agentes rodaram de verdade, por família (v0.9.0).
function modelos(dir) {
  const lista = modelosDosAgentes(dir);
  if (lista.length === 0) return T('nenhum agente rodou ainda');
  return lista.map((m) => `${m.familia} ${m.usada} ${situacao(m)}`).join(' · ');
}

function situacao(m) {
  if (m.usada === m.maisNova) return T('(o mais novo conhecido)');
  return m.manter ? T`(há o ${m.maisNova}; mantido por você)` : T`(há o ${m.maisNova})`;
}

function versaoPlugin(raizPlugin) {
  if (raizPlugin === null) return null;
  const r = lerJson(path.join(raizPlugin, '.claude-plugin', 'plugin.json'), 64 * 1024);
  const v = r.ok && ehObjeto(r.valor) ? r.valor.version : null;
  return typeof v === 'string' && /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(v) ? v : null;
}

const NOMES_FONTE = {
  cpuTemp: () => T('temperatura da CPU'), gpu: () => 'GPU', bateria: () => T('bateria'), disco: () => T('disco'),
  cpuCarga: () => T('carga da CPU'), processos: () => T('lista de processos'),
};

function linhasPc(l, config) {
  const partes = [T`RAM ${l.ram.usadaPct ?? '?'}% de ${l.ram.totalBytes === null ? '?' : Math.round(l.ram.totalBytes / GB)} GB`];
  if (l.cpu.cargaPct !== null) partes.push(`CPU ${Math.round(l.cpu.cargaPct)}%`);
  if (l.cpu.tempC !== null) partes.push(`CPU ${Math.round(l.cpu.tempC)} °C`);
  if (l.gpu.tempC !== null) partes.push(`GPU ${Math.round(l.gpu.tempC)} °C`);
  const livres = [l.disco.dadosLivreBytes, l.disco.projetoLivreBytes].filter((b) => b !== null);
  if (livres.length > 0) partes.push(T`disco ${Math.floor(Math.min(...livres) / GB)} GB livres`);
  if (l.bateria !== null && l.bateria.pct !== null) {
    const pct = Math.round(l.bateria.pct);
    partes.push(l.bateria.naTomada === false ? T`bateria ${pct}% fora da tomada` : T`bateria ${pct}%`);
  }
  const linhas = [`PC     ${partes.join(' · ')}`];
  const faltam = Object.keys(NOMES_FONTE).filter((k) => l.fontes[k] !== 'ok').map((k) => NOMES_FONTE[k]());
  if (faltam.length > 0) linhas.push(`       ${T`indisponível neste PC: ${faltam.join(', ')} (o hadouken não pede admin)`}`);
  const p = paradas(l.ociosas, l.em);
  if (p.n > 0) {
    const gb = gbTexto(p.rssBytes);
    linhas.push(`       ${p.n === 1
      ? T`1 sessão do Claude parada há mais de 30 min: ${gb} GB (fechar libera memória; quem fecha é você)`
      : T`${p.n} sessões do Claude paradas há mais de 30 min: ${gb} GB (fechar libera memória; quem fecha é você)`}`);
  }
  if (medidasNaFaixa(l, config).ram?.nivel === 2) {
    const apps = sugerirFechar(l.processos, { pidSessao: process.ppid });
    if (apps.length > 0) linhas.push('', T('Fechar libera memória (só sugestão; quem fecha é você):'), ...apps.map((a) => `  - ${a.nome}: ${gbTexto(a.rssBytes)} GB`));
  }
  return linhas;
}

function hooks({ dir, agoraMs, dirConfig, config }) {
  const partes = [];
  const itens = typeof dirConfig === 'string' ? lerItensDoIndice(path.join(dirConfig, 'projects'), agoraMs - SEMANA_MS, dir) : null;
  if (itens !== null) {
    const resumo = resumirCusto(itens, mapaDePlugins(lerInstalados(dirConfig), lerHooksDoPlugin), agoraMs - SEMANA_MS);
    const com = resumo.plugins.filter((p) => p.p95 !== null).sort((a, b) => b.p95 - a.p95).slice(0, PLUGINS_HOOKS_MAX);
    if (com.length > 0) partes.push(com.map((p) => `${p.plugin} p95 ${p.p95} ms`).join('; '));
  }
  if (partes.length === 0) partes.push(T('sem medida nos últimos 7 dias'));
  const desligadas = abrirTetos(dir, agoraMs, { config }).desligadas();
  if (desligadas.length > 0) partes.push(textoDesligadas(desligadas));
  return partes.join(' · ');
}

function textoDesligadas(desligadas) {
  const lista = desligadas.map((d) => T`${ROTULO_PARTE[d.nome]}, até ${hhmm(d.ateMs)}`).join('; ');
  return T`desligada por 24 h: ${lista}`;
}

function reparos(dir, agoraMs) {
  const r = lerEventos(dir, agoraMs)
    .filter((e) => e.tipo === 'reparo' && e.detalhe !== null && !e.detalhe.startsWith('teto:') && agoraMs - Date.parse(e.at) <= SEMANA_MS)
    .map((e) => e.detalhe);
  return r.length === 0 ? T('nenhum') : T`${r.length} nos últimos 7 dias: ${r.slice(-5).join('; ')}`;
}

function compat({ dir, raizPlugin, versaoNode, versaoClaude, config }) {
  if (!config.compat) return T('conferência desligada (saude.compat)');
  const plugin = versaoPlugin(raizPlugin);
  const pkg = raizPlugin === null ? { ok: false } : lerJson(path.join(raizPlugin, 'package.json'), 64 * 1024);
  const minimos = pkg.ok && ehObjeto(pkg.valor) ? pkg.valor.compat : null;
  const inst = lerJson(path.join(dir, 'painel', 'instalado.json'), 4096);
  const extensao = inst.ok && ehObjeto(inst.valor) && typeof inst.valor.versao === 'string' ? inst.valor.versao : null;
  const itens = conferirCompat({ node: versaoNode, claudeCode: versaoClaude, extensao, plugin }, minimos);
  if (itens.length > 0) return itens.map(descreverItem).join('; ');
  const node = String(versaoNode).replace(/^v/, '');
  const versoes = [
    `Node ${node}`,
    ...(plugin === null ? [] : [`plugin ${plugin}`]),
    ...(extensao === null ? [] : [T`extensão ${extensao}`]),
  ];
  return T`em dia (${versoes.join(', ')})`;
}

// v0.5.6 (Task 6): o .vsix que a instalação do painel deixa na pasta de
// dados, para instalar em outro PC. Só com o arquivo regular presente; o
// relatório é decision: block, então o caminho vai só ao usuário. O nome é o
// de ID_EXTENSAO (painel/vsix.js), repetido para não carregar o zlib aqui.
function vsixDoPainel(dir, versao) {
  try {
    if (typeof dir !== 'string' || versao === null) return null;
    const vsix = path.join(dir, 'painel', `claude-hadouken-painel-${versao}.vsix`);
    return fs.lstatSync(vsix).isFile() ? vsix : null;
  } catch {
    return null;
  }
}

function conflitos(dir, agoraMs, config) {
  if (!config.conflitos) return T('conferência desligada (saude.conflitos)');
  if (lerArquivoConflitos(dir) === null) return T('ainda não conferido (o coletor confere uma vez por dia)');
  const itens = lerConflitos(dir, agoraMs);
  return itens.length === 0 ? T('nenhum') : itens.map(descreverItem).join('; ');
}

function dados(dir, config, { comMaiores = true } = {}) {
  const m = medirDados(dir);
  if (m.totalBytes === null) return T('não deu para medir');
  const usado = tamanho(m.totalBytes);
  const total = config.limpeza?.ligada ? T`${usado} de ${config.limpeza.mb} MB` : T`${usado} (limpeza desligada)`;
  const maiores = !comMaiores || m.maiores.length === 0 ? '' : ` ${T`(maiores: ${m.maiores.map((a) => `${a.nome} ${tamanho(a.bytes)}`).join(', ')})`}`;
  return `${total}${maiores}`;
}

// Sem dirConfig (a janela), não lê o índice dos transcripts: só as contagens,
// sem a estimativa de tokens.
function semana({ dir, agoraMs, dirConfig, config }) {
  if (!config.economia) return T('resumo desligado (saude.economia)');
  const respostas = typeof dirConfig === 'string' ? respostasSubagenteDoIndice(path.join(dirConfig, 'projects'), agoraMs - SEMANA_MS, dir, agoraMs) : [];
  return resumoEconomia({ dir, agoraMs, respostasSubagente: respostas }).texto ?? T('nada a contar');
}

// A linha de baixo da seção "PC agora" na janela do VS Code (Task 13): hooks,
// reparos, compat, conflitos, dados (sem os maiores) e economia (sem tokens),
// sem ler índice nenhum (a janela pede a cada 5 s). Hooks aqui são só as
// partes desligadas pelo teto. Nunca lança.
export function resumoCurto({ dir, agoraMs = Date.now(), config, raizPlugin = null, versaoNode = process.version, versaoClaude }) {
  const ctx = { dir, agoraMs, raizPlugin, versaoNode, versaoClaude, config };
  const parte = (rotulo, fn) => {
    try { return `${rotulo}: ${fn()}`; } catch { return `${rotulo}: ${T('não deu para ler agora')}`; }
  };
  return [
    parte(T('Hooks'), () => {
      const d = abrirTetos(dir, agoraMs, { config }).desligadas();
      return d.length === 0 ? T('no tempo') : textoDesligadas(d);
    }),
    parte(T('Reparos'), () => reparos(dir, agoraMs)),
    parte(T('Compat'), () => compat(ctx)),
    ...(raizPlugin === null ? [] : [parte(T('Instalação'), () => textoInstalacao(conferirInstalacao({ dir, raiz: raizPlugin })))]),
    parte(T('Conflitos'), () => conflitos(dir, agoraMs, config)),
    parte(T('Dados'), () => dados(dir, config, { comMaiores: false })),
    parte(T('Economia'), () => semana({ dir, agoraMs, dirConfig: null, config })),
    parte(T('Plano'), () => textoPlano(planoEfetivo(dir))),
  ].join(' · ');
}

// opções: dir, agoraMs, config (configSaude), raizPlugin, dirConfig (a pasta
// do Claude Code), versaoNode, versaoClaude, sessionId e cwd (o contexto da
// conversa). Devolve o texto. Nunca lança.
export function relatorioSaude(opcoes) {
  const {
    dir, agoraMs = Date.now(), versaoNode = process.version, versaoClaude = process.env.CLAUDE_CODE_VERSION,
  } = opcoes;
  let config;
  try { config = opcoes.config ?? configSaude(dir); } catch { config = {}; }
  const raizPlugin = typeof opcoes.raizPlugin === 'string' && path.isAbsolute(opcoes.raizPlugin) ? opcoes.raizPlugin : null;
  let dirConfig = opcoes.dirConfig;
  if (dirConfig === undefined) {
    try { dirConfig = dirConfigClaude(process.env, os.homedir()); } catch { dirConfig = null; }
  }
  const ctx = { dir, agoraMs, raizPlugin, dirConfig, versaoNode, versaoClaude, config };
  const plugin = (() => { try { return versaoPlugin(raizPlugin); } catch { return null; } })();
  const titulo = T`hadouken${plugin === null ? '' : ` ${plugin}`} · saúde`;
  const L = [];
  try {
    const { leitura, idadeMs } = lerSaude(dir, agoraMs);
    if (leitura !== null) L.push(T`${titulo} (leitura de ${idade(idadeMs)} atrás)`, '', ...linhasPc(leitura, config));
    else if (idadeMs !== null) L.push(T`${titulo}: a última leitura do PC tem ${idade(idadeMs)}; a próxima vem em instantes.`);
    else L.push(T`${titulo}: a primeira leitura do PC vem em instantes.`);
  } catch {
    L.push(T`${titulo}: não deu para ler a saúde do PC agora.`);
  }
  L.push('', secao(T('Modo'), () => {
    const m = lerModo(dir, agoraMs);
    return m.leve ? T`leve até ${hhmm(m.ateMs)} (/hadouken:saude normal para voltar)` : T('normal (/hadouken:saude leve para aliviar o PC por 4 h)');
  }));
  L.push(secao(T('Ctx'), () => linhaContexto({ dir, agoraMs, dirConfig, sessionId: opcoes.sessionId, cwd: opcoes.cwd })));
  L.push(secao(T('Hooks'), () => hooks(ctx)));
  L.push(secao(T('Reparo'), () => reparos(dir, agoraMs)));
  L.push(secao(T('Compat'), () => compat(ctx)));
  L.push(secao(T('Instal.'), () => textoInstalacao(conferirInstalacao({ dir, raiz: raizPlugin, ...(typeof dirConfig === 'string' ? { dirConfig } : {}) }))));
  L.push(secao(T('Agentes'), () => modelos(dir)));
  const painel = vsixDoPainel(dir, plugin);
  if (painel !== null) L.push(secao(T('Painel'), () => T`${painel} (outro PC: code --install-extension <esse arquivo>)`));
  L.push(secao(T('Confl.'), () => conflitos(dir, agoraMs, config)));
  L.push(secao(T('Dados'), () => dados(dir, config)));
  L.push(secao(T('Semana'), () => semana(ctx)));
  L.push(secao(T('Plano'), () => textoPlano(planoEfetivo(dir))));
  return L.join('\n');
}
