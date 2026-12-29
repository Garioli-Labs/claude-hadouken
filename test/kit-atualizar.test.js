import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  aplicarLancar, aplicarMarketplace, aplicarPluginJson, aplicarTestado, aplicarVersaoRea, compararVersoes, conferirTerceiro, decidir, lerSkill, lerTerceiro, lerTodos,
  montarRetrato, OFICIAIS, pastasDeSkills, resumoRevisao, shaDoOficial, subirPatch, TERCEIROS, tituloIssue, tituloRecusa, xyz,
} from '../.github/scripts/kit-atualizar.mjs';
import { motivosDoTexto, resumirMotivos } from '../.github/scripts/kit-trava.mjs';
import { ENGINES_REA, VERSAO_REA } from '../rea/lancar.mjs';

// Robô semanal (spec v0.5.2, peça 3): funções puras, sem rede, e o workflow
// conferido pelo texto. As decisões partem de uma cópia congelada do
// testado.json (test/dados/kit-robo): o robô muda o de verdade, e estes testes
// rodam no ramo dele (revisão final, Important 3).

const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const ler = (rel) => fs.readFileSync(path.join(repo, rel), 'utf8');
const testado = JSON.parse(ler('test/dados/kit-robo/testado.json'));
const SHA_A = 'a'.repeat(40);
const SHA_B = 'b'.repeat(40);

test('TERCEIROS bate com as entradas do marketplace', () => {
  const m = JSON.parse(ler('.claude-plugin/marketplace.json'));
  for (const [nome, t] of Object.entries(TERCEIROS)) {
    const s = m.plugins.find((p) => p.name === nome)?.source;
    assert.ok(s, nome);
    // Issue #2: a fonte é a URL HTTPS completa do mesmo repo.
    assert.equal(s.url, `https://github.com/${t.repo}.git`, nome);
    // O fullstack mudou para a pasta plugin/ depois do sha fixado: até o robô
    // subir a versão nova, com aprovação, a entrada segue na raiz.
    const antigo = nome === 'fullstack-dev-skills' && s.sha === 'b803b6ace895a7f8ea619414b59fbdf2aa548a34';
    assert.equal(antigo ? '.claude-plugin/plugin.json' : t.manifesto, s.path ? `${s.path}/.claude-plugin/plugin.json` : '.claude-plugin/plugin.json', nome);
    assert.ok(Object.hasOwn(testado.dependencias, `${nome}@claude-hadouken`), nome);
  }
});

test('xyz e compararVersoes', () => {
  assert.equal(xyz('1.4.0-beta'), '1.4.0');
  assert.equal(xyz('x'), null);
  assert.equal(compararVersoes('1.3.1', '1.3.1'), 'igual');
  assert.equal(compararVersoes('1.3.1', '1.3.2'), 'menor');
  assert.equal(compararVersoes('1.3.1', '1.4.0'), 'menor');
  assert.equal(compararVersoes('1.3.1', '2.0.0'), 'principal');
  assert.equal(compararVersoes('1.3.1', '1.3.0'), 'anterior');
  assert.equal(compararVersoes('1.3.1', '2.0.0-rc.1'), 'pre-release');
  assert.equal(compararVersoes('1.3.1', null), 'invalida');
});

test('decidir: só versão maior entra (menor ou principal); sha inválido, igual, anterior e pré-release ficam de fora', () => {
  const lidos = {
    terceiros: {
      'mattpocock-skills': { sha: SHA_A, versao: '1.4.0' },
      'poka-yoke': { sha: SHA_B, versao: '1.0.0' },
      'fullstack-dev-skills': { sha: 'curto', versao: '9.9.9' },
      'ui-ux-pro-max': { sha: SHA_A, versao: '2.13.0' },
    },
    rea: '6.1.0',
    reaEngines: ENGINES_REA,
  };
  assert.deepEqual(decidir(testado, lidos), {
    terceiros: [
      { nome: 'mattpocock-skills', de: '1.3.1', para: '1.4.0', sha: SHA_A, tipo: 'menor' },
      { nome: 'poka-yoke', de: '0.2.0', para: '1.0.0', sha: SHA_B, tipo: 'principal' },
    ],
    rea: null,
    recusas: [],
  });
  assert.deepEqual(decidir(testado, { terceiros: {}, rea: '6.2.0', reaEngines: ENGINES_REA }).rea, { de: '6.1.0', para: '6.2.0', tipo: 'menor' });
  assert.deepEqual(decidir(testado, { terceiros: { 'poka-yoke': null }, rea: '7.0.0-beta.1', reaEngines: ENGINES_REA }), { terceiros: [], rea: null, recusas: [] });
});

