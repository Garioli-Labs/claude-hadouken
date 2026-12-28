import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { descobrirIdioma } from '../src/idioma.js';
import { esquecerIdioma, idiomaAtual, textos } from '../src/idioma-textos.js';
import { decimal, diaHora, milhar, quandoLocal } from '../src/util.js';
import { chavesDoArquivo, chavesPorArea, foraDasMarcas } from './textos-do-codigo.js';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const dicionarios = path.join(src, 'idioma', 'en');

function comIdioma(t, idioma) {
  const antes = process.env.HADOUKEN_IDIOMA;
  t.after(() => { if (antes === undefined) delete process.env.HADOUKEN_IDIOMA; else process.env.HADOUKEN_IDIOMA = antes; });
  if (idioma === undefined) delete process.env.HADOUKEN_IDIOMA; else process.env.HADOUKEN_IDIOMA = idioma;
  esquecerIdioma();
}
const pasta = (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hdk-textos-'));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
};

test('T: português monta o texto; sem tradução, inglês cai no português; prova cerca com marcas', (t) => {
  const T = textos('area-que-nao-existe');
  const n = 3;
  comIdioma(t, 'pt');
  assert.equal(T`há ${n} agentes`, 'há 3 agentes');
  assert.equal(T('fixo'), 'fixo');
  process.env.HADOUKEN_IDIOMA = 'en';
  assert.equal(T`há ${n} agentes`, 'há 3 agentes');
  process.env.HADOUKEN_IDIOMA = 'prova';
  assert.equal(T`há ${n} agentes`, '⟦há 3 agentes⟧');
  assert.equal(foraDasMarcas(`a ${T`b ${T('c')} d`} e`), 'a  e');
});

test('idiomaAtual: a escolha vence o sistema; nada guardado ou ilegível é português', (t) => {
  comIdioma(t, undefined);
  const d = pasta(t);
  const ler = () => { esquecerIdioma(); return idiomaAtual(d); };
  assert.equal(ler(), 'pt');
  fs.writeFileSync(path.join(d, 'idioma.json'), '{"v":1,"sistema":"en"}');
  assert.equal(ler(), 'en');
  fs.writeFileSync(path.join(d, 'config.json'), '{"geral":{"idioma":"pt"}}');
  assert.equal(ler(), 'pt');
  fs.writeFileSync(path.join(d, 'config.json'), '{"geral":{"idioma":"sistema"}}');
  assert.equal(ler(), 'en');
  fs.writeFileSync(path.join(d, 'config.json'), '{quebrado');
  fs.writeFileSync(path.join(d, 'idioma.json'), '{"sistema":"fr"}');
  assert.equal(ler(), 'pt');
  assert.equal(idiomaAtual(null), 'pt');
});

test('idiomaAtual: config.json com BOM (PowerShell 5.1) também vale', (t) => {
  comIdioma(t, undefined);
  const d = pasta(t);
  fs.writeFileSync(path.join(d, 'idioma.json'), '{"v":1,"sistema":"pt"}');
  fs.writeFileSync(path.join(d, 'config.json'), '\ufeff{"geral":{"idioma":"en"}}');
  assert.equal(idiomaAtual(d), 'en');
});

test('descobrirIdioma: grava uma vez, e não cria a pasta de dados', (t) => {
  comIdioma(t, undefined);
  const d = pasta(t);
  descobrirIdioma(d, () => 'en');
  assert.equal(idiomaAtual(d), 'en');
  descobrirIdioma(d, () => { throw new Error('já sabia'); });
  const nova = path.join(d, 'nova');
  descobrirIdioma(nova, () => 'en');
  assert.equal(fs.existsSync(nova), false);
  assert.equal(idiomaAtual(nova), 'en');
});

test('datas e números seguem o idioma', (t) => {
  const quinta = new Date(2026, 9, 1, 13, 31).getTime();
  const agora = new Date(2026, 8, 20, 9).getTime();
  const todos = () => [quandoLocal(quinta / 1000, agora), quandoLocal(agora / 1000, agora), diaHora(quinta / 1000), milhar(19628), decimal(1234.56, 1)];
  comIdioma(t, 'pt');
  assert.deepEqual(todos(), ['qui 01/10 13:31', 'hoje 09:00', 'qui 13:31', '19 628', '1 234,6']);
  process.env.HADOUKEN_IDIOMA = 'en';
  assert.deepEqual(todos(), ['Thu Oct 1 13:31', 'today 09:00', 'Thu 13:31', '19,628', '1,234.6']);
});

test('o leitor de chaves entende moldes aninhados, escapes e chamadas sem texto fixo', () => {
  const r = chavesDoArquivo("const T = textos('x');\n// T`comentário`\nT`a ${b ? `n${1}` : '}'} c`; T('d\\n'); T(e); OUT`f`;");
  assert.deepEqual(r, { area: 'x', chaves: ['a {0} c', 'd\n'], naoFixas: ['T(e); OUT`f`;'] });
});

test('todo texto de T tem inglês, sem sobra no dicionário e com os mesmos valores', () => {
  const { areas, naoFixas } = chavesPorArea(src);
  assert.deepEqual(naoFixas, []);
  const gravados = fs.existsSync(dicionarios) ? fs.readdirSync(dicionarios).map((f) => path.basename(f, '.json')).sort() : [];
  assert.deepEqual(gravados, [...areas.keys()].sort());
  const valores = (s) => (s.match(/\{\d+\}/g) ?? []).sort();
  for (const [area, chaves] of areas) {
    const en = JSON.parse(fs.readFileSync(path.join(dicionarios, `${area}.json`), 'utf8'));
    assert.deepEqual([...chaves].filter((c) => !Object.hasOwn(en, c)), [], `${area}: sem inglês`);
    assert.deepEqual(Object.keys(en).filter((c) => !chaves.has(c)), [], `${area}: sobra`);
    for (const [c, ingles] of Object.entries(en)) assert.deepEqual([...new Set(valores(ingles))], [...new Set(valores(c))], `${area}: ${c}`);
  }
});
