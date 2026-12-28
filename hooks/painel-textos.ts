// Os textos da janela do /hadouken:config nas duas línguas. O módulo roda no
// motor do Claude Code e não importa o JS do plugin: o idioma chega na resposta
// `ler` (src/painel-cli.js), e os rótulos dos ajustes já vêm traduzidos de lá.
// Os nomes das abas e das seções ficam em painel-grade.ts, cada um com o par.

export type Idioma = 'pt' | 'en'

const pt = {
  recusaErro: 'hadouken: nada mudado. O hadouken não conseguiu conferir a origem deste comando.',
  recusaOrigem: 'hadouken: nada mudado. Este comando só vale digitado por você numa sessão (terminal, Desktop ou VS Code).',
  recusaRemoto: 'hadouken: nada mudado. Pelo Controle Remoto este comando não vale.',
  titulo: 'hadouken: configuração',
  aberto: 'painel de configuração aberto.',

  gravado: 'gravado',
  gravadoSemRelida: 'gravado; não consegui reler, reabra o painel',
  desfezAperto: 'gravado; desfez o aperto do aprendizado neste item',
  mudou: 'o config.json mudou; valores recarregados',
  naoGravado: 'não gravado',
  // Mesmo texto de RECUSADO_SUPERFICIE em src/config/mensagens.js.
  superficie: 'hadouken: nada mudado. Afrouxar só vale no terminal, no Desktop ou no VS Code; daqui só dá para apertar.',
  desfeito: 'desfeito',
  desfazerVenceu: 'desfazer não vale mais: o config.json mudou ou passaram 15 min',
  janelaInvalida: 'janela inválida: use dias e horas, como seg-sex 9-21, ou off',
  armaLigar: 'baixa o coletor e grava no settings.json — Enter de novo confirma',
  armaDesligar: 'tira o coletor do settings.json — Enter de novo confirma',
  ligando: 'ligando o aprendizado; o download pode levar alguns minutos',
  desligando: 'desligando o aprendizado',
  ligou: 'aprendizado ligado',
  desligou: 'aprendizado desligado',
  naoLigou: 'não ligou o aprendizado; segue desligado',
  naoDesligou: 'não desligou o aprendizado; segue ligado',
  aguarde: 'aguarde: o aprendizado está mudando',
  // Motivos do CLI que o painel explica; texto fixo, nunca o que vem de fora.
  motivos: {
    download: 'o download do coletor falhou',
    ocupado: 'outra operação do aprendizado está em andamento; tente de novo',
    registro: 'o registro do aprendizado não saiu da pasta de dados',
  } as Readonly<Record<string, string>>,

  ligado: 'ligado',
  desligado: 'desligado',
  entreParenteses: (valor: string) => `(padrão: ${valor})`,
  padrao: (valor: string) => `padrão ${valor}`,
  aperto: (valor: string) => `apertado pelo aprendizado: ${valor}`,
  segura: (valor: string) => `aprendizado segura em ${valor}`,
  subida: (familia: string) => `subida: ${familia}`,
  faixa: (min: number, max: number) => `informe um número inteiro de ${min} a ${max}`,
  inteiro: 'informe um número inteiro',
  gravadoAntes: (antes: string) => `gravado (antes: ${antes})`,
  subidaRemovida: (agente: string, familia: string) => `subida de ${agente} removida (antes: ${familia})`,
  modoDesligado: 'modo leve desligado',
  modoLigado: 'modo leve ligado',
  modoLigadoAte: (hora: string) => `modo leve ligado até ${hora}`,
  ate: (hora: string) => ` até ${hora}`,
  linhaModo: (valor: string) => `Modo leve: ${valor}`,
  semJanela: 'sem janela',
  corridas: '168 h corridas',
  semJanelaCorridas: 'sem janela (168 h corridas)',
  linhaJanela: (janela: string) => `Janela: ${janela}`,

  detalheFaixa: (min: number, max: string) => `de ${min} a ${max}`,
  detalheAgente: (model: string, effort: string) => `Enter abre modelo e effort (Tab passa de um ao outro) · padrão ${model} · ${effort}`,
  detalheSubida: 'modelo mais forte que o aprendizado aprovou · Enter abre a opção de remover',
  detalheJanela: 'dias e horas em que você trabalha: o ritmo da semana conta só elas',
  detalheModo: 'reduz o trabalho do hadouken neste PC por um tempo',

  novoValor: 'novo valor',
  gravar: 'gravar',
  voltar: (valor: string) => `voltar ao padrão (${valor})`,
  horario: 'horário',
  exemploHorario: 'seg-sex 9-21, ou off',
  remover: (nome: string) => `remover: ${nome} volta ao modelo da lista de agentes`,
  modelo: 'modelo',
  opcaoPadrao: 'padrão',
  buscar: 'Buscar um ajuste…',
  irAoPrimeiro: 'ir ao primeiro',
  nenhum: 'Nenhum ajuste com esse nome.',
  desfazerUltima: 'Desfazer última',
  voltarUm: (n: number) => `Voltar tudo ao padrão (${n} mudado)`,
  voltarVarios: (n: number) => `Voltar tudo ao padrão (${n} mudados)`,
  ajuda: '↑↓ mover · ←→ aba · Enter mudar · Tab próximo campo · / buscar · Esc fechar',

  // Nomes de linha e palavras da busca (painel-grade.ts).
  modoLeve: 'Modo leve',
  horarioDeTrabalho: 'Horário de trabalho',
  buscaJanela: 'janela',
  buscaAgente: 'modelo effort',
}

