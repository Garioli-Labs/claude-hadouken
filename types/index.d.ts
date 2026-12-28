// Contrato do $.state do painel do /hadouken:config (spec v0.7.0 §4.1).
// Dono: plugin 'hadouken', como o `validate` exige.

// As abas da tela (hooks/painel-grade.ts); os grupos do config.json são outros e não mudam.
export type Aba = 'cota' | 'barra' | 'avisos' | 'qualidade' | 'modelos' | 'protecao' | 'saude'

export type ValorItem = boolean | number | string

export type ItemPainel = {
  id: string
  grupo: string
  rotulo: string
  unidade: string | null
  tipo: 'booleano' | 'inteiro' | 'opcao'
  min: number | null
  max: number | null
  // Só no tipo 'opcao': valor gravado → nome que a tela mostra.
  opcoes?: Record<string, string> | null
  padrao: ValorItem
  valor: ValorItem
  aperto: number | null
}

// Um agente da paleta efetiva (src/painel-cli.js, `ler`): o que vale hoje, o
// padrão da paleta e a subida aprovada (família) ou null.
export type AgentePainel = {
  nome: string
  model: string
  effort: string
  ativo: boolean
  padrao: { model: string; effort: string }
  subida: string | null
  // A chave de roteamento.subir que guarda a subida (`hadouken:<nome>` do aprendizado ou o nome curto).
  subidaChave?: string | null
}

export type SubidaPainel = { agente: string; familia: string }

export type DadosPainel = {
  versao: string
  itens: ItemPainel[]
  avisos: string[]
  agentes: AgentePainel[]
  subidas: SubidaPainel[]
  // null: o CLI não devolveu o campo (a aba ou o botão some).
  janela: { texto: string | null; aviso: string | null } | null
  aprendizado: { ligado: boolean } | null
  modo: { leve: boolean; ateMs: number | null } | null
  // A linha do aviso de config afrouxada que a abertura do painel consumiu; null quando não havia.
  afrouxadas: string | null
}

// O token que gravar/padrao devolvem e desfazer devolve ao CLI (D9: só itens).
export type TokenDesfazer = { antes: Record<string, ValorItem | null>; versaoDepois: string; ate: number }

export type PainelEstado = {
  aba: Aba
  // key do elemento com o cursor, como o motor o anuncia em ui.focus.
  foco: string | null
  // O que está digitado na busca; '' mostra a aba.
  busca: string
  // Muda a key do campo de busca: é o que o esvazia (o motor guarda o que a pessoa digitou).
  buscaVez: number
  // id do inteiro com o campo aberto, 'janela' ou 'agente:<nome>'.
  editando: string | null
  mensagem: { linha: string; texto: string } | null
  desfazer: TokenDesfazer | null
  // 'aprendizado:ligar' ou 'aprendizado:desligar' depois do primeiro Enter,
  // até o segundo ou outro clique.
  armado: string | null
  // O CLI do aprendizado está rodando: o botão ignora o Enter.
  executando: boolean
  dados: DadosPainel | null
}

declare module 'claude-code' {
  interface PluginState {
    hadouken: { painel: Shaped<PainelEstado> }
  }
}
