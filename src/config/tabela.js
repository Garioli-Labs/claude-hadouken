import { CAMPOS, PADRAO_GUARDA } from '../guarda/config.js';
import { PADRAO_ROTEAMENTO } from '../roteamento/config.js';

// A configuração inteira do hadouken num lugar só (spec v0.5.3 VS Code §2.1):
// cada item com o id do /hadouken:limites, o caminho no config.json, o
// rótulo (o nome que aparece em erro e aviso vem daqui, nunca do arquivo), a
// faixa e o padrão. `frouxo` diz para que lado o item afrouxa: 'maior',
// 'menor', 'desligar' (true → false), 'ligar' (false → true) ou null (nunca
// conta como afrouxar).

const GUARDA = Object.freeze({
  teto5h: ['Teto da janela de 5 h', '%', 'maior'],
  horizonte5hMin: ['Horizonte da projeção de 5 h', 'min', 'menor'],
  margemReset5hMin: ['Margem antes do reset de 5 h', 'min', 'maior'],
  teto7d: ['Teto da semana', '%', 'maior'],
  horizonte7dH: ['Horizonte da projeção da semana', 'h', 'menor'],
  fableDespachosMax: ['Despachos Fable por janela', 'despachos', 'maior'],
  fableDespachosHoras: ['Janela dos despachos Fable', 'h', 'menor'],
  liberacaoPadraoH: ['Liberação padrão', 'h', 'maior'],
  liberacaoMaxH: ['Liberação máxima', 'h', 'maior'],
  liberacaoTetoPontos7d: ['Pontos de liberação na semana', 'pontos', 'maior'],
  fableTetoPct: ['Teto da semana do Fable', '%', 'maior'],
});

const inteiro = (id, caminho, grupo, rotulo, unidade, min, max, padrao, frouxo) => Object.freeze({
  id, caminho: Object.freeze(caminho), grupo, rotulo, unidade, tipo: 'inteiro', min, max, padrao, frouxo,
});
const booleano = (id, caminho, grupo, rotulo, padrao, frouxo = null) => Object.freeze({
  id, caminho: Object.freeze(caminho), grupo, rotulo, unidade: '', tipo: 'booleano', padrao, frouxo,
});

// opcoes: { valor gravado: nome que a tela mostra }.
const opcao = (item) => Object.freeze({ ...item, unidade: '', tipo: 'opcao', frouxo: null });

