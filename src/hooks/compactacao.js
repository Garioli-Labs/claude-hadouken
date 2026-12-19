import { rodarHook, falharAberto, dentroDeSubagente } from './comum.js';
import { dirDados, idValido } from '../base.js';
import { sessaoAtiva } from '../ativas.js';

// Hook PostCompact (spec v0.8.0 §6, fatia 2): conta a compactação da
// conversa principal em contexto-sessoes/<id>.json. Não imprime nada (o
// Claude Code descarta o systemMessage deste evento); quem avisa é o
// SessionStart ou o prompt seguinte (saude/contexto.js). O compact_summary
// nunca é lido nem gravado.

rodarHook(async (entrada) => {
  if (entrada === null || dentroDeSubagente(entrada)) return;
  const sessionId = entrada.session_id;
  if (!idValido(sessionId)) return;
  const dir = dirDados();
  if (dir === null) return;
  const agoraMs = Date.now();
  if (!sessaoAtiva(sessionId, agoraMs)) return;
  await falharAberto(dir, 'PostCompact', agoraMs, async () => {
    (await import('../saude/contexto.js')).registrarCompactacao(dir, sessionId, entrada.trigger, agoraMs);
  });
});
