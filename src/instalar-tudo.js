import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { ReadStream as TtyReadStream } from 'node:tty';
import { fileURLToPath } from 'node:url';
import { dirDados } from './base.js';
import { aplicarStatusline, arquivoSettings } from './configuracao.js';
import { lerJson } from './estado.js';
import { textos } from './idioma-textos.js';
import { descobrirIdioma } from './idioma.js';
import { instalarPainel, versaoDoPlugin } from './painel/instalar-painel.js';
import { acharOrca, arqInstalado, instalarNoOrca } from './orca/instalar.js';
import { consertoOrca, motivoOrca, textoAprovar } from './orca/textos.js';
import { acharZed } from './zed/achar.js';
import { arqInstalado as arqNoZed, instalarNoZed } from './zed/instalar.js';
import { comoAbrir, consertoZed, lenteDesligada, motivoZed } from './zed/textos.js';
import { sincronizarShims } from './shim.js';
import { ligarAtualizacao, marketplaceConhecido } from './instalar/atualizacao-auto.js';
import { conferirSugeridas, criarClaude, passoDedup, passoKit, passoMatt } from './instalar/claude-cli.js';
import { lerAutos, lerRepos, lerTestadoDoKit } from './instalar/dedup.js';
import { codigoDeSaida, formatarResumo, item } from './instalar/itens.js';

// Instalador de um comando, passos 6 e 7 (spec v0.5.2). O install.sh ou o
// install.ps1 já conferiram o PC, instalaram o hadouken e chamam
// `node <plugin>/src/instalar-tudo.js [opções]` com HADOUKEN_CLAUDE = o
// caminho do claude. Daqui: kit e REA, atualização automática, arquivos da
// barra, barra, item do VS Code, aprendizado e as ferramentas da yu-ux,
// cada um independente (uma exceção vira ✗ daquele item e o resto segue), e
// o resumo de rótulos fixos (itens.js). Perguntas só da barra (outra barra) e
// do aprendizado; sem tty, a resposta é "não". Rodar de novo atualiza e pula
// o que já está certo.

const T = textos('consumo');

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const deNovo = () => T('rode o comando de instalação de novo');
const consertoPainel = () => T('rode node ~/.claude/hadouken/bin/cli.mjs painel instalar');
const consertoBarra = () => T('rode /hadouken:instalar numa sessão');
const consertoAprender = () => T('rode /hadouken:aprender ligar numa sessão');
const semVscode = () => T("VS Code não encontrado; no VS Code, rode Shell Command: Install 'code' command in PATH e instale de novo");
// --com-aprendizado segue aceita (comandos antigos salvos) e não muda nada:
// o aprendizado liga por padrão desde a v0.5.4 (spec v0.5.3 VS Code §7).
const OPCOES = Object.freeze({ '--sim': 'sim', '--substituir-barra': 'substituirBarra', '--sem-extras': 'semExtras', '--com-aprendizado': 'comAprendizado', '--sem-aprender': 'semAprender' });
// O mesmo nome de ARQ_DESLIGADO_USUARIO (aprendizado/ligar.js), sem carregar
// o aprendizado só para isto; test/instalar-tudo.test.js confere os dois.
export const ARQ_DESLIGADO = 'aprendizado-desligado-pelo-usuario';


export function lerOpcoes(argv) {
  const o = { sim: false, substituirBarra: false, semExtras: false, comAprendizado: false, semAprender: false, desconhecidas: [] };
  for (const a of argv) {
    if (Object.hasOwn(OPCOES, a)) o[OPCOES[a]] = true;
    else o.desconhecidas.push(a);
  }
  return o;
}

// "s", "sim", "y", "yes" (sem caixa) são sim; vazio é o padrão; null (sem
// tty) e qualquer outra coisa são não.
export function respostaSim(texto, padrao) {
  if (typeof texto !== 'string') return false;
  const t = texto.trim().toLowerCase();
  if (t === '') return padrao;
  return ['s', 'sim', 'y', 'yes'].includes(t);
}

