import { FOLGA_REPETICAO, comparar, ehTeste, localizar, resumirProjeto } from './comparar.js';
import { FONTE_MAX_BYTES, acharCiclos, acharRepetidos, medirTextos, mensuravel } from './medida.js';
import { ehSha } from './git.js';

// O que os commits novos da pessoa pioraram. Só leitura, sem mensagem.
const PROPRIO = /^(commit( \((initial|amend)\))?|cherry-pick|revert):/;
const REFLOG_MAX = 60;
const ARQUIVOS_MAX = 400;
const PROJETO_MAX = 1_500;
const PROJETO_MAX_LETRAS = 8 * 1024 * 1024; // uns 5 s em segundo plano
export const MUDANCA_GRANDE = 1_000;

// Do reflog: de onde partem os commits seguidos feitos aqui. Trocar de ramo,
// puxar, mesclar e rebasear não são trabalho novo, e viram silêncio (null).
export function inicioDoTrabalho(entradas, shaVisto) {
  if (entradas.length === 0 || !PROPRIO.test(entradas[0].assunto)) return null;
  for (let i = 0; i < entradas.length; i++) {
    if (entradas[i].sha === shaVisto && i > 0) return { base: shaVisto };
    if (!PROPRIO.test(entradas[i].assunto)) return { base: entradas[i].sha };
  }
  return entradas.at(-1).assunto.startsWith('commit (initial)') ? { base: null } : { base: entradas.at(-1).sha };
}

function lerReflog(git) {
  const cru = git.texto('reflog', 'show', '-n', String(REFLOG_MAX), '--format=%H%x09%gs', 'HEAD', '--') ?? '';
  return cru.split('\n').map((l) => ({ sha: l.split('\t')[0], assunto: l.slice(l.indexOf('\t') + 1) })).filter((e) => ehSha(e.sha));
}

// Num ramo, compara com o ponto em que ele começou: o passo intermediário de
// uma refatoração não é acusado.
function inicioDoRamo(git, ramo, sha) {
  if (ramo === null) return null;
  const remoto = git.texto('symbolic-ref', '-q', 'refs/remotes/origin/HEAD');
  const principal = remoto === null ? null : remoto.replace('refs/remotes/origin/', '');
  // origin/HEAD pode ter ficado no nome antigo depois de um master → main.
  if (['main', 'master', principal].includes(ramo)) return null;
  for (const ref of [remoto, 'refs/heads/main', 'refs/heads/master'].filter(Boolean)) {
    const base = git.texto('merge-base', ref, sha);
    if (ehSha(base) && base !== sha) return base;
  }
  return null;
}

const arvoreVazia = (git) => git.texto('hash-object', '-t', 'tree', '--stdin');
const lado = (mudancas, qual) => mudancas.map((m) => m[qual]).filter((a) => a !== null && mensuravel(a));

// O resto do projeto só é lido quando pode mudar a conta: um import mudou
// (ciclo) ou entrou código bastante para ser cópia do que já existe.
function lerResto(git, sha, antes, agora, linhasNovas) {
  const alvos = (medidas) => JSON.stringify([...medidas].map(([a, m]) => [a, m.imports.filter((i) => !i.tipo).map((i) => i.alvo).sort()]).sort());
  if (linhasNovas <= FOLGA_REPETICAO && alvos(antes) === alvos(agora)) return new Map();
  const outros = git.arquivos(sha).filter((a) => mensuravel(a) && !agora.has(a));
  if (outros.length > PROJETO_MAX) return new Map();
  const textos = git.conteudos(sha, outros, FONTE_MAX_BYTES);
  const letras = [...textos.values()].reduce((s, t) => s + t.length, 0);
  return letras > PROJETO_MAX_LETRAS ? new Map() : medirTextos(textos);
}

function doTrabalho(item, meus, repetidosAgora) {
  if (item.regra === 'ciclos') {
    const ciclos = item.ciclos.filter((c) => c.split(' > ').some((a) => meus.has(a)));
    return ciclos.length === 0 ? null : { ...item, ciclos };
  }
  if (item.regra === 'repeticao') {
    const par = repetidosAgora.filter((c) => !ehTeste(c.a.arquivo) && !ehTeste(c.b.arquivo) && (meus.has(c.a.arquivo) || meus.has(c.b.arquivo)))
      .sort((x, y) => y.linhas - x.linhas)[0];
    return par === undefined ? null : { ...item, par };
  }
  const arquivos = item.arquivos.filter((d) => meus.has(d.arquivo));
  return arquivos.length === 0 ? null : { ...item, arquivos };
}

// → null (nada a dizer) ou { ramoComInicio, piorou: [{ regra, onde, … }], todas,
// grande }. `todas` são as pioras do ramo, também as de arquivo fora destes commits.
export function medirMudanca({ git, sha, ramo, shaVisto, regras }) {
  const trabalho = inicioDoTrabalho(lerReflog(git), shaVisto);
  if (trabalho === null) return null;
  const baseMinha = trabalho.base ?? arvoreVazia(git);
  if (!ehSha(baseMinha) || baseMinha === sha) return null;
  const inicio = inicioDoRamo(git, ramo, sha);
  const base = inicio ?? baseMinha;
  const mudancas = git.mudancas(base, sha);
  const nomesAntes = lado(mudancas, 'antes');
  const nomesAgora = lado(mudancas, 'agora');
  if (nomesAntes.length + nomesAgora.length === 0) return null;
  const novas = git.linhasNovas(base, sha);
  const grande = nomesAgora.filter((a) => !ehTeste(a)).reduce((s, a) => s + (novas.get(a) ?? 0), 0);
  const saida = { ramoComInicio: inicio !== null, piorou: [], todas: [], grande: grande > MUDANCA_GRANDE ? grande : null };
  if (nomesAntes.length > ARQUIVOS_MAX || nomesAgora.length > ARQUIVOS_MAX) return saida;

  const antes = medirTextos(git.conteudos(base, nomesAntes, FONTE_MAX_BYTES));
  const agora = medirTextos(git.conteudos(sha, nomesAgora, FONTE_MAX_BYTES));
  const resto = lerResto(git, sha, antes, agora, grande);
  const tudoAntes = new Map([...resto, ...antes]);
  const tudoAgora = new Map([...resto, ...agora]);
  const repetidosAgora = acharRepetidos(tudoAgora);
  const { piorou } = comparar(
    resumirProjeto({ medidas: antes, repetidos: acharRepetidos(tudoAntes), ciclos: acharCiclos(tudoAntes) }, regras.limiares),
    resumirProjeto({ medidas: agora, repetidos: repetidosAgora, ciclos: acharCiclos(tudoAgora) }, regras.limiares),
    regras,
  );
  const meus = new Set(git.mudancas(baseMinha, sha).map((m) => m.agora).filter(Boolean));
  saida.todas = piorou;
  saida.piorou = piorou.map((i) => doTrabalho(i, meus, repetidosAgora)).filter(Boolean)
    .map((i) => ({ ...i, onde: localizar(i, agora, antes, regras.limiares) }));
  return saida;
}
