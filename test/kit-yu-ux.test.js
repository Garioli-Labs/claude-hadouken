import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// As ferramentas da yu-ux de verdade, numa página com erros plantados. Precisa
// de Python com playwright, Chromium e rede para o npm: só roda com
// YU_UX_TESTE=1 (na CI, o job yu-ux). A parte sem navegador roda sempre.
const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const SCRIPTS = path.join(repo, 'kit', 'skills', 'yu-ux-web-expert', 'scripts');
const PAGINA = path.join(repo, 'test', 'dados', 'yu-ux-pagina.html');
const COMPLETO = { skip: process.env.YU_UX_TESTE !== '1' && 'sem YU_UX_TESTE=1' };
const BASH = process.platform === 'win32' ? 'C:\\Program Files\\Git\\bin\\bash.exe' : '/bin/bash';
let casa;
let env;
before(() => {
  casa = fs.mkdtempSync(path.join(os.tmpdir(), 'kit yu-ux '));
  env = { ...process.env, HADOUKEN_HOME: path.join(casa, 'hadouken') };
});
after(() => fs.rmSync(casa, { recursive: true, force: true, maxRetries: 5 }));

test('yu-ux: nenhum script grava nem instala na pasta da skill, que muda a cada versão', () => {
  const setup = fs.readFileSync(path.join(SCRIPTS, 'setup.sh'), 'utf8');
  assert.match(setup, /^VENDOR_DIR="\$\{HADOUKEN_HOME:-\$HOME\/\.claude\/hadouken\}\/yu-ux"$/m);
  assert.doesNotMatch(setup, />\s*"\$\{SKILL_DIR\}/);
  const comum = fs.readFileSync(path.join(SCRIPTS, '_common.py'), 'utf8');
  assert.match(comum, /environ\.get\("HADOUKEN_HOME"\)/);
  assert.match(comum, /return base \/ "yu-ux"/);
  for (const f of ['run_axe.py', 'measure_cwv.py']) assert.match(fs.readFileSync(path.join(SCRIPTS, f), 'utf8'), /pasta_ferramentas\(\) \/ "node_modules"/, f);
});

test('yu-ux: só o _common.py abre o Chromium e decide o sandbox', () => {
  for (const f of fs.readdirSync(SCRIPTS).filter((n) => n.endsWith('.py') && n !== '_common.py')) {
    assert.doesNotMatch(fs.readFileSync(path.join(SCRIPTS, f), 'utf8'), /no-sandbox|chromium\.launch|chromium_sandbox/, f);
  }
  const skill = fs.readFileSync(path.join(SCRIPTS, '..', 'SKILL.md'), 'utf8');
  assert.match(skill, /YU_UX_SEM_SANDBOX=1[^\n]*só[^\n]*usuário/);
});

const PYTHON = ['python3', 'python'].find((p) => spawnSync(p, ['-c', 'print(1)'], { encoding: 'utf8' }).stdout?.trim() === '1');

test('yu-ux: sandbox ligado por padrão; só YU_UX_SEM_SANDBOX=1 desliga; falha explica e não tenta de novo', { skip: !PYTHON && 'sem python' }, () => {
  const codigo = `
import json, sys
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
from _common import abrir_chromium, flags_do_chrome
pedidos = []
class P:
    class chromium:
        @staticmethod
        def launch(**k):
            pedidos.append(k)
            raise Exception("No usable sandbox!")
try:
    abrir_chromium(P)
except Exception as e:
    print(json.dumps({"pedidos": pedidos, "erro": str(e), "flags": flags_do_chrome()}))
`;
  const rodar = (valor) => {
    const ambiente = { ...process.env };
    delete ambiente.YU_UX_SEM_SANDBOX;
    if (valor !== undefined) ambiente.YU_UX_SEM_SANDBOX = valor;
    const r = spawnSync(PYTHON, ['-c', codigo, SCRIPTS], { env: ambiente, encoding: 'utf8' });
    return JSON.parse(r.stdout || assert.fail(r.stderr));
  };
  for (const valor of [undefined, '', '0', 'true', ' 1']) {
    const r = rodar(valor);
    assert.equal(r.pedidos.length, 1, String(valor));
    assert.equal(r.pedidos[0].chromium_sandbox, true, String(valor));
    assert.doesNotMatch(JSON.stringify(r.pedidos) + r.flags, /no-sandbox/, String(valor));
    // No começo: o resumo da auditoria corta a mensagem.
    assert.match(r.erro, /^o sandbox do Chromium .{0,130}YU_UX_SEM_SANDBOX=1/);
  }
  const sem = rodar('1');
  assert.equal(sem.pedidos[0].chromium_sandbox, false);
  assert.match(sem.flags, /--no-sandbox/);
  assert.doesNotMatch(sem.erro, /YU_UX_SEM_SANDBOX/);
});

// Debian, Ubuntu e Homebrew recusam pip no Python do sistema (PEP 668).
test('yu-ux: com o pip recusado, o setup.sh cria um ambiente próprio e o reusa', { skip: process.platform === 'win32' && 'só fora do Windows' }, () => {
  const bin = path.join(casa, 'bin');
  const dados = path.join(casa, 'com pip recusado');
  fs.mkdirSync(bin);
  // Python falso: o do sistema recusa o pip; o do ambiente aceita.
  const python = `#!/bin/bash
echo "$0 $*" >> "${casa}/chamadas"
proprio=0; case "$0" in */yu-ux/python/bin/python3) proprio=1;; esac
case "$*" in
  "-c import playwright") [ -e "${casa}/tem" ] && [ $proprio = 1 ];;
  "-m pip install"*) [ $proprio = 1 ] && touch "${casa}/tem";;
  "-m venv "*) mkdir -p "$3/bin" && cp "$0" "$3/bin/python3";;
esac
`;
  for (const [nome, texto] of [['python3', python], ['python', python], ['npm', '#!/bin/bash\nexit 1\n'], ['node', '#!/bin/bash\nexit 1\n']]) fs.writeFileSync(path.join(bin, nome), texto, { mode: 0o755 });
  const rodar = () => spawnSync('/bin/bash', [path.join(SCRIPTS, 'setup.sh')], { env: { ...process.env, HADOUKEN_HOME: dados, PATH: `${bin}:/usr/bin:/bin` }, encoding: 'utf8', timeout: 60_000 });
  const proprio = path.join(dados, 'yu-ux', 'python', 'bin', 'python3');
  const r1 = rodar();
  assert.match(r1.stdout, /instalado num ambiente proprio/, r1.stdout + r1.stderr);
  assert.ok(r1.stdout.includes(`Interpretador com playwright: ${proprio} `));
  fs.rmSync(path.join(casa, 'chamadas'));
  assert.ok(rodar().stdout.includes(`Interpretador com playwright: ${proprio} `));
  assert.doesNotMatch(fs.readFileSync(path.join(casa, 'chamadas'), 'utf8'), /-m (pip|venv)/, 'a segunda vez não instala de novo');
});

test('yu-ux: a bateria acha os erros plantados e mede a velocidade', COMPLETO, () => {
  const setup = path.join(SCRIPTS, 'setup.sh').replaceAll('\\', '/');
  const r1 = spawnSync(BASH, [setup], { env, encoding: 'utf8', timeout: 600_000 });
  assert.match(r1.stdout, /todos os scripts podem rodar/, r1.stdout + r1.stderr);
  const lock = path.join(env.HADOUKEN_HOME, 'yu-ux', 'package-lock.json');
  assert.ok(fs.existsSync(lock));
  const r2 = spawnSync(BASH, [setup], { env, encoding: 'utf8', timeout: 120_000 });
  assert.doesNotMatch(r2.stdout, /instalando/, 'a segunda vez não instala de novo');

  const python = /Interpretador com playwright: (.+?) {3}\(/.exec(r1.stdout)[1];
  const out = path.join(casa, 'saída com espaço');
  const antes = fs.readdirSync(os.tmpdir()).filter((n) => /^(lighthouse\.|yu-ux-lh-)/.test(n));
  // Pelo bash: no Windows, é nele que o setup.sh achou esse interpretador.
  const r = spawnSync(BASH, ['-c', '"$0" "$@"', python, path.join(SCRIPTS, 'auditoria.py'), '--path', PAGINA, '--out', out], { env, encoding: 'utf8', timeout: 300_000 });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /NAO MEDIDO|NAO GERADO/, r.stdout);
  for (const regra of ['color-contrast', 'heading-order', 'html-has-lang', 'image-alt']) assert.ok(r.stdout.includes(regra), regra);
  assert.match(r.stdout, /p\.fraco 1\.92:1 \(minimo 4\.5\)/);
  assert.match(r.stdout, /sem indicador de foco: [^;]*button/);
  assert.match(r.stdout, /foco-sem-indicador/);
  assert.match(r.stdout, /perfil default: LCP \d+ ms/);
  assert.match(r.stdout, /perfil brasil: LCP \d+ ms/);
  assert.ok(r.stdout.length < 4000, `${r.stdout.length} caracteres`);
  assert.ok(fs.statSync(path.join(out, 'relatorio.md')).size > 500);
  const sobra = fs.readdirSync(os.tmpdir()).filter((n) => /^(lighthouse\.|yu-ux-lh-)/.test(n) && !antes.includes(n));
  assert.deepEqual(sobra, [], 'a medição não deixa pasta temporária');
  assert.ok(!fs.existsSync(path.join(SCRIPTS, '__pycache__')), 'nada gravado na pasta da skill');
});
