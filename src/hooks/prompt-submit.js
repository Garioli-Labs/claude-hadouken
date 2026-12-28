import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { abrirTetosDoHook, emitirJson, emitirPartes, falharAberto, lerSaudeDoHook, rodarHook, tentar, textoCheio } from './comum.js';
import { dirDados, idValido } from '../base.js';
import { sessaoAtiva, renovarSessao } from '../ativas.js';

// Hook UserPromptSubmit (spec 6.5, 8.2 e adendo A/C/D/E da Task 7): a cada
// prompt, compara o consumo atual com a última faixa anunciada e mostra uma
// linha ao usuário (systemMessage; desde a v0.8.0, nunca ao Claude) só quando
// a faixa muda (alerta.js), ou "sem leitura" uma vez por sessão. Spec v0.2.0 §12 (avisos ao Claude): com a previsão de estouro do
// histórico do estado (previsao.js) e as sessões ativas, também o aviso de
// projeção. Desde a v0.4.0, bloqueia o prompt digitado numa sessão Fable com
// a guarda disparada (P2, src/guarda/prompt.js).
//
// Roda em toda sessão aberta, registrada ou não, então o caminho até o gate
// carrega o mínimo: comum.js (stdin), base.js e ativas.js. Sessão sem
// registro ativo não imprime nem grava nada. estado.js, alerta.js, previsao.js
// e a memória de alertas vêm por import dinâmico depois do gate (adendo E),
// como aprendizado/arquivos.js e, só com o aprendizado ligado, registro.js.
//
// Texto mostrado (spec 8.1, S1): só as linhas de alerta.js, feitas de números
// validados, horários formatados e rótulos fixos. O session_id passa por
// idValido aqui mesmo, antes de qualquer uso (M1 da revisão da Task 7), sem
// depender da checagem interna de ativas.js.
//
// alertas.json só é regravado quando a memória muda ou quando o `at` guardado
// tem 5 min ou mais (precisaGravar, M2): o prompt comum não cria arquivo nem
// renomeia nada. A memória do aviso de projeção mora em projecao.json, fora
// de alertas.json, que fica no formato exato da v0.1.0 para o hook da v0.1.0
// de uma sessão aberta antes da atualização aceitar tudo o que este grava
// (hooks/alertas-gravados.js); projecao.json só é criado ou regravado quando
// a memória de projeção muda (precisaGravarProjecao).

