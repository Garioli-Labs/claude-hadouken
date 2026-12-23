import { join } from 'node:path';
import { rodarHook } from './comum.js';
import { dirDados, idValido } from '../base.js';
import { sessaoAtiva, renovarSessao } from '../ativas.js';

// Hook SessionEnd (spec 6.5, 8.2 e adendo A/C da Task 7): anexa uma linha ao
// histórico de sessões (historico.js) com o consumo do último instantâneo.
// Não imprime nada: o Claude Code já encerrou a conversa. Com o aprendizado
// ligado, depois do histórico, marca a sessão como encerrada
// (otel/encerradas), para o Collector sem outra sessão ativa e roda o passo
// de aprendizado (spec aprendizado §3.3, R2; passo.js).
//
// Sessão sem registro ativo, session_id inválido ou sem diretório de dados:
// nada gravado. estado.js e historico.js vêm por import dinâmico depois do
// gate, como no UserPromptSubmit.
//
// O session_id passa por idValido aqui mesmo, antes de qualquer uso, como no
// SessionStart e no UserPromptSubmit (revisão final de segurança), sem
// depender da checagem interna de ativas.js.

// Desde o início do processo: deixa cerca de 700 ms dos 1,5 s para o passo.
const PASSO_ATE_MS = 800;

rodarHook(async (entrada) => {
  if (entrada === null || !Object.hasOwn(entrada, 'session_id')) return;
  const sessionId = entrada.session_id;
  if (!idValido(sessionId)) return;
  if (dirDados() === null) return;
  const agoraMs = Date.now();
  // Sem o registro ativo da sessão (o SessionStart não registrou, ou o
  // registro venceu), o hook sai aqui, antes da parada do Collector e do
  // passo de aprendizado: o Collector fica para a regra do órfão de 30 min
  // no próximo SessionStart (spec aprendizado §3.3), e o passo roda lá.
  if (!sessaoAtiva(sessionId, agoraMs)) return;
  renovarSessao(sessionId, agoraMs);
  const [{ ARQ_ESTADO, lerJson }, { registroHistorico, anexarHistorico }] = await Promise.all([
    import('../estado.js'),
    import('./historico.js'),
  ]);
  const dir = dirDados();
  if (dir === null) return;
  const lido = lerJson(join(dir, ARQ_ESTADO));
  const registro = registroHistorico({ entrada, estadoBruto: lido.ok ? lido.valor : null, sessionId, agoraMs });
  anexarHistorico(dir, registro);
  try {
    const { ligadoExiste } = await import('../aprendizado/arquivos.js');
    if (ligadoExiste(dir)) (await import('../aprendizado/passo.js')).depoisDoFim({ dir, sessionId, agoraMs, daTempo: () => performance.now() < PASSO_ATE_MS });
  } catch { /* o histórico já foi gravado; o passo fica para a próxima sessão */ }
}, undefined, undefined, undefined, { prazoMs: 4000 });