test('decidir: rea-agents novo que muda o engines é recusado (o instalador liga o REA por essa faixa)', () => {
  const d = decidir(testado, { terceiros: {}, rea: '6.2.0', reaEngines: '>=24.0.0' });
  assert.equal(d.rea, null);
  assert.deepEqual(d.recusas, ['rea-agents 6.2.0 (engines >=24.0.0)']);
  assert.deepEqual(decidir(testado, { terceiros: {}, rea: '6.2.0', reaEngines: null }).recusas, ['rea-agents 6.2.0 (engines ?)']);
  assert.equal(tituloRecusa(d.recusas), 'robô: recusado rea-agents 6.2.0 (engines >=24.0.0)');
});

// ------------------------------------------------------------ trava dos terceiros

const ARVORE = [
  '.claude-plugin/plugin.json', 'skills', 'skills/a', 'skills/a/SKILL.md', 'skills/b', 'skills/b/SKILL.md', 'skills/c/README.md',
  'plugins/p/.claude-plugin/plugin.json', 'plugins/p/skills/x/SKILL.md', 'plugins/p/hooks', 'plugins/p/hooks/hooks.json',
  'plugins/p/.mcp.json', 'plugins/p/bin/ferramenta',
];

// A conferência inteira de um terceiro, com o GitHub trocado por um leitor de
// mentira. arquivos: caminho → texto; links: caminho → destino.
function conferir({ nome = 'mattpocock-skills', manifesto = { name: 'x', version: '1.0.0' }, arquivos = {}, links = {}, submodulos = [] }) {
  const skill = nome === 'poka-yoke' ? 'plugins/poka-yoke/skills/a/SKILL.md' : 'skills/a/SKILL.md';
  const textos = { [skill]: '---\nname: a\n---\nTexto.\n', ...arquivos };
  const tree = [
    ...Object.keys(textos).map((p) => ({ path: p, mode: '100644', type: 'blob' })),
    ...Object.keys(links).map((p) => ({ path: p, mode: '120000', type: 'blob', sha: p })),
    ...submodulos.map((p) => ({ path: p, mode: '160000', type: 'commit' })),
  ];
  const lerFalso = async (url) => {
    if (url.includes('/git/trees/')) return JSON.stringify({ tree });
    if (url.includes('/git/blobs/')) return links[url.split('/git/blobs/')[1]];
    return textos[decodeURIComponent(url.split(`${SHA_A}/`)[1])];
  };
  return conferirTerceiro(nome, { sha: SHA_A, manifesto }, lerFalso).then((c) => c.motivos);
}

test('trava: só skills, comandos e agentes passam; o que está fora da raiz do plugin não conta', async () => {
  assert.deepEqual(await conferir({}), []);
  assert.deepEqual(await conferir({ arquivos: { 'scripts/x.py': '', 'docs/hooks/a.md': '', 'src/bin/x': '', 'commands/c.md': 'Faça.', 'agents/g.md': '---\nname: g\ntools: Bash\n---\n' } }), []);
  assert.deepEqual(await conferir({ nome: 'poka-yoke', arquivos: { 'hooks/hooks.json': '{}' }, submodulos: ['fora'] }), []);
});

test('trava: cada lugar que o Claude Code carrega sozinho é recusado, com qualquer maiúscula', async () => {
  const casos = {
    'hooks/hooks.json': 'hooks/', 'Hooks/hooks.json': 'hooks/', 'monitors/monitors.json': 'monitors/', 'bin/git': 'bin/', 'workflows/w.js': 'workflows/',
    'output-styles/o.md': 'output-styles/', 'themes/t.json': 'themes/', 'settings.json': 'settings.json', 'Settings.JSON': 'settings.json', '.mcp.json': '.mcp.json', '.lsp.json': '.lsp.json',
  };
  for (const [arquivo, motivo] of Object.entries(casos)) assert.deepEqual(await conferir({ arquivos: { [arquivo]: '' } }), [motivo], arquivo);
  assert.deepEqual(await conferir({ nome: 'poka-yoke', arquivos: { 'plugins/poka-yoke/hooks/h.json': '' } }), ['hooks/']);
});

test('trava: plugin.json só com chaves conhecidas e caminhos dentro da raiz', async () => {
  for (const k of ['hooks', 'mcpServers', 'lspServers', 'monitors', 'experimental', 'userConfig', 'novidade']) {
    assert.deepEqual(await conferir({ manifesto: { name: 'x', [k]: {} } }), [`plugin.json ${k}`], k);
  }
  assert.deepEqual(await conferir({ manifesto: null }), ['sem plugin.json']);
  assert.deepEqual(await conferir({ manifesto: { 'a\n::x $(id)': 1 } }), ['plugin.json a???x???id?']);
  for (const ruim of ['../fora', './a/../../b', '/etc', 'skills', 7, null, { a: { content: '!`id`' } }, { a: { source: './a.md', allowedTools: ['Bash'] } }]) {
    assert.deepEqual(await conferir({ manifesto: { commands: ruim } }), ['plugin.json commands com caminho inválido'], JSON.stringify(ruim));
  }
  assert.deepEqual(await conferir({ manifesto: { skills: ['./skills/', './extra'], commands: { 'a:b': { source: './cmd/b.md' } } } }), []);
});