// Pergunta no terminal. No POSIX lê do /dev/tty (no `curl | bash` a entrada
// é o script) por um tty.ReadStream: um fs.ReadStream deixaria uma leitura
// pendente que segura o processo e engole a resposta seguinte. No Windows,
// da entrada do console, que nunca é destruída (a pergunta seguinte lê dela).
// O prompt vai para o stderr: no install.ps1 o stdout do node passa pelo
// Out-Host, que só mostra linha inteira. Sem tty: `semResposta` (false).
export function criarPerguntar({ plataforma = process.platform, stdin = process.stdin, saida = process.stderr } = {}) {
  return async (texto, padrao, semResposta = false) => {
    let tty = null;
    try {
      let entrada;
      if (plataforma === 'win32') {
        if (!stdin.isTTY) return semResposta;
        entrada = stdin;
      } else {
        tty = new TtyReadStream(fs.openSync('/dev/tty', 'r'));
        entrada = tty;
      }
      const rl = readline.createInterface({ input: entrada, output: saida, terminal: false });
      try {
        return respostaSim(await rl.question(texto), padrao);
      } finally {
        rl.close();
        if (tty === null) entrada.pause();
      }
    } catch {
      return semResposta;
    } finally {
      try { tty?.destroy(); } catch { /* já fechada */ }
    }
  };
}

function pastaConfig(ambiente) {
  const c = ambiente.CLAUDE_CONFIG_DIR;
  if (typeof c === 'string') return path.isAbsolute(c) ? c : null;
  try {
    return path.join(os.homedir(), '.claude');
  } catch {
    return null;
  }
}

async function passo(itens, nome, f) {
  try {
    const i = await f();
    if (i !== null) itens.push(i);
  } catch {
    itens.push(item.falhou(nome, 'erro-interno', deNovo()));
  }
}

function passoAtualizacao({ settings, configDir, agoraMs, ligar }) {
  const nome = T('atualização automática');
  const outra = item.pulado(nome, T('marketplace claude-hadouken de outra fonte'));
  if (!settings.ok) return item.falhou(nome, settings.motivo, deNovo());
  if (configDir !== null && marketplaceConhecido(path.join(configDir, 'plugins', 'known_marketplaces.json')) === 'outra') return outra;
  const r = ligar({ arquivo: settings.arquivo, agoraMs });
  if (r.ok) return r.acao === 'ja-estava' ? item.igual(nome) : item.ok(nome, T('ligada'));
  return r.motivo === 'outra-fonte' ? outra : item.falhou(nome, r.motivo, deNovo());
}

function passoShims({ raizPlugin, sincronizar }) {
  const nome = T('arquivos da barra');
  const r = sincronizar(raizPlugin);
  if (!r.ok) return item.falhou(nome, r.motivo, deNovo());
  return r.alterados.length === 0 ? item.igual(nome) : item.ok(nome, T('em dia'));
}

async function passoBarra({ settings, opcoes, perguntar, agoraMs, aplicar }) {
  const nome = T('barra');
  if (!settings.ok) return item.falhou(nome, settings.motivo, consertoBarra());
  const feito = (r) => {
    if (r.acao === 'ja-instalado') return item.igual(nome);
    return item.ok(nome, r.acao === 'substituir' ? T('instalada no lugar da outra (com backup)') : T('instalada'));
  };
  const r = aplicar({ arquivo: settings.arquivo, agoraMs, substituir: opcoes.substituirBarra });
  if (r.ok) return feito(r);
  if (r.motivo !== 'conflito') return item.falhou(nome, r.motivo, consertoBarra());
  const trocar = !opcoes.sim && (await perguntar(T('Já existe outra barra (statusLine). Trocar pela barra do hadouken? [s/N] '), false));
  if (!trocar) return item.pulado(nome, T('outra barra; rode de novo com --substituir-barra'));
  const r2 = aplicar({ arquivo: settings.arquivo, agoraMs, substituir: true });
  return r2.ok ? feito(r2) : item.falhou(nome, r2.motivo, consertoBarra());
}

async function passoPainel({ dir, raizPlugin, agoraMs, ambiente, instalar }) {
  const nome = T('item do VS Code');
  if (ambiente.HADOUKEN_SEM_PAINEL === '1') return item.pulado(nome, 'HADOUKEN_SEM_PAINEL=1');
  if (dir === null) return item.falhou(nome, 'sem-pasta', deNovo());
  const versao = versaoDoPlugin(raizPlugin);
  const instalado = lerJson(path.join(dir, 'painel', 'instalado.json'), 4096);
  if (versao !== null && instalado.ok && instalado.valor?.versao === versao) return item.igual(nome);
  const r = await instalar({ dir, raizPlugin, agoraMs });
  if (r.ok) return item.ok(nome, T('instalado; recarregue a janela do VS Code'));
  if (r.motivo === 'sem-vscode') return item.pulado(nome, semVscode());
  return item.falhou(nome, r.motivo, consertoPainel());
}

