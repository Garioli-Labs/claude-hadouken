import { rodarHook, emitirJson, falharAberto, digitado, entrypointSdk } from './comum.js';
import { dirDados } from '../base.js';

// Hook UserPromptExpansion de /hadouken:config (spec v0.7.0 §3.2, R-C1 a R-C6).
// Molde de limites.js: sempre bloqueia a expansão (decision:block), o corpo da
// skill não chega ao Claude e o modelo não é chamado. Mesmo portão (comum.js):
// recusa -p e SDK, e qualquer origem que não seja o comando digitado, antes de
// ler ou gravar qualquer coisa. O argumento nunca volta no texto: só a
// gramática de lerPedidoConfig decide, e a resposta sai de config/mensagens.js.
// Qualquer exceção vira evento 'erro' (falharAberto) e a resposta "nada
// mudado".

const COMANDO = 'hadouken:config';
// O mesmo texto de NAO_GRAVADO (config/mensagens.js), para quando o import
// dele falha.
const NAO_GRAVADO_RESERVA = 'hadouken: nada mudado. A configuração não pôde ser gravada.';

async function decidir(entrada, dir, agoraMs, msg) {
  if (entrypointSdk()) return msg.CONFIG_RECUSADO_ENTRYPOINT;
  if (!digitado(entrada)) return msg.CONFIG_RECUSADO_ORIGEM;
  // Passou pelos dois portões: é a pessoa digitando o comando. Qualquer ação do
  // /hadouken:config (também argumento inválido ou recusa do núcleo) antepõe o
  // aviso de config afrouxada pendente à resposta e o consome (decisão do
  // mantenedor, 18/12). A linha é lida antes de executar, então um afrouxamento
  // feito agora não entra nela. Falha ao ler ou ao consumir não muda a resposta.
  let linha = null;
  try {
    linha = (await import('../config/afrouxada.js')).avisoAfrouxadas(dir);
  } catch { /* sem linha */ }
  const { executarPedidoConfig } = await import('../config/comando.js');
  const resposta = await executarPedidoConfig({
    dir, comando: 'config', args: typeof entrada.command_args === 'string' ? entrada.command_args : '', agoraMs, superficie: 'terminal',
  });
  try {
    (await import('../config/afrouxada.js')).marcarAfrouxadasVistas(dir);
  } catch { /* o aviso fica para a próxima */ }
  return typeof linha === 'string' ? `${linha}\n${resposta}` : resposta;
}

rodarHook(async (entrada) => {
  if (entrada === null || entrada.command_name !== COMANDO) return;
  const dir = dirDados();
  const agoraMs = Date.now();
  let reason = NAO_GRAVADO_RESERVA;
  await falharAberto(dir, 'config', agoraMs, async () => {
    const msg = await import('../config/mensagens.js');
    reason = msg.NAO_GRAVADO;
    if (dir === null) return;
    reason = await decidir(entrada, dir, agoraMs, msg);
  });
  emitirJson({ decision: 'block', reason });
}, undefined, undefined, 'config');
