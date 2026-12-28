import { rodarHook, emitirJson, avisarLeituraFalha, protecaoLigada } from './comum.js';
import { dirDados } from '../base.js';
import { pedeLiberacao, desfazEscapesJson } from '../guarda/caminho.js';

// Hook PreToolUse de CronCreate|ScheduleWakeup|RemoteTrigger (C1 da revisão
// final da parte 1, defesa em profundidade do liberar) e, desde a Task 0 da
// parte 2, dos schedulers MCP (mcp__ com cron, schedule, trigger ou task no
// nome, sem diferenciar maiúsculas). Uma tarefa agendada
// (CronCreate), a próxima volta de um /loop (ScheduleWakeup) ou uma rotina
// no claude.ai (RemoteTrigger) disparam um prompt sem o usuário digitar; se
// ele pedir a liberação, o modelo se liberaria com uma chamada de ferramenta.
// Negado sempre, disparada ou não, com sessão registrada ou não, com a guarda
// desligada, como a regra fixa da P4 (guarda-filha.js): o texto de algum
// campo da entrada (prompt, reason, o body livre do RemoteTrigger) com o
// pedido (pedeLiberacao em guarda/caminho.js: 'hadouken:liberar' no texto
// normalizado ou '/liberar' como palavra; desde a Task 11 do aprendizado,
// também 'hadouken:aprender' ou '/aprender'; e 'hadouken:janela' ou '/janela'
// desde os achados da fatia 2 da v0.6.0; e 'hadouken:agentes' ou '/agentes'
// desde a Tarefa 7). A decisão é só texto (import
// estático) e, na dúvida, nega: sem mensagens.js, sai o texto de reserva;
// sem registros.js, o deny sai sem o evento 'liberacao-recusada'.
// As outras camadas: o liberar recusa a origem que não é o comando digitado
// (liberar.js) e a skill tem `disable-model-invocation: true`, que a doc
// (scheduled tasks) diz impedir o disparo agendado de rodá-la.
// Resíduo (R1, SECURITY.md): a tarefa durável gravada direto no
// .claude/scheduled_tasks.json (pelo shell ou pelas ferramentas de edição) não
// passa por aqui.

const FERRAMENTAS = new Set(['CronCreate', 'ScheduleWakeup', 'RemoteTrigger']);
// O nome do scheduler MCP, como o matcher de hooks/hooks.json (lá com classes
// de caractere, porque o matcher diferencia maiúsculas). Ancorado no começo:
// linear num tool_name enorme. O evento leva o rótulo fixo 'agenda:mcp',
// nunca o nome que veio do stdin.
const MCP_AGENDA = /^mcp__.*(?:cron|schedule|trigger|task)/i;
const rotuloDe = (nome) => {
  if (FERRAMENTAS.has(nome)) return nome;
  return typeof nome === 'string' && MCP_AGENDA.test(nome) ? 'agenda:mcp' : null;
};
// Acima de 1 MiB de stdin (o teto comum, spec 8.1, S9) o JSON não é lido;
// 'liberar', 'aprender', 'hadouken:janela', '/janela', 'hadouken:agentes',
// '/agentes', 'hadouken:limites' ou '/limites' (com fronteira de palavra) em qualquer ponto do texto cru nega (lerStdinVigiando em base.js),
// como a vigia da P4. 'aprender' desde a Task 11 do aprendizado: o
// /hadouken:aprender também só vale digitado (aprovar afrouxa a guarda;
// desligar tira o aprendizado). A janela desde os achados da fatia 2 da
// v0.6.0: ela adia a projeção G2, então também só vale digitada. A palavra
// solta "janela" não entra ("janela de 5 h" é comum demais). O
// /hadouken:agentes entra desde a Tarefa 7 da v0.6.0 (spec Fatia 4: só o
// usuário grava); a palavra solta "agentes" também não. O /hadouken:limites
// entra desde o P-d da v0.6.0 (ele sobe `guarda.teto7d`); a palavra solta
// "limites" ("os limites de 5 h") também não. O /hadouken:config entra desde a
// v0.7.0 (ele grava qualquer item da configuração); só com o prefixo, nunca
// '/config' solto, que casaria '/config.json' e o /config do Claude Code.
// Desde a Fatia 3 da v0.7.0 o /hadouken:janela e o /hadouken:agentes não
// existem mais (viraram /hadouken:config janela … e agentes …), mas os nomes
// antigos seguem vigiados (D6); a negação só cita os comandos que existem.
const VIGIA = /liberar|aprender|hadouken:janela|\/janela\b|hadouken:agentes|\/agentes\b|hadouken:limites|\/limites\b|hadouken:config/i;
// O mesmo texto de AGENDA_LIBERAR_TEXTO (mensagens.js), só para quando o
// import dele falha. test/guarda-hooks.test.js confere que os dois são iguais.
const AGENDA_LIBERAR_RESERVA = 'hadouken: bloqueado: uma tarefa agendada, um loop ou uma rotina não libera a guarda, não mexe no aprendizado, não muda os limites, a janela de trabalho nem os agentes. Pare e pergunte ao usuário; só ele faz isso, digitando /hadouken:liberar, /hadouken:aprender, /hadouken:limites ou /hadouken:config. Se o texto só cita o comando, tire-o do prompt agendado.';

