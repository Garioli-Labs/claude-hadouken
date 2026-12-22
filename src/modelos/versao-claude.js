import { ehObjeto } from '../base.js';
import { lerFim } from '../roteamento/trecho.js';

// A versão do Claude Code em uso. A entrada do gancho não a traz, mas cada
// linha do registro da conversa tem `version`: vale a mais recente.
const FIM_BYTES = 256 * 1024;

export async function versaoDoClaude(entrada, env) {
  const direta = entrada.version ?? env.CLAUDE_CODE_VERSION;
  if (typeof direta === 'string') return direta;
  try {
    const linhas = await lerFim(entrada.transcript_path, FIM_BYTES) ?? [];
    for (const l of linhas.reverse()) {
      let o = null;
      try { o = JSON.parse(l); } catch { continue; }
      if (ehObjeto(o) && typeof o.version === 'string') return o.version;
    }
  } catch { /* sem registro, sem versão */ }
  return null;
}
