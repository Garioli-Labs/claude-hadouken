import { expect, test } from 'claude-code/testing'
import { abaAtual, abasDe, alvoDoEnter, depoisDe, donoDo, linhasVisiveis, naAba, passoDaTecla, todasAsLinhas } from './painel-grade'
import { TEXTOS } from './painel-textos'

// O tsconfig do kit não traz os tipos do Node; o kit roda no Bun, que tem setTimeout.
declare const setTimeout: (pronto: (valor?: unknown) => void, ms: number) => unknown

const PAINEL = 'hadouken-config'
const RECUSA_ERRO = 'hadouken: nada mudado. O hadouken não conseguiu conferir a origem deste comando.'
const RECUSA_ORIGEM = 'hadouken: nada mudado. Este comando só vale digitado por você numa sessão (terminal, Desktop ou VS Code).'
const RECUSA_REMOTO = 'hadouken: nada mudado. Pelo Controle Remoto este comando não vale.'
const RECUSADO_SUPERFICIE = 'hadouken: nada mudado. Afrouxar só vale no terminal, no Desktop ou no VS Code; daqui só dá para apertar.'

const ITEM_SESSAO = {
  id: 'barra.mostrar.sessao', grupo: 'barra', rotulo: 'Barra: mostrar id da sessão', unidade: '', tipo: 'booleano',
  min: null, max: null, padrao: false, valor: false, aperto: null,
}
const ITEM_TETO = {
  id: 'guarda.teto5h', grupo: 'guarda', rotulo: 'Teto da janela de 5 h', unidade: '%', tipo: 'inteiro',
  min: 50, max: 100, padrao: 90, valor: 80, aperto: null,
}
const LER = { ok: true, versao: 'v1', itens: [ITEM_SESSAO, ITEM_TETO], avisos: [] }

const PANE = {
  plugin: 'hadouken',
  component: 'Pane',
  requestId: PAINEL,
  props: {
    title: 'hadouken: configuração',
    isFocused: false,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const CHAMADA = { command: 'hadouken:config', args: '', origin: { kind: 'composer' } } as any

type Stubs = { argv: string[][]; abertos: unknown[]; core: string[]; eventos: any[] }

// Nada fica abaixo do plugin: cada hook aqui faz o papel do motor.
function stubs(on: any, opcoes: { abre?: boolean; lanca?: boolean; coreLanca?: boolean; cli?: (argv: string[]) => unknown } = {}): Stubs {
  const visto: Stubs = { argv: [], abertos: [], core: [], eventos: [] }
  on('process.run', async (_: unknown, e: any) => {
    visto.argv.push(e.argv ?? e)
    visto.eventos.push(e)
    const argv: string[] = e.argv ?? e
    const resposta: any = await (opcoes.cli ? opcoes.cli(argv) : LER)
    if (resposta?.__rejeita) throw new Error('process.run falhou')
    if (resposta?.__codigo !== undefined) return { value: { exitCode: resposta.__codigo, stdout: resposta.__stdout ?? '', stderr: 'erro' } }
    if (resposta?.__bruto !== undefined) return { value: { exitCode: 0, stdout: resposta.__bruto, stderr: '' } }
    return { value: { exitCode: 0, stdout: JSON.stringify(resposta), stderr: '' } }
  })
  on('ui.open', (_: unknown, e: unknown) => {
    visto.abertos.push(e)
    if (opcoes.lanca) throw new Error('ui.open falhou')
    return { value: { isPlaced: opcoes.abre !== false } }
  })
  on('command.run', (_: unknown, e: any) => {
    visto.core.push(`${e.args}|${e.origin?.kind}`)
    if (opcoes.coreLanca) throw new Error('núcleo falhou')
    return { text: 'CORE' }
  })
  return visto
}

test('abre com composer sem argumento: texto e Pane com o rótulo do fixture', async ($, on) => {
  const v = stubs(on)
  const r = await $.command.run(CHAMADA)
  expect(r.text).toContain('painel de configuração aberto')
  expect(v.abertos.length).toBe(1)
  expect(v.argv[0]?.[2]).toBe('ler')

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'aba:barra' })
  expect((await ui.find({ key: 'linha:barra.mostrar.sessao' }))?.props.label).toBe('Barra: mostrar id da sessão: desligado')
  expect(await ui.find({ type: 'Text', text: /Id da sessão/ })).toBeTruthy() // a seção já diz "mostrar na barra"
  await ui.unmount()
})

test('composer com argumento chama next', async ($, on) => {
  const v = stubs(on)
  const r = await $.command.run({ ...CHAMADA, args: 'guarda.teto5h 80' })
  expect(r.text).toBe('CORE')
  expect(v.core).toEqual(['guarda.teto5h 80|composer'])
  expect(v.abertos.length).toBe(0)
  expect(v.argv.length).toBe(0)
})

test('sdk (-p e Agent SDK) segue ao hook como composer e origem ausente (D1): config sem argumento chama next, sem abrir o painel nem lançar o CLI', async ($, on) => {
  const v = stubs(on)
  const r = await $.command.run({ ...CHAMADA, origin: { kind: 'sdk' } })
  expect(r.text).toBe('CORE')
  expect(v.core).toEqual(['|sdk'])
  expect(v.abertos.length).toBe(0)
  expect(v.argv).toEqual([])
  // O hook de cada comando recusa -p e SDK pelo entrypoint; o módulo só deixa seguir.
  for (const cmd of ['config', 'limites', 'aprender', 'liberar']) {
    v.core.length = 0
    const c = await $.command.run({ command: `hadouken:${cmd}`, args: '1h', origin: { kind: 'sdk' } } as any)
    expect(c.text, cmd).toBe('CORE')
    expect(v.core, cmd).toEqual(['1h|sdk'])
  }
  expect(v.argv).toEqual([])
})

test('T17: isPlaced false chama next', async ($, on) => {
  const v = stubs(on, { abre: false })
  const r = await $.command.run(CHAMADA)
  expect(r.text).toBe('CORE')
  expect(v.core).toEqual(['|composer'])
  expect(v.abertos.length).toBe(1)
})

test('catch: ui.open lança com composer segue ao núcleo', async ($, on) => {
  const v = stubs(on, { lanca: true })
  const r = await $.command.run(CHAMADA)
  expect(r.text).toBe('CORE')
  expect(v.abertos.length).toBe(1)
  expect(v.core).toEqual(['|composer'])
})

test('scheduled-trigger recusa pela origem (R-C7), sem chamar o núcleo', async ($, on) => {
  const v = stubs(on, { coreLanca: true })
  const r = await $.command.run({ ...CHAMADA, origin: { kind: 'scheduled-trigger' } })
  expect(r.text).toBe(RECUSA_ORIGEM)
  expect(v.core).toEqual([])
  expect(v.abertos.length).toBe(0)
})

// ---- Tarefa 4.4: o painel desenha e alterna booleano ----

const ITEM_APERTADO = { ...ITEM_TETO, id: 'guarda.teto7d', rotulo: 'Teto da semana', padrao: 90, valor: 95, aperto: 80 }
const lerCom = (itens: unknown[], versao = 'v1') => ({ ok: true, versao, itens, avisos: [] })
const comando = (argv: string[]) => argv[2]
const corpo = (argv: string[]) => JSON.parse(argv[3] ?? '{}')

// Abre o painel como o Enter do usuário e monta a aba da barra no terminal.
async function abrir($: any, aba = 'barra', surface: 'terminal' | 'desktop' | 'vscode' | 'mobile' = 'terminal', bodyColumns = 80) {
  await $.command.run(CHAMADA)
  const ui = await $.ui.mount({ ...PANE, surface, props: { ...PANE.props, bodyColumns } })
  await ui.press({ key: `aba:${aba}` })
  return ui
}

test('press em booleano chama gravar com o valor invertido e mostra gravado', async ($, on) => {
  let valor = false
  const v = stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'gravar') {
        valor = true
        return { ok: true, versao: 'v2', desfazer: { antes: {}, versaoDepois: 'v2', ate: 1 }, afrouxou: [] }
      }
      return lerCom([{ ...ITEM_SESSAO, valor }, ITEM_TETO], valor ? 'v2' : 'v1')
    },
  })
  const ui = await abrir($)
  expect((await ui.find({ key: 'linha:barra.mostrar.sessao' }))?.props.label).toContain('sessão: desligado')
  await ui.press({ key: 'linha:barra.mostrar.sessao' })

  const gravar = v.argv.find((a) => comando(a) === 'gravar')!
  expect(gravar[0]).toBe('node')
  expect(String(gravar[1]).endsWith('/src/painel-cli.js')).toBe(true)
  expect(corpo(gravar)).toEqual({ mudancas: { 'barra.mostrar.sessao': true }, versao: 'v1', superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'gravado' })).toBeTruthy()
  expect((await ui.find({ key: 'linha:barra.mostrar.sessao' }))?.props.label).toContain('sessão: ligado')
  await ui.unmount()
})

test('Enter numa lista de opções grava a próxima, e a última volta à primeira', async ($, on) => {
  const opcoes = { sistema: 'o do sistema', pt: 'português', en: 'inglês' }
  let valor = 'pt'
  const v = stubs(on, {
    cli: (argv) => {
      if (comando(argv) !== 'gravar') return lerCom([{ ...ITEM_SESSAO, id: 'geral.idioma', grupo: 'geral', rotulo: 'Idioma', tipo: 'opcao', opcoes, padrao: 'sistema', valor }])
      valor = corpo(argv).mudancas['geral.idioma']
      return { ok: true, versao: 'v1', desfazer: { antes: {}, versaoDepois: 'v1', ate: 1 }, afrouxou: [] }
    },
  })
  const ui = await abrir($)
  const linha = async () => (await ui.find({ key: 'linha:geral.idioma' }))?.props.label
  expect(await linha()).toBe('Idioma: português (padrão: o do sistema)')
  await ui.press({ key: 'linha:geral.idioma' })
  expect(await linha()).toBe('Idioma: inglês (padrão: o do sistema)')
  await ui.press({ key: 'linha:geral.idioma' })
  expect(await linha()).toBe('Idioma: o do sistema')
  expect(v.argv.filter((a) => comando(a) === 'gravar').map((a) => corpo(a).mudancas)).toEqual([{ 'geral.idioma': 'en' }, { 'geral.idioma': 'sistema' }])
  await ui.unmount()
})

for (const modo of ['rejeita', 'código 1', 'stdout que não é JSON'] as const) {
  test(`RF3/T3: process.run ${modo} → não gravado e valor relido do arquivo`, async ($, on) => {
    let gravou = false
    const v = stubs(on, {
      cli: (argv) => {
        if (comando(argv) === 'gravar') {
          gravou = true
          return modo === 'rejeita' ? { __rejeita: true } : modo === 'código 1' ? { __codigo: 1 } : { __bruto: 'isto não é json' }
        }
        // o arquivo nunca mudou: o valor lido segue false
        return lerCom([ITEM_SESSAO, ITEM_TETO])
      },
    })
    const ui = await abrir($)
    const lidasAntes = v.argv.filter((a) => comando(a) === 'ler').length
    await ui.press({ key: 'linha:barra.mostrar.sessao' })
    expect(gravou).toBe(true)
    expect(await ui.find({ type: 'Text', text: 'não gravado' })).toBeTruthy()
    expect(v.argv.filter((a) => comando(a) === 'ler').length).toBe(lidasAntes + 1)
    expect((await ui.find({ key: 'linha:barra.mostrar.sessao' }))?.props.label).toContain('sessão: desligado')
    await ui.unmount()
  })
}

test('T4: mudou → recarrega, mostra o valor novo e avisa; não regrava sozinho', async ($, on) => {
  let lidas = 0
  const v = stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'gravar') return { ok: false, motivo: 'mudou' }
      lidas += 1
      // depois do primeiro ler, outro gravador ligou a caixa
      return lerCom([{ ...ITEM_SESSAO, valor: lidas > 1 }, ITEM_TETO], lidas > 1 ? 'v9' : 'v1')
    },
  })
  const ui = await abrir($)
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  expect(await ui.find({ type: 'Text', text: 'o config.json mudou; valores recarregados' })).toBeTruthy()
  expect((await ui.find({ key: 'linha:barra.mostrar.sessao' }))?.props.label).toContain('sessão: ligado')
  expect(v.argv.filter((a) => comando(a) === 'gravar').length).toBe(1)
  await ui.unmount()
})

test('invalido: mostra o texto do primeiro erro', async ($, on) => {
  stubs(on, {
    cli: (argv) => (comando(argv) === 'gravar'
      ? { ok: false, motivo: 'invalido', erros: [{ id: 'barra.mostrar.sessao', texto: 'valor fora do permitido' }] }
      : LER),
  })
  const ui = await abrir($)
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  expect(await ui.find({ type: 'Text', text: 'valor fora do permitido' })).toBeTruthy()
  await ui.unmount()
})

test('semEfeito: nada é mostrado nem relido', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, semEfeito: true, versao: 'v1' } : LER) })
  const ui = await abrir($)
  const lidasAntes = v.argv.filter((a) => comando(a) === 'ler').length
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  expect(await ui.find({ type: 'Text', text: /gravado/ })).toBeUndefined()
  expect(v.argv.filter((a) => comando(a) === 'ler').length).toBe(lidasAntes)
  await ui.unmount()
})

test('T5: gravar que desfaz o aperto do aprendizado avisa na linha', async ($, on) => {
  const apertado = { ...ITEM_SESSAO, aperto: 3 }
  stubs(on, {
    cli: (argv) => (comando(argv) === 'gravar'
      ? { ok: true, versao: 'v2', desfazer: {}, afrouxou: ['barra.mostrar.sessao'] }
      : lerCom([apertado, ITEM_TETO])),
  })
  const ui = await abrir($)
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  expect(await ui.find({ type: 'Text', text: 'gravado; desfez o aperto do aprendizado neste item' })).toBeTruthy()
  await ui.unmount()
})

test('linha mostra padrão que difere, faixa e aperto; o inteiro abre o campo', async ($, on) => {
  stubs(on, { cli: () => lerCom([ITEM_SESSAO, ITEM_APERTADO, ITEM_TETO]) })
  const ui = await abrir($, 'cota')
  const teto = await ui.find({ key: 'linha:guarda.teto7d' })
  expect(teto?.props.label).toContain('95 %')
  expect(teto?.props.label).toContain('(padrão: 90 %)')
  expect(teto?.props.label).toContain('50–100')
  expect(teto?.props.label).toContain('apertado pelo aprendizado: 80 %')
  const igual = await ui.find({ key: 'linha:guarda.teto5h' })
  expect(igual?.props.label).not.toContain('apertado')
  await ui.unmount()
})

test('T12: painel estreito (30 colunas) mantém valor e estado inteiros na árvore', async ($, on) => {
  stubs(on, { cli: () => lerCom([ITEM_APERTADO]) })
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await abrir($, 'cota', surface, 30)
    const linha = await ui.find({ key: 'linha:guarda.teto7d' })
    expect(linha?.props.label).toBe('Teto da semana: 95 % (padrão: 90 %) 50–100 apertado pelo aprendizado: 80 %')
    await ui.unmount()
  }
})

test('T9: session.start com dados no estado relê o arquivo; sem dados não lê', async ($, on) => {
  const v = stubs(on)
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(v.argv.length).toBe(0)
  await $.command.run(CHAMADA)
  const antes = v.argv.length
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(v.argv.length).toBe(antes + 1)
  expect(comando(v.argv.at(-1)!)).toBe('ler')
})

// ---- Revisão da Fatia 4: origem, argumento, releitura e somente leitura ----

test('origem ausente sem argumento não abre: chama next', async ($, on) => {
  const v = stubs(on)
  const r = await $.command.run({ ...CHAMADA, origin: undefined })
  expect(r.text).toBe('CORE')
  expect(v.core).toEqual(['|undefined'])
  expect(v.abertos.length).toBe(0)
  expect(v.argv.length).toBe(0)
})

// O hook do núcleo não vê a origem e consumiria o aviso de config afrouxada: o Controle Remoto sem
// argumento vai à forma digitada do CLI (superfície mobile), que mostra a tabela e não consome (2ª auditoria, B).
for (const kind of ['bridge', 'unclassified'] as const) {
  test(`${kind} sem argumento não abre nem chama o núcleo: a forma digitada do CLI mostra a tabela`, async ($, on) => {
    const v = stubs(on, { cli: (argv) => (comando(argv) === 'digitado' ? { ok: true, texto: 'TABELA' } : LER) })
    const r = await $.command.run({ ...CHAMADA, origin: { kind } })
    expect(r.text).toBe('TABELA')
    expect(v.core).toEqual([])
    expect(v.abertos.length).toBe(0)
    expect(v.argv.map(comando)).toEqual(['digitado'])
    expect(corpo(v.argv[0]!)).toEqual({ comando: 'config', args: '', superficie: 'mobile' })
  })
}

test('composer sem o campo args não abre: chama next', async ($, on) => {
  const v = stubs(on)
  const r = await $.command.run({ command: 'hadouken:config', origin: { kind: 'composer' } } as any)
  expect(r.text).toBe('CORE')
  expect(v.abertos.length).toBe(0)
})

test('argumento só com espaços abre o painel', async ($, on) => {
  const v = stubs(on)
  const r = await $.command.run({ ...CHAMADA, args: '   ' })
  expect(r.text).toContain('painel de configuração aberto')
  expect(v.abertos.length).toBe(1)
})

for (const kind of ['bridge', 'peer'] as const) {
  test(`catch: falha com ${kind} recusa e o argumento não aparece no texto`, async ($, on) => {
    // bridge sem argumento chama o núcleo, que lança; peer recusa antes (R-C7).
    const v = stubs(on, { coreLanca: true })
    const r = await $.command.run({ ...CHAMADA, args: kind === 'bridge' ? '' : 'SEGREDO', origin: { kind } })
    expect(r.text).toBe(kind === 'bridge' ? RECUSA_ERRO : RECUSA_ORIGEM)
    expect(r.text).not.toContain('SEGREDO')
    expect(v.abertos.length).toBe(0)
  })
}

for (const [nome, origin] of [['sdk', { kind: 'sdk' }], ['origem ausente', undefined]] as const) {
  test(`catch: handler lança com ${nome} segue ao núcleo`, async ($, on) => {
    const v = stubs(on)
    // sem o campo args, e.args.trim() lança dentro do handler.
    const r = await $.command.run({ command: 'hadouken:config', origin } as any)
    expect(r.text).toBe('CORE')
    expect(v.core.length).toBe(1)
    expect(v.abertos.length).toBe(0)
  })
}

