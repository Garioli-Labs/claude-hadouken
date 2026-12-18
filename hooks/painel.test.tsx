import { expect, test } from 'claude-code/testing'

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
  expect(await ui.find({ text: /Barra: mostrar id da sessão/ })).toBeTruthy()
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

test('sdk sem argumento chama next', async ($, on) => {
  const v = stubs(on)
  const r = await $.command.run({ ...CHAMADA, origin: { kind: 'sdk' } })
  expect(r.text).toBe('CORE')
  expect(v.core).toEqual(['|sdk'])
  expect(v.abertos.length).toBe(0)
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
  expect((await ui.find({ key: 'linha:barra.mostrar.sessao' }))?.text).toContain('sessão: desligado')
  await ui.press({ key: 'linha:barra.mostrar.sessao' })

  const gravar = v.argv.find((a) => comando(a) === 'gravar')!
  expect(gravar[0]).toBe('node')
  expect(String(gravar[1]).endsWith('/src/painel-cli.js')).toBe(true)
  expect(corpo(gravar)).toEqual({ mudancas: { 'barra.mostrar.sessao': true }, versao: 'v1', superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'gravado' })).toBeTruthy()
  expect((await ui.find({ key: 'linha:barra.mostrar.sessao' }))?.text).toContain('sessão: ligado')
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
    expect((await ui.find({ key: 'linha:barra.mostrar.sessao' }))?.text).toContain('sessão: desligado')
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
  expect((await ui.find({ key: 'linha:barra.mostrar.sessao' }))?.text).toContain('sessão: ligado')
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
  const ui = await abrir($, 'guarda')
  const teto = await ui.find({ key: 'linha:guarda.teto7d' })
  expect(teto?.text).toContain('95 %')
  expect(teto?.text).toContain('(padrão: 90 %)')
  expect(teto?.text).toContain('50–100')
  expect(teto?.text).toContain('apertado pelo aprendizado: 80 %')
  const igual = await ui.find({ key: 'linha:guarda.teto5h' })
  expect(igual?.text).not.toContain('apertado')
  await ui.unmount()
})

test('T12: painel estreito (30 colunas) mantém valor e estado inteiros na árvore', async ($, on) => {
  stubs(on, { cli: () => lerCom([ITEM_APERTADO]) })
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await abrir($, 'guarda', surface, 30)
    const linha = await ui.find({ key: 'linha:guarda.teto7d' })
    expect(linha?.text).toBe('Teto da semana: 95 % (padrão: 90 %) 50–100 apertado pelo aprendizado: 80 %')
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

for (const [nome, origin] of [['origem ausente', undefined], ['bridge', { kind: 'bridge' }], ['unclassified', { kind: 'unclassified' }]] as const) {
  test(`${nome} sem argumento não abre: chama next`, async ($, on) => {
    const v = stubs(on)
    const r = await $.command.run({ ...CHAMADA, origin })
    expect(r.text).toBe('CORE')
    expect(v.core).toEqual([`|${origin?.kind}`])
    expect(v.abertos.length).toBe(0)
    expect(v.argv.length).toBe(0)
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

test('inteiro: o Enter abre o campo; submit grava; abc mostra a faixa sem chamar o CLI (T7)', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] } : COMPLETO()) })
  const ui = await abrir($, 'guarda')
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
  const ui = await abrir($, 'guarda')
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
  const ui = await abrir($, 'guarda')
  await ui.press({ key: 'linha:guarda.teto5h' })
  await ui.input({ key: 'campo:guarda.teto5h', text: '95' })
  expect(await ui.find({ type: 'Text', text: 'o amarelo deve ficar abaixo do vermelho' })).toBeTruthy()
  await ui.unmount()
})

