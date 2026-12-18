// Os textos de /hadouken:limites e /hadouken:config. Fixos ou montados só com
// a tabela (tabela.js) e com números: o argumento digitado nunca volta no
// texto.

const USO = 'Use /hadouken:limites para ver a tabela, /hadouken:limites <item> <valor>, /hadouken:limites <item> padrao ou /hadouken:limites padrao.';

const CONFIG_USO = 'Use /hadouken:config para ver a tabela, /hadouken:config <item> <valor>, /hadouken:config <item> padrao ou /hadouken:config padrao.';

export const RECUSADO_ENTRYPOINT = 'hadouken: nada mudado. /hadouken:limites só vale digitado numa sessão normal, não em -p nem no SDK.';
export const RECUSADO_ORIGEM = 'hadouken: nada mudado. /hadouken:limites só vale digitado pelo usuário.';
export const INVALIDO = `hadouken: nada mudado. ${USO}`;
export const MUDOU = 'hadouken: nada mudado. O config.json mudou durante a gravação; rode o comando de novo.';
export const NAO_GRAVADO = 'hadouken: nada mudado. A configuração não pôde ser gravada.';
export const CONFIG_RECUSADO_ENTRYPOINT = 'hadouken: nada mudado. /hadouken:config só vale digitado numa sessão normal, não em -p nem no SDK.';
export const CONFIG_RECUSADO_ORIGEM = 'hadouken: nada mudado. /hadouken:config só vale digitado pelo usuário.';
export const CONFIG_INVALIDO = 'hadouken: nada mudado. Uso: /hadouken:config [<item> <valor> | <item> padrao | padrao].';
export const USAR_CONFIG = 'hadouken: nada mudado. Liga e desliga: use /hadouken:config <item> liga|desliga.';
export const USAR_APRENDER = 'hadouken: nada mudado. Para o aprendizado, use /hadouken:aprender ligar|desligar.';
export const PADRAO_LIMITES = 'hadouken: limites voltaram ao padrão; guarda e proteções ligadas: /hadouken:config padrao';
export const CONFIG_PADRAO_TUDO = 'hadouken: tudo voltou ao padrão, menos o aprendizado (/hadouken:aprender).';
export const AFROUXADO = 'Afrouxado: vale agora e desfaz o aperto do aprendizado neste item.';

const valorTexto = (item, v) => (item.tipo === 'booleano' ? (v ? 'ligada' : 'desligada') : `${v} ${item.unidade}`);
const faixaTexto = (item) => (item.tipo === 'booleano' ? 'liga/desliga' : `${item.min}–${item.max}`);

export function recusado(erros) {
  return `hadouken: nada mudado. ${erros.map((e) => e.texto).join('; ')}.`;
}

export function gravado(item, valor, afrouxouAperto) {
  const base = `hadouken: ${item.rotulo} agora é ${valorTexto(item, valor)}.`;
  return afrouxouAperto ? `${base} ${AFROUXADO}` : base;
}

export function padrao(item) {
  return `hadouken: ${item.rotulo} voltou ao padrão (${valorTexto(item, item.padrao)}).`;
}

// itens = lerConfiguracao(dir).itens, já filtrados aos itens do comando;
// comando = 'limites' (padrão) ou 'config'.
export function tabela(itens, avisos, comando = 'limites') {
  const config = comando === 'config';
  const linhas = [
    config ? 'hadouken: configuração atual.' : 'hadouken: limites atuais.', '',
    config ? '| item | descrição | atual | padrão | faixa | aprendizado |' : '| item | atual | padrão | faixa | aprendizado |',
    config ? '| --- | --- | --- | --- | --- | --- |' : '| --- | --- | --- | --- | --- |',
    ...itens.map((i) => {
      const apertado = i.aperto !== null && i.aperto < i.valor ? `apertado pelo aprendizado: ${valorTexto(i, i.aperto)}` : '—';
      const nome = config ? `${i.id} | ${i.rotulo}` : i.id;
      return `| ${nome} | ${valorTexto(i, i.valor)} | ${i.padrao === null ? '—' : valorTexto(i, i.padrao)} | ${faixaTexto(i)} | ${apertado} |`;
    }),
    '', config ? CONFIG_USO : USO,
  ];
  if (avisos.length > 0) linhas.push('', ...avisos.map((a) => `Aviso: ${a}`));
  return linhas.join('\n');
}