test('trava: o texto de skills, comandos e agentes é conferido onde quer que o plugin.json os ponha', async () => {
  const ruim = '---\nname: a\nhooks:\n  Stop: []\n---\n';
  for (const [arquivo, manifesto] of [
    ['skills/b/SKILL.md', {}], ['skills/eng/b/skill.md', {}], ['Skills/b/SKILL.md', {}], ['SKILL.md', {}], ['commands/x/c.md', {}], ['agents/g.md', {}],
    ['.claude/skills/b/SKILL.md', { skills: './.claude/skills/' }], ['cmd/b.md', { commands: { b: { source: './cmd/b.md' } } }], ['ag/g.md', { agents: ['./ag/g.md'] }],
  ]) assert.deepEqual(await conferir({ manifesto, arquivos: { [arquivo]: ruim } }), [`hooks em ${arquivo}`], arquivo);
  assert.deepEqual(await conferir({ arquivos: { 'commands/c.md': 'Estado: !`git status`' } }), ['comando embutido em commands/c.md']);
});

test('trava: hooks, ferramentas além de leitura, comando embutido e frontmatter que não dá para ler', () => {
  const m = (fm, corpo = '') => motivosDoTexto(`---\n${fm}\n---\n${corpo}`, 's').map((x) => x.replace(/ em s$/, ''));
  for (const ok of ['name: a', 'allowed-tools: Read, Grep, Glob', 'allowed-tools: [Read, "Grep"]', 'allowed-tools:\n  - Read\n  - Glob', 'allowed-tools:\n- Read', 'allowed-tools:', 'description: >\n  usa hooks: e Bash\n\n  fim', '# hooks: x\nname: a']) {
    assert.deepEqual(m(ok), [], ok);
  }
  for (const t of ['Bash', 'Read, Bash(git:*)', '[Read, Bash]', '\n  - Read\n  - Bash', '\n- Bash', '>\n  Bash', '*']) assert.deepEqual(m(`allowed-tools: ${t}`), ['allowed-tools'], t);
  assert.deepEqual(m('allowed_tools: Bash'), ['allowed-tools']);
  for (const h of ['hooks:', '"hooks": {}', "'Hooks' : x", 'name: a\rhooks: {}']) assert.deepEqual(m(h), ['hooks'], h);
  assert.deepEqual(m('mcpServers: {}\npermissionMode: bypassPermissions'), ['mcpServers', 'permissionMode']);
  for (const f of ['{hooks: {}}', '"ho\\u006fks": {}', '? hooks', '  hooks: {}', '<<: *a', '!!str hooks: {}']) assert.deepEqual(m(f), ['frontmatter ilegível'], f);
  for (const t of ['---\nname: a\n', '\n---\nhooks: {}\n---\n']) assert.deepEqual(motivosDoTexto(t, 's'), ['frontmatter ilegível em s'], t);
  assert.deepEqual(motivosDoTexto('\uFEFF---\nhooks: {}\n---\n', 's'), ['hooks em s']);
  for (const c of ['!`id`', 'a !`id`', '```!\nid\n```', '  ````! \nid']) assert.deepEqual(m('name: a', c), ['comando embutido'], c);
  for (const c of ['cuidado!', '`a!`', '`!x`', '```js\n!a\n```']) assert.deepEqual(m('name: a', c), [], c);
});

test('trava: submódulo e link que sai da raiz ou está entre as skills são recusados; o inofensivo passa', async () => {
  assert.deepEqual(await conferir({ submodulos: ['vendor/x'] }), ['submódulo vendor/x']);
  assert.deepEqual(await conferir({ links: { 'AGENTS.md': 'CLAUDE.md', 'g/d/s.csv': '../../src/s.csv' } }), []);
  for (const d of ['../x', '/etc/passwd', 'C:/x', '..\\x', 'a/../../x']) assert.deepEqual(await conferir({ links: { 'l': d } }), ['link l'], d);
  assert.deepEqual(await conferir({ nome: 'poka-yoke', links: { 'plugins/poka-yoke/l': '../../hooks' } }), ['link l']);
  for (const l of ['skills/z', 'Commands', 'agents/g.md']) assert.deepEqual(await conferir({ links: { [l]: 'x' } }), [`link ${l}`], l);
  assert.deepEqual(await conferir({ manifesto: { skills: './a/b/' }, links: { a: 'x' } }), ['link a']);
  assert.deepEqual(await conferir({ links: { hooks: 'x' } }), ['hooks/']);
});