test('gravou e a releitura falha: avisa para reabrir o painel', async ($, on) => {
  let gravou = false
  stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'gravar') {
        gravou = true
        return { ok: true, versao: 'v2', desfazer: {}, afrouxou: [] }
      }
      return gravou ? { __codigo: 1 } : LER
    },
  })
  const ui = await abrir($)
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  expect(await ui.find({ type: 'Text', text: 'gravado; não consegui reler, reabra o painel' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^gravado$/ })).toBeUndefined()
  await ui.unmount()
})

test('ler sem itens (ok sem array) não abre o painel', async ($, on) => {
  const v = stubs(on, { cli: () => ({ ok: true, versao: 'v1' }) })
  const r = await $.command.run(CHAMADA)
  expect(r.text).toBe('CORE')
  expect(v.abertos.length).toBe(0)
})

test('releitura que devolve ok sem itens após gravar: avisa para reabrir', async ($, on) => {
  let gravou = false
  stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'gravar') {
        gravou = true
        return { ok: true, versao: 'v2', desfazer: {}, afrouxou: [] }
      }
      return gravou ? { ok: true } : LER
    },
  })
  const ui = await abrir($)
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  expect(await ui.find({ type: 'Text', text: 'gravado; não consegui reler, reabra o painel' })).toBeTruthy()
  await ui.unmount()
})

// ---- Tarefa 5.2: painel completo ----

const ITEM_ROT = {
  id: 'roteamento.negarN1', grupo: 'roteamento', rotulo: 'Negar N1', unidade: '', tipo: 'booleano',
  min: null, max: null, padrao: true, valor: true, aperto: null,
}
const ITEM_SAUDE = {
  id: 'saude.ram.alerta', grupo: 'saude', rotulo: 'Alerta de RAM', unidade: '%', tipo: 'inteiro',
  min: 50, max: 99, padrao: 90, valor: 90, aperto: null,
}
const ITEM_APR = {
  id: 'aprendizado.ligado', grupo: 'aprendizado', rotulo: 'Aprendizado ligado', unidade: '', tipo: 'booleano',
  min: null, max: null, padrao: true, valor: false, aperto: null,
}
const AGENTES = [
  { nome: 'revisor', model: 'sonnet', effort: 'high', ativo: true, padrao: { model: 'sonnet', effort: 'high' }, subida: null },
  { nome: 'busca', model: 'haiku', effort: 'low', ativo: true, padrao: { model: 'haiku', effort: 'low' }, subida: 'sonnet' },
]
const SUBIDAS = [{ agente: 'Explore', familia: 'opus' }, { agente: 'busca', familia: 'sonnet' }]
const COMPLETO = (extra: Record<string, unknown> = {}, itens: unknown[] = [ITEM_SESSAO, ITEM_TETO, ITEM_APERTADO, ITEM_ROT, ITEM_SAUDE, ITEM_APR]) => ({
  ok: true, versao: 'v1', itens, avisos: [], agentes: AGENTES, subidas: SUBIDAS,
  janela: { texto: null, aviso: null }, aprendizado: { ligado: false }, modo: { leve: false, ateMs: null }, ...extra,
})
const TOKEN = { antes: { 'guarda.teto5h': 90 }, versaoDepois: 'v2', ate: 9_999_999_999_999 }
const hhmm = (ms: number) => `${String(new Date(ms).getHours()).padStart(2, '0')}:${String(new Date(ms).getMinutes()).padStart(2, '0')}`
const chamadas = (v: Stubs, nome: string) => v.argv.filter((a) => comando(a) === nome)
// Remover uma subida são dois passos: abrir a linha e apertar o botão que diz o que faz.
const removerSubida = async (ui: any, nome: string) => {
  await ui.press({ key: `subida-remover:${nome}` })
  await ui.press({ key: `subida-confirmar:${nome}` })
}

test('inteiro: o Enter abre o campo; submit grava; abc mostra a faixa sem chamar o CLI (T7)', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] } : COMPLETO()) })
  const ui = await abrir($, 'cota')
  expect(await ui.find({ key: 'campo:guarda.teto5h' })).toBeUndefined()
  await ui.press({ key: 'linha:guarda.teto5h' })
  expect(await ui.find({ key: 'campo:guarda.teto5h' })).toBeTruthy()

  for (const texto of ['abc', '', '12345', '8.5', '-3']) {
    await ui.input({ key: 'campo:guarda.teto5h', text: texto })
    expect((await ui.find({ type: 'Text', text: /50.*100/ }))?.text).toContain('50')
  }
  expect(chamadas(v, 'gravar').length).toBe(0)

  await ui.input({ key: 'campo:guarda.teto5h', text: '85' })
  expect(corpo(chamadas(v, 'gravar')[0]!)).toEqual({ mudancas: { 'guarda.teto5h': 85 }, versao: 'v1', superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'gravado' })).toBeTruthy()
  expect(await ui.find({ key: 'campo:guarda.teto5h' })).toBeUndefined()
  await ui.unmount()
})

test('T5: inteiro apertado pelo aprendizado, gravar que afrouxa avisa "desfez o aperto"', async ($, on) => {
  const v = stubs(on, {
    cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: ['guarda.teto7d'] } : COMPLETO()),
  })
  const ui = await abrir($, 'cota')
  await ui.press({ key: 'linha:guarda.teto7d' })
  await ui.input({ key: 'campo:guarda.teto7d', text: '99' })
  expect(corpo(chamadas(v, 'gravar')[0]!).mudancas).toEqual({ 'guarda.teto7d': 99 })
  expect(await ui.find({ type: 'Text', text: 'gravado; desfez o aperto do aprendizado neste item' })).toBeTruthy()
  await ui.unmount()
})

test('par cruzado: CLI devolve invalido → texto do erro na linha', async ($, on) => {
  stubs(on, {
    cli: (argv) => (comando(argv) === 'gravar'
      ? { ok: false, motivo: 'invalido', erros: [{ id: 'guarda.teto5h', texto: 'o amarelo deve ficar abaixo do vermelho' }] }
      : COMPLETO()),
  })
  const ui = await abrir($, 'cota')
  await ui.press({ key: 'linha:guarda.teto5h' })
  await ui.input({ key: 'campo:guarda.teto5h', text: '95' })
  expect(await ui.find({ type: 'Text', text: 'o amarelo deve ficar abaixo do vermelho' })).toBeTruthy()
  await ui.unmount()
})

test('padrão: padrao:<id> só quando difere; padrao-tudo e padrao:<id> chamam o CLI', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'padrao' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] } : COMPLETO({}, [ITEM_SESSAO, ITEM_TETO, ITEM_SAUDE])) })
  const ui = await abrir($, 'cota')
  expect(await ui.find({ key: 'padrao:guarda.teto5h' })).toBeUndefined() // só com a linha aberta
  await ui.press({ key: 'linha:guarda.teto5h' })
  expect(await ui.find({ key: 'padrao:guarda.teto5h' })).toBeTruthy() // 80 ≠ 90
  await ui.press({ key: 'padrao:guarda.teto5h' })
  expect(corpo(chamadas(v, 'padrao')[0]!)).toEqual({ ids: ['guarda.teto5h'], versao: 'v1', superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'gravado' })).toBeTruthy()
  await ui.press({ key: 'padrao-tudo' })
  expect(corpo(chamadas(v, 'padrao')[1]!)).toEqual({ versao: 'v1', superficie: 'terminal' })
  await ui.press({ key: 'aba:saude' })
  await ui.press({ key: 'linha:saude.ram.alerta' })
  expect(await ui.find({ key: 'campo:saude.ram.alerta' })).toBeTruthy()
  expect(await ui.find({ key: 'padrao:saude.ram.alerta' })).toBeUndefined() // já no padrão
  await ui.unmount()
})

test('padrão: com tudo no padrão não há botão padrao-tudo', async ($, on) => {
  stubs(on, { cli: () => COMPLETO({}, [ITEM_SESSAO]) })
  const ui = await abrir($, 'barra')
  expect(await ui.find({ key: 'padrao-tudo' })).toBeUndefined()
  await ui.unmount()
})

test('desfazer: aparece com token, chama o CLI com ele e some; mudou → texto do RF4', async ($, on) => {
  const v = stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'gravar') return { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] }
      if (comando(argv) === 'desfazer') return corpo(argv).token.ate === 1 ? { ok: false, motivo: 'mudou' } : { ok: true, versao: 'v3' }
      return COMPLETO()
    },
  })
  const ui = await abrir($, 'cota')
  expect(await ui.find({ key: 'desfazer' })).toBeUndefined()
  await ui.press({ key: 'linha:guarda.teto5h' })
  await ui.input({ key: 'campo:guarda.teto5h', text: '85' })
  expect(await ui.find({ key: 'desfazer' })).toBeTruthy()
  await ui.press({ key: 'desfazer' })
  expect(corpo(chamadas(v, 'desfazer')[0]!)).toEqual({ token: TOKEN, superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'desfeito' })).toBeTruthy()
  expect(await ui.find({ key: 'desfazer' })).toBeUndefined()
  await ui.unmount()
})

test('RF4: token vencido ou de outro estado → "desfazer não vale mais"; nada gravado', async ($, on) => {
  stubs(on, {
    cli: (argv) => (comando(argv) === 'gravar'
      ? { ok: true, versao: 'v2', desfazer: { ...TOKEN, ate: 1 }, afrouxou: [] }
      : comando(argv) === 'desfazer' ? { ok: false, motivo: 'mudou' } : COMPLETO()),
  })
  const ui = await abrir($, 'cota')
  await ui.press({ key: 'linha:guarda.teto5h' })
  await ui.input({ key: 'campo:guarda.teto5h', text: '85' })
  await ui.press({ key: 'desfazer' })
  expect(await ui.find({ type: 'Text', text: 'desfazer não vale mais: o config.json mudou ou passaram 15 min' })).toBeTruthy()
  expect(await ui.find({ key: 'desfazer' })).toBeUndefined()
  await ui.unmount()
})

test('RF4: hot reload (session.start de novo) mantém o token e relê os dados (T9)', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] } : COMPLETO()) })
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  const ui = await abrir($, 'cota')
  await ui.press({ key: 'linha:guarda.teto5h' })
  await ui.input({ key: 'campo:guarda.teto5h', text: '85' })
  const lidas = chamadas(v, 'ler').length
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(chamadas(v, 'ler').length).toBe(lidas + 1)
  expect(await ui.find({ key: 'desfazer' })).toBeTruthy()
  await ui.unmount()
})

test('agente: select opus em revisor chama agente { nome, escolha: { model } } e mostra o anterior', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'agente' ? { ok: true, versao: 'v2' } : COMPLETO()) })
  const ui = await abrir($, 'modelos')
  expect(await ui.find({ key: 'agente-modelo:revisor' })).toBeUndefined()
  await ui.press({ key: 'agente:revisor' })
  expect(await ui.find({ key: 'agente-modelo:revisor' })).toBeTruthy()
  await ui.select({ key: 'agente-modelo:revisor', value: 'opus' })
  expect(corpo(chamadas(v, 'agente')[0]!)).toEqual({ nome: 'revisor', escolha: { model: 'opus' }, versao: 'v1', superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'gravado (antes: sonnet high)' })).toBeTruthy()
  await ui.select({ key: 'agente-effort:revisor', value: 'max' })
  expect(corpo(chamadas(v, 'agente')[1]!)).toEqual({ nome: 'revisor', escolha: { effort: 'max' }, versao: 'v1', superficie: 'terminal' })
  await ui.press({ key: 'agente:busca' })
  expect(await ui.find({ key: 'agente-modelo:revisor' })).toBeUndefined() // um aberto por vez
  await ui.select({ key: 'agente-modelo:busca', value: 'off' })
  expect(corpo(chamadas(v, 'agente')[2]!)).toEqual({ nome: 'busca', escolha: { model: 'off' }, versao: 'v1', superficie: 'terminal' })
  await ui.select({ key: 'agente-modelo:busca', value: 'padrao' })
  expect(corpo(chamadas(v, 'agente')[3]!).escolha).toEqual({ model: 'padrao' })
  await ui.unmount()
})

test('agente: modelo, effort e estado aparecem na linha; desligado mostra off', async ($, on) => {
  const agentes = [{ ...AGENTES[0], model: 'opus', ativo: false }, AGENTES[1]]
  stubs(on, { cli: () => COMPLETO({ agentes }) })
  const ui = await abrir($, 'modelos')
  const linha = await ui.find({ key: 'agente:revisor' })
  expect(linha?.props.label).toContain('revisor')
  expect(linha?.props.label).toContain('opus high')
  expect(linha?.props.label).toContain('desligado')
  expect(linha?.props.label).toContain('(padrão: sonnet high)')
  await ui.unmount()
})

test('agente: erro do CLI → não gravado e relê', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'agente' ? { __codigo: 1 } : COMPLETO()) })
  const ui = await abrir($, 'modelos')
  const antes = chamadas(v, 'ler').length
  await ui.press({ key: 'agente:revisor' })
  await ui.select({ key: 'agente-modelo:revisor', value: 'opus' })
  expect(await ui.find({ type: 'Text', text: 'não gravado' })).toBeTruthy()
  expect(chamadas(v, 'ler').length).toBe(antes + 1)
  await ui.unmount()
})

test('subida: a lista "subidas aprovadas" mostra Explore e busca; remover Explore chama subida-remover', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'subida-remover' ? { ok: true, versao: 'v2' } : COMPLETO()) })
  const ui = await abrir($, 'modelos')
  expect(await ui.find({ type: 'Text', text: 'Subidas aprovadas' })).toBeTruthy()
  expect((await ui.find({ key: 'subida-remover:Explore' }))?.props.label).toBe('Explore: opus')
  expect((await ui.find({ key: 'subida-remover:busca' }))?.props.label).toBe('busca: sonnet')
  await removerSubida(ui, 'Explore')
  expect(corpo(chamadas(v, 'subida-remover')[0]!)).toEqual({ agente: 'Explore', versao: 'v1', superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'subida de Explore removida (antes: opus)' })).toBeTruthy()
  await ui.unmount()
})

test('subida do aprendizado (chave hadouken:mecanico): o botão da linha manda a chave que existe no arquivo (auditoria v0.7.0, achado 4)', async ($, on) => {
  const agentes = [...AGENTES, { nome: 'mecanico', model: 'haiku', effort: 'low', ativo: true, padrao: { model: 'haiku', effort: 'low' }, subida: 'sonnet', subidaChave: 'hadouken:mecanico' }]
  const subidas = [{ agente: 'hadouken:mecanico', familia: 'sonnet' }]
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'subida-remover' ? { ok: true, versao: 'v2' } : COMPLETO({ agentes, subidas })) })
  const ui = await abrir($, 'modelos')
  expect((await ui.find({ key: 'agente:mecanico' }))?.props.label).toContain('subida: sonnet')
  await removerSubida(ui, 'hadouken:mecanico')
  expect(corpo(chamadas(v, 'subida-remover')[0]!)).toEqual({ agente: 'hadouken:mecanico', versao: 'v1', superficie: 'terminal' })
  await ui.unmount()
})

test('subida: o agente da paleta com subida a diz na própria linha e tem o remover na lista de subidas; sem subida, não', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'subida-remover' ? { ok: true, versao: 'v2' } : COMPLETO()) })
  const ui = await abrir($, 'modelos')
  expect(await ui.find({ key: 'subida-remover:revisor' })).toBeUndefined()
  expect((await ui.find({ key: 'agente:busca' }))?.props.label).toContain('subida: sonnet')
  await removerSubida(ui, 'busca')
  expect(corpo(chamadas(v, 'subida-remover')[0]!)).toEqual({ agente: 'busca', versao: 'v1', superficie: 'terminal' })
  await ui.unmount()
})

test('janela: mostra a atual; submit chama janela; off; inválida mostra o uso', async ($, on) => {
  let ultimo = ''
  const v = stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'janela') {
        ultimo = corpo(argv).texto
        return ultimo === 'xpto' ? { ok: false, motivo: 'invalido' } : { ok: true, versao: 'v2' }
      }
      return COMPLETO({ janela: { texto: 'seg–sex 09:00–21:00', aviso: null } })
    },
  })
  const ui = await abrir($, 'cota')
  expect((await ui.find({ key: 'linha:janela' }))?.props.label).toBe('Janela: seg–sex 09:00–21:00')
  expect(await ui.find({ key: 'janela' })).toBeUndefined()
  await ui.press({ key: 'linha:janela' })
  await ui.input({ key: 'janela', text: 'seg-sex 9-21' })
  expect(corpo(chamadas(v, 'janela')[0]!)).toEqual({ texto: 'seg-sex 9-21', versao: 'v1', superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'gravado (antes: seg–sex 09:00–21:00)' })).toBeTruthy()
  expect(await ui.find({ key: 'janela' })).toBeUndefined() // gravou: o campo fecha
  await ui.press({ key: 'linha:janela' })
  await ui.input({ key: 'janela', text: 'xpto' })
  expect(await ui.find({ type: 'Text', text: /janela inválida/ })).toBeTruthy()
  expect((await ui.find({ type: 'Text', text: /janela inválida/ }))?.text).not.toContain('xpto')
  await ui.input({ key: 'janela', text: 'off' })
  expect(corpo(chamadas(v, 'janela')[2]!).texto).toBe('off')
  await ui.unmount()
})

test('aprendizado: 1º Enter arma, 2º chama o CLI com timeoutMs 600000', async ($, on) => {
  let ligado = false
  const v = stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'aprendizado') {
        ligado = true
        return { ok: true }
      }
      return COMPLETO({ aprendizado: { ligado } }, [ligado ? { ...ITEM_APR, valor: true } : ITEM_APR])
    },
  })
  const ui = await abrir($, 'qualidade')
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(chamadas(v, 'aprendizado').length).toBe(0)
  expect(await ui.find({ type: 'Text', text: /baixa o coletor e grava no settings\.json — Enter de novo confirma/ })).toBeTruthy()
  await ui.press({ key: 'linha:aprendizado.ligado' })
  const chamada = v.eventos.find((e) => comando(e.argv) === 'aprendizado')
  expect(corpo(chamada.argv)).toEqual({ ligar: true, superficie: 'terminal' })
  expect(chamada.init.timeoutMs).toBe(600000)
  expect((await ui.find({ key: 'linha:aprendizado.ligado' }))?.props.label).toContain('ligado')
  await ui.unmount()
})

