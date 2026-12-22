// Versão de um modelo a partir do ID (spec dos modelos novos): a API da
// Anthropic (claude-opus-5-6[-AAAAMMDD]), o Bedrock (us.anthropic.…-v1:0) e o
// Vertex (…@AAAAMMDD), com ou sem o sufixo de contexto entre colchetes.
// Ancorada nas duas pontas e com 1 ou 2 dígitos por número, para a data de 8
// nunca virar o menor. O ID nunca volta como texto: só a família e os números.

export const FAMILIAS = Object.freeze(['opus', 'sonnet', 'haiku', 'fable']);

const ID = /^(?:(?:[a-z]{2,10}\.)?anthropic\.)?claude-(opus|sonnet|haiku|fable)-(\d{1,2})(?:-(\d{1,2}))?(?:-\d{8}|@\d{8})?(?:-v\d{1,2}(?::\d{1,2})?)?(?:\[[a-z0-9]{1,8}\])?$/;
const ID_MAX = 128;

const versao = (familia, maior, menor) => Object.freeze({ familia, maior, menor });

// As mais novas que vêm com o plugin. Valem para a API da Anthropic; noutro
// provedor o apelido pode demorar a acompanhar (spec).
export const CONHECIDAS = Object.freeze({
  opus: versao('opus', 5, 6),
  sonnet: versao('sonnet', 5, 6),
  haiku: versao('haiku', 5, 5),
  fable: versao('fable', 5, 2),
});

export function lerVersao(id) {
  if (typeof id !== 'string' || id.length > ID_MAX) return null;
  const m = ID.exec(id);
  return m === null ? null : { familia: m[1], maior: Number(m[2]), menor: Number(m[3] ?? 0) };
}

export const comparar = (a, b) => a.maior - b.maior || a.menor - b.menor;
