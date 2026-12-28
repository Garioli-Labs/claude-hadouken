import { CAMPOS, PADRAO_GUARDA } from '../guarda/config.js';
import { PADRAO_ROTEAMENTO } from '../roteamento/config.js';
import { textos } from '../idioma-textos.js';

const T = textos('config');

// A configuração inteira do hadouken num lugar só (spec v0.5.3 VS Code §2.1):
// cada item com o id do /hadouken:limites, o caminho no config.json, o
// rótulo (o nome que aparece em erro e aviso vem daqui, nunca do arquivo), a
// faixa e o padrão. `frouxo` diz para que lado o item afrouxa: 'maior',
// 'menor', 'desligar' (true → false), 'ligar' (false → true) ou null (nunca
// conta como afrouxar). rotulo, opcoes e unidade são getters: o texto sai no
// idioma da hora em que se lê, não no da carga.

const GUARDA = Object.freeze({
  teto5h: [() => T('Teto da janela de 5 h'), '%', 'maior'],
  horizonte5hMin: [() => T('Horizonte da projeção de 5 h'), 'min', 'menor'],
  margemReset5hMin: [() => T('Margem antes do reset de 5 h'), 'min', 'maior'],
  teto7d: [() => T('Teto da semana'), '%', 'maior'],
  horizonte7dH: [() => T('Horizonte da projeção da semana'), 'h', 'menor'],
  fableDespachosMax: [() => T('Despachos Fable por janela'), 'despachos', 'maior'],
  fableDespachosHoras: [() => T('Janela dos despachos Fable'), 'h', 'menor'],
  liberacaoPadraoH: [() => T('Liberação padrão'), 'h', 'maior'],
  liberacaoMaxH: [() => T('Liberação máxima'), 'h', 'maior'],
  liberacaoTetoPontos7d: [() => T('Pontos de liberação na semana'), 'pontos', 'maior'],
  fableTetoPct: [() => T('Teto da semana do Fable'), '%', 'maior'],
});

// As unidades que são palavras; %, min, h e as outras valem nas duas línguas.
const UNIDADES = Object.freeze({ despachos: () => T('despachos'), pontos: () => T('pontos') });

const inteiro = (id, caminho, grupo, rotulo, unidade, min, max, padrao, frouxo) => Object.freeze({
  id, caminho: Object.freeze(caminho), grupo,
  get rotulo() { return rotulo(); },
  get unidade() { return Object.hasOwn(UNIDADES, unidade) ? UNIDADES[unidade]() : unidade; },
  tipo: 'inteiro', min, max, padrao, frouxo,
});
const booleano = (id, caminho, grupo, rotulo, padrao, frouxo = null) => Object.freeze({
  id, caminho: Object.freeze(caminho), grupo,
  get rotulo() { return rotulo(); },
  unidade: '', tipo: 'booleano', padrao, frouxo,
});

// opcoes: { valor gravado: nome que a tela mostra }.
const opcao = ({ rotulo, opcoes, ...item }) => Object.freeze({
  ...item,
  get rotulo() { return rotulo(); },
  get opcoes() { return Object.freeze(opcoes()); },
  unidade: '', tipo: 'opcao', frouxo: null,
});

