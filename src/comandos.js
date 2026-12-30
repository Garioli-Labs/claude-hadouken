import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { caminhoDoAmbiente, dirDados } from './base.js';
import { codigoErro, gerarRelatorio } from './consumo.js';
import { textos } from './idioma-textos.js';
import { formatarMarkdown } from './relatorio.js';
import { jsonSeguro, REGRA_JSON_SEGURO } from './util.js';

// Comandos do CLI (addendum da Task 10, A, B, D e F). cli.js roda ao ser
// importado pelo shim (<dirDados>/bin/cli.mjs), então a lógica mora aqui,
// testável em processo:
// - tabela fixa de comandos, consultada com Object.hasOwn; o argv nunca é
//   ecoado (comando desconhecido imprime a linha de uso fixa, código 1);
// - `consumo` aceita só `--json` (literal exato); o resto é ignorado;
// - `instalar` carrega instalar-cli.js (Task 11) sob demanda e repassa só as
//   flags conhecidas; sem o módulo, "ainda não disponível" com código 0;
// - `painel instalar` (spec E4, Task 4) carrega painel/instalar-painel.js sob
//   demanda e instala a extensão do painel no VS Code; é o que o SessionStart
//   dispara em segundo plano. Sai {"ok":true} com 0 ou {"ok":false,"motivo"}
//   com 1, motivo só da lista fixa; `painel` sem `instalar` é a linha de uso;
// - erro interno imprime só `erro interno (<código da lista>)`, código 1;
// - escreve, espera o callback da escrita, põe process.exitCode e só então
//   chama process.exit() sem argumento (o exitCode que instalar-cli.js pôs
//   vale como está).

const T = textos('consumo');

export const uso = () => T('uso: cli.js consumo [--json] | instalar [--aplicar] [--substituir] [--remover] | painel instalar | orca instalar|remover | zed instalar|remover');
export const naoDisponivel = () => T('instalar: ainda não disponível');
const FLAGS_INSTALAR = new Set(['--aplicar', '--substituir', '--remover']);
const URL_INSTALAR = new URL('./instalar-cli.js', import.meta.url).href;
// Prazo da coleta do GitHub, passado explicitamente (addendum D).
const PRAZO_GITHUB_MS = 10_000;
// Teto de espera pelo callback da escrita: stdout travado não segura o CLI.
const ESCRITA_MAX_MS = 10_000;

// A saída do `consumo --json` passa por jsonSeguro (util.js): o que um
// terminal ou o modelo leriam como controle sai em \u, a mesma regra do
// instalar. Continua exportado daqui.
export { jsonSeguro };

// Só para os testes (test/sem-icu.test.js): fonte, flags e reserva da regra
// de jsonSeguro. Nada do plugin lê isto.
export const _reservas = Object.freeze({ ESCAPAR: REGRA_JSON_SEGURO });

// HADOUKEN_TESTE_GH=ausente (o valor exato, documentado no relatório da
// Task 10): o coletor recebe um executor que responde 'gh ausente' sem criar
// processo nenhum, e a seção GitHub do relatório sai indisponível. Os testes
// do CLI em processo filho o usam (e provam, com uma sentinela no PATH, que o
// gh de verdade não roda), mas nada o restringe a eles: vale sempre que está
// no ambiente da sessão, que é confiável (SECURITY.md). Qualquer outro valor,
// inclusive um caminho de programa, absoluto ou não, é ignorado: o gh segue
// resolvido pelo PATH (executavel.js), e o valor nunca vira programa.
function ghDeTeste() {
  return process.env.HADOUKEN_TESTE_GH === 'ausente' ? async () => ({ ok: false, motivo: 'gh ausente' }) : undefined;
}

async function consumo(args) {
  const json = args.includes('--json');
  const r = await gerarRelatorio({ gh: ghDeTeste(), prazoGithubMs: PRAZO_GITHUB_MS });
  if (!r.ok) return { texto: `${T`erro interno (${codigoErro({ code: r.motivo })})`}\n`, codigo: 1 };
  return { texto: `${json ? jsonSeguro(r.relatorio) : formatarMarkdown(r.relatorio)}\n`, codigo: 0 };
}

// O import que falhou é o do próprio alvo (módulo da Task 11 ainda não
// instalado), e não um import que falta dentro dele: e.url === alvo (Node
// >= 20.10) ou, sem e.url, a mensagem começar por "Cannot find module
// '<caminho do alvo>'" (Node 20.0 a 20.9), o mesmo critério do shim.
function faltaOAlvo(e, url) {
  try {
    if (e?.code !== 'ERR_MODULE_NOT_FOUND') return false;
    if (typeof e.url === 'string') return e.url === url;
    return typeof e.message === 'string' && e.message.startsWith(`Cannot find module '${fileURLToPath(url)}'`);
  } catch {
    return false;
  }
}