test('trava: os quatro terceiros fixados em 29/12/2026 passam (árvore reduzida e frontmatter real)', async () => {
  const fixados = JSON.parse(ler('test/dados/kit-robo/terceiros.json'));
  assert.deepEqual(Object.keys(fixados).sort(), Object.keys(TERCEIROS).sort());
  for (const [nome, t] of Object.entries(fixados)) {
    const lerFalso = async (url) => {
      if (url.includes('/git/trees/')) return JSON.stringify({ tree: t.arvore });
      return url.includes('/git/blobs/') ? t.blobs[url.split('/git/blobs/')[1]] : t.textos[decodeURIComponent(url.split(`${t.sha}/`)[1])];
    };
    const c = await conferirTerceiro(nome, t, lerFalso, nome === 'poka-yoke' ? 'plugins/poka-yoke' : '');
    assert.deepEqual(c.motivos, [], nome);
    assert.ok(c.retrato.skills.length > 0, nome);
  }
});

test('recusa: o título fica dentro do limite do GitHub', () => {
  assert.equal(resumirMotivos(['a', 'b']), 'a, b');
  assert.equal(resumirMotivos(['a', 'b', 'c', 'd']), 'a, b e mais 2');
  assert.ok(tituloRecusa(Array(9).fill('x'.repeat(200))).length <= 250);
});

test('pastasDeSkills: skills/<x>/ mais o campo skills (pasta da skill ou pasta de skills, texto ou lista); só com SKILL.md', () => {
  assert.deepEqual(pastasDeSkills({ arvore: ARVORE, raiz: '', manifesto: {} }), ['skills/a', 'skills/b']);
  assert.deepEqual(pastasDeSkills({ arvore: [...ARVORE, 'extra/z/SKILL.md'], raiz: '', manifesto: { skills: ['./skills/b', './skills/c', '../fora/x', './extra/z'] } }), ['extra/z', 'skills/a', 'skills/b']);
  const uiux = ['.claude/skills/brand/SKILL.md', '.claude/skills/design/SKILL.md', 'cli/assets/skills/brand/SKILL.md'];
  assert.deepEqual(pastasDeSkills({ arvore: uiux, raiz: '', manifesto: { skills: './.claude/skills/' } }), ['.claude/skills/brand', '.claude/skills/design']);
  assert.deepEqual(pastasDeSkills({ arvore: ARVORE, raiz: 'plugins/p', manifesto: {} }), ['plugins/p/skills/x']);
});

test('lerSkill e montarRetrato: nome do frontmatter (ou da pasta), só do usuário pelo disable-model-invocation', () => {
  assert.deepEqual(lerSkill('---\nname: tdd\ndescription: x\n---\n', 'skills/eng/tdd'), { nome: 'tdd', soUsuario: false });
  assert.deepEqual(lerSkill('---\nname: wayfinder\ndisable-model-invocation: true\n---\n', 'skills/w'), { nome: 'wayfinder', soUsuario: true });
  assert.deepEqual(lerSkill('sem frontmatter', 'skills/eng/pasta'), { nome: 'pasta', soUsuario: false });
  const r = montarRetrato({ repo: 'mattpocock/skills', commit: SHA_A, versao: '1.4.0', skills: [{ nome: 'b', soUsuario: true }, { nome: 'a', soUsuario: false }] });
  assert.deepEqual(r, { fonte: 'github.com/mattpocock/skills', commit: SHA_A, versao: '1.4.0', skills: [{ nome: 'a', soUsuario: false }, { nome: 'b', soUsuario: true }] });
});

test('o retrato guardado do mattpocock-skills tem o formato de montarRetrato', () => {
  const r = JSON.parse(ler('test/dados/mattpocock-skills.json'));
  assert.deepEqual(montarRetrato({ repo: 'mattpocock/skills', commit: r.commit, versao: r.versao, skills: r.skills }), r);
});

