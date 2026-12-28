import { ANONIMA, REGRAS } from './comparar.js';
import { textos } from '../idioma-textos.js';
import { sanear } from '../util.js';

// O texto da catraca para a pessoa: o que piorou, de quanto para quanto, o
// conserto pelo nome e a skill que ajuda, só se estiver instalada.
const SKILLS = Object.freeze({
  desenho: [['mattpocock-skills', 'codebase-design']],
  testes: [['mattpocock-skills', 'tdd'], ['hadouken-kit', 'mutacao']],
});
const LINHAS_MAX = 2;
const T = textos('saude');
// Os nomes e consertos de REGRAS (comparar.js), repetidos aqui porque aquele
// arquivo vai para a CI e não pode importar o dicionário. O teste confere.
export const REGRA = Object.freeze({
  complexidade: () => ({ medida: T('complexidade'), conserto: T('Extrair função ou Decompor condicional') }),
  cognitiva: () => ({ medida: T('esforço para ler'), conserto: T('Extrair função ou Cláusulas de guarda') }),
  linhas: () => ({ medida: T('linhas da função'), conserto: T('Extrair função') }),
  parametros: () => ({ medida: T('parâmetros'), conserto: T('Introduzir objeto de parâmetros') }),
  aninhamento: () => ({ medida: T('aninhamento'), conserto: T('Cláusulas de guarda') }),
  linhasArquivo: () => ({ medida: T('linhas do arquivo'), conserto: T('Extrair módulo') }),
  testesPulados: () => ({ medida: T('testes desligados'), conserto: T('Religar o teste ou apagar com o motivo') }),
  semAssercao: () => ({ medida: T('testes sem verificação'), conserto: T('Escrever a verificação que falharia sem a mudança') }),
  repeticao: () => ({ medida: T('linhas repetidas'), conserto: T('Extrair função, se for o mesmo conhecimento') }),
  ciclos: () => ({ medida: T('dependência em ciclo'), conserto: T('Mover a parte comum para um módulo que os dois usem') }),
});
const nome = (v, max = 90) => sanear(v, max) ?? '?';

export function skillPara(tipo, instalados) {
  const achada = SKILLS[tipo]?.find(([plugin]) => instalados.some((i) => i.startsWith(`${plugin}@`)));
  return achada === undefined ? null : `/${achada.join(':')}`;
}

function ondeFoi({ onde, regra, par, ciclos }) {
  if (regra === 'ciclos') return ciclos[0].split(' > ').slice(0, 3).map((a) => nome(a, 60)).join(' ↔ ');
  if (regra === 'repeticao') {
    const [a, b] = [par.a, par.b].map((p) => `${nome(p.arquivo, 60)}:${p.inicio}`);
    return T`${a} e ${b}`;
  }
  const lugar = `${nome(onde.arquivo)}${onde.linha === null ? '' : `:${onde.linha}`}`;
  if (onde.nome === null) return lugar;
  const funcao = onde.nome === ANONIMA ? T('(anônima)') : nome(onde.nome, 40);
  return T`${funcao} em ${lugar}`;
}

function linhaDoItem(item, limiares) {
  const { medida, conserto } = REGRA[item.regra]();
  const lugar = ondeFoi(item);
  if (item.regra === 'ciclos') return T`${medida}: ${lugar}. Conserto: ${conserto}.`;
  if (item.regra === 'repeticao') return T`${medida}: ${item.antes} → ${item.agora} (${lugar}). Conserto: ${conserto}.`;
  const limite = Object.hasOwn(limiares, item.regra) ? T`, limite ${limiares[item.regra]}` : '';
  return T`${medida}: ${valorDe(item.onde)}${limite}, ${lugar}. Conserto: ${conserto}.`;
}

function valorDe({ antes, agora, nome: funcao }) {
  if (antes !== null) return `${antes} → ${agora}`;
  return funcao === ANONIMA ? String(agora) : T`${agora}, código novo`;
}

// piorou: os itens que a pessoa ainda não viu. → [linha] para o usuário.
export function linhasDoAviso({ piorou, grande, limiares, instalados, primeira }) {
  const linhas = piorou.slice(0, LINHAS_MAX).map((i) => linhaDoItem(i, limiares));
  if (piorou.length > LINHAS_MAX) linhas.push(T`e mais: ${piorou.slice(LINHAS_MAX).map((i) => REGRA[i.regra]().medida).join(', ')}.`);
  if (linhas.length > 0) {
    const skill = skillPara(REGRAS[piorou[0].regra].skill, instalados);
    linhas[0] = T`hadouken: o último commit piorou o código. ${linhas[0]}`;
    if (skill !== null) linhas.push(T`Para arrumar com ajuda: ${skill}.`);
  }
  if (grande !== null) linhas.push(T`hadouken: ${grande} linhas novas de código para revisar de uma vez. Dividir em partes facilita achar erro.`);
  if (linhas.length > 0 && primeira) linhas.push(T('É só um aviso, nada foi barrado. Para desligar neste projeto: /hadouken:config projeto catraca desliga'));
  return linhas;
}
