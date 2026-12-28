import { dentroDeSubagente, emitirContexto, rodarHook, tentar, textoCheio } from './comum.js';
import { dirDados } from '../base.js';

// Hook SessionStart com o índice de práticas (v0.9.0). Entrada própria, e não
// uma linha do session-start.js: cada gancho tem o próprio teto de 10.000
// caracteres, e lá os pedidos devolvidos após um resumo já usam quase todo.
// Nas outras origens (retomar, bifurcar) o índice pode já estar na conversa.
const SEM_HISTORICO = ['startup', 'clear', 'compact'];

async function indice(entrada, { praticas, cards }) {
  if (!praticas) return null;
  if (!SEM_HISTORICO.includes(entrada.source)) {
    const { indiceNaConversa } = await import('../praticas/registro.js');
    if (indiceNaConversa(entrada.transcript_path)) return null;
  }
  return (await import('../praticas/indice.js')).indicePrincipal(cards);
}

rodarHook(async (entrada) => {
  if (entrada?.hook_event_name !== 'SessionStart' || dentroDeSubagente(entrada)) return;
  const dir = dirDados();
  const { configQualidade } = await import('../config/ler.js');
  const config = configQualidade(dir, entrada.cwd);
  // v1.0.0: conversa que começa, volta ou é resumida enquanto o painel Hadouken Ensina está aberto.
  const ensina = await tentar(async () => (dir === null || config.cards === 'desligado' ? null
    : (await import('../ensina/aberto.js')).avisoAoClaude({ dir, entrada, agoraMs: Date.now(), semMemoria: entrada.source === 'compact' || entrada.source === 'clear' })));
  const partes = [await indice(entrada, config), ensina].filter(textoCheio);
  if (partes.length > 0) emitirContexto('SessionStart', partes.join('\n'));
}, undefined, undefined, undefined, { prazoMs: 4_000 });
