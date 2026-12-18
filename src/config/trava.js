import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gravarJsonAtomico, lerJson } from '../estado.js';

// A trava, a versão e o backup do config.json (spec v0.7.0 §4.1, Fatia 3).
// Mora fora de gravar.js porque roteamento/config.js (gravarSubida) precisa
// dela e gravar.js importa ler.js → tabela.js → roteamento/config.js: o ciclo
// quebrava com "Cannot access 'PADRAO_ROTEAMENTO' before initialization".
// Só imports de node:* e estado.js: janela.js, que a barra carrega a cada
// render, importa este arquivo e não pode puxar a guarda e o aperto junto.
//
// Quem grava itens de ITENS (gravarOps, em gravar.js) pega a trava, confere a
// versão e gira o backup. Agentes, janela e subida gravam por
// gravarConfigTravado: trava e versão, sem backup e sem token de desfazer.
// Nunca lançam.

// Mesmo nome e teto de guarda/config.js, repetidos pelo motivo acima.
export const ARQ_CONFIG = 'config.json';
export const CONFIG_MAX_BYTES = 64 * 1024;
const BACKUPS = 3;
const BACKUP = /^config\.json\.bak-\d{8}T\d{9}$/;
const ehObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// A versão do config.json: 'ausente', 'ilegivel' ou o sha256 dos bytes (16
// hex). A mesma regra de lerConfiguracao(dir).versao (config/ler.js).
export function versaoConfig(dir) {
  try {
    if (typeof dir !== 'string') return 'ausente';
    const arquivo = path.join(dir, ARQ_CONFIG);
    const lido = lerJson(arquivo, CONFIG_MAX_BYTES);
    if (!lido.ok) {
      let existe = true;
      try { fs.lstatSync(arquivo); } catch (e) { existe = !(e?.code === 'ENOENT' || e?.code === 'ENOTDIR'); }
      return existe ? 'ilegivel' : 'ausente';
    }
    return crypto.createHash('sha256').update(fs.readFileSync(arquivo)).digest('hex').slice(0, 16);
  } catch {
    return 'ilegivel';
  }
}

// Um gravador por vez (a janela, o /hadouken:limites e o desfazer): sem a
// trava, dois liam a mesma versão e o segundo apagava o primeiro (revisão do
// branch, achado 18). Arquivo criado com 'wx'; vencido em 10 s.
const ARQ_TRAVA_CONFIG = 'config.json.lock';
const TRAVA_CONFIG_VENCIDA_MS = 10_000;
export function pegarTravaConfig(dir, agoraMs) {
  const arquivo = path.join(dir, ARQ_TRAVA_CONFIG);
  let criouPasta = false;
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    try {
      fs.closeSync(fs.openSync(arquivo, 'wx'));
      return () => fs.rmSync(arquivo, { force: true });
    } catch (e) {
      if (!criouPasta && (e?.code === 'ENOENT' || e?.code === 'ENOTDIR')) {
        // Pasta de dados ainda não existe (primeira gravação): cria e tenta de novo, uma vez.
        criouPasta = true;
        try {
          fs.mkdirSync(dir, { recursive: true });
          fs.closeSync(fs.openSync(arquivo, 'wx'));
          return () => fs.rmSync(arquivo, { force: true });
        } catch { return null; }
      }
      if (e?.code !== 'EEXIST' || tentativa > 0) return null;
      try {
        const info = fs.lstatSync(arquivo);
        if (!info.isFile() || Math.abs(agoraMs - info.mtimeMs) <= TRAVA_CONFIG_VENCIDA_MS) return null;
        fs.rmSync(arquivo, { force: true });
      } catch {
        return null;
      }
    }
  }
  return null;
}

const carimbo = (ms) => new Date(ms).toISOString().replace(/[-:.Z]/g, '');

// Copia o config.json para config.json.bak-<carimbo> e deixa os 3 mais novos.
// Só gravarOps chama.
export function guardarBackupConfig(dir, agoraMs) {
  const arquivo = path.join(dir, ARQ_CONFIG);
  for (let i = 0; i < 1000; i++) {
    try {
      fs.copyFileSync(arquivo, path.join(dir, `${ARQ_CONFIG}.bak-${carimbo(agoraMs + i)}`), fs.constants.COPYFILE_EXCL);
      break;
    } catch (e) {
      if (e?.code !== 'EEXIST') throw e;
    }
  }
  const nomes = fs.readdirSync(dir).filter((n) => BACKUP.test(n) && fs.lstatSync(path.join(dir, n)).isFile()).sort();
  for (const n of nomes.slice(0, -BACKUPS)) fs.rmSync(path.join(dir, n), { force: true });
}

// O config.json atual: { json: {}, existe: false } se ausente; { motivo }
// se existe e não abre ('ilegivel') ou não é objeto ('formato').
function lerAtual(dir) {
  const arquivo = path.join(dir, ARQ_CONFIG);
  const lido = lerJson(arquivo, CONFIG_MAX_BYTES);
  if (lido.ok) return ehObjeto(lido.valor) ? { json: lido.valor, existe: true } : { motivo: 'formato' };
  if (lido.motivo === 'ausente' && !fs.existsSync(arquivo)) return { json: {}, existe: false };
  return { motivo: 'ilegivel' };
}

// Troca o config.json por transformar(config), com a trava de config.json.lock
// e, se `versao` vem, conferindo que o arquivo ainda é o que o chamador leu.
// transformar devolve o objeto novo; null = sem efeito (nada gravado, sem
// arquivo criado); um texto = recusa com esse motivo (ex.: 'formato'). Lançar
// vira 'erro'. Arquivo que existe mas não abre nunca é sobrescrito. Sem giro
// de backup.
export function gravarConfigTravado(dir, opcoes, transformar) {
  try {
    if (typeof dir !== 'string' || dir === '' || !ehObjeto(opcoes) || !Number.isFinite(opcoes.agoraMs) || typeof transformar !== 'function') {
      return { ok: false, motivo: 'erro' };
    }
    const soltar = pegarTravaConfig(dir, opcoes.agoraMs);
    if (soltar === null) return { ok: false, motivo: 'mudou' };
    try {
      const atual = lerAtual(dir);
      if (atual.motivo !== undefined) return { ok: false, motivo: atual.motivo };
      if (typeof opcoes.versao === 'string' && opcoes.versao !== versaoConfig(dir)) return { ok: false, motivo: 'mudou' };
      const novo = transformar(JSON.parse(JSON.stringify(atual.json)));
      if (novo === null) return { ok: true, versao: versaoConfig(dir), semEfeito: true };
      if (typeof novo === 'string') return { ok: false, motivo: novo };
      if (!ehObjeto(novo)) return { ok: false, motivo: 'erro' };
      if (!gravarJsonAtomico(path.join(dir, ARQ_CONFIG), novo).ok) return { ok: false, motivo: 'erro' };
      return { ok: true, versao: versaoConfig(dir) };
    } finally {
      soltar();
    }
  } catch {
    return { ok: false, motivo: 'erro' };
  }
}
