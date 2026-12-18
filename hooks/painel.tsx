import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Aba, AgentePainel, DadosPainel, ItemPainel, PainelEstado, SubidaPainel, TokenDesfazer } from '../types'

// Painel do /hadouken:config no terminal (spec v0.7.0 §3.3, §4.1). O módulo só
// desenha, intercepta o command.run e chama src/painel-cli.js; a regra mora no
// JS puro do plugin. Nenhum valor mora só aqui: o que aparece vem do arquivo,
// pelo CLI (T9). O token de desfazer é a exceção declarada: o CLI o confere
// (prazo e versão) e recusa o que venceu (RF4).

const PAINEL = 'hadouken-config'
const RECUSA_ERRO = 'hadouken: nada mudado. O hadouken não conseguiu conferir a origem deste comando.'
const RECUSA_ORIGEM = 'hadouken: nada mudado. Este comando só vale digitado por você numa sessão (terminal, Desktop ou VS Code).'
const RECUSA_REMOTO = 'hadouken: nada mudado. Pelo Controle Remoto este comando não vale.'
// A recusa de -p e SDK de cada comando: os mesmos textos dos hooks (src/config/mensagens.js,
// src/aprendizado/mensagens.js, src/guarda/mensagens.js); o módulo não importa o JS do plugin.
const RECUSA_SDK = {
  config: 'hadouken: nada mudado. /hadouken:config só vale digitado numa sessão normal, não em -p nem no SDK.',
  limites: 'hadouken: nada mudado. /hadouken:limites só vale digitado numa sessão normal, não em -p nem no SDK.',
  aprender: 'hadouken: o aprendizado só aceita comandos digitados pelo usuário numa sessão interativa. Nada foi mudado.',
  liberar: 'hadouken: nada liberado. A liberação só vale digitada pelo usuário numa sessão interativa.',
} as const
// Mesmo texto de RECUSADO_SUPERFICIE em src/config/mensagens.js (o módulo não importa o JS do plugin).
const RECUSADO_SUPERFICIE = 'hadouken: nada mudado. Afrouxar só vale no terminal, no Desktop ou no VS Code; daqui só dá para apertar.'

// R-C7: o que fazer de cada origem do comando (lista fechada, D1). Origem
// ausente e composer seguem o núcleo; sdk é `claude -p` ou o Agent SDK, que o
// motor carimba e o ambiente não forja (o entrypoint que o hook lê, o filho
// herda): recusa com o texto de -p/SDK do comando; bridge e unclassified são o
// Controle Remoto (superfície mobile: só se aperta); as outras 11 kinds dos
// tipos e qualquer kind desconhecido recusam.
type Classe = 'segue' | 'sdk' | 'remoto' | 'recusa'
function classe(origin: { kind?: unknown } | null | undefined): Classe {
  try {
    if (origin === undefined || origin === null) return 'segue'
    const kind = origin.kind
    if (kind === 'composer') return 'segue'
    if (kind === 'sdk') return 'sdk'
    if (kind === 'bridge' || kind === 'unclassified') return 'remoto'
    return 'recusa'
  } catch {
    // origem que nem o kind entrega: não se sabe de quem veio.
    return 'recusa'
  }
}
const SUPERFICIE_REMOTO = 'mobile'
// R-P7: afrouxar só vale com a superfície do desenho (`ui.render`) E a do evento
// (`ui.press`, `ui.input`, `ui.select`) em terminal, desktop ou vscode. O CLI recebe uma só:
// a do desenho se ela já está fora; senão a do evento (ausente ou que não é texto: desconhecida).
const SUPERFICIES_AFROUXAR = ['terminal', 'desktop', 'vscode']
const superficieDo = (desenho: string, evento: unknown): string => {
  if (!SUPERFICIES_AFROUXAR.includes(desenho)) return desenho
  return typeof evento === 'string' && evento !== '' ? evento : 'desconhecida'
}

