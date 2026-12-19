import { rodarHook, falharAberto, dentroDeSubagente } from './comum.js';
import { dirDados, idValido } from '../base.js';
import { sessaoAtiva } from '../ativas.js';

// Hook PreCompact (spec v0.8.0 §6, fatia 7): pede que o resumo preserve os
// pedidos e as respostas do usuário. O stdout deste evento, em texto puro,
// entra como instrução do resumo. Nunca bloqueia a compactação. Com instrução
// própria do usuário (/compact <texto>), cala: vale a dele.

rodarHook(async (entrada) => {
  if (entrada === null || dentroDeSubagente(entrada)) return;
  if (!idValido(entrada.session_id)) return;
  if (typeof entrada.custom_instructions === 'string' && entrada.custom_instructions.trim() !== '') return;
  const dir = dirDados();
  if (dir === null) return;
  const agoraMs = Date.now();
  if (!sessaoAtiva(entrada.session_id, agoraMs)) return;
  await falharAberto(dir, 'PreCompact', agoraMs, async () => {
    if (!(await import('../config/ler.js')).devolverPedidos(dir)) return;
    process.stdout.write((await import('../saude/pedidos.js')).INSTRUCAO_RESUMO);
  });
});