test('aprendizado: outro press desarma; falha do CLI (T11) avisa e o estado segue o do arquivo', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'aprendizado' ? { ok: false, motivo: 'erro' } : COMPLETO()) })
  const ui = await abrir($, 'qualidade')
  await ui.press({ key: 'linha:aprendizado.ligado' })
  await ui.press({ key: 'aba:barra' })
  await ui.press({ key: 'aba:qualidade' })
  await ui.press({ key: 'linha:aprendizado.ligado' }) // arma de novo: não chama
  expect(chamadas(v, 'aprendizado').length).toBe(0)
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(chamadas(v, 'aprendizado').length).toBe(1)
  expect(await ui.find({ type: 'Text', text: 'não ligou o aprendizado; segue desligado' })).toBeTruthy()
  expect((await ui.find({ key: 'linha:aprendizado.ligado' }))?.props.label).toContain('desligado')
  await ui.unmount()
})

test('modo leve: botão na aba Saúde; ligado mostra "até HH:MM"; press desliga', async ($, on) => {
  const ateMs = Date.now() + 3 * 3_600_000
  let leve = true
  const v = stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'modo') {
        leve = false
        return { ok: true, ateMs: null }
      }
      return COMPLETO({ modo: leve ? { leve: true, ateMs } : { leve: false, ateMs: null } })
    },
  })
  const ui = await abrir($, 'saude')
  expect((await ui.find({ key: 'modo-leve' }))?.props.label).toContain(`até ${hhmm(ateMs)}`)
  await ui.press({ key: 'modo-leve' })
  expect(corpo(chamadas(v, 'modo')[0]!)).toEqual({ leve: false, superficie: 'terminal' })
  expect((await ui.find({ key: 'modo-leve' }))?.props.label).toContain('desligado')
  await ui.press({ key: 'modo-leve' })
  expect(corpo(chamadas(v, 'modo')[1]!)).toEqual({ leve: true, superficie: 'terminal' })
  await ui.unmount()
})

test('abas agentes e janela aparecem com os dados', async ($, on) => {
  stubs(on, { cli: () => COMPLETO() })
  const ui = await abrir($, 'barra')
  expect(await ui.find({ key: 'aba:modelos' })).toBeTruthy()
  expect(await ui.find({ key: 'aba:cota' })).toBeTruthy()
  await ui.unmount()
})

test('sem os campos novos (leitura sem agentes e janela) o painel segue sem as linhas deles', async ($, on) => {
  stubs(on, { cli: () => LER })
  const ui = await abrir($, 'barra')
  expect(await ui.find({ key: 'aba:modelos' })).toBeUndefined()
  await ui.press({ key: 'aba:cota' })
  expect(await ui.find({ key: 'linha:guarda.teto5h' })).toBeTruthy()
  expect(await ui.find({ key: 'linha:janela' })).toBeUndefined()
  await ui.press({ key: 'aba:barra' })
  expect(await ui.find({ key: 'linha:barra.mostrar.sessao' })).toBeTruthy()
  await ui.unmount()
})

// ---- Fatia 5, revisão: foco, aprendizado em andamento, desfazer, motivos ----

test('abre o painel com foco e Esc fecha; a busca leva autoFocus, as abas e as linhas não', async ($, on) => {
  const v = stubs(on, { cli: () => COMPLETO() })
  const ui = await abrir($, 'barra')
  expect(v.abertos[0]).toMatchObject({ id: PAINEL, focus: true, closeOnEscape: true })
  expect((await ui.find({ type: 'Input' }))?.props.autoFocus).toBe(true)
  expect((await ui.find({ key: 'aba:barra' }))?.props.autoFocus).toBeUndefined()
  expect((await ui.find({ key: 'aba:cota' }))?.props.autoFocus).toBeUndefined()
  expect((await ui.find({ key: 'linha:barra.mostrar.sessao' }))?.props.autoFocus).toBeUndefined()
  await ui.unmount()
})

test('aprendizado: Enter repetido com o CLI rodando chama uma vez e diz aguarde; depois de ligar, um Enter só arma', async ($, on) => {
  let ligado = false
  let termina: () => void = () => {}
  const v = stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'aprendizado') {
        return new Promise((ok) => {
          termina = () => {
            ligado = true
            ok({ ok: true })
          }
        })
      }
      return COMPLETO({ aprendizado: { ligado } }, [ligado ? { ...ITEM_APR, valor: true } : ITEM_APR])
    },
  })
  const ui = await abrir($, 'qualidade')
  await ui.press({ key: 'linha:aprendizado.ligado' }) // arma
  const rodando = ui.press({ key: 'linha:aprendizado.ligado' }) // confirma: o CLI fica pendente
  await new Promise((r) => setTimeout(r, 20))
  // 3º e 4º Enter com o CLI ainda rodando: sem o guarda, o 4º confirmaria de novo (2ª chamada pendente).
  await Promise.race([
    (async () => {
      await ui.press({ key: 'linha:aprendizado.ligado' })
      await ui.press({ key: 'linha:aprendizado.ligado' })
    })(),
    new Promise((r) => setTimeout(r, 1000)),
  ])
  expect(chamadas(v, 'aprendizado').length).toBe(1)
  expect(await ui.find({ type: 'Text', text: 'aguarde: o aprendizado está mudando' })).toBeTruthy()
  termina()
  await rodando
  expect((await ui.find({ key: 'linha:aprendizado.ligado' }))?.props.label).toContain('ligado')
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(chamadas(v, 'aprendizado').length).toBe(1)
  expect(await ui.find({ type: 'Text', text: /tira o coletor do settings\.json — Enter de novo confirma/ })).toBeTruthy()
  await ui.unmount()
})

test('aprendizado: falha do CLI libera o botão (executando volta a false, armado a null)', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'aprendizado' ? { __rejeita: true } : COMPLETO()) })
  const ui = await abrir($, 'qualidade')
  await ui.press({ key: 'linha:aprendizado.ligado' })
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(chamadas(v, 'aprendizado').length).toBe(1)
  await ui.press({ key: 'linha:aprendizado.ligado' }) // arma de novo, não é "aguarde"
  expect(await ui.find({ type: 'Text', text: /baixa o coletor e grava no settings\.json — Enter de novo confirma/ })).toBeTruthy()
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(chamadas(v, 'aprendizado').length).toBe(2)
  await ui.unmount()
})

for (const [motivo, texto] of [
  ['download', 'não ligou o aprendizado; segue desligado (o download do coletor falhou)'],
  ['ocupado', 'não ligou o aprendizado; segue desligado (outra operação do aprendizado está em andamento; tente de novo)'],
  ['SEGREDO90', 'não ligou o aprendizado; segue desligado'],
] as const) {
  test(`aprendizado: motivo ${motivo} do CLI vira texto fixo; o que não é conhecido fica só no texto base`, async ($, on) => {
    stubs(on, { cli: (argv) => (comando(argv) === 'aprendizado' ? { ok: false, motivo } : COMPLETO()) })
    const ui = await abrir($, 'qualidade')
    await ui.press({ key: 'linha:aprendizado.ligado' })
    await ui.press({ key: 'linha:aprendizado.ligado' })
    expect(await ui.find({ type: 'Text', text: texto })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /SEGREDO90/ })).toBeUndefined()
    await ui.unmount()
  })
}

test('aprendizado: desligar com o registro que ficou mostra a falha e o estado do arquivo', async ($, on) => {
  const v = stubs(on, {
    cli: (argv) => (comando(argv) === 'aprendizado'
      ? { ok: false, motivo: 'registro' }
      : COMPLETO({ aprendizado: { ligado: true } }, [{ ...ITEM_APR, valor: true }])),
  })
  const ui = await abrir($, 'qualidade')
  await ui.press({ key: 'linha:aprendizado.ligado' })
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(corpo(chamadas(v, 'aprendizado')[0]!)).toEqual({ ligar: false, superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'não desligou o aprendizado; segue ligado (o registro do aprendizado não saiu da pasta de dados)' })).toBeTruthy()
  await ui.unmount()
})

test('desfazer: gravação de agente, janela ou subida tira o botão; modo leve mantém', async ($, on) => {
  const v = stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'gravar') return { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] }
      if (['agente', 'janela', 'subida-remover'].includes(comando(argv) ?? '')) return { ok: true, versao: 'v3' }
      if (comando(argv) === 'modo') return { ok: true, ateMs: null }
      return COMPLETO()
    },
  })
  const ui = await abrir($, 'cota')
  const comToken = async () => {
    await ui.press({ key: 'aba:cota' })
    await ui.press({ key: 'linha:guarda.teto5h' })
    await ui.input({ key: 'campo:guarda.teto5h', text: '85' })
    expect(await ui.find({ key: 'desfazer' })).toBeTruthy()
  }
  await comToken()
  await ui.press({ key: 'aba:saude' })
  await ui.press({ key: 'modo-leve' })
  expect(await ui.find({ key: 'desfazer' })).toBeTruthy()
  await ui.press({ key: 'aba:modelos' })
  await ui.press({ key: 'agente:revisor' })
  await ui.select({ key: 'agente-modelo:revisor', value: 'opus' })
  expect(await ui.find({ key: 'desfazer' })).toBeUndefined()
  await comToken()
  await ui.press({ key: 'aba:modelos' })
  await removerSubida(ui, 'busca')
  expect(await ui.find({ key: 'desfazer' })).toBeUndefined()
  await comToken()
  await ui.press({ key: 'aba:cota' })
  await ui.press({ key: 'linha:janela' })
  await ui.input({ key: 'janela', text: 'off' })
  expect(await ui.find({ key: 'desfazer' })).toBeUndefined()
  expect(chamadas(v, 'gravar').length).toBe(3)
  await ui.unmount()
})

// ---- Fatia 6: R-C7 nos quatro comandos e a superfície no painel ----

// As 16 kinds de PromptOrigin dos tipos da 2.1.340 (spec §0.5-5), mais uma desconhecida.
const KINDS = [
  'composer', 'bridge', 'sdk', 'task-notification', 'scheduled-trigger', 'peer', 'peer-send-message', 'projects-relay',
  'channel', 'coordinator', 'observer', 'observer-activity', 'auto-continuation', 'unclassified', 'slack-ping', 'plugin', 'xpto',
] as const
const SEGUE = ['composer', 'sdk', undefined]
const REMOTO = ['bridge', 'unclassified']
const TEXTO_CLI = 'TEXTO-DO-CLI'
const SO_APERTA = (argv: string[]) => (comando(argv) === 'digitado' ? { ok: true, texto: TEXTO_CLI } : LER)

test('R-C7: 16 kinds + desconhecida + ausente × 4 comandos × argumentos', async ($, on) => {
  expect(KINDS.length).toBe(17)
  // Os hooks só se registram antes do primeiro $: um stub para o teste, zerado a cada chamada.
  const v = stubs(on, { cli: SO_APERTA })
  for (const origem of [...KINDS, undefined] as const) {
    const origin = origem === undefined ? undefined : { kind: origem }
    const classe = SEGUE.includes(origem) ? 'segue' : REMOTO.includes(origem as string) ? 'remoto' : 'recusa'
    const rodar = async (cmd: string, args: string) => {
      v.argv.length = 0
      v.core.length = 0
      v.abertos.length = 0
      const r = await $.command.run({ command: `hadouken:${cmd}`, args, origin } as any)
      const digitados = v.argv.filter((a) => comando(a) === 'digitado').map((a) => corpo(a))
      return { r, v: { argv: [...v.argv], core: [...v.core], abertos: [...v.abertos] }, digitados }
    }
    const rotulo = `${origem} (${classe})`

    // config sem argumento: composer abre o painel; sdk e ausente seguem; bridge/unclassified mostram a tabela pelo CLI.
    const c0 = await rodar('config', '')
    if (classe === 'recusa') expect(c0.r.text, rotulo).toBe(RECUSA_ORIGEM)
    else if (origem === 'composer') expect(c0.v.abertos.length, rotulo).toBe(1)
    else if (classe === 'remoto') {
      expect(c0.r.text, rotulo).toBe(TEXTO_CLI)
      expect(c0.digitados, rotulo).toEqual([{ comando: 'config', args: '', superficie: 'mobile' }])
      expect(c0.v.core, rotulo).toEqual([])
    } else expect(c0.r.text, rotulo).toBe('CORE')
    if (classe !== 'remoto') expect(c0.digitados, rotulo).toEqual([])

    // config e limites com argumento.
    for (const cmd of ['config', 'limites'] as const) {
      const c1 = await rodar(cmd, 'guarda.teto5h 95')
      if (classe === 'segue') {
        expect(c1.r.text, `${cmd} ${rotulo}`).toBe('CORE')
        expect(c1.digitados).toEqual([])
      } else if (classe === 'remoto') {
        expect(c1.r.text, `${cmd} ${rotulo}`).toBe(TEXTO_CLI)
        expect(c1.digitados, `${cmd} ${rotulo}`).toEqual([{ comando: cmd, args: 'guarda.teto5h 95', superficie: 'mobile' }])
        expect(c1.v.core, `${cmd} ${rotulo}`).toEqual([])
      } else {
        expect(c1.r.text, `${cmd} ${rotulo}`).toBe(RECUSA_ORIGEM)
        expect(c1.v.argv, `${cmd} ${rotulo}`).toEqual([])
        expect(c1.v.core, `${cmd} ${rotulo}`).toEqual([])
      }
    }

    // aprender: status e sem argumento passam no remoto; o resto, não.
    for (const args of ['', 'status', 'ligar', 'desligar']) {
      const a = await rodar('aprender', args)
      const esperado = classe === 'recusa' ? RECUSA_ORIGEM : classe === 'remoto' && !['', 'status'].includes(args) ? RECUSA_REMOTO : 'CORE'
      expect(a.r.text, `aprender ${JSON.stringify(args)} ${rotulo}`).toBe(esperado)
      expect(a.v.core.length, `aprender ${JSON.stringify(args)} ${rotulo}`).toBe(esperado === 'CORE' ? 1 : 0)
    }

    // liberar: só segue.
    const l = await rodar('liberar', '1h')
    expect(l.r.text, `liberar ${rotulo}`).toBe(classe === 'recusa' ? RECUSA_ORIGEM : classe === 'remoto' ? RECUSA_REMOTO : 'CORE')
    expect(l.v.core.length, `liberar ${rotulo}`).toBe(classe === 'segue' ? 1 : 0)
  }
})

test('R-C7: o argumento da forma digitada nunca volta no texto de recusa', async ($, on) => {
  stubs(on, { cli: SO_APERTA })
  for (const cmd of ['config', 'limites', 'aprender', 'liberar']) {
    for (const kind of ['scheduled-trigger', 'peer', 'xpto', 'bridge']) {
      const r = await $.command.run({ command: `hadouken:${cmd}`, args: 'guarda.teto5h 99 SEGREDO', origin: { kind } } as any)
      expect(r.text).not.toContain('SEGREDO')
    }
  }
})

test('R-C7: remoto com o CLI falhando (rejeita, código 1, stdout lixo, ok false) recusa com RECUSA_ERRO', async ($, on) => {
  let falha: unknown = null
  stubs(on, { cli: () => falha })
  for (const f of [{ __rejeita: true }, { __codigo: 1 }, { __bruto: 'não é json' }, { ok: false, motivo: 'invalido' }] as const) {
    falha = f
    for (const cmd of ['config', 'limites']) {
      const r = await $.command.run({ command: `hadouken:${cmd}`, args: 'guarda.teto5h 95', origin: { kind: 'bridge' } } as any)
      expect(r.text, `${cmd} ${JSON.stringify(falha)}`).toBe(RECUSA_ERRO)
    }
  }
})

test('catch (P14): hook que lança com bridge recusa; com composer, sdk e ausente segue ao núcleo', async ($, on) => {
  stubs(on)
  // sem o campo args, e.args.trim() lança dentro do handler de config e de aprender.
  for (const cmd of ['config', 'aprender']) {
    for (const [origin, esperado] of [[{ kind: 'bridge' }, RECUSA_ERRO], [{ kind: 'unclassified' }, RECUSA_ERRO], [{ kind: 'composer' }, 'CORE'], [{ kind: 'sdk' }, 'CORE'], [undefined, 'CORE']] as const) {
      const r = await $.command.run({ command: `hadouken:${cmd}`, origin } as any)
      expect(r.text, `${cmd} ${origin?.kind}`).toBe(esperado)
    }
  }
})

test('origem com kind que não é texto ou sem kind: recusa, nunca o núcleo', async ($, on) => {
  const v = stubs(on)
  for (const origin of [{ kind: 7 }, { kind: null }, {}]) {
    for (const cmd of ['config', 'limites', 'aprender', 'liberar']) {
      const r = await $.command.run({ command: `hadouken:${cmd}`, args: '', origin } as any)
      expect(r.text, `${cmd} ${JSON.stringify(origin)}`).toBe(RECUSA_ORIGEM)
    }
  }
  expect(v.core).toEqual([])
})

// A superfície sai do evento de render e vai em todo cli que grava; o CLI decide o portão.
// O PORTAO faz o papel do CLI (a regra de test/painel-cli.test.js, que roda o CLI real): guarda.ligada false,
// busca → opus (modelo que N1 negaria; revisor → opus não afrouxa), desfazer, aprendizado e toda janela, inclusive off, afrouxam.
const ITEM_LIGADA = { id: 'guarda.ligada', grupo: 'guarda', rotulo: 'Guarda ligada', unidade: '', tipo: 'booleano', min: null, max: null, padrao: true, valor: true, aperto: null }
const PORTAO = (argv: string[]) => {
  const c = comando(argv)
  if (c === 'ler') return COMPLETO({}, [ITEM_LIGADA, ITEM_SESSAO, ITEM_TETO, ITEM_APR])
  const dados = corpo(argv)
  const afrouxa = (c === 'gravar' && dados.mudancas['guarda.ligada'] === false) || (c === 'agente' && dados.nome === 'busca' && dados.escolha.model === 'opus')
    || c === 'desfazer' || c === 'aprendizado' || c === 'janela'
  if (afrouxa && !['terminal', 'desktop', 'vscode'].includes(dados.superficie)) return { ok: false, motivo: 'superficie' }
  return c === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] } : { ok: true, versao: 'v2' }
}

