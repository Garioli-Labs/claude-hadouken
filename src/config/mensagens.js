// Os textos de /hadouken:limites e /hadouken:config. Fixos ou montados só com
// a tabela (tabela.js) e com números: o argumento digitado nunca volta no
// texto.

const USO = 'Use /hadouken:limites para ver a tabela, /hadouken:limites <item> <valor>, /hadouken:limites <item> padrao ou /hadouken:limites padrao.';

const CONFIG_USO = 'Use /hadouken:config para ver a tabela, /hadouken:config <item> <valor>, /hadouken:config <item> padrao, /hadouken:config padrao, /hadouken:config agentes … ou /hadouken:config janela ….';

export const RECUSADO_ENTRYPOINT = 'hadouken: nada mudado. /hadouken:limites só vale digitado numa sessão normal, não em -p nem no SDK.';
export const RECUSADO_ORIGEM = 'hadouken: nada mudado. /hadouken:limites só vale digitado pelo usuário.';
export const INVALIDO = `hadouken: nada mudado. ${USO}`;
export const MUDOU = 'hadouken: nada mudado. O config.json mudou durante a gravação; rode o comando de novo.';
export const NAO_GRAVADO = 'hadouken: nada mudado. A configuração não pôde ser gravada.';
export const CONFIG_RECUSADO_ENTRYPOINT = 'hadouken: nada mudado. /hadouken:config só vale digitado numa sessão normal, não em -p nem no SDK.';
export const CONFIG_RECUSADO_ORIGEM = 'hadouken: nada mudado. /hadouken:config só vale digitado pelo usuário.';
export const CONFIG_INVALIDO = 'hadouken: nada mudado. Uso: /hadouken:config [<item> <valor> | <item> padrao | padrao | agentes … | janela … | projeto … | modelos …].';
export const PROJETO_INVALIDO = 'hadouken: nada mudado. Uso: /hadouken:config projeto [praticas|catraca liga|desliga].';
const estado = (ligado) => (ligado ? 'ligada' : 'desligada');
export const MODELOS_INVALIDO = 'hadouken: nada mudado. Uso: /hadouken:config modelos [manter|avisar opus|sonnet|haiku|fable].';
const modeloUsado = (m) => `${m.familia} ${m.usada}${m.usada === m.maisNova ? '' : ` (o mais novo conhecido é o ${m.maisNova})`}${m.manter ? ', mantido por você' : ''}`;
export const modelos = (lista) => `hadouken: ${lista.length === 0 ? 'nenhum agente rodou ainda.' : `última versão usada pelos agentes: ${lista.map(modeloUsado).join('; ')}.`} Para calar o aviso de uma família: /hadouken:config modelos manter opus; para voltar: avisar.`;
export const projeto = (q) => `hadouken: neste projeto, herança das práticas ${estado(q.praticas)} e catraca ${estado(q.catraca)}. Mude com /hadouken:config projeto praticas|catraca liga|desliga; o desligamento geral fica em /hadouken:config qualidade.praticas|qualidade.catraca.`;
export const USAR_CONFIG = 'hadouken: nada mudado. Liga e desliga: use /hadouken:config <item> liga|desliga.';
export const USAR_APRENDER = 'hadouken: nada mudado. Para o aprendizado, use /hadouken:aprender ligar|desligar.';
export const PADRAO_LIMITES = 'hadouken: limites voltaram ao padrão; para voltar também guarda e proteções: /hadouken:config padrao';
export const CONFIG_PADRAO_TUDO = 'hadouken: tudo voltou ao padrão, menos o aprendizado (/hadouken:aprender) e o que você desligou só num projeto (/hadouken:config projeto).';
export const PROJETO_SEM_PASTA = 'hadouken: daqui eu não sei qual é o projeto. Digite /hadouken:config projeto na sessão, no computador.';
// Agentes (/hadouken:config agentes …, R-C3) e janela (/hadouken:config janela …).
export const CABECALHO_AGENTES = 'Paleta efetiva (agente: padrão → config):';
export const SINTAXE_AGENTES = 'Mude com /hadouken:config agentes <agente> <modelo> [effort], <agente> off|on ou <agente> padrao.';
export const VALE_AGENTES = 'Vale nos próximos despachos; o texto do início da sessão só muda na próxima.';
export const AGENTES_NAO_GRAVADO = 'hadouken: nada mudado. Os agentes não puderam ser gravados (config.json ilegível ou sem permissão de escrita).';
export const JANELA_NAO_GRAVADA = 'hadouken: nada mudado. A janela não pôde ser gravada (config.json ilegível ou sem permissão de escrita).';
export const JANELA_SEM = 'hadouken: sem janela: ritmo em 168 h.';
export const JANELA_REMOVIDA = 'hadouken: janela removida: ritmo em 168 h.';
// Portão de afrouxar por superfície (v0.7.0 R-P7): fora do terminal, do Desktop
// e do VS Code só se aperta.
export const RECUSADO_SUPERFICIE = 'hadouken: nada mudado. Afrouxar só vale no terminal, no Desktop ou no VS Code; daqui só dá para apertar.';
export const AFROUXADO = 'Afrouxado: vale agora e desfaz o aperto do aprendizado neste item.';

function valorTexto(item, v) {
  if (item.tipo === 'booleano') return v ? 'ligada' : 'desligada';
  return item.tipo === 'opcao' ? item.opcoes[v] : `${v} ${item.unidade}`;
}
function faixaTexto(item) {
  if (item.tipo === 'booleano') return 'liga/desliga';
  return item.tipo === 'opcao' ? Object.keys(item.opcoes).join('/') : `${item.min}–${item.max}`;
}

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
// comando = 'limites' (padrão) ou 'config'; extras = linhas de agentes e da
// janela que o `config` mostra depois da tabela.
export function tabela(itens, avisos, comando = 'limites', extras = []) {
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
    ...(extras.length > 0 ? ['', ...extras] : []),
    '', config ? CONFIG_USO : USO,
  ];
  if (avisos.length > 0) linhas.push('', ...avisos.map((a) => `Aviso: ${a}`));
  return linhas.join('\n');
}

// 'revisor: sonnet·high → opus·high', 'busca: haiku·low', 'auditor: fable·high (desligado)'.
// A seta aparece sempre que a config tem model ou effort do agente, mesmo
// igual ao padrão. e = paletaEfetiva, padrao = PALETA, entrada = agentes.<nome>.
export function linhaAgente(e, padrao, entrada) {
  const atual = `${e.model}·${e.effort}`;
  const configurado = entrada !== undefined && (Object.hasOwn(entrada, 'model') || Object.hasOwn(entrada, 'effort'));
  const base = configurado ? `${padrao.model}·${padrao.effort} → ${atual}` : atual;
  return `${e.nome}: ${base}${e.ativo ? '' : ' (desligado)'}`;
}

export const agenteGravado = (linha) => `hadouken: ${linha}. ${VALE_AGENTES}`;
export const agentePadrao = (nome, linha) => `hadouken: ${nome}: padrão (${linha.slice(nome.length + 2)}). ${VALE_AGENTES}`;
export const janelaGravada = (descricao) => `hadouken: janela ${descricao}. O ritmo de 7 dias passa a contar só esse horário.`;
export const janelaAtual = (descricao) => `hadouken: janela ${descricao}.`;
