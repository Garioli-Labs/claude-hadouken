import fs from 'node:fs';
import path from 'node:path';
import { gravarJsonAtomico, lerJson } from '../estado.js';
import { idValido } from '../base.js';
import { codigosPorTema } from '../praticas/catalogo.js';

// Quem está com o painel Hadouken Ensina aberto, e o que cada conversa já sabe
// disso (v1.0.0). Na pasta ensina/, dentro da pasta de dados:
//   janelas/<janela>.json  { v, em, pastas }           escrito pela extensão
//   s-<sessão>.json  { v, em, avisada, transcript, cwd, desde, desdeEm }  escrito
//                                                      pelos ganchos
// `desde` é o tamanho do registro quando a conversa soube do painel, e `desdeEm`,
// a hora: a extensão só lê dali em diante. As janelas ficam à parte porque se
// renovam sempre: assim a data da pasta das conversas só muda com conversa nova.

const PASTA = 'ensina';
const LIDO_MAX_BYTES = 64 * 1024;
const VALE_MS = 3 * 60_000; // VS Code fechado à força não apaga o arquivo dele
const GUARDA_MS = 7 * 86_400_000;
const JANELA = /^[a-z0-9-]{1,60}$/;

const pastaDe = (dir) => path.join(dir, PASTA);
const pastaDasJanelas = (dir) => path.join(pastaDe(dir), 'janelas');
const arqJanela = (dir, janela) => path.join(pastaDasJanelas(dir), `${janela}.json`);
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

const lerDaPasta = (pasta, prefixo) => {
  let nomes;
  try { nomes = fs.readdirSync(pasta); } catch { return []; }
  return nomes.filter((n) => n.startsWith(prefixo) && n.endsWith('.json')).flatMap((n) => {
    const r = lerJson(path.join(pasta, n), LIDO_MAX_BYTES);
    return r.ok && r.valor?.v === 1 && Number.isFinite(r.valor.em) ? [{ ...r.valor, nome: n, arquivo: path.join(pasta, n) }] : [];
  });
};

export function avisarAberto(dir, { janela, pastas, agoraMs }) {
  if (!JANELA.test(janela)) return;
  fs.mkdirSync(pastaDasJanelas(dir), { recursive: true });
  gravarJsonAtomico(arqJanela(dir, janela), { v: 1, em: agoraMs, pastas });
}

export function avisarFechado(dir, janela) {
  if (JANELA.test(janela)) fs.rmSync(arqJanela(dir, janela), { force: true });
}

const abertosPara = (dir, cwd, agoraMs) => lerDaPasta(pastaDasJanelas(dir), '').filter((j) => Math.abs(agoraMs - j.em) <= VALE_MS && Array.isArray(j.pastas) && j.pastas.some((p) => typeof p === 'string' && dentroDe(p, cwd)));
const abertoPara = (dir, cwd, agoraMs) => abertosPara(dir, cwd, agoraMs).length > 0;

// As pastas dos painéis abertos que contêm `alvo`: o Zed pode abrir um arquivo
// solto, ou uma subpasta, de um projeto que o painel mostra inteiro.
export const pastasAbertas = (dir, alvo, agoraMs) => [...new Set(abertosPara(dir, alvo, agoraMs).flatMap((j) => j.pastas.filter((p) => typeof p === 'string' && dentroDe(p, alvo))))];

// Relida só quando a pasta muda: o painel pergunta a cada 2 s, e nela ficam as
// conversas da semana inteira. Mudança de agora mesmo não conta como lida: outra
// no mesmo instante teria a mesma data.
const ASSENTA_MS = 3_000;
let lidas = { pasta: null, mudou: 0, conversas: [] };
function conversasGuardadas(dir) {
  const pasta = pastaDe(dir);
  let mudou;
  try { mudou = fs.statSync(pasta).mtimeMs; } catch { return []; }
  if (lidas.pasta !== pasta || lidas.mudou !== mudou || Math.abs(Date.now() - mudou) < ASSENTA_MS) lidas = { pasta, mudou, conversas: lerDaPasta(pasta, 's-') };
  return lidas.conversas;
}

// As conversas que já souberam do painel e estão nas pastas desta janela.
export function conversasDe(dir, pastas) {
  return conversasGuardadas(dir)
    .filter((s) => typeof s.transcript === 'string' && typeof s.cwd === 'string' && Number.isSafeInteger(s.desde) && pastas.some((p) => dentroDe(p, s.cwd)))
    .map((s) => ({ sessao: s.nome.slice(2, -5), transcript: s.transcript, cwd: s.cwd, desde: s.desde, desdeEm: s.desdeEm ?? 0 }));
}

export function limparVelhos(dir, agoraMs) {
  for (const x of [...lerDaPasta(pastaDasJanelas(dir), ''), ...lerDaPasta(pastaDe(dir), 's-')]) {
    if (agoraMs - x.em > GUARDA_MS) fs.rmSync(x.arquivo, { force: true });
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

// O que dizer ao Claude neste pedido, ou null. `semMemoria`: a conversa foi
// apagada ou resumida, e pode não ter mais o aviso.
export function avisoAoClaude({ dir, entrada, agoraMs, semMemoria = false, env = process.env }) {
  const conversa = fs.existsSync(pastaDe(dir)) ? conversaDoGancho(entrada, env) : null;
  if (conversa === null) return null;
  const { sessao, transcript } = conversa;
  const antes = sessaoGuardada(dir, sessao);
  // A pasta da primeira vez: um `cd` no meio da conversa não é o painel fechando.
  const cwd = antes?.cwd ?? conversa.cwd;
  const sabia = antes?.avisada === true && !semMemoria;
  const aberto = abertoPara(dir, cwd, agoraMs);
  if (aberto === sabia) return null;
  if (!aberto && antes === null) return null;
  const comeco = antes?.transcript === transcript && Number.isSafeInteger(antes.desde) ? { desde: antes.desde, desdeEm: antes.desdeEm } : { desde: tamanho(transcript), desdeEm: agoraMs };
  gravarJsonAtomico(arqSessao(dir, sessao), { v: 1, em: agoraMs, avisada: aberto, transcript, cwd, ...comeco });
  return aberto ? abriu() : FECHOU;
}