test('padrão: padrao:<id> só quando difere; padrao-tudo e padrao:<id> chamam o CLI', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'padrao' ? { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] } : COMPLETO()) })
  const ui = await abrir($, 'guarda')
  expect(await ui.find({ key: 'padrao:guarda.teto5h' })).toBeTruthy() // 80 ≠ 90
  await ui.press({ key: 'padrao:guarda.teto5h' })
  expect(corpo(chamadas(v, 'padrao')[0]!)).toEqual({ ids: ['guarda.teto5h'], versao: 'v1', superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'gravado' })).toBeTruthy()
  await ui.press({ key: 'padrao-tudo' })
  expect(corpo(chamadas(v, 'padrao')[1]!)).toEqual({ versao: 'v1', superficie: 'terminal' })
  await ui.press({ key: 'aba:barra' })
  expect(await ui.find({ key: 'padrao:barra.mostrar.sessao' })).toBeUndefined() // já no padrão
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
  const ui = await abrir($, 'guarda')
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
  const ui = await abrir($, 'guarda')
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
  const ui = await abrir($, 'guarda')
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
  const ui = await abrir($, 'agentes')
  expect(await ui.find({ key: 'agente-modelo:revisor' })).toBeTruthy()
  await ui.select({ key: 'agente-modelo:revisor', value: 'opus' })
  expect(corpo(chamadas(v, 'agente')[0]!)).toEqual({ nome: 'revisor', escolha: { model: 'opus' }, versao: 'v1', superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'gravado (antes: sonnet high)' })).toBeTruthy()
  await ui.select({ key: 'agente-effort:revisor', value: 'max' })
  expect(corpo(chamadas(v, 'agente')[1]!)).toEqual({ nome: 'revisor', escolha: { effort: 'max' }, versao: 'v1', superficie: 'terminal' })
  await ui.select({ key: 'agente-modelo:busca', value: 'off' })
  expect(corpo(chamadas(v, 'agente')[2]!)).toEqual({ nome: 'busca', escolha: { model: 'off' }, versao: 'v1', superficie: 'terminal' })
  await ui.select({ key: 'agente-modelo:busca', value: 'padrao' })
  expect(corpo(chamadas(v, 'agente')[3]!).escolha).toEqual({ model: 'padrao' })
  await ui.unmount()
})

test('agente: modelo, effort e estado aparecem na linha; desligado mostra off', async ($, on) => {
  const agentes = [{ ...AGENTES[0], model: 'opus', ativo: false }, AGENTES[1]]
  stubs(on, { cli: () => COMPLETO({ agentes }) })
  const ui = await abrir($, 'agentes')
  const linha = await ui.find({ type: 'Text', text: /^revisor:/ })
  expect(linha?.text).toContain('revisor')
  expect(linha?.text).toContain('opus high')
  expect(linha?.text).toContain('desligado')
  expect(linha?.text).toContain('(padrão: sonnet high)')
  await ui.unmount()
})

test('agente: erro do CLI → não gravado e relê', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'agente' ? { __codigo: 1 } : COMPLETO()) })
  const ui = await abrir($, 'agentes')
  const antes = chamadas(v, 'ler').length
  await ui.select({ key: 'agente-modelo:revisor', value: 'opus' })
  expect(await ui.find({ type: 'Text', text: 'não gravado' })).toBeTruthy()
  expect(chamadas(v, 'ler').length).toBe(antes + 1)
  await ui.unmount()
})

test('subida: a lista "subidas aprovadas" mostra Explore e busca; remover Explore chama subida-remover', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'subida-remover' ? { ok: true, versao: 'v2' } : COMPLETO()) })
  const ui = await abrir($, 'roteamento')
  expect(await ui.find({ type: 'Text', text: /subidas aprovadas/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^Explore: opus/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^busca: sonnet/ })).toBeTruthy()
  await ui.press({ key: 'subida-remover:Explore' })
  expect(corpo(chamadas(v, 'subida-remover')[0]!)).toEqual({ agente: 'Explore', versao: 'v1', superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'removido (antes: opus)' })).toBeTruthy()
  await ui.unmount()
})

test('subida do aprendizado (chave hadouken:mecanico): o botão da linha manda a chave que existe no arquivo (auditoria v0.7.0, achado 4)', async ($, on) => {
  const agentes = [...AGENTES, { nome: 'mecanico', model: 'haiku', effort: 'low', ativo: true, padrao: { model: 'haiku', effort: 'low' }, subida: 'sonnet', subidaChave: 'hadouken:mecanico' }]
  const subidas = [{ agente: 'hadouken:mecanico', familia: 'sonnet' }]
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'subida-remover' ? { ok: true, versao: 'v2' } : COMPLETO({ agentes, subidas })) })
  const ui = await abrir($, 'agentes')
  expect((await ui.find({ type: 'Text', text: /^mecanico:/ }))?.text).toContain('subida: sonnet')
  await ui.press({ key: 'subida-remover:mecanico' })
  expect(corpo(chamadas(v, 'subida-remover')[0]!)).toEqual({ agente: 'hadouken:mecanico', versao: 'v1', superficie: 'terminal' })
  await ui.unmount()
})