const inicial: PainelEstado = { aba: 'guarda', foco: null, editando: null, mensagem: null, desfazer: null, armado: null, executando: false, dados: null }
// Mude a etiqueta quando um campo do estado mudar: ela recusa o que uma versão
// anterior guardou, que sobrevive ao hot reload.
const painel = atom({ plugin: 'hadouken', key: 'painel' } as const, inicial, { shape: 'painel-4' })

// Ordem das abas (R-P2); só aparecem as que têm conteúdo nesta leitura.
const ABAS = ['guarda', 'barra', 'alertas', 'protecoes', 'saude', 'painel', 'aprendizado', 'roteamento', 'agentes', 'janela'] as const
const APRENDIZADO = 'aprendizado.ligado'
const PRAZO_APRENDIZADO_MS = 600_000
const MODELOS = ['padrao', 'haiku', 'sonnet', 'opus', 'fable', 'off'] as const
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const

const MSG = {
  gravado: 'gravado',
  gravadoSemRelida: 'gravado; não consegui reler, reabra o painel',
  desfezAperto: 'gravado; desfez o aperto do aprendizado neste item',
  mudou: 'o config.json mudou; valores recarregados',
  naoGravado: 'não gravado',
  superficie: RECUSADO_SUPERFICIE,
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
} as const

// Motivos do CLI que o painel explica; texto fixo, nunca o que vem de fora.
const MOTIVOS_APRENDIZADO: Readonly<Record<string, string>> = {
  download: 'o download do coletor falhou',
  ocupado: 'outra operação do aprendizado está em andamento; tente de novo',
  registro: 'o registro do aprendizado não saiu da pasta de dados',
}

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