// v0.9.2: o superpowers é acompanhado, não fixado.
test('superpowers: o commit vem do marketplace oficial, só do repositório esperado', async () => {
  const indice = (url, sha) => JSON.stringify({ plugins: [{ name: 'superpowers', source: { source: 'url', url, sha } }] });
  const bom = indice('https://github.com/obra/superpowers.git', SHA_A);
  assert.equal(shaDoOficial(bom, 'superpowers'), SHA_A);
  assert.equal(shaDoOficial(indice('https://github.com/outro/superpowers.git', SHA_A), 'superpowers'), null);
  assert.equal(shaDoOficial(indice('https://github.com/obra/superpowers.git', 'curto'), 'superpowers'), null);
  assert.equal(shaDoOficial('{"plugins":[]}', 'superpowers'), null);
  const pedidos = [];
  const ler = async (url) => { pedidos.push(url); return url.includes('claude-plugins-official') ? bom : '{"version":"8.0.0"}'; };
  assert.deepEqual(await lerTerceiro('superpowers', ler), { sha: SHA_A, versao: '8.0.0', manifesto: { version: '8.0.0' } });
  assert.equal(pedidos[1], `https://raw.githubusercontent.com/obra/superpowers/${SHA_A}/.claude-plugin/plugin.json`);
});

test('superpowers: versão nova muda o testado.json e o retrato, nunca o marketplace; os hooks dele não o recusam', async () => {
  const d = decidir(testado, { terceiros: { superpowers: { sha: SHA_A, versao: '8.0.0' } }, rea: null });
  assert.deepEqual(d.terceiros, [{ nome: 'superpowers', de: '6.4.1', para: '8.0.0', sha: SHA_A, tipo: 'principal' }]);
  assert.equal(JSON.parse(aplicarTestado(ler('test/dados/kit-robo/testado.json'), d)).dependencias['superpowers@claude-plugins-official'], '8.0.0');
  const antes = JSON.parse(ler('.claude-plugin/marketplace.json'));
  const depois = JSON.parse(aplicarMarketplace(ler('.claude-plugin/marketplace.json'), d, { kit: '9.9.9', rea: null }));
  assert.deepEqual(depois.plugins.filter((p) => p.name !== 'hadouken-kit'), antes.plugins.filter((p) => p.name !== 'hadouken-kit'));
  const arvore = { tree: ['hooks/hooks.json', 'skills/x/SKILL.md'].map((path) => ({ path })) };
  const lerFalso = async (url) => (url.includes('/git/trees/') ? JSON.stringify(arvore) : '---\nname: x\n---\n');
  const c = await conferirTerceiro('superpowers', { sha: SHA_A, manifesto: { version: '8.0.0' } }, lerFalso);
  assert.deepEqual(c.motivos, []);
  assert.deepEqual(c.retrato.skills, [{ nome: 'x', soUsuario: false }]);
  assert.deepEqual((await conferirTerceiro('poka-yoke', { sha: SHA_A, manifesto: {} }, async () => JSON.stringify({ tree: [{ path: 'plugins/poka-yoke/hooks/h.json' }] }))).motivos, ['hooks/']);
});

test('superpowers: o testado.json e o retrato guardado são da mesma versão', () => {
  const r = JSON.parse(ler('test/dados/superpowers.json'));
  assert.equal(r.fonte, `github.com/${OFICIAIS.superpowers.repo}`);
  assert.equal(JSON.parse(ler('kit/testado.json')).dependencias['superpowers@claude-plugins-official'], r.versao);
});

test('subirPatch', () => {
  assert.equal(subirPatch('1.1.0'), '1.1.1');
  assert.equal(subirPatch('1.0.9'), '1.0.10');
  assert.throws(() => subirPatch('1.1'));
});

const DECISAO = {
  terceiros: [{ nome: 'mattpocock-skills', de: '1.3.1', para: '1.4.0', sha: SHA_A, tipo: 'menor' }],
  rea: { de: '6.1.0', para: '6.2.0', tipo: 'menor' },
};

test('aplicarMarketplace: troca o sha do terceiro e as versões do kit e do REA; o resto fica', () => {
  const antes = JSON.parse(ler('.claude-plugin/marketplace.json'));
  const depois = JSON.parse(aplicarMarketplace(ler('.claude-plugin/marketplace.json'), DECISAO, { kit: '1.1.1', rea: '1.0.2' }));
  const p = (m, n) => m.plugins.find((x) => x.name === n);
  assert.equal(p(depois, 'mattpocock-skills').source.sha, SHA_A);
  assert.equal(p(depois, 'hadouken-kit').version, '1.1.1');
  assert.equal(p(depois, 'hadouken-rea').version, '1.0.2');
  assert.deepEqual(p(depois, 'poka-yoke'), p(antes, 'poka-yoke'));
  assert.deepEqual(p(depois, 'hadouken'), p(antes, 'hadouken'));
  const semRea = JSON.parse(aplicarMarketplace(ler('.claude-plugin/marketplace.json'), { ...DECISAO, rea: null }, { kit: '1.1.1', rea: null }));
  assert.equal(p(semRea, 'hadouken-rea').version, p(antes, 'hadouken-rea').version);
  assert.throws(() => aplicarMarketplace(ler('.claude-plugin/marketplace.json'), { terceiros: [{ nome: 'nao-existe', sha: SHA_A }], rea: null }, { kit: '1.1.1' }));
});

