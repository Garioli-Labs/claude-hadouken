import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderElement, RenderInput } from 'claude-code'

import type { Aba, AgentePainel, DadosPainel, ItemPainel, PainelEstado, SubidaPainel, TokenDesfazer, ValorItem } from '../types'
import { abaAtual, abasDe, alvoDoEnter, APRENDIZADO, depoisDe, donoDo, keyDaBusca, linhasVisiveis, mudadosDe, naAba, passoDaTecla, todasAsLinhas } from './painel-grade'
import type { Ida, Linha } from './painel-grade'

// Painel do /hadouken:config no terminal (spec v0.7.0 §3.3, §4.1). O módulo só
// desenha, intercepta o command.run e chama src/painel-cli.js; a regra mora no
// JS puro do plugin. Nenhum valor mora só aqui: o que aparece vem do arquivo,
// pelo CLI (T9). O token de desfazer é a exceção declarada: o CLI o confere
// (prazo e versão) e recusa o que venceu (RF4).

const PAINEL = 'hadouken-config'
const RECUSA_ERRO = 'hadouken: nada mudado. O hadouken não conseguiu conferir a origem deste comando.'
const RECUSA_ORIGEM = 'hadouken: nada mudado. Este comando só vale digitado por você numa sessão (terminal, Desktop ou VS Code).'
const RECUSA_REMOTO = 'hadouken: nada mudado. Pelo Controle Remoto este comando não vale.'
// Mesmo texto de RECUSADO_SUPERFICIE em src/config/mensagens.js (o módulo não importa o JS do plugin).
const RECUSADO_SUPERFICIE = 'hadouken: nada mudado. Afrouxar só vale no terminal, no Desktop ou no VS Code; daqui só dá para apertar.'

