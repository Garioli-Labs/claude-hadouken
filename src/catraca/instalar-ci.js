import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { MARCA_CI, WORKFLOW, embutir } from './embutir.js';
import { REGRA } from './aviso.js';
import { lerCabeca } from './cabeca.js';
import { ANONIMA, REGRAS } from './comparar.js';
import { abrirGit } from './git.js';
import { resolverExecutavel } from '../executavel.js';
import { textos } from '../idioma-textos.js';
import { sanear } from '../util.js';

// /hadouken:catraca-ci: grava a barreira no repositório da pessoa. Nada é
// commitado nem enviado. A base que já existe nunca é regravada aqui, e um
// workflow que a pessoa editou (sem a marca) fica como está.
const PRAZO_MS = 60_000;
const T = textos('saude');
// O medidor vai para a CI e fala português; a sessão traduz as linhas dele.
const porNome = new Map(Object.entries(REGRAS).map(([regra, { nome }]) => [nome, REGRA[regra]]));
const NOMES = [...porNome.keys()].join('|');
const medidaDe = (nome) => porNome.get(nome)().medida;
const consertoDe = (nome) => porNome.get(nome)().conserto;
const mudanca = (trecho) => trecho.replace(new RegExp(`^(${NOMES}) `, 'u'), (_, nome) => `${medidaDe(nome)} `);
const DO_MEDIDOR = [
  [/^Base gravada: (\d+) arquivos medidos\.$/u, ([n]) => T`Base gravada: ${n} arquivos medidos.`],
  [/^Não piorou nestas medidas\.$/u, () => T('Não piorou nestas medidas.')],
  [/^O código piorou:$/u, () => T('O código piorou:')],
  [/^- e mais (\d+)$/u, ([n]) => T`- e mais ${n}`],
  [new RegExp(`^- (.*): (${NOMES}) acima do limite (\\d+) → (\\d+)(?: \\((.*), linha (\\d+): (\\d+)\\))?\\. Conserto: `, 'u'), ([arquivo, nome, antes, agora, funcao, linha, valor]) => (funcao === undefined
    ? T`- ${arquivo}: ${medidaDe(nome)} acima do limite ${antes} → ${agora}. Conserto: ${consertoDe(nome)}.`
    : T`- ${arquivo}: ${medidaDe(nome)} acima do limite ${antes} → ${agora} (${funcao === ANONIMA ? T('(anônima)') : funcao}, linha ${linha}: ${valor}). Conserto: ${consertoDe(nome)}.`)],
  [new RegExp(`^- (${REGRAS.repeticao.nome}): (\\d+) → (\\d+)(?:, o maior em (.*:\\d+) e (.*:\\d+))?\\. Conserto: `, 'u'), ([nome, antes, agora, a, b]) => (a === undefined
    ? T`- ${medidaDe(nome)}: ${antes} → ${agora}. Conserto: ${consertoDe(nome)}.`
    : T`- ${medidaDe(nome)}: ${antes} → ${agora}, o maior em ${a} e ${b}. Conserto: ${consertoDe(nome)}.`)],
  [new RegExp(`^- (.*): (${REGRAS.ciclos.nome})\\. Conserto: `, 'u'), ([ciclo, nome]) => T`- ${ciclo}: ${medidaDe(nome)}. Conserto: ${consertoDe(nome)}.`],
  [/^Aviso: o projeto tinha (\d+) testes e agora tem (\d+)\.$/u, ([antes, agora]) => T`Aviso: o projeto tinha ${antes} testes e agora tem ${agora}.`],
  [/^Melhorou: (.*)\. Para prender a melhora: /u, ([itens]) => T`Melhorou: ${itens.split('; ').map(mudanca).join('; ')}. Para prender a melhora: node .catraca/medir.mjs --gravar`],
  [/^Sem \.catraca\/base\.json válido\. /u, () => T('Sem .catraca/base.json válido. Rode: node .catraca/medir.mjs --gravar')],
  [/^Não achei o git, /u, () => T('Não achei o git, ou esta pasta não é um repositório git.')],
  [/^Para aceitar a piora de propósito: /u, () => T('Para aceitar a piora de propósito: node .catraca/medir.mjs --gravar, e explique no PR.')],
];
function naTela(linha) {
  for (const [forma, dizer] of DO_MEDIDOR) {
    const m = forma.exec(linha);
    if (m !== null) return dizer(m.slice(1));
  }
  return linha;
}

