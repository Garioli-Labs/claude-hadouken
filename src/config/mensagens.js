import { textos } from '../idioma-textos.js';

// Os textos de /hadouken:limites e /hadouken:config. Fixos ou montados só com
// a tabela (tabela.js) e com números: o argumento digitado nunca volta no
// texto. Tudo sai no idioma da pessoa; os comandos e as palavras que se digitam
// ficam como são.

const T = textos('config');

const uso = () => T('Use /hadouken:limites para ver a tabela, /hadouken:limites <item> <valor>, /hadouken:limites <item> padrao ou /hadouken:limites padrao.');

const configUso = () => T('Use /hadouken:config para ver a tabela, /hadouken:config <item> <valor>, /hadouken:config <item> padrao, /hadouken:config padrao, /hadouken:config agentes … ou /hadouken:config janela ….');

// Estes cinco os ganchos leem como constante (src/hooks/config.js e limites.js);
// a função de cada um é a versão no idioma da pessoa.
export const RECUSADO_ENTRYPOINT = 'hadouken: nada mudado. /hadouken:limites só vale digitado numa sessão normal, não em -p nem no SDK.';
export const recusadoEntrypoint = () => T('hadouken: nada mudado. /hadouken:limites só vale digitado numa sessão normal, não em -p nem no SDK.');
export const RECUSADO_ORIGEM = 'hadouken: nada mudado. /hadouken:limites só vale digitado pelo usuário.';
export const recusadoOrigem = () => T('hadouken: nada mudado. /hadouken:limites só vale digitado pelo usuário.');
export const NAO_GRAVADO = 'hadouken: nada mudado. A configuração não pôde ser gravada.';
export const naoGravado = () => T('hadouken: nada mudado. A configuração não pôde ser gravada.');
export const CONFIG_RECUSADO_ENTRYPOINT = 'hadouken: nada mudado. /hadouken:config só vale digitado numa sessão normal, não em -p nem no SDK.';
export const configRecusadoEntrypoint = () => T('hadouken: nada mudado. /hadouken:config só vale digitado numa sessão normal, não em -p nem no SDK.');
export const CONFIG_RECUSADO_ORIGEM = 'hadouken: nada mudado. /hadouken:config só vale digitado pelo usuário.';
export const configRecusadoOrigem = () => T('hadouken: nada mudado. /hadouken:config só vale digitado pelo usuário.');

export const INVALIDO = () => `${T('hadouken: nada mudado.')} ${uso()}`;
export const MUDOU = () => T('hadouken: nada mudado. O config.json mudou durante a gravação; rode o comando de novo.');
export const CONFIG_INVALIDO = () => T('hadouken: nada mudado. Uso: /hadouken:config [<item> <valor> | <item> padrao | padrao | agentes … | janela … | projeto … | modelos …].');
export const PROJETO_INVALIDO = () => T('hadouken: nada mudado. Uso: /hadouken:config projeto [praticas|catraca liga|desliga].');
export const MODELOS_INVALIDO = () => T('hadouken: nada mudado. Uso: /hadouken:config modelos [manter|avisar opus|sonnet|haiku|fable].');

const estado = (ligado) => (ligado ? T('ligada') : T('desligada'));
const modeloUsado = (m) => `${m.familia} ${m.usada}${m.usada === m.maisNova ? '' : T` (o mais novo conhecido é o ${m.maisNova})`}${m.manter ? T(', mantido por você') : ''}`;
export const modelos = (lista) => (lista.length === 0
  ? T('hadouken: nenhum agente rodou ainda. Para calar o aviso de uma família: /hadouken:config modelos manter opus; para voltar: avisar.')
  : T`hadouken: última versão usada pelos agentes: ${lista.map(modeloUsado).join('; ')}. Para calar o aviso de uma família: /hadouken:config modelos manter opus; para voltar: avisar.`);
export const projeto = (q) => T`hadouken: neste projeto, herança das práticas ${estado(q.praticas)} e catraca ${estado(q.catraca)}. Mude com /hadouken:config projeto praticas|catraca liga|desliga; o desligamento geral fica em /hadouken:config qualidade.praticas|qualidade.catraca.`;