// As linhas de faixa e de projeção (alerta.js), com a memória do que já foi
// anunciado, e o estado lido, que o roteamento também usa.
async function alertasDeConsumo({ dir, sessionId, agoraMs, tetos }) {
  const [est, { avaliarAlertas }, mem, prev] = await Promise.all([
    import('../estado.js'),
    import('../alerta.js'),
    import('./alertas-gravados.js'),
    import('../previsao.js'),
  ]);
  const lidoEstado = est.lerJson(join(dir, est.ARQ_ESTADO));
  const estado = lidoEstado.ok ? est.validarEstado(lidoEstado.valor, agoraMs) : null;
  const historico = estado?.historico;
  const limites = est.limitesValidos(estado, agoraMs);
  // Spec v0.4.0 §10, item 1: as faixas usam a leitura fresca ou o piso de até
  // 24 h; sem os dois, a linha diz desde quando não há leitura.
  const leituras = est.leiturasComPiso(estado, agoraMs);
  const ultima = est.ultimaLeitura(estado, agoraMs);
  const temLeitura = leituras.five_hour !== null || leituras.seven_day !== null;
  // Spec aprendizado §4.3 e R10: com o aprendizado ligado e peso > 0, a
  // previsão das linhas de alerta mistura o ritmo típico da hora. A guarda
  // (src/guarda/avaliar.js) segue com a regressão pura. Desligado, nada do
  // aprendizado é carregado além do módulo leve de nomes.
  const perfil = await tentar(async () => {
    if (!(await import('../aprendizado/arquivos.js')).ligadoExiste(dir)) return null;
    return tetos.rodar('aprendizado', async () => (await import('../aprendizado/registro.js')).perfilDaPrevisao(dir, agoraMs));
  }) ?? null;
  const { janela: trabalho } = (await import('../janela.js')).lerJanela(dir);
  const previsao = (await tetos.rodar('previsao', () => prev.preverEstouro({ historico, limites, agoraMs, perfil, trabalho }))) ?? null;
  const sessoesAtivas = est.sessoesAtivas(estado, agoraMs, sessionId);
  const arqAlertas = join(dir, mem.ARQ_ALERTAS);
  const lidoAlertas = est.lerJson(arqAlertas, mem.ALERTAS_MAX_BYTES);
  const guardado = lidoAlertas.ok ? lidoAlertas.valor : null;
  const { anteriores, atMs } = mem.alertasGuardados(guardado, agoraMs);
  const arqProjecao = join(dir, mem.ARQ_PROJECAO);
  const lidoProjecao = est.lerJson(arqProjecao, mem.ALERTAS_MAX_BYTES);
  const projecaoLida = lidoProjecao.ok ? lidoProjecao.valor : null;
  // v0.5.4: limiares de projeção do config.json; uma falha deixa os de sempre.
  const limiares = await tentar(async () => (await import('../config/ler.js')).limiaresAlertas(dir), undefined);
  const { linhas, novos } = avaliarAlertas({
    limites, leituras, ultima, anteriores: { ...anteriores, projecao: mem.projecaoGuardada(projecaoLida) }, sessionId, agoraMs,
    previsao, limiares, trabalho,
    // P-b: fora da janela com o uso subindo, a parte de ritmo segue o relógio.
    trabalhoProjecao: prev.trabalhoDaProjecao({ historico, agoraMs, trabalho }),
    ritmo7dH: prev.ritmo7dPorHora({ historico, agoraMs, trabalho }),
    sessoesAtivas,
  });
  // `at` só anda quando a memória foi conferida contra uma leitura (decisão
  // D), fresca ou piso (spec v0.4.0 §10, item 1): com só o piso, a memória
  // precisa andar, senão alertasGuardados a esquece depois de 1 h e a faixa
  // volta a cada prompt. Sem leitura nenhuma, fica o at lido.
  const registro = mem.alertasParaGravar(novos, temLeitura ? agoraMs : atMs);
  if (mem.precisaGravar(registro, guardado, agoraMs)) est.gravarJsonAtomico(arqAlertas, registro);
  const registroProjecao = mem.projecaoParaGravar(novos.projecao);
  if (mem.precisaGravarProjecao(registroProjecao, projecaoLida)) est.gravarJsonAtomico(arqProjecao, registroProjecao);
  // Aviso novo neste prompt: a logo do VS Code anima. Falha só tira a animação.
  if (linhas.length > 0) {
    await tentar(async () => (await import('../eventos/eventos.js')).registrarEvento(dir, 'alerta', mem.urgenciaDoAlerta(novos), agoraMs));
  }
  return { linhas, estado };
}

// Spec roteamento §7 e §9: uma sugestão por 30 min (fila), sem modelo.
async function sugestaoDeRoteamento({ entrada, dir, sessionId, agoraMs, tetos, estado }) {
  const { config } = (await import('../roteamento/config.js')).lerConfigRoteamento(dir);
  const s = estado?.sessoes?.[sessionId] ?? null;
  if (typeof entrada.transcript_path !== 'string' || !(config.sugerirSessao || Object.values(config.otimizacoes).some(Boolean))) return null;
  return tetos.rodar('roteamento-otimizacoes', async () => {
    const [{ lerTrecho }, { sugerirSessao }, { otimizacoesDaSessao }, { escolher }] = await Promise.all([
      import('../roteamento/trecho.js'), import('../roteamento/sessao.js'), import('../roteamento/otimizacoes.js'), import('../roteamento/fila.js'),
    ]);
    const respostas = await lerTrecho(entrada.transcript_path, {});
    const candidatas = [
      ...(config.sugerirSessao ? [sugerirSessao({ respostas, modelo: s?.model ?? null, effort: s?.effort ?? null })].filter(Boolean) : []),
      ...otimizacoesDaSessao({ respostas, otimizacoes: config.otimizacoes }),
    ];
    return escolher({ dir, sessionId, candidatas, agoraMs })?.linha ?? null;
  });
}

