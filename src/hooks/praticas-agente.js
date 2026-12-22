import { emitirContexto, rodarHook } from './comum.js';
import { dirDados } from '../base.js';

// Hook SubagentStart (v0.9.0): quem altera ou revisa código herda as práticas
// em versão curta. O agente não recebe o que o SessionStart pôs na conversa.
rodarHook(async (entrada) => {
  if (entrada?.hook_event_name !== 'SubagentStart') return;
  const { agenteHerda, indiceDoAgente } = await import('../praticas/indice.js');
  if (!agenteHerda(entrada.agent_type)) return;
  const { configQualidade } = await import('../config/ler.js');
  if (configQualidade(dirDados(), entrada.cwd).praticas) emitirContexto('SubagentStart', indiceDoAgente());
}, undefined, undefined, undefined, { prazoMs: 4_000 });