export const ITENS = Object.freeze([
  booleano('guarda.ligada', ['guarda', 'ligada'], 'guarda', 'Guarda ligada', PADRAO_GUARDA.ligada, 'desligar'),
  booleano('guarda.interromper', ['guarda', 'interromper'], 'guarda', 'Parar o trabalho por cota', PADRAO_GUARDA.interromper, 'desligar'),
  booleano('guarda.perguntar', ['guarda', 'perguntar'], 'guarda', 'Perguntar em vez de bloquear', PADRAO_GUARDA.perguntar, 'ligar'),
  ...CAMPOS.map(([chave, caminho, rotulo, min, max]) => {
    const [nome, unidade, frouxo] = GUARDA[chave];
    return inteiro(`guarda.${rotulo}`, ['guarda', ...caminho], 'guarda', nome, unidade, min, max, PADRAO_GUARDA[chave], frouxo);
  }),
  inteiro('barra.ctx.amarelo', ['barra', 'ctx', 'amarelo'], 'barra', 'Contexto: amarelo a partir de', '%', 30, 95, 70, 'maior'),
  inteiro('barra.ctx.vermelho', ['barra', 'ctx', 'vermelho'], 'barra', 'Contexto: vermelho a partir de', '%', 40, 99, 85, 'maior'),
  inteiro('barra.cache.amarelo', ['barra', 'cache', 'amarelo'], 'barra', 'Cache: amarelo a partir de', '%', 10, 90, 50, 'menor'),
  inteiro('barra.cache.verde', ['barra', 'cache', 'verde'], 'barra', 'Cache: verde a partir de', '%', 20, 99, 80, 'menor'),
  // v0.7.0 §4.4: as caixas de marcar da barra. Sem a chave no arquivo vale o padrão.
  booleano('barra.mostrar.modelo', ['barra', 'mostrar', 'modelo'], 'barra', 'Barra: mostrar modelo', true),
  booleano('barra.mostrar.projeto', ['barra', 'mostrar', 'projeto'], 'barra', 'Barra: mostrar nome do projeto', true),
  booleano('barra.mostrar.ctx', ['barra', 'mostrar', 'ctx'], 'barra', 'Barra: mostrar contexto', true),
  booleano('barra.mostrar.cache', ['barra', 'mostrar', 'cache'], 'barra', 'Barra: mostrar cache', true),
  booleano('barra.mostrar.sessao', ['barra', 'mostrar', 'sessao'], 'barra', 'Barra: mostrar id da sessão', false),
  booleano('barra.mostrar.versao', ['barra', 'mostrar', 'versao'], 'barra', 'Barra: mostrar versão', false),
  inteiro('alertas.projecao5hMin.0', ['alertas', 'projecao5hMin', 0], 'alertas', 'Projeção de 5 h: primeiro aviso', 'min', 10, 180, 60, 'menor'),
  inteiro('alertas.projecao5hMin.1', ['alertas', 'projecao5hMin', 1], 'alertas', 'Projeção de 5 h: segundo aviso', 'min', 5, 120, 30, 'menor'),
  inteiro('alertas.projecao7dH', ['alertas', 'projecao7dH'], 'alertas', 'Projeção da semana: aviso', 'h', 1, 72, 24, 'menor'),
  // v0.8.0: só ao usuário; o hadouken nunca muda o limite de contexto.
  booleano('alertas.compactacoes', ['alertas', 'compactacoes'], 'alertas', 'Avisar compactações repetidas', true),
  // v0.8.0, fatia 7: os pedidos do usuário de volta ao Claude depois do resumo.
  booleano('alertas.pedidos', ['alertas', 'pedidos'], 'alertas', 'Devolver seus pedidos após cada resumo', true),
  // v0.9.4: a proteção de consumo contada também ao Claude, sem parar nada.
  booleano('alertas.consumoAoClaude', ['alertas', 'consumoAoClaude'], 'alertas', 'Contar ao Claude quando a cota aperta', true),
  // v0.8.0, fatia 9: boas práticas, uma linha por sessão, só ao usuário.
  booleano('alertas.dicas', ['alertas', 'dicas'], 'alertas', 'Mostrar dicas de boas práticas', true),
  // v0.9.3: resumo.json para outro programa desta máquina (resumo-local.js).
  booleano('alertas.resumoLocal', ['alertas', 'resumoLocal'], 'alertas', 'Gravar resumo do consumo para outro programa', false),
  // v0.9.0: práticas herdadas, cards, catraca e modelo dos agentes. Tudo é
  // recomendação: desligar nunca conta como afrouxar.
  booleano('qualidade.praticas', ['qualidade', 'praticas'], 'qualidade', 'Práticas de engenharia herdadas', true),
  booleano('qualidade.cards', ['qualidade', 'cards'], 'qualidade', 'Cards que explicam a prática usada', true),
  booleano('qualidade.cardsCurtos', ['qualidade', 'cardsCurtos'], 'qualidade', 'Cards de uma linha só', false),
  booleano('qualidade.catraca', ['qualidade', 'catraca'], 'qualidade', 'Avisar quando o código piora', true),
  booleano('qualidade.modelos', ['qualidade', 'modelos'], 'qualidade', 'Avisar agente em modelo antigo', true),
  // v1.0.0: o idioma da barra e do Hadouken Ensina; 'sistema' segue o do
  // computador. Grupo próprio: a janela da 0.9 não o desenha, e assim não mostra
  // uma lista como se fosse um interruptor.
  opcao({
    id: 'geral.idioma', caminho: ['geral', 'idioma'], grupo: 'geral', rotulo: 'Idioma da barra e do Hadouken Ensina',
    opcoes: Object.freeze({ sistema: 'o do sistema', pt: 'português', en: 'inglês' }), padrao: 'sistema',
  }),
  booleano('painel.avisarVersaoNova', ['painel', 'avisarVersaoNova'], 'painel', 'Avisar versão nova', true),
  booleano('painel.animarLogo', ['painel', 'animarLogo'], 'painel', 'Animar o logo', true),
  booleano('aprendizado.ligado', ['aprendizado', 'ligado'], 'aprendizado', 'Aprendizado ligado', true),
  booleano('roteamento.negarN1', ['roteamento', 'negarN1'], 'roteamento', 'Bloquear modelo forte em busca (N1)', PADRAO_ROTEAMENTO.negarN1, 'desligar'),
  booleano('roteamento.negarN2', ['roteamento', 'negarN2'], 'roteamento', 'Bloquear modelo forte em agente simples (N2)', PADRAO_ROTEAMENTO.negarN2, 'desligar'),
  booleano('roteamento.avisos', ['roteamento', 'avisos'], 'roteamento', 'Roteamento: avisos', PADRAO_ROTEAMENTO.avisos),
  booleano('roteamento.sugerirSessao', ['roteamento', 'sugerirSessao'], 'roteamento', 'Roteamento: sugerir sessão', PADRAO_ROTEAMENTO.sugerirSessao),
  // Spec do roteamento §9: as quatro otimizações (a de /compact saiu na v0.8.0), todas na aba Roteamento.
  ...[
    ['leiturasRepetidas', 'Otimização: arquivo lido várias vezes'],
    ['saidaGrande', 'Otimização: comando com saída enorme'],
    ['mcpOciosos', 'Otimização: servidores MCP parados'],
    ['contextoFixo', 'Otimização: contexto fixo caro'],
  ].map(([chave, rotulo]) => booleano(`roteamento.otimizacoes.${chave}`, ['roteamento', 'otimizacoes', chave], 'roteamento', rotulo, PADRAO_ROTEAMENTO.otimizacoes[chave])),
  // Emenda 3 (§12.2): os interruptores das proteções fixas (guarda/protecoes.js).
  booleano('protecoes.sessaoFilha', ['protecoes', 'sessaoFilha'], 'protecoes', 'Bloquear sessão claude filha', true, 'desligar'),
  booleano('protecoes.arquivos', ['protecoes', 'arquivos'], 'protecoes', 'Proteger os arquivos do hadouken', true, 'desligar'),
  booleano('protecoes.hooks', ['protecoes', 'hooks'], 'protecoes', 'Segurar mudança de hooks', true, 'desligar'),
  booleano('protecoes.agenda', ['protecoes', 'agenda'], 'protecoes', 'Bloquear liberar por tarefa agendada', true, 'desligar'),
  // Spec v0.5.5 §7: saúde do PC e do plugin. Tudo é orientação, nada bloqueia.
  booleano('saude.ligado', ['saude', 'ligado'], 'saude', 'Saúde do PC ligada', true, 'desligar'),
  inteiro('saude.ram.amarelo', ['saude', 'ram', 'amarelo'], 'saude', 'RAM: aviso a partir de', '%', 50, 98, 85, 'maior'),
  inteiro('saude.ram.vermelho', ['saude', 'ram', 'vermelho'], 'saude', 'RAM: modo leve a partir de', '%', 55, 99, 93, 'maior'),
  booleano('saude.liberarProprios', ['saude', 'liberarProprios'], 'saude', 'Encerrar processos órfãos do hadouken', true, 'desligar'),
  inteiro('saude.gpu.max', ['saude', 'gpu', 'max'], 'saude', 'GPU: aviso a partir de', '°C', 60, 105, 85, 'maior'),
  inteiro('saude.cpu.max', ['saude', 'cpu', 'max'], 'saude', 'CPU: aviso a partir de', '°C', 60, 105, 90, 'maior'),
  inteiro('saude.bateria.min', ['saude', 'bateria', 'min'], 'saude', 'Bateria: aviso abaixo de', '%', 5, 50, 15, 'menor'),
  inteiro('saude.disco.minGB', ['saude', 'disco', 'minGB'], 'saude', 'Disco: aviso abaixo de', 'GB', 1, 100, 5, 'menor'),
  booleano('saude.tetoHooks', ['saude', 'tetoHooks', 'ligado'], 'saude', 'Teto de tempo dos hooks', true, 'desligar'),
  inteiro('saude.tetoHooks.ms', ['saude', 'tetoHooks', 'ms'], 'saude', 'Teto de tempo dos hooks', 'ms', 10, 500, 40, 'maior'),
  booleano('saude.compat', ['saude', 'compat'], 'saude', 'Checar compatibilidade', true, 'desligar'),
  booleano('saude.conflitos', ['saude', 'conflitos'], 'saude', 'Checar conflitos com outros plugins', true, 'desligar'),
  booleano('saude.limpeza', ['saude', 'limpeza', 'ligada'], 'saude', 'Limpeza dos dados antigos', true, 'desligar'),
  inteiro('saude.limpeza.mb', ['saude', 'limpeza', 'mb'], 'saude', 'Limpeza: teto dos dados', 'MB', 10, 1000, 50, 'maior'),
  booleano('saude.economia', ['saude', 'economia'], 'saude', 'Relatório de economia', true, 'desligar'),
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
