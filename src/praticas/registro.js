import fs from 'node:fs';
import { MARCA_NO_REGISTRO } from './indice.js';

// Ao retomar uma conversa, o índice já está nela se o gancho o escreveu antes.
// Lê em blocos, com sobreposição, para não carregar um registro grande inteiro.
const BLOCO = 4 * 1024 * 1024;
const LEITURA_MAX = 256 * 1024 * 1024;

export function indiceNaConversa(caminho, marca = MARCA_NO_REGISTRO, bloco = BLOCO) {
  if (typeof caminho !== 'string' || caminho.length === 0) return false;
  const alvo = Buffer.from(marca, 'utf8');
  let fd = null;
  try {
    fd = fs.openSync(caminho, 'r');
    const buf = Buffer.alloc(bloco + alvo.length);
    let sobra = 0;
    for (let pos = 0; pos < LEITURA_MAX;) {
      const lidos = fs.readSync(fd, buf, sobra, bloco, pos);
      if (lidos === 0) return false;
      const total = sobra + lidos;
      if (buf.subarray(0, total).includes(alvo)) return true;
      pos += lidos;
      sobra = Math.min(alvo.length - 1, total);
      buf.copy(buf, 0, total - sobra, total);
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
}