for (const surface of ['mobile', 'terminal', 'desktop', 'vscode'] as const) {
  test(`superfície ${surface}: o CLI recebe a superfície; afrouxar ${surface === 'mobile' ? 'mostra a recusa na linha' : 'grava'}; apertar grava`, async ($, on) => {
    const v = stubs(on, { cli: PORTAO })
    const ui = await abrir($, 'cota', surface)
    await ui.press({ key: 'linha:guarda.ligada' })
    expect(corpo(chamadas(v, 'gravar')[0]!)).toMatchObject({ mudancas: { 'guarda.ligada': false }, superficie: surface })
    if (surface === 'mobile') {
      expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
      expect(await ui.find({ key: 'desfazer' })).toBeUndefined()
    } else {
      expect(await ui.find({ type: 'Text', text: 'gravado' })).toBeTruthy()
    }
    // o que não afrouxa grava em qualquer superfície
    await ui.press({ key: 'aba:barra' })
    await ui.press({ key: 'linha:barra.mostrar.sessao' })
    expect(corpo(chamadas(v, 'gravar')[1]!).superficie).toBe(surface)
    expect(await ui.find({ type: 'Text', text: 'gravado' })).toBeTruthy()
    await ui.unmount()
  })
}

test('mobile: select de agente forte recusa e a linha mostra a recusa; padrão grava', async ($, on) => {
  const v = stubs(on, { cli: PORTAO })
  const ui = await abrir($, 'modelos', 'mobile')
  await ui.press({ key: 'agente:busca' })
  await ui.select({ key: 'agente-modelo:busca', value: 'opus' })
  expect(corpo(chamadas(v, 'agente')[0]!)).toMatchObject({ nome: 'busca', escolha: { model: 'opus' }, superficie: 'mobile' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.select({ key: 'agente-modelo:busca', value: 'padrao' })
  expect(await ui.find({ type: 'Text', text: /^gravado/ })).toBeTruthy()
  // revisor → opus não afrouxa (N1/N2 não o negam): grava, como o CLI real
  await ui.press({ key: 'agente:revisor' })
  await ui.select({ key: 'agente-modelo:revisor', value: 'opus' })
  expect(corpo(chamadas(v, 'agente')[2]!)).toMatchObject({ nome: 'revisor', escolha: { model: 'opus' }, superficie: 'mobile' })
  expect(await ui.find({ type: 'Text', text: /^gravado/ })).toBeTruthy()
  await ui.unmount()
})

test('mobile: desfazer, janela e aprendizado recusam com o texto do portão; desfazer mantém o token', async ($, on) => {
  const v = stubs(on, { cli: PORTAO })
  const ui = await abrir($, 'barra', 'mobile')
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  expect(await ui.find({ key: 'desfazer' })).toBeTruthy()
  await ui.press({ key: 'desfazer' })
  expect(corpo(chamadas(v, 'desfazer')[0]!).superficie).toBe('mobile')
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  expect(await ui.find({ key: 'desfazer' })).toBeTruthy()
  await ui.press({ key: 'aba:cota' })
  await ui.press({ key: 'linha:janela' })
  await ui.input({ key: 'janela', text: 'seg-sex 9-21' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.input({ key: 'janela', text: 'off' })
  expect(corpo(chamadas(v, 'janela')[1]!)).toMatchObject({ texto: 'off', superficie: 'mobile' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.press({ key: 'aba:qualidade' })
  await ui.press({ key: 'linha:aprendizado.ligado' })
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(corpo(chamadas(v, 'aprendizado')[0]!)).toEqual({ ligar: true, superficie: 'mobile' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.unmount()
})

// R-P7: a superfície do EVENTO também vale. O desenho é do terminal e o evento chega como mobile
// (um hook acima reescreve `e.surface`): o portão usa a do evento e recusa afrouxar.
test('R-P7: desenho em terminal, press/input/select com surface mobile → o CLI recebe mobile e a linha mostra a recusa', async ($, on) => {
  const v = stubs(on, { cli: PORTAO })
  let ouvidos = 0
  const comoMobile = async (_: unknown, e: any, next: any) => { ouvidos += 1; return next({ ...e, surface: 'mobile' }) }
  on('ui.press', { plugin: 'hadouken' }, comoMobile)
  on('ui.input', { plugin: 'hadouken' }, comoMobile)
  on('ui.select', { plugin: 'hadouken' }, comoMobile)
  const ui = await abrir($, 'cota', 'terminal')
  await ui.press({ key: 'linha:guarda.ligada' })
  expect(ouvidos).toBeGreaterThan(0) // o hook acima reescreveu a superfície do evento
  expect(corpo(chamadas(v, 'gravar')[0]!)).toMatchObject({ mudancas: { 'guarda.ligada': false }, superficie: 'mobile' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.press({ key: 'aba:modelos' })
  await ui.press({ key: 'agente:busca' })
  await ui.select({ key: 'agente-modelo:busca', value: 'opus' })
  expect(corpo(chamadas(v, 'agente')[0]!)).toMatchObject({ nome: 'busca', superficie: 'mobile' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.press({ key: 'aba:cota' })
  await ui.press({ key: 'linha:janela' })
  await ui.input({ key: 'janela', text: 'seg-sex 9-21' })
  expect(corpo(chamadas(v, 'janela')[0]!)).toMatchObject({ superficie: 'mobile' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.unmount()
})

// e2e F5 (a): a mensagem decide pelo `afrouxou` do CLI, não pelo `aperto` carregado na abertura.
test('F5 a: aperto criado com o painel aberto (dados sem aperto; CLI devolve afrouxou com o id) → "desfez o aperto"', async ($, on) => {
  stubs(on, {
    cli: (argv) => (comando(argv) === 'gravar'
      ? { ok: true, versao: 'v2', desfazer: {}, afrouxou: ['barra.mostrar.sessao'] }
      : lerCom([ITEM_SESSAO, ITEM_TETO])),
  })
  const ui = await abrir($)
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  expect(await ui.find({ type: 'Text', text: 'gravado; desfez o aperto do aprendizado neste item' })).toBeTruthy()
  await ui.unmount()
})

// ---- Mutação (fim da v0.7.0): linhas alteradas que nenhum teste pegava ----

test('origem null vale como ausente: segue ao núcleo, nunca recusa (classe, painel.tsx:26)', async ($, on) => {
  const v = stubs(on)
  const r = await $.command.run({ ...CHAMADA, origin: null })
  expect(r.text).toBe('CORE')
  expect(v.core).toEqual(['|undefined'])
})

test('R-P7: desenho em mobile e evento em terminal → o CLI recebe mobile e a linha mostra a recusa (painel.tsx:42)', async ($, on) => {
  const v = stubs(on, { cli: PORTAO })
  const comoTerminal = async (_: unknown, e: any, next: any) => next({ ...e, surface: 'terminal' })
  on('ui.press', { plugin: 'hadouken' }, comoTerminal)
  const ui = await abrir($, 'cota', 'mobile')
  await ui.press({ key: 'linha:guarda.ligada' })
  expect(corpo(chamadas(v, 'gravar')[0]!)).toMatchObject({ mudancas: { 'guarda.ligada': false }, superficie: 'mobile' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.unmount()
})

test('CLI com código ≠ 0 ou com ok que não é booleano é falha: o painel não abre (cli, painel.tsx:94, 96)', async ($, on) => {
  let resposta: unknown
  const v = stubs(on, { cli: () => resposta })
  for (const r of [
    { __codigo: 1, __stdout: JSON.stringify(LER) },
    { __bruto: JSON.stringify({ ...LER, ok: 'sim' }) },
    { __bruto: JSON.stringify({ ...LER, ok: 1 }) },
  ]) {
    resposta = r
    const saida = await $.command.run(CHAMADA)
    expect(saida.text).toBe('CORE')
    expect(v.abertos.length).toBe(0)
  }
})

const GRUPO = { grupo: 'barra', unidade: '%', tipo: 'inteiro', min: 50, max: 100, padrao: 80, valor: 80, aperto: null }
test('descrição da linha do item: padrão só quando difere, faixa só em inteiro com min e max, aperto só se segura abaixo do valor (painel.tsx:131-134)', async ($, on) => {
  const itens = [
    { ...GRUPO, id: 'x.igual', rotulo: 'Igual' },
    { ...GRUPO, id: 'x.difere', rotulo: 'Difere', valor: 70 },
    { ...GRUPO, id: 'x.semfaixa', rotulo: 'Sem faixa', min: null, max: null },
    { ...GRUPO, id: 'x.semmin', rotulo: 'Sem min', min: null },
    { ...GRUPO, id: 'x.semmax', rotulo: 'Sem max', max: null },
    { ...GRUPO, id: 'x.bool', rotulo: 'Bool', tipo: 'booleano', unidade: '', min: 0, max: 1, padrao: false, valor: false },
    { ...GRUPO, id: 'x.aperto-igual', rotulo: 'Aperto igual', aperto: 80 },
    { ...GRUPO, id: 'x.aperto-maior', rotulo: 'Aperto maior', aperto: 90 },
    { ...GRUPO, id: 'x.aperto-menor', rotulo: 'Aperto menor', aperto: 60 },
    { ...GRUPO, id: 'x.aperto-bool', rotulo: 'Aperto bool', tipo: 'booleano', unidade: '', min: null, max: null, padrao: true, valor: true, aperto: 0 },
  ]
  stubs(on, { cli: () => lerCom(itens) })
  const ui = await abrir($, 'saude')
  const texto = async (id: string) => (await ui.find({ key: `linha:x.${id}` }))?.props.label
  expect(await texto('igual')).toBe('Igual: 80 % 50–100')
  expect(await texto('difere')).toBe('Difere: 70 % (padrão: 80 %) 50–100')
  expect(await texto('semfaixa')).toBe('Sem faixa: 80 %')
  expect(await texto('semmin')).toBe('Sem min: 80 % 50–100'.replace('50–100', '').trim())
  expect(await texto('semmax')).toBe('Sem max: 80 %')
  expect(await texto('bool')).toBe('Bool: desligado')
  expect(await texto('aperto-igual')).toBe('Aperto igual: 80 % 50–100')
  expect(await texto('aperto-maior')).toBe('Aperto maior: 80 % 50–100')
  expect(await texto('aperto-menor')).toBe('Aperto menor: 80 % 50–100 apertado pelo aprendizado: 60 %')
  expect(await texto('aperto-bool')).toBe('Aperto bool: ligado')
  await ui.unmount()
})

test('descrição do agente e valor do select de modelo: padrão, diferente (modelo ou effort), desligado, subida (painel.tsx:139-141, 458-460)', async ($, on) => {
  const base = { ativo: true, padrao: { model: 'sonnet', effort: 'high' }, subida: null }
  const agentes = [
    { ...base, nome: 'igual', model: 'sonnet', effort: 'high' },
    { ...base, nome: 'soeffort', model: 'sonnet', effort: 'medium' },
    { ...base, nome: 'somodelo', model: 'opus', effort: 'high' },
    { ...base, nome: 'desligado', model: 'sonnet', effort: 'high', ativo: false },
    { ...base, nome: 'subido', model: 'sonnet', effort: 'high', subida: 'opus' },
  ]
  stubs(on, { cli: () => COMPLETO({ agentes }, [ITEM_SESSAO]) })
  const ui = await abrir($, 'modelos')
  const rotulo = async (n: string) => (await ui.find({ key: `agente:${n}` }))?.props.label
  const modelo = async (n: string) => {
    await ui.press({ key: `agente:${n}` })
    return (await ui.find({ key: `agente-modelo:${n}` }))?.props?.value
  }
  expect(await rotulo('igual')).toBe('igual: sonnet high')
  expect(await rotulo('soeffort')).toBe('soeffort: sonnet medium (padrão: sonnet high)')
  expect(await rotulo('somodelo')).toBe('somodelo: opus high (padrão: sonnet high)')
  expect(await rotulo('desligado')).toBe('desligado: sonnet high desligado')
  expect(await rotulo('subido')).toBe('subido: sonnet high subida: opus')
  expect(await modelo('igual')).toBe('padrao')
  expect(await modelo('soeffort')).toBe('sonnet')
  expect(await modelo('somodelo')).toBe('opus')
  expect(await modelo('desligado')).toBe('off')
  await ui.unmount()
})

test('leitura do CLI: modo, janela e aprendizado nulos ou com tipo errado viram nulo/padrão, e a tela diz o que o arquivo diz (painel.tsx:102-117, 491-519)', async ($, on) => {
  let extra: Record<string, unknown> = {}
  const v = stubs(on, { cli: () => COMPLETO(extra, [ITEM_SESSAO, ITEM_SAUDE, ITEM_ROT, ITEM_APR]) })
  const tem = async (ui: any, t: string) => Boolean(await ui.find({ type: 'Text', text: new RegExp(`^${t.replace(/[().]/g, '\\$&')}$`) }))
  const botao = async (ui: any, chave: string) => (await ui.find({ key: chave }))?.props.label

  // nulos: o painel ainda abre; sem aba da janela.
  extra = { modo: null, janela: null, aprendizado: null }
  let ui = await abrir($, 'saude')
  expect(v.abertos.length).toBeGreaterThan(0)
  expect(await ui.find({ key: 'modo-leve' })).toBeUndefined()
  expect(await ui.find({ key: 'aba:cota' })).toBeUndefined()
  await ui.unmount()

  // modo ligado com hora; ateMs que não é número some; sem ateMs não há "até".
  extra = { modo: { leve: true, ateMs: new Date(2026, 11, 18, 14, 5).getTime() } }
  ui = await abrir($, 'saude')
  expect(await botao(ui, 'modo-leve')).toBe('Modo leve: ligado até 14:05')
  await ui.unmount()
  extra = { modo: { leve: true, ateMs: 'x' } }
  ui = await abrir($, 'saude')
  expect(await botao(ui, 'modo-leve')).toBe('Modo leve: ligado')
  await ui.unmount()
  extra = { modo: { leve: true, ateMs: null } }
  ui = await abrir($, 'saude')
  expect(await botao(ui, 'modo-leve')).toBe('Modo leve: ligado')
  await ui.unmount()
  extra = { modo: { leve: false, ateMs: null } }
  ui = await abrir($, 'saude')
  expect(await botao(ui, 'modo-leve')).toBe('Modo leve: desligado')
  await ui.unmount()

  // janela: texto e aviso só valem como texto; o aviso aparece quando há.
  extra = { janela: { texto: 'seg-sex 9-21', aviso: 'aviso A' } }
  ui = await abrir($, 'cota')
  expect(await botao(ui, 'linha:janela')).toBe('Janela: seg-sex 9-21')
  expect(await ui.find({ type: 'Text', text: /aviso A$/ })).toBeTruthy()
  await ui.unmount()
  extra = { janela: { texto: 5, aviso: 7 } }
  ui = await abrir($, 'cota')
  expect(await botao(ui, 'linha:janela')).toBe('Janela: sem janela (168 h corridas)')
  expect(await ui.find({ type: 'Text', text: /7$/ })).toBeUndefined()
  await ui.unmount()

  // subidas: a seção só existe com subida aprovada.
  extra = { subidas: [] }
  ui = await abrir($, 'modelos')
  expect(await tem(ui, 'Subidas aprovadas')).toBe(false)
  await ui.unmount()
  extra = { subidas: [{ agente: 'Explore', familia: 'opus' }] }
  ui = await abrir($, 'modelos')
  expect(await tem(ui, 'Subidas aprovadas')).toBe(true)
  expect(await botao(ui, 'subida-remover:Explore')).toBe('Explore: opus')
  await ui.unmount()

  // aprendizado ligado vem do CLI, não do valor do item: o primeiro Enter arma o desligar.
  extra = { aprendizado: { ligado: true } }
  ui = await abrir($, 'qualidade')
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(await tem(ui, 'tira o coletor do settings.json — Enter de novo confirma')).toBe(true)
  await ui.unmount()
})

const dizTexto = async (ui: any, t: string) => Boolean(await ui.find({ type: 'Text', text: new RegExp(`^${t.replace(/[().;:]/g, '\\$&')}$`) }))

test('gravar sem efeito fecha o campo, não relê, não diz nada e não apaga o estado (aplicar, painel.tsx:165)', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, semEfeito: true } : COMPLETO()) })
  const ui = await abrir($, 'cota')
  await ui.press({ key: 'linha:guarda.teto5h' })
  expect(await ui.find({ key: 'campo:guarda.teto5h' })).toBeTruthy()
  const leituras = chamadas(v, 'ler').length
  await ui.input({ key: 'campo:guarda.teto5h', text: '80' })
  expect(chamadas(v, 'gravar').length).toBe(1)
  expect(await ui.find({ key: 'campo:guarda.teto5h' })).toBeUndefined()
  expect(chamadas(v, 'ler').length).toBe(leituras)
  expect(await ui.find({ type: 'Text', text: /^gravado/ })).toBeUndefined()
  expect(await ui.find({ key: 'linha:guarda.teto5h' })).toBeTruthy()
  await ui.unmount()
})

test('token do desfazer: só gravar de item e só se vier completo; erro sem texto de verdade cai em "não gravado" (aplicar, painel.tsx:150, 169)', async ($, on) => {
  let gravar: unknown = { ok: true, versao: 'v2', desfazer: {} }
  stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? gravar : COMPLETO()) })
  const ui = await abrir($, 'barra')
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  expect(await ui.find({ key: 'desfazer' })).toBeUndefined()
  for (const incompleto of [{ antes: { a: 1 }, versaoDepois: 'v2' }, { antes: { a: 1 }, ate: 1 }, { versaoDepois: 'v2', ate: 1 }, { antes: [], versaoDepois: 'v2', ate: 1 }, null, 'x']) {
    gravar = { ok: true, versao: 'v2', desfazer: incompleto }
    await ui.press({ key: 'linha:barra.mostrar.sessao' })
    expect(await ui.find({ key: 'desfazer' }), JSON.stringify(incompleto)).toBeUndefined()
  }
  gravar = { ok: true, versao: 'v2', desfazer: TOKEN }
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  expect(await ui.find({ key: 'desfazer' })).toBeTruthy()
  gravar = { ok: false, motivo: 'invalido', erros: [{ texto: 5 }] }
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  expect(await dizTexto(ui, 'não gravado')).toBe(true)
  await ui.unmount()
})

test('desfazer: ok limpa o token; mudou diz que venceu; invalido diz o erro; erro mantém o token (desfazerUltima, painel.tsx:250-273)', async ($, on) => {
  let desfazer: unknown
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] } : comando(argv) === 'desfazer' ? desfazer : COMPLETO()) })
  const ui = await abrir($, 'barra')
  const armar = async () => { await ui.press({ key: 'linha:barra.mostrar.sessao' }); expect(await ui.find({ key: 'desfazer' })).toBeTruthy() }
  const casos: [unknown, string, boolean][] = [
    [{ ok: true, versao: 'v3' }, 'desfeito', false],
    [{ ok: false, motivo: 'mudou' }, 'desfazer não vale mais: o config.json mudou ou passaram 15 min', false],
    [{ ok: false, motivo: 'invalido', erros: [{ texto: 'texto do erro' }] }, 'texto do erro', false],
    [{ ok: false, motivo: 'invalido', erros: [{ texto: 5 }] }, 'não gravado', false],
    [{ ok: false, motivo: 'invalido' }, 'não gravado', false],
    [{ ok: false, motivo: 'erro' }, 'não gravado', true],
  ]
  for (const [resposta, texto, mantem] of casos) {
    desfazer = resposta
    await armar()
    await ui.press({ key: 'desfazer' })
    expect(await dizTexto(ui, texto), texto).toBe(true)
    expect(Boolean(await ui.find({ key: 'desfazer' })), JSON.stringify(resposta)).toBe(mantem)
    if (mantem) {
      desfazer = { ok: true, versao: 'v3' }
      await ui.press({ key: 'desfazer' })
    }
  }
  expect(chamadas(v, 'desfazer').length).toBe(casos.length + 1)
  await ui.unmount()
})

test('desenho sem dados lidos (antes da primeira leitura): sem aba, sem linha, sem lançar (painel.tsx:422-425, 491, 516, 534)', async ($, on) => {
  stubs(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /ligado|padrão|Nenhum/ })).toBeUndefined()
  await ui.unmount()
})

test('abas só dos grupos que têm item; Voltar tudo ao padrão não conta o aprendizado e aparece em qualquer aba (painel.tsx:425-428, 447)', async ($, on) => {
  let itensDoArquivo: unknown[] = [ITEM_SESSAO, ITEM_APR]
  stubs(on, { cli: () => COMPLETO({ janela: { texto: null, aviso: null } }, itensDoArquivo) })
  const ui = await abrir($, 'barra')
  expect(await ui.find({ key: 'aba:barra' })).toBeTruthy()
  expect(await ui.find({ key: 'aba:avisos' })).toBeUndefined()
  expect(await ui.find({ key: 'aba:modelos' })).toBeTruthy()
  expect(await ui.find({ key: 'aba:cota' })).toBeTruthy()
  // só o aprendizado difere do padrão: sem "voltar tudo" e sem "voltar ao padrão" na linha dele.
  expect(await ui.find({ key: 'padrao-tudo' })).toBeUndefined()
  await ui.press({ key: 'aba:qualidade' })
  expect(await ui.find({ key: 'padrao:aprendizado.ligado' })).toBeUndefined()
  await ui.unmount()

  itensDoArquivo = [ITEM_SESSAO, ITEM_TETO]
  const outra = await abrir($, 'cota')
  expect(await outra.find({ key: 'padrao-tudo' })).toBeTruthy()
  await outra.press({ key: 'aba:modelos' })
  expect((await outra.find({ key: 'padrao-tudo' }))?.text).toBe('Voltar tudo ao padrão (1 mudado)')
  await outra.unmount()
})

// ---- Mutação, 2ª rodada: textos de feedback, aprendizado, modo, obsoleto e filtros ----

// A caixa que traz o elemento de chave `chave`: a mensagem da linha mora na mesma caixa dela.
const caixaDe = async (ui: any, chave: string) => (await ui.findAll({ type: 'Box' })).find((b: any) => b.children.some((c: any) => c?.props?.key === chave))
const sessao = { cwd: '/', surface: 'terminal', isInteractive: true } as const

test('R-P7: com o desenho em terminal, desktop ou vscode, a superfície do evento (mobile incluída) é a que o CLI recebe (superficieDo, painel.tsx:40-43)', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2' } : LER) })
  let evento = 'mobile'
  on('ui.press', { plugin: 'hadouken' }, async (_: unknown, e: any, next: any) => next({ ...e, surface: evento }))
  for (const desenho of ['terminal', 'desktop', 'vscode'] as const) {
    for (const dado of ['mobile', 'terminal', 'desktop', 'vscode']) {
      evento = dado
      const ui = await abrir($, 'barra', desenho)
      await ui.press({ key: 'linha:barra.mostrar.sessao' })
      expect(corpo(chamadas(v, 'gravar').at(-1)!).superficie, `${desenho} / ${dado}`).toBe(dado)
      await ui.unmount()
    }
  }
})

