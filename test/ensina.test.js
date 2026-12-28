import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { estadoEnsina, fecharEnsina, marcarSabida } from '../src/ensina/api.js';
import { FECHOU, abriu, avisarAberto, avisarFechado, avisoAoClaude, conversasDe, dentroDe } from '../src/ensina/aberto.js';
import { Conversa } from '../src/ensina/conversa.js';
import { PORQUE_MAX, linhasEnsina, mudancasDaEdicao, trechoCitado } from '../src/ensina/linha.js';
import { TEMAS, lerCatalogo } from '../src/praticas/catalogo.js';

const AGORA = Date.now();
const ABRIU = abriu();

function cenario(t) {
  const raiz = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-ensina-')));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const c = { dir: path.join(raiz, 'dados'), pasta: path.join(raiz, 'proj'), transcript: path.join(raiz, 'conversa.jsonl') };
  fs.mkdirSync(c.dir);
  fs.mkdirSync(c.pasta);
  fs.writeFileSync(c.transcript, '');
  c.escrever = (...objetos) => fs.appendFileSync(c.transcript, objetos.map((o) => `${JSON.stringify(o)}\n`).join(''));
  c.entrada = { session_id: 'sessao-1', transcript_path: c.transcript, cwd: c.pasta };
  c.conversa = () => new Conversa({ sessao: 's', transcript: c.transcript, cwd: c.pasta, desde: 0 });
  return c;
}

let n = 0;
const fala = (texto, extra = {}) => ({ type: 'assistant', uuid: `u${n += 1}`, timestamp: new Date(AGORA + n * 1000).toISOString(), message: { id: `m${n}`, content: [{ type: 'text', text: texto }] }, ...extra });
const edicao = (arquivo, { id = `t${n += 1}`, linhas = [' a', '-b', '+c'], ...extra } = {}) => ({
  type: 'user', timestamp: new Date(AGORA + n * 1000).toISOString(), message: { content: [{ type: 'tool_result', tool_use_id: id }] },
  toolUseResult: { filePath: arquivo, structuredPatch: [{ oldStart: 7, oldLines: 2, newStart: 7, newLines: 2, lines: linhas }] }, ...extra,
});
const LINHA = 'Ensina: tempo-limite | src/api.js | Sem limite, o pedido espera para sempre.';

test('catálogo: todo título tem código único, com inglês e lista completos', () => {
  const pt = lerCatalogo('pt');
  const en = lerCatalogo('en');
  const titulos = TEMAS.flatMap((x) => fs.readFileSync(new URL(`../skills/praticas/${x}.md`, import.meta.url), 'utf8').match(/^### .+$/gm)).filter((l) => !l.startsWith('### Tabela'));
  assert.equal(pt.size, titulos.length, 'título sem código, ou código repetido');
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(new URL('../src/praticas/catalogo-en.json', import.meta.url), 'utf8'))).sort(), [...pt.keys()].sort());
  const listados = abriu().split('\n').slice(-TEMAS.length).flatMap((l) => l.replace(/^\w+: /, '').split(', '));
  assert.deepEqual(listados.sort(), [...pt.keys()].sort());
  assert.ok(abriu().length <= 3_200, `aviso de ${abriu().length} caracteres`);
  for (const [id, p] of pt) {
    assert.ok(p.nome && p.fonte, id);
    assert.ok(en.get(id).nome, id);
    assert.equal(en.get(id).naoVale === null, p.naoVale === null, id);
    assert.equal(en.get(id).fonte, p.fonte);
  }
});

test('linha: aceita decoração, tira o número da linha e recusa o que não é linha', () => {
  const certo = [{ id: 'tempo-limite', arquivo: 'src/api.js', perto: null, porque: 'Porque sim.' }];
  for (const l of ['Ensina: tempo-limite | src/api.js | Porque sim.', '- **Ensina:** `tempo-limite` | `src/api.js:12-14` | Porque sim.', '> Ensina: tempo-limite | src/api.js | Porque sim.\r\n']) assert.deepEqual(linhasEnsina(l), l.includes(':12') ? [{ ...certo[0], perto: 12 }] : certo, l);
  for (const l of ['Ele escreve Ensina: a-b | c | d', 'Ensina: só isso', 'Ensina: tempo-limite |  | x', 'Ensina: tempo-limite | a.js |  ', 'Ensina: Tempo | a | b']) assert.deepEqual(linhasEnsina(l), [], l);
  assert.equal(linhasEnsina(`Ensina: tempo-limite | a.js | ${'x'.repeat(900)}`)[0].porque.length, PORQUE_MAX);
});

