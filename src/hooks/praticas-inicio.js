import { dentroDeSubagente, emitirContexto, rodarHook } from './comum.js';
import { dirDados } from '../base.js';

// Hook SessionStart com o índice de práticas (v0.9.0). Entrada própria, e não
// uma linha do session-start.js: cada gancho tem o próprio teto de 10.000
// caracteres, e lá os pedidos devolvidos após um resumo já usam quase todo.
// Nas outras origens (retomar, bifurcar) o índice pode já estar na conversa.
const SEM_HISTORICO = ['startup', 'clear', 'compact'];

rodarHook(async (entrada) => {
  if (entrada?.hook_event_name !== 'SessionStart' || dentroDeSubagente(entrada)) return;
  const { configQualidade } = await import('../config/ler.js');
  const { praticas, cards } = configQualidade(dirDados(), entrada.cwd);
  if (!praticas) return;
  if (!SEM_HISTORICO.includes(entrada.source)) {
    const { indiceNaConversa } = await import('../praticas/registro.js');
    if (indiceNaConversa(entrada.transcript_path)) return;
  }
  const { indicePrincipal } = await import('../praticas/indice.js');
  emitirContexto('SessionStart', indicePrincipal(cards));
}, undefined, undefined, undefined, { prazoMs: 4_000 });