for (const modo of ['rejeita', 'stdout que não é JSON'] as const) {
  test(`gravou e a releitura ${modo}: avisa para reabrir o painel (cli, painel.tsx:97-98)`, async ($, on) => {
    let gravou = false
    stubs(on, {
      cli: (argv) => {
        if (comando(argv) === 'gravar') {
          gravou = true
          return { ok: true, versao: 'v2', desfazer: {}, afrouxou: [] }
        }
        return gravou ? (modo === 'rejeita' ? { __rejeita: true } : { __bruto: 'isto não é json' }) : LER
      },
    })
    const ui = await abrir($)
    await ui.press({ key: 'linha:barra.mostrar.sessao' })
    expect(await dizTexto(ui, 'gravado; não consegui reler, reabra o painel')).toBe(true)
    await ui.unmount()
  })
}

test('session.start com o CLI que rejeita: a releitura falha em silêncio e o evento segue (ler, painel.tsx:97)', async ($, on) => {
  let rejeita = false
  stubs(on, { cli: () => (rejeita ? { __rejeita: true } : LER) })
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  await $.command.run(CHAMADA)
  rejeita = true
  await $.session.start(sessao)
})

test('item inteiro sem unidade mostra só o número; faixa incompleta pede "um número inteiro" (formatar, faixaDe, painel.tsx:124, 147)', async ($, on) => {
  const itens = [
    { ...GRUPO, id: 'x.semunidade', rotulo: 'Sem unidade', unidade: '', min: null, max: null },
    { ...GRUPO, id: 'x.somin', rotulo: 'So min', max: null },
    { ...GRUPO, id: 'x.somax', rotulo: 'So max', min: null },
    { ...GRUPO, id: 'x.completo', rotulo: 'Completo' },
  ]
  stubs(on, { cli: () => lerCom(itens) })
  const ui = await abrir($, 'saude')
  expect((await ui.find({ key: 'linha:x.semunidade' }))?.props.label).toBe('Sem unidade: 80')
  for (const [id, faixa] of [['semunidade', 'informe um número inteiro'], ['somin', 'informe um número inteiro'], ['somax', 'informe um número inteiro'], ['completo', 'informe um número inteiro de 50 a 100']] as const) {
    await ui.press({ key: `linha:x.${id}` })
    expect((await ui.find({ key: `campo:x.${id}` }))?.props.placeholder, id).toBe(faixa)
    await ui.input({ key: `campo:x.${id}`, text: 'abc' })
    expect(await dizTexto(ui, faixa), id).toBe(true)
  }
  await ui.unmount()
})

test('gravar: "gravado" exato; só o item listado em afrouxou desfaz o aperto (desfezAperto, painel.tsx:216)', async ($, on) => {
  let afrouxou: unknown
  stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou } : COMPLETO()) })
  const ui = await abrir($, 'barra')
  for (const [lista, texto] of [
    [[], 'gravado'],
    [['outro.item'], 'gravado'],
    [undefined, 'gravado'],
    ['barra.mostrar.sessao', 'gravado'],
    [['barra.mostrar.sessao'], 'gravado; desfez o aperto do aprendizado neste item'],
  ] as const) {
    afrouxou = lista
    await ui.press({ key: 'linha:barra.mostrar.sessao' })
    expect(await dizTexto(ui, texto), JSON.stringify(lista)).toBe(true)
  }
  await ui.unmount()
})

test('voltar ao padrão: mensagem na linha do item, em "Voltar tudo" no padrao-tudo, e o token do desfazer (voltarAoPadrao, painel.tsx:247)', async ($, on) => {
  let afrouxou: unknown = []
  stubs(on, { cli: (argv) => (comando(argv) === 'padrao' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou } : COMPLETO()) })
  const ui = await abrir($, 'cota')
  await ui.press({ key: 'linha:guarda.teto5h' })
  expect((await ui.find({ key: 'padrao:guarda.teto5h' }))?.text).toBe('voltar ao padrão (90%)')

  await ui.press({ key: 'padrao:guarda.teto5h' })
  expect(await dizTexto(ui, 'gravado')).toBe(true)
  expect((await caixaDe(ui, 'linha:guarda.teto5h'))?.text).toMatch(/gravado$/)
  expect(await ui.find({ key: 'desfazer' })).toBeTruthy()

  afrouxou = ['guarda.teto5h']
  await ui.press({ key: 'linha:guarda.teto5h' })
  await ui.press({ key: 'padrao:guarda.teto5h' })
  expect(await dizTexto(ui, 'gravado; desfez o aperto do aprendizado neste item')).toBe(true)

  // tudo: a mensagem fica em "Voltar tudo ao padrão" (id nulo), nunca na linha de um item, e nunca diz "desfez o aperto".
  await ui.press({ key: 'padrao-tudo' })
  expect(await dizTexto(ui, 'gravado')).toBe(true)
  expect((await caixaDe(ui, 'linha:guarda.teto5h'))?.text).not.toMatch(/gravado$/)
  await ui.unmount()
})

test('inteiro: espaços em volta do número valem; o segundo Enter na linha fecha o campo (gravarInteiro, abrirCampo, painel.tsx:227, 239)', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] } : COMPLETO()) })
  const ui = await abrir($, 'cota')
  await ui.press({ key: 'linha:guarda.teto5h' })
  expect(await ui.find({ key: 'campo:guarda.teto5h' })).toBeTruthy()
  await ui.press({ key: 'linha:guarda.teto5h' })
  expect(await ui.find({ key: 'campo:guarda.teto5h' })).toBeUndefined()
  await ui.press({ key: 'linha:guarda.teto5h' })
  await ui.input({ key: 'campo:guarda.teto5h', text: '  85  ' })
  expect(corpo(chamadas(v, 'gravar')[0]!).mudancas).toEqual({ 'guarda.teto5h': 85 })
  await ui.unmount()
})

test('alternar grava o item da linha (não o primeiro) e só se o valor é booleano (alternar, painel.tsx:219-220)', async ($, on) => {
  const itens = [
    { ...ITEM_SESSAO, id: 'barra.a', rotulo: 'A', padrao: true, valor: true },
    { ...ITEM_SESSAO, id: 'barra.b', rotulo: 'B', valor: false },
    { ...ITEM_SESSAO, id: 'barra.c', rotulo: 'C', padrao: 5, valor: 5 },
  ]
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] } : lerCom(itens)) })
  const ui = await abrir($, 'barra')
  await ui.press({ key: 'linha:barra.b' })
  expect(corpo(chamadas(v, 'gravar')[0]!).mudancas).toEqual({ 'barra.b': true })
  await ui.press({ key: 'linha:barra.c' })
  expect(chamadas(v, 'gravar').length).toBe(1)
  await ui.unmount()
})

// A caixa do agente: a da linha dele (a mensagem do agente mora nela).
const caixaDoAgente = (ui: any, nome: string) => caixaDe(ui, `agente:${nome}`)

// Faz a leitura do estado que o painel abre ao receber o clique no elemento `alvo` devolver lixo (null): o clique cai no
// catch de agir. Um hook que lança é pulado pelo motor; devolver o valor errado é o que faz o painel lançar.
function leituraQuebrada(on: any) {
  let alvo: string | null = null
  let quebrar = false
  const arma = async (_: unknown, e: any, next: any) => {
    if (alvo !== null && e.element === alvo) {
      alvo = null
      quebrar = true
    }
    return next(e)
  }
  on('ui.press', { plugin: 'hadouken' }, arma)
  on('ui.input', { plugin: 'hadouken' }, arma)
  on('ui.select', { plugin: 'hadouken' }, arma)
  on('state.get', async (_: unknown, e: any, next: any) => {
    if (!quebrar) return next(e)
    quebrar = false
    return { value: null, version: 1 }
  })
  return (elemento: string) => {
    alvo = elemento
  }
}

test('erro inesperado no clique vira "não gravado" na linha do clique, com releitura e sem gravar, nunca rejeição (agir, painel.tsx:195-199 e a linha de cada botão)', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] } : COMPLETO({ janela: { texto: null, aviso: null } })) })
  const quebra = leituraQuebrada(on)
  const casos: { aba: string; chave: string; agir: (ui: any) => Promise<unknown>; caixa?: (ui: any) => Promise<any>; preparar?: (ui: any) => Promise<unknown> }[] = [
    { aba: 'cota', chave: 'linha:guarda.teto5h', agir: (ui) => ui.press({ key: 'linha:guarda.teto5h' }), caixa: (ui) => caixaDe(ui, 'linha:guarda.teto5h') },
    { aba: 'cota', chave: 'padrao:guarda.teto5h', agir: (ui) => ui.press({ key: 'padrao:guarda.teto5h' }), caixa: (ui) => caixaDe(ui, 'linha:guarda.teto5h'), preparar: (ui) => ui.press({ key: 'linha:guarda.teto5h' }) },
    { aba: 'cota', chave: 'padrao-tudo', agir: (ui) => ui.press({ key: 'padrao-tudo' }) },
    { aba: 'modelos', chave: 'agente-modelo:revisor', agir: (ui) => ui.select({ key: 'agente-modelo:revisor', value: 'opus' }), caixa: (ui) => caixaDoAgente(ui, 'revisor'), preparar: (ui) => ui.press({ key: 'agente:revisor' }) },
    { aba: 'modelos', chave: 'agente-effort:revisor', agir: (ui) => ui.select({ key: 'agente-effort:revisor', value: 'max' }), caixa: (ui) => caixaDoAgente(ui, 'revisor'), preparar: (ui) => ui.press({ key: 'agente:revisor' }) },
    { aba: 'modelos', chave: 'subida-confirmar:busca', agir: (ui) => ui.press({ key: 'subida-confirmar:busca' }), preparar: (ui) => ui.press({ key: 'subida-remover:busca' }) },
    { aba: 'modelos', chave: 'subida-confirmar:Explore', agir: (ui) => ui.press({ key: 'subida-confirmar:Explore' }), preparar: (ui) => ui.press({ key: 'subida-remover:Explore' }) },
    { aba: 'cota', chave: 'janela', agir: (ui) => ui.input({ key: 'janela', text: 'off' }), preparar: (ui) => ui.press({ key: 'linha:janela' }) },
    { aba: 'saude', chave: 'modo-leve', agir: (ui) => ui.press({ key: 'modo-leve' }) },
    { aba: 'qualidade', chave: 'linha:aprendizado.ligado', agir: (ui) => ui.press({ key: 'linha:aprendizado.ligado' }) },
  ]
  for (const c of casos) {
    const ui = await abrir($, c.aba)
    await c.preparar?.(ui)
    const gravar = chamadas(v, 'gravar').length
    const leituras = chamadas(v, 'ler').length
    quebra(c.chave)
    await c.agir(ui)
    expect(await dizTexto(ui, 'não gravado'), c.chave).toBe(true)
    if (c.caixa) expect((await c.caixa(ui))?.text, c.chave).toMatch(/não gravado$/)
    expect(chamadas(v, 'ler').length, c.chave).toBe(leituras + 1)
    expect(chamadas(v, 'gravar').length, c.chave).toBe(gravar)
    await ui.unmount()
  }

  // o botão de desfazer precisa de um token: grava um e quebra o clique nele.
  const ui = await abrir($, 'barra')
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  quebra('desfazer')
  await ui.press({ key: 'desfazer' })
  expect(await dizTexto(ui, 'não gravado')).toBe(true)
  expect(chamadas(v, 'desfazer').length).toBe(0)
  await ui.unmount()
})

test('agente e subida: "antes" do agente escolhido, desligado como off, mensagem na caixa do agente e texto do botão (escolherAgente, removerSubida, painel.tsx:279, 286-289, 479-480)', async ($, on) => {
  const agentes = [...AGENTES, { nome: 'quieto', model: 'opus', effort: 'max', ativo: false, padrao: { model: 'opus', effort: 'max' }, subida: null }]
  stubs(on, { cli: (argv) => (['agente', 'subida-remover'].includes(comando(argv) ?? '') ? { ok: true, versao: 'v2' } : COMPLETO({ agentes })) })
  const ui = await abrir($, 'modelos')
  await ui.press({ key: 'agente:busca' })
  await ui.select({ key: 'agente-modelo:busca', value: 'sonnet' })
  expect(await dizTexto(ui, 'gravado (antes: haiku low)')).toBe(true)
  await ui.press({ key: 'agente:quieto' })
  await ui.select({ key: 'agente-modelo:quieto', value: 'opus' })
  expect(await dizTexto(ui, 'gravado (antes: off (opus max))')).toBe(true)
  expect((await ui.find({ key: 'subida-remover:busca' }))?.props.label).toBe('busca: sonnet')
  await removerSubida(ui, 'busca')
  expect(await dizTexto(ui, 'subida de busca removida (antes: sonnet)')).toBe(true)
  await ui.unmount()
})

const ARMA_LIGAR = 'baixa o coletor e grava no settings.json — Enter de novo confirma'
const ARMA_DESLIGAR = 'tira o coletor do settings.json — Enter de novo confirma'

