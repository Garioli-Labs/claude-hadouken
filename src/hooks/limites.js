import { rodarHook, emitirJson, falharAberto, digitado, entrypointSdk } from './comum.js';
import { dirDados } from '../base.js';

// Hook UserPromptExpansion de /hadouken:limites (spec v0.5.3 VS Code §2.2; só
// números desde a v0.7.0, R-C4).
// Sempre bloqueia a expansão (decision:block), como /hadouken:liberar: o
// corpo da skill não chega ao Claude e o modelo não é chamado. Mesmo portão
// (comum.js): recusa -p e SDK, e qualquer origem que não seja o comando
// digitado, antes de ler ou gravar qualquer coisa. O argumento nunca volta
// no texto: só a gramática de lerPedidoLimites decide, e a resposta sai de
// config/mensagens.js. Gramática, gravação e texto moram em
// config/comando.js, o mesmo caminho do /hadouken:config. Qualquer exceção
// vira evento 'erro' (falharAberto) e a resposta "nada mudado".

const COMANDO = 'hadouken:limites';
// O mesmo texto de NAO_GRAVADO (config/mensagens.js), para quando o import
// dele falha.
const NAO_GRAVADO_RESERVA = 'hadouken: nada mudado. A configuração não pôde ser gravada.';

async function decidir(entrada, dir, agoraMs, msg) {
  if (entrypointSdk()) return msg.RECUSADO_ENTRYPOINT();
  if (!digitado(entrada)) return msg.RECUSADO_ORIGEM();
  const { executarPedidoConfig } = await import('../config/comando.js');
  return executarPedidoConfig({
    dir, comando: 'limites', args: typeof entrada.command_args === 'string' ? entrada.command_args : '', agoraMs, superficie: 'terminal',
  });
}

rodarHook(async (entrada) => {
  if (entrada === null || entrada.command_name !== COMANDO) return;
  const dir = dirDados();
  const agoraMs = Date.now();
  let reason = NAO_GRAVADO_RESERVA;
  await falharAberto(dir, 'limites', agoraMs, async () => {
    const msg = await import('../config/mensagens.js');
    reason = msg.NAO_GRAVADO();
    if (dir === null) return;
    reason = await decidir(entrada, dir, agoraMs, msg);
  });
  emitirJson({ decision: 'block', reason });
}, undefined, undefined, 'limites');
