import { rodarHook, emitirJson, falharAberto, digitado, entrypointSdk } from './comum.js';
import { dirDados } from '../base.js';
import { textos } from '../idioma-textos.js';

// Hook UserPromptExpansion de /hadouken:saude (spec v0.5.5 §6.D). Sempre
// bloqueia a expansão (decision:block), como /hadouken:limites: o texto vai
// só ao usuário e o modelo não é chamado. Mesmo portão (comum.js): recusa -p
// e SDK, e qualquer origem que não seja o comando digitado, antes de ler ou
// gravar qualquer coisa. O argumento nunca volta no texto: só '', 'leve' e
// 'normal' valem. Sem leitura recente, pede uma ao coletor, depois da saída.

const COMANDO = 'hadouken:saude';
const ARGS_MAX = 64;
const T = textos('saude');
const uso = () => T('uso: /hadouken:saude [leve | normal]');
const recusadoEntrypoint = () => T('hadouken: nada mudado. /hadouken:saude só vale digitado numa sessão normal, não em -p nem no SDK.');
const recusadoOrigem = () => T('hadouken: nada mudado. /hadouken:saude só vale digitado pelo usuário.');
const naoGravado = () => T('hadouken: nada mudado. O modo não pôde ser gravado.');
const erro = () => T('hadouken: não deu para montar a saúde agora.');

const hhmm = (ms) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function pedido(entrada) {
  const a = typeof entrada.command_args === 'string' && entrada.command_args.length <= ARGS_MAX ? entrada.command_args.trim().toLowerCase() : null;
  return a === '' || a === 'leve' || a === 'normal' ? a : null;
}

async function decidir(entrada, dir, agoraMs, depois) {
  if (entrypointSdk()) return recusadoEntrypoint();
  if (!digitado(entrada)) return recusadoOrigem();
  const p = pedido(entrada);
  if (p === null) return uso();
  if (p !== '') {
    const { gravarModo } = await import('../saude/modo.js');
    const r = gravarModo(dir, p === 'leve', agoraMs);
    if (!r.ok) return naoGravado();
    return p === 'leve' ? T`hadouken: modo leve até ${hhmm(r.ateMs)}. O Claude passa a trabalhar em série; /hadouken:saude normal volta.` : T('hadouken: modo normal.');
  }
  const [{ relatorioSaude }, ler] = await Promise.all([import('../saude/relatorio.js'), import('../saude/ler.js')]);
  ler.talvezColetar(dir, agoraMs, {
    dirProjeto: typeof entrada.cwd === 'string' ? entrada.cwd : undefined,
    disparar: (o) => { depois.pedido = o; },
  });
  return relatorioSaude({ dir, agoraMs, raizPlugin: process.env.CLAUDE_PLUGIN_ROOT, sessionId: entrada.session_id, cwd: entrada.cwd });
}

rodarHook(async (entrada) => {
  if (entrada === null || entrada.command_name !== COMANDO) return;
  const dir = dirDados();
  const agoraMs = Date.now();
  let reason = erro();
  const depois = { pedido: null };
  await falharAberto(dir, 'saude', agoraMs, async () => {
    if (dir === null) return;
    reason = await decidir(entrada, dir, agoraMs, depois);
  });
  emitirJson({ decision: 'block', reason });
  if (depois.pedido !== null) {
    try {
      await (await import('../saude/ler.js')).dispararDoHook(dir, depois.pedido);
    } catch { /* sem coleta agora */ }
  }
}, undefined, undefined, 'saude', { prazoMs: 8000 });
