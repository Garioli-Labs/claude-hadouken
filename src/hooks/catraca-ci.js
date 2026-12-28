import { rodarHook, emitirJson, falharAberto, digitado, entrypointSdk } from './comum.js';
import { dirDados } from '../base.js';
import { textos } from '../idioma-textos.js';

// Hook UserPromptExpansion de /hadouken:catraca-ci (v0.9.0). Como /hadouken:saude:
// sempre bloqueia a expansão, o texto vai só ao usuário, e só vale digitado.
const COMANDO = 'hadouken:catraca-ci';
const T = textos('saude');
const recusado = () => T('hadouken: nada mudado. /hadouken:catraca-ci só vale digitado por você numa sessão normal.');
const erro = () => T('hadouken: não deu para gravar a catraca neste projeto.');

rodarHook(async (entrada) => {
  if (entrada === null || entrada.command_name !== COMANDO) return;
  let reason = erro();
  await falharAberto(dirDados(), 'catraca-ci', Date.now(), async () => {
    if (entrypointSdk() || !digitado(entrada)) reason = recusado();
    else reason = (await import('../catraca/instalar-ci.js')).instalarCi(entrada.cwd);
  });
  emitirJson({ decision: 'block', reason });
}, undefined, undefined, 'catraca-ci', { prazoMs: 75_000 });
