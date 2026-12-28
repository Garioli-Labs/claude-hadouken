import { ITEM } from './tabela.js';

// As gramáticas de /hadouken:limites e /hadouken:config (spec v0.7.0 §3.2),
// fechadas: nada, `padrao`, `<item> padrao` ou `<item> <valor>`. Valor:
// inteiro de até 4 dígitos para os itens inteiros, liga/desliga para os
// booleanos. A faixa de cada item quem confere é validar (ler.js).
//
// /hadouken:config também aceita `agentes <gramática de lerArgsAgentes>` e
// `janela <gramática de lerArgsJanela>` (R-C3), e `projeto <praticas|catraca>
// <liga|desliga>` e `modelos <manter|avisar> <família>` (v0.9.0).
//
// /hadouken:limites só grava os itens inteiros dos grupos de GRUPOS_LIMITES
// (R-C4): o booleano desses grupos vira `usar-config`. /hadouken:config aceita
// o item de qualquer grupo de ITEM (R-C2); `aprendizado.ligado` vira
// `usar-aprender`, porque o aprendizado tem comando próprio (T15).

export const GRUPOS_LIMITES = Object.freeze(['guarda', 'barra', 'alertas', 'protecoes', 'saude']);
const INVALIDO = Object.freeze({ acao: 'invalido' });
const ID_APRENDIZADO = 'aprendizado.ligado';
const VALORES_BOOLEANOS = Object.freeze(['liga', 'desliga', 'padrao']);

// { vazio: true } | { vazio: false, id, valor? } | null fora da forma comum.
function partir(args) {
  if (typeof args !== 'string') return null;
  const texto = args.trim();
  if (texto === '') return { vazio: true };
  if (!/^[\x21-\x7e]+(?: [\x21-\x7e]+)?$/.test(texto)) return null;
  const [id, valor] = texto.split(' ');
  return { vazio: false, id, valor };
}

function gravarOuPadrao(item, valor) {
  if (valor === 'padrao') return { acao: 'padrao', id: item.id };
  if (item.tipo === 'booleano') {
    if (valor === 'liga' || valor === 'desliga') return { acao: 'gravar', id: item.id, valor: valor === 'liga' };
    return { ...INVALIDO };
  }
  if (item.tipo === 'opcao') return Object.hasOwn(item.opcoes, valor) ? { acao: 'gravar', id: item.id, valor } : { ...INVALIDO };
  return /^\d{1,4}$/.test(valor) ? { acao: 'gravar', id: item.id, valor: Number(valor) } : { ...INVALIDO };
}

export function lerPedidoLimites(args) {
  const p = partir(args);
  if (p === null) return { ...INVALIDO };
  if (p.vazio) return { acao: 'mostrar' };
  if (p.valor === undefined) return p.id === 'padrao' ? { acao: 'padrao-tudo' } : { ...INVALIDO };
  if (!Object.hasOwn(ITEM, p.id) || !GRUPOS_LIMITES.includes(ITEM[p.id].grupo)) return { ...INVALIDO };
  const item = ITEM[p.id];
  if (item.tipo === 'booleano') return VALORES_BOOLEANOS.includes(p.valor) ? { acao: 'usar-config' } : { ...INVALIDO };
  return gravarOuPadrao(item, p.valor);
}

// `agentes <resto>` e `janela <resto>` (R-C3): o resto vai cru para
// lerArgsAgentes / lerArgsJanela (src/agentes/config.js, src/janela.js), que
// fazem NFC, minúscula e o teto de tamanho. A primeira palavra casa sem
// diferenciar caixa; fica antes do teste de ASCII de `partir` porque o resto
// pode ter acento (`sáb`).
const GRAMATICAS_PROPRIAS = Object.freeze(['agentes', 'janela', 'projeto', 'modelos']);

function lerPedidoProprio(args) {
  if (typeof args !== 'string') return null;
  const m = /^\s*(\S+)(?:\s+([\s\S]*))?$/.exec(args);
  if (m === null) return null;
  const acao = m[1].toLowerCase();
  return GRAMATICAS_PROPRIAS.includes(acao) ? { acao, args: m[2] ?? '' } : null;
}

// { recurso, ligar } | { recurso: null } (mostrar) | null (inválido).
export function lerArgsProjeto(args) {
  const texto = typeof args === 'string' ? args.trim().toLowerCase() : '';
  if (texto === '') return { recurso: null };
  const m = /^(praticas|catraca) (liga|desliga)$/.exec(texto);
  return m === null ? null : { recurso: m[1], ligar: m[2] === 'liga' };
}

// { familia, manter } | { familia: null } (mostrar) | null (inválido).
export function lerArgsModelos(args) {
  const texto = typeof args === 'string' ? args.trim().toLowerCase() : '';
  if (texto === '') return { familia: null };
  const m = /^(manter|avisar) (opus|sonnet|haiku|fable)$/.exec(texto);
  return m === null ? null : { familia: m[2], manter: m[1] === 'manter' };
}

export function lerPedidoConfig(args) {
  const proprio = lerPedidoProprio(args);
  if (proprio !== null) return proprio;
  const p = partir(args);
  if (p === null) return { ...INVALIDO };
  if (p.vazio) return { acao: 'mostrar' };
  if (p.valor === undefined) return p.id === 'padrao' ? { acao: 'padrao-tudo' } : { ...INVALIDO };
  if (!Object.hasOwn(ITEM, p.id)) return { ...INVALIDO };
  if (p.id === ID_APRENDIZADO) return VALORES_BOOLEANOS.includes(p.valor) ? { acao: 'usar-aprender' } : { ...INVALIDO };
  return gravarOuPadrao(ITEM[p.id], p.valor);
}
