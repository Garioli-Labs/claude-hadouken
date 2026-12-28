import './em-portugues.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TETO_AGENTE, TETO_PRINCIPAL, agenteHerda, indiceDoAgente, indicePrincipal } from '../src/praticas/indice.js';
import { indiceNaConversa } from '../src/praticas/registro.js';
import { mesmoProjeto, raizDoProjeto } from '../src/qualidade/projeto.js';
import { gravarNoProjeto } from '../src/qualidade/config.js';
import { configQualidade } from '../src/config/ler.js';
import { executarPedidoConfig } from '../src/config/comando.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEMAS = ['testes', 'codigo', 'desenho', 'entrega', 'agentes'];
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hdk práticas ç ')));
after(() => fs.rmSync(base, { recursive: true, force: true }));
let n = 0;
const pasta = (...partes) => {
  const p = path.join(base, String(++n), ...partes);
  fs.mkdirSync(p, { recursive: true });
  return p;
};
const gravar = (dir, config) => fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config));

function rodar(gancho, entrada, dir = pasta('dados')) {
  const r = spawnSync(process.execPath, [path.join(REPO, 'src', 'hooks', gancho)], {
    input: typeof entrada === 'string' ? entrada : JSON.stringify(entrada), encoding: 'utf8',
    env: { ...process.env, HADOUKEN_HOME: dir },
  });
  assert.equal(r.status, 0);
  assert.equal(r.stderr, '');
  return r.stdout === '' ? null : JSON.parse(r.stdout).hookSpecificOutput;
}
const inicio = (extra = {}, dir = undefined) => rodar('praticas-inicio.js', { hook_event_name: 'SessionStart', source: 'startup', session_id: 's1', cwd: base, ...extra }, dir);
const agente = (tipo, extra = {}, dir = undefined) => rodar('praticas-agente.js', { hook_event_name: 'SubagentStart', agent_id: 'a1', agent_type: tipo, cwd: base, ...extra }, dir);

test('os índices cabem no teto e não variam entre chamadas', () => {
  for (const c of ['completo', 'curto', 'desligado']) {
    assert.ok(indicePrincipal(c).length <= TETO_PRINCIPAL, `${c}: ${indicePrincipal(c).length}`);
    assert.equal(indicePrincipal(c), indicePrincipal(c));
  }
  assert.ok(indiceDoAgente().length <= TETO_AGENTE, String(indiceDoAgente().length));
  assert.match(indicePrincipal('completo'), /\nCard: .*como, por quê/);
  assert.match(indicePrincipal('curto'), /\nCard: .*uma linha/);
  assert.doesNotMatch(indicePrincipal('desligado'), /Card/);
  assert.equal(indicePrincipal('__proto__'), indicePrincipal('desligado'));
});

test('a conversa recebe o índice em toda origem', () => {
  for (const source of ['startup', 'clear', 'compact', 'resume', 'origem-nova']) {
    const s = inicio({ source });
    assert.equal(s.hookEventName, 'SessionStart');
    assert.equal(s.additionalContext, indicePrincipal('completo'), source);
  }
  assert.equal(inicio({ agent_id: 'a1' }), null, 'dentro de um agente não');
  for (const lixo of ['', '{', '[]', 'null']) assert.equal(rodar('praticas-inicio.js', lixo), null);
});

test('ao retomar, o índice não entra de novo se já está na conversa', () => {
  const registro = path.join(pasta('reg'), 's1.jsonl');
  const stdout = JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: indicePrincipal('curto') } });
  fs.writeFileSync(registro, `${JSON.stringify({ type: 'attachment', attachment: { type: 'hook_success', stdout } })}\n`);
  assert.equal(inicio({ source: 'resume', transcript_path: registro }), null);
  assert.equal(inicio({ source: 'fork', transcript_path: registro }), null);
  assert.notEqual(inicio({ source: 'compact', transcript_path: registro }), null, 'o resumo tirou o índice da conversa');
  fs.writeFileSync(registro, `${JSON.stringify({ type: 'user', message: { content: indicePrincipal('curto') } })}\n`);
  assert.notEqual(inicio({ source: 'resume', transcript_path: registro }), null, 'texto citado não conta');
});

test('indiceNaConversa acha a marca cortada entre dois blocos', () => {
  const arq = path.join(pasta('blocos'), 'r.jsonl');
  for (let antes = 0; antes < 24; antes++) {
    fs.writeFileSync(arq, `${'x'.repeat(antes)}MARCAção${'y'.repeat(20)}`);
    assert.equal(indiceNaConversa(arq, 'MARCAção', 8), true, `deslocamento ${antes}`);
  }
  fs.writeFileSync(arq, 'x'.repeat(100));
  assert.equal(indiceNaConversa(arq, 'MARCAção', 8), false);
  assert.equal(indiceNaConversa(path.join(base, 'não existe')), false);
  assert.equal(indiceNaConversa(null), false);
});

test('herda quem altera ou revisa código; busca e redação não', () => {
  for (const tipo of ['general-purpose', 'hadouken:implementador', 'hadouken:revisor', 'agente-novo', undefined, 42]) {
    assert.equal(agenteHerda(tipo), true, String(tipo));
  }
  assert.equal(agente('general-purpose').additionalContext, indiceDoAgente());
  for (const tipo of ['Explore', 'Plan', 'web-fetch', 'hadouken:busca', 'hadouken:varredor', 'hadouken:pesquisa', 'hadouken:redator']) {
    assert.equal(agente(tipo), null, tipo);
  }
});

