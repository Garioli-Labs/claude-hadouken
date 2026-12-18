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

export type DadosPainel = { versao: string; itens: ItemPainel[]; avisos: string[] }

export type PainelEstado = {
  aba: Aba
  foco: string | null
  editando: string | null
  mensagem: { linha: string; texto: string } | null
  desfazer: object | null
  armado: string | null
  dados: DadosPainel | null
}

declare module 'claude-code' {
  interface PluginState {
    hadouken: { painel: Shaped<PainelEstado> }
  }
}