export const USAR_CONFIG = () => T('hadouken: nada mudado. Liga e desliga: use /hadouken:config <item> liga|desliga.');
export const USAR_APRENDER = () => T('hadouken: nada mudado. Para o aprendizado, use /hadouken:aprender ligar|desligar.');
export const PADRAO_LIMITES = () => T('hadouken: limites voltaram ao padrão; para voltar também guarda e proteções: /hadouken:config padrao');
export const CONFIG_PADRAO_TUDO = () => T('hadouken: tudo voltou ao padrão, menos o aprendizado (/hadouken:aprender) e o que você desligou só num projeto (/hadouken:config projeto).');
export const PROJETO_SEM_PASTA = () => T('hadouken: daqui eu não sei qual é o projeto. Digite /hadouken:config projeto na sessão, no computador.');
// Agentes (/hadouken:config agentes …, R-C3) e janela (/hadouken:config janela …).
export const CABECALHO_AGENTES = () => T('Paleta efetiva (agente: padrão → config):');
export const SINTAXE_AGENTES = () => T('Mude com /hadouken:config agentes <agente> <modelo> [effort], <agente> off|on ou <agente> padrao.');
export const VALE_AGENTES = () => T('Vale nos próximos despachos; o texto do início da sessão só muda na próxima.');
export const AGENTES_NAO_GRAVADO = () => T('hadouken: nada mudado. Os agentes não puderam ser gravados (config.json ilegível ou sem permissão de escrita).');
export const JANELA_NAO_GRAVADA = () => T('hadouken: nada mudado. A janela não pôde ser gravada (config.json ilegível ou sem permissão de escrita).');
export const JANELA_SEM = () => T('hadouken: sem janela: ritmo em 168 h.');
export const JANELA_REMOVIDA = () => T('hadouken: janela removida: ritmo em 168 h.');
// Portão de afrouxar por superfície (v0.7.0 R-P7): fora do terminal, do Desktop
// e do VS Code só se aperta.
export const RECUSADO_SUPERFICIE = () => T('hadouken: nada mudado. Afrouxar só vale no terminal, no Desktop ou no VS Code; daqui só dá para apertar.');
export const AFROUXADO = () => T('Afrouxado: vale agora e desfaz o aperto do aprendizado neste item.');

function valorTexto(item, v) {
  if (item.tipo === 'booleano') return estado(v);
  return item.tipo === 'opcao' ? item.opcoes[v] : `${v} ${item.unidade}`;
}
// 'liga/desliga' e as chaves das opções são o que se digita: sem tradução.
function faixaTexto(item) {
  if (item.tipo === 'booleano') return 'liga/desliga';
  return item.tipo === 'opcao' ? Object.keys(item.opcoes).join('/') : `${item.min}–${item.max}`;
}

export function recusado(erros) {
  return T`hadouken: nada mudado. ${erros.map((e) => e.texto).join('; ')}.`;
}

export function gravado(item, valor, afrouxouAperto) {
  const base = T`hadouken: ${item.rotulo} agora é ${valorTexto(item, valor)}.`;
  return afrouxouAperto ? `${base} ${AFROUXADO()}` : base;
}

export function padrao(item) {
  return T`hadouken: ${item.rotulo} voltou ao padrão (${valorTexto(item, item.padrao)}).`;
}

// itens = lerConfiguracao(dir).itens, já filtrados aos itens do comando;
// comando = 'limites' (padrão) ou 'config'; extras = linhas de agentes e da
// janela que o `config` mostra depois da tabela.
export function tabela(itens, avisos, comando = 'limites', extras = []) {
  const config = comando === 'config';
  const linhas = [
    config ? T('hadouken: configuração atual.') : T('hadouken: limites atuais.'), '',
    config ? T('| item | descrição | atual | padrão | faixa | aprendizado |') : T('| item | atual | padrão | faixa | aprendizado |'),
    config ? '| --- | --- | --- | --- | --- | --- |' : '| --- | --- | --- | --- | --- |',
    ...itens.map((i) => {
      const apertado = i.aperto !== null && i.aperto < i.valor ? T`apertado pelo aprendizado: ${valorTexto(i, i.aperto)}` : '—';
      const nome = config ? `${i.id} | ${i.rotulo}` : i.id;
      return `| ${nome} | ${valorTexto(i, i.valor)} | ${i.padrao === null ? '—' : valorTexto(i, i.padrao)} | ${faixaTexto(i)} | ${apertado} |`;
    }),
    ...(extras.length > 0 ? ['', ...extras] : []),
    '', config ? configUso() : uso(),
  ];
  if (avisos.length > 0) linhas.push('', ...avisos.map((a) => T`Aviso: ${a}`));
  return linhas.join('\n');
}

// 'revisor: sonnet·high → opus·high', 'busca: haiku·low', 'auditor: fable·high (desligado)'.
// A seta aparece sempre que a config tem model ou effort do agente, mesmo
// igual ao padrão. e = paletaEfetiva, padrao = PALETA, entrada = agentes.<nome>.
// O começo 'nome: ' é dado (comando.js acha a linha por ele): fica fora de T.
export function linhaAgente(e, padrao, entrada) {
  const atual = `${e.model}·${e.effort}`;
  const configurado = entrada !== undefined && (Object.hasOwn(entrada, 'model') || Object.hasOwn(entrada, 'effort'));
  const base = configurado ? `${padrao.model}·${padrao.effort} → ${atual}` : atual;
  return `${e.nome}: ${base}${e.ativo ? '' : ` ${T('(desligado)')}`}`;
}

export const agenteGravado = (linha) => `hadouken: ${linha}. ${VALE_AGENTES()}`;
export const agentePadrao = (nome, linha) => `${T`hadouken: ${nome}: padrão (${linha.slice(nome.length + 2)}).`} ${VALE_AGENTES()}`;
export const janelaGravada = (descricao) => T`hadouken: janela ${descricao}. O ritmo de 7 dias passa a contar só esse horário.`;
export const janelaAtual = (descricao) => T`hadouken: janela ${descricao}.`;