const trecho = (resultado, perto = null) => trechoCitado(mudancasDaEdicao(resultado), perto);

test('trecho: linha da mudança, os dois lados, arquivo novo e tetos', () => {
  assert.deepEqual(trecho(edicao('C:/p/a.js', { linhas: [' 1', ' 2', ' 3', '-velho', '+novo', ' 4', '\\ No newline at end of file'] }).toolUseResult), { arquivo: 'C:/p/a.js', linha: 10, inicio: 8, antes: '2\n3\nvelho', depois: '2\n3\nnovo' });
  assert.deepEqual(trecho({ filePath: '/a', type: 'create', content: 'x\ny', structuredPatch: [] }), { arquivo: '/a', linha: 1, inicio: 1, antes: null, depois: 'x\ny' });
  for (const r of [null, 'erro', {}, { filePath: '/a' }, { filePath: '/a', structuredPatch: [{}] }]) assert.equal(trecho(r), null);
});

test('trecho: num bloco grande, cada mudança é uma, e o recorte segue a linha citada', () => {
  const linhas = ['-a', '+b', ' 1', ' 2', ' 3', '+c', ' 1', ' 2', ' 3', ' 4', '-d', '+e'];
  const r = edicao('/a', { linhas }).toolUseResult;
  assert.equal(trecho(r, 7).depois, 'b\n1\n2\n3\nc', 'até três iguais no meio, a mesma mudança');
  assert.deepEqual([trecho(r, 16).linha, trecho(r, 16).antes, trecho(r, 16).depois], [16, '3\n4\nd', '3\n4\ne']);
  const novo = { filePath: '/a', type: 'create', content: Array.from({ length: 90 }, (_, i) => `l${i + 1}`).join('\n') };
  const meio = trecho(novo, 50);
  assert.deepEqual([meio.linha, meio.inicio, meio.depois.split('\n').length, meio.depois.split('\n')[0]], [50, 48, 12, 'l48']);
  assert.equal(trecho(novo, 90).depois.split('\n').at(-1), 'l90');
  assert.equal(trecho(novo).inicio, 1);
});

test('conversa: junta a linha com a última edição daquele arquivo', (t) => {
  const c = cenario(t);
  c.escrever(edicao(path.join(c.pasta, 'src', 'api.js'), { linhas: ['+primeira'] }), edicao(path.join(c.pasta, 'src', 'api.js'), { linhas: ['+certa'] }), edicao(path.join(c.pasta, 'outra-src', 'api.js'), { linhas: ['+errada'] }), fala(LINHA));
  const conversa = c.conversa();
  conversa.ler();
  assert.deepEqual(conversa.licoes.map((l) => [l.id, l.edicao.depois]), [['tempo-limite', 'certa']]);
});

test('conversa: com várias mudanças no arquivo, o número escolhe a mais próxima', (t) => {
  const c = cenario(t);
  const arquivo = path.join(c.pasta, 'src', 'api.js');
  const bloco = (newStart, linha) => ({ oldStart: newStart, oldLines: 1, newStart, newLines: 1, lines: [linha] });
  c.escrever(
    { ...edicao(arquivo), toolUseResult: { filePath: arquivo, structuredPatch: [bloco(5, '+um'), bloco(40, '+dois')] } },
    { ...edicao(arquivo), toolUseResult: { filePath: arquivo, structuredPatch: [bloco(90, '+tres')] } },
    ...['src/api.js:6', 'src/api.js:44', 'src/api.js', 'src/api.js:900'].map((onde) => fala(`Ensina: guarda | ${onde} | x`)),
  );
  const conversa = c.conversa();
  conversa.ler();
  assert.deepEqual(conversa.licoes.map((l) => l.edicao.depois), ['um', 'dois', 'tres', 'tres']);
});

test('conversa: edição mais acima empurra a que foi feita antes', (t) => {
  const c = cenario(t);
  const arquivo = path.join(c.pasta, 'src', 'api.js');
  const com = (oldStart, newStart, linhas) => ({ ...edicao(arquivo), toolUseResult: { filePath: arquivo, structuredPatch: [{ oldStart, newStart, lines: linhas }] } });
  c.escrever(
    com(20, 20, [' x', '-velha', '+de baixo']),
    com(1, 1, ['-a', '+b', ...Array.from({ length: 9 }, () => '+nova'), ' fim']),
    fala('Ensina: guarda | src/api.js:30 | x\nEnsina: guarda | src/api.js:9 | x'),
  );
  const conversa = c.conversa();
  conversa.ler();
  assert.deepEqual(conversa.licoes.map((l) => [l.edicao.linha, l.edicao.depois.split('\n').at(-1)]), [[30, 'de baixo'], [1, 'nova']]);
});