// `instalar` da Task 11: instalar-cli.js exporta async instalar(args), que
// escreve no stdout e põe process.exitCode (1 nas recusas). Só --aplicar,
// --substituir e --remover passam, na ordem em que vieram, sem repetir.
// Devolve { texto: '', codigo: null }: null diz a rodarCli que o exitCode
// posto pelo módulo é o código de saída. `opcoes.url` existe para os testes.
export async function instalar(args, opcoes) {
  const url = typeof opcoes?.url === 'string' ? opcoes.url : URL_INSTALAR;
  const flags = [];
  for (const a of Array.isArray(args) ? args : []) if (FLAGS_INSTALAR.has(a) && !flags.includes(a)) flags.push(a);
  let m;
  try {
    m = await import(url);
  } catch (e) {
    if (faltaOAlvo(e, url)) return { texto: `${naoDisponivel()}\n`, codigo: 0 };
    throw e;
  }
  if (typeof m.instalar !== 'function') throw new TypeError('instalar ausente');
  await m.instalar(flags);
  return { texto: '', codigo: null };
}

const raizDoPlugin = () => caminhoDoAmbiente(process.env.CLAUDE_PLUGIN_ROOT) ?? path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Motivo de falha do instalador do painel que pode sair no stdout: minúsculas
// e hífen, como os da lista fixa de instalar-painel.js; qualquer outro vira
// 'erro'.
const MOTIVO_PAINEL = /^[a-z-]{1,40}$/;

// `painel instalar`: instala a extensão do painel com a pasta de dados
// (dirDados; null vira 'sem-pasta' lá) e a raiz do plugin, que é
// CLAUDE_PLUGIN_ROOT quando for caminho absoluto completo e, senão, a pasta
// dois níveis acima deste arquivo (o plugin de onde o CLI roda). Outro
// subcomando, ou nenhum: a linha de uso, código 1. Argumentos depois de
// `instalar` são ignorados. `opcoes.instalarPainel` existe para os testes.
export async function painel(args, opcoes) {
  const lista = Array.isArray(args) ? args : [];
  if (lista[0] !== 'instalar') return { texto: `${uso()}\n`, codigo: 1 };
  const instalarPainel = typeof opcoes?.instalarPainel === 'function'
    ? opcoes.instalarPainel
    : (await import('./painel/instalar-painel.js')).instalarPainel;
  const r = await instalarPainel({ dir: dirDados(), raizPlugin: raizDoPlugin(), agoraMs: Date.now() });
  if (r?.ok === true) return { texto: '{"ok":true}\n', codigo: 0 };
  const motivo = typeof r?.motivo === 'string' && MOTIVO_PAINEL.test(r.motivo) ? r.motivo : 'erro';
  return { texto: `${JSON.stringify({ ok: false, motivo })}\n`, codigo: 1 };
}

// `orca instalar | remover` (v1.1.0), para a pessoa; `orca atualizar` é o que o
// início de sessão dispara em segundo plano, e não instala em quem não tem.
export async function orca(args, deps) {
  const acao = Array.isArray(args) ? args[0] : undefined;
  if (!['instalar', 'remover', 'atualizar'].includes(acao)) return { texto: `${uso()}\n`, codigo: 1 };
  const { instalarNoOrca, removerDoOrca } = deps ?? await import('./orca/instalar.js');
  const { motivoOrca, textoAprovar } = await import('./orca/textos.js');
  const r = acao === 'remover' ? await removerDoOrca({ dir: dirDados() }) : await instalarNoOrca({ dir: dirDados(), raizPlugin: raizDoPlugin(), soAtualizar: acao === 'atualizar' });
  if (r.ok && r.motivo === 'sem-orca') return { texto: `${T('Orca não encontrado neste PC. Apaguei os arquivos do Hadouken para ele; se o Orca ainda estiver instalado, tire o Hadouken na tela de plugins dele.')}\n`, codigo: 0 };
  if (r.ok) return { texto: `${acao === 'remover' ? T('Hadouken removido do Orca.') : T('Hadouken instalado no Orca.')}\n`, codigo: 0 };
  if (r.motivo === 'aprovar') return { texto: `${textoAprovar(r.comando)}\n`, codigo: 3 };
  return { texto: `${T`Não deu certo: ${motivoOrca(r.motivo)}.`}\n`, codigo: 1 };
}