test('aplicarMarketplace: a fonte acompanha a pasta do terceiro', () => {
  const fonte = (nome) => {
    const m = JSON.parse(aplicarMarketplace(ler('.claude-plugin/marketplace.json'), { terceiros: [{ nome, sha: SHA_A }], rea: null }, { kit: '9.9.9' }));
    return m.plugins.find((p) => p.name === nome).source;
  };
  assert.deepEqual(fonte('fullstack-dev-skills'), { source: 'git-subdir', url: 'https://github.com/jeffallan/claude-skills.git', path: 'plugin', sha: SHA_A });
  assert.deepEqual(fonte('poka-yoke'), { source: 'git-subdir', url: 'https://github.com/rainmanjam/poka-yoke.git', path: 'plugins/poka-yoke', sha: SHA_A });
  assert.deepEqual(fonte('mattpocock-skills'), { source: 'url', url: 'https://github.com/mattpocock/skills.git', sha: SHA_A });
});

test('lerTodos: plugin.json sumido ou inválido vira aviso; falha passageira fica só na nota', async () => {
  const com = async (resposta) => {
    const r = await lerTodos(async (url) => {
      if (url.includes('/commits/HEAD')) return SHA_A;
      if (url.includes('claude-plugins-official')) return JSON.stringify({ plugins: [{ name: 'superpowers', source: { url: 'https://github.com/obra/superpowers.git', sha: SHA_A } }] });
      return url.includes('/jeffallan/') ? resposta() : '{"version":"1.0.0"}';
    });
    assert.equal(r.terceiros['poka-yoke'].versao, '1.0.0', 'a falha de um não atrapalha os outros');
    return r;
  };
  const falha = (status) => () => { throw Object.assign(new Error(`HTTP ${status}`), { status }); };
  assert.deepEqual((await com(falha(404))).avisos, ['fullstack-dev-skills (HTTP 404)']);
  assert.deepEqual((await com(() => '<html>')).avisos, ['fullstack-dev-skills (plugin.json inválido)']);
  assert.deepEqual((await com(() => '[]')).avisos, ['fullstack-dev-skills (plugin.json inválido)']);
  assert.deepEqual((await com(() => '{"version":";x"}')).avisos, ['fullstack-dev-skills (plugin.json sem versão)']);
  for (const passageira of [falha(403), falha(429), falha(500), () => { throw new Error('rede'); }]) {
    const r = await com(passageira);
    assert.deepEqual(r.avisos, []);
    assert.equal(r.notas.length, 1);
    assert.equal(r.terceiros['fullstack-dev-skills'], null);
  }
  assert.deepEqual((await com(() => '{"version":"1.0.0"}')).notas, []);
});

test('workflow: terceiro ilegível vira issue, uma por título aberta', () => {
  assert.match(WF, /aviso: \$\{\{ steps\.robo\.outputs\.aviso \}\}/);
  const j = WF.split(/^ {2}avisar-leitura:$/m)[1];
  assert.match(j, /if: needs\.preparar\.outputs\.aviso != ''/);
  assert.match(j, /--state open/);
});

test('aplicarTestado, aplicarLancar e aplicarPluginJson', () => {
  const t = JSON.parse(aplicarTestado(ler('test/dados/kit-robo/testado.json'), DECISAO));
  assert.equal(t.dependencias['mattpocock-skills@claude-hadouken'], '1.4.0');
  assert.equal(t.dependencias['poka-yoke@claude-hadouken'], '0.2.0');
  assert.equal(t.npm['rea-agents'], '6.2.0');
  const lancar = aplicarLancar(ler('rea/lancar.mjs'), '99.0.0');
  assert.match(lancar, /export const VERSAO_REA = '99\.0\.0';/);
  assert.equal(lancar.replace("'99.0.0'", `'${VERSAO_REA}'`), ler('rea/lancar.mjs'), 'só a constante muda');
  assert.throws(() => aplicarLancar('sem a constante', '6.2.0'));
  assert.throws(() => aplicarLancar("export const VERSAO_REA = '1.0.0';\nexport const VERSAO_REA = '1.0.0';", '6.2.0'));
  assert.equal(JSON.parse(aplicarPluginJson(ler('kit/.claude-plugin/plugin.json'), '1.1.1')).version, '1.1.1');
});

