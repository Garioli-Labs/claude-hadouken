import type { Aba, AgentePainel, ItemPainel, PainelEstado, SubidaPainel } from '../types'

// A organização do painel do /hadouken:config: que aba e seção cada ajuste
// ocupa, e em que ordem as linhas aparecem. O desenho e as setas do teclado
// leem a mesma lista, para o cursor nunca parar numa linha que não está na tela.
// Os grupos do config.json não mudam; isto é só como a tela os agrupa.

export const ABAS: readonly { id: Aba; nome: string }[] = [
  { id: 'cota', nome: 'Cota' },
  { id: 'barra', nome: 'Barra' },
  { id: 'avisos', nome: 'Avisos' },
  { id: 'qualidade', nome: 'Qualidade' },
  { id: 'modelos', nome: 'Modelos' },
  { id: 'protecao', nome: 'Proteção' },
  { id: 'saude', nome: 'Saúde' },
]

// `prefixos`: ids que a seção recebe; vence o prefixo mais longo, e a ordem da
// lista é a da tela. `tira`: começo do rótulo que o título da seção já diz.
type Secao = { aba: Aba; titulo: string; prefixos: readonly string[]; tira?: string }
const SECOES: readonly Secao[] = [
  { aba: 'cota', titulo: 'Guarda', prefixos: ['guarda.ligada', 'guarda.interromper', 'guarda.perguntar'] },
  { aba: 'cota', titulo: 'Janela de 5 h', prefixos: ['guarda.teto5h', 'guarda.horizonte5hMin', 'guarda.margemReset5hMin'] },
  { aba: 'cota', titulo: 'Semana', prefixos: ['guarda.teto7d', 'guarda.horizonte7dH'] },
  { aba: 'cota', titulo: 'Fable', prefixos: ['guarda.fable.', 'guarda.fableDespachos.'] },
  { aba: 'cota', titulo: 'Liberação e outros', prefixos: ['guarda.'] },
  { aba: 'barra', titulo: 'Idioma', prefixos: ['geral.idioma'] },
  { aba: 'barra', titulo: 'Mostrar na barra', prefixos: ['barra.'], tira: 'Barra: mostrar ' },
  { aba: 'barra', titulo: 'Cores', prefixos: ['barra.ctx.', 'barra.cache.'] },
  { aba: 'barra', titulo: 'Painel do VS Code', prefixos: ['painel.'] },
  { aba: 'avisos', titulo: 'Quando a cota aperta', prefixos: ['alertas.projecao', 'alertas.consumoAoClaude'] },
  { aba: 'avisos', titulo: 'Durante a conversa', prefixos: ['alertas.'] },
  { aba: 'qualidade', titulo: 'Código', prefixos: ['qualidade.'] },
  { aba: 'qualidade', titulo: 'Aprendizado', prefixos: ['aprendizado.'] },
  { aba: 'modelos', titulo: 'Agentes', prefixos: [] },
  { aba: 'modelos', titulo: 'Subidas aprovadas', prefixos: [] },
  { aba: 'modelos', titulo: 'Roteamento', prefixos: ['roteamento.'], tira: 'Roteamento: ' },
  { aba: 'modelos', titulo: 'Otimizações', prefixos: ['roteamento.otimizacoes.'], tira: 'Otimização: ' },
  { aba: 'protecao', titulo: 'Proteções', prefixos: ['protecoes.'] },
  { aba: 'saude', titulo: 'Este PC', prefixos: ['saude.'] },
  { aba: 'saude', titulo: 'Hadouken', prefixos: ['saude.tetoHooks', 'saude.compat', 'saude.conflitos', 'saude.limpeza', 'saude.economia'] },
  // Grupo que esta tela ainda não conhece: aparece aqui, em vez de sumir.
  { aba: 'saude', titulo: 'Outros', prefixos: [''] },
]
const secao = (titulo: string) => SECOES.findIndex((s) => s.titulo === titulo)
const GUARDA_SEMANA = secao('Semana')
const AGENTES = secao('Agentes')
const SUBIDAS = secao('Subidas aprovadas')
const ESTE_PC = secao('Este PC')