test('conversa: linha escrita na mesma mensagem, antes de a edição terminar', (t) => {
  const c = cenario(t);
  const arquivo = path.join(c.pasta, 'src', 'api.js');
  const chamada = { type: 'assistant', uuid: 'x', message: { id: 'M', content: [{ type: 'tool_use', id: 'T', name: 'Edit', input: {} }] } };
  c.escrever(edicao(arquivo, { linhas: ['+antiga'] }), fala(LINHA, { message: { id: 'M', content: [{ type: 'text', text: LINHA }] } }), chamada);
  const conversa = c.conversa();
  conversa.ler();
  c.escrever(edicao(arquivo, { id: 'T', linhas: ['+desta'] }));
  conversa.ler();
  assert.equal(conversa.licoes[0].edicao.depois, 'desta');
});

test('conversa: resultado de ferramenta, usuário e subagente não ensinam', (t) => {
  const c = cenario(t);
  c.escrever(
    { type: 'user', message: { content: LINHA } },
    { type: 'user', message: { content: [{ type: 'tool_result', content: LINHA }] } },
    fala(LINHA, { isSidechain: true }),
    { type: 'assistant', message: { id: 'q', content: [{ type: 'tool_use', id: 'w', name: 'Write', input: { content: LINHA } }] } },
  );
  const conversa = c.conversa();
  conversa.ler();
  assert.deepEqual(conversa.licoes, []);
});

test('conversa: linha pela metade espera, linha gigante é pulada, arquivo que encolheu recomeça', (t) => {
  const c = cenario(t);
  const conversa = c.conversa();
  const inteira = JSON.stringify(fala(LINHA));
  fs.appendFileSync(c.transcript, inteira.slice(0, 50));
  conversa.ler();
  assert.equal(conversa.licoes.length, 0);
  fs.appendFileSync(c.transcript, `${inteira.slice(50)}\n`);
  conversa.ler();
  assert.equal(conversa.licoes.length, 1);
  fs.appendFileSync(c.transcript, `${JSON.stringify(fala(`${LINHA}\n${'x'.repeat(9 * 1024 * 1024)}`))}\n`);
  c.escrever(fala(LINHA));
  for (let i = 0; i < 4; i += 1) conversa.ler();
  assert.equal(conversa.licoes.length, 2);
  fs.writeFileSync(c.transcript, `${inteira}\n`);
  conversa.ler();
  assert.equal(conversa.licoes.length, 1);
});

test('conversa: edição feita por um agente da mesma conversa', (t) => {
  const c = cenario(t);
  const pasta = path.join(c.transcript.replace(/\.jsonl$/, ''), 'subagents');
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, 'agent-1.jsonl'), `${JSON.stringify(edicao(path.join(c.pasta, 'src', 'api.js'), { linhas: ['+do agente'], isSidechain: true }))}\n`);
  c.escrever(fala(LINHA));
  const conversa = c.conversa();
  conversa.ler();
  assert.equal(conversa.licoes[0].edicao.depois, 'do agente');
});

test('dentroDe: pasta irmã de mesmo começo e subida ficam de fora', () => {
  const p = path.resolve('/tmp/proj');
  assert.ok(dentroDe(p, p) && dentroDe(p, path.join(p, 'a', 'b')) && dentroDe(p, path.join(p, '..a')));
  assert.ok(!dentroDe(p, `${p}-2`) && !dentroDe(p, path.join(p, '..')) && !dentroDe(p, path.join(p, '..', 'x')));
});

test('aviso ao Claude: uma vez ao abrir, uma ao fechar, e de novo depois de um resumo', (t) => {
  const c = cenario(t);
  const aviso = (mais = {}) => avisoAoClaude({ dir: c.dir, entrada: c.entrada, agoraMs: AGORA, env: {}, ...mais });
  assert.equal(aviso(), null, 'nunca abriu');
  c.escrever(fala('antes'));
  const desde = fs.statSync(c.transcript).size;
  avisarAberto(c.dir, { janela: 'j1', pastas: [c.pasta], agoraMs: AGORA });
  assert.equal(aviso({ env: { CLAUDE_CODE_ENTRYPOINT: 'sdk-cli' } }), null);
  assert.equal(aviso({ entrada: { ...c.entrada, cwd: `${c.pasta}-2` } }), null);
  assert.equal(aviso(), ABRIU);
  assert.equal(aviso(), null);
  c.escrever(fala('depois'));
  assert.equal(aviso({ semMemoria: true }), ABRIU);
  assert.equal(conversasDe(c.dir, [c.pasta])[0].desde, desde, 'o começo não anda');
  avisarFechado(c.dir, 'j1');
  assert.equal(aviso(), FECHOU);
  assert.equal(aviso(), null);
});