test('subida: o agente da paleta com subida traz o remover na própria linha; sem subida, não', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'subida-remover' ? { ok: true, versao: 'v2' } : COMPLETO()) })
  const ui = await abrir($, 'agentes')
  expect(await ui.find({ key: 'subida-remover:revisor' })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /^busca:/ }))?.text).toContain('subida: sonnet')
  await ui.press({ key: 'subida-remover:busca' })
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
  const ui = await abrir($, 'janela')
  expect(await ui.find({ type: 'Text', text: /seg–sex 09:00–21:00/ })).toBeTruthy()
  await ui.input({ key: 'janela', text: 'seg-sex 9-21' })
  expect(corpo(chamadas(v, 'janela')[0]!)).toEqual({ texto: 'seg-sex 9-21', versao: 'v1', superficie: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'gravado (antes: seg–sex 09:00–21:00)' })).toBeTruthy()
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
  const ui = await abrir($, 'aprendizado')
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(chamadas(v, 'aprendizado').length).toBe(0)
  expect(await ui.find({ type: 'Text', text: /baixa o coletor e grava no settings\.json — Enter de novo confirma/ })).toBeTruthy()
  await ui.press({ key: 'linha:aprendizado.ligado' })
  const chamada = v.eventos.find((e) => comando(e.argv) === 'aprendizado')
  expect(corpo(chamada.argv)).toEqual({ ligar: true, superficie: 'terminal' })
  expect(chamada.init.timeoutMs).toBe(600000)
  expect((await ui.find({ key: 'linha:aprendizado.ligado' }))?.text).toContain('ligado')
  await ui.unmount()
})

test('aprendizado: outro press desarma; falha do CLI (T11) avisa e o estado segue o do arquivo', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'aprendizado' ? { ok: false, motivo: 'erro' } : COMPLETO()) })
  const ui = await abrir($, 'aprendizado')
  await ui.press({ key: 'linha:aprendizado.ligado' })
  await ui.press({ key: 'aba:barra' })
  await ui.press({ key: 'aba:aprendizado' })
  await ui.press({ key: 'linha:aprendizado.ligado' }) // arma de novo: não chama
  expect(chamadas(v, 'aprendizado').length).toBe(0)
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(chamadas(v, 'aprendizado').length).toBe(1)
  expect(await ui.find({ type: 'Text', text: 'não ligou o aprendizado; segue desligado' })).toBeTruthy()
  expect((await ui.find({ key: 'linha:aprendizado.ligado' }))?.text).toContain('desligado')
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
  expect((await ui.find({ key: 'modo-leve' }))?.text).toContain(`até ${hhmm(ateMs)}`)
  await ui.press({ key: 'modo-leve' })
  expect(corpo(chamadas(v, 'modo')[0]!)).toEqual({ leve: false, superficie: 'terminal' })
  expect((await ui.find({ key: 'modo-leve' }))?.text).toContain('desligado')
  await ui.press({ key: 'modo-leve' })
  expect(corpo(chamadas(v, 'modo')[1]!)).toEqual({ leve: true, superficie: 'terminal' })
  await ui.unmount()
})

test('abas agentes e janela aparecem com os dados', async ($, on) => {
  stubs(on, { cli: () => COMPLETO() })
  const ui = await abrir($, 'barra')
  expect(await ui.find({ key: 'aba:agentes' })).toBeTruthy()
  expect(await ui.find({ key: 'aba:janela' })).toBeTruthy()
  await ui.unmount()
})

test('sem os campos novos (leitura sem agentes e janela) o painel segue sem as abas', async ($, on) => {
  stubs(on, { cli: () => LER })
  const ui = await abrir($, 'barra')
  expect(await ui.find({ key: 'aba:agentes' })).toBeUndefined()
  expect(await ui.find({ key: 'aba:janela' })).toBeUndefined()
  expect(await ui.find({ key: 'linha:barra.mostrar.sessao' })).toBeTruthy()
  await ui.unmount()
})

// ---- Fatia 5, revisão: foco, aprendizado em andamento, desfazer, motivos ----

test('abre o painel com foco e Esc fecha; a aba ativa leva autoFocus, as outras e as linhas não', async ($, on) => {
  const v = stubs(on, { cli: () => COMPLETO() })
  const ui = await abrir($, 'barra')
  expect(v.abertos[0]).toMatchObject({ id: PAINEL, focus: true, closeOnEscape: true })
  expect((await ui.find({ key: 'aba:barra' }))?.props.autoFocus).toBe(true)
  expect((await ui.find({ key: 'aba:guarda' }))?.props.autoFocus).toBeUndefined()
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
  const ui = await abrir($, 'aprendizado')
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
  expect((await ui.find({ key: 'linha:aprendizado.ligado' }))?.text).toContain('ligado')
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(chamadas(v, 'aprendizado').length).toBe(1)
  expect(await ui.find({ type: 'Text', text: /tira o coletor do settings\.json — Enter de novo confirma/ })).toBeTruthy()
  await ui.unmount()
})