// v1.2.0. `servidor`: o que a extensão do Zed inicia; vive até ele fechar.
// `painel`: a tela no terminal dele, aberta pela tarefa.
// `instalar | remover` são para a pessoa; `atualizar` é do início da sessão.
export async function zed(args, deps) {
  if (args[0] === 'servidor') {
    await (await import('./zed/servidor.js')).rodarServidor();
    return { texto: '', codigo: 0 };
  }
  if (args[0] === 'painel') {
    const { rodarPainel } = await import('./zed/painel.js');
    if (await rodarPainel({ pasta: caminhoDoAmbiente(process.env.HADOUKEN_PROJETO) })) return { texto: '', codigo: 0 };
    return { texto: `${T('O painel só abre num terminal, fora do Claude Code. Se este Zed foi aberto pelo Claude Code, feche-o e abra pelo menu do sistema.')}\n`, codigo: 1 };
  }
  if (!['instalar', 'remover', 'atualizar'].includes(args[0])) return { texto: `${uso()}\n`, codigo: 1 };
  const { instalarNoZed, removerDoZed } = deps ?? await import('./zed/instalar.js');
  const { comoAbrir, lenteDesligada, motivoZed, oQueFicou } = await import('./zed/textos.js');
  const remover = args[0] === 'remover';
  const r = remover ? await removerDoZed({ dir: dirDados() }) : await instalarNoZed({ dir: dirDados(), raizPlugin: raizDoPlugin(), soAtualizar: args[0] === 'atualizar' });
  if (!r.ok) return { texto: `${T`Não deu certo: ${motivoZed(r.motivo)}.`}\n`, codigo: 1 };
  const linhas = remover ? [T('Hadouken removido do Zed.')] : [T('Hadouken instalado no Zed.'), comoAbrir()];
  if (r.motivo === 'ficou') linhas.push(oQueFicou(r.ficou));
  if (r.motivo === 'lente-desligada') linhas.push(lenteDesligada());
  return { texto: `${linhas.join('\n')}\n`, codigo: 0 };
}

const COMANDOS = Object.freeze({ __proto__: null, consumo, instalar: (args) => instalar(args), painel: (args) => painel(args), orca: (args) => orca(args), zed: (args) => zed(args) });

// Escreve no stdout e resolve no callback da escrita (ou num erro do stdout,
// ou no teto de 10 s). Nunca rejeita.
function escreverPadrao(texto) {
  return new Promise((resolve) => {
    let feito = false;
    let timer = null;
    const fim = () => {
      if (feito) return;
      feito = true;
      if (timer !== null) clearTimeout(timer);
      resolve();
    };
    timer = setTimeout(fim, ESCRITA_MAX_MS);
    try {
      process.stdout.once('error', fim);
      process.stdout.write(texto, fim);
    } catch {
      fim();
    }
  });
}

// Põe o código em process.exitCode e sai com process.exit() sem argumento.
const sairPadrao = (codigo) => {
  process.exitCode = codigo;
  process.exit();
};

// Código já posto em process.exitCode (por instalar-cli.js), ou 0.
function codigoDoProcesso() {
  const c = process.exitCode;
  return Number.isInteger(c) && c >= 0 && c <= 255 ? c : 0;
}

// Roda o comando de argv[0] com o resto do argv, escreve a saída, espera a
// escrita e chama sair(código): o do comando, ou, quando ele devolve null
// (instalar), o que já está em process.exitCode. `opcoes` (escrever, sair,
// comandos) existe para os testes. Nunca rejeita.
export async function rodarCli(argv, opcoes) {
  let escrever = escreverPadrao;
  let sair = sairPadrao;
  let comandos = COMANDOS;
  try {
    if (opcoes !== null && typeof opcoes === 'object') {
      if (typeof opcoes.escrever === 'function') escrever = opcoes.escrever;
      if (typeof opcoes.sair === 'function') sair = opcoes.sair;
      if (opcoes.comandos !== null && typeof opcoes.comandos === 'object') comandos = opcoes.comandos;
    }
  } catch {
    // opções ilegíveis: os padrões
  }
  let texto = `${uso()}\n`;
  let codigo = 1;
  try {
    const lista = Array.isArray(argv) ? argv : [];
    const nome = lista[0];
    if (typeof nome === 'string' && Object.hasOwn(comandos, nome) && typeof comandos[nome] === 'function') {
      const resto = lista.slice(1).filter((a) => typeof a === 'string');
      const r = await comandos[nome](resto);
      texto = typeof r?.texto === 'string' ? r.texto : '';
      codigo = r?.codigo === null ? null : Number.isInteger(r?.codigo) ? r.codigo : 1;
    }
  } catch (e) {
    texto = `${T`erro interno (${codigoErro(e)})`}\n`;
    codigo = 1;
  }
  try {
    await escrever(texto);
  } catch {
    // stdout fechado (EPIPE): sai assim mesmo
  }
  sair(codigo === null ? codigoDoProcesso() : codigo);
}