export const ITENS = Object.freeze([
  booleano('guarda.ligada', ['guarda', 'ligada'], 'guarda', () => T('Guarda ligada'), PADRAO_GUARDA.ligada, 'desligar'),
  booleano('guarda.interromper', ['guarda', 'interromper'], 'guarda', () => T('Parar o trabalho por cota'), PADRAO_GUARDA.interromper, 'desligar'),
  booleano('guarda.perguntar', ['guarda', 'perguntar'], 'guarda', () => T('Perguntar em vez de bloquear'), PADRAO_GUARDA.perguntar, 'ligar'),
  ...CAMPOS.map(([chave, caminho, rotulo, min, max]) => {
    const [nome, unidade, frouxo] = GUARDA[chave];
    return inteiro(`guarda.${rotulo}`, ['guarda', ...caminho], 'guarda', nome, unidade, min, max, PADRAO_GUARDA[chave], frouxo);
  }),
  inteiro('barra.ctx.amarelo', ['barra', 'ctx', 'amarelo'], 'barra', () => T('Contexto: amarelo a partir de'), '%', 30, 95, 70, 'maior'),
  inteiro('barra.ctx.vermelho', ['barra', 'ctx', 'vermelho'], 'barra', () => T('Contexto: vermelho a partir de'), '%', 40, 99, 85, 'maior'),
  inteiro('barra.cache.amarelo', ['barra', 'cache', 'amarelo'], 'barra', () => T('Cache: amarelo a partir de'), '%', 10, 90, 50, 'menor'),
  inteiro('barra.cache.verde', ['barra', 'cache', 'verde'], 'barra', () => T('Cache: verde a partir de'), '%', 20, 99, 80, 'menor'),
  // v0.7.0 §4.4: as caixas de marcar da barra. Sem a chave no arquivo vale o padrão.
  booleano('barra.mostrar.modelo', ['barra', 'mostrar', 'modelo'], 'barra', () => T('Barra: mostrar modelo'), true),
  booleano('barra.mostrar.projeto', ['barra', 'mostrar', 'projeto'], 'barra', () => T('Barra: mostrar nome do projeto'), true),
  booleano('barra.mostrar.ctx', ['barra', 'mostrar', 'ctx'], 'barra', () => T('Barra: mostrar contexto'), true),
  booleano('barra.mostrar.cache', ['barra', 'mostrar', 'cache'], 'barra', () => T('Barra: mostrar cache'), true),
  booleano('barra.mostrar.sessao', ['barra', 'mostrar', 'sessao'], 'barra', () => T('Barra: mostrar id da sessão'), false),
  booleano('barra.mostrar.versao', ['barra', 'mostrar', 'versao'], 'barra', () => T('Barra: mostrar versão'), false),
  inteiro('alertas.projecao5hMin.0', ['alertas', 'projecao5hMin', 0], 'alertas', () => T('Projeção de 5 h: primeiro aviso'), 'min', 10, 180, 60, 'menor'),
  inteiro('alertas.projecao5hMin.1', ['alertas', 'projecao5hMin', 1], 'alertas', () => T('Projeção de 5 h: segundo aviso'), 'min', 5, 120, 30, 'menor'),
  inteiro('alertas.projecao7dH', ['alertas', 'projecao7dH'], 'alertas', () => T('Projeção da semana: aviso'), 'h', 1, 72, 24, 'menor'),
  // v0.8.0: só ao usuário; o hadouken nunca muda o limite de contexto.
  booleano('alertas.compactacoes', ['alertas', 'compactacoes'], 'alertas', () => T('Avisar compactações repetidas'), true),
  // v0.8.0, fatia 7: os pedidos do usuário de volta ao Claude depois do resumo.
  booleano('alertas.pedidos', ['alertas', 'pedidos'], 'alertas', () => T('Devolver seus pedidos após cada resumo'), true),
  // v0.9.4: a proteção de consumo contada também ao Claude, sem parar nada.
  booleano('alertas.consumoAoClaude', ['alertas', 'consumoAoClaude'], 'alertas', () => T('Contar ao Claude quando a cota aperta'), true),
  // v0.8.0, fatia 9: boas práticas, uma linha por sessão, só ao usuário.
  booleano('alertas.dicas', ['alertas', 'dicas'], 'alertas', () => T('Mostrar dicas de boas práticas'), true),
  // v0.9.3: resumo.json para outro programa desta máquina (resumo-local.js).
  booleano('alertas.resumoLocal', ['alertas', 'resumoLocal'], 'alertas', () => T('Gravar resumo do consumo para outro programa'), false),
  // v0.9.0: práticas herdadas, cards, catraca e modelo dos agentes. Tudo é
  // recomendação: desligar nunca conta como afrouxar.
  booleano('qualidade.praticas', ['qualidade', 'praticas'], 'qualidade', () => T('Práticas de engenharia herdadas'), true),
  booleano('qualidade.cards', ['qualidade', 'cards'], 'qualidade', () => T('Cards que explicam a prática usada'), true),
  booleano('qualidade.cardsCurtos', ['qualidade', 'cardsCurtos'], 'qualidade', () => T('Cards de uma linha só'), false),
  booleano('qualidade.catraca', ['qualidade', 'catraca'], 'qualidade', () => T('Avisar quando o código piora'), true),
  booleano('qualidade.modelos', ['qualidade', 'modelos'], 'qualidade', () => T('Avisar agente em modelo antigo'), true),
  // v1.0.0: o idioma da barra e do Hadouken Ensina; 'sistema' segue o do
  // computador. Grupo próprio: a janela da 0.9 não o desenha, e assim não mostra
  // uma lista como se fosse um interruptor.
  opcao({
    id: 'geral.idioma', caminho: ['geral', 'idioma'], grupo: 'geral', rotulo: () => T('Idioma do Hadouken'),
    opcoes: () => ({ sistema: T('o do sistema'), pt: T('português'), en: T('inglês') }), padrao: 'sistema',
  }),
  booleano('painel.avisarVersaoNova', ['painel', 'avisarVersaoNova'], 'painel', () => T('Avisar versão nova'), true),
  booleano('painel.animarLogo', ['painel', 'animarLogo'], 'painel', () => T('Animar o logo'), true),
  booleano('aprendizado.ligado', ['aprendizado', 'ligado'], 'aprendizado', () => T('Aprendizado ligado'), true),
  booleano('roteamento.negarN1', ['roteamento', 'negarN1'], 'roteamento', () => T('Bloquear modelo forte em busca (N1)'), PADRAO_ROTEAMENTO.negarN1, 'desligar'),
  booleano('roteamento.negarN2', ['roteamento', 'negarN2'], 'roteamento', () => T('Bloquear modelo forte em agente simples (N2)'), PADRAO_ROTEAMENTO.negarN2, 'desligar'),
  booleano('roteamento.avisos', ['roteamento', 'avisos'], 'roteamento', () => T('Roteamento: avisos'), PADRAO_ROTEAMENTO.avisos),
  booleano('roteamento.sugerirSessao', ['roteamento', 'sugerirSessao'], 'roteamento', () => T('Roteamento: sugerir sessão'), PADRAO_ROTEAMENTO.sugerirSessao),
  // Spec do roteamento §9: as quatro otimizações (a de /compact saiu na v0.8.0), todas na aba Roteamento.
  ...[
    ['leiturasRepetidas', () => T('Otimização: arquivo lido várias vezes')],
    ['saidaGrande', () => T('Otimização: comando com saída enorme')],
    ['mcpOciosos', () => T('Otimização: servidores MCP parados')],
    ['contextoFixo', () => T('Otimização: contexto fixo caro')],
  ].map(([chave, rotulo]) => booleano(`roteamento.otimizacoes.${chave}`, ['roteamento', 'otimizacoes', chave], 'roteamento', rotulo, PADRAO_ROTEAMENTO.otimizacoes[chave])),
  // Emenda 3 (§12.2): os interruptores das proteções fixas (guarda/protecoes.js).
  booleano('protecoes.sessaoFilha', ['protecoes', 'sessaoFilha'], 'protecoes', () => T('Bloquear sessão claude filha'), true, 'desligar'),
  booleano('protecoes.arquivos', ['protecoes', 'arquivos'], 'protecoes', () => T('Proteger os arquivos do hadouken'), true, 'desligar'),
  booleano('protecoes.hooks', ['protecoes', 'hooks'], 'protecoes', () => T('Segurar mudança de hooks'), true, 'desligar'),
  booleano('protecoes.agenda', ['protecoes', 'agenda'], 'protecoes', () => T('Bloquear liberar por tarefa agendada'), true, 'desligar'),
  // Spec v0.5.5 §7: saúde do PC e do plugin. Tudo é orientação, nada bloqueia.
  booleano('saude.ligado', ['saude', 'ligado'], 'saude', () => T('Saúde do PC ligada'), true, 'desligar'),
  inteiro('saude.ram.amarelo', ['saude', 'ram', 'amarelo'], 'saude', () => T('RAM: aviso a partir de'), '%', 50, 98, 85, 'maior'),
  inteiro('saude.ram.vermelho', ['saude', 'ram', 'vermelho'], 'saude', () => T('RAM: modo leve a partir de'), '%', 55, 99, 93, 'maior'),
  booleano('saude.liberarProprios', ['saude', 'liberarProprios'], 'saude', () => T('Encerrar processos órfãos do hadouken'), true, 'desligar'),
  inteiro('saude.gpu.max', ['saude', 'gpu', 'max'], 'saude', () => T('GPU: aviso a partir de'), '°C', 60, 105, 85, 'maior'),
  inteiro('saude.cpu.max', ['saude', 'cpu', 'max'], 'saude', () => T('CPU: aviso a partir de'), '°C', 60, 105, 90, 'maior'),
  inteiro('saude.bateria.min', ['saude', 'bateria', 'min'], 'saude', () => T('Bateria: aviso abaixo de'), '%', 5, 50, 15, 'menor'),
  inteiro('saude.disco.minGB', ['saude', 'disco', 'minGB'], 'saude', () => T('Disco: aviso abaixo de'), 'GB', 1, 100, 5, 'menor'),
  booleano('saude.tetoHooks', ['saude', 'tetoHooks', 'ligado'], 'saude', () => T('Teto de tempo dos hooks'), true, 'desligar'),
  inteiro('saude.tetoHooks.ms', ['saude', 'tetoHooks', 'ms'], 'saude', () => T('Teto de tempo dos hooks'), 'ms', 10, 500, 40, 'maior'),
  booleano('saude.compat', ['saude', 'compat'], 'saude', () => T('Checar compatibilidade'), true, 'desligar'),
  booleano('saude.conflitos', ['saude', 'conflitos'], 'saude', () => T('Checar conflitos com outros plugins'), true, 'desligar'),
  booleano('saude.limpeza', ['saude', 'limpeza', 'ligada'], 'saude', () => T('Limpeza dos dados antigos'), true, 'desligar'),
  inteiro('saude.limpeza.mb', ['saude', 'limpeza', 'mb'], 'saude', () => T('Limpeza: teto dos dados'), 'MB', 10, 1000, 50, 'maior'),
  booleano('saude.economia', ['saude', 'economia'], 'saude', () => T('Relatório de economia'), true, 'desligar'),
]);

// Pares que precisam de ordem: [menor, maior, estrito]. Um par incoerente no
// arquivo volta inteiro ao padrão; na validação, vira erro.
export const PARES = Object.freeze([
  Object.freeze(['barra.ctx.amarelo', 'barra.ctx.vermelho', true]),
  Object.freeze(['barra.cache.amarelo', 'barra.cache.verde', true]),
  Object.freeze(['alertas.projecao5hMin.1', 'alertas.projecao5hMin.0', true]),
  Object.freeze(['guarda.liberacao.padraoH', 'guarda.liberacao.maxH', false]),
  Object.freeze(['saude.ram.amarelo', 'saude.ram.vermelho', true]),
]);

export const ITEM = Object.freeze(Object.fromEntries(ITENS.map((i) => [i.id, i])));