test('aprendizado: falha do CLI libera o botão (executando volta a false, armado a null)', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'aprendizado' ? { __rejeita: true } : COMPLETO()) })
  const ui = await abrir($, 'aprendizado')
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
    const ui = await abrir($, 'aprendizado')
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
  const ui = await abrir($, 'aprendizado')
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
  const ui = await abrir($, 'guarda')
  const comToken = async () => {
    await ui.press({ key: 'aba:guarda' })
    await ui.press({ key: 'linha:guarda.teto5h' })
    await ui.input({ key: 'campo:guarda.teto5h', text: '85' })
    expect(await ui.find({ key: 'desfazer' })).toBeTruthy()
  }
  await comToken()
  await ui.press({ key: 'aba:saude' })
  await ui.press({ key: 'modo-leve' })
  expect(await ui.find({ key: 'desfazer' })).toBeTruthy()
  await ui.press({ key: 'aba:agentes' })
  await ui.select({ key: 'agente-modelo:revisor', value: 'opus' })
  expect(await ui.find({ key: 'desfazer' })).toBeUndefined()
  await comToken()
  await ui.press({ key: 'aba:agentes' })
  await ui.press({ key: 'subida-remover:busca' })
  expect(await ui.find({ key: 'desfazer' })).toBeUndefined()
  await comToken()
  await ui.press({ key: 'aba:janela' })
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

    // config sem argumento: composer abre o painel; sdk e ausente seguem; bridge/unclassified mostram a tabela (next).
    const c0 = await rodar('config', '')
    if (classe === 'recusa') expect(c0.r.text, rotulo).toBe(RECUSA_ORIGEM)
    else if (origem === 'composer') expect(c0.v.abertos.length, rotulo).toBe(1)
    else expect(c0.r.text, rotulo).toBe('CORE')
    expect(c0.digitados, rotulo).toEqual([])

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
    const ui = await abrir($, 'guarda', surface)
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
  const ui = await abrir($, 'agentes', 'mobile')
  await ui.select({ key: 'agente-modelo:busca', value: 'opus' })
  expect(corpo(chamadas(v, 'agente')[0]!)).toMatchObject({ nome: 'busca', escolha: { model: 'opus' }, superficie: 'mobile' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.select({ key: 'agente-modelo:busca', value: 'padrao' })
  expect(await ui.find({ type: 'Text', text: /^gravado/ })).toBeTruthy()
  // revisor → opus não afrouxa (N1/N2 não o negam): grava, como o CLI real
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
  await ui.press({ key: 'aba:janela' })
  await ui.input({ key: 'janela', text: 'seg-sex 9-21' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.input({ key: 'janela', text: 'off' })
  expect(corpo(chamadas(v, 'janela')[1]!)).toMatchObject({ texto: 'off', superficie: 'mobile' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.press({ key: 'aba:aprendizado' })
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
  const ui = await abrir($, 'guarda', 'terminal')
  await ui.press({ key: 'linha:guarda.ligada' })
  expect(ouvidos).toBeGreaterThan(0) // o hook acima reescreveu a superfície do evento
  expect(corpo(chamadas(v, 'gravar')[0]!)).toMatchObject({ mudancas: { 'guarda.ligada': false }, superficie: 'mobile' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.press({ key: 'aba:agentes' })
  await ui.select({ key: 'agente-modelo:busca', value: 'opus' })
  expect(corpo(chamadas(v, 'agente')[0]!)).toMatchObject({ nome: 'busca', superficie: 'mobile' })
  expect(await ui.find({ type: 'Text', text: RECUSADO_SUPERFICIE })).toBeTruthy()
  await ui.press({ key: 'aba:janela' })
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
  const ui = await abrir($, 'guarda', 'mobile')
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
  const ui = await abrir($, 'barra')
  const texto = async (id: string) => (await ui.find({ key: `linha:x.${id}` }))?.text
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
  const ui = await abrir($, 'agentes')
  const tem = async (t: string) => Boolean(await ui.find({ type: 'Text', text: new RegExp(`^${t.replace(/[().]/g, '\\$&')}$`) }))
  const modelo = async (n: string) => (await ui.find({ key: `agente-modelo:${n}` }))?.props?.value
  expect(await tem('igual: sonnet high')).toBe(true)
  expect(await tem('soeffort: sonnet medium (padrão: sonnet high)')).toBe(true)
  expect(await tem('somodelo: opus high (padrão: sonnet high)')).toBe(true)
  expect(await tem('desligado: sonnet high desligado')).toBe(true)
  expect(await tem('subido: sonnet high subida: opus')).toBe(true)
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
  const botao = async (ui: any, chave: string) => (await ui.find({ key: chave }))?.text

  // nulos: o painel ainda abre; sem aba da janela.
  extra = { modo: null, janela: null, aprendizado: null }
  let ui = await abrir($, 'saude')
  expect(v.abertos.length).toBeGreaterThan(0)
  expect(await ui.find({ key: 'modo-leve' })).toBeUndefined()
  expect(await ui.find({ key: 'aba:janela' })).toBeUndefined()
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
  ui = await abrir($, 'janela')
  expect(await tem(ui, 'Janela: seg-sex 9-21')).toBe(true)
  expect(await tem(ui, 'aviso A')).toBe(true)
  await ui.unmount()
  extra = { janela: { texto: 5, aviso: 7 } }
  ui = await abrir($, 'janela')
  expect(await tem(ui, 'Janela: sem janela (168 h corridas)')).toBe(true)
  expect(await tem(ui, '7')).toBe(false)
  await ui.unmount()

  // subidas: "nenhuma" só sem subida aprovada.
  extra = { subidas: [] }
  ui = await abrir($, 'roteamento')
  expect(await tem(ui, 'nenhuma')).toBe(true)
  await ui.unmount()
  extra = { subidas: [{ agente: 'Explore', familia: 'opus' }] }
  ui = await abrir($, 'roteamento')
  expect(await tem(ui, 'nenhuma')).toBe(false)
  expect(await tem(ui, 'Explore: opus ')).toBe(true)
  await ui.unmount()

  // aprendizado ligado vem do CLI, não do valor do item: o primeiro Enter arma o desligar.
  extra = { aprendizado: { ligado: true } }
  ui = await abrir($, 'aprendizado')
  await ui.press({ key: 'linha:aprendizado.ligado' })
  expect(await tem(ui, 'tira o coletor do settings.json — Enter de novo confirma')).toBe(true)
  await ui.unmount()
})

const dizTexto = async (ui: any, t: string) => Boolean(await ui.find({ type: 'Text', text: new RegExp(`^${t.replace(/[().;:]/g, '\\$&')}$`) }))

test('gravar sem efeito fecha o campo, não relê, não diz nada e não apaga o estado (aplicar, painel.tsx:165)', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'gravar' ? { ok: true, semEfeito: true } : COMPLETO()) })
  const ui = await abrir($, 'guarda')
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

test('desenho sem dados lidos (antes da primeira leitura): sem aba, sem texto, sem lançar (painel.tsx:422-425, 491, 516, 534)', async ($, on) => {
  stubs(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await ui.find({ type: 'Button' })).toBeUndefined()
  expect(await ui.find({ type: 'Text' })).toBeUndefined()
  await ui.unmount()
})

test('abas só dos grupos que têm item; Voltar tudo ao padrão não conta o aprendizado nem aparece em agentes e janela (painel.tsx:425-428, 447)', async ($, on) => {
  let itensDoArquivo: unknown[] = [ITEM_SESSAO, ITEM_APR]
  stubs(on, { cli: () => COMPLETO({ janela: { texto: null, aviso: null } }, itensDoArquivo) })
  const ui = await abrir($, 'barra')
  expect(await ui.find({ key: 'aba:barra' })).toBeTruthy()
  expect(await ui.find({ key: 'aba:guarda' })).toBeUndefined()
  expect(await ui.find({ key: 'aba:agentes' })).toBeTruthy()
  expect(await ui.find({ key: 'aba:janela' })).toBeTruthy()
  // só o aprendizado difere do padrão: sem "voltar tudo" e sem "voltar ao padrão" na linha dele.
  expect(await ui.find({ key: 'padrao-tudo' })).toBeUndefined()
  await ui.press({ key: 'aba:aprendizado' })
  expect(await ui.find({ key: 'padrao:aprendizado.ligado' })).toBeUndefined()
  await ui.unmount()

  itensDoArquivo = [ITEM_SESSAO, ITEM_TETO]
  const outra = await abrir($, 'guarda')
  expect(await outra.find({ key: 'padrao-tudo' })).toBeTruthy()
  await outra.press({ key: 'aba:agentes' })
  expect(await outra.find({ key: 'padrao-tudo' })).toBeUndefined()
  await outra.press({ key: 'aba:janela' })
  expect(await outra.find({ key: 'padrao-tudo' })).toBeUndefined()
  await outra.unmount()
})


