import { rodarHook, falharAberto, dentroDeSubagente, emitirJson } from './comum.js';
import { dirDados, ehObjeto, idValido } from '../base.js';
import { sessaoAtiva } from '../ativas.js';
import { textos } from '../idioma-textos.js';

// Hook PostToolUse de Agent|Task (spec dos modelos novos): anota em que modelo
// o agente rodou e, se não foi o mais novo conhecido da família, diz só ao
// usuário (systemMessage, nunca ao Claude), uma vez por família, versão e
// causa. Não chama modelo nem usa a rede. Dentro de subagente anota e não
// avisa. Sem tool_response.resolvedModel, sai calado.

const T = textos('saude');
const FERRAMENTAS = Object.freeze(['Agent', 'Task']);
const NOMES = Object.freeze({ opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', fable: 'Fable' });

// tool_response vem como objeto ou como o JSON dele em texto.
function modeloResolvido(resposta) {
  let r = resposta;
  if (typeof r === 'string') {
    try { r = JSON.parse(r); } catch { return null; }
  }
  return ehObjeto(r) && typeof r.resolvedModel === 'string' ? r.resolvedModel : null;
}

async function conferir(dir, entrada, modelo, agoraMs) {
  const reg = await import('../modelos/registro.js');
  const nota = reg.anotar(dir, { modelo, provedor: reg.provedorDe(process.env), agoraMs });
  if (nota === null || !nota.defasada || dentroDeSubagente(entrada)) return;
  if (!(await import('../config/ler.js')).configQualidade(dir, entrada.cwd).modelos) return;
  const { causaDaDefasagem } = await import('../modelos/causa.js');
  const { modeloDaSessao } = await import('../guarda/registros.js');
  const causa = causaDaDefasagem({
    ...nota, env: process.env, modeloConversa: modeloDaSessao(dir, entrada.session_id, agoraMs),
    versaoClaude: await (await import('../modelos/versao-claude.js')).versaoDoClaude(entrada, process.env),
  });
  if (!reg.lembrarAviso(dir, { familia: nota.familia, usada: nota.usada, causa: causa.id })) return;
  const nome = NOMES[nota.familia];
  emitirJson({ systemMessage: T`hadouken: um agente rodou no ${nome} ${nota.usada}, e o mais novo conhecido é o ${nome} ${nota.maisNova}. ${causa.texto} Se for de propósito: /hadouken:config modelos manter ${nota.familia}` });
}

rodarHook(async (entrada) => {
  if (entrada === null || !FERRAMENTAS.includes(entrada.tool_name) || !idValido(entrada.session_id)) return;
  const modelo = modeloResolvido(entrada.tool_response);
  if (modelo === null) return;
  const dir = dirDados();
  if (dir === null) return;
  const agoraMs = Date.now();
  if (!sessaoAtiva(entrada.session_id, agoraMs)) return;
  await falharAberto(dir, 'PostToolUse', agoraMs, () => conferir(dir, entrada, modelo, agoraMs));
});
