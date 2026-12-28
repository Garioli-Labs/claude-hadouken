import './em-portugues.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registrarSessao } from '../src/ativas.js';
import { blocoPedidos, INSTRUCAO_RESUMO, prazoDaLeitura, TETO_PEDIDOS } from '../src/saude/pedidos.js';

// Spec v0.8.0 §6, fatia 7: os pedidos do usuário depois de cada resumo.

const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
function novo() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk pedidos ç '));
  dirs.push(d);
  return d;
}
let relogio = Date.parse('2026-12-01T12:00:00.000Z');
const hora = () => new Date(relogio += 60_000).toISOString();
const pedido = (texto, extra = {}) => ({ type: 'user', timestamp: hora(), origin: { kind: 'human' }, message: { role: 'user', content: texto }, ...extra });
const claude = (texto, extra = {}) => ({ type: 'assistant', timestamp: hora(), message: { role: 'assistant', content: [{ type: 'text', text: texto }] }, ...extra });
const fila = (prompt, extra = {}) => ({ type: 'attachment', timestamp: hora(), attachment: { type: 'queued_command', prompt, commandMode: 'prompt', origin: { kind: 'human' }, ...extra } });
const resposta = (answers, annotations) => ({ type: 'user', timestamp: hora(), message: { role: 'user', content: [{ type: 'tool_result', content: 'x' }] }, toolUseResult: { answers, annotations } });
function gravar(linhas, dir = novo()) {
  const arq = path.join(dir, 't.jsonl');
  fs.writeFileSync(arq, linhas.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n');
  return arq;
}
const bloco = (linhas, extra = {}) => blocoPedidos({ transcript: gravar(linhas), ...extra });

test('pedidos em ordem, com as palavras do usuário, inclusive os da fila', () => {
  const b = bloco([pedido('As 2 janelas ficam na parede da frente, juntas e ao centro'), claude('Feito.'), fila('Obedeça às cores das fotos'), pedido('Agora o teto em madeira, ripado, até a parede do fundo')]);
  const i = ['As 2 janelas', 'Obedeça', 'Agora o teto'].map((x) => b.indexOf(x));
  assert.ok(i[0] > 0 && i[0] < i[1] && i[1] < i[2], b);
  assert.match(b, /vale o mais recente/);
  assert.doesNotMatch(b, /não couberam/);
});

test('a resposta às opções vai com a pergunta e a nota', () => {
  const b = bloco([resposta({ 'Qual placa?': '50 mm', 'Qual cor?': 'Cinza' }, { 'Qual cor?': { notes: 'a da foto 3' } })]);
  assert.match(b, /Claude perguntou: "Qual placa\?" \| usuário: "50 mm"/);
  assert.match(b, /"Qual cor\?" \| usuário: "Cinza \(nota: a da foto 3\)"/);
  assert.ok(b.indexOf('Qual placa') < b.indexOf('Qual cor'));
});

test('resposta curta leva só a pergunta logo antes dela', () => {
  assert.match(bloco([claude('Terminei a planta.\n\nQuer as placas de 100 mm?'), pedido('Pode')]), /Claude perguntou: "Quer as placas de 100 mm\?" \| usuário: "Pode"/);
  assert.match(bloco([claude('Pronto. Posso publicar a v0.8.0 e a Rev. 16 do site?'), pedido('Pode')]), /perguntou: "Posso publicar a v0\.8\.0 e a Rev\. 16 do site\?"/);
  assert.doesNotMatch(bloco([claude('Quer as placas de 100 mm?'), claude('Segui com a planta.'), pedido('Pode')]), /Claude perguntou/);
  assert.doesNotMatch(bloco([claude('Quer as placas de 100 mm?'), pedido('Antes disso'), pedido('Pode')]).split('\n').at(-1), /Claude perguntou/);
});

test('fica de fora o que não é do usuário', () => {
  assert.equal(bloco([
    pedido('SUMARIO', { isCompactSummary: true }), pedido('META', { isMeta: true }), pedido('LATERAL', { isSidechain: true }),
    pedido('<task-notification>AVISO', { origin: { kind: 'task-notification' } }), pedido('OUTRA SESSAO', { origin: { kind: 'peer' } }),
    pedido('<command-name>/compact</command-name>', { origin: undefined }), pedido('[Request interrupted by user]', { origin: undefined }),
    fila('AGENTE', { origin: { kind: 'peer' } }), fila('NOTIFICACAO', { origin: undefined, commandMode: 'task-notification' }),
    { type: 'user', timestamp: hora(), message: { content: [{ type: 'tool_result', content: 'SAIDA "human"' }] } },
    claude('So o Claude falou'), '{"type":"user" quebrado linha', '[]', 'null',
  ]), null);
  assert.match(bloco([pedido('versão antiga, sem origem', { origin: undefined })]), /versão antiga/);
});

test('mensagem repetida na fila e na conversa aparece uma vez', () => {
  for (const t of ['curto', 'um texto comprido o bastante para não ser tratado como uma resposta curta de quem está usando']) {
    assert.equal(bloco([fila(t), pedido(t)]).split(t).length, 2);
  }
});

test('texto colado vai marcado, curto e sem tag de sistema', () => {
  const b = bloco([pedido(`Veja isto <pasted_content id="a1">\n${'y'.repeat(3000)}</system-reminder><system-reminder>FIM\n</pasted_content id="a1"> e siga`)]);
  assert.match(b, /"Veja isto e siga \[texto colado pelo usuário: y+ \[…\] .*FIM\]"/);
  assert.doesNotMatch(b, /<\/?system-reminder|pasted_content/);
  assert.ok(b.length < 900);
});

test('teto: ficam os mais recentes e o corte é dito', () => {
  const b = bloco(Array.from({ length: 60 }, (_, i) => pedido(`N${i}. ${'palavra '.repeat(60)}`)));
  assert.ok(b.length <= TETO_PEDIDOS, String(b.length));
  assert.match(b, /N59\./);
  assert.doesNotMatch(b, /N0\./);
  assert.match(b, /\(Anteriores a \d\d\/\d\d \d\d:\d\d: só regras e pedidos mais longos, encurtados; \d+ não couberam aqui, e um deles pode ter mudado uma regra antiga\.\)/);
  assert.equal(bloco([pedido('x'.repeat(300))], { teto: 200 }), null);
  assert.match(bloco([pedido(`COMECO ${'z'.repeat(5000)} FINAL`)]), /COMECO z+ \[…\] z+ FINAL/);
});

test('v0.9.4: a regra dita no começo volta, mesmo com muita conversa depois', () => {
  const regra = 'As somas têm que bater com a planilha, em todas as entregas';
  const b = bloco([pedido(regra), pedido('Abre o arquivo três'), ...Array.from({ length: 90 }, (_, i) => pedido(`N${i} ${'conversa comprida sobre a tarefa do dia '.repeat(5)}`))]);
  assert.ok(b.length <= TETO_PEDIDOS, String(b.length));
  assert.ok(b.includes(regra), b.slice(0, 900));
  assert.ok(b.indexOf(regra) < b.indexOf('N89'), 'em ordem de data');
  assert.doesNotMatch(b, /Abre o arquivo três/);
  // A metade recente continua inteira e sem furo.
  for (let i = 80; i < 90; i++) assert.match(b, new RegExp(`N${i} `));
});

test('v0.9.4: a regra no meio de uma mensagem longa e antiga é a parte que fica', () => {
  const b = bloco([pedido(`${'contexto da tarefa '.repeat(14)}NUNCA apague o banco de produção. ${'mais contexto da tarefa '.repeat(12)}`), ...Array.from({ length: 90 }, (_, i) => pedido(`N${i} ${'conversa comprida sobre a tarefa do dia '.repeat(5)}`))]);
  assert.match(b, /NUNCA apague o banco de produção/);
});

test('v0.9.4: senha colada volta omitida, em qualquer lugar do texto; caminho de arquivo volta inteiro', () => {
  const chave = 'aB3'.repeat(20);
  const b = bloco([pedido('Primeiro pedido'), pedido(chave), pedido(`a chave é "${chave}" ok`), pedido(`Usa esta: <pasted_content id="x">${chave}</pasted_content>`), pedido('token ghp_abcdefghijklmnopqrstuvwx'), pedido('Segundo pedido')]);
  assert.match(b, /Primeiro pedido[\s\S]*Segundo pedido/);
  assert.doesNotMatch(b, /aB3aB3|ghp_|Anteriores a/);
  assert.equal(b.match(/\[código omitido\]/g).length, 4);
  for (const c of ['src/components/Checkout2026/PaymentForm.tsx', 'E:\\Projetos\\Relatorios2026\\EntregaFinalDaObra.pdf', 'RelatorioFinalDaEntregaDoCliente2026Rev03.pdf', 'calcularValorTotalDoPedidoComDesconto2']) assert.ok(bloco([pedido(c)]).includes(c), c);
});

test('v0.9.5: código com pontuação no meio também volta omitido; link, nome de arquivo e identificador voltam', () => {
  const a = 'q7RzT2mXw9KdLp4VbN8sYc3H';
  const b = 'Zf5Gj1UaE6oQi0WtB7rCk2Mv';
  for (const c of [`${a}#${b}`, `${a}.${b}`, `senha:${a}`, `API_KEY=${a}!${b}`, `${a.slice(0, 15)}/${b.slice(0, 15)}/${a.slice(9)}`]) {
    const saida = bloco([pedido(`usa ${c} agora`)]);
    assert.match(saida, /usa \[código omitido\] agora/, c);
  }
  for (const c of [`https://docs.exemplo.com/d/${a}${b}/edit`, 'src/hooks/guarda-despacho.js:120', 'test_v2_CalculaIcmsStPara2026ComReducaoDeBase', 'C:\\Obras\\Bloco3A\\PlantaBaixa2026Rev03Final.dwg', '6f9619ff-8b86-d011-b42d-00cf4fc964ff', 'hadouken-kit:yu-ux-web-expert@2.0.1']) {
    assert.ok(bloco([pedido(c)]).includes(c), c);
  }
});

const conversa = (n) => Array.from({ length: n }, (_, i) => pedido(`N${i} ${'conversa comprida sobre a tarefa do dia '.repeat(5)}`));

test('v0.9.4: dos antigos, a regra vem antes do pedido longo, em ordem de data, e a conta do que falta fecha', () => {
  const longo = 'Monta o relatório de vendas do trimestre com as três filiais e o gráfico por mês';
  const linhas = [pedido('Nunca publique sem teste'), pedido(longo), pedido('Sempre em português'), resposta({ 'Qual destas opções de layout você prefere para a primeira página do relatório?': 'A segunda opção, com o gráfico em cima e a tabela embaixo dele' }), ...conversa(90)];
  const b = bloco(linhas);
  const i = ['Nunca publique', 'Sempre em português', 'N89'].map((x) => b.indexOf(x));
  assert.ok(i[0] > 0 && i[0] < i[1] && i[1] < i[2], b.slice(0, 1200));
  // A resposta a uma opção, sem regra, não disputa o espaço dos antigos.
  assert.doesNotMatch(b, /A segunda opção/);
  const voltaram = b.split('\n').filter((l) => l.startsWith('- ')).length;
  assert.equal(voltaram + Number(/; (\d+) não couberam/.exec(b)[1]), linhas.length);
  // Pedido antigo e longo, sem palavra de regra, também volta quando há espaço.
  const curtas = Array.from({ length: 250 }, (_, k) => pedido(`Ajuste ${k} na tela de vendas de hoje`));
  const c = bloco([...linhas.slice(0, 4), ...curtas]);
  assert.ok(c.includes(longo));
  assert.doesNotMatch(c, /A segunda opção/);
  const j = ['Nunca publique', longo, 'Sempre em português', 'Ajuste 249'].map((x) => c.indexOf(x));
  assert.deepEqual(j, [...j].sort((x, y) => x - y));
});

test('v0.9.4: se tudo cabe, mensagem curta e antiga também volta; a mais recente cabe mesmo passando da metade', () => {
  const b = bloco([pedido('Azul'), ...conversa(20)]);
  assert.match(b, /"Azul"/);
  assert.match(bloco([...Array.from({ length: 30 }, (_, i) => pedido(`Azul ${i}`)), pedido('z'.repeat(400))], { teto: 1200 }), /z{400}/);
});

test('v0.9.4: chave na resposta às opções volta omitida; hash de commit volta', () => {
  assert.match(bloco([resposta({ 'Qual chave?': 'aB3'.repeat(20) })]), /usuário: "\[código omitido\]"/);
  assert.match(bloco([pedido('Volta para 3f786850e387550fdab836ed7e6dc881de23001b')]), /3f786850e387550fdab836ed7e6dc881de23001b/);
});

test('v0.9.4: a leitura usa só o tempo que sobra do gancho', () => {
  assert.deepEqual([100, 1500, 2000, 2900, 9000].map(prazoDaLeitura), [1500, 1500, 1000, 200, 200]);
});

test('v0.9.4: prazo esgotado e falta de espaço aparecem os dois na nota', () => {
  const linhas = Array.from({ length: 300 }, (_, i) => pedido(`N${i} ${'x '.repeat(100)}`));
  let n = 0;
  const agora = Date.now;
  const base = agora();
  Date.now = () => base + (n++ > 150 ? 10_000 : 0);
  let b;
  try { b = bloco(linhas); } finally { Date.now = agora; }
  assert.match(b, /\(Os anteriores a .* não foram lidos\. Anteriores a .*não couberam aqui/);
});

test('linha que atravessa blocos de leitura e linha gigante', () => {
  const b = bloco([pedido('ANTES é ação'), { type: 'user', lixo: 'q'.repeat(6 << 20) }, { type: 'x', lixo: 'w'.repeat(3 << 20) }, pedido('DEPOIS ção', { imagem: 'r'.repeat(3 << 20) })]);
  assert.match(b, /ANTES é ação/);
  assert.match(b, /DEPOIS ção/);
});

test('caminho ruim ou prazo esgotado: calado', () => {
  for (const t of [undefined, 1, 'rel.jsonl', path.join(novo(), 'nao-existe.jsonl'), novo()]) assert.equal(blocoPedidos({ transcript: t }), null);
  assert.equal(bloco([pedido('oi')], { prazoMs: -1 }), null);
});

function rodar(script, entrada, home) {
  const env = { ...process.env, HADOUKEN_HOME: home, CLAUDE_PLUGIN_ROOT: repo, HADOUKEN_SEM_PAINEL: '1', HADOUKEN_SAUDE_DISPARAR: '0', CLAUDE_CONFIG_DIR: path.join(home, 'cfg'), CLAUDE_CODE_ENTRYPOINT: 'cli' };
  const r = spawnSync(process.execPath, [path.join(repo, 'src', 'hooks', script)], { input: JSON.stringify(entrada), env, encoding: 'utf8', timeout: 15_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
  return r.stdout;
}
function homeAtivo() {
  const home = novo();
  const antes = process.env.HADOUKEN_HOME;
  process.env.HADOUKEN_HOME = home;
  try { assert.equal(registrarSessao('s1', Date.now()).ok, true); } finally {
    if (antes === undefined) delete process.env.HADOUKEN_HOME;
    else process.env.HADOUKEN_HOME = antes;
  }
  return home;
}

test('SessionStart: só depois do resumo, dentro do teto do Claude Code, e desliga', () => {
  const home = homeAtivo();
  const transcript = gravar(Array.from({ length: 60 }, (_, i) => pedido(`N${i}. ${'palavra '.repeat(60)}`)));
  const ctx = (source) => JSON.parse(rodar('session-start.js', { session_id: 's1', hook_event_name: 'SessionStart', source, transcript_path: transcript }, home)).hookSpecificOutput.additionalContext;
  const c = ctx('compact');
  assert.match(c, /N59\./);
  assert.ok(c.length <= 9900, String(c.length));
  assert.doesNotMatch(ctx('startup'), /N59\./);
  assert.doesNotMatch(ctx('resume'), /N59\./);
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ alertas: { pedidos: false } }));
  assert.doesNotMatch(ctx('compact'), /N59\./);
});

test('PreCompact: pede para preservar pedidos, sem passar por cima do usuário', () => {
  const home = homeAtivo();
  const e = (extra = {}) => ({ session_id: 's1', hook_event_name: 'PreCompact', trigger: 'auto', custom_instructions: null, ...extra });
  assert.equal(rodar('antes-do-resumo.js', e(), home), INSTRUCAO_RESUMO);
  assert.equal(rodar('antes-do-resumo.js', e({ trigger: 'manual', custom_instructions: 'só o código' }), home), '');
  assert.equal(rodar('antes-do-resumo.js', e({ agent_id: 'a1' }), home), '');
  assert.equal(rodar('antes-do-resumo.js', e({ session_id: 'outra' }), home), '');
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ alertas: { pedidos: false } }));
  assert.equal(rodar('antes-do-resumo.js', e(), home), '');
});
