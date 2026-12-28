import { textos } from '../idioma-textos.js';

const T = textos('consumo');

// Itens do resumo do instalador (spec v0.5.2 §7). Rótulos fixos deste
// projeto; nenhum texto de fora (saída do claude, winget, brew, pip) entra.
export const item = Object.freeze({
  ok: (nome, detalhe) => ({ nome, estado: 'ok', detalhe }),
  igual: (nome) => ({ nome, estado: 'igual', detalhe: T('já estava') }),
  pulado: (nome, motivo) => ({ nome, estado: 'pulado', detalhe: motivo }),
  falhou: (nome, motivo, conserto) => ({ nome, estado: 'falhou', detalhe: motivo, conserto }),
  // v0.5.9: skill de terceiro que falta; não é falha.
  sugerido: (nome, comando) => ({ nome, estado: 'sugerido', detalhe: T('sugerido'), conserto: comando }),
});

export function formatarResumo(itens) {
  const linhas = itens.map((i) => {
    if (i.estado === 'igual') return `= ${i.nome}: ${i.detalhe}`;
    if (i.estado === 'sugerido') return `○ ${T`${i.nome}: sugerido (rode ${i.conserto})`}`;
    if (i.estado === 'pulado') return `– ${T`${i.nome}: pulado (${i.detalhe})`}`;
    if (i.estado === 'falhou') return `✗ ${i.conserto ? T`${i.nome}: falhou (${i.detalhe}; ${i.conserto})` : T`${i.nome}: falhou (${i.detalhe})`}`;
    return `✓ ${i.nome}: ${i.detalhe}`;
  });
  linhas.push('', T('Abra uma sessão nova do Claude Code.'));
  return linhas.join('\n');
}

export const codigoDeSaida = (itens) => (itens.some((i) => i.estado === 'falhou') ? 1 : 0);

// v0.5.9: as skills de terceiros (e o REA) não são mais instaladas: o
// instalador só confere se existem e, faltando, sugere o comando.
// v0.8.2: fullstack-dev-skills e ui-ux-pro-max saíram da lista; quem já as
// tem continua com elas (o marketplace e o dedup seguem conhecendo as duas).
export const SUGERIDAS = Object.freeze([
  { nome: 'superpowers', comando: 'claude plugin install superpowers@claude-plugins-official' },
  { nome: 'mattpocock-skills', comando: 'claude plugin install mattpocock-skills@claude-hadouken' },
  { nome: 'poka-yoke', comando: 'claude plugin install poka-yoke@claude-hadouken' },
  { nome: 'hadouken-rea', comando: 'claude plugin install hadouken-rea@claude-hadouken' },
]);
