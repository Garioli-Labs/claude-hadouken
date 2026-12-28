import path from 'node:path';
import { gravarJsonAtomico, lerJson } from './estado.js';

// O idioma dos textos da barra (v1.0.0). A escolha é o item geral.idioma do
// config.json; 'sistema' segue o do computador. Perguntar ao Intl custa dezenas
// de milissegundos, demais para a barra: o início da sessão pergunta e grava
// em idioma.json, e a barra só lê.

const ARQ_IDIOMA = 'idioma.json';
const IDIOMAS = Object.freeze(['pt', 'en']);
const LIDO_MAX_BYTES = 1024;

const deLocale = (texto) => (typeof texto === 'string' && texto !== '' ? (/^pt\b|^pt_/i.test(texto) ? 'pt' : 'en') : null);

// LANG é só reserva: no Git Bash do Windows ela diz inglês com o sistema em português.
const doAmbiente = (env) => deLocale(env.LC_ALL || env.LC_MESSAGES || env.LANG) ?? 'en';

// Um Node sem ICU não tem o Intl.
export function detectarIdioma(env = process.env, intl = globalThis.Intl) {
  try {
    return deLocale(intl.DateTimeFormat().resolvedOptions().locale) ?? doAmbiente(env);
  } catch {
    return doAmbiente(env);
  }
}

const gravado = (dir) => {
  const r = lerJson(path.join(dir, ARQ_IDIOMA), LIDO_MAX_BYTES);
  return r.ok && IDIOMAS.includes(r.valor?.sistema) ? r.valor.sistema : null;
};

// No início da sessão, depois da saída do gancho; e pela barra, depois de
// escrita, só enquanto não houver nada guardado.
export const semIdiomaGuardado = (dir) => gravado(dir) === null;

export function guardarIdiomaDoSistema(dir, detectar = detectarIdioma) {
  const sistema = detectar();
  if (gravado(dir) !== sistema) gravarJsonAtomico(path.join(dir, ARQ_IDIOMA), { v: 1, sistema });
}

// escolha: o valor de geral.idioma. Sempre 'pt' ou 'en'.
export function idiomaEfetivo(dir, escolha, env = process.env) {
  if (IDIOMAS.includes(escolha)) return escolha;
  return (dir === null ? null : gravado(dir)) ?? doAmbiente(env);
}
