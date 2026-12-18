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

type Stubs = { argv: string[][]; abertos: unknown[]; core: string[] }

// Nada fica abaixo do plugin: cada hook aqui faz o papel do motor.
function stubs(on: any, opcoes: { abre?: boolean; lanca?: boolean; coreLanca?: boolean; cli?: (argv: string[]) => unknown } = {}): Stubs {
  const visto: Stubs = { argv: [], abertos: [], core: [] }
  on('process.run', (_: unknown, e: any) => {
    visto.argv.push(e.argv ?? e)
    const argv: string[] = e.argv ?? e
    const resposta: any = opcoes.cli ? opcoes.cli(argv) : LER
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

test('linha mostra padrão que difere, faixa e aperto; inteiro não é botão (Fatia 5)', async ($, on) => {
  stubs(on, { cli: () => lerCom([ITEM_SESSAO, ITEM_APERTADO, ITEM_TETO]) })
  const ui = await abrir($, 'guarda')
  const teto = await ui.find({ type: 'Text', text: /Teto da semana/ })
  expect(teto?.text).toContain('95 %')
  expect(teto?.text).toContain('(padrão: 90 %)')
  expect(teto?.text).toContain('50–100')
  expect(teto?.text).toContain('apertado pelo aprendizado: 80 %')
  expect(await ui.find({ key: 'linha:guarda.teto7d' })).toBeUndefined()
  const igual = await ui.find({ type: 'Text', text: /Teto da janela de 5 h/ })
  expect(igual?.text).not.toContain('apertado')
  await ui.unmount()
})

test('T12: painel estreito (30 colunas) mantém valor e estado inteiros na árvore', async ($, on) => {
  stubs(on, { cli: () => lerCom([ITEM_APERTADO]) })
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await abrir($, 'guarda', surface, 30)
    const linha = await ui.find({ type: 'Text', text: /Teto da semana/ })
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

test('aprendizado.ligado booleano é só leitura: sem botão, texto presente', async ($, on) => {
  const ligado = { ...ITEM_SESSAO, id: 'aprendizado.ligado', grupo: 'aprendizado', rotulo: 'Aprendizado ligado' }
  stubs(on, { cli: () => lerCom([ligado, ITEM_TETO]) })
  const ui = await abrir($, 'aprendizado')
  expect(await ui.find({ key: 'linha:aprendizado.ligado' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /Aprendizado ligado/ })).toBeTruthy()
  await ui.unmount()
})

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
