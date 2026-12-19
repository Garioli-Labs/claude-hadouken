// Contrato do $.state do painel do /hadouken:config (spec v0.7.0 §4.1).
// Dono: plugin 'hadouken', como o `validate` exige.

export type Aba = 'guarda' | 'barra' | 'alertas' | 'protecoes' | 'saude' | 'painel' | 'aprendizado' | 'roteamento' | 'agentes' | 'janela'

export type ItemPainel = {
  id: string
  grupo: string
  rotulo: string
  unidade: string | null
  tipo: 'booleano' | 'inteiro'
  min: number | null
  max: number | null
  padrao: boolean | number
  valor: boolean | number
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
export type TokenDesfazer = { antes: Record<string, boolean | number | null>; versaoDepois: string; ate: number }

export type PainelEstado = {
  aba: Aba
  foco: string | null
  // id do inteiro com o campo aberto.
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