test('desligar em geral, por projeto e só os cards', async () => {
  const dir = pasta('dados');
  gravar(dir, { qualidade: { cards: false } });
  assert.equal(inicio({}, dir).additionalContext, indicePrincipal('desligado'));
  gravar(dir, { qualidade: { cardsCurtos: true } });
  assert.equal(inicio({}, dir).additionalContext, indicePrincipal('curto'));
  gravar(dir, { qualidade: { praticas: false } });
  assert.equal(inicio({}, dir), null);
  assert.equal(agente('general-purpose', {}, dir), null);

  gravar(dir, { guarda: { ligada: true } });
  const projeto = pasta('proj ç');
  fs.mkdirSync(path.join(projeto, '.git'));
  const dentro = path.join(projeto, 'src', 'a');
  fs.mkdirSync(dentro, { recursive: true });
  const pedir = (args) => executarPedidoConfig({ dir, comando: 'config', args, agoraMs: Date.now(), superficie: 'terminal', cwd: dentro });
  assert.match(await pedir('projeto praticas desliga'), /práticas desligada e catraca ligada/);
  assert.equal(inicio({ cwd: dentro }, dir), null);
  assert.equal(agente('general-purpose', { cwd: projeto }, dir), null);
  assert.notEqual(inicio({ cwd: base }, dir), null, 'outro projeto segue ligado');
  assert.match(await pedir('projeto catraca desliga'), /práticas desligada e catraca desligada/);
  assert.match(await pedir('projeto'), /práticas desligada e catraca desligada/);
  await pedir('projeto catraca liga');
  assert.match(await pedir('projeto praticas liga'), /práticas ligada e catraca ligada/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')), { guarda: { ligada: true } }, 'não deixa resto');
  assert.match(await pedir('projeto tudo desliga'), /nada mudado/);
});

test('configQualidade tolera arquivo ruim e lista estranha', () => {
  const PADRAO = { praticas: true, cards: 'completo', catraca: true, modelos: true };
  assert.deepEqual(configQualidade(null, base), PADRAO);
  const dir = pasta('dados');
  for (const ruim of ['{', '[]', '{"praticasDesligadas":"x"}', '{"praticasDesligadas":[1,null,""]}', '{"qualidade":7}']) {
    fs.writeFileSync(path.join(dir, 'config.json'), ruim);
    assert.deepEqual(configQualidade(dir, base), PADRAO, ruim);
  }
});

test('raizDoProjeto: repositório, cópia de trabalho, submódulo e pasta solta', () => {
  const principal = pasta('repo');
  fs.mkdirSync(path.join(principal, '.git', 'worktrees', 'copia'), { recursive: true });
  const copia = pasta('copia');
  fs.writeFileSync(path.join(copia, '.git'), `gitdir: ${path.join(principal, '.git', 'worktrees', 'copia')}\n`);
  assert.ok(mesmoProjeto(raizDoProjeto(copia), principal));
  const sub = path.join(principal, 'sub');
  fs.mkdirSync(sub);
  fs.writeFileSync(path.join(sub, '.git'), 'gitdir: ../.git/modules/sub\n');
  assert.ok(mesmoProjeto(raizDoProjeto(sub), sub), 'submódulo é outro projeto');
  const solta = pasta('solta');
  assert.equal(raizDoProjeto(solta), solta);
  for (const v of [null, 42, '', 'relativo/x']) assert.equal(raizDoProjeto(v), null);
  assert.equal(gravarNoProjeto(pasta('d'), { recurso: 'praticas', ligar: false, cwd: null }, { agoraMs: 1 }).ok, false);
});

const lerTema = (t) => fs.readFileSync(path.join(REPO, 'skills', 'praticas', `${t}.md`), 'utf8');

test('catálogo: cada tema está no mapa, cabe no teto e toda entrada tem o que fazer, motivo e fonte', () => {
  const mapa = lerTema('SKILL');
  assert.deepEqual(fs.readdirSync(path.join(REPO, 'skills', 'praticas')).sort(), ['SKILL.md', ...TEMAS.map((t) => `${t}.md`)].sort());
  for (const t of TEMAS) {
    const texto = lerTema(t);
    assert.ok(mapa.includes(`](${t}.md)`), t);
    assert.ok(texto.length <= 14_500, `${t}: ${texto.length}`);
    const entradas = texto.split(/^##+ /m).slice(1).filter((e) => e.includes('**') && !/^\|/m.test(e));
    assert.ok(entradas.length >= 20, t);
    for (const e of entradas) {
      const nome = e.slice(0, e.indexOf('\n'));
      for (const campo of ['**Faça**', '**Porque**', '**Fonte**']) assert.ok(e.includes(campo), `${t}: ${nome} sem ${campo}`);
    }
  }
});

// Só entra fonte aprovada pelo dono do plugin; nome novo falha aqui.
const APROVADOS = /Anthropic|CC,|ENG|Pocock|Akita|Beck|Fowler|Böckeler|Edwards-Alexander|Ousterhout|Willison|Karpathy|Huyen|Weng|Husain|Shankar|OpenAI|Hashimoto|DORA|Forsgren|Farley|Nygard|OWASP|Martin|Hunt|Thomas|Evans|Vernon|Richards|Ford|Feathers|Google|SWEG|Aniche|Aquiles/;
test('catálogo: toda fonte é de autor aprovado', () => {
  for (const t of TEMAS) {
    for (const m of lerTema(t).matchAll(/^\*\*Fonte\*\*: (.+)$/gm)) {
      for (const trecho of m[1].split(';').filter((x, i) => i === 0 || !/^ [a-z\d]/.test(x))) assert.match(trecho, APROVADOS, `${t}: ${trecho}`);
    }
  }
});
