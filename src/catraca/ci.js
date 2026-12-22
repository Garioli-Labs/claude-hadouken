import fs from 'node:fs';
import path from 'node:path';
import { LIMIARES, REGRAS, TOLERANCIA, comparar, ehTeste, localizar, resumirProjeto } from './comparar.js';
import { FONTE_MAX_BYTES, acharCiclos, acharRepetidos, medirTextos, mensuravel, regrasDe } from './medida.js';
import { abrirGit } from './git.js';

// O comando `node .catraca/medir.mjs [--gravar]`, dentro do repositório da
// pessoa: mede o projeto inteiro e compara com .catraca/base.json. Sai 1 só
// quando piorou além da tolerância. Este arquivo vai embutido em medir.mjs.
export const VERSAO_MEDIDOR = 1;
const BASE = '.catraca/base.json';
const VIGIADOS = [BASE, '.catraca/medir.mjs', '.github/workflows/catraca.yml'];
const ITENS_MAX = 30;
const limpo = (v) => String(v).replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff`|<>]/g, '').slice(0, 200);

function lerProjeto(raiz) {
  const textos = new Map();
  const nomes = new Set(abrirGit(raiz).listar());
  for (const nome of [...nomes].filter(mensuravel).sort()) {
    const arquivo = path.join(raiz, nome);
    const st = fs.lstatSync(arquivo, { throwIfNoEntry: false });
    if (st?.isFile() && st.size <= FONTE_MAX_BYTES) textos.set(nome, fs.readFileSync(arquivo, 'utf8'));
  }
  return textos;
}

export function medirProjeto(raiz, limiares = LIMIARES) {
  const medidas = medirTextos(lerProjeto(raiz));
  const repetidos = acharRepetidos(medidas);
  return { medidas, repetidos, resumo: resumirProjeto({ medidas, repetidos, ciclos: acharCiclos(medidas) }, limiares) };
}

const objeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// { regras, resumo } de um base.json, ou null se não serve de comparação.
export function lerBase(texto) {
  let json;
  try { json = JSON.parse(texto); } catch { return null; }
  if (!objeto(json) || !objeto(json.resumo) || !objeto(json.resumo.arquivos)) return null;
  const { arquivos, testes, repeticao, ciclos } = json.resumo;
  if (!Object.values(arquivos).every((r) => objeto(r) && Object.values(r).every(Number.isFinite))) return null;
  if (![testes, repeticao].every(Number.isFinite) || !Array.isArray(ciclos) || !ciclos.every((c) => typeof c === 'string')) return null;
  return { medidor: json.medidor, regras: regrasDe(json), resumo: { arquivos, testes, repeticao, ciclos } };
}

export function textoDaBase(resumo, regras) {
  const arquivos = Object.fromEntries(Object.keys(resumo.arquivos).sort().map((a) => [a, resumo.arquivos[a]]));
  return `${JSON.stringify({ medidor: VERSAO_MEDIDOR, ...regras, resumo: { ...resumo, arquivos } }, null, 2)}\n`;
}

function linhasDoItem(item, medido, limiares) {
  const { nome, conserto } = REGRAS[item.regra];
  const fim = `Conserto: ${conserto}.`;
  if (item.regra === 'ciclos') return item.ciclos.map((c) => `${limpo(c)}: ${nome}. ${fim}`);
  if (item.regra === 'repeticao') {
    const maior = medido?.repetidos.filter((c) => !ehTeste(c.a.arquivo) && !ehTeste(c.b.arquivo)).sort((x, y) => y.linhas - x.linhas)[0];
    return [`${nome}: ${item.antes} → ${item.agora}${maior ? `, o maior em ${limpo(maior.a.arquivo)}:${maior.a.inicio} e ${limpo(maior.b.arquivo)}:${maior.b.inicio}` : ''}. ${fim}`];
  }
  return item.arquivos.map((d) => {
    const onde = medido ? localizar({ ...item, arquivos: [d] }, medido.medidas, new Map(), limiares) : null;
    const funcao = onde?.nome ? ` (${limpo(onde.nome)}, linha ${onde.linha}: ${onde.agora})` : '';
    return `${limpo(d.arquivo)}: ${nome} acima do limite ${d.antes} → ${d.agora}${funcao}. ${fim}`;
  });
}

const lista = (itens, medido, limiares) => {
  const linhas = itens.flatMap((i) => linhasDoItem(i, medido, limiares));
  return [...linhas.slice(0, ITENS_MAX).map((l) => `- ${l}`), ...(linhas.length > ITENS_MAX ? [`- e mais ${linhas.length - ITENS_MAX}`] : [])];
};

// Num PR, o checkout é a mescla: HEAD^1 é a branch de destino. O que a base
// deste PR aceitou, afrouxou ou trocou fica à vista de quem revisa.
function mudancasDaBase(raiz, base, env) {
  if (env.GITHUB_EVENT_NAME !== 'pull_request') return [];
  const git = abrirGit(raiz);
  const cru = git.texto('show', `HEAD^1:${BASE}`);
  const destino = cru === null ? null : lerBase(cru);
  if (destino === null) return ['Primeira medida deste projeto: a branch de destino ainda não tem base.'];
  const linhas = [];
  const aceitas = comparar(destino.resumo, base.resumo, { ...destino.regras, tolerancia: 0 }).piorou;
  if (aceitas.length > 0) linhas.push('Pioras aceitas neste PR:', ...lista(aceitas, null, destino.regras.limiares));
  if (JSON.stringify(destino.regras) !== JSON.stringify(base.regras)) linhas.push('Este PR muda os limites ou a tolerância da catraca.');
  const mexidos = (git.texto('diff', '--name-only', 'HEAD^1', 'HEAD', '--', ...VIGIADOS.slice(1)) ?? '').split('\n').filter(Boolean);
  if (mexidos.length > 0) linhas.push(`Este PR muda a própria catraca: ${mexidos.map(limpo).join(', ')}.`);
  return linhas;
}

function vereditoDe(base, medido) {
  const { regras } = base;
  const { piorou, melhorou } = comparar(base.resumo, medido.resumo, regras);
  if (piorou.length > 0) {
    return { codigo: 1, linhas: ['O código piorou:', ...lista(piorou, medido, regras.limiares), 'Para aceitar a piora de propósito: node .catraca/medir.mjs --gravar, e explique no PR.'] };
  }
  const linhas = ['Não piorou nestas medidas.'];
  if (medido.resumo.testes < base.resumo.testes) linhas.push(`Aviso: o projeto tinha ${base.resumo.testes} testes e agora tem ${medido.resumo.testes}.`);
  if (melhorou.length > 0) linhas.push(`Melhorou: ${melhorou.map((i) => `${REGRAS[i.regra].nome} ${i.antes} → ${i.agora}`).join('; ')}. Para prender a melhora: node .catraca/medir.mjs --gravar`);
  return { codigo: 0, linhas };
}

export function principal(raiz, args, { env = process.env, dizer = console.log } = {}) {
  const arquivoBase = path.join(raiz, BASE);
  const base = fs.existsSync(arquivoBase) ? lerBase(fs.readFileSync(arquivoBase, 'utf8')) : null;
  if (args.includes('--gravar')) {
    const regras = base?.regras ?? { limiares: { ...LIMIARES }, tolerancia: TOLERANCIA };
    const { medidas, resumo } = medirProjeto(raiz, regras.limiares);
    fs.writeFileSync(arquivoBase, textoDaBase(resumo, regras));
    dizer(`Base gravada: ${medidas.size} arquivos medidos.`);
    return 0;
  }
  if (base === null) {
    dizer(`Sem ${BASE} válido. Rode: node .catraca/medir.mjs --gravar`);
    return 1;
  }
  const { codigo, linhas } = vereditoDe(base, medirProjeto(raiz, base.regras.limiares));
  const tudo = [...linhas, ...mudancasDaBase(raiz, base, env)];
  dizer(tudo.join('\n'));
  if (typeof env.GITHUB_STEP_SUMMARY === 'string' && env.GITHUB_STEP_SUMMARY !== '') {
    fs.appendFileSync(env.GITHUB_STEP_SUMMARY, `## Catraca de qualidade\n\n${tudo.map((l) => (l.startsWith('- ') ? l : `\n${l}\n`)).join('\n')}\n`);
  }
  return codigo;
}