export type Textos = typeof pt

// Nos dias valem as duas línguas (src/janela.js); `off` e os nomes de comando são iguais nas duas.
const en: Textos = {
  recusaErro: "hadouken: nothing changed. Hadouken couldn't check where this command came from.",
  recusaOrigem: 'hadouken: nothing changed. This command only works when you type it in a session (terminal, Desktop or VS Code).',
  recusaRemoto: 'hadouken: nothing changed. This command does not work over Remote Control.',
  titulo: 'hadouken: settings',
  aberto: 'settings panel open.',

  gravado: 'saved',
  gravadoSemRelida: "saved; couldn't reload, reopen the panel",
  desfezAperto: 'saved; undid the learning tightening on this item',
  mudou: 'config.json changed; values reloaded',
  naoGravado: 'not saved',
  superficie: 'hadouken: nothing changed. Loosening only works in the terminal, Desktop or VS Code; from here you can only tighten.',
  desfeito: 'undone',
  desfazerVenceu: 'undo is no longer available: config.json changed or 15 min passed',
  janelaInvalida: 'invalid work hours: use days and times, like mon-fri 9-21, or off',
  armaLigar: 'downloads the collector and writes to settings.json — press Enter again to confirm',
  armaDesligar: 'removes the collector from settings.json — press Enter again to confirm',
  ligando: 'turning learning on; the download may take a few minutes',
  desligando: 'turning learning off',
  ligou: 'learning on',
  desligou: 'learning off',
  naoLigou: "couldn't turn learning on; it stays off",
  naoDesligou: "couldn't turn learning off; it stays on",
  aguarde: 'please wait: learning is changing',
  motivos: {
    download: 'the collector download failed',
    ocupado: 'another learning operation is in progress; try again',
    registro: "the learning record wasn't removed from the data folder",
  },

  ligado: 'on',
  desligado: 'off',
  entreParenteses: (valor) => `(default: ${valor})`,
  padrao: (valor) => `default ${valor}`,
  aperto: (valor) => `tightened by learning: ${valor}`,
  segura: (valor) => `learning holds at ${valor}`,
  subida: (familia) => `upgrade: ${familia}`,
  faixa: (min, max) => `enter a whole number from ${min} to ${max}`,
  inteiro: 'enter a whole number',
  gravadoAntes: (antes) => `saved (was: ${antes})`,
  subidaRemovida: (agente, familia) => `removed the ${agente} upgrade (was: ${familia})`,
  modoDesligado: 'light mode off',
  modoLigado: 'light mode on',
  modoLigadoAte: (hora) => `light mode on until ${hora}`,
  ate: (hora) => ` until ${hora}`,
  linhaModo: (valor) => `Light mode: ${valor}`,
  semJanela: 'none',
  corridas: 'all 168 h',
  semJanelaCorridas: 'none (all 168 h)',
  linhaJanela: (janela) => `Work hours: ${janela}`,

  detalheFaixa: (min, max) => `${min} to ${max}`,
  detalheAgente: (model, effort) => `Enter opens model and effort (Tab moves between them) · default ${model} · ${effort}`,
  detalheSubida: 'stronger model approved by learning · Enter shows the remove option',
  detalheJanela: 'the days and times you work: the weekly pace counts only those',
  detalheModo: 'cuts back hadouken work on this PC for a while',

  novoValor: 'new value',
  gravar: 'save',
  voltar: (valor) => `reset to default (${valor})`,
  horario: 'hours',
  exemploHorario: 'mon-fri 9-21, or off',
  remover: (nome) => `remove: ${nome} goes back to the model in the agent list`,
  modelo: 'model',
  opcaoPadrao: 'default',
  buscar: 'Search settings…',
  irAoPrimeiro: 'go to first',
  nenhum: 'No setting with that name.',
  desfazerUltima: 'Undo last',
  voltarUm: (n) => `Reset everything to default (${n} changed)`,
  voltarVarios: (n) => `Reset everything to default (${n} changed)`,
  ajuda: '↑↓ move · ←→ tab · Enter change · Tab next field · / search · Esc close',

  modoLeve: 'Light mode',
  horarioDeTrabalho: 'Work hours',
  buscaJanela: 'janela work hours',
  buscaAgente: 'model effort',
}

export const TEXTOS: Readonly<Record<Idioma, Textos>> = { pt, en }

// `dados` é o que o `ler` guardou; sem o campo (CLI ainda não lido), português.
export const idiomaDe = (dados: unknown): Idioma => ((dados as { idioma?: unknown } | null | undefined)?.idioma === 'en' ? 'en' : 'pt')
export const textosDe = (dados: unknown): Textos => TEXTOS[idiomaDe(dados)]
