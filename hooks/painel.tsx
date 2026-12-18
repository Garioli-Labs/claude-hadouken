import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Aba, DadosPainel, ItemPainel, PainelEstado } from '../types'

// Painel do /hadouken:config no terminal (spec v0.7.0 §3.3, §4.1). O módulo só
// desenha, intercepta o command.run e chama src/painel-cli.js; a regra mora no
// JS puro do plugin. Nenhum valor mora só aqui: o que aparece vem do arquivo,
// pelo CLI (T9).

const PAINEL = 'hadouken-config'
const RECUSA_ERRO = 'hadouken: nada mudado. O hadouken não conseguiu conferir a origem deste comando.'
const ORIGENS_SEGUEM = new Set(['composer', 'sdk'])

const inicial: PainelEstado = { aba: 'guarda', foco: null, editando: null, mensagem: null, desfazer: null, armado: null, dados: null }
// Mude a etiqueta quando um campo do estado mudar: ela recusa o que uma versão
// anterior guardou, que sobrevive ao hot reload.
const painel = atom({ plugin: 'hadouken', key: 'painel' } as const, inicial, { shape: 'painel-1' })

// Ordem das abas (R-P2); só aparecem as que têm itens nesta versão do painel.
const ABAS: readonly Aba[] = ['guarda', 'barra', 'alertas', 'protecoes', 'saude', 'painel', 'aprendizado', 'roteamento', 'agentes', 'janela']
// Ligar e desligar o aprendizado baixa um binário (R-P5, Fatia 5): aqui só se lê.
const SO_LEITURA = new Set(['aprendizado.ligado'])

const MSG = {
  gravado: 'gravado',
  gravadoSemRelida: 'gravado; não consegui reler, reabra o painel',
  desfezAperto: 'gravado; desfez o aperto do aprendizado neste item',
  mudou: 'o config.json mudou; valores recarregados',
  naoGravado: 'não gravado',
} as const

type Resposta = { ok: boolean; [campo: string]: unknown }
const FALHA_CLI: Resposta = { ok: false, motivo: 'cli' }

// Um comando do CLI por chamada; sem shell. Rejeição, código ≠ 0 ou saída que
// não é um objeto JSON viram { ok: false, motivo: 'cli' } (T3).
async function cli($: EngineInterface, comando: string, dados: object, timeoutMs = 30_000): Promise<Resposta> {
  try {
    const r = await $.process.run(['node', `${$.plugin.root}/src/painel-cli.js`, comando, JSON.stringify(dados)], { timeoutMs })
    if (r.exitCode !== 0) return FALHA_CLI
    const json: unknown = JSON.parse(r.stdout)
    return json !== null && typeof json === 'object' && !Array.isArray(json) && typeof (json as Resposta).ok === 'boolean' ? (json as Resposta) : FALHA_CLI
  } catch {
    return FALHA_CLI
  }
}

// Relê o arquivo pelo CLI e guarda no estado; false quando o CLI falha.
async function ler($: EngineInterface): Promise<boolean> {
  const r = await cli($, 'ler', {})
  if (!r.ok || !Array.isArray(r.itens)) return false
  const dados = { versao: r.versao, itens: r.itens, avisos: r.avisos } as DadosPainel
  await update($, painel, (p) => ({ ...p, dados }))
  return true
}

const formatar = (i: ItemPainel, v: boolean | number): string => (typeof v === 'boolean' ? (v ? 'ligado' : 'desligado') : `${v}${i.unidade ? ` ${i.unidade}` : ''}`)

// Uma linha de texto por item: rótulo e valor, `(padrão: x)` quando difere,
// faixa nos inteiros, aperto quando o aprendizado segura abaixo do valor
// (R-P2). Texto só de tabela.js, vindo pelo CLI, nunca do arquivo.
function descrever(i: ItemPainel): string {
  const partes = [`${i.rotulo}: ${formatar(i, i.valor)}`]
  if (i.valor !== i.padrao) partes.push(`(padrão: ${formatar(i, i.padrao)})`)
  if (i.tipo === 'inteiro' && i.min !== null && i.max !== null) partes.push(`${i.min}–${i.max}`)
  if (i.aperto !== null && typeof i.valor === 'number' && i.aperto < i.valor) partes.push(`apertado pelo aprendizado: ${formatar(i, i.aperto)}`)
  return partes.join(' ')
}