test('aplicarVersaoRea: troca rea-agents@x e "rea-agents x" e nada mais', () => {
  const t = 'npx -y rea-agents@6.1.0 mcp; pinned to rea-agents 6.1.0. Outro 6.1.0 e rea-agents@6.1.01 ficam.';
  assert.equal(aplicarVersaoRea(t, '6.1.0', '6.2.0'), 'npx -y rea-agents@6.2.0 mcp; pinned to rea-agents 6.2.0. Outro 6.1.0 e rea-agents@6.1.01 ficam.');
  for (const rel of ['wiki/Kit.md', 'wiki/Kit-en.md', 'docs/seguranca/modelo-de-ameacas.md', 'docs/seguranca/threat-model.md', 'rea/.claude-plugin/plugin.json', 'rea/lancar.mjs']) {
    assert.ok(ler(rel).includes(`rea-agents@${VERSAO_REA}`) || ler(rel).includes(`rea-agents ${VERSAO_REA}`), rel);
  }
});

test('tituloIssue', () => {
  assert.equal(tituloIssue(DECISAO), 'robô: mattpocock-skills 1.3.1 → 1.4.0, rea-agents 6.1.0 → 6.2.0');
});

// ------------------------------------------------------------ workflow

const WF = ler('.github/workflows/kit-atualizar.yml');

test('workflow: segunda 09:17, sob demanda, permissões vazias no topo e uma fila só', () => {
  assert.match(WF, /cron: '17 9 \* \* 1'/);
  assert.match(WF, /workflow_dispatch:/);
  assert.match(WF, /^permissions: \{\}$/m);
  assert.match(WF, /^concurrency:\n {2}group: kit-atualizar\n {2}cancel-in-progress: false$/m);
});

test('workflow: cada job declara as próprias permissões, e só o necessário', () => {
  // Só depois de jobs: (o schedule: de on: também tem 2 espaços).
  const jobs = WF.split(/^jobs:$/m)[1].split(/^ {2}(?=[a-z-]+:$)/m).slice(1);
  const perm = Object.fromEntries(jobs.map((j) => [j.split(':')[0], /permissions:\n((?: {6}.+\n)+)/.exec(j)?.[1].trim().split(/\n\s*/) ?? null]));
  assert.deepEqual(perm, {
    preparar: ['contents: write'], testar: ['contents: read'], qualidade: ['contents: read'], publicar: ['contents: write', 'actions: read', 'statuses: write'],
    avisar: ['issues: write'], 'avisar-recusa': ['issues: write'], 'avisar-leitura': ['issues: write'],
  });
});

test('workflow: ações fixadas por sha, checkout sem credencial guardada, cache do setup-node desligado', () => {
  const usos = [...WF.matchAll(/\buses: (\S+)/g)].map((m) => m[1]);
  assert.ok(usos.length >= 4);
  for (const u of usos) assert.match(u, /@[0-9a-f]{40}$/, u);
  assert.equal([...WF.matchAll(/actions\/checkout@/g)].length, [...WF.matchAll(/persist-credentials: false/g)].length);
  assert.equal([...WF.matchAll(/actions\/setup-node@/g)].length, [...WF.matchAll(/package-manager-cache: false/g)].length);
});

test('workflow: matriz de 3 sistemas × Node 20, 22 e 24 antes de publicar', () => {
  assert.match(WF, /os: \[ubuntu-latest, windows-latest, macos-latest\]/);
  assert.match(WF, /node: \[20, 22, 24\]/);
  assert.match(WF, /publicar:\n(?: {4}.*\n)*? {4}needs: \[preparar, testar, qualidade\]/);
  assert.match(WF, /needs\.testar\.result == 'success' && needs\.qualidade\.result == 'success'/);
  assert.match(WF, /merge-base --is-ancestor/);
});

test('workflow: a main exige catraca e testes pelo nome, e o robô os roda no commit que publica', () => {
  // A regra da main (ruleset "main: catraca e testes") pede as checagens
  // "qualidade" e "test (<sistema>, <node>)" no commit. O robô avança a main
  // pelo GITHUB_TOKEN, que não pode ser exceção da regra: por isso os jobs
  // dele têm os mesmos nomes e testam o commit do ramo; o publicar registra o
  // resultado nesse commit.
  assert.match(WF, /testar:\n(?: {4}.*\n)*? {4}name: test \(\$\{\{ matrix\.os \}\}, \$\{\{ matrix\.node \}\}\)/);
  const q = WF.split(/^ {2}qualidade:$/m)[1].split(/^ {2}[a-z-]+:$/m)[0];
  assert.match(q, /ref: \$\{\{ needs\.preparar\.outputs\.commit \}\}/);
  assert.match(q, /npm ci --prefix \.github\/qualidade/);
  assert.match(q, /node \.github\/qualidade\/medir\.mjs/);
  assert.match(WF, /needs\.qualidade\.result == 'failure'/);
});