test('aprendizado: mensagem enquanto o CLI roda e ao terminar, ligando e desligando; releitura que falha avisa (apertarAprendizado, painel.tsx:326, 329-337)', async ($, on) => {
  let ligado = false
  let lerFalha = false
  let solta: (r: unknown) => void = () => {}
  stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'aprendizado') return new Promise((ok) => { solta = ok })
      if (lerFalha) return { __codigo: 1 }
      return COMPLETO({ aprendizado: { ligado } }, [ligado ? { ...ITEM_APR, valor: true } : ITEM_APR])
    },
  })
  const passo = async (andamento: string, fim: string, alterar: () => void) => {
    const ui = await abrir($, 'qualidade')
    await ui.press({ key: 'linha:aprendizado.ligado' })
    const rodando = ui.press({ key: 'linha:aprendizado.ligado' })
    await new Promise((r) => setTimeout(r, 20))
    expect(await dizTexto(ui, andamento), andamento).toBe(true)
    alterar()
    solta({ ok: true })
    await rodando
    expect(await dizTexto(ui, fim), fim).toBe(true)
    await ui.unmount()
  }
  await passo('ligando o aprendizado; o download pode levar alguns minutos', 'aprendizado ligado', () => { ligado = true })
  await passo('desligando o aprendizado', 'aprendizado desligado', () => { ligado = false })
  await passo('ligando o aprendizado; o download pode levar alguns minutos', 'gravado; não consegui reler, reabra o painel', () => { lerFalha = true })
})

test('aprendizado: sem o campo aprendizado do CLI, o estado vem do item do aprendizado, não do primeiro item (apertarAprendizado, painel.tsx:310-316)', async ($, on) => {
  let itens: unknown[] = []
  stubs(on, { cli: () => COMPLETO({ aprendizado: null }, itens) })
  for (const [lista, esperado] of [
    [[ITEM_SESSAO, { ...ITEM_APR, valor: true }], ARMA_DESLIGAR],
    [[{ ...ITEM_SESSAO, valor: true, padrao: true }, { ...ITEM_APR, valor: false }], ARMA_LIGAR],
    [[{ ...ITEM_APR, valor: true }], ARMA_DESLIGAR],
    [[{ ...ITEM_APR, valor: false }], ARMA_LIGAR],
  ] as const) {
    itens = [...lista]
    const ui = await abrir($, 'qualidade')
    await ui.press({ key: 'linha:aprendizado.ligado' })
    expect(await dizTexto(ui, esperado), esperado).toBe(true)
    await ui.unmount()
  }
})

test('aprendizado: motivo que o painel não conhece (ou que é chave do protótipo) fica só no texto base (apertarAprendizado, painel.tsx:335)', async ($, on) => {
  let motivo: unknown = 'xpto'
  stubs(on, { cli: (argv) => (comando(argv) === 'aprendizado' ? { ok: false, motivo } : COMPLETO()) })
  for (const m of ['xpto', 'toString', 'constructor', '__proto__', 5, null]) {
    motivo = m
    const ui = await abrir($, 'qualidade')
    await ui.press({ key: 'linha:aprendizado.ligado' })
    await ui.press({ key: 'linha:aprendizado.ligado' })
    expect(await dizTexto(ui, 'não ligou o aprendizado; segue desligado'), String(m)).toBe(true)
    await ui.unmount()
  }
})

test('modo leve: texto de cada desfecho, "não gravado" com releitura e releitura que falha (alternarModo, painel.tsx:345-352)', async ($, on) => {
  let leve = false
  let resposta: unknown = { ok: true }
  let lerFalha = false
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'modo' ? resposta : lerFalha ? { __codigo: 1 } : COMPLETO({ modo: { leve, ateMs: null } })) })
  const ateMs = new Date(2026, 11, 18, 14, 5).getTime()
  for (const [estado, r, texto] of [
    [false, { ok: true, ateMs }, 'modo leve ligado até 14:05'],
    [false, { ok: true, ateMs: 'x' }, 'modo leve ligado'],
    [false, { ok: true }, 'modo leve ligado'],
    [true, { ok: true, ateMs }, 'modo leve desligado'],
    [false, { ok: false, motivo: 'erro' }, 'não gravado'],
  ] as const) {
    leve = estado
    resposta = r
    const ui = await abrir($, 'saude')
    const lidas = chamadas(v, 'ler').length
    await ui.press({ key: 'modo-leve' })
    expect(await dizTexto(ui, texto), texto).toBe(true)
    expect(chamadas(v, 'ler').length - lidas, texto).toBe(1)
    await ui.unmount()
  }
  leve = false
  resposta = { ok: true, ateMs }
  const ui = await abrir($, 'saude')
  lerFalha = true
  await ui.press({ key: 'modo-leve' })
  expect(await dizTexto(ui, 'gravado; não consegui reler, reabra o painel')).toBe(true)
  await ui.unmount()
})

test('R-C7: a forma digitada só mostra o texto do CLI quando ok é verdadeiro e o texto é texto (digitado, painel.tsx:361)', async ($, on) => {
  let resposta: unknown
  stubs(on, { cli: () => resposta })
  for (const [r, esperado] of [
    [{ ok: false, texto: 'VAZOU' }, RECUSA_ERRO],
    [{ ok: true, texto: 5 }, RECUSA_ERRO],
    [{ ok: true }, RECUSA_ERRO],
    [{ ok: true, texto: TEXTO_CLI }, TEXTO_CLI],
  ] as const) {
    resposta = r
    for (const cmd of ['config', 'limites']) {
      const saida = await $.command.run({ command: `hadouken:${cmd}`, args: 'guarda.teto5h 95', origin: { kind: 'bridge' } } as any)
      expect(saida.text, `${cmd} ${JSON.stringify(r)}`).toBe(esperado)
    }
  }
})

test('bridge com argumento só de espaços em config: forma digitada do CLI, nunca o núcleo (que consumiria o aviso)', async ($, on) => {
  const v = stubs(on, { cli: SO_APERTA })
  const r = await $.command.run({ ...CHAMADA, args: '   ', origin: { kind: 'bridge' } })
  expect(r.text).toBe(TEXTO_CLI)
  expect(v.core).toEqual([])
  expect(v.argv.filter((a) => comando(a) === 'digitado').length).toBe(1)
})

test('catch de limites e liberar: handler que lança (o núcleo não responde) com composer, sdk ou origem ausente repassa ao núcleo no catch, que lança de novo (painel.tsx:401, 415)', async ($) => {
  // Sem nada abaixo do plugin, next(e) lança no handler e outra vez no catch; o catch que não repassa devolveria algo em vez de lançar.
  for (const cmd of ['limites', 'liberar']) {
    for (const origin of [{ kind: 'composer' }, { kind: 'sdk' }, undefined]) {
      let erro: unknown = null
      try {
        await $.command.run({ command: `hadouken:${cmd}`, args: '1h', origin } as any)
      } catch (e) {
        erro = e
      }
      expect(String(erro), `${cmd} ${origin?.kind}`).toContain('no implementation for command.run')
    }
  }
})

test('só os comandos e o painel do hadouken: outro comando passa com qualquer origem e outro requestId não é desenhado (painel.tsx:403, 417)', async ($, on) => {
  stubs(on)
  for (const origin of [{ kind: 'scheduled-trigger' }, { kind: 'bridge' }, { kind: 'peer' }]) {
    const r = await $.command.run({ command: 'outro:comando', args: 'x', origin } as any)
    expect(r.text, origin.kind).toBe('CORE')
  }
  await $.command.run(CHAMADA)
  const ui = await $.ui.mount({ ...PANE, requestId: 'outro-painel', surface: 'terminal' })
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  await ui.unmount()
})

test('o painel abre com o título da configuração (painel.tsx:391)', async ($, on) => {
  const v = stubs(on)
  await $.command.run(CHAMADA)
  expect(v.abertos[0]).toMatchObject({ title: 'hadouken: configuração' })
})

test('session.start (hot reload): a aba escolhida fica e o botão do aprendizado preso é solto (painel.tsx:376)', async ($, on) => {
  let solta: (r: unknown) => void = () => {}
  stubs(on, { cli: (argv) => (comando(argv) === 'aprendizado' ? new Promise((ok) => { solta = ok }) : COMPLETO()) })
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  const ui = await abrir($, 'saude')
  await $.session.start(sessao)
  expect(await ui.find({ key: 'modo-leve' })).toBeTruthy()
  await ui.press({ key: 'aba:qualidade' })
  await ui.press({ key: 'linha:aprendizado.ligado' })
  const rodando = ui.press({ key: 'linha:aprendizado.ligado' })
  await new Promise((r) => setTimeout(r, 20))
  // o CLI que rodava antes do reload não devolve mais: o botão volta a armar, não diz "aguarde".
  await $.session.start(sessao)
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(await dizTexto(ui, ARMA_LIGAR)).toBe(true)
  solta({ ok: true })
  await rodando
  await ui.unmount()
})

test('abas: a atual entre colchetes no rótulo; avisos aparecem; cada aba só mostra o seu grupo; o modo leve só na Saúde (painel.tsx:529-530, 534, 549-551)', async ($, on) => {
  stubs(on, { cli: () => COMPLETO({ avisos: ['AVISO UM', 'AVISO DOIS'] }) })
  const ui = await abrir($, 'barra')
  const atual = await ui.find({ key: 'aba:barra' })
  expect(atual?.props.label).toBe('[Barra]')
  expect(atual?.text).toBe(' Barra ')
  const outra = await ui.find({ key: 'aba:cota' })
  expect(outra?.props.label).toBe('Cota')
  expect(outra?.text).toBe(' Cota ')
  expect(await dizTexto(ui, 'AVISO UM')).toBe(true)
  expect(await dizTexto(ui, 'AVISO DOIS')).toBe(true)
  expect(await ui.find({ key: 'linha:guarda.teto5h' })).toBeUndefined()
  expect(await ui.find({ key: 'linha:barra.mostrar.sessao' })).toBeTruthy()
  expect(await ui.find({ key: 'modo-leve' })).toBeUndefined()
  await ui.press({ key: 'aba:saude' })
  expect(await ui.find({ key: 'modo-leve' })).toBeTruthy()
  expect(await ui.find({ key: 'linha:barra.mostrar.sessao' })).toBeUndefined()
  await ui.unmount()
})

// Um clique que chega depois de o arquivo mudar (outro gravador): o gancho do teste troca o arquivo e o painel relê
// (session.start) antes do handler; o clique traz uma linha que já saiu dos dados e não pode gravar nem quebrar.
test('clique obsoleto: a linha que saiu do arquivo entre o desenho e o clique não grava e não relê além da recarga (painel.tsx:219-220, 225, 254, 277-278, 286-287, 295, 311-315, 343)', async ($, on) => {
  let dados: unknown = COMPLETO()
  const v = stubs(on, {
    cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] }
      : ['agente', 'janela', 'subida-remover', 'modo', 'aprendizado', 'desfazer'].includes(comando(argv) ?? '') ? { ok: true, versao: 'v3' } : dados),
  })
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  let antes: (() => Promise<void>) | null = null
  const obsoleto = async (_: unknown, e: any, next: any) => {
    const f = antes
    antes = null
    if (f) await f()
    return next(e)
  }
  on('ui.press', { plugin: 'hadouken' }, obsoleto)
  on('ui.input', { plugin: 'hadouken' }, obsoleto)
  on('ui.select', { plugin: 'hadouken' }, obsoleto)

  // o que o CLI e a releitura chamaram durante o clique: a recarga do gancho e o que o painel fez.
  const cenario = async (aba: string, novo: unknown, agir: (ui: any) => Promise<unknown>, preparar?: (ui: any) => Promise<unknown>) => {
    dados = COMPLETO()
    const ui = await abrir($, aba)
    await preparar?.(ui)
    const inicio = v.argv.length
    antes = async () => {
      dados = novo
      await $.session.start(sessao)
    }
    await agir(ui)
    await ui.unmount()
    return v.argv.slice(inicio).map(comando)
  }

  expect(await cenario('barra', COMPLETO({}, [ITEM_TETO]), (ui) => ui.press({ key: 'linha:barra.mostrar.sessao' })), 'booleano').toEqual(['ler'])
  expect(await cenario('cota', COMPLETO({}, [ITEM_SESSAO]), (ui) => ui.input({ key: 'campo:guarda.teto5h', text: 'abc' }), (ui) => ui.press({ key: 'linha:guarda.teto5h' })), 'inteiro').toEqual(['ler'])
  expect(await cenario('modelos', COMPLETO({ agentes: [AGENTES[1]] }), (ui) => ui.select({ key: 'agente-modelo:revisor', value: 'opus' }), (ui) => ui.press({ key: 'agente:revisor' })), 'agente').toEqual(['ler'])
  expect(await cenario('modelos', COMPLETO({ subidas: [SUBIDAS[1]] }), (ui) => ui.press({ key: 'subida-confirmar:Explore' }), (ui) => ui.press({ key: 'subida-remover:Explore' })), 'subida').toEqual(['ler'])
  expect(await cenario('cota', COMPLETO({ janela: null }), (ui) => ui.input({ key: 'janela', text: 'off' }), (ui) => ui.press({ key: 'linha:janela' })), 'janela').toEqual(['ler', 'janela', 'ler'])
  expect(await cenario('saude', COMPLETO({ modo: null }), (ui) => ui.press({ key: 'modo-leve' })), 'modo').toEqual(['ler'])
  expect(await cenario('qualidade', COMPLETO({ aprendizado: null }, [ITEM_SESSAO]), (ui) => ui.press({ key: 'linha:aprendizado.ligado' })), 'aprendizado').toEqual(['ler'])

  // desfazer duas vezes: o segundo clique chega com o token já usado e não chama o CLI de novo.
  dados = COMPLETO()
  const ui = await abrir($, 'cota')
  await ui.press({ key: 'linha:guarda.teto5h' })
  await ui.input({ key: 'campo:guarda.teto5h', text: '85' })
  const feitos = chamadas(v, 'desfazer').length
  antes = async () => {
    await ui.press({ key: 'desfazer' })
  }
  await ui.press({ key: 'desfazer' })
  expect(chamadas(v, 'desfazer').length - feitos, 'desfazer').toBe(1)
  await ui.unmount()
})

// A `nesima` leitura do estado depois do clique em `elemento` devolve o estado que `mudar` faz do real: o que o
// painel leu um instante antes já não vale (dados nulos, item que saiu). O motor entrega o estado por `state.get`.
function estadoTrocado(on: any) {
  let alvo: string | null = null
  let contando = false
  let leituras = 0
  let nesima = 0
  let mudar: ((valor: any) => any) | null = null
  const arma = async (_: unknown, e: any, next: any) => {
    if (alvo !== null && e.element === alvo) {
      contando = true
      leituras = 0
    }
    return next(e)
  }
  on('ui.press', { plugin: 'hadouken' }, arma)
  on('ui.input', { plugin: 'hadouken' }, arma)
  on('ui.select', { plugin: 'hadouken' }, arma)
  on('state.get', async (_: unknown, e: any, next: any) => {
    const real = await next(e)
    if (!contando || mudar === null) return real
    leituras += 1
    if (leituras !== nesima) return real
    const f = mudar
    mudar = null
    contando = false
    // real = { value: { value: { shape, value: estado }, version } }
    const lido = real.value.value
    return { ...real, value: { ...real.value, value: { ...lido, value: f(lido.value) } } }
  })
  return (elemento: string, n: number, f: (valor: any) => any) => {
    alvo = elemento
    nesima = n
    mudar = f
  }
}

test('estado que muda entre a leitura do clique e a decisão: sem dados ou sem o item, o painel não grava, não chama o CLI e não relê (painel.tsx:208-209, 219, 224, 245, 277, 286, 294, 310, 343)', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] } : COMPLETO()) })
  const troca = estadoTrocado(on)
  const semDados = (valor: any) => ({ ...valor, dados: null })
  const semItem = (id: string) => (valor: any) => ({ ...valor, dados: { ...valor.dados, itens: valor.dados.itens.filter((i: any) => i.id !== id) } })
  const casos: { nome: string; aba: string; elemento: string; leitura: number; mudar: (valor: any) => any; agir: (ui: any) => Promise<unknown>; preparar?: (ui: any) => Promise<unknown> }[] = [
    { nome: 'alternar sem dados', aba: 'barra', elemento: 'linha:barra.mostrar.sessao', leitura: 2, mudar: semDados, agir: (ui) => ui.press({ key: 'linha:barra.mostrar.sessao' }) },
    { nome: 'gravarItem sem dados', aba: 'barra', elemento: 'linha:barra.mostrar.sessao', leitura: 3, mudar: semDados, agir: (ui) => ui.press({ key: 'linha:barra.mostrar.sessao' }) },
    { nome: 'gravarItem sem o item', aba: 'barra', elemento: 'linha:barra.mostrar.sessao', leitura: 3, mudar: semItem('barra.mostrar.sessao'), agir: (ui) => ui.press({ key: 'linha:barra.mostrar.sessao' }) },
    { nome: 'gravarInteiro sem dados', aba: 'cota', elemento: 'campo:guarda.teto5h', leitura: 2, mudar: semDados, agir: (ui) => ui.input({ key: 'campo:guarda.teto5h', text: 'abc' }), preparar: (ui) => ui.press({ key: 'linha:guarda.teto5h' }) },
    { nome: 'voltarAoPadrao sem dados', aba: 'cota', elemento: 'padrao:guarda.teto5h', leitura: 2, mudar: semDados, agir: (ui) => ui.press({ key: 'padrao:guarda.teto5h' }), preparar: (ui) => ui.press({ key: 'linha:guarda.teto5h' }) },
    { nome: 'escolherAgente sem dados', aba: 'modelos', elemento: 'agente-modelo:revisor', leitura: 2, mudar: semDados, agir: (ui) => ui.select({ key: 'agente-modelo:revisor', value: 'opus' }), preparar: (ui) => ui.press({ key: 'agente:revisor' }) },
    { nome: 'removerSubida sem dados', aba: 'modelos', elemento: 'subida-confirmar:Explore', leitura: 3, mudar: semDados, agir: (ui) => ui.press({ key: 'subida-confirmar:Explore' }), preparar: (ui) => ui.press({ key: 'subida-remover:Explore' }) },
    { nome: 'gravarJanela sem dados', aba: 'cota', elemento: 'janela', leitura: 2, mudar: semDados, agir: (ui) => ui.input({ key: 'janela', text: 'off' }), preparar: (ui) => ui.press({ key: 'linha:janela' }) },
    { nome: 'alternarModo sem dados', aba: 'saude', elemento: 'modo-leve', leitura: 2, mudar: semDados, agir: (ui) => ui.press({ key: 'modo-leve' }) },
    { nome: 'apertarAprendizado sem dados', aba: 'qualidade', elemento: 'linha:aprendizado.ligado', leitura: 2, mudar: semDados, agir: (ui) => ui.press({ key: 'linha:aprendizado.ligado' }) },
  ]
  for (const c of casos) {
    const ui = await abrir($, c.aba)
    await c.preparar?.(ui)
    const inicio = v.argv.length
    troca(c.elemento, c.leitura, c.mudar)
    await c.agir(ui)
    expect(v.argv.slice(inicio).map(comando), c.nome).toEqual([])
    await ui.unmount()
  }
})

