import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// v0.9.4: o que já foi avisado ao Claude em cada conversa, para sair uma vez só.
// Cada aviso dado é um arquivo vazio na pasta: criar com 'wx' falha se já
// existir, então quatro lançamentos ao mesmo tempo dão um aviso, sem trava. O
// nome é um hash; nada do trabalho fica gravado. Nunca lança: se não der para
// gravar, fica calado, para não repetir.
export const PASTA_AVISADO = 'avisado';
const GUARDAR_MS = 8 * 86_400_000;

function apagarSeVelho(arq, agoraMs, validadeMs) {
  try {
    if (agoraMs - fs.statSync(arq).mtimeMs < validadeMs) return false;
    fs.rmSync(arq, { force: true });
    return true;
  } catch {
    return false;
  }
}

function limpar(pasta, agoraMs) {
  for (const nome of fs.readdirSync(pasta)) if (/^[0-9a-f]{32}$/.test(nome)) apagarSeVelho(path.join(pasta, nome), agoraMs, GUARDAR_MS);
}

// `true` só para quem chega primeiro dentro da validade. A hora do arquivo é a do
// aviso dado: uma tentativa calada não estende a validade.
export function primeiraVez({ dir, chave, agoraMs, validadeMs = GUARDAR_MS }) {
  try {
    const pasta = path.join(dir, PASTA_AVISADO);
    fs.mkdirSync(pasta, { recursive: true });
    const arq = path.join(pasta, crypto.createHash('sha256').update(chave).digest('hex').slice(0, 32));
    apagarSeVelho(arq, agoraMs, validadeMs);
    fs.closeSync(fs.openSync(arq, 'wx'));
    fs.utimesSync(arq, agoraMs / 1000, agoraMs / 1000);
    limpar(pasta, agoraMs);
    return true;
  } catch {
    return false;
  }
}
