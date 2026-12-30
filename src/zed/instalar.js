import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { codigoErro, ehObjeto, RENOMEAR_TRANSITORIOS } from '../base.js';
import { gravarJsonAtomico, lerJson } from '../estado.js';
import { versaoDoPlugin } from '../painel/instalar-painel.js';
import { esperarVez } from '../painel/vez.js';
import { acharZed, pastasDoZed } from './achar.js';
import { inserir, lerJsonc, tirar } from './jsonc.js';

// Põe, atualiza e tira o Hadouken do Zed (v1.2.0). São três coisas:
//  - a extensão das lições, na pasta de extensões dele (o Zed aberto a percebe);
//  - a tarefa "Hadouken", no tasks.json;
//  - "code_lens": "on", no settings.json, sem o que as lições não aparecem.
// Os dois arquivos são da pessoa: entra e sai só o nosso trecho, com cópia antes.
//
// <dirDados>/zed/instalado.json   { versao, em, tarefa, ajuste, criados }: os
//                                 trechos como foram escritos e os arquivos que
//                                 não existiam
// <dirDados>/zed/*.antes          a cópia de cada arquivo antes da primeira mudança

const ID = 'claude-hadouken';
const AJUSTE = '"code_lens": "on"';
const ARQUIVO_MAX = 4 * 1024 * 1024;

export const pastaZed = (dir) => path.join(dir, 'zed');
export const arqInstalado = (dir) => path.join(pastaZed(dir), 'instalado.json');

const falha = (motivo) => Object.assign(new Error(motivo), { motivo });
const RECUSA = new Set([...RENOMEAR_TRANSITORIOS, 'EROFS']);

// A tarefa do Zed. O Zed não põe aspas nos argumentos, então nenhum caminho vai
// neles: a pasta do cli.mjs é o cwd, e a do projeto vai no ambiente.
export function tarefaDoZed({ dir, env = process.env }) {
  const tarefa = {
    label: 'Hadouken',
    command: 'node',
    args: ['cli.mjs', 'zed', 'painel'],
    cwd: path.join(dir, 'bin').replaceAll('\\', '/'),
    env: { HADOUKEN_PROJETO: '${ZED_WORKTREE_ROOT:}', ...(env.HADOUKEN_HOME ? { HADOUKEN_HOME: dir } : {}) }, // eslint-disable-line no-template-curly-in-string
    reveal_target: 'center',
    hide: 'on_success',
    show_summary: false,
    show_command: false,
  };
  return JSON.stringify(tarefa, null, 2);
}

