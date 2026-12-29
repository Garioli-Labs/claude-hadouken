import os from 'node:os';
import { dirDados, lerStdin } from './base.js';
import { sessaoAtiva, renovarSessao } from './ativas.js';

// Script da statusline: o Claude Code o executa a cada atualização da barra,
// com o JSON da sessão no stdin. Imprime até duas linhas (ou nada) e sai sempre com
// código 0, sem stack trace.
//
// Toda sessão aberta roda este script, registrada ou não (spec 8.2), então o
// caminho até o gate carrega o mínimo: base.js e ativas.js. O resto mora em
// barra-da-sessao.js e vem depois do gate, já unido num arquivo só
// (pronto/barra.js, de scripts/unir-barra.mjs): abrir 34 módulos a cada
// atualização era a maior parte do tempo da barra no Windows.

// Se o Claude Code fechar o pipe antes da escrita, o EPIPE vira evento de
// erro no stdout; sem ouvinte ele derrubaria o processo com código 1.
process.stdout.on('error', () => {});

// O Claude Code fecha o stdin depois do JSON; o prazo é só a rede de segurança
// se um dia não fechar. Fica abaixo do debounce de 300 ms da barra, senão
// cada execução seria cancelada pela seguinte e a barra congelaria. Os hooks
// seguem com o padrão de 1 s de lerStdin.
const PRAZO_STDIN_MS = 250;

async function principal() {
  const texto = await lerStdin(PRAZO_STDIN_MS);
  let entrada = {};
  try {
    const v = JSON.parse(texto);
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) entrada = v;
  } catch { /* entrada inválida: segue com {} */ }
  const agoraMs = Date.now();
  // Antes do gate: o medidor do Orca vale para toda sessão, registrada ou não.
  if (process.env.ORCA_PANE_KEY) {
    await (await import('./repasse-orca.js')).repassarAoOrca(texto, { env: process.env, casa: os.homedir(), dir: dirDados(), agoraMs });
  }
  // Spec 8.2: sessão que não passou pelo SessionStart do plugin (aberta antes
  // da instalação, ou sem session_id válido) fica como estava: nada impresso,
  // nada gravado.
  if (!sessaoAtiva(entrada.session_id, agoraMs)) return;
  // Só depois do gate: sessão vencida ou desconhecida nunca é revivida. Grava
  // no máximo uma vez por hora (RENOVAR_APOS_MS), não a cada redesenho.
  renovarSessao(entrada.session_id, agoraMs);
  await (await import('../pronto/barra.js')).desenharBarra(entrada, agoraMs);
}

// v0.5.5 §6.F: prazo interno. A statusLine não tem timeout no hooks.json;
// 4 s é o mesmo dos hooks de 5 s. Chegou nele, sai com 0 e sem mais nada.
setTimeout(() => process.exit(0), 4000).unref();
principal().catch(() => {}).finally(() => { process.exitCode = 0; });