test('workflow: publicar espera a aprovação, confere que ela existe antes de qualquer push e publica o commit testado', () => {
  const p = WF.split(/^ {2}publicar:$/m)[1].split(/^ {2}[a-z-]+:$/m)[0];
  assert.match(p, /^ {4}environment: publicar-kit$/m);
  assert.ok(p.indexOf('required_reviewers') > 0 && p.indexOf('required_reviewers') < p.indexOf('git push'));
  assert.match(p, /if ! \[\[ "\$n" =~ \^\[1-9\]\[0-9\]\*\$ \]\]; then\n[^\n]*\n\s+exit 1/);
  assert.doesNotMatch(p, /FETCH_HEAD/);
  assert.match(p, /git push -q "\$ORIGEM" "\$COMMIT:refs\/heads\/main"/);
  assert.doesNotMatch(WF, /ref: \$\{\{ needs\.preparar\.outputs\.ramo/);
  assert.match(WF, /commit: \$\{\{ steps\.empurrar\.outputs\.commit \}\}/);
});

test('workflow: publicar registra no commit as checagens que a main exige, depois da aprovação e antes do push', () => {
  const p = WF.split(/^ {2}publicar:$/m)[1].split(/^ {2}[a-z-]+:$/m)[0];
  const [aprovacao, registro, push] = ['required_reviewers', 'registrar qualidade', 'git push'].map((t) => p.indexOf(t));
  assert.ok(aprovacao > 0 && aprovacao < registro && registro < push);
  assert.match(p, /statuses\/\$COMMIT"/);
  // A mesma matriz do testar: só se registra o que rodou.
  const [, sistemas] = /os: \[([^\]]+)\]/.exec(WF);
  const [, nodes] = /node: \[([^\]]+)\]/.exec(WF);
  assert.ok(p.includes(`for os in ${sistemas.replaceAll(',', '')}; do`));
  assert.ok(p.includes(`for node in ${nodes.replaceAll(',', '')}; do registrar "test ($os, $node)"; done`));
});

test('resumoRevisao: versões, commit e comparação de cada terceiro; no npm, a data', () => {
  const t = resumoRevisao(DECISAO, { 'mattpocock-skills': SHA_B }, '2026-12-01T10:00:00.000Z');
  assert.ok(t.includes(`mattpocock-skills 1.3.1 → 1.4.0, commit \`${SHA_A}\`: [comparar](https://github.com/mattpocock/skills/compare/${SHA_B}...${SHA_A})`));
  assert.ok(t.includes('rea-agents 6.1.0 → 6.2.0, no npm em 2026-12-01T10:00:00.000Z'));
  const sem = resumoRevisao(DECISAO, {}, '](http://mau) texto');
  assert.ok(sem.includes(`[commit](https://github.com/mattpocock/skills/commit/${SHA_A})`));
  assert.ok(sem.includes('data desconhecida') && !sem.includes('mau'));
});

test('workflow: nenhum ${{ }} dentro de run', () => {
  const linhas = WF.split('\n');
  let dentro = -1;
  for (const l of linhas) {
    const recuo = l.length - l.trimStart().length;
    if (dentro >= 0 && l.trim() !== '' && recuo <= dentro) dentro = -1;
    const m = /^(\s*)(?:- )?run: ?(.*)$/.exec(l);
    if (m) {
      assert.ok(!m[2].includes('${{'), l);
      if (m[2] === '|') dentro = m[1].length;
      continue;
    }
    if (dentro >= 0) assert.ok(!l.includes('${{'), l);
  }
});

test('workflow: o ramo leva os retratos e os textos com a versão do REA; recusa vira issue', () => {
  const add = /git add (.+)/.exec(WF)[1];
  for (const a of ['kit/testado.json', 'rea/lancar.mjs', 'wiki/Kit.md', 'wiki/Kit-en.md', 'docs/seguranca/modelo-de-ameacas.md', 'docs/seguranca/threat-model.md', 'test/dados/*.json']) assert.ok(add.split(' ').includes(a), a);
  assert.match(WF, /recusa: \$\{\{ steps\.robo\.outputs\.recusa \}\}/);
  assert.match(WF, /avisar-recusa:\n(?: {4}.*\n)*? {4}if: needs\.preparar\.outputs\.recusa != ''/);
});

test('o aviso semanal antigo saiu', () => {
  for (const rel of ['.github/scripts/kit-versoes.mjs', '.github/workflows/kit-versoes.yml', 'test/kit-versoes.test.js']) {
    assert.equal(fs.existsSync(path.join(repo, rel)), false, rel);
  }
});
