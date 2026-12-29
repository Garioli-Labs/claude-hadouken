import fs from 'node:fs';
import path from 'node:path';

// O medidor de uso do Orca lê a entrada da barra do Claude Code por um script
// dele (v1.1.0). A barra é uma só: com a do Hadouken no lugar, é ela que entrega
// a entrada a esse script. Só é carregado dentro de um terminal do Orca.

// O script do Orca recusa outro envio antes de 15 s; 1 s a mais porque ele conta
// segundos inteiros.
export const INTERVALO_MS = 16_000;
const VELHO_MS = 24 * 3600_000;
const PASTA_SCRIPTS = ['.orca', 'agent-hooks'];
const ARQ_BARRA_ANTERIOR = 'barra-orca.json';
const WIN = process.platform === 'win32';

export function scriptDoOrca(env, casa) {
  if (typeof env.ORCA_PANE_KEY !== 'string' || env.ORCA_PANE_KEY === '' || typeof casa !== 'string' || !path.isAbsolute(casa)) return null;
  const script = path.join(casa, ...PASTA_SCRIPTS, WIN ? 'claude-statusline.cmd' : 'claude-statusline.sh');
  return fs.existsSync(script) ? script : null;
}

// A data do arquivo de entrada é também o carimbo do último envio deste painel.
function enviadoHaPouco(arquivo, agoraMs) {
  try {
    const idade = agoraMs - fs.statSync(arquivo).mtimeMs;
    return idade >= 0 && idade < INTERVALO_MS;
  } catch {
    return false;
  }
}

function apagarVelhos(pasta, agoraMs) {
  for (const nome of fs.readdirSync(pasta)) {
    const arquivo = path.join(pasta, nome);
    try { if (agoraMs - fs.statSync(arquivo).mtimeMs > VELHO_MS) fs.rmSync(arquivo); } catch { /* outra barra já apagou */ }
  }
}

// No Windows o Node encerra os filhos quando a barra termina, e `detached` tira
// deles o console de que o script do Orca precisa. Um cmd curto solta o script
// com `start /b` e termina; a barra só espera por esse cmd. O script vai pelo
// nome, na pasta dele, e a entrada pelo ambiente, entre aspas: um caminho com `&`
// ou `%` nunca é lido como comando.
async function soltar(script, arquivo, env) {
  const { spawn } = await import('node:child_process'); // só quem envia paga por ele
  if (WIN) {
    const cmd = spawn('cmd.exe', ['/d', '/s', '/c', `"start "" /b cmd.exe /d /c .\\${path.basename(script)} < "%HADOUKEN_ORCA_ENTRADA%" >nul 2>nul"`], {
      env: { ...env, HADOUKEN_ORCA_ENTRADA: arquivo }, cwd: path.dirname(script), stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true,
    });
    cmd.on('error', () => {});
    return;
  }
  const fd = fs.openSync(arquivo, 'r');
  try {
    const filho = spawn('/bin/sh', [script], { cwd: path.dirname(script), env, stdio: [fd, 'ignore', 'ignore'], detached: true });
    filho.on('error', () => {});
    filho.unref();
  } finally {
    fs.closeSync(fd);
  }
}

// Entrega e não espera a resposta. Vai por arquivo, e não por pipe, porque a
// barra termina antes de o script ler. Nunca rejeita.
export async function repassarAoOrca(texto, { env, casa, dir, agoraMs }) {
  try {
    if (dir === null || !texto.includes('"rate_limits"')) return;
    const script = scriptDoOrca(env, casa);
    if (script === null) return;
    const pasta = path.join(dir, 'orca');
    const arquivo = path.join(pasta, `${env.ORCA_PANE_KEY.replace(/[^\w-]/g, '_').slice(-80)}.json`);
    if (enviadoHaPouco(arquivo, agoraMs)) return;
    fs.mkdirSync(pasta, { recursive: true });
    fs.writeFileSync(arquivo, texto, { mode: 0o600 });
    await soltar(script, arquivo, env);
    apagarVelhos(pasta, agoraMs);
  } catch {
    // o medidor do Orca espera o próximo envio; a barra sai igual
  }
}

const DIRETA = /^[A-Za-z]:\/[^\s"'&|;<>^%]*\/\.orca\/agent-hooks\/claude-statusline\.cmd$/;
const INVOLUCRO = 'if [ -z "${HOME-}" ]; then exit 0; else case "${OSTYPE-}" in msys*|cygwin*|win32*) if [ -f "${HOME-}/.orca/agent-hooks/claude-statusline.cmd" ]; then "${HOME-}/.orca/agent-hooks/claude-statusline.cmd"; else exit 0; fi ;; *) if [ -f "${HOME-}/.orca/agent-hooks/claude-statusline.sh" ]; then /bin/sh "${HOME-}/.orca/agent-hooks/claude-statusline.sh"; else exit 0; fi ;; esac; fi';
const DO_HADOUKEN = /hadouken.*[\\/]statusline\.m?js/i;

// A barra que o Orca grava, nas duas formas dele, letra por letra. Um comando em
// que a pessoa juntou outra coisa não é a do Orca: trocá-lo apagaria a parte dela.
// Se o Orca mudar a dele, vira conflito, e quem decide é a pessoa.
export function ehBarraDoOrca(atual) {
  if (atual === null || typeof atual !== 'object' || atual.type !== 'command' || typeof atual.command !== 'string' || Object.hasOwn(atual, 'args')) return false;
  const c = atual.command;
  return DIRETA.test(c) || c === INVOLUCRO;
}

// O Orca não recoloca a barra dele num lugar vazio (entende que a pessoa a
// tirou), então quem remove a do Hadouken devolve a que estava lá.
// Guarda `anterior` se for a dele; outra qualquer apaga a guardada antes, menos uma
// barra antiga do próprio Hadouken, que já tinha entrado no lugar da do Orca.
export function guardarBarraDoOrca(dir, anterior) {
  const arquivo = path.join(dir, ARQ_BARRA_ANTERIOR);
  if (!ehBarraDoOrca(anterior)) {
    if (DO_HADOUKEN.test(anterior?.command)) return;
    fs.rmSync(arquivo, { force: true });
    return;
  }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(arquivo, JSON.stringify({ v: 1, statusLine: anterior }), { mode: 0o600 });
}

export function barraDoOrcaGuardada(dir) {
  try {
    const { statusLine } = JSON.parse(fs.readFileSync(path.join(dir, ARQ_BARRA_ANTERIOR), 'utf8'));
    return ehBarraDoOrca(statusLine) ? statusLine : null;
  } catch {
    return null;
  }
}
