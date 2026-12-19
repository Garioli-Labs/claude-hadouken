import { PALETA } from '../agentes/paleta.js';

// Regra curta do roteamento (spec roteamento §2; v0.6.0 Fatia 3): sempre no
// contexto do SessionStart. O texto é gerado da paleta efetiva: uma linha por
// agente ativo, com model·effort e o "use para"; a tabela inteira mora na
// skill hadouken:roteamento, carregada na hora de despachar.
// v0.8.0: fatos, não ordens (hooks reference da Anthropic).
const ABERTURA = 'Roteamento: agentes disponíveis, com modelo·effort e uso. O critério para delegar e o formato do brief estão em hadouken:roteamento.';
const FECHAMENTO = 'Fazer direto é o padrão: um agente começa sem o contexto da conversa e devolve só um resumo.';
const USO = new Map(PALETA.map((p) => [p.nome, p.uso]));

export function linhasRegra(efetiva) {
  const linhas = [ABERTURA];
  if (Array.isArray(efetiva)) {
    for (const e of efetiva) {
      if (e?.ativo === true && USO.has(e.nome)) linhas.push(`hadouken:${e.nome} (${e.model}·${e.effort}): ${USO.get(e.nome)}.`);
    }
  }
  linhas.push(FECHAMENTO);
  return linhas;
}