// Só para quem tem o Orca (v1.1.0); sem ele, null e o resumo nem o cita. Com
// --sim e sem terminal ninguém escolheu, e ele fica de fora até a pessoa pedir.
async function passoOrca({ dir, raizPlugin, agoraMs, opcoes, perguntar, achar, instalar, escrever }) {
  const exe = achar();
  if (exe === null) return null;
  const nome = T('painel no Orca');
  const antes = dir === null ? { ok: false } : lerJson(arqInstalado(dir), 4096);
  if (antes.ok && antes.valor?.versao === versaoDoPlugin(raizPlugin)) return item.igual(nome);
  const quer = antes.ok || (!opcoes.sim && await perguntar(T('Achei o Orca neste PC. Instalar o painel do Hadouken nele? [S/n] '), true));
  if (!quer) return item.pulado(nome, consertoOrca());
  const r = await instalar({ dir, raizPlugin, agoraMs, exe });
  if (r.ok) return item.ok(nome, T('instalado'));
  if (r.motivo === 'aprovar') {
    escrever(`\n${textoAprovar(r.comando)}\n`);
    return item.pulado(nome, T('falta a sua aprovação; o comando está acima'));
  }
  if (r.motivo === 'orca-fechado') return item.pulado(nome, `${motivoOrca(r.motivo)}: ${consertoOrca()}`);
  return item.falhou(nome, motivoOrca(r.motivo), consertoOrca());
}

// Só para quem tem o Zed (v1.2.0), nas mesmas condições do Orca. A pergunta diz
// o que muda nos arquivos dele.
async function passoZed({ dir, raizPlugin, agoraMs, opcoes, perguntar, achar, instalar, escrever }) {
  const exe = achar();
  if (exe === null) return null;
  const nome = T('painel no Zed');
  const antes = dir === null ? { ok: false } : lerJson(arqNoZed(dir), 64 * 1024);
  if (antes.ok && antes.valor?.versao === versaoDoPlugin(raizPlugin)) return item.igual(nome);
  const quer = antes.ok || (!opcoes.sim && await perguntar(T('Achei o Zed neste PC. Instalar o Hadouken nele? Acrescenta uma tarefa ao tasks.json e liga as lições ao lado do código no settings.json do Zed, com cópia dos dois. [S/n] '), true));
  if (!quer) return item.pulado(nome, consertoZed());
  const r = await instalar({ dir, raizPlugin, agoraMs, exe });
  if (!r.ok) return item.falhou(nome, motivoZed(r.motivo), consertoZed());
  escrever(`\n${[comoAbrir(), ...(r.motivo === 'lente-desligada' ? [lenteDesligada()] : [])].join('\n')}\n`);
  return item.ok(nome, T('instalado'));
}

// Ligado por padrão, sem perguntar (spec v0.5.3 VS Code §7). Não liga com
// --sem-aprender nem quando o usuário já desligou (o marcador que o desligar
// grava na pasta de dados).
// Antes da v0.5.4, o desligar não gravava o marcador: a pasta otel/ sem o
// ligado.json é de quem já ligou e desligou (revisão do branch, achado 5).
function desligadoPeloUsuario(dir) {
  try {
    if (fs.existsSync(path.join(dir, ARQ_DESLIGADO))) return true;
    return fs.existsSync(path.join(dir, 'otel')) && !fs.existsSync(path.join(dir, 'otel', 'ligado.json'));
  } catch {
    return false;
  }
}

// A marca que o kit também lê (kit/hooks/dependencias.js, ARQ_RECUSA_MATT).
const ARQ_RECUSA_MATT = 'mattpocock-recusado.json';
function recusaDoMatt(dir) {
  const arquivo = dir === null ? null : path.join(dir, ARQ_RECUSA_MATT);
  return {
    recusado: () => arquivo !== null && fs.existsSync(arquivo),
    recusar: () => {
      if (arquivo === null) return;
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(arquivo, '{"recusado":true}\n');
    },
  };
}