function secaoDe(id: string): number {
  let achada = SECOES.length - 1
  let tamanho = 0
  SECOES.forEach((s, n) => {
    for (const p of s.prefixos) {
      if (p.length > tamanho && id.startsWith(p)) {
        achada = n
        tamanho = p.length
      }
    }
  })
  return achada
}

// Uma linha da lista. `key` é o endereço do botão dela.
export type Linha = { key: string; aba: Aba; secao: string; nome: string } & (
  | { tipo: 'item'; item: ItemPainel }
  | { tipo: 'agente'; agente: AgentePainel }
  | { tipo: 'subida'; subida: SubidaPainel }
  | { tipo: 'janela' }
  | { tipo: 'modo' }
)

const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// Todas as linhas, na ordem da tela.
export function todasAsLinhas(p: PainelEstado): Linha[] {
  const { dados } = p
  if (dados === null) return []
  const por: Linha[][] = SECOES.map(() => [])
  const colocar = (n: number, linha: { key: string; nome: string } & Record<string, unknown>) => {
    const s = SECOES[n]!
    por[n]!.push({ ...linha, aba: s.aba, secao: s.titulo } as unknown as Linha)
  }
  if (dados.modo !== null) colocar(ESTE_PC, { key: 'modo-leve', tipo: 'modo', nome: 'Modo leve' })
  for (const item of dados.itens) {
    const n = secaoDe(item.id)
    const tira = SECOES[n]!.tira
    const nome = tira !== undefined && item.rotulo.startsWith(tira) ? maiuscula(item.rotulo.slice(tira.length)) : item.rotulo
    colocar(n, { key: `linha:${item.id}`, tipo: 'item', nome, item })
  }
  if (dados.janela !== null) colocar(GUARDA_SEMANA, { key: 'linha:janela', tipo: 'janela', nome: 'Horário de trabalho' })
  for (const agente of dados.agentes) colocar(AGENTES, { key: `agente:${agente.nome}`, tipo: 'agente', nome: agente.nome, agente })
  for (const subida of dados.subidas) colocar(SUBIDAS, { key: `subida-remover:${subida.agente}`, tipo: 'subida', nome: subida.agente, subida })
  return por.flat()
}

// As abas que têm conteúdo nesta leitura, e a que vale quando a guardada sumiu.
export function abasDe(linhas: readonly Linha[]): { id: Aba; nome: string }[] {
  return ABAS.filter((a) => linhas.some((l) => l.aba === a.id))
}
export function abaAtual(p: PainelEstado, linhas: readonly Linha[]): Aba | undefined {
  const abas = abasDe(linhas)
  return abas.some((a) => a.id === p.aba) ? p.aba : abas[0]?.id
}

// Por que outras palavras uma linha se acha: o id do comando digitado e o que ela abre.
const outrosNomes = (l: Linha): string => (l.tipo === 'item' ? `${l.item.rotulo} ${l.item.id}` : l.tipo === 'janela' ? 'janela' : l.tipo === 'agente' ? 'modelo effort' : '')

// O que a lista mostra agora: a aba, ou o resultado da busca em todas elas.
// Todas as palavras digitadas têm de aparecer, em qualquer ordem e sem acento.
export function linhasVisiveis(p: PainelEstado): Linha[] {
  const linhas = todasAsLinhas(p)
  const palavras = semAcento(p.busca).split(/\s+/).filter(Boolean)
  if (palavras.length === 0) {
    const aba = abaAtual(p, linhas)
    return linhas.filter((l) => l.aba === aba)
  }
  return linhas.filter((l) => {
    const aba = ABAS.find((a) => a.id === l.aba)!.nome
    const alvo = semAcento([aba, l.secao, l.nome, outrosNomes(l)].join(' '))
    return palavras.every((x) => alvo.includes(x))
  })
}

