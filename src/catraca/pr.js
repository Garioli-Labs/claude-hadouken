import { REGRAS, comparar } from './comparar.js';
import { FONTE_MAX_BYTES, medirTextos, mensuravel, resumoDe } from './medida.js';

// O que muda na conta quando a catraca roda num PR. O checkout é a mescla, e
// HEAD^1 é a branch de destino. Só reprova o que este PR piorou: a folga que
// outro PR já gastou aparece, mas não derruba quem não mexeu naquilo.
const EVENTOS = ['pull_request', 'merge_group'];
const CODIGO = /\.[cm]?[jt]sx?$/;
const DECLARACAO = /\.d\.[cm]?ts$/;
const NOMES_MAX = 5;

// null fora de PR, ou sem o commit de destino.
export function lerPr(git, env, limiares) {
  if (!EVENTOS.includes(env.GITHUB_EVENT_NAME) || git.texto('rev-parse', '--verify', '-q', 'HEAD^1') === null) return null;
  const medidas = medirTextos(git.conteudos('HEAD^1', git.arquivos('HEAD^1').filter(mensuravel), FONTE_MAX_BYTES));
  return { medidas, resumo: resumoDe(medidas, limiares).resumo, mudancas: git.mudancas('HEAD^1', 'HEAD') };
}

// piorou (contra a base) → { culpa: o que este PR piorou, notas }.
export function separarCulpa(piorou, pr, resumoAgora, limiares) {
  const doPr = comparar(pr.resumo, resumoAgora, { limiares, tolerancia: 0, folgaRepeticao: 0 }).piorou;
  const culpa = [];
  const notas = [];
  const herdadas = [];
  for (const item of piorou) {
    const meu = doPr.find((i) => i.regra === item.regra);
    if (meu === undefined) herdadas.push(REGRAS[item.regra].nome);
    else {
      culpa.push(meu);
      if (meu.antes !== item.antes) notas.push(`${REGRAS[item.regra].nome} no projeto: ${item.antes} na base, ${meu.antes} na branch de destino, ${meu.agora} com este PR.`);
    }
  }
  if (herdadas.length > 0) notas.push(`A branch de destino já estava pior que a base em: ${herdadas.join(', ')}. Este PR não aumentou isso.`);
  return { culpa, notas };
}

const nomear = (nomes, limpo) => `${nomes.slice(0, NOMES_MAX).map(limpo).join(', ')}${nomes.length > NOMES_MAX ? ` e mais ${nomes.length - NOMES_MAX}` : ''}`;

// Código deste PR que ficou sem medida: quem revisa precisa saber, porque sair
// da medida também faz o número cair.
export function avisosDoPr(pr, medido, limpo) {
  const fora = pr.mudancas.filter((m) => m.agora !== null && CODIGO.test(m.agora) && !DECLARACAO.test(m.agora) && !medido.medidas.has(m.agora));
  const sairam = fora.filter((m) => m.antes !== null && pr.medidas.has(m.antes)).map((m) => m.agora);
  const outros = fora.map((m) => m.agora).filter((a) => !sairam.includes(a));
  const linhas = [];
  if (sairam.length > 0) linhas.push(`Atenção: este PR tira arquivos da medida: ${nomear(sairam, limpo)}. Confira se são mesmo gerados por máquina.`);
  if (outros.length > 0) linhas.push(`Código deste PR sem medida (gerado, minificado ou não entendido): ${nomear(outros, limpo)}.`);
  if (medido.resumo.testes < pr.resumo.testes) linhas.push(`Atenção: o projeto tinha ${pr.resumo.testes} testes e com este PR fica com ${medido.resumo.testes}.`);
  return linhas;
}