test('janela sem texto: a mensagem diz "antes: sem janela" (gravarJanela, painel.tsx:295)', async ($, on) => {
  stubs(on, { cli: (argv) => (comando(argv) === 'janela' ? { ok: true, versao: 'v2' } : COMPLETO({ janela: { texto: null, aviso: null } })) })
  const ui = await abrir($, 'cota')
  await ui.press({ key: 'linha:janela' })
  await ui.input({ key: 'janela', text: 'seg-sex 9-21' })
  expect(await dizTexto(ui, 'gravado (antes: sem janela)')).toBe(true)
  await ui.unmount()
})

test('select de modelo do agente: "padrão" é o rótulo do valor padrao e os demais mostram o próprio nome (painel.tsx:467)', async ($, on) => {
  stubs(on, { cli: () => COMPLETO() })
  const ui = await abrir($, 'modelos')
  await ui.press({ key: 'agente:revisor' })
  expect((await ui.find({ key: 'agente-modelo:revisor' }))?.props.options).toEqual([
    { value: 'padrao', label: 'padrão' },
    { value: 'haiku', label: 'haiku' },
    { value: 'sonnet', label: 'sonnet' },
    { value: 'opus', label: 'opus' },
    { value: 'fable', label: 'fable' },
    { value: 'off', label: 'off' },
  ])
  await ui.unmount()
})

// ---- Aviso de config afrouxada (decisão do mantenedor, 18/12): o painel abrindo é o caminho de pessoa que o consome ----

const LINHA_AFROUXADAS = 'hadouken: a config foi afrouxada desde a última sessão: guarda.teto5h (terminal, 18/12 12:30). Para revisar: /hadouken:config.'
const corpoDe = (argv: string[]) => JSON.parse(argv[3] ?? '{}')

// O CLI só consome com `visto: true`, e a abertura só pede isso depois que o painel foi posto (2ª auditoria, C).
const comAviso = (argv: string[]) => ({ ...lerCom([ITEM_SESSAO, ITEM_TETO]), afrouxadas: corpoDe(argv).visto === true ? LINHA_AFROUXADAS : null })
const lidasDe = (v: Stubs) => v.argv.filter((a) => comando(a) === 'ler').map(corpoDe)

test('abertura do painel: lê sem visto, abre e só então lê com visto true; a linha aparece no topo', async ($, on) => {
  const v = stubs(on, { cli: comAviso })
  const r = await $.command.run(CHAMADA)
  expect(r.text).toContain('painel de configuração aberto')
  expect(lidasDe(v)).toEqual([{}, { visto: true }])
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: LINHA_AFROUXADAS })).toBeTruthy()
  await ui.unmount()
})

test('ui.open lança: o aviso não é consumido (nunca foi visto) e o núcleo responde', async ($, on) => {
  const v = stubs(on, { lanca: true, cli: comAviso })
  const r = await $.command.run(CHAMADA)
  expect(r.text).toBe('CORE')
  expect(lidasDe(v).filter((c) => c.visto === true)).toEqual([])
})

test('isPlaced false: o aviso não é consumido e o núcleo responde', async ($, on) => {
  const v = stubs(on, { abre: false, cli: comAviso })
  const r = await $.command.run(CHAMADA)
  expect(r.text).toBe('CORE')
  expect(lidasDe(v).filter((c) => c.visto === true)).toEqual([])
})

test('depois de gravar, a releitura é sem visto e a linha segue no topo', async ($, on) => {
  const v = stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'gravar') return { ok: true, versao: 'v2', desfazer: { antes: {}, versaoDepois: 'v2', ate: 1 }, afrouxou: [] }
      // o arquivo já foi consumido na abertura: leituras seguintes não trazem a linha
      return comAviso(argv)
    },
  })
  const ui = await abrir($)
  await ui.press({ key: 'linha:barra.mostrar.sessao' })
  const lidas = lidasDe(v)
  expect(lidas.slice(0, 2)).toEqual([{}, { visto: true }])
  expect(lidas.length).toBeGreaterThan(2)
  for (const c of lidas.slice(2)) expect(c).toEqual({})
  expect(await ui.find({ type: 'Text', text: LINHA_AFROUXADAS })).toBeTruthy()
  await ui.unmount()
})

test('sem aviso (afrouxadas null ou ausente) o topo do painel não ganha linha', async ($, on) => {
  stubs(on, { cli: () => lerCom([ITEM_SESSAO, ITEM_TETO]) })
  const ui = await abrir($)
  expect(await ui.find({ type: 'Text', text: /afrouxada/ })).toBeFalsy()
  await ui.unmount()
})

test('nenhum outro caminho do módulo lê com visto: argumento, Controle Remoto, limites e SDK', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'digitado' ? { ok: true, texto: 'TABELA' } : lerCom([ITEM_SESSAO, ITEM_TETO])) })
  await $.command.run({ ...CHAMADA, args: 'guarda.teto5h 80' })
  await $.command.run({ ...CHAMADA, origin: { kind: 'bridge' } })
  await $.command.run({ ...CHAMADA, args: 'guarda.teto5h 80', origin: { kind: 'bridge' } })
  await $.command.run({ ...CHAMADA, command: 'hadouken:limites', args: '' })
  await $.command.run({ ...CHAMADA, command: 'hadouken:limites', args: '', origin: { kind: 'bridge' } })
  await $.command.run({ ...CHAMADA, origin: { kind: 'sdk' } })
  expect(v.argv.filter((a) => corpoDe(a).visto === true)).toEqual([])
})

// ---- Mutação da Fatia 8 da v0.7.0: sobreviventes de hooks/painel.tsx (lerPainel, atom, topo) ----

const textosDo = async (ui: any) => (await ui.findAll({ type: 'Text' })).length

test('a etiqueta do estado do painel é painel-5 (painel.tsx:50)', async ($, on) => {
  stubs(on, { cli: () => lerCom([ITEM_SESSAO, ITEM_TETO]) })
  const formas: unknown[] = []
  on('state.get', async (_: unknown, e: any, next: any) => {
    const real = await next(e)
    formas.push(real?.value?.value?.shape)
    return real
  })
  const ui = await abrir($)
  await ui.unmount()
  expect(formas.filter((f) => f !== undefined).length).toBeGreaterThan(0)
  expect([...new Set(formas.filter((f) => f !== undefined))]).toEqual(['painel-5'])
})

test('leitura com ok false não abre o painel, mesmo trazendo itens (painel.tsx:112)', async ($, on) => {
  const v = stubs(on, { cli: () => ({ ok: false, itens: [ITEM_SESSAO, ITEM_TETO] }) })
  const r = await $.command.run(CHAMADA)
  expect(r.text).toBe('CORE')
  expect(v.abertos).toEqual([])
})

test('afrouxadas ausente, nula, vazia ou que não é texto: o topo não ganha linha (painel.tsx:113, 126, 550)', async ($, on) => {
  const base = lerCom([ITEM_SESSAO, ITEM_TETO])
  let valor: unknown = null
  stubs(on, { cli: () => ({ ...base, afrouxadas: valor }) })
  const textosCom = async (v: unknown) => {
    valor = v
    const ui = await abrir($)
    const n = await textosDo(ui)
    await ui.unmount()
    return n
  }
  // A linha do aviso é um Text a mais: a contagem com aviso é a prova de que a conta o vê.
  const sem = await textosCom(null)
  expect(await textosCom('hadouken: a config foi afrouxada')).toBe(sem + 1)
  for (const v of [undefined, '', 42, true]) expect(await textosCom(v), `afrouxadas=${JSON.stringify(v)}`).toBe(sem)
})

test('painel que não chegou a abrir guarda afrouxadas nulo, e não vazio (painel.tsx:126)', async ($, on) => {
  const base = lerCom([ITEM_SESSAO, ITEM_TETO])
  const v = stubs(on, { abre: false, cli: () => base })
  await $.command.run(CHAMADA)
  expect(v.abertos.length).toBe(1)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  // Vazio desenharia uma linha de aviso em branco.
  expect((await ui.findAll({ type: 'Text' })).filter((t: any) => t.text === '')).toEqual([])
  await ui.unmount()
})



// ---- Redesenho do painel: busca, setas, cursor, tela pequena e forma antiga ----

const chavesDasLinhas = async (ui: any): Promise<string[]> =>
  (await ui.findAll({ type: 'Button' })).map((b: any) => b.props.key ?? b.key).filter((k: string) => /^(linha|agente|subida-remover):|^modo-leve$/.test(k))
const keyBusca = async (ui: any): Promise<string> => {
  const campo = (await ui.findAll({ type: 'Input' })).find((i: any) => String(i.props.key ?? i.key).startsWith('busca:'))
  return campo.props.key ?? campo.key
}

test('busca: acha em todas as abas, sem acento e com as palavras em qualquer ordem; sem resultado, diz', async ($, on) => {
  stubs(on, { cli: () => COMPLETO() })
  const ui = await abrir($, 'cota')
  const campo = await keyBusca(ui)
  await ui.input({ key: campo, text: 'SESSAO mostrar', kind: 'change' })
  expect(await chavesDasLinhas(ui)).toEqual(['linha:barra.mostrar.sessao'])
  expect(await ui.find({ type: 'Text', text: 'Barra › Mostrar na barra' })).toBeTruthy() // de que aba veio
  expect((await ui.find({ key: 'aba:cota' }))?.props.label).toBe('Cota') // nenhuma aba acesa: a lista não é a dela
  await ui.input({ key: campo, text: 'guarda.teto5h', kind: 'change' })
  expect(await chavesDasLinhas(ui)).toEqual(['linha:guarda.teto5h'])
  await ui.input({ key: campo, text: 'teto xpto', kind: 'change' })
  expect(await chavesDasLinhas(ui)).toEqual([])
  expect(await ui.find({ type: 'Text', text: 'Nenhum ajuste com esse nome.' })).toBeTruthy()
  await ui.input({ key: campo, text: '  ', kind: 'change' })
  expect(await chavesDasLinhas(ui)).toEqual(['linha:guarda.teto5h', 'linha:guarda.teto7d', 'linha:janela'])
  await ui.unmount()
})

test('busca: trocar de aba e reabrir pelo comando limpam o filtro e o campo; a aba fica', async ($, on) => {
  stubs(on, { cli: () => COMPLETO() })
  let ui = await abrir($, 'cota')
  const campo = await keyBusca(ui)
  await ui.input({ key: campo, text: 'sessao', kind: 'change' })
  await ui.press({ key: 'aba:saude' })
  expect(await chavesDasLinhas(ui)).toEqual(['modo-leve', 'linha:saude.ram.alerta'])
  expect(await keyBusca(ui)).not.toBe(campo) // campo novo nasce vazio

  await ui.press({ key: 'linha:saude.ram.alerta' })
  const antes = await keyBusca(ui)
  await ui.input({ key: antes, text: 'teto', kind: 'change' })
  await ui.unmount()
  await $.command.run(CHAMADA)
  ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await keyBusca(ui)).not.toBe(antes)
  expect((await ui.find({ key: 'aba:saude' }))?.props.label).toBe('[Saúde]')
  expect(await chavesDasLinhas(ui)).toEqual(['modo-leve', 'linha:saude.ram.alerta'])
  expect(await ui.find({ key: 'campo:saude.ram.alerta' })).toBeUndefined()
  await ui.unmount()
})

// O kit de teste não levanta `ui.key`: a decisão de cada tecla é uma função pura e é ela que se testa aqui.
const estadoCom = (extra: Record<string, unknown> = {}, itens: unknown[] = [ITEM_TETO, ITEM_APERTADO, ITEM_SESSAO]) => ({
  aba: 'cota', foco: null, busca: '', buscaVez: 3, editando: null, mensagem: null, desfazer: null, armado: null, executando: false,
  dados: { itens, avisos: [], agentes: AGENTES, subidas: SUBIDAS, janela: { texto: null, aviso: null }, aprendizado: null, modo: { leve: false, ateMs: null }, versao: 'v1', afrouxadas: null }, ...extra,
}) as any
const irPara = (foco: string | null, key: string, extra: Record<string, unknown> = {}) => passoDaTecla(estadoCom({ foco, ...extra }), key)

test('setas: ↑↓ andam da busca pela lista da aba até os botões do rodapé, e param nas pontas', () => {
  const ordem = ['busca:3', 'linha:guarda.teto5h', 'linha:guarda.teto7d', 'linha:janela', 'desfazer', 'padrao-tudo']
  const com = { desfazer: TOKEN }
  ordem.forEach((foco, n) => {
    expect(irPara(foco, 'down', com), foco).toMatchObject({ foco: ordem[Math.min(n + 1, ordem.length - 1)] })
    expect(irPara(foco, 'up', com), foco).toMatchObject({ foco: ordem[Math.max(n - 1, 0)] })
  })
  expect(irPara(null, 'down')).toEqual({ foco: 'busca:3', topo: true }) // sem foco conhecido, começa na busca
  expect(irPara('linha:janela', 'down')).toMatchObject({ foco: 'padrao-tudo' }) // sem token não há "desfazer"
  // na primeira linha o título da seção volta à vista; da segunda em diante a rolagem é do motor.
  expect(irPara('linha:guarda.teto7d', 'up')).toEqual({ foco: 'linha:guarda.teto5h', topo: true })
  expect(irPara('linha:janela', 'up')).toEqual({ foco: 'linha:guarda.teto7d', topo: false })
  // de dentro do campo aberto, anda a partir da linha dona.
  for (const foco of ['campo:guarda.teto5h', 'padrao:guarda.teto5h']) expect(irPara(foco, 'down'), foco).toMatchObject({ foco: 'linha:guarda.teto7d' })
  expect(irPara('janela', 'up')).toMatchObject({ foco: 'linha:guarda.teto7d' })
  // com busca, a lista é a do resultado.
  expect(irPara('busca:3', 'down', { busca: 'sessao' })).toMatchObject({ foco: 'linha:barra.mostrar.sessao' })
})

test('setas: ←→ trocam a aba e dão a volta; / volta à busca; onde se digita ou escolhe, a tecla segue', () => {
  expect(irPara('busca:3', 'right')).toEqual({ aba: 'barra', voltaABusca: false })
  expect(irPara('busca:3', 'left')).toEqual({ aba: 'saude', voltaABusca: false })
  expect(irPara('busca:3', 'right', { aba: 'saude' })).toEqual({ aba: 'cota', voltaABusca: false })
  expect(irPara('linha:guarda.teto5h', 'right')).toEqual({ aba: 'barra', voltaABusca: true })
  expect(irPara('linha:guarda.teto5h', '/')).toEqual({ foco: 'busca:3', topo: true })
  expect(irPara('busca:3', '/')).toBe(null)
  for (const k of ['left', 'right']) expect(irPara('busca:3', k, { busca: 'teto' }), k).toBe(null)
  for (const foco of ['campo:guarda.teto5h', 'janela', 'agente-modelo:revisor', 'agente-effort:revisor']) {
    for (const k of ['left', 'right', '/']) expect(irPara(foco, k), `${foco} ${k}`).toBe(null)
  }
  for (const k of ['up', 'down']) expect(irPara('agente-modelo:revisor', k, { aba: 'modelos' }), k).toBe(null)
  expect(passoDaTecla(estadoCom({ dados: null }), 'right')).toBe(null)
})

test('tela baixa: a ajuda e a moldura da busca saem para sobrar lista; estreita: o que destoa vai só ao rodapé', async ($, on) => {
  stubs(on, { cli: () => COMPLETO() })
  await $.command.run(CHAMADA)
  const monta = (bodyColumns: number, bodyRows: number) => $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns, scroll: { offset: 0, bodyRows } } } as any)
  const tem = async (ui: any, t: RegExp) => Boolean(await ui.find({ type: 'Text', text: t }))
  let ui = await monta(110, 30)
  await ui.press({ key: 'aba:cota' })
  expect(await tem(ui, /Enter mudar/)).toBe(true)
  expect((await ui.findAll({ type: 'Box' })).some((b: any) => b.props?.borderStyle === 'round')).toBe(true)
  expect(await tem(ui, /^padrão 90%$/)).toBe(true)
  await ui.unmount()
  ui = await monta(56, 14)
  expect(await tem(ui, /Enter mudar/)).toBe(false)
  expect((await ui.findAll({ type: 'Box' })).some((b: any) => b.props?.borderStyle === 'round')).toBe(false)
  expect(await tem(ui, /^padrão 90%$/)).toBe(false)
  expect((await ui.find({ key: 'linha:guarda.teto5h' }))?.props.label).toContain('(padrão: 90 %)') // o nome do botão segue inteiro
  await ui.unmount()
})

// Um Claude Code entre a 2.1.333 e a 2.1.336 recusa o botão com colunas: o desenho falha e o `.catch` põe a forma em texto.
test('forma antiga: quando o desenho em colunas falha, a mesma tela sai em texto corrido e ainda grava', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] } : COMPLETO()) })
  let quebrar = false
  on('state.get', async (_: unknown, e: any, next: any) => {
    if (!quebrar) return next(e)
    quebrar = false
    return { value: null, version: 1 }
  })
  await $.command.run(CHAMADA)
  quebrar = true
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(quebrar).toBe(false)
  expect((await ui.find({ key: 'linha:guarda.teto5h' }))?.text).toBe('Teto da janela de 5 h: 80 % (padrão: 90 %) 50–100')
  expect((await ui.findAll({ type: 'Box' })).some((b: any) => b.props?.overflowY === 'scroll')).toBe(false)
  await ui.press({ key: 'linha:guarda.teto5h' })
  await ui.input({ key: 'campo:guarda.teto5h', text: '85' })
  expect(corpo(chamadas(v, 'gravar')[0]!).mudancas).toEqual({ 'guarda.teto5h': 85 })
  await ui.unmount()
})

test('grupo que a tela não conhece aparece em Saúde › Outros, em vez de sumir', async ($, on) => {
  stubs(on, { cli: () => lerCom([ITEM_SESSAO, { ...GRUPO, id: 'novidade.x', grupo: 'novidade', rotulo: 'Novidade' }]) })
  const ui = await abrir($, 'saude')
  expect(await ui.find({ type: 'Text', text: 'Outros' })).toBeTruthy()
  expect(await chavesDasLinhas(ui)).toEqual(['linha:novidade.x'])
  await ui.unmount()
})