export const APRENDIZADO = 'aprendizado.ligado'
// Quantos ajustes o "Voltar tudo ao padrão" mudaria; o aprendizado não entra nele.
export const mudadosDe = (p: PainelEstado) => (p.dados?.itens ?? []).filter((i) => i.id !== APRENDIZADO && i.valor !== i.padrao).length
export const keyDaBusca = (p: PainelEstado) => `busca:${p.buscaVez}`
// A linha dona do elemento em foco: o campo aberto e as escolhas contam como ela.
export const donoDo = (foco: string) => (foco === 'janela' ? 'linha:janela' : foco.replace(/^campo:|^padrao:/, 'linha:').replace(/^agente-(modelo|effort):/, 'agente:').replace(/^subida-confirmar:/, 'subida-remover:'))
const ehEscolha = (foco: string) => /^agente-(modelo|effort):/.test(foco)
// Campo de texto ou escolha: ←→ e / são deles.
const ehCampo = (foco: string) => foco.startsWith('campo:') || foco === 'janela' || ehEscolha(foco)

// A quem o painel entrega o Enter por conta própria. O clique do motor vale para o
// desenho em que a tecla caiu e se perde quando a lista se redesenha logo depois; e com
// o cursor a caminho cairia na linha antiga. Null: o Enter é do motor (campo, busca, escolha).
export function alvoDoEnter(foco: string | null, ida: Ida | null): string | null {
  if (ida !== null) return ida.foco
  return foco !== null && /^(linha|agente|subida-remover):|^(modo-leve|desfazer|padrao-tudo)$/.test(foco) ? foco : null
}

// Trocar de aba, por clique ou por seta: fecha o que estava aberto, limpa a busca
// e desarma o aprendizado, porque o aviso que explicava o segundo Enter sai da tela.
export const naAba = (p: PainelEstado, aba: Aba): PainelEstado => ({ ...p, aba, editando: null, mensagem: null, armado: null, busca: '', buscaVez: p.busca === '' ? p.buscaVez : p.buscaVez + 1 })

// O caminho que o cursor ainda está fazendo: o elemento para onde vai e, se for o caso, a aba.
// `tecla`: começou por uma seta, que o motor pode repetir por conta própria se a resposta demorar.
export type Ida = { foco: string; aba?: Aba; tecla?: true }
// O estado como fica quando a ida terminar: é dele que a tecla seguinte parte.
export const depoisDe = (p: PainelEstado, ida: Ida | null): PainelEstado =>
  ida === null ? p : { ...(ida.aba === undefined ? p : naAba(p, ida.aba)), foco: ida.foco }

// O que uma tecla faz com o cursor em `p.foco`: trocar de aba, levar o cursor a
// um elemento (`topo`: mostrar o começo da lista) ou nada (null, a tecla segue).
export type Passo = { aba: Aba; voltaABusca: boolean } | { foco: string; topo: boolean } | null
export function passoDaTecla(p: PainelEstado, key: string): Passo {
  const foco = p.foco ?? ''
  const naBusca = foco.startsWith('busca:')
  if (key === 'left' || key === 'right') {
    if (ehCampo(foco) || (naBusca && p.busca !== '')) return null
    const linhas = todasAsLinhas(p)
    const abas = abasDe(linhas)
    const n = abas.findIndex((a) => a.id === abaAtual(p, linhas))
    if (n < 0) return null
    return { aba: abas[(n + (key === 'right' ? 1 : abas.length - 1)) % abas.length]!.id, voltaABusca: !naBusca }
  }
  if (key === '/') return ehCampo(foco) || naBusca ? null : { foco: keyDaBusca(p), topo: true }
  if (ehEscolha(foco)) return null
  const keys = [keyDaBusca(p), ...linhasVisiveis(p).map((l) => l.key), ...(p.desfazer !== null ? ['desfazer'] : []), ...(mudadosDe(p) > 0 ? ['padrao-tudo'] : [])]
  const n = keys.indexOf(donoDo(foco))
  const alvo = n < 0 ? 0 : Math.min(keys.length - 1, Math.max(0, n + (key === 'down' ? 1 : -1)))
  return { foco: keys[alvo]!, topo: alvo <= 1 }
}