// R-C7: o que fazer de cada origem do comando (lista fechada, D1). Origem
// ausente, composer e sdk seguem o núcleo (o hook de cada comando recusa -p e
// SDK pelo entrypoint); bridge e unclassified são o Controle Remoto
// (superfície mobile: só se aperta); as outras 12 kinds dos tipos e qualquer
// kind desconhecido recusam.
type Classe = 'segue' | 'remoto' | 'recusa'
function classe(origin: { kind?: unknown } | null | undefined): Classe {
  try {
    if (origin === undefined || origin === null) return 'segue'
    const kind = origin.kind
    if (kind === 'composer' || kind === 'sdk') return 'segue'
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

const inicial: PainelEstado = { aba: 'cota', foco: null, busca: '', buscaVez: 0, editando: null, mensagem: null, desfazer: null, armado: null, executando: false, dados: null }
// Mude a etiqueta quando um campo do estado mudar: ela recusa o que uma versão
// anterior guardou, que sobrevive ao hot reload.
const painel = atom({ plugin: 'hadouken', key: 'painel' } as const, inicial, { shape: 'painel-5' })

const PRAZO_APRENDIZADO_MS = 600_000
const MODELOS = ['padrao', 'haiku', 'sonnet', 'opus', 'fable', 'off'] as const
// Azul e ciano da marca (assets/). O ciano só vai em moldura e símbolo: em texto
// sobre fundo claro ele some; o azul médio se lê nos dois fundos.
const COR = { ciano: '#38BDF8', azul: '#3B82F6', faixa: '#2563EB', naFaixa: '#FFFFFF' } as const
// Linhas que o painel pede quando abre acima do prompt: cabe a maior aba quase inteira.
const ALTURA = 30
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

const formatar = (i: ItemPainel, v: ValorItem): string => {
  if (typeof v === 'boolean') return v ? 'ligado' : 'desligado'
  return typeof v === 'string' ? (i.opcoes?.[v] ?? v) : `${v}${i.unidade ? ` ${i.unidade}` : ''}`
}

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

// `fecha`: o campo que esta gravação fecha (o da própria linha, se não disser outro).
type Opcoes = { fecha?: string; texto?: (r: Resposta) => string; invalido?: string; token?: boolean; mantemAberto?: boolean }

// O desfecho de uma gravação: ok relê, fecha o campo, guarda o token (só
// gravar e padrao, D9) e diz o texto; recusa mostra o motivo; 'mudou', 'erro' e
// falha do CLI devolvem o valor mostrado ao do arquivo (T3, T4). Sem efeito:
// nada é dito nem relido (R-P4).
async function aplicar($: EngineInterface, linha: string, r: Resposta, opcoes: Opcoes = {}): Promise<void> {
  // Só o campo desta gravação: enquanto o CLI rodava, a pessoa pode ter aberto outro.
  const fechar = (editando: string | null) => (opcoes.mantemAberto !== true && editando === (opcoes.fecha ?? linha) ? null : editando)
  if (r.ok) {
    if (r.semEfeito === true) {
      await update($, painel, (p) => ({ ...p, editando: fechar(p.editando) }))
      return
    }
    const lido = await ler($)
    const token = opcoes.token === true && ehToken(r.desfazer) ? r.desfazer : null
    const texto = lido ? (opcoes.texto ? opcoes.texto(r) : MSG.gravado) : MSG.gravadoSemRelida
    // Só itens têm token (D9): gravar agente, janela ou subida invalida o que
    // havia, porque o config.json mudou e o CLI recusaria o token velho.
    await update($, painel, (p) => ({ ...p, editando: fechar(p.editando), desfazer: opcoes.token === true ? token : null, mensagem: { linha, texto } }))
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
async function gravarItem($: EngineInterface, id: string, valor: ValorItem, superficie: string): Promise<void> {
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

// Lista curta de opções: cada Enter passa para a próxima, e a última volta à primeira.
async function proximaOpcao($: EngineInterface, id: string, superficie: string): Promise<void> {
  const item = (await read($, painel)).dados?.itens.find((i) => i.id === id)
  const valores = Object.keys(item?.opcoes ?? {})
  if (!item || valores.length === 0) return
  await gravarItem($, id, valores[(valores.indexOf(String(item.valor)) + 1) % valores.length]!, superficie)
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
  await update($, painel, (p) => naAba(p, aba))
}

// O caminho que o cursor está fazendo, até chegar. A tecla é respondida antes disso
// (o motor só espera 50 ms por ela), e a seguinte parte de onde ele vai estar.
let ida: Ida | null = null
let chegada: Promise<void> = Promise.resolve()
// Um Enter que ainda caiu no elemento antigo não muda o ajuste errado: `aoEnter` o leva ao destino.
// E o mesmo Enter pode chegar também como clique, se o motor cansar de esperar: só vale o primeiro.
let enterEm = 0
const naVez = (key: string) => (ida === null || ida.foco === key) && Date.now() - enterEm > 150

async function mover($: EngineInterface, minha: Ida): Promise<void> {
  try {
    const r = await $.ui.focus({ requestId: PAINEL, key: minha.foco })
    // O motor não repassa ao próprio plugin o foco que ele mesmo moveu: anota aqui.
    if (r.deny === undefined && ida === minha) await update($, painel, (p) => (p.foco === minha.foco ? p : { ...p, foco: minha.foco }))
  } catch {
    // o cursor é conforto: a gravação já aconteceu ou não depende dele.
  }
}

// Leva o cursor a um elemento do painel. Só vale com o teclado no painel; sem
// ele (ou numa versão sem esta chamada) o cursor fica onde está.
async function focar($: EngineInterface, key: string): Promise<void> {
  const minha: Ida = { foco: key }
  ida = minha
  await mover($, minha)
  if (ida === minha) ida = null
}

// Na primeira linha, mostra também o título da seção, que fica acima dela.
async function aoTopo($: EngineInterface): Promise<void> {
  try {
    await $.ui.scroll({ in: PAINEL, to: 'start' })
  } catch {
    // sem rolagem nesta versão: a lista fica onde está.
  }
}

// Abre (ou fecha) o campo de uma linha e põe o cursor nele. `campo` é a key do
// que abre, para quem abriu com Enter já sair digitando.
async function abrirCampo($: EngineInterface, id: string, campo: string): Promise<void> {
  let abriu = false
  await update($, painel, (p) => {
    abriu = p.editando !== id
    return { ...p, editando: abriu ? id : null, mensagem: null }
  })
  if (abriu) await focar($, campo)
}

// Enter na busca. Lê o estado de agora: o desenho pode estar uma letra atrás.
async function aoPrimeiro($: EngineInterface): Promise<void> {
  const primeira = linhasVisiveis(await read($, painel))[0]
  if (primeira !== undefined) await focar($, primeira.key)
}

async function buscar($: EngineInterface, busca: string): Promise<void> {
  await update($, painel, (p) => ({ ...p, busca, editando: null, mensagem: null }))
}

// As setas do painel, como no /config do Claude: ←→ trocam a aba, ↑↓ andam pela
// lista e / volta à busca. Devolve true quando a tecla foi usada aqui.
async function tecla($: EngineInterface, key: string): Promise<boolean> {
  const p = depoisDe(await read($, painel), ida)
  const passo = passoDaTecla(p, key)
  if (passo === null) return false
  if (!('aba' in passo)) partir($, { foco: passo.foco, aba: ida?.aba, tecla: true }, passo.topo)
  else partir($, { foco: passo.voltaABusca || p.busca !== '' ? keyDaBusca(naAba(p, passo.aba)) : (p.foco ?? ''), aba: passo.aba, tecla: true }, false)
  return true
}

// Começa uma ida depois da que está em curso. Se outra tecla vier antes de ela
// começar, só a última anda: ela já parte do destino das anteriores.
function partir($: EngineInterface, minha: Ida, topo: boolean): void {
  ida = minha
  chegada = chegada.then(async () => {
    if (ida !== minha) return
    try {
      if (minha.aba !== undefined) await irParaAAba($, minha.aba)
      if (ida === minha && (await read($, painel)).foco !== minha.foco) await mover($, minha)
      if (topo) void aoTopo($)
    } catch {
      // sem o estado, o cursor fica onde está; a próxima tecla recomeça.
    } finally {
      if (ida === minha) ida = null
    }
  })
}

// O cursor sai da linha antes de ela sumir com a troca: sem dono, a tecla seguinte
// iria para o prompt. A busca com texto também some, aí ele espera no botão da aba.
async function irParaAAba($: EngineInterface, aba: Aba): Promise<void> {
  const p = await read($, painel)
  if (p.aba === aba && p.busca === '') return
  // Já na busca e ela vazia: o cursor fica onde está.
  if (p.foco?.startsWith('busca:') !== true || p.busca !== '') await $.ui.focus({ requestId: PAINEL, key: p.busca === '' ? keyDaBusca(p) : `aba:${aba}` })
  // Aba e cursor numa gravação só: cada uma redesenha a lista inteira.
  await update($, painel, (q) => ({ ...naAba(q, aba), foco: q.busca === '' ? keyDaBusca(q) : `aba:${aba}` }))
}

// Enter numa linha ou num botão do rodapé, já com o cursor nele.
async function aoEnter($: EngineInterface, key: string): Promise<void> {
  await chegada
  const p = await read($, painel)
  const linha = linhasVisiveis(p).find((l) => l.key === key)
  if (linha !== undefined) await apertarLinha($, linha, 'terminal')
  else if (key === keyDaBusca(p)) await aoPrimeiro($)
  else if (key === 'desfazer') await agirESumir($, key, () => desfazerUltima($, 'terminal'))
  else if (key === 'padrao-tudo') await agirESumir($, key, () => voltarAoPadrao($, null, 'terminal'))
}

// Grava a partir de um campo aberto. O cursor volta à linha antes, porque o campo some
// ao gravar; se o valor foi recusado e a pessoa não saiu dali, ele retorna ao campo.
async function gravarDoCampo($: EngineInterface, id: string, linha: string, campo: string, fazer: () => Promise<void>): Promise<void> {
  await focar($, linha)
  await agir($, id, async () => {
    await fazer()
    const p = await read($, painel)
    if (p.editando === id && p.foco === linha) await focar($, campo)
  })
}

// Um botão que some depois de usado: o cursor vai antes para a busca, que nunca some.
async function agirESumir($: EngineInterface, linha: string, fazer: () => Promise<void>): Promise<void> {
  await agir($, linha, async () => {
    await focar($, keyDaBusca(await read($, painel)))
    await fazer()
  })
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
  await aplicar($, `agente:${nome}`, r, { mantemAberto: true, texto: () => `${MSG.gravado} (antes: ${antes})` })
}

async function removerSubida($: EngineInterface, agente: string, superficie: string): Promise<void> {
  const { dados } = await read($, painel)
  const subida = dados?.subidas.find((s) => s.agente === agente)
  if (!dados || !subida) return
  const r = await cli($, 'subida-remover', { agente, versao: dados.versao, superficie })
  // A linha some com a remoção: o aviso sai no rodapé.
  await aplicar($, 'rodape', r, { fecha: `subida-remover:${agente}`, texto: () => `subida de ${agente} removida (antes: ${subida.familia})` })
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

// O que o Enter faz em cada linha.
function apertarLinha($: EngineInterface, l: Linha, superficie: string): Promise<void> {
  if (l.tipo === 'agente') return agir($, l.key, () => abrirCampo($, l.key, `agente-modelo:${l.nome}`))
  if (l.tipo === 'subida') return agir($, l.key, () => abrirCampo($, l.key, `subida-confirmar:${l.nome}`))
  if (l.tipo === 'janela') return agir($, 'janela', () => abrirCampo($, 'janela', 'janela'))
  if (l.tipo === 'modo') return agir($, 'modo-leve', () => alternarModo($, superficie))
  const { id, tipo } = l.item
  if (id === APRENDIZADO) return agir($, id, () => apertarAprendizado($, superficie), true)
  if (tipo === 'booleano') return agir($, id, () => alternar($, id, superficie))
  if (tipo === 'opcao') return agir($, id, () => proximaOpcao($, id, superficie))
  return agir($, id, () => abrirCampo($, id, `campo:${id}`))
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

type EventoPane = RenderInput<'Pane'>

// Uma linha da lista em três colunas: nome, valor e o que destoa do padrão.
// `rotulo` é a mesma linha em texto corrido: o nome do botão para leitor de
// tela, e o que o celular, o VS Code e um Claude Code antigo mostram.
type Celulas = { nome: string; valor: string; extra: string; rotulo: string; mudou: boolean; apagado: boolean }
const valorCurto = (i: ItemPainel, v: ValorItem): string => (typeof v === 'number' && i.unidade === '%' ? `${v}%` : formatar(i, v))

const apertoDe = (i: ItemPainel): string => (i.aperto !== null && typeof i.valor === 'number' && i.aperto < i.valor ? `aprendizado segura em ${valorCurto(i, i.aperto)}` : '')

function celulas(l: Linha, p: PainelEstado): Celulas {
  const { dados } = p
  if (l.tipo === 'item') {
    const i = l.item
    const mudou = i.valor !== i.padrao
    return { nome: l.nome, valor: valorCurto(i, i.valor), extra: [mudou ? `padrão ${valorCurto(i, i.padrao)}` : '', apertoDe(i)].filter(Boolean).join(' · '), rotulo: descrever(i), mudou, apagado: i.valor === false }
  }
  if (l.tipo === 'agente') {
    const a = l.agente
    const mudou = !a.ativo || a.model !== a.padrao.model || a.effort !== a.padrao.effort
    const extra = [mudou ? `padrão ${a.padrao.model} · ${a.padrao.effort}` : '', a.subida !== null ? `subida: ${a.subida}` : ''].filter(Boolean).join(' · ')
    return { nome: l.nome, valor: a.ativo ? `${a.model} · ${a.effort}` : 'desligado', extra, rotulo: descreverAgente(a), mudou, apagado: !a.ativo }
  }
  if (l.tipo === 'subida') return { nome: l.nome, valor: l.subida.familia, extra: '', rotulo: `${l.subida.agente}: ${l.subida.familia}`, mudou: false, apagado: false }
  if (l.tipo === 'janela') {
    const janela = dados?.janela?.texto ?? null
    return { nome: l.nome, valor: janela ?? 'sem janela', extra: janela === null ? '168 h corridas' : '', rotulo: `Janela: ${janela ?? 'sem janela (168 h corridas)'}`, mudou: janela !== null, apagado: janela === null }
  }
  const leve = dados?.modo?.leve === true
  const ate = leve && dados?.modo?.ateMs != null ? ` até ${horaDe(dados.modo.ateMs)}` : ''
  return { nome: l.nome, valor: `${leve ? 'ligado' : 'desligado'}${ate}`, extra: '', rotulo: `Modo leve: ${leve ? 'ligado' : 'desligado'}${ate}`, mudou: leve, apagado: !leve }
}

// O rodapé da linha em foco: o id que o comando digitado aceita e a faixa.
function detalhe(l: Linha | undefined): string {
  if (l === undefined) return ' '
  if (l.tipo === 'item') return [l.item.id, l.item.tipo === 'inteiro' && l.item.min !== null && l.item.max !== null ? `de ${l.item.min} a ${valorCurto(l.item, l.item.max)}` : '', l.item.tipo === 'opcao' ? Object.values(l.item.opcoes ?? {}).join(', ') : '', `padrão ${valorCurto(l.item, l.item.padrao)}`, apertoDe(l.item)].filter(Boolean).join(' · ')
  if (l.tipo === 'agente') return `Enter abre modelo e effort (Tab passa de um ao outro) · padrão ${l.agente.padrao.model} · ${l.agente.padrao.effort}`
  if (l.tipo === 'subida') return 'modelo mais forte que o aprendizado aprovou · Enter abre a opção de remover'
  if (l.tipo === 'janela') return 'dias e horas em que você trabalha: o ritmo da semana conta só elas'
  return 'reduz o trabalho do hadouken neste PC por um tempo'
}

// Colunas da lista. Abaixo de ESTREITO o valor aperta; o que destoa do padrão só
// aparece com EXTRA_MIN de sobra (o rodapé da linha em foco sempre o diz).
const NOME_MIN = 18
const NOME_MAX = 49
const ESTREITO = 80
const EXTRA_MIN = 14
// Com menos linhas que isto, moldura, ajuda e respiros dão lugar à lista.
const BAIXO = 20

// A tela. `colunas` falso é a forma antiga: cada linha um botão de texto só,
// sem a parte que rola.
async function desenhar($: EngineInterface, e: EventoPane, colunas: boolean): Promise<RenderElement> {
  const { Box, Text, Button, Input, Select } = $.ui.resolve(e)
  const sup: string = e.surface
  const via = (ev: { surface?: unknown } | undefined) => superficieDo(sup, ev?.surface)
  const p = await read($, painel)
  const { dados, mensagem, editando, desfazer, foco } = p
  const todas = todasAsLinhas(p)
  const abas = abasDe(todas)
  const atual = abaAtual(p, todas)
  const linhas = linhasVisiveis(p)
  const buscando = p.busca.trim() !== ''
  const largura = e.props.bodyColumns
  const valorLargura = largura < ESTREITO ? 16 : 18
  const nomeLargura = Math.max(NOME_MIN, Math.min(NOME_MAX, largura - valorLargura - 2))
  const cabeExtra = largura - nomeLargura - valorLargura - 2 >= EXTRA_MIN
  const baixo = sup === 'terminal' && e.props.scroll.bodyRows < BAIXO
  const terminal = sup === 'terminal'
  const dono = donoDo(foco ?? '')

  const msg = (linha: string) =>
    mensagem?.linha === linha ? (
      <Box flexDirection="row" paddingLeft={4}>
        <Text color={COR.ciano}>{'↳ '}</Text>
        <Text>{mensagem.texto}</Text>
      </Box>
    ) : null

  const aoApertar = (l: Linha) => (ev: { surface?: unknown }) => (naVez(l.key) ? apertarLinha($, l, via(ev)) : undefined)

  const botaoDaLinha = (l: Linha) => {
    const c = celulas(l, p)
    if (!colunas) {
      return (
        <Button key={l.key} plain onPress={aoApertar(l)}>
          {c.rotulo}
        </Button>
      )
    }
    const comCursor = dono === l.key
    // Valor comprido (o horário de trabalho) usa a sobra; sem ela, tira do nome.
    const cheia = cabeExtra && c.extra !== ''
    const valorLinha = cheia ? valorLargura : Math.max(valorLargura, c.valor.length)
    const nomeLinha = cabeExtra ? nomeLargura : Math.max(NOME_MIN, nomeLargura - (valorLinha - valorLargura))
    return (
      <Button key={l.key} plain label={c.rotulo} onPress={aoApertar(l)}>
        <Box flexDirection="row">
          <Box width={nomeLinha} flexShrink={0} paddingRight={1}>
            <Text wrap="truncate-end" bold={comCursor} color={comCursor ? COR.azul : undefined}>{`${comCursor ? '❯' : ' '} ${c.nome}`}</Text>
          </Box>
          <Box width={valorLinha} flexShrink={0}>
            <Text wrap="truncate-end" bold={c.mudou} color={c.mudou ? COR.azul : undefined} dimColor={c.apagado && !c.mudou}>
              {c.valor}
            </Text>
          </Box>
          {cabeExtra && c.extra !== '' && (
            <Text wrap="truncate-end" dimColor>
              {c.extra}
            </Text>
          )}
        </Box>
      </Button>
    )
  }

  // O que abre embaixo da linha: o campo do número, o do horário ou as escolhas do agente.
  const aberto = (l: Linha) => {
    if (l.tipo === 'item' && editando === l.item.id) {
      const { id } = l.item
      return (
        <Box flexDirection="row" flexWrap="wrap" paddingLeft={4} columnGap={2}>
          <Input key={`campo:${id}`} label="novo valor" placeholder={faixaDe(l.item)} submitLabel="gravar" onSubmit={(texto, ev) => (naVez(`campo:${id}`) ? gravarDoCampo($, id, l.key, `campo:${id}`, () => gravarInteiro($, id, texto, via(ev))) : undefined)} />
          {l.item.valor !== l.item.padrao && (
            <Button key={`padrao:${id}`} plain dimColor onPress={(ev) => (naVez(`padrao:${id}`) ? gravarDoCampo($, id, l.key, `campo:${id}`, () => voltarAoPadrao($, id, via(ev))) : undefined)}>
              {`voltar ao padrão (${valorCurto(l.item, l.item.padrao)})`}
            </Button>
          )}
        </Box>
      )
    }
    if (l.tipo === 'janela' && editando === 'janela') {
      return (
        <Box paddingLeft={4}>
          <Input key="janela" label="horário" placeholder="seg-sex 9-21, ou off" submitLabel="gravar" onSubmit={(texto, ev) => (naVez('janela') ? gravarDoCampo($, 'janela', l.key, 'janela', () => gravarJanela($, texto, via(ev))) : undefined)} />
        </Box>
      )
    }
    if (l.tipo === 'subida' && editando === l.key) {
      return (
        <Box paddingLeft={4}>
          <Button key={`subida-confirmar:${l.nome}`} plain onPress={(ev) => (naVez(`subida-confirmar:${l.nome}`) ? agirESumir($, 'rodape', () => removerSubida($, l.nome, via(ev))) : undefined)}>
            {`remover: ${l.nome} volta ao modelo da lista de agentes`}
          </Button>
        </Box>
      )
    }
    if (l.tipo === 'agente' && editando === l.key) {
      const a = l.agente
      const difere = a.model !== a.padrao.model || a.effort !== a.padrao.effort
      return (
        <Box flexDirection="row" flexWrap="wrap" paddingLeft={4} columnGap={2}>
          <Select
            key={`agente-modelo:${a.nome}`}
            label="modelo"
            options={MODELOS.map((m) => ({ value: m, label: m === 'padrao' ? 'padrão' : m }))}
            value={!a.ativo ? 'off' : difere ? a.model : 'padrao'}
            onSelect={(valor, ev) => agir($, l.key, () => escolherAgente($, a.nome, { model: valor }, via(ev)))}
          />
          <Select
            key={`agente-effort:${a.nome}`}
            label="effort"
            options={EFFORTS.map((x) => ({ value: x }))}
            value={a.effort}
            onSelect={(valor, ev) => agir($, l.key, () => escolherAgente($, a.nome, { effort: valor }, via(ev)))}
          />
        </Box>
      )
    }
    return null
  }
  const linhaDaMensagem = (l: Linha) => (l.tipo === 'item' ? l.item.id : l.tipo === 'janela' ? 'janela' : l.key)

  const tituloDe = (l: Linha) => (buscando ? `${abas.find((a) => a.id === l.aba)?.nome ?? ''} › ${l.secao}` : l.secao)
  const lista = linhas.map((l, n) => {
    const abre = n === 0 || tituloDe(linhas[n - 1]!) !== tituloDe(l)
    return (
      <Box flexDirection="column">
        {abre && (
          <Box marginTop={n === 0 ? 0 : 1}>
            <Text bold color={COR.azul}>
              {tituloDe(l)}
            </Text>
          </Box>
        )}
        {botaoDaLinha(l)}
        {l.tipo === 'janela' && dados?.janela?.aviso != null && <Text dimColor>{`    ${dados.janela.aviso}`}</Text>}
        {aberto(l)}
        {msg(linhaDaMensagem(l))}
      </Box>
    )
  })

  const emFoco = linhas.find((l) => l.key === dono)
  const mudados = mudadosDe(p)

  return (
    <Box flexDirection="column">
      <Box flexDirection="row" flexWrap="wrap" columnGap={1}>
        <Text>
          <Text color={COR.ciano}>◉</Text>
          <Text bold> Hadouken </Text>
        </Text>
        {abas.map(({ id, nome }) => {
          const ativa = id === atual && !buscando
          return (
            <Button key={`aba:${id}`} plain label={ativa ? `[${nome}]` : nome} onPress={() => agir($, 'aba', () => trocarAba($, id))}>
              {ativa ? (
                <Text bold color={COR.naFaixa} backgroundColor={COR.faixa}>{` ${nome} `}</Text>
              ) : (
                <Text dimColor>{` ${nome} `}</Text>
              )}
            </Button>
          )
        })}
      </Box>
      <Box flexDirection="row" {...(baixo ? {} : { borderStyle: 'round', borderColor: COR.ciano, paddingX: 1 })}>
        <Text color={COR.ciano}>{'⌕ '}</Text>
        <Input key={keyDaBusca(p)} placeholder="Buscar um ajuste…" submitLabel="ir ao primeiro" autoFocus onInput={(texto) => void agir($, 'busca', () => buscar($, texto))} onSubmit={() => aoPrimeiro($)} />
      </Box>
      {dados?.afrouxadas != null && <Text>{dados.afrouxadas}</Text>}
      {(dados?.avisos ?? []).map((aviso) => (
        <Text dimColor>{aviso}</Text>
      ))}
      <Box flexDirection="column" {...(colunas && terminal ? { overflowY: 'scroll' as const, paddingRight: 1 } : {})}>
        {lista}
        {buscando && linhas.length === 0 && <Text dimColor>Nenhum ajuste com esse nome.</Text>}
      </Box>
      <Box flexDirection="column" marginTop={baixo ? 0 : 1}>
        {terminal && colunas && <Text dimColor wrap="truncate-end">{detalhe(emFoco)}</Text>}
        {(desfazer !== null || mudados > 0) && (
          <Box flexDirection="row" flexWrap="wrap" columnGap={3}>
            {desfazer !== null && (
              <Button key="desfazer" plain onPress={(ev) => (naVez('desfazer') ? agirESumir($, 'desfazer', () => desfazerUltima($, via(ev))) : undefined)}>
                Desfazer última
              </Button>
            )}
            {mudados > 0 && (
              <Button key="padrao-tudo" plain dimColor onPress={(ev) => (naVez('padrao-tudo') ? agirESumir($, 'padrao-tudo', () => voltarAoPadrao($, null, via(ev))) : undefined)}>
                {`Voltar tudo ao padrão (${mudados} ${mudados === 1 ? 'mudado' : 'mudados'})`}
              </Button>
            )}
          </Box>
        )}
        {msg('desfazer')}
        {msg('padrao-tudo')}
        {msg('rodape')}
        {terminal && colunas && !baixo && (
          <Text dimColor wrap="truncate-end">
            ↑↓ mover · ←→ aba · Enter mudar · Tab próximo campo · / buscar · Esc fechar
          </Text>
        )}
      </Box>
    </Box>
  )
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
  // falha com origem que segue vai ao núcleo; com as outras, recusa.
  on('command.run', { command: 'hadouken:config' }, async ($, e, next) => {
    const origem = classe(e.origin)
    if (origem === 'recusa') return texto(RECUSA_ORIGEM)
    // Sem argumento, o Controle Remoto também vai à forma digitada do CLI (mostra a
    // tabela, não consome o aviso): o hook do núcleo não vê a origem e o consumiria.
    if (origem === 'remoto') return digitado($, 'config', e.args)
    if (e.args.trim() !== '' || e.origin?.kind !== 'composer') return next(e)
    if (!(await ler($))) return next(e)
    // Abrir é começar limpo: o campo de busca nasce vazio, e um filtro guardado
    // da vez anterior esconderia ajustes sem dizer por quê. A aba e o desfazer ficam.
    await update($, painel, (p) => ({ ...p, busca: '', buscaVez: p.buscaVez + 1, editando: null, mensagem: null, foco: null, armado: null }))
    const aberto = await $.ui.open({ id: PAINEL, title: 'hadouken: configuração', focus: true, closeOnEscape: true, rows: ALTURA })
    if (!aberto.isPlaced) return next(e)
    // O painel está posto: só agora a pessoa o vê, e a leitura com `visto` consome o
    // aviso de config afrouxada e o mostra no topo. Se ui.open lança ou não põe o
    // painel, o aviso fica e o núcleo responde (o hook do núcleo o consome).
    await lerPainel($, true)
    return texto('painel de configuração aberto.')
  }).catch(($, e, next) => aoFalhar(e, next))

  on('command.run', { command: 'hadouken:limites' }, async ($, e, next) => {
    const origem = classe(e.origin)
    if (origem === 'recusa') return texto(RECUSA_ORIGEM)
    if (origem === 'remoto') return digitado($, 'limites', e.args)
    return next(e)
  }).catch(($, e, next) => aoFalhar(e, next))

  on('command.run', { command: 'hadouken:aprender' }, async ($, e, next) => {
    const origem = classe(e.origin)
    if (origem === 'recusa') return texto(RECUSA_ORIGEM)
    if (origem === 'remoto') return ['', 'status'].includes(e.args.trim()) ? next(e) : texto(RECUSA_REMOTO)
    return next(e)
  }).catch(($, e, next) => aoFalhar(e, next))

  on('command.run', { command: 'hadouken:liberar' }, async ($, e, next) => {
    const origem = classe(e.origin)
    if (origem === 'recusa') return texto(RECUSA_ORIGEM)
    if (origem === 'remoto') return texto(RECUSA_REMOTO)
    return next(e)
  }).catch(($, e, next) => aoFalhar(e, next))

  // O cursor da pessoa: a linha em foco ganha o ❯ e o rodapé conta o que ela é.
  on('ui.focus', { component: 'Pane', requestId: PAINEL }, async ($, e, next) => {
    // Passados 50 ms sem resposta, o motor também move o cursor pela mesma seta: seriam dois passos.
    if (ida?.tecla === true && e.origin.kind === 'person') return {}
    // Clique ou Tab enquanto o painel leva o cursor a um campo: vale a escolha da pessoa.
    ida = null
    await update($, painel, (p) => (p.foco === (e.element ?? null) ? p : { ...p, foco: e.element ?? null }))
    return next(e)
  }).catch(($, e, next) => next(e))

  // Por esta linha o módulo só carrega da 2.1.333 em diante: antes dela o evento não
  // existe e o motor recusa o módulo inteiro, com o painel e o portão de origem.
  on('ui.key', { component: 'Pane', requestId: PAINEL, key: ['up', 'down', 'left', 'right', '/', 'return'] }, async ($, e, next) => {
    if (e.ctrl || e.meta || e.shift) return next(e)
    if (e.key === 'return') {
      const alvo = alvoDoEnter((await read($, painel)).foco, ida)
      if (alvo === null) return next(e)
      enterEm = Date.now()
      void aoEnter($, alvo).catch(() => {})
      return {}
    }
    return (await tecla($, e.key)) ? {} : next(e)
  }).catch(($, e, next) => next(e))

  // `.catch`: um Claude Code anterior à 2.1.337 recusa o botão com colunas e a
  // lista que rola; a mesma tela sai em texto corrido, com tudo o que grava.
  on('ui.render', { component: 'Pane', requestId: PAINEL }, ($, e) => desenhar($, e, true)).catch(($, e) => desenhar($, e, false))
}