// Todo texto da entrada, a qualquer profundidade, sem recursão: o JSON.parse
// aceita 200 mil níveis de lista, e uma varredura recursiva estouraria a pilha.
function algumTextoPede(valor) {
  const pilha = [valor];
  while (pilha.length > 0) {
    const v = pilha.pop();
    if (typeof v === 'string') {
      if (pedeLiberacao(v)) return true;
    } else if (v !== null && typeof v === 'object') {
      for (const k of Object.keys(v)) pilha.push(v[k]);
    }
  }
  return false;
}

// O deny sai primeiro; o evento vem depois e nunca o impede. Com o
// interruptor protecoes.agenda desligado (Emenda 3, §12.2), passa calado.
async function negar(detalhe) {
  if (!(await protecaoLigada('protecoes.agenda'))) return;
  let razao = AGENDA_LIBERAR_RESERVA;
  try {
    const msg = await import('../guarda/mensagens.js');
    if (typeof msg.AGENDA_LIBERAR_TEXTO === 'function') razao = msg.AGENDA_LIBERAR_TEXTO();
  } catch { /* texto de reserva */ }
  emitirJson({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: razao } });
  try {
    const dir = dirDados();
    if (dir !== null) (await import('../guarda/registros.js')).anexarEvento(dir, 'liberacao-recusada', detalhe, Date.now());
  } catch { /* o deny já saiu */ }
}

// Falha fechada (Task 0 da parte 2): sem JSON legível (truncado, lista,
// texto solto), o texto cru lido do stdin com o pedido de liberação nega. Sem
// o pedido, passa e registra 'erro' agenda (spec v0.4.0 §4.5), só na pasta de
// dados que já existe. A leitura cortada pelo prazo já é registrada pelo
// rodarHook (M5), então não é registrada de novo aqui. Stdin vazio ou só com
// espaços não é erro. O texto cru vale como veio e com os escapes do JSON
// desfeitos (\uXXXX desde a rodada 1 da revisão da Task 0; \n, \t, \r, \b,
// \f, \", \\ e \/ desde a rodada 3): o JSON.parse os desfaria, mas o texto
// truncado não chega a ele.
async function semEntrada(leitura) {
  const texto = leitura?.texto;
  if (typeof texto !== 'string' || !/\S/.test(texto)) return;
  if (pedeLiberacao(texto) || pedeLiberacao(desfazEscapesJson(texto))) {
    await negar('agenda');
    return;
  }
  if (leitura.cortado !== true) await avisarLeituraFalha('agenda');
}

// v0.5.6 (Task 4): sem o pedido, CronCreate ou ScheduleWakeup (que não seja
// o stop) com a guarda travada na janela de 5h ou de 7d ganha uma linha de
// contexto com o reset: acordar antes dele só gasta cota. A avaliação é a da
// guarda (respeita a liberação ativa), por import dinâmico; qualquer falha
// deixa passar calado (fail-open, como a P2). v0.8.0: só com
// guarda.interromper; sem ele a cota não segura nada e a linha seria falsa.
const AGENDA_COM_ESPERA = new Set(['CronCreate', 'ScheduleWakeup']);
async function avisarTrava(entrada) {
  if (!AGENDA_COM_ESPERA.has(entrada.tool_name) || entrada.tool_input?.stop === true) return;
  try {
    if (!(await protecaoLigada('protecoes.agenda'))) return;
    const dir = dirDados();
    if (dir === null) return;
    const agoraMs = Date.now();
    const [{ avaliarGuarda }, msg] = await Promise.all([import('../guarda/avaliar.js'), import('../guarda/mensagens.js')]);
    const sessionId = typeof entrada.session_id === 'string' ? entrada.session_id : undefined;
    const g = avaliarGuarda({ dir, agoraMs, sessionId });
    if (!g.config?.interromper) return;
    const motivo = g.motivos?.find((m) => m.trava === 'seven_day' || m.trava === 'five_hour');
    const texto = motivo ? msg.textoAgendaTrava(motivo, entrada.tool_name, agoraMs) : null;
    if (typeof texto === 'string') emitirJson({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: texto } });
  } catch { /* passa calado */ }
}

rodarHook(async (entrada, leitura) => {
  if (leitura?.casou === true) {
    await negar('agenda');
    return;
  }
  if (entrada === null) {
    await semEntrada(leitura);
    return;
  }
  const rotulo = rotuloDe(entrada.tool_name);
  if (rotulo === null) return;
  let pede;
  try {
    pede = algumTextoPede(entrada.tool_input);
  } catch {
    pede = true;
  }
  if (pede) await negar(rotulo);
  else await avisarTrava(entrada);
}, undefined, VIGIA, 'agenda');