// Painel que não abriu: o núcleo responde no lugar dele, e o aviso já consumido
// vai antes do texto dele.
const comLinha = <T,>(linha: string | null, resposta: T): T => {
  const r = resposta as { text?: unknown } | null
  return linha !== null && r !== null && typeof r === 'object' && typeof r.text === 'string' ? ({ ...r, text: `${linha}\n${r.text}` } as T) : resposta
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const lista = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

// Relê o arquivo pelo CLI e guarda no estado; null quando o CLI falha. Com
// `visto`, o CLI também consome o aviso de config afrouxada e devolve a linha;
// só a abertura do painel (caminho de pessoa) pede isso. A linha fica no estado
// e as releituras (sem `visto`) a mantêm.
async function lerPainel($: EngineInterface, visto: boolean): Promise<{ linha: string | null } | null> {
  const r = await cli($, 'ler', visto ? { visto: true } : {})
  if (!r.ok || !Array.isArray(r.itens)) return null
  const linha = typeof r.afrouxadas === 'string' && r.afrouxadas !== '' ? r.afrouxadas : null
  const modo = ehObjeto(r.modo) ? { leve: r.modo.leve === true, ateMs: typeof r.modo.ateMs === 'number' ? r.modo.ateMs : null } : null
  const dados: DadosPainel = {
    versao: r.versao as string,
    itens: r.itens as ItemPainel[],
    avisos: lista<string>(r.avisos),
    agentes: lista<AgentePainel>(r.agentes),
    subidas: lista<SubidaPainel>(r.subidas),
    janela: ehObjeto(r.janela) ? { texto: typeof r.janela.texto === 'string' ? r.janela.texto : null, aviso: typeof r.janela.aviso === 'string' ? r.janela.aviso : null } : null,
    aprendizado: ehObjeto(r.aprendizado) ? { ligado: r.aprendizado.ligado === true } : null,
    modo,
    afrouxadas: null,
  }
  await update($, painel, (p) => ({ ...p, dados: { ...dados, afrouxadas: visto ? linha : (p.dados?.afrouxadas ?? null) } }))
  return { linha }
}

async function ler($: EngineInterface): Promise<boolean> {
  return (await lerPainel($, false)) !== null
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

function descreverAgente(a: AgentePainel): string {
  const partes = [`${a.nome}: ${a.model} ${a.effort}`]
  if (!a.ativo) partes.push('desligado')
  if (a.model !== a.padrao.model || a.effort !== a.padrao.effort) partes.push(`(padrão: ${a.padrao.model} ${a.padrao.effort})`)
  if (a.subida !== null) partes.push(`subida: ${a.subida}`)
  return partes.join(' ')
}

const doisDigitos = (n: number) => String(n).padStart(2, '0')
const horaDe = (ms: number) => `${doisDigitos(new Date(ms).getHours())}:${doisDigitos(new Date(ms).getMinutes())}`
const faixaDe = (i: ItemPainel) => (i.min !== null && i.max !== null ? `informe um número inteiro de ${i.min} a ${i.max}` : 'informe um número inteiro')

const dizer = ($: EngineInterface, linha: string, texto: string) => update($, painel, (p) => ({ ...p, mensagem: { linha, texto } }))
const ehToken = (v: unknown): v is TokenDesfazer => ehObjeto(v) && ehObjeto(v.antes) && typeof v.versaoDepois === 'string' && typeof v.ate === 'number'
const primeiroErro = (r: Resposta): string | null => {
  const texto = (lista<{ texto?: unknown }>(r.erros)[0] ?? {}).texto
  return typeof texto === 'string' ? texto : null
}

type Opcoes = { texto?: (r: Resposta) => string; invalido?: string; token?: boolean }

// O desfecho de uma gravação: ok relê, fecha o campo, guarda o token (só
// gravar e padrao, D9) e diz o texto; recusa mostra o motivo; 'mudou', 'erro' e
// falha do CLI devolvem o valor mostrado ao do arquivo (T3, T4). Sem efeito:
// nada é dito nem relido (R-P4).
async function aplicar($: EngineInterface, linha: string, r: Resposta, opcoes: Opcoes = {}): Promise<void> {
  if (r.ok) {
    if (r.semEfeito === true) {
      await update($, painel, (p) => ({ ...p, editando: null }))
      return
    }
    const lido = await ler($)
    const token = opcoes.token === true && ehToken(r.desfazer) ? r.desfazer : null
    const texto = lido ? (opcoes.texto ? opcoes.texto(r) : MSG.gravado) : MSG.gravadoSemRelida
    // Só itens têm token (D9): gravar agente, janela ou subida invalida o que
    // havia, porque o config.json mudou e o CLI recusaria o token velho.
    await update($, painel, (p) => ({ ...p, editando: null, desfazer: opcoes.token === true ? token : null, mensagem: { linha, texto } }))
    return
  }
  if (r.motivo === 'invalido') {
    await dizer($, linha, primeiroErro(r) ?? opcoes.invalido ?? MSG.naoGravado)
    return
  }
  // O portão de afrouxar (R-P7): nada mudou no arquivo, o valor mostrado segue o lido.
  if (r.motivo === 'superficie') {
    await dizer($, linha, MSG.superficie)
    return
  }
  await ler($)
  await dizer($, linha, r.motivo === 'mudou' ? MSG.mudou : MSG.naoGravado)
}

// Todo clique passa por aqui: desarma a confirmação do aprendizado (R-P5) e
// transforma erro inesperado em aviso com releitura, nunca em rejeição solta.
async function agir($: EngineInterface, linha: string, fazer: () => Promise<void>, mantemArmado = false): Promise<void> {
  try {
    if (!mantemArmado && (await read($, painel)).armado !== null) await update($, painel, (p) => ({ ...p, armado: null }))
    await fazer()
  } catch {
    try {
      await ler($)
      await dizer($, linha, MSG.naoGravado)
    } catch {
      // sem estado para atualizar: o próximo desenho relê.
    }
  }
}

// Booleano (Enter) e inteiro (submit do campo): grava o valor pelo `gravar`.
async function gravarItem($: EngineInterface, id: string, valor: boolean | number, superficie: string): Promise<void> {
  const { dados } = await read($, painel)
  const item = dados?.itens.find((i) => i.id === id)
  if (!dados || !item) return
  const r = await cli($, 'gravar', { mudancas: { [id]: valor }, versao: dados.versao, superficie })
  await aplicar($, id, r, { token: true, texto: (ok) => (desfezAperto(ok, id) ? MSG.desfezAperto : MSG.gravado) })
}

// Decide pelo `afrouxou` que o CLI devolve (só lista item que tinha aperto no instante da gravação), não
// pelo `aperto` carregado na abertura: o aprendizado pode ter criado o aperto com o painel aberto.
const desfezAperto = (r: Resposta, id: string) => Array.isArray(r.afrouxou) && r.afrouxou.includes(id)

async function alternar($: EngineInterface, id: string, superficie: string): Promise<void> {
  const item = (await read($, painel)).dados?.itens.find((i) => i.id === id)
  if (item && typeof item.valor === 'boolean') await gravarItem($, id, !item.valor, superficie)
}

async function gravarInteiro($: EngineInterface, id: string, texto: string, superficie: string): Promise<void> {
  const item = (await read($, painel)).dados?.itens.find((i) => i.id === id)
  if (!item) return
  // Sem chamar o CLI: o texto que não é inteiro curto só mostra a faixa (T7).
  if (!/^\d{1,4}$/.test(texto.trim())) {
    await dizer($, id, faixaDe(item))
    return
  }
  await gravarItem($, id, Number(texto.trim()), superficie)
}

async function trocarAba($: EngineInterface, aba: Aba): Promise<void> {
  await update($, painel, (p) => ({ ...p, aba, editando: null, mensagem: null }))
}

async function abrirCampo($: EngineInterface, id: string): Promise<void> {
  await update($, painel, (p) => ({ ...p, editando: p.editando === id ? null : id, mensagem: null }))
}

// Volta um item (`ids`) ou todos os de ITENS ao padrão (R-P3).
async function voltarAoPadrao($: EngineInterface, id: string | null, superficie: string): Promise<void> {
  const { dados } = await read($, painel)
  if (!dados) return
  const r = await cli($, 'padrao', id === null ? { versao: dados.versao, superficie } : { ids: [id], versao: dados.versao, superficie })
  await aplicar($, id ?? 'padrao-tudo', r, { token: true, texto: (ok) => (id !== null && desfezAperto(ok, id) ? MSG.desfezAperto : MSG.gravado) })
}

// "Desfazer última": só itens têm token (D9). 'mudou' é token vencido ou
// arquivo alterado, inclusive o token que sobreviveu a um hot reload (RF4).
async function desfazerUltima($: EngineInterface, superficie: string): Promise<void> {
  const { desfazer } = await read($, painel)
  if (desfazer === null) return
  const r = await cli($, 'desfazer', { token: desfazer, superficie })
  // Desfazer um aperto afrouxa (R-P7): recusado fora de terminal, Desktop e VS Code; o token segue.
  if (!r.ok && r.motivo === 'superficie') {
    await dizer($, 'desfazer', MSG.superficie)
    return
  }
  if (r.ok) {
    const lido = await ler($)
    await update($, painel, (p) => ({ ...p, desfazer: null, mensagem: { linha: 'desfazer', texto: lido ? MSG.desfeito : MSG.gravadoSemRelida } }))
    return
  }
  await ler($)
  if (r.motivo === 'mudou' || r.motivo === 'invalido') {
    const texto = r.motivo === 'mudou' ? MSG.desfazerVenceu : (primeiroErro(r) ?? MSG.naoGravado)
    await update($, painel, (p) => ({ ...p, desfazer: null, mensagem: { linha: 'desfazer', texto } }))
    return
  }
  await dizer($, 'desfazer', MSG.naoGravado)
}

async function escolherAgente($: EngineInterface, nome: string, escolha: { model: string } | { effort: string }, superficie: string): Promise<void> {
  const { dados } = await read($, painel)
  const a = dados?.agentes.find((x) => x.nome === nome)
  if (!dados || !a) return
  const antes = a.ativo ? `${a.model} ${a.effort}` : `off (${a.model} ${a.effort})`
  const r = await cli($, 'agente', { nome, escolha, versao: dados.versao, superficie })
  await aplicar($, `agente:${nome}`, r, { texto: () => `${MSG.gravado} (antes: ${antes})` })
}

async function removerSubida($: EngineInterface, agente: string, linha: string, superficie: string): Promise<void> {
  const { dados } = await read($, painel)
  const subida = dados?.subidas.find((s) => s.agente === agente)
  if (!dados || !subida) return
  const r = await cli($, 'subida-remover', { agente, versao: dados.versao, superficie })
  await aplicar($, linha, r, { texto: () => `removido (antes: ${subida.familia})` })
}

async function gravarJanela($: EngineInterface, texto: string, superficie: string): Promise<void> {
  const { dados } = await read($, painel)
  if (!dados) return
  const antes = dados.janela?.texto ?? 'sem janela'
  const r = await cli($, 'janela', { texto, versao: dados.versao, superficie })
  await aplicar($, 'janela', r, { texto: () => `${MSG.gravado} (antes: ${antes})`, invalido: MSG.janelaInvalida })
}

// Ligar baixa o coletor (R-P5): o primeiro Enter arma, o segundo confirma e
// espera até 600 s. Falha deixa o estado real, o do arquivo (T11).
// O armado guarda a direção e `executando` segura o botão enquanto o CLI roda:
// a decisão sai de um update só, sem intervalo entre ler e escrever.
async function apertarAprendizado($: EngineInterface, superficie: string): Promise<void> {
  const linha = APRENDIZADO
  // `as`: o update atribui dentro do callback, e o TS estreitaria para 'aguarde'.
  let passo = 'aguarde' as 'armou' | 'aguarde' | 'confirmou'
  let ligado = false
  await update($, painel, (p) => {
    const item = p.dados?.itens.find((i) => i.id === APRENDIZADO)
    if (!p.dados || !item) {
      passo = 'aguarde'
      return p
    }
    ligado = p.dados.aprendizado?.ligado ?? item.valor === true
    const direcao = ligado ? 'aprendizado:desligar' : 'aprendizado:ligar'
    if (p.executando) {
      passo = 'aguarde'
      return { ...p, mensagem: { linha, texto: MSG.aguarde } }
    }
    if (p.armado !== direcao) {
      passo = 'armou'
      return { ...p, armado: direcao, mensagem: { linha, texto: ligado ? MSG.armaDesligar : MSG.armaLigar } }
    }
    passo = 'confirmou'
    return { ...p, armado: null, executando: true, mensagem: { linha, texto: ligado ? MSG.desligando : MSG.ligando } }
  })
  if (passo !== 'confirmou') return
  let texto: string = ligado ? MSG.naoDesligou : MSG.naoLigou
  try {
    const r = await cli($, 'aprendizado', { ligar: !ligado, superficie }, PRAZO_APRENDIZADO_MS)
    const lido = await ler($)
    if (r.ok) texto = lido ? (ligado ? MSG.desligou : MSG.ligou) : MSG.gravadoSemRelida
    else if (r.motivo === 'superficie') texto = MSG.superficie
    else if (typeof r.motivo === 'string' && Object.hasOwn(MOTIVOS_APRENDIZADO, r.motivo)) texto = `${texto} (${MOTIVOS_APRENDIZADO[r.motivo]})`
  } finally {
    await update($, painel, (p) => ({ ...p, armado: null, executando: false, mensagem: { linha, texto } }))
  }
}

async function alternarModo($: EngineInterface, superficie: string): Promise<void> {
  const { dados } = await read($, painel)
  if (!dados?.modo) return
  const r = await cli($, 'modo', { leve: !dados.modo.leve, superficie })
  if (!r.ok) {
    await ler($)
    await dizer($, 'modo-leve', MSG.naoGravado)
    return
  }
  const lido = await ler($)
  const texto = !lido ? MSG.gravadoSemRelida : dados.modo.leve ? 'modo leve desligado' : typeof r.ateMs === 'number' ? `modo leve ligado até ${horaDe(r.ateMs)}` : 'modo leve ligado'
  await dizer($, 'modo-leve', texto)
}

const texto = (text: string) => ({ text, isTextDisplayOnly: true as const })

// A forma digitada pelo Controle Remoto (R-C7): o CLI aplica o portão como na
// superfície mobile (só aperta). Qualquer falha é recusa, nunca o núcleo.
async function digitado($: EngineInterface, comando: 'config' | 'limites', args: string) {
  const r = await cli($, 'digitado', { comando, args, superficie: SUPERFICIE_REMOTO })
  return texto(r.ok && typeof r.texto === 'string' ? r.texto : RECUSA_ERRO)
}

// `.catch` dos quatro comandos: origem que segue (composer, sdk, ausente) vai
// ao núcleo; as outras recusam.
function aoFalhar<E extends { origin?: { kind?: unknown } | null }, R>(e: E, next: (e: E) => R) {
  return classe(e.origin) === 'segue' ? next(e) : texto(RECUSA_ERRO)
}

export const register: Register = (on) => {
  // O módulo recarrega com o painel aberto: redesenha lendo o arquivo (T9). O
  // token de desfazer fica no estado e o CLI o confere (RF4).
  on('session.start', async ($, e, next) => {
    if ((await read($, painel)).dados !== null) {
      // O CLI que rodava antes do reload não devolve mais: solta o botão do aprendizado.
      await update($, painel, (p) => ({ ...p, executando: false }))
      await ler($)
    }
    return next(e)
  })

  // Os quatro comandos que gravam a configuração ou soltam a guarda decidem
  // pela origem (R-C7, tabela da Tarefa 6.3). Todo registro leva `.catch`: a
  // falha com origem que segue vai ao núcleo; com as outras (sdk inclusive), recusa.
  on('command.run', { command: 'hadouken:config' }, async ($, e, next) => {
    const origem = classe(e.origin)
    if (origem === 'sdk') return texto(RECUSA_SDK.config)
    if (origem === 'recusa') return texto(RECUSA_ORIGEM)
    if (origem === 'remoto') return e.args.trim() === '' ? next(e) : digitado($, 'config', e.args)
    if (e.args.trim() !== '' || e.origin?.kind !== 'composer') return next(e)
    // A abertura é o caminho de pessoa que consome o aviso de config afrouxada.
    const lido = await lerPainel($, true)
    if (lido === null) return next(e)
    const aberto = await $.ui.open({ id: PAINEL, title: 'hadouken: configuração', focus: true, closeOnEscape: true })
    if (!aberto.isPlaced) return comLinha(lido.linha, await next(e))
    return texto('hadouken: painel de configuração aberto.')
  }).catch(($, e, next) => aoFalhar(e, next))

  on('command.run', { command: 'hadouken:limites' }, async ($, e, next) => {
    const origem = classe(e.origin)
    if (origem === 'sdk') return texto(RECUSA_SDK.limites)
    if (origem === 'recusa') return texto(RECUSA_ORIGEM)
    if (origem === 'remoto') return digitado($, 'limites', e.args)
    return next(e)
  }).catch(($, e, next) => aoFalhar(e, next))

  on('command.run', { command: 'hadouken:aprender' }, async ($, e, next) => {
    const origem = classe(e.origin)
    if (origem === 'sdk') return texto(RECUSA_SDK.aprender)
    if (origem === 'recusa') return texto(RECUSA_ORIGEM)
    if (origem === 'remoto') return ['', 'status'].includes(e.args.trim()) ? next(e) : texto(RECUSA_REMOTO)
    return next(e)
  }).catch(($, e, next) => aoFalhar(e, next))

  on('command.run', { command: 'hadouken:liberar' }, async ($, e, next) => {
    const origem = classe(e.origin)
    if (origem === 'sdk') return texto(RECUSA_SDK.liberar)
    if (origem === 'recusa') return texto(RECUSA_ORIGEM)
    if (origem === 'remoto') return texto(RECUSA_REMOTO)
    return next(e)
  }).catch(($, e, next) => aoFalhar(e, next))

  on('ui.render', { component: 'Pane', requestId: PAINEL }, async ($, e) => {
    const { Box, Text, Button, Input, Select } = $.ui.resolve(e)
    const sup: string = e.surface
    const via = (ev: { surface?: unknown } | undefined) => superficieDo(sup, ev?.surface)
    const { dados, aba, mensagem, editando, desfazer } = await read($, painel)
    const itens = dados?.itens ?? []
    const agentes = dados?.agentes ?? []
    const subidas = dados?.subidas ?? []
    const temAba = (nome: (typeof ABAS)[number]) => (nome === 'agentes' ? agentes.length > 0 : nome === 'janela' ? dados?.janela != null : itens.some((i) => i.grupo === nome))
    const abas = ABAS.filter(temAba)
    const atual = abas.includes(aba) ? aba : abas[0]
    const gravaveis = atual === 'agentes' || atual === 'janela' ? [] : itens.filter((i) => i.id !== APRENDIZADO)
    const msg = (linha: string) => (mensagem?.linha === linha ? <Text dimColor>{mensagem.texto}</Text> : null)

    const linhaDoItem = (i: ItemPainel) => {
      const botao = (onPress: (ev: { surface?: unknown }) => void) => (
        <Button key={`linha:${i.id}`} plain onPress={onPress}>
          {descrever(i)}
        </Button>
      )
      return (
        <Box flexDirection="column">
          {i.id === APRENDIZADO
            ? botao((ev) => agir($, i.id, () => apertarAprendizado($, via(ev)), true))
            : i.tipo === 'booleano'
              ? botao((ev) => agir($, i.id, () => alternar($, i.id, via(ev))))
              : botao(() => agir($, i.id, () => abrirCampo($, i.id)))}
          {editando === i.id && (
            <Input key={`campo:${i.id}`} label={i.rotulo} placeholder={faixaDe(i)} submitLabel="gravar" autoFocus onSubmit={(texto, ev) => agir($, i.id, () => gravarInteiro($, i.id, texto, via(ev)))} />
          )}
          {i.id !== APRENDIZADO && i.valor !== i.padrao && (
            <Button key={`padrao:${i.id}`} plain dimColor onPress={(ev) => agir($, i.id, () => voltarAoPadrao($, i.id, via(ev)))}>
              {'  voltar ao padrão'}
            </Button>
          )}
          {msg(i.id)}
        </Box>
      )
    }

    const linhaDoAgente = (a: AgentePainel) => {
      const difere = a.model !== a.padrao.model || a.effort !== a.padrao.effort
      const modelo = !a.ativo ? 'off' : difere ? a.model : 'padrao'
      return (
        <Box flexDirection="column">
          <Text key={`agente:${a.nome}`}>{descreverAgente(a)}</Text>
          <Box flexDirection="row" flexWrap="wrap">
            <Select
              key={`agente-modelo:${a.nome}`}
              label="modelo"
              options={MODELOS.map((m) => ({ value: m, label: m === 'padrao' ? 'padrão' : m }))}
              value={modelo}
              onSelect={(valor, ev) => agir($, `agente:${a.nome}`, () => escolherAgente($, a.nome, { model: valor }, via(ev)))}
            />
            <Select
              key={`agente-effort:${a.nome}`}
              label="effort"
              options={EFFORTS.map((x) => ({ value: x }))}
              value={a.effort}
              onSelect={(valor, ev) => agir($, `agente:${a.nome}`, () => escolherAgente($, a.nome, { effort: valor }, via(ev)))}
            />
            {a.subida !== null && (
              <Button key={`subida-remover:${a.nome}`} plain onPress={(ev) => agir($, `agente:${a.nome}`, () => removerSubida($, a.subidaChave ?? a.nome, `agente:${a.nome}`, via(ev)))}>
                {` remover subida (${a.subida})`}
              </Button>
            )}
          </Box>
          {msg(`agente:${a.nome}`)}
        </Box>
      )
    }

    const abaJanela = (
      <Box flexDirection="column">
        <Text>{`Janela: ${dados?.janela?.texto ?? 'sem janela (168 h corridas)'}`}</Text>
        {dados?.janela?.aviso != null && <Text dimColor>{dados.janela.aviso}</Text>}
        <Input key="janela" label="janela" placeholder="seg-sex 9-21, ou off" submitLabel="gravar" onSubmit={(texto, ev) => agir($, 'janela', () => gravarJanela($, texto, via(ev)))} />
        {msg('janela')}
      </Box>
    )

    const subidasAprovadas = (
      <Box flexDirection="column">
        <Text bold>subidas aprovadas</Text>
        {subidas.length === 0 && <Text dimColor>nenhuma</Text>}
        {subidas.map((s) => (
          <Box flexDirection="column">
            <Box flexDirection="row">
              <Text key={`subida:${s.agente}`}>{`${s.agente}: ${s.familia} `}</Text>
              <Button key={`subida-remover:${s.agente}`} plain onPress={(ev) => agir($, `subida:${s.agente}`, () => removerSubida($, s.agente, `subida:${s.agente}`, via(ev)))}>
                remover
              </Button>
            </Box>
            {msg(`subida:${s.agente}`)}
          </Box>
        ))}
      </Box>
    )

    const modoLeve = dados?.modo != null && (
      <Box flexDirection="column">
        <Button key="modo-leve" plain onPress={(ev) => agir($, 'modo-leve', () => alternarModo($, via(ev)))}>
          {dados.modo.leve ? `Modo leve: ligado${dados.modo.ateMs !== null ? ` até ${horaDe(dados.modo.ateMs)}` : ''}` : 'Modo leve: desligado'}
        </Button>
        {msg('modo-leve')}
      </Box>
    )

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" flexWrap="wrap">
          {abas.map((nome) => (
            <Button key={`aba:${nome}`} plain dimColor={nome !== atual} autoFocus={nome === atual ? true : undefined} onPress={() => agir($, 'aba', () => trocarAba($, nome))}>
              {nome === atual ? `[${nome}] ` : `${nome} `}
            </Button>
          ))}
        </Box>
        {dados?.afrouxadas != null && <Text>{dados.afrouxadas}</Text>}
        {(dados?.avisos ?? []).map((aviso) => (
          <Text dimColor>{aviso}</Text>
        ))}
        {desfazer !== null && (
          <Button key="desfazer" plain onPress={(ev) => agir($, 'desfazer', () => desfazerUltima($, via(ev)))}>
            Desfazer última
          </Button>
        )}
        {msg('desfazer')}
        {gravaveis.some((i) => i.valor !== i.padrao) && (
          <Button key="padrao-tudo" plain onPress={(ev) => agir($, 'padrao-tudo', () => voltarAoPadrao($, null, via(ev)))}>
            Voltar tudo ao padrão
          </Button>
        )}
        {msg('padrao-tudo')}
        {atual === 'agentes' ? agentes.map(linhaDoAgente) : atual === 'janela' ? abaJanela : itens.filter((i) => i.grupo === atual).map(linhaDoItem)}
        {atual === 'roteamento' && subidasAprovadas}
        {atual === 'saude' && modoLeve}
      </Box>
    )
  })
}