async function passoAprendizado({ dir, settings, opcoes, agoraMs, ambiente, aprendizado }) {
  const nome = T('aprendizado');
  if (opcoes.semAprender) return item.pulado(nome, T('desligado (--sem-aprender); para ligar, na janela ou /hadouken:aprender ligar'));
  if (dir !== null && desligadoPeloUsuario(dir)) return item.pulado(nome, T('desligado por você; para ligar, na janela ou /hadouken:aprender ligar'));
  const apr = aprendizado ?? { ...(await import('./aprendizado/arquivos.js')), ...(await import('./aprendizado/ligar.js')) };
  if (dir !== null && apr.ligadoExiste(dir)) return item.igual(nome);
  if (dir === null || !settings.ok) return item.falhou(nome, dir === null ? 'sem-pasta' : settings.motivo, consertoAprender());
  const base = { dir, arquivo: settings.arquivo, ambiente };
  const p = apr.previa(base);
  if (!p.ok) return item.falhou(nome, p.motivo, consertoAprender());
  const r = await apr.ligar({ ...base, codigo: p.codigo, agoraMs });
  return r.ok ? item.ok(nome, T('ligado (desligue na janela ou com --sem-aprender)')) : item.falhou(nome, r.motivo, consertoAprender());
}

// O python e o bash dos extras rodam com o cwd na casa do usuário, nunca na
// pasta de onde se rodou o instalador: o Python põe o cwd no sys.path, e uma
// pasta pip/ plantada ali rodaria no lugar do pip (revisão final, Important 6).
const casaPadrao = () => {
  try {
    return os.homedir();
  } catch {
    return undefined;
  }
};

function rodarVisivel(spawnar, exe, args, prazoMs, cwd) {
  return new Promise((resolve) => {
    try {
      const filho = spawnar(exe, args, { stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true, cwd });
      const prazo = setTimeout(() => {
        try { filho.kill(); } catch { /* já saiu */ }
        resolve('tempo');
      }, prazoMs);
      filho.on('error', () => { clearTimeout(prazo); resolve('erro'); });
      filho.on('exit', (codigo) => { clearTimeout(prazo); resolve(codigo === 0 ? 'ok' : 'erro'); });
    } catch {
      resolve('erro');
    }
  });
}

// bash para o setup.sh da yu-ux: /bin/bash fora do Windows; no Windows, só o
// do Git (nunca o bash.exe do WSL no System32).
function acharBash({ ambiente, plataforma, existe }) {
  if (plataforma !== 'win32') return existe('/bin/bash') ? '/bin/bash' : null;
  const pf = ambiente.ProgramFiles ?? ambiente.PROGRAMFILES;
  const local = ambiente.LOCALAPPDATA;
  const lista = [
    ambiente.CLAUDE_CODE_GIT_BASH_PATH,
    typeof pf === 'string' ? path.win32.join(pf, 'Git', 'bin', 'bash.exe') : null,
    typeof local === 'string' ? path.win32.join(local, 'Programs', 'Git', 'bin', 'bash.exe') : null,
  ];
  return lista.find((p) => typeof p === 'string' && path.win32.isAbsolute(p) && existe(p)) ?? null;
}

async function passoYuUx({ bash, kitPath, spawnar, plataforma, cwd }) {
  const nome = T('ferramentas da yu-ux');
  if (bash === null) return item.pulado(nome, plataforma === 'win32' ? T('sem o bash do Git') : T('sem bash'));
  if (typeof kitPath !== 'string') return item.pulado(nome, T('hadouken-kit não instalado'));
  const setup = path.join(kitPath, 'skills', 'yu-ux-web-expert', 'scripts', 'setup.sh');
  if (!fs.existsSync(setup)) return item.falhou(nome, T('sem setup.sh'), deNovo());
  // O setup.sh usa dirname no próprio caminho: no Git Bash, só com barras normais.
  const alvo = plataforma === 'win32' ? setup.replaceAll('\\', '/') : setup;
  const r = await rodarVisivel(spawnar, bash, [alvo], 1_800_000, cwd);
  return r === 'ok' ? item.ok(nome, T('conferidas')) : item.falhou(nome, r, T`rode bash "${alvo}"`);
}

