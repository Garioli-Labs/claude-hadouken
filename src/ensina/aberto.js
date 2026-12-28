import fs from 'node:fs';
import path from 'node:path';
import { gravarJsonAtomico, lerJson } from '../estado.js';
import { idValido } from '../base.js';
import { codigosPorTema } from '../praticas/catalogo.js';

// Quem está com o painel Hadouken Ensina aberto, e o que cada conversa já sabe
// disso (v1.0.0). Na pasta ensina/, dentro da pasta de dados:
//   j-<janela>.json  { v, em, pastas }                       escrito pela extensão
//   s-<sessão>.json  { v, em, avisada, transcript, cwd, desde } escrito pelos ganchos
// `desde` é o tamanho do registro quando a conversa soube do painel: a extensão
// só lê dali em diante.

const PASTA = 'ensina';
const LIDO_MAX_BYTES = 64 * 1024;
const VALE_MS = 3 * 60_000; // VS Code fechado à força não apaga o arquivo dele
const GUARDA_MS = 7 * 86_400_000;
const JANELA = /^[a-z0-9-]{1,60}$/;

const pastaDe = (dir) => path.join(dir, PASTA);
const arqJanela = (dir, janela) => path.join(pastaDe(dir), `j-${janela}.json`);
const arqSessao = (dir, sessao) => path.join(pastaDe(dir), `s-${sessao}.json`);

const normal = (p) => {
  const r = path.resolve(p);
  return process.platform === 'win32' ? r.toLowerCase() : r;
};

// `alvo` é a própria pasta ou está dentro dela; irmã de mesmo começo não conta.
export function dentroDe(pasta, alvo) {
  const rel = path.relative(normal(pasta), normal(alvo));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

const lerDaPasta = (dir, prefixo) => {
  let nomes;
  try { nomes = fs.readdirSync(pastaDe(dir)); } catch { return []; }
  return nomes.filter((n) => n.startsWith(prefixo) && n.endsWith('.json')).flatMap((n) => {
    const r = lerJson(path.join(pastaDe(dir), n), LIDO_MAX_BYTES);
    return r.ok && r.valor?.v === 1 && Number.isFinite(r.valor.em) ? [{ nome: n, ...r.valor }] : [];
  });
};

export function avisarAberto(dir, { janela, pastas, agoraMs }) {
  if (!JANELA.test(janela)) return;
  fs.mkdirSync(pastaDe(dir), { recursive: true });
  gravarJsonAtomico(arqJanela(dir, janela), { v: 1, em: agoraMs, pastas });
}

export function avisarFechado(dir, janela) {
  if (JANELA.test(janela)) fs.rmSync(arqJanela(dir, janela), { force: true });
}

const abertoPara = (dir, cwd, agoraMs) => lerDaPasta(dir, 'j-').some((j) => Math.abs(agoraMs - j.em) <= VALE_MS && Array.isArray(j.pastas) && j.pastas.some((p) => typeof p === 'string' && dentroDe(p, cwd)));

// As conversas que já souberam do painel e estão nas pastas desta janela.
export function conversasDe(dir, pastas) {
  return lerDaPasta(dir, 's-')
    .filter((s) => typeof s.transcript === 'string' && typeof s.cwd === 'string' && Number.isSafeInteger(s.desde) && pastas.some((p) => dentroDe(p, s.cwd)))
    .map((s) => ({ sessao: s.nome.slice(2, -5), transcript: s.transcript, cwd: s.cwd, desde: s.desde, em: s.em }));
}

export function limparVelhos(dir, agoraMs) {
  for (const x of [...lerDaPasta(dir, 'j-'), ...lerDaPasta(dir, 's-')]) {
    if (agoraMs - x.em > GUARDA_MS) fs.rmSync(path.join(pastaDe(dir), x.nome), { force: true });
  }
}

// A lista de códigos vai junto: num arquivo do plugin, fora da pasta do projeto,
// a leitura pediria permissão a cada sessão.
export const abriu = () => `O painel Hadouken Ensina está aberto ao lado do código. Enquanto estiver, cada prática que mudou o código rende uma linha, no lugar do card do fim da entrega:
Ensina: <código> | <arquivo:linha> | <por quê neste caso, em até duas frases, para quem está aprendendo>
Escreva a linha logo depois da mudança. Antes de encerrar a resposta, reveja todas as mudanças dela, da primeira à última, e escreva as linhas que faltaram. No máximo três por resposta: as que mais ensinam.
O painel mostra o nome, a fonte e o trecho mudado. Vale também para a mudança que o usuário pediu; a que não tem prática a ensinar segue sem linha. Códigos:
${codigosPorTema()}`;
export const FECHOU = 'O painel Hadouken Ensina foi fechado: a linha "Ensina:" para, e o card do fim da entrega volta.';

const tamanho = (arquivo) => {
  try { return fs.statSync(arquivo).size; } catch { return 0; }
};

// A conversa do gancho, ou null quando o aviso não é para ela. O entrypoint sdk-*
// são conversas sem pessoa olhando.
function conversaDoGancho({ session_id: sessao, transcript_path: transcript, cwd }, env) {
  const inteira = idValido(sessao) && typeof transcript === 'string' && typeof cwd === 'string';
  return inteira && !String(env.CLAUDE_CODE_ENTRYPOINT ?? '').startsWith('sdk') ? { sessao, transcript, cwd } : null;
}

function sessaoGuardada(dir, sessao) {
  const lido = lerJson(arqSessao(dir, sessao), LIDO_MAX_BYTES);
  return lido.ok && lido.valor?.v === 1 ? lido.valor : null;
}

// O que dizer ao Claude neste pedido, ou null. `semMemoria`: a conversa começou
// agora ou foi resumida, e pode não ter mais o aviso.
export function avisoAoClaude({ dir, entrada, agoraMs, semMemoria = false, env = process.env }) {
  const conversa = fs.existsSync(pastaDe(dir)) ? conversaDoGancho(entrada, env) : null;
  if (conversa === null) return null;
  const { sessao, transcript, cwd } = conversa;
  const antes = sessaoGuardada(dir, sessao);
  const sabia = antes?.avisada === true && !semMemoria;
  const aberto = abertoPara(dir, cwd, agoraMs);
  if (aberto === sabia) return null;
  if (!aberto && antes === null) return null;
  const desde = antes?.transcript === transcript && Number.isSafeInteger(antes.desde) ? antes.desde : tamanho(transcript);
  gravarJsonAtomico(arqSessao(dir, sessao), { v: 1, em: agoraMs, avisada: aberto, transcript, cwd, desde });
  return aberto ? abriu() : FECHOU;
}