function lerTexto(arquivo) {
  try {
    if (fs.statSync(arquivo).size > ARQUIVO_MAX) throw falha('arquivo-ilegivel');
    return fs.readFileSync(arquivo, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

// Troca o arquivo inteiro de uma vez. Um link (dotfiles) continua link.
function gravarTexto(arquivo, texto) {
  let alvo = arquivo;
  try { alvo = fs.realpathSync(arquivo); } catch { fs.mkdirSync(path.dirname(arquivo), { recursive: true }); }
  const tmp = `${alvo}.hadouken-${process.pid}.tmp`;
  try {
    const modo = fs.statSync(alvo, { throwIfNoEntry: false })?.mode;
    fs.writeFileSync(tmp, texto, modo === undefined ? {} : { mode: modo & 0o777 });
    fs.renameSync(tmp, alvo);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

function guardarCopia(dir, arquivo, texto) {
  const copia = path.join(pastaZed(dir), `${path.basename(arquivo)}.antes`);
  if (!fs.existsSync(copia)) fs.writeFileSync(copia, texto, { mode: 0o600 });
}

// Põe o trecho e devolve se o arquivo nasceu agora.
function porTrecho(dir, arquivo, trecho, abre) {
  const antes = lerTexto(arquivo);
  const depois = inserir(antes ?? '', trecho, abre);
  if (depois === null) throw falha('arquivo-ilegivel');
  if (antes !== null) guardarCopia(dir, arquivo, antes);
  gravarTexto(arquivo, depois);
  return antes === null;
}

// Tira o trecho. Arquivo que nasceu aqui e ficou vazio sai junto. Devolve false
// quando a pessoa mudou o trecho: ele fica como ela deixou.
function tirarTrecho(arquivo, trecho, nasceuAqui) {
  const antes = lerTexto(arquivo);
  if (antes === null) return true;
  const depois = tirar(antes, trecho);
  if (depois === null) return !JSON.stringify(lerJsonc(antes).valor ?? null).includes(ID_DO_TRECHO(trecho));
  if (nasceuAqui && /^\s*(\[\s*\]|\{\s*\})\s*$/.test(depois)) fs.rmSync(fs.realpathSync(arquivo));
  else gravarTexto(arquivo, depois);
  return true;
}
// O que ainda denuncia o nosso trecho num arquivo que a pessoa editou.
const ID_DO_TRECHO = (trecho) => (trecho === AJUSTE ? '"code_lens":"on"' : '["cli.mjs","zed","painel"]');

function porExtensao(raizPlugin, extensoes) {
  const de = path.join(raizPlugin, 'zed');
  const para = path.join(extensoes, 'installed', ID);
  // Pasta de desenvolvimento (um link que a pessoa fez): não se mexe.
  if (fs.lstatSync(para, { throwIfNoEntry: false })?.isSymbolicLink()) return;
  const arquivos = {
    'extension.wasm': zlib.brotliDecompressSync(fs.readFileSync(path.join(de, 'extensao.wasm.br'))),
    'extension.toml': fs.readFileSync(path.join(de, 'extensao', 'extension.toml')),
  };
  fs.mkdirSync(para, { recursive: true });
  for (const [nome, bytes] of Object.entries(arquivos)) {
    const alvo = path.join(para, nome);
    if (!fs.existsSync(alvo) || !fs.readFileSync(alvo).equals(bytes)) fs.writeFileSync(alvo, bytes);
  }
}

const temTarefa = (valor) => Array.isArray(valor) && valor.some((t) => ehObjeto(t) && Array.isArray(t.args) && t.args.join(' ') === 'cli.mjs zed painel');
const lerRegistro = (dir) => { const r = lerJson(arqInstalado(dir), 64 * 1024); return r.ok && ehObjeto(r.valor) ? r.valor : null; };

// Põe a tarefa, ou troca a que uma versão anterior pôs. `r`: o registro.
function porTarefa({ dir, env, tasks, r, soAtualizar, nasceu, anotar }) {
  const tarefa = tarefaDoZed({ dir, env });
  if (r.tarefa !== null && r.tarefa !== tarefa && tirar(lerTexto(tasks) ?? '', r.tarefa) !== null) {
    gravarTexto(tasks, tirar(lerTexto(tasks), r.tarefa));
  }
  // Registro perdido com a nossa tarefa ainda lá: volta a ser nossa.
  if (r.tarefa === null && tirar(lerTexto(tasks) ?? '', tarefa) !== null) { r.tarefa = tarefa; anotar(); }
  // Na atualização, tarefa que a pessoa apagou não volta.
  if (!temTarefa(lerJsonc(lerTexto(tasks) ?? '').valor) && (!soAtualizar || r.tarefa !== tarefa)) {
    nasceu('tasks.json', porTrecho(dir, tasks, tarefa, '['));
    r.tarefa = tarefa;
    anotar();
  }
}

function instalarJa({ dir, raizPlugin, soAtualizar, agoraMs, pastas, env }) {
  const versao = versaoDoPlugin(raizPlugin);
  if (versao === null) return { ok: false, motivo: 'plugin-invalido' };
  const antes = lerRegistro(dir);
  if (soAtualizar && antes === null) return { ok: false, motivo: 'nao-instalado' };
  const tasks = path.join(pastas.config, 'tasks.json');
  const settings = path.join(pastas.config, 'settings.json');
  // Os dois são lidos antes de qualquer escrita: um arquivo que nem o Zed lê
  // interrompe com tudo como estava.
  const [doTasks, doSettings] = [tasks, settings].map((a) => lerJsonc(lerTexto(a) ?? ''));
  if (!doTasks.ok || !doSettings.ok || !Array.isArray(doTasks.valor ?? []) || !ehObjeto(doSettings.valor ?? {})) return { ok: false, motivo: 'arquivo-ilegivel' };

  const r = { versao, em: new Date(agoraMs).toISOString(), tarefa: antes?.tarefa ?? null, ajuste: antes?.ajuste ?? false, criados: Array.isArray(antes?.criados) ? antes.criados : [] };
  // Gravado a cada passo: se algo falhar no meio, o remover sabe o que tirar.
  const anotar = () => { if (!gravarJsonAtomico(arqInstalado(dir), r).ok) throw falha('escrita'); };
  const nasceu = (nome, sim) => { if (sim) r.criados = [...new Set([...r.criados, nome])]; };
  anotar();
  porExtensao(raizPlugin, pastas.extensoes);

  porTarefa({ dir, env, tasks, r, soAtualizar, nasceu, anotar });
  const lente = doSettings.valor?.code_lens;
  if (lente === undefined && !soAtualizar) {
    nasceu('settings.json', porTrecho(dir, settings, AJUSTE, '{'));
    r.ajuste = true;
    anotar();
  }
  return { ok: true, motivo: lente === 'off' ? 'lente-desligada' : 'ok' };
}

function removerJa({ dir, pastas }) {
  const r = lerRegistro(dir);
  if (r === null) return { ok: false, motivo: 'nao-instalado' };
  const criados = Array.isArray(r.criados) ? r.criados : [];
  const ficou = [];
  if (typeof r.tarefa === 'string' && !tirarTrecho(path.join(pastas.config, 'tasks.json'), r.tarefa, criados.includes('tasks.json'))) ficou.push('tasks.json');
  if (r.ajuste === true && !tirarTrecho(path.join(pastas.config, 'settings.json'), AJUSTE, criados.includes('settings.json'))) ficou.push('settings.json');
  const extensao = path.join(pastas.extensoes, 'installed', ID);
  if (!fs.lstatSync(extensao, { throwIfNoEntry: false })?.isSymbolicLink()) fs.rmSync(extensao, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  // A pasta de trabalho, vazia, fica presa enquanto o Zed aberto descarrega a
  // extensão. Se ele demorar, ela sobra, e nada depende dela.
  try { fs.rmSync(path.join(pastas.extensoes, 'work', ID), { recursive: true, force: true, maxRetries: 7, retryDelay: 100 }); } catch { /* fica */ }
  fs.rmSync(arqInstalado(dir), { force: true });
  return { ok: true, motivo: ficou.length > 0 ? 'ficou' : 'ok', ficou };
}

const naVez = async (dir, espera, f) => {
  const vez = await esperarVez(pastaZed(dir), espera);
  if (vez === null) return { ok: false, motivo: 'ocupado' };
  try {
    return f();
  } catch (e) {
    return { ok: false, motivo: e?.motivo ?? (RECUSA.has(codigoErro(e)) ? 'sem-permissao' : 'erro') };
  } finally {
    vez.soltar();
  }
};

// Nunca rejeita. `soAtualizar`: não instala em quem não tem (início de sessão).
export async function instalarNoZed({ dir, raizPlugin, soAtualizar = false, agoraMs = Date.now(), env = process.env, exe = acharZed(env), pastas = pastasDoZed(env), espera }) {
  if (dir === null) return { ok: false, motivo: 'sem-pasta' };
  if (exe === null || pastas === null) return { ok: false, motivo: 'sem-zed' };
  return naVez(dir, espera, () => instalarJa({ dir, raizPlugin, soAtualizar, agoraMs, pastas, env }));
}

// Tira do Zed, esteja ele instalado ou não: os arquivos dele ficam na conta.
export async function removerDoZed({ dir, env = process.env, pastas = pastasDoZed(env), espera }) {
  if (dir === null) return { ok: false, motivo: 'sem-pasta' };
  if (pastas === null) return { ok: false, motivo: 'sem-zed' };
  return naVez(dir, espera, () => removerJa({ dir, pastas }));
}
