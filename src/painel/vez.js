import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Uma instalação da extensão por vez (v1.0.1). O início da sessão dispara uma em
// segundo plano; outra, pedida logo depois, trocava o .vsix que o VS Code ainda
// lia e falhava com 'escrita'. A trava guarda o pid do dono: a de um processo
// que morreu, ou velha demais, não segura ninguém.

export const ARQ_VEZ = 'instalando.lock';
const VELHA_MS = 10 * 60_000;
// O arquivo nasce vazio e ganha o pid em seguida.
const NASCENDO_MS = 10_000;
const ESPERA_MAX_MS = 150_000;
const PASSO_MS = 250;

function processoVivo(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e?.code !== 'ESRCH';
  }
}

function abandonada(arquivo) {
  try {
    const idade = Date.now() - fs.lstatSync(arquivo).mtimeMs;
    if (idade > VELHA_MS) return true;
    const pid = Number(fs.readFileSync(arquivo, 'utf8'));
    return Number.isInteger(pid) && pid > 0 ? !processoVivo(pid) : idade > NASCENDO_MS;
  } catch {
    return false;
  }
}

// Renomeia antes de apagar: de dois que acham a trava abandonada, só um consegue.
function descartar(arquivo) {
  const velha = `${arquivo}.${crypto.randomBytes(6).toString('hex')}.velha`;
  try {
    fs.renameSync(arquivo, velha);
    fs.unlinkSync(velha);
  } catch { /* outro descartou */ }
}

const soltarDe = (arquivo) => () => {
  try {
    if (fs.readFileSync(arquivo, 'utf8') === String(process.pid)) fs.unlinkSync(arquivo);
  } catch { /* a próxima instalação descarta a trava deste pid */ }
};

// 'ocupada' quando outro a tem; sem conseguir criar por outro motivo, segue sem
// trava: a gravação seguinte diz o que há de errado com a pasta.
function pegar(arquivo) {
  // À parte: com um arquivo no lugar da pasta, o mkdir também diz EEXIST.
  try { fs.mkdirSync(path.dirname(arquivo), { recursive: true }); } catch { return () => {}; }
  try {
    fs.writeFileSync(arquivo, String(process.pid), { flag: 'wx' });
    return soltarDe(arquivo);
  } catch (e) {
    return e?.code === 'EEXIST' ? 'ocupada' : () => {};
  }
}

// { soltar, esperou } ou null, quando a outra instalação não acabou no prazo.
export async function esperarVez(pasta, { maxMs = ESPERA_MAX_MS, passoMs = PASSO_MS } = {}) {
  const arquivo = path.join(pasta, ARQ_VEZ);
  const fim = Date.now() + maxMs;
  let esperou = false;
  for (;;) {
    const soltar = pegar(arquivo);
    if (soltar !== 'ocupada') return { soltar, esperou };
    if (abandonada(arquivo)) descartar(arquivo);
    else {
      if (Date.now() >= fim) return null;
      esperou = true;
      await new Promise((r) => { setTimeout(r, passoMs); });
    }
  }
}
