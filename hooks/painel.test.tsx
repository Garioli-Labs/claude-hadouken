import { expect, test } from 'claude-code/testing'

const PAINEL = 'hadouken-config'
const RECUSA_ERRO = 'hadouken: nada mudado. O hadouken não conseguiu conferir a origem deste comando.'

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
    if (resposta?.__codigo !== undefined) return { value: { exitCode: resposta.__codigo, stdout: '', stderr: 'erro' } }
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

test('catch: falha com scheduled-trigger recusa', async ($, on) => {
  const v = stubs(on, { coreLanca: true })
  const r = await $.command.run({ ...CHAMADA, origin: { kind: 'scheduled-trigger' } })
  expect(r.text).toBe(RECUSA_ERRO)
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
  expect(corpo(gravar)).toEqual({ mudancas: { 'barra.mostrar.sessao': true }, versao: 'v1' })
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

for (const [nome, origin] of [['origem ausente', undefined], ['bridge', { kind: 'bridge' }], ['peer', { kind: 'peer' }], ['task-notification', { kind: 'task-notification' }]] as const) {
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
    const v = stubs(on, { coreLanca: true })
    const r = await $.command.run({ ...CHAMADA, args: 'SEGREDO', origin: { kind } })
    expect(r.text).toBe(RECUSA_ERRO)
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
  expect(corpo(chamadas(v, 'gravar')[0]!)).toEqual({ mudancas: { 'guarda.teto5h': 85 }, versao: 'v1' })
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
  expect(corpo(chamadas(v, 'padrao')[0]!)).toEqual({ ids: ['guarda.teto5h'], versao: 'v1' })
  expect(await ui.find({ type: 'Text', text: 'gravado' })).toBeTruthy()
  await ui.press({ key: 'padrao-tudo' })
  expect(corpo(chamadas(v, 'padrao')[1]!)).toEqual({ versao: 'v1' })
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
  expect(corpo(chamadas(v, 'desfazer')[0]!)).toEqual({ token: TOKEN })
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
  expect(corpo(chamadas(v, 'agente')[0]!)).toEqual({ nome: 'revisor', escolha: { model: 'opus' }, versao: 'v1' })
  expect(await ui.find({ type: 'Text', text: 'gravado (antes: sonnet high)' })).toBeTruthy()
  await ui.select({ key: 'agente-effort:revisor', value: 'max' })
  expect(corpo(chamadas(v, 'agente')[1]!)).toEqual({ nome: 'revisor', escolha: { effort: 'max' }, versao: 'v1' })
  await ui.select({ key: 'agente-modelo:busca', value: 'off' })
  expect(corpo(chamadas(v, 'agente')[2]!)).toEqual({ nome: 'busca', escolha: { model: 'off' }, versao: 'v1' })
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
  expect(corpo(chamadas(v, 'subida-remover')[0]!)).toEqual({ agente: 'Explore', versao: 'v1' })
  expect(await ui.find({ type: 'Text', text: 'removido (antes: opus)' })).toBeTruthy()
  await ui.unmount()
})

test('subida: o agente da paleta com subida traz o remover na própria linha; sem subida, não', async ($, on) => {
  const v = stubs(on, { cli: (argv) => (comando(argv) === 'subida-remover' ? { ok: true, versao: 'v2' } : COMPLETO()) })
  const ui = await abrir($, 'agentes')
  expect(await ui.find({ key: 'subida-remover:revisor' })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /^busca:/ }))?.text).toContain('subida: sonnet')
  await ui.press({ key: 'subida-remover:busca' })
  expect(corpo(chamadas(v, 'subida-remover')[0]!)).toEqual({ agente: 'busca', versao: 'v1' })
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
  expect(corpo(chamadas(v, 'janela')[0]!)).toEqual({ texto: 'seg-sex 9-21', versao: 'v1' })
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
  expect(corpo(chamada.argv)).toEqual({ ligar: true })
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
  expect(corpo(chamadas(v, 'modo')[0]!)).toEqual({ leve: false })
  expect((await ui.find({ key: 'modo-leve' }))?.text).toContain('desligado')
  await ui.press({ key: 'modo-leve' })
  expect(corpo(chamadas(v, 'modo')[1]!)).toEqual({ leve: true })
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
  expect(corpo(chamadas(v, 'aprendizado')[0]!)).toEqual({ ligar: false })
  expect(await ui.find({ type: 'Text', text: 'não desligou o aprendizado; segue ligado (o registro do aprendizado não saiu da pasta de dados)' })).toBeTruthy()
  await ui.unmount()
})

test('desfazer: gravação de agente, janela ou subida tira o botão; modo leve mantém', async ($, on) => {
  const v = stubs(on, {
    cli: (argv) => {
      if (comando(argv) === 'gravar') return { ok: true, versao: 'v2', desfazer: TOKEN, afrouxou: [] }
      if (['agente', 'janela', 'subida-remover'].includes(comando(argv))) return { ok: true, versao: 'v3' }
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
