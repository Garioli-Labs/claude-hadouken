import { ANONIMA, REGRAS } from './comparar.js';
import { sanear } from '../util.js';

// O texto da catraca para a pessoa: o que piorou, de quanto para quanto, o
// conserto pelo nome e a skill que ajuda, só se estiver instalada.
const SKILLS = Object.freeze({
  desenho: [['mattpocock-skills', 'codebase-design']],
  testes: [['mattpocock-skills', 'tdd'], ['hadouken-kit', 'mutacao']],
});
const LINHAS_MAX = 2;
const nome = (v, max = 90) => sanear(v, max) ?? '?';

export function skillPara(tipo, instalados) {
  const achada = SKILLS[tipo]?.find(([plugin]) => instalados.some((i) => i.startsWith(`${plugin}@`)));
  return achada === undefined ? null : `/${achada.join(':')}`;
}

function ondeFoi({ onde, regra, par, ciclos }) {
  if (regra === 'ciclos') return ciclos[0].split(' > ').slice(0, 3).map((a) => nome(a, 60)).join(' ↔ ');
  if (regra === 'repeticao') return `${nome(par.a.arquivo, 60)}:${par.a.inicio} e ${nome(par.b.arquivo, 60)}:${par.b.inicio}`;
  const lugar = `${nome(onde.arquivo)}${onde.linha === null ? '' : `:${onde.linha}`}`;
  return onde.nome === null ? lugar : `${nome(onde.nome, 40)} em ${lugar}`;
}

function linhaDoItem(item, limiares) {
  const { nome: medida, conserto } = REGRAS[item.regra];
  const lugar = ondeFoi(item);
  if (item.regra === 'ciclos') return `${medida}: ${lugar}. Conserto: ${conserto}.`;
  if (item.regra === 'repeticao') return `${medida}: ${item.antes} → ${item.agora} (${lugar}). Conserto: ${conserto}.`;
  const limite = Object.hasOwn(limiares, item.regra) ? `, limite ${limiares[item.regra]}` : '';
  const { antes, agora } = item.onde;
  const valor = antes !== null ? `${antes} → ${agora}` : item.onde.nome === ANONIMA ? String(agora) : `${agora}, código novo`;
  return `${medida}: ${valor}${limite}, ${lugar}. Conserto: ${conserto}.`;
}

// piorou: os itens que a pessoa ainda não viu. → [linha] para o usuário.
export function linhasDoAviso({ piorou, grande, limiares, instalados, primeira }) {
  const linhas = piorou.slice(0, LINHAS_MAX).map((i) => linhaDoItem(i, limiares));
  if (piorou.length > LINHAS_MAX) linhas.push(`e mais: ${piorou.slice(LINHAS_MAX).map((i) => REGRAS[i.regra].nome).join(', ')}.`);
  if (linhas.length > 0) {
    const skill = skillPara(REGRAS[piorou[0].regra].skill, instalados);
    linhas[0] = `hadouken: o último commit piorou o código. ${linhas[0]}`;
    if (skill !== null) linhas.push(`Para arrumar com ajuda: ${skill}.`);
  }
  if (grande !== null) linhas.push(`hadouken: ${grande} linhas novas de código para revisar de uma vez. Dividir em partes facilita achar erro.`);
  if (linhas.length > 0 && primeira) linhas.push('É só um aviso, nada foi barrado. Para desligar neste projeto: /hadouken:config projeto catraca desliga');
  return linhas;
}