// Uma pasta ou arquivo do caminho que seja link levaria a escrita para fora.
function semLink(topo, relativo) {
  let atual = topo;
  for (const parte of relativo.split('/')) {
    atual = path.join(atual, parte);
    if (fs.lstatSync(atual, { throwIfNoEntry: false })?.isSymbolicLink()) return false;
  }
  return true;
}

function gravar(topo, relativo, texto) {
  const arquivo = path.join(topo, relativo);
  fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  fs.writeFileSync(arquivo, texto);
}

function rodarMedidor(topo, args) {
  const git = resolverExecutavel('git');
  if (git === null) return null;
  const chave = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  const env = { ...process.env, [chave]: `${path.dirname(git)}${path.delimiter}${process.env[chave] ?? ''}`, GITHUB_STEP_SUMMARY: '', GITHUB_EVENT_NAME: '' };
  return spawnSync(process.execPath, [path.join(topo, '.catraca', 'medir.mjs'), ...args], { cwd: path.dirname(git), encoding: 'utf8', timeout: PRAZO_MS, windowsHide: true, env });
}

// Para o formato de refs que lerCabeca não lê (reftable).
function topoPeloGit(cwd) {
  const executavel = resolverExecutavel('git');
  if (executavel === null || typeof cwd !== 'string' || !path.isAbsolute(cwd)) return null;
  const git = abrirGit(cwd, { executavel, cwd: path.dirname(executavel) });
  const topo = git.texto('rev-parse', '--show-toplevel');
  return topo && git.texto('rev-parse', '--verify', '-q', 'HEAD') !== null ? path.resolve(topo) : null;
}

export function instalarCi(cwd) {
  const topo = lerCabeca(cwd)?.topo ?? topoPeloGit(cwd);
  if (topo === null) return T('hadouken: nada mudado. Este comando precisa de um projeto git com pelo menos um commit.');
  const alvos = ['.catraca/medir.mjs', '.catraca/base.json', '.github/workflows/catraca.yml'];
  if (!alvos.every((a) => semLink(topo, a))) return T('hadouken: nada mudado. Uma das pastas de destino é um link para outro lugar.');
  const workflow = path.join(topo, alvos[2]);
  const doUsuario = fs.existsSync(workflow) && !fs.readFileSync(workflow, 'utf8').includes(MARCA_CI);
  const tinhaBase = fs.existsSync(path.join(topo, alvos[1]));
  gravar(topo, alvos[0], embutir());
  if (!doUsuario) gravar(topo, alvos[2], WORKFLOW);
  const r = rodarMedidor(topo, tinhaBase ? [] : ['--gravar', '--do-commit']);
  if (r === null || r.error || (r.status !== 0 && !tinhaBase)) return T('hadouken: os arquivos foram gravados, mas a primeira medida falhou. Rode no terminal: node .catraca/medir.mjs --gravar');
  const medida = (r.stdout ?? '').split('\n').map((l) => sanear(naTela(l), 300)).filter(Boolean).slice(0, 12);
  const feito = tinhaBase ? T('hadouken: catraca do PR atualizada.') : T('hadouken: catraca do PR pronta.');
  return [
    doUsuario ? `${feito} ${T('O workflow foi editado por você e ficou como estava.')}` : feito,
    ...medida,
    ...(tinhaBase ? [T('A base antiga foi mantida. Para aceitar a medida de agora: node .catraca/medir.mjs --gravar')] : []),
    T('Agora faça o commit de .catraca/ e .github/workflows/catraca.yml. O PR passa a mostrar a checagem "catraca", vermelha quando o código piora.'),
    T('Ela ainda não impede a mescla. Para impedir, exija a checagem "catraca" na branch principal (Settings, Rules, no GitHub), ou peça ao Claude: "exija a checagem catraca na main".'),
  ].join('\n');
}
