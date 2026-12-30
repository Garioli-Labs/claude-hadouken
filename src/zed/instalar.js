import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { codigoErro, ehObjeto, esperar, RENOMEAR_ESPERA_MS, RENOMEAR_TRANSITORIOS, renomearDeNovo } from '../base.js';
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
//                                 não existiam. versao null: não chegou ao fim
// <dirDados>/zed/*.antes          a cópia de cada arquivo antes da última mudança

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

const UTF8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
// null: não existe. Fora de UTF-8 não é tocado: regravar trocaria as letras.
function lerTexto(arquivo) {
  let bytes;
  try {
    if (fs.statSync(arquivo).size > ARQUIVO_MAX) throw falha('arquivo-ilegivel');
    bytes = fs.readFileSync(arquivo);
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
  try { return UTF8.decode(bytes); } catch { throw falha('arquivo-ilegivel'); }
}

function renomear(de, para) {
  for (let n = 1; ; n += 1) {
    try { fs.renameSync(de, para); return; } catch (e) { if (!renomearDeNovo(e, n)) throw e; }
    esperar(RENOMEAR_ESPERA_MS);
  }
}

// Guarda a cópia e troca o arquivo inteiro de uma vez. `antes`: o que foi lido;
// se o Zed gravou nesse meio-tempo, nada muda. Um link (dotfiles) continua link.
function trocar(dir, arquivo, antes, depois) {
  if (antes !== null) fs.writeFileSync(path.join(pastaZed(dir), `${path.basename(arquivo)}.antes`), antes, { mode: 0o600 });
  let alvo = arquivo;
  try { alvo = fs.realpathSync(arquivo); } catch { fs.mkdirSync(path.dirname(arquivo), { recursive: true }); }
  const tmp = `${alvo}.hadouken-${process.pid}.tmp`;
  try {
    const modo = fs.statSync(alvo, { throwIfNoEntry: false })?.mode;
    fs.writeFileSync(tmp, depois, modo === undefined ? {} : { mode: modo & 0o777 });
    if (lerTexto(alvo) !== antes) throw falha('mudou');
    renomear(tmp, alvo);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

// Põe o trecho e devolve se o arquivo nasceu agora. `velho`: o trecho nosso que
// sai na mesma gravação, para nunca faltar um dos dois.
function porTrecho(dir, arquivo, trecho, abre, velho = null) {
  const antes = lerTexto(arquivo);
  const depois = inserir(velho === null ? (antes ?? '') : tirar(antes, velho), trecho, abre);
  if (depois === null) throw falha('arquivo-ilegivel');
  trocar(dir, arquivo, antes, depois);
  return antes === null;
}

// Tira o trecho. Arquivo que nasceu aqui e ficou vazio sai junto. `sobrou`: diz,
// pelo conteúdo, se o nosso ainda está lá. Devolve false quando a pessoa mudou o
// trecho: ele fica como ela deixou.
function tirarTrecho(dir, arquivo, trecho, nasceuAqui, sobrou) {
  const antes = lerTexto(arquivo);
  if (antes === null) return true;
  const depois = tirar(antes, trecho);
  if (depois === null) return !sobrou(lerJsonc(antes).valor);
  if (nasceuAqui && /^\s*(\[\s*\]|\{\s*\})\s*$/.test(depois)) fs.rmSync(fs.realpathSync(arquivo));
  else trocar(dir, arquivo, antes, depois);
  return true;
}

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

const arquivosDoZed = (pastas) => ({ tasks: path.join(pastas.config, 'tasks.json'), settings: path.join(pastas.config, 'settings.json') });

// O que há nos dois arquivos, lido antes de qualquer escrita: um que nem o Zed
// lê interrompe com tudo como estava.
function lerOsDois({ tasks, settings }) {
  const lidos = [tasks, settings].map((a) => lerJsonc(lerTexto(a) ?? ''));
  if (!lidos.every((l) => l.ok)) throw falha('arquivo-ilegivel');
  return { tasks: lidos[0].valor, settings: lidos[1].valor };
}

// Põe a tarefa, ou troca a que uma versão anterior pôs. `r`: o registro.
// `por`: falso na atualização, em que a tarefa que a pessoa apagou não volta.
function porTarefa({ dir, tarefa, tasks, r, por, nasceu, anotar }) {
  const texto = lerTexto(tasks) ?? '';
  const velha = r.tarefa !== null && r.tarefa !== tarefa && tirar(texto, r.tarefa) !== null ? r.tarefa : null;
  // Registro perdido, ou parado no meio, com a tarefa já lá: volta a ser nossa.
  const jaLa = tirar(texto, tarefa) !== null;
  if (velha === null && !jaLa && (!por || temTarefa(lerJsonc(texto).valor))) return;
  if (!jaLa) nasceu('tasks.json', porTrecho(dir, tasks, tarefa, '[', velha));
  r.tarefa = tarefa;
  anotar();
}

function instalarJa({ dir, raizPlugin, soAtualizar, agoraMs, pastas, env }) {
  const versao = versaoDoPlugin(raizPlugin);
  if (versao === null) return { ok: false, motivo: 'plugin-invalido' };
  const antes = lerRegistro(dir);
  if (soAtualizar && antes === null) return { ok: false, motivo: 'nao-instalado' };
  const { tasks, settings } = arquivosDoZed(pastas);
  const ha = lerOsDois({ tasks, settings });
  if (!Array.isArray(ha.tasks ?? []) || !ehObjeto(ha.settings ?? {})) return { ok: false, motivo: 'arquivo-ilegivel' };

  const r = { versao: null, em: new Date(agoraMs).toISOString(), tarefa: null, ajuste: false, criados: [], ...antes };
  r.em = new Date(agoraMs).toISOString();
  // O que a pessoa apagou só não volta quando uma instalação chegou ao fim.
  const por = !soAtualizar || r.versao === null;
  // Gravado a cada passo: se algo falhar no meio, o remover sabe o que tirar. A
  // versão entra só no fim, para a próxima vez tentar de novo o que faltou.
  const anotar = () => { if (!gravarJsonAtomico(arqInstalado(dir), r).ok) throw falha('escrita'); };
  const nasceu = (nome, sim) => { if (sim) r.criados = [...new Set([...r.criados, nome])]; };
  anotar();
  if (por || fs.existsSync(path.join(pastas.extensoes, 'installed', ID))) porExtensao(raizPlugin, pastas.extensoes);
  porTarefa({ dir, tarefa: tarefaDoZed({ dir, env }), tasks, r, por, nasceu, anotar });
  const lente = ha.settings?.code_lens;
  if (lente === undefined && por) {
    nasceu('settings.json', porTrecho(dir, settings, AJUSTE, '{'));
    r.ajuste = true;
  }
  r.versao = versao;
  anotar();
  return { ok: true, motivo: lente === 'off' ? 'lente-desligada' : 'ok' };
}

function tirarExtensao(extensoes) {
  const extensao = path.join(extensoes, 'installed', ID);
  if (!fs.lstatSync(extensao, { throwIfNoEntry: false })?.isSymbolicLink()) fs.rmSync(extensao, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  // A pasta de trabalho, vazia, fica presa enquanto o Zed aberto descarrega a
  // extensão. Se ele demorar, ela sobra, e nada depende dela.
  try { fs.rmSync(path.join(extensoes, 'work', ID), { recursive: true, force: true, maxRetries: 7, retryDelay: 100 }); } catch { /* fica */ }
}

function removerJa({ dir, pastas }) {
  const r = lerRegistro(dir);
  if (r === null) return { ok: false, motivo: 'nao-instalado' };
  const { tasks, settings } = arquivosDoZed(pastas);
  const ha = lerOsDois({ tasks, settings });
  const criados = Array.isArray(r.criados) ? r.criados : [];
  const ficou = [];
  if (typeof r.tarefa === 'string' && !tirarTrecho(dir, tasks, r.tarefa, criados.includes('tasks.json'), temTarefa)) ficou.push('tasks.json');
  if (r.ajuste === true && !tirarTrecho(dir, settings, AJUSTE, criados.includes('settings.json'), (v) => v?.code_lens !== undefined)) ficou.push('settings.json');
  // Tarefa que não é desta pasta de dados: outra conta usa a mesma extensão.
  if (r.tarefa !== null || !temTarefa(ha.tasks)) tirarExtensao(pastas.extensoes);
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