test('aviso ao Claude: painel que parou de dar sinal conta como fechado', (t) => {
  const c = cenario(t);
  avisarAberto(c.dir, { janela: 'j1', pastas: [c.pasta], agoraMs: AGORA });
  const em = (ms) => avisoAoClaude({ dir: c.dir, entrada: c.entrada, agoraMs: AGORA + ms, env: {} });
  assert.equal(em(179_000), ABRIU);
  assert.equal(em(181_000), FECHOU);
});

test('estado: lição inteira no idioma escolhido, "já sei" esconde e desfazer devolve', (t) => {
  const c = cenario(t);
  const estado = (mais = {}) => estadoEnsina({ dir: c.dir, janela: 'j1', pastas: [c.pasta], visivel: true, agoraMs: AGORA, ...mais });
  fs.writeFileSync(path.join(c.dir, 'config.json'), JSON.stringify({ geral: { idioma: 'en' } }));
  assert.deepEqual(estado(), { idioma: 'en', licoes: [], escondidas: 0 });
  avisoAoClaude({ dir: c.dir, entrada: { ...c.entrada, session_id: `s-${path.basename(path.dirname(c.dir))}` }, agoraMs: AGORA, env: {} });
  c.escrever(edicao(path.join(c.pasta, 'src', 'api.js')), fala(LINHA), fala('Ensina: nao-existe | a.js | x'));
  const [l, ...resto] = estado().licoes;
  assert.deepEqual(resto, []);
  assert.equal(l.nome, 'A timeout on every external call');
  assert.deepEqual([l.arquivo, l.caminho, l.linha, l.antes, l.depois], ['api.js', path.join(c.pasta, 'src', 'api.js'), 8, 'a\nb', 'a\nc']);
  assert.equal(estado({ visivel: false }).licoes, null);
  assert.equal(marcarSabida('tempo-limite', true, c.dir), true);
  assert.deepEqual([estado().licoes.length, estado().escondidas], [0, 1]);
  assert.equal(marcarSabida('tempo-limite', false, c.dir), true);
  assert.equal(estado().licoes.length, 1);
  assert.equal(marcarSabida('nao-existe', true, c.dir), false);
  fecharEnsina('j1', c.dir);
  assert.equal(fs.existsSync(path.join(c.dir, 'ensina', 'j-j1.json')), false);
});

function gancho(nome, c, entrada) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(`../src/hooks/${nome}.js`, import.meta.url))], {
    input: JSON.stringify({ ...c.entrada, ...entrada }), encoding: 'utf8',
    env: { ...process.env, HADOUKEN_HOME: c.dir, HADOUKEN_SAUDE_DISPARAR: '0', CLAUDE_CODE_ENTRYPOINT: 'cli' },
  });
  assert.deepEqual([r.status, r.stderr], [0, '']);
  return r.stdout;
}
const PEDIDO = { hook_event_name: 'UserPromptSubmit', prompt: 'oi' };
const INICIO = { hook_event_name: 'SessionStart', source: 'compact' };

test('ganchos: avisam com o painel aberto, e cards desligados calam tudo', (t) => {
  const c = cenario(t);
  fs.mkdirSync(path.join(c.dir, 'ativas'));
  for (const id of ['sessao-1', 'outra']) fs.writeFileSync(path.join(c.dir, 'ativas', Buffer.from(id).toString('hex')), '');
  avisarAberto(c.dir, { janela: 'j1', pastas: [c.pasta], agoraMs: Date.now() });
  const avisa = (saida) => saida.includes('Ensina: <código>');
  assert.ok(avisa(gancho('prompt-submit', c, PEDIDO)));
  assert.ok(!avisa(gancho('prompt-submit', c, PEDIDO)));
  assert.ok(avisa(gancho('praticas-inicio', c, INICIO)));
  fs.writeFileSync(path.join(c.dir, 'config.json'), JSON.stringify({ qualidade: { cards: false } }));
  assert.ok(!avisa(gancho('praticas-inicio', c, INICIO)));
  assert.ok(!avisa(gancho('prompt-submit', c, { ...PEDIDO, session_id: 'outra' })));
});