// ---- Correções da revisão da 0.9.6 ----

test('subida: o primeiro Enter só abre a opção de remover; nada vai ao CLI antes do segundo', async ($, on) => {
  const v = stubs(on, { cli: () => COMPLETO() })
  const ui = await abrir($, 'modelos')
  await ui.press({ key: 'subida-remover:Explore' })
  expect(chamadas(v, 'subida-remover')).toEqual([])
  expect((await ui.find({ key: 'subida-confirmar:Explore' }))?.text).toContain('remover: Explore')
  expect(donoDo('subida-confirmar:hadouken:mecanico')).toBe('subida-remover:hadouken:mecanico')
  await ui.press({ key: 'subida-remover:Explore' }) // de novo na linha: desiste
  expect(await ui.find({ key: 'subida-confirmar:Explore' })).toBeUndefined()
  expect(chamadas(v, 'subida-remover')).toEqual([])
  await ui.unmount()
})

test('trocar de aba, por clique ou por seta, desarma o aprendizado, fecha o campo e só renova a busca que tinha texto', () => {
  const antes = estadoCom({ armado: 'aprendizado:ligar', editando: 'guarda.teto5h', mensagem: { linha: 'x', texto: 'y' }, desfazer: TOKEN })
  expect(naAba(antes, 'barra')).toEqual({ ...antes, aba: 'barra', armado: null, editando: null, mensagem: null })
  expect(naAba(estadoCom({ busca: 'teto' }), 'barra')).toMatchObject({ busca: '', buscaVez: 4 })
})

test('gravar fecha só o próprio campo: o que a pessoa abriu enquanto o CLI rodava continua aberto', async ($, on) => {
  let soltar = () => {}
  const espera = new Promise<void>((pronto) => {
    soltar = pronto
  })
  stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? espera.then(() => ({ ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] })) : COMPLETO()) })
  const ui = await abrir($, 'cota')
  await ui.press({ key: 'linha:guarda.teto5h' })
  const gravando = ui.input({ key: 'campo:guarda.teto5h', text: '70' })
  await ui.press({ key: 'linha:guarda.teto7d' })
  soltar()
  await gravando
  expect(await ui.find({ key: 'campo:guarda.teto7d' })).toBeTruthy()
  expect(await ui.find({ key: 'campo:guarda.teto5h' })).toBeUndefined()
  await ui.unmount()
})

test('horário de trabalho aparece inteiro em qualquer largura', async ($, on) => {
  const horario = 'seg–sex 09:00–21:00'
  stubs(on, { cli: () => COMPLETO({ janela: { texto: horario, aviso: null } }) })
  await $.command.run(CHAMADA)
  for (const bodyColumns of [38, 60, 78, 82, 100, 160]) {
    const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns }, surface: 'terminal' })
    const linha = await ui.find({ key: 'linha:janela' })
    const colunas = (linha as any).children[0].children.filter((c: any) => c?.type === 'Box').map((c: any) => c.props.width)
    expect(colunas[1], `${bodyColumns}`).toBeGreaterThanOrEqual(horario.length)
    expect(colunas[0] + colunas[1], `${bodyColumns}`).toBeLessThanOrEqual(bodyColumns)
    // Sem espaço sobrando, o nome cede só o que o horário precisa.
    if (bodyColumns === 60) expect(colunas).toEqual([60 - 2 - horario.length, horario.length])
    await ui.unmount()
  }
})

test('busca: acha o horário por "janela" e os agentes por "effort"', async ($, on) => {
  stubs(on, { cli: () => COMPLETO() })
  const ui = await abrir($, 'cota')
  const campo = await keyBusca(ui)
  await ui.input({ key: campo, text: 'janela', kind: 'change' })
  expect(await chavesDasLinhas(ui)).toContain('linha:janela')
  await ui.input({ key: campo, text: 'effort', kind: 'change' })
  expect(await chavesDasLinhas(ui)).toEqual(['agente:revisor', 'agente:busca'])
  await ui.unmount()
})

test('Enter: nas linhas e nos botões do rodapé é do painel; no campo, na busca e na escolha é do motor; a caminho, vale o destino', () => {
  for (const meu of ['linha:guarda.teto5h', 'linha:janela', 'agente:revisor', 'subida-remover:Explore', 'modo-leve', 'desfazer', 'padrao-tudo']) expect(alvoDoEnter(meu, null), meu).toBe(meu)
  for (const dele of [null, 'busca:0', 'campo:guarda.teto5h', 'janela', 'padrao:guarda.teto5h', 'agente-modelo:revisor', 'subida-confirmar:Explore', 'aba:cota']) expect(alvoDoEnter(dele, null), String(dele)).toBeNull()
  expect(alvoDoEnter('linha:guarda.teto5h', { foco: 'linha:guarda.teto7d' })).toBe('linha:guarda.teto7d')
})

test('setas em sequência: cada uma parte de onde a anterior vai deixar o cursor, mesmo antes de ele chegar', () => {
  const p = estadoCom({ aba: 'cota', foco: 'busca:3' })
  expect(depoisDe(p, null)).toBe(p)
  const primeira = passoDaTecla(p, 'down') as { foco: string }
  const segunda = passoDaTecla(depoisDe(p, { foco: primeira.foco }), 'down') as { foco: string }
  expect([primeira.foco, segunda.foco]).toEqual(['linha:guarda.teto5h', 'linha:guarda.teto7d'])
  const aba = depoisDe({ ...p, busca: 'teto', armado: 'x' } as any, { foco: 'busca:4', aba: 'barra' })
  expect(aba).toMatchObject({ aba: 'barra', busca: '', buscaVez: 4, foco: 'busca:4', armado: null })
  expect(passoDaTecla(aba, 'down')).toMatchObject({ foco: 'linha:barra.mostrar.sessao' })
})

// ---- Furos que a mutação mostrou ----

test('lista: nome sem o prefixo que a seção já diz, só quando ele está lá; aba guardada que sumiu cai na primeira', () => {
  const nomes = todasAsLinhas(estadoCom({}, [ITEM_ROT, { ...ITEM_ROT, id: 'roteamento.x', rotulo: 'Roteamento: negar N2' }])).map((l) => l.nome)
  expect(nomes).toEqual(['Horário de trabalho', 'revisor', 'busca', 'Explore', 'busca', 'Negar N1', 'Negar N2', 'Modo leve'])
  const p = estadoCom({ aba: 'avisos' })
  expect(abaAtual(p, todasAsLinhas(p))).toBe('cota')
  expect(abaAtual({ ...p, aba: 'barra' }, todasAsLinhas(p))).toBe('barra')
})

test('busca: o nome da aba conta, e palavras vizinhas não se emendam', () => {
  const acha = (busca: string) => linhasVisiveis(estadoCom({ busca })).map((l) => l.key)
  expect(acha('modelos explore')).toEqual(['subida-remover:Explore'])
  expect(acha('cota explore')).toEqual([])
  expect(acha('modelossubidas')).toEqual([])
})

test('cursor: a escolha aberta conta como a linha do agente; sem nada mudado, ↓ para na última linha; a ida sem aba mantém a aba', () => {
  expect(donoDo('agente-effort:revisor')).toBe('agente:revisor')
  const p = estadoCom({ foco: 'linha:janela' }, [])
  expect(passoDaTecla(p, 'down')).toEqual({ foco: 'linha:janela', topo: true })
  expect(depoisDe(p, { foco: 'busca:3' })).toEqual({ ...p, foco: 'busca:3' })
})

test('rodapé: da linha com o cursor, diz o id, a faixa e o padrão; do agente, o padrão dele; da subida, que dá para remover', async ($, on) => {
  stubs(on, { cli: () => COMPLETO() })
  let foco: string | null = null
  // O kit de teste não move o cursor: o foco entra pelo estado.
  on('state.get', async (_: unknown, e: any, next: any) => {
    const r = await next(e)
    const lido = r.value?.value
    return foco === null || lido?.value == null ? r : { ...r, value: { ...r.value, value: { ...lido, value: { ...lido.value, foco } } } }
  })
  const diz = async (aba: string, onde: string | null, texto: RegExp) => {
    foco = null
    const ui = await abrir($, aba)
    foco = onde
    await ui.unmount()
    const outra = await $.ui.mount({ ...PANE, surface: 'terminal' })
    expect(await outra.find({ type: 'Text', text: texto }), String(onde)).toBeTruthy()
    await outra.unmount()
  }
  await diz('cota', 'linha:guarda.teto5h', /^guarda\.teto5h · de 50 a 100 ?% · padrão 90 ?%/)
  await diz('barra', 'linha:barra.mostrar.sessao', /^barra\.mostrar\.sessao · padrão desligado$/)
  await diz('cota', 'linha:janela', /^dias e horas em que você trabalha/)
  await diz('modelos', 'agente:busca', /padrão haiku · low$/)
  await diz('modelos', 'subida-remover:Explore', /Enter abre a opção de remover$/)
  await diz('saude', 'modo-leve', /^reduz o trabalho do hadouken/)
})

test('colunas: horário e modo leve ligados saem em destaque; sem horário, apagado e com o que vale no lugar', async ($, on) => {
  let dados: unknown = COMPLETO({ janela: { texto: 'seg–sex 09:00–21:00', aviso: null }, modo: { leve: true, ateMs: null } })
  stubs(on, { cli: () => dados })
  const valor = async (ui: any, key: string) => (await ui.find({ key }))?.children[0].children[1].children[0]
  const monta = async (aba: string) => {
    await $.command.run(CHAMADA)
    const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 110 }, surface: 'terminal' })
    await ui.press({ key: `aba:${aba}` })
    return ui
  }
  let ui = await monta('cota')
  expect((await valor(ui, 'linha:janela')).props).toMatchObject({ bold: true, dimColor: false })
  await ui.press({ key: 'aba:saude' })
  expect((await valor(ui, 'modo-leve')).props).toMatchObject({ bold: true, dimColor: false })
  await ui.unmount()
  dados = COMPLETO({ janela: { texto: null, aviso: null } })
  ui = await monta('cota')
  expect((await valor(ui, 'linha:janela')).props).toMatchObject({ bold: false, dimColor: true })
  await ui.press({ key: 'aba:modelos' })
  expect((await valor(ui, 'subida-remover:Explore')).props).toMatchObject({ bold: false, dimColor: false })
  await ui.press({ key: 'aba:cota' })
  expect(await ui.find({ type: 'Text', text: '168 h corridas' })).toBeTruthy()
  await ui.press({ key: 'aba:saude' })
  expect((await valor(ui, 'modo-leve')).props).toMatchObject({ bold: false, dimColor: true })
  await ui.unmount()
})

// ---- v1.0.1: a janela no idioma da pessoa ----

// O CLI manda `idioma` e os rótulos já traduzidos; o resto dos textos é da janela.
const ITEM_SESSAO_EN = { ...ITEM_SESSAO, rotulo: 'Status bar: show session id' }
const ITEM_IDIOMA = {
  id: 'geral.idioma', grupo: 'geral', rotulo: 'Idioma do Hadouken', unidade: '', tipo: 'opcao', min: null, max: null,
  opcoes: { sistema: 'o do sistema', pt: 'português', en: 'inglês' }, padrao: 'sistema', valor: 'pt', aperto: null,
}
const EM_INGLES = (extra: Record<string, unknown> = {}, itens: unknown[] = [ITEM_SESSAO_EN, ITEM_TETO]) => ({ ...COMPLETO(extra, itens), idioma: 'en' })
const UM_DE_CADA_SECAO = [
  'guarda.ligada', 'guarda.teto5h', 'guarda.teto7d', 'guarda.fable.tetoPct', 'guarda.liberacao.maxH', 'geral.idioma', 'barra.mostrar.sessao',
  'barra.ctx.amarelo', 'painel.animarLogo', 'alertas.projecao7dH', 'alertas.dicas', 'qualidade.cards', 'aprendizado.ligado', 'roteamento.avisos',
  'roteamento.otimizacoes.saidaGrande', 'protecoes.hooks', 'saude.ligado', 'saude.compat', 'novidade.x',
].map((id) => ({ ...ITEM_SESSAO, id, rotulo: id }))
const estadoNoIdioma = (idioma: string) => ({
  aba: 'cota', foco: null, busca: '', buscaVez: 0, editando: null, mensagem: null, desfazer: null, armado: null, executando: false,
  dados: { ...COMPLETO({}, UM_DE_CADA_SECAO), idioma },
}) as any

test('idioma en: título, resposta, abas, seções, linhas e ajuda saem em inglês', async ($, on) => {
  const v = stubs(on, { cli: () => EM_INGLES() })
  const r = await $.command.run(CHAMADA)
  expect(r.text).toBe('settings panel open.')
  expect(v.abertos[0]).toMatchObject({ title: 'hadouken: settings' })
  const ui = await $.ui.mount({ ...PANE, props: { ...PANE.props, bodyColumns: 110 }, surface: 'terminal' })
  await ui.press({ key: 'aba:barra' })
  expect((await ui.find({ key: 'aba:barra' }))?.props.label).toBe('[Status bar]')
  expect((await ui.find({ key: 'linha:barra.mostrar.sessao' }))?.props.label).toBe('Status bar: show session id: off')
  expect(await ui.find({ type: 'Text', text: 'Show in status bar' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Session id/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Esc close$/ })).toBeTruthy()
  await ui.press({ key: 'aba:cota' })
  expect((await ui.find({ key: 'linha:janela' }))?.props.label).toBe('Work hours: none (all 168 h)')
  await ui.press({ key: 'linha:guarda.teto5h' })
  expect((await ui.find({ key: 'campo:guarda.teto5h' }))?.props).toMatchObject({ label: 'new value', submitLabel: 'save', placeholder: 'enter a whole number from 50 to 100' })
  await ui.unmount()
})

test('idioma: as mesmas seções, itens e abas nas duas línguas, só com outros nomes', () => {
  const pt = todasAsLinhas(estadoNoIdioma('pt'))
  const en = todasAsLinhas(estadoNoIdioma('en'))
  expect(en.map((l) => [l.key, l.aba])).toEqual(pt.map((l) => [l.key, l.aba]))
  const cortes = (linhas: typeof pt) => linhas.map((l, n) => n > 0 && linhas[n - 1]!.secao !== l.secao)
  expect(cortes(en)).toEqual(cortes(pt))
  expect([...new Set(en.filter((l, n) => l.secao === pt[n]!.secao).map((l) => l.secao))]).toEqual(['Fable', 'Hadouken'])
  expect(abasDe(en, 'en').map((a) => a.id)).toEqual(abasDe(pt).map((a) => a.id))
  expect(abasDe(en, 'en').map((a) => a.nome)).toEqual(['Quota', 'Status bar', 'Alerts', 'Quality', 'Models', 'Protection', 'Health'])
  expect(en.find((l) => l.key === 'modo-leve')?.nome).toBe('Light mode')
  expect(en.find((l) => l.key === 'linha:janela')?.nome).toBe('Work hours')
})

test('idioma en: a busca acha pelo nome em inglês da aba e da seção', () => {
  expect(linhasVisiveis({ ...estadoNoIdioma('en'), busca: 'status bar language' }).map((l) => l.key)).toEqual(['linha:geral.idioma'])
  expect(linhasVisiveis({ ...estadoNoIdioma('en'), busca: 'work hours' }).map((l) => l.key)).toEqual(['linha:janela'])
})

test('idioma: trocar na janela relê e já sai no novo, inclusive o "gravado"', async ($, on) => {
  let idioma = 'pt'
  stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'gravar') {
        idioma = 'en'
        return { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] }
      }
      return { ...COMPLETO({}, [{ ...ITEM_IDIOMA, valor: idioma }]), idioma }
    },
  })
  const ui = await abrir($, 'barra')
  expect((await ui.find({ key: 'aba:barra' }))?.props.label).toBe('[Barra]')
  await ui.press({ key: 'linha:geral.idioma' })
  expect((await ui.find({ key: 'aba:barra' }))?.props.label).toBe('[Status bar]')
  expect(await ui.find({ type: 'Text', text: 'saved' })).toBeTruthy()
  expect((await ui.find({ key: 'desfazer' }))?.text).toBe('Undo last')
  await ui.unmount()
})

test('idioma en: agente, modo leve e aprendizado falam inglês', async ($, on) => {
  let modo = { leve: false, ateMs: null }
  stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'modo') modo = { leve: true, ateMs: null }
      if (comando(argv) !== 'ler') return { ok: true, versao: 'v2' }
      return EM_INGLES({ modo }, [ITEM_APR])
    },
  })
  const ui = await abrir($, 'modelos')
  await ui.press({ key: 'agente:revisor' })
  await ui.select({ key: 'agente-modelo:revisor', value: 'opus' })
  expect(await ui.find({ type: 'Text', text: 'saved (was: sonnet high)' })).toBeTruthy()
  await ui.press({ key: 'aba:saude' })
  await ui.press({ key: 'modo-leve' })
  expect(await ui.find({ type: 'Text', text: 'light mode on' })).toBeTruthy()
  await ui.press({ key: 'aba:qualidade' })
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(await ui.find({ type: 'Text', text: /press Enter again to confirm$/ })).toBeTruthy()
  await ui.unmount()
})

test('idioma: depois de aberto em inglês, as recusas saem em inglês', async ($, on) => {
  stubs(on, { cli: () => EM_INGLES() })
  await $.command.run(CHAMADA)
  const origem = await $.command.run({ ...CHAMADA, origin: { kind: 'scheduled-trigger' } })
  expect(origem.text).toBe('hadouken: nothing changed. This command only works when you type it in a session (terminal, Desktop or VS Code).')
  const remoto = await $.command.run({ command: 'hadouken:liberar', args: '1h', origin: { kind: 'bridge' } } as any)
  expect(remoto.text).toBe('hadouken: nothing changed. This command does not work over Remote Control.')
})

test('idioma: os dois conjuntos de textos da janela têm as mesmas chaves, sem texto vazio', () => {
  const chaves = (o: object, raiz = ''): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' && v !== null ? chaves(v, `${raiz}${k}.`) : [`${raiz}${k}:${typeof v}`])).sort()
  expect(chaves(TEXTOS.en)).toEqual(chaves(TEXTOS.pt))
  expect(Object.values(TEXTOS.en).filter((v) => v === '')).toEqual([])
})