// v0.8.0: compactações repetidas, só ao usuário (saude/contexto.js).
// Numa conversa nunca compactada custa um stat; o módulo nem carrega.
async function avisoDeCompactacoes({ entrada, dir, sessionId, agoraMs }) {
  if (!existsSync(join(dir, 'contexto-sessoes', `${sessionId}.json`)) || !(await import('../config/ler.js')).avisarCompactacoes(dir)) return null;
  return (await import('../saude/contexto.js')).avisoContexto({ dir, sessionId, agoraMs, cwd: entrada.cwd });
}

// v0.9.0: a catraca por projeto (catraca/sessao.js), só ao usuário. Fora de
// um repositório git, custa os stat até a raiz e o config.json.
async function avisosDaCatraca({ entrada, dir, agoraMs }) {
  if (typeof entrada.cwd !== 'string' || !(await import('../config/ler.js')).configQualidade(dir, entrada.cwd).catraca) return [];
  return (await import('../catraca/sessao.js')).conferirCatraca({ dir, cwd: entrada.cwd, agoraMs });
}

// v1.0.0: o painel Hadouken Ensina abriu ou fechou desde o último pedido
// (ensina/aberto.js). Quem nunca abriu o painel paga um stat.
async function avisoDoEnsina({ entrada, dir, agoraMs }) {
  if (!existsSync(join(dir, 'ensina')) || (await import('../config/ler.js')).configQualidade(dir, entrada.cwd).cards === 'desligado') return null;
  return (await import('../ensina/aberto.js')).avisoAoClaude({ dir, entrada, agoraMs });
}

rodarHook(async (entrada) => {
  if (entrada === null || !Object.hasOwn(entrada, 'session_id')) return;
  const sessionId = entrada.session_id;
  if (!idValido(sessionId)) return;
  const dir = dirDados();
  if (dir === null) return;
  const agoraMs = Date.now();
  if (!sessaoAtiva(sessionId, agoraMs)) return;
  renovarSessao(sessionId, agoraMs);
  // Spec v0.4.0 §4.2 P2: a guarda decide antes dos alertas. Prompt
  // bloqueado não recebe linha nenhuma (o reason vai só ao usuário). Uma
  // exceção fora de decidirPrompt (o import, por exemplo) também passa e
  // registra o evento 'erro' P2 (falharAberto, §4.5).
  let p2 = { bloquear: null, linha: null };
  await falharAberto(dir, 'P2', agoraMs, async () => {
    const { decidirPrompt } = await import('../guarda/prompt.js');
    p2 = decidirPrompt({ dir, sessionId, prompt: entrada.prompt, agoraMs });
  });
  if (p2.bloquear !== null) {
    emitirJson({ decision: 'block', reason: p2.bloquear });
    return;
  }
  const tetos = await abrirTetosDoHook(dir, agoraMs);
  const ctx = { entrada, dir, sessionId, agoraMs, tetos };
  const { linhas, estado } = await alertasDeConsumo(ctx);
  const linhaRoteamento = await tentar(() => sugestaoDeRoteamento({ ...ctx, estado }));
  const saude = await lerSaudeDoHook({ dir, sessionId, agoraMs, tetos, dirProjeto: typeof entrada.cwd === 'string' ? entrada.cwd : undefined });
  const doTeto = await saude.avisosDoTeto();
  const compactacoes = await tentar(() => avisoDeCompactacoes(ctx));
  const catraca = (await tentar(() => avisosDaCatraca(ctx))) ?? [];
  const ensina = await tentar(() => avisoDoEnsina(ctx));
  const aoClaude = [p2.linha, linhaRoteamento, saude.claude, ensina].filter(textoCheio);
  const aoUsuario = [...linhas, saude.usuario, ...doTeto, compactacoes, ...catraca].filter(textoCheio);
  emitirPartes('UserPromptSubmit', aoUsuario, aoClaude);
  tetos.fechar();
  await saude.depois();
}, undefined, undefined, 'P2', { prazoMs: 8000 });