export async function instalarTudo(o) {
  const {
    opcoes, rodar, agoraMs = Date.now(), raizPlugin = RAIZ, ambiente = process.env,
    perguntar = criarPerguntar(), plataforma = process.platform, deps = {},
  } = o;
  const {
    instalar = instalarPainel, sincronizar = sincronizarShims, aplicar = aplicarStatusline, ligarAuto = ligarAtualizacao,
    aprendizado = null, spawnar = spawn, acharOrcaNoPc = acharOrca, instalarOrca = instalarNoOrca, acharZedNoPc = acharZed, instalarZed = instalarNoZed, escrever = (t) => process.stdout.write(t), existe = (p) => fs.existsSync(p), casa = casaPadrao(),
  } = deps;
  const itens = [];
  const dir = dirDados();
  const settings = arquivoSettings();
  let kitPath = null;
  let lista = null;
  let entradaKit = null;
  await passo(itens, 'hadouken-kit', async () => {
    const p = await passoKit(rodar);
    kitPath = p.entrada?.installPath ?? null;
    entradaKit = p.entrada ?? null;
    lista = p.lista ?? null;
    return p.item;
  });
  const config = pastaConfig(ambiente);
  // As cópias em dobro que o kit antigo instalou: só esse item sai, e só quando
  // há o que dizer. A lista final (depois do disable) alimenta as sugeridas.
  try {
    const plugins = config === null ? null : path.join(config, 'plugins');
    const d = await passoDedup(rodar, {
      entrada: entradaKit, lista, repos: plugins === null ? new Map() : lerRepos(plugins), autos: plugins === null ? new Set() : lerAutos(plugins), lerTestado: lerTestadoDoKit,
    });
    lista = d.lista ?? lista; // relistagem falha: mantém a anterior; o ✗ de cópias em dobro já avisa
    if (d.item !== null) itens.push(d.item);
  } catch {
    itens.push(item.falhou(T('hadouken-kit: cópias em dobro'), 'erro-interno', deNovo()));
  }
  const sugeridas = conferirSugeridas({ lista, pastaSkills: config === null ? null : path.join(config, 'skills'), existe });
  for (const s of sugeridas) {
    if (s.nome !== 'mattpocock-skills') itens.push(s);
    else await passo(itens, s.nome, () => passoMatt(rodar, { sugerido: s, lista, perguntar: opcoes.sim ? null : perguntar, ...recusaDoMatt(dir) }));
  }
  await passo(itens, T('atualização automática'), () => passoAtualizacao({ settings, configDir: pastaConfig(ambiente), agoraMs, ligar: ligarAuto }));
  await passo(itens, T('arquivos da barra'), () => passoShims({ raizPlugin, sincronizar }));
  await passo(itens, T('barra'), () => passoBarra({ settings, opcoes, perguntar, agoraMs: agoraMs + 1, aplicar }));
  await passo(itens, T('item do VS Code'), () => passoPainel({ dir, raizPlugin, agoraMs, ambiente, instalar }));
  await passo(itens, T('painel no Orca'), () => passoOrca({ dir, raizPlugin, agoraMs, opcoes, perguntar, achar: () => acharOrcaNoPc(ambiente, plataforma), instalar: instalarOrca, escrever }));
  await passo(itens, T('painel no Zed'), () => passoZed({ dir, raizPlugin, agoraMs, opcoes, perguntar, achar: () => acharZedNoPc(ambiente, plataforma), instalar: instalarZed, escrever }));
  await passo(itens, T('aprendizado'), () => passoAprendizado({ dir, settings, opcoes, agoraMs: agoraMs + 2, ambiente, aprendizado }));
  if (!opcoes.semExtras) {
    const bash = deps.bash !== undefined ? deps.bash : acharBash({ ambiente, plataforma, existe });
    await passo(itens, T('ferramentas da yu-ux'), () => passoYuUx({ bash, kitPath, spawnar, plataforma, cwd: casa }));
  }
  return itens;
}

export async function main(argv = process.argv.slice(2), ambiente = process.env) {
  // Antes do primeiro texto: numa máquina nova nada guardou o idioma ainda.
  descobrirIdioma(dirDados());
  const opcoes = lerOpcoes(argv);
  if (opcoes.desconhecidas.length > 0) {
    process.stderr.write(`${T`instalar-tudo: opção desconhecida; as opções são ${Object.keys(OPCOES).join(', ')}`}\n`);
    return 2;
  }
  const exe = ambiente.HADOUKEN_CLAUDE;
  if (typeof exe !== 'string' || !path.isAbsolute(exe)) {
    process.stderr.write(`${T('instalar-tudo: rode pelo install.sh ou pelo install.ps1 (falta HADOUKEN_CLAUDE com o caminho do claude)')}\n`);
    return 2;
  }
  const itens = await instalarTudo({ opcoes, rodar: criarClaude({ exe }), ambiente });
  process.stdout.write(`\n${formatarResumo(itens)}\n`);
  return codigoDeSaida(itens);
}

let principal = false;
try {
  principal = Boolean(process.argv[1]) && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
} catch { /* importado pelos testes */ }
if (principal) {
  main().then((codigo) => { process.exitCode = codigo; }, () => { process.exitCode = 1; });
}