const dizer = ($: EngineInterface, linha: string, texto: string) => update($, painel, (p) => ({ ...p, mensagem: { linha, texto } }))

// Enter num booleano: grava o valor invertido (R-P3, R-P4).
async function alternar($: EngineInterface, id: string): Promise<void> {
  const { dados } = await read($, painel)
  const item = dados?.itens.find((i) => i.id === id)
  if (!dados || !item || typeof item.valor !== 'boolean') return
  const r = await cli($, 'gravar', { mudancas: { [id]: !item.valor }, versao: dados.versao })
  if (r.ok) {
    if (r.semEfeito === true) return
    if (!(await ler($))) {
      await dizer($, id, MSG.gravadoSemRelida)
      return
    }
    const desfez = Array.isArray(r.afrouxou) && r.afrouxou.includes(id) && item.aperto !== null
    await dizer($, id, desfez ? MSG.desfezAperto : MSG.gravado)
    return
  }
  if (r.motivo === 'invalido') {
    const erros = Array.isArray(r.erros) ? r.erros : []
    const texto = (erros[0] as { texto?: unknown } | undefined)?.texto
    await dizer($, id, typeof texto === 'string' ? texto : MSG.naoGravado)
    return
  }
  // 'mudou', 'erro' e falha do CLI: o valor mostrado volta ao do arquivo (T3, T4).
  await ler($)
  await dizer($, id, r.motivo === 'mudou' ? MSG.mudou : MSG.naoGravado)
}

// Erro inesperado no Enter não vira rejeição solta: avisa e relê o arquivo.
async function pressionar($: EngineInterface, id: string): Promise<void> {
  try {
    await alternar($, id)
  } catch {
    try {
      await ler($)
      await dizer($, id, MSG.naoGravado)
    } catch {
      // sem estado para atualizar: o próximo desenho relê.
    }
  }
}

export const register: Register = (on) => {
  // O módulo recarrega com o painel aberto: redesenha lendo o arquivo (T9).
  on('session.start', async ($, e, next) => {
    if ((await read($, painel)).dados !== null) await ler($)
    return next(e)
  })

  on('command.run', { command: 'hadouken:config' }, async ($, e, next) => {
    if (e.args.trim() !== '' || e.origin?.kind !== 'composer') return next(e)
    if (!(await ler($))) return next(e)
    const aberto = await $.ui.open({ id: PAINEL, title: 'hadouken: configuração' })
    if (!aberto.isPlaced) return next(e)
    return { text: 'hadouken: painel de configuração aberto.', isTextDisplayOnly: true }
  }).catch(($, e, next) => {
    const origem = e.origin?.kind
    return origem === undefined || ORIGENS_SEGUEM.has(origem) ? next(e) : { text: RECUSA_ERRO, isTextDisplayOnly: true }
  })

  on('ui.render', { component: 'Pane', requestId: PAINEL }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const { dados, aba, mensagem } = await read($, painel)
    const itens = dados?.itens ?? []
    const abas = ABAS.filter((nome) => itens.some((i) => i.grupo === nome))
    const atual = abas.includes(aba) ? aba : abas[0]
    return (
      <Box flexDirection="column">
        <Box flexDirection="row" flexWrap="wrap">
          {abas.map((nome) => (
            <Button key={`aba:${nome}`} plain dimColor={nome !== atual} onPress={() => update($, painel, (p) => ({ ...p, aba: nome, mensagem: null }))}>
              {nome === atual ? `[${nome}] ` : `${nome} `}
            </Button>
          ))}
        </Box>
        {(dados?.avisos ?? []).map((aviso) => (
          <Text dimColor>{aviso}</Text>
        ))}
        {itens
          .filter((i) => i.grupo === atual)
          .map((i) => (
            <Box flexDirection="column">
              {i.tipo === 'booleano' && !SO_LEITURA.has(i.id) ? (
                <Button key={`linha:${i.id}`} plain onPress={() => pressionar($, i.id)}>
                  {descrever(i)}
                </Button>
              ) : (
                <Text>{descrever(i)}</Text>
              )}
              {mensagem?.linha === i.id && <Text dimColor>{mensagem.texto}</Text>}
            </Box>
          ))}
      </Box>
    )
  })
}
