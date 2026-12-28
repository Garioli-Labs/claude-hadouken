import fs from 'node:fs';

// As práticas de skills/praticas/ como dados, para o painel Hadouken Ensina
// (v1.0.0): nome, exceção e fonte saem daqui, nunca do texto do modelo. O id é o
// código ao lado do título; título sem código não entra.

const PASTA = new URL('../../skills/praticas/', import.meta.url);
export const TEMAS = Object.freeze(['testes', 'codigo', 'desenho', 'entrega', 'agentes']);

const TITULO = /^(.+) `([a-z0-9-]+)`$/;
const frase = (texto) => {
  const limpo = texto.replaceAll('`', '');
  return limpo.charAt(0).toUpperCase() + limpo.slice(1);
};

function pratica(bloco) {
  const [cabeca, ...linhas] = bloco.split(/\r?\n/);
  const m = TITULO.exec(cabeca);
  if (m === null) return null;
  const campo = (nome) => linhas.find((l) => l.startsWith(`**${nome}**: `))?.slice(nome.length + 6) ?? null;
  const naoVale = campo('Não vale quando');
  return { id: m[2], nome: m[1], naoVale: naoVale === null ? null : frase(naoVale), fonte: campo('Fonte') };
}

const doTema = (tema) => fs.readFileSync(new URL(`${tema}.md`, PASTA), 'utf8').split(/^### /m).slice(1).map(pratica).filter((p) => p !== null);

// Os códigos por tema, uma linha cada, para o aviso ao Claude.
export const codigosPorTema = () => TEMAS.map((t) => `${t}: ${doTema(t).map((p) => p.id).join(', ')}`).join('\n');

// Map de id → { id, nome, naoVale, fonte }. A citação fica na língua da edição lida.
export function lerCatalogo(idioma) {
  const lista = TEMAS.flatMap(doTema);
  if (idioma === 'pt') return new Map(lista.map((p) => [p.id, p]));
  const en = JSON.parse(fs.readFileSync(new URL('./catalogo-en.json', import.meta.url), 'utf8'));
  return new Map(lista.map((p) => {
    const t = en[p.id];
    return [p.id, { ...p, nome: t.nome, naoVale: t.naoVale === undefined ? null : frase(t.naoVale) }];
  }));
}
