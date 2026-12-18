import { ITEM } from './config/tabela.js';
import { gravarConfiguracao, lerConfiguracao } from './uso/painel-api.js';

// CLI do painel do /hadouken:config (spec v0.7.0 §4.1): o módulo de hooks
// chama `node painel-cli.js <comando> <json>` por $.process.run e lê uma linha
// JSON do stdout. Sai sempre com 0; o argumento enviado nunca volta na saída
// (R-C6): só texto fixo, ou o texto de tabela.js que o validar devolve.

const INVALIDO = Object.freeze({ ok: false, motivo: 'invalido' });
const ehObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

async function ler() {
  const lido = await lerConfiguracao();
  if (lido === null) return { ok: false, motivo: 'erro' };
  const itens = lido.itens.map(({ id, grupo, rotulo, unidade, tipo, min, max, padrao, valor, aperto }) => ({ id, grupo, rotulo, unidade, tipo, min, max, padrao, valor, aperto }));
  return { ok: true, versao: lido.versao, itens, avisos: lido.avisos };
}

async function gravar(dados) {
  const { mudancas, versao } = dados;
  if (!ehObjeto(mudancas) || typeof versao !== 'string') return INVALIDO;
  const ids = Object.keys(mudancas);
  if (ids.length === 0 || ids.includes('aprendizado.ligado') || !ids.every((id) => Object.hasOwn(ITEM, id))) return INVALIDO;
  const lido = await lerConfiguracao();
  if (lido === null) return { ok: false, motivo: 'erro' };
  // Enter num valor igual ao gravado não grava nem gira backup (R-P4, T18).
  const atual = new Map(lido.itens.map((i) => [i.id, i.valor]));
  if (lido.versao === versao && ids.every((id) => atual.has(id) && Object.is(atual.get(id), mudancas[id]))) return { ok: true, semEfeito: true, versao };
  const r = await gravarConfiguracao(mudancas, { versao });
  if (r.ok) return { ok: true, versao: r.versao, desfazer: r.desfazer, afrouxou: r.afrouxou };
  return r.motivo === 'invalido' ? { ok: false, motivo: 'invalido', erros: r.erros } : { ok: false, motivo: r.motivo === 'mudou' ? 'mudou' : 'erro' };
}

const COMANDOS = Object.freeze({ ler, gravar });

async function principal(comando, texto) {
  if (typeof comando !== 'string' || !Object.hasOwn(COMANDOS, comando)) return INVALIDO;
  let dados;
  try {
    dados = JSON.parse(texto ?? '{}');
  } catch {
    return INVALIDO;
  }
  if (!ehObjeto(dados)) return INVALIDO;
  return COMANDOS[comando](dados);
}

let resposta;
try {
  resposta = await principal(process.argv[2], process.argv[3]);
} catch {
  resposta = { ok: false, motivo: 'erro' };
}
process.stdout.write(`${JSON.stringify(resposta)}\n`);
process.exitCode = 0;
