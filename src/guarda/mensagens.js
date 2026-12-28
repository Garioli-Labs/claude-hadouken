import { effortValido, horaLocal, quandoLocal } from '../util.js';
import { numeroFinito } from '../base.js';
import { FRESCA_FABLE_MS, contarNaJanela } from './gatilhos.js';
import { QUANDO_PT, textosDaBarra } from '../textos-barra.js';
import { textos } from '../idioma-textos.js';

// Textos da guarda (spec v0.4.0 §8, com D1 e D4 emendados). Modelos fixos,
// preenchidos só com números validados aqui (Math.floor de porcentagem,
// inteiros de configuração), horários de horaLocal/quandoLocal e rótulos
// deste arquivo. Nada lido de arquivo, stdin, transcript ou frontmatter vira
// texto: o perfil do despacho chega como rótulo ('fable', 'outro') e o effort
// passa de novo por effortValido (a lista única de util.js). O modelo da
// sessão que avaliar.js tira do estado.json nunca entra aqui.
// Idioma: passa por T o que aparece na tela; o que vai só ao Claude
// (additionalContext) fica em português, menos textoAgendaTrava: ela relê o
// quandoLocal no idioma da pessoa e sai traduzida.

const T = textos('guarda');
const H = 3_600_000;
const ROTULO = Object.freeze({ five_hour: '5h', seven_day: '7d', fable: 'Fable', 'fable-despachos': 'Fable', ilegivel: 'ilegível' });
const TRAVA_DESDE = Object.freeze({
  __proto__: null,
  five_hour: (q) => T`trava de 5h desde ${q}`,
  seven_day: (q) => T`trava de 7d desde ${q}`,
  fable: (q) => T`trava do Fable desde ${q}`,
  'fable-despachos': (q) => T`trava dos despachos Fable desde ${q}`,
});
const daGuardaDesde = (q) => T`trava da guarda desde ${q}`;
const pct = (n) => (numeroFinito(n) ? String(Math.floor(n)) : '—');
const inteiro = (n) => (Number.isInteger(n) && n >= 0 ? String(n) : '—');
const segundos = (ms) => (numeroFinito(ms) ? ms / 1000 : NaN);

function teto(janela, d) {
  if (d.fresca) return T`${janela} em ${pct(d.usado)}%, teto ${inteiro(d.teto)}%`;
  const horas = numeroFinito(d.idadeMs) ? Math.max(1, Math.floor(d.idadeMs / H)) : 1;
  return T`${janela} ≥ ${pct(d.usado)}% (leitura de ${horas} h)`;
}

// Um motivo em texto. Sem os dados do disparo de agora (a trava veio do
// guarda.json com outro gatilho, §4.1), o texto genérico da trava.
export function textoMotivo(mo, agoraMs) {
  try {
    if (mo.trava === 'ilegivel') return T('estado da guarda ilegível');
    const d = mo.dados;
    if (d) {
      switch (mo.gatilho) {
        case 'G1': return T`5h chega a 100% às ${horaLocal(segundos(d.quandoMs))}, antes do reset das ${horaLocal(mo.resets_at)}`;
        case 'G2': return T`7d chega a 100% ${quandoLocal(segundos(d.quandoMs), agoraMs)}, antes do reset ${quandoLocal(mo.resets_at, agoraMs)}`;
        case 'G3': return teto('5h', d);
        case 'G4': return teto('7d', d);
        case 'G6': return T`limite do Fable atingido ${quandoLocal(segundos(d.atMs), agoraMs)}`;
        case 'G7': return numeroFinito(d.pct)
          ? T`Fable em ${pct(d.pct)}% da semana: todo despacho Fable pede liberação`
          : T`${inteiro(d.n)} despachos Fable em ${inteiro(d.horas)} h, teto ${inteiro(d.max)}`;
        default: break;
      }
    }
    const desde = Date.parse(mo.desde);
    return (TRAVA_DESDE[mo.trava] ?? daGuardaDesde)(quandoLocal(segundos(desde), agoraMs));
  } catch {
    return T('guarda ativa');
  }
}

export const textoMotivos = (motivos, agoraMs) => motivos.map((mo) => textoMotivo(mo, agoraMs)).join('; ');

// G6 só sai com o escopo fable (§5.2): o comando sugerido já o traz.
export const sufixoLiberar = (ativas) => (ativas.includes('fable') ? ' fable' : '');

export const p1Claude = (motivos, agoraMs) => T`hadouken: guarda ativa: ${textoMotivos(motivos, agoraMs)}. Despacho de subagente bloqueado. Pare e pergunte ao usuário se ele libera; só ele libera, digitando /hadouken:liberar. Não mude o plano dele por conta própria, não repita o despacho e não mexa nos arquivos do hadouken.`;
export const p1Usuario = (motivos, ativas, agoraMs) => T`hadouken parou o turno: ${textoMotivos(motivos, agoraMs)}. Para seguir, digite /hadouken:liberar${sufixoLiberar(ativas)}.`;
export const p1Subagente = (motivos, agoraMs) => T`hadouken: guarda ativa: ${textoMotivos(motivos, agoraMs)}. Novo despacho bloqueado. Termine sua tarefa sem abrir subagentes e relate o bloqueio.`;

// G5 (D1 emendado): só o rótulo 'fable' e o effort validado; nunca o nome
// do modelo pedido.
export function caroMotivo(perfil) {
  const effort = effortValido(perfil?.effort) ?? '—';
  return perfil?.modelo === 'fable' ? T`despacho caro: Fable com effort ${effort}` : T`despacho caro: effort ${effort}`;
}
export const caroClaude = (perfil) => T`hadouken: ${caroMotivo(perfil)}. Despacho bloqueado. Pare e pergunte ao usuário se ele libera ou prefere um modelo ou effort mais barato; só ele libera, digitando /hadouken:liberar caro. Não repita o despacho e não mexa nos arquivos do hadouken.`;
export const caroUsuario = (perfil) => T`hadouken parou o turno: ${caroMotivo(perfil)}. Para seguir, digite /hadouken:liberar caro.`;
// guarda.perguntar (v0.5.4): o texto do pedido de aprovação, que o Claude
// Code mostra ao usuário junto do Sim/Não. Recusar mantém a trava.
const rodape = () => T('Aprove para seguir agora, ou recuse e mantenha a trava. Para nunca perguntar, desligue "Perguntar em vez de bloquear" na aba Guarda.');
export const p1Perguntar = (motivos, agoraMs) => T`hadouken: ${textoMotivos(motivos, agoraMs)}. Este despacho de subagente pode gastar mais. ${rodape()}`;
export const caroPerguntar = (perfil) => `hadouken: ${caroMotivo(perfil)}. ${rodape()}`;
export const p3Perguntar = (motivos, agoraMs) => T`hadouken: ${textoMotivos(motivos, agoraMs)}. Trocar para o Fable gasta mais. ${rodape()}`;
// P2 com perguntar: o prompt digitado passa; o Claude repassa o aviso.
export const p2Aviso = (motivos, agoraMs) => `hadouken: guarda ativa (${textoMotivos(motivos, agoraMs)}) e esta sessão está no Fable. O usuário decidiu seguir com ela; /model sonnet gasta menos.`;
export const caroSubagente = (perfil) => T`hadouken: ${caroMotivo(perfil)}. Despacho bloqueado. Termine sua tarefa sem abrir esse subagente e relate o bloqueio.`;

export const p2Usuario = (motivos, ativas, agoraMs) => T`hadouken: guarda ativa: ${textoMotivos(motivos, agoraMs)}. Esta sessão está no Fable. Troque com /model ou libere com /hadouken:liberar${sufixoLiberar(ativas)}.`;
export const p3Usuario = (motivos, ativas, agoraMs) => T`hadouken: guarda ativa: ${textoMotivos(motivos, agoraMs)}. Troca para o Fable bloqueada; libere com /hadouken:liberar${sufixoLiberar(ativas)}.`;
export const P4_TEXTO = () => T('hadouken: bloqueado: sessões claude filhas ficam fechadas com a guarda ativa.');
export const P5_TEXTO = () => T('hadouken: bloqueado: arquivos do hadouken só o usuário edita.');

// Spec roteamento §6: textos fixos; nada do despacho entra aqui.
export const N1_CLAUDE = () => T('hadouken: busca não usa Opus/Fable nem effort alto. Relance o mesmo agente sem model/effort explícitos. Se o usuário quiser mesmo assim, só ele libera com /hadouken:liberar.');
export const N2_CLAUDE = () => T('hadouken: este agente existe para ser barato. Use hadouken:implementador ou hadouken:revisor se a tarefa pede mais. Se o usuário quiser mesmo assim, só ele libera com /hadouken:liberar.');
export const N_SUBAGENTE = () => T('hadouken: despacho negado pelo roteamento (modelo ou effort caro para esta tarefa). Relance com o agente barato indicado ou termine sem ele e relate.');
// v0.8.0: os avisos dizem o fato e não mandam (hooks reference da Anthropic,
// "Add context for Claude"); quem escolhe o modelo é o Claude, pela tarefa.
export const N1_AVISO = 'hadouken (aviso): este despacho de busca usa Opus/Fable ou effort alto; o padrão da paleta para busca é Haiku. O despacho seguiu: numa busca difícil, o modelo maior se justifica.';
export const N2_AVISO = 'hadouken (aviso): este agente foi feito para trabalho simples e recebeu Opus/Fable. O despacho seguiu; hadouken:implementador e hadouken:revisor têm instruções para tarefas que pedem mais.';
// v0.9.4: uma vez por conversa a cada 12 h, e com o que fazer. O texto antigo
// ("costuma compensar em problemas difíceis") servia de licença e se repetia.
export const A1_CLAUDE = 'hadouken (aviso): despacho em Fable ou effort max, a opção mais cara. O que a justifica é a tarefa de cada agente (segurança, autenticação, dinheiro, arquitetura, ou algo que o Opus já errou), não o lote; sem esse motivo, os próximos saem em Opus. Se o usuário pediu Fable, vale o pedido dele.';
// v0.9.4: a proteção de consumo disparou; o Claude fica sabendo uma vez por
// disparo em cada sessão. Só informa: nada é negado.
export const consumoClaude = (motivos, agoraMs) => `hadouken (aviso): ${textoMotivos(motivos, agoraMs)}. O trabalho segue, com o mesmo modelo, effort e conferência. Daqui em diante, lance só os agentes de que a entrega precisa e evite refazer em lote o que ainda não foi conferido num primeiro.`;
export const A2_CLAUDE = 'hadouken (aviso): parece busca em Opus/Fable; hadouken:busca (Haiku) costuma bastar para busca simples.';
export const A3_CLAUDE = 'hadouken (aviso): mais de 5 despachos curtos em 10 min; cada agente recomeça sem o contexto da conversa.';
// P5 estendida (Task 0 da parte 2): os settings do usuário e o próprio
// plugin, negados sempre; nos settings de projeto, só a edição que mexe nos
// hooks ou nos plugins. O texto nunca ecoa o pedido: o Claude mostra o trecho
// na conversa por conta própria.
export const P5_PROTEGIDO_TEXTO = () => T('hadouken: bloqueado: o hadouken não deixa o Claude editar este arquivo (settings do Claude Code ou o próprio plugin). Mostre a mudança na conversa; o usuário a aplica à mão.');
// Emenda 6: a edição só acrescenta ganchos; quem decide é o usuário, no diff.
export const P5_GANCHOS_PERGUNTA = () => T('hadouken: o Claude quer acrescentar ganchos ao settings do projeto, sem remover, desligar nem estreitar nenhum. Confira o diff: aprove ou recuse. Vale a partir da próxima sessão.');
export const P5_SETTINGS_PROJETO_TEXTO = () => T('hadouken: bloqueado: o hadouken não deixa o Claude mexer em hooks, disableAllHooks, enabledPlugins nem no hadouken nos settings do projeto. Mostre a mudança na conversa; o usuário a aplica à mão. O resto do arquivo segue editável.');
// Stdin da P5 acima de 1 MiB que cita settings ou hadouken (rodada 3 da
// revisão da Task 0): o JSON não é lido; a edição menor passa pela
// conferência de sempre.
export const P5_GRANDE_TEXTO = () => T('hadouken: bloqueado: esta edição passa de 1 MiB e cita settings ou o hadouken; grande assim, o hadouken não a confere. Divida a edição em partes menores.');
// Hook ConfigChange (Task 19b, spike S13 (a)): o reason do bloqueio da
// mudança nos campos da guarda dos settings, feita fora da P5 (sed -i pelo
// shell, ou o próprio usuário). Nunca ecoa o arquivo nem o caminho.
export const CONFIG_BLOQUEADA_TEXTO = () => T('hadouken: bloqueado: uma mudança em disableAllHooks, enabledPlugins ou hooks nos settings não vale nesta sessão. Se foi o usuário, ela passa a valer na próxima sessão; o Claude não deve repetir a mudança.');
// Regra fixa da P4 (decisão do controlador na revisão da Task 13): claude
// junto com o comando de liberação, negado sempre, disparada ou não. Desde a
// rodada 2 da revisão da Task 16 o texto que só cita 'hadouken:liberar' (numa
// mensagem de commit, num grep) também nega; a última frase aponta a saída.
export const P4_LIBERAR_TEXTO = () => T('hadouken: bloqueado: uma sessão claude filha não libera a guarda. Pare e pergunte ao usuário; só ele libera, digitando /hadouken:liberar. Se o texto só cita o comando (numa mensagem de commit, por exemplo), use git commit -F <arquivo>.');
// Hook da agenda (C1 da revisão final da parte 1): CronCreate, ScheduleWakeup
// e RemoteTrigger com o pedido de liberação no texto, negados sempre. Desde a
// Task 11 do aprendizado, também o /hadouken:aprender; desde os achados da
// fatia 2 da v0.6.0, também o /hadouken:janela (a janela adia a projeção G2); desde a Tarefa 7, também o
// /hadouken:agentes (só o usuário grava a paleta). Desde a v0.7.0, também o
// /hadouken:limites e o /hadouken:config, que grava janela e agentes; o texto
// só cita os comandos que existem.
export const AGENDA_LIBERAR_TEXTO = () => T('hadouken: bloqueado: uma tarefa agendada, um loop ou uma rotina não libera a guarda, não mexe no aprendizado, não muda os limites, a janela de trabalho nem os agentes. Pare e pergunte ao usuário; só ele faz isso, digitando /hadouken:liberar, /hadouken:aprender, /hadouken:limites ou /hadouken:config. Se o texto só cita o comando, tire-o do prompt agendado.');

// v0.5.6 (Task 4): CronCreate ou ScheduleWakeup com a trava de 5h ou de 7d
// ativa e sem liberação. Uma linha de contexto, não um deny: diz até quando
// esperar. O teto de 1 h é o do esquema do ScheduleWakeup (delaySeconds até
// 3600). Sem resets_at válido, sem horário. null com trava de outro tipo.
const JANELA_AGENDA = Object.freeze({ __proto__: null, seven_day: () => T('7 dias'), five_hour: () => T('5 horas') });
// Lê de volta o quandoLocal nos dois idiomas (textos-barra.js); "ontem" fica fora.
const QUANDO_COM_HORA = /^(hoje|amanhã|today|tomorrow|\S+ \d\d\/\d\d|[A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}) (\d\d:\d\d)$/u;
export function textoAgendaTrava(motivo, ferramenta, agoraMs) {
  const janela = JANELA_AGENDA[motivo?.trava];
  if (janela === undefined) return null;
  const m = QUANDO_COM_HORA.exec(quandoLocal(motivo.resets_at, agoraMs));
  const ate = m ? T`até o reset de ${m[1]} às ${m[2]}` : T('até a janela voltar a ter folga');
  const [comHora, semHora] = ferramenta === 'CronCreate'
    ? [() => T('Prefira um ScheduleWakeup depois desse horário a um intervalo fixo: cada disparo antes dele gasta cota sem destravar nada.'),
      () => T('Prefira um ScheduleWakeup mais tarde a um intervalo fixo: cada disparo antes da folga gasta cota sem destravar nada.')]
    : [() => T('Agende a próxima volta para depois desse horário (um ScheduleWakeup espera no máximo 1 h; repita a espera).'),
      () => T('Agende a próxima volta para mais tarde (um ScheduleWakeup espera no máximo 1 h; repita a espera).')];
  return T`hadouken: a guarda está travada (janela de ${janela()}) ${ate}; acordar antes disso não destrava nada. ${(m ? comHora : semHora)()}`;
}

// Prazo da liberação (§6.2 e D4): a hora e, com base de 7d, o ponto de 7d
// em que ela acaba antes.
function prazo(lib, agoraMs, nomes) {
  const q = quandoLocal(segundos(Date.parse(lib.ate)), agoraMs, nomes);
  return numeroFinito(lib.base7d) ? { q, pontos: `7d ${pct(lib.base7d + lib.tetoPontos7d)}%` } : { q, pontos: null };
}
// Os escopos extras. Ao usuário, o aviso de créditos do Fable (§6.2); ao
// Claude, só o fato.
function extrasUsuario(lib) {
  const fable = lib.solta.includes('fable');
  const caro = lib.solta.includes('despacho-caro');
  if (fable && caro) return T(', com Fable (pode consumir créditos de uso) e despacho caro');
  if (fable) return T(', com Fable (pode consumir créditos de uso)');
  return caro ? T(', com despacho caro') : '';
}
function extrasClaude(lib) {
  const e = [];
  if (lib.solta.includes('fable')) e.push('Fable');
  if (lib.solta.includes('despacho-caro')) e.push('despacho caro');
  return e.length ? `, com ${e.join(' e ')}` : '';
}
export function liberado(lib, agoraMs) {
  const { q, pontos } = prazo(lib, agoraMs);
  return T`hadouken: liberado até ${q}${pontos ? T` (ou até ${pontos})` : ''}${extrasUsuario(lib)}.`;
}
export function posLiberacao(lib, agoraMs) {
  const { q, pontos } = prazo(lib, agoraMs, QUANDO_PT);
  return `hadouken: o usuário liberou a guarda até ${q}${pontos ? ` ou até ${pontos}` : ''}${extrasClaude(lib)}.`;
}
export const recusadoArgs = (maxH) => T`hadouken: nada liberado. Use /hadouken:liberar [Nh | janela | noite] [fable] [caro], com N de 1 a ${inteiro(maxH)}.`;
export const RECUSADO_ENTRYPOINT = () => T('hadouken: nada liberado. A liberação só vale digitada pelo usuário numa sessão interativa.');
// C1 da revisão final da parte 1: a expansão que não vem do comando digitado
// (command_source ou expansion_type fora da lista fechada de liberar.js).
export const RECUSADO_ORIGEM = () => T('hadouken: nada liberado. A liberação só vale digitada pelo usuário na conversa; tarefa agendada, /loop e ferramenta não liberam.');
export const NAO_GRAVADO = () => T('hadouken: nada liberado. A liberação não pôde ser gravada.');
// /hadouken:liberar off | on: a chave guarda.ligada do config.json.
export const GUARDA_DESLIGADA = () => T('hadouken: guarda de consumo desligada. Nada mais trava por consumo até você digitar /hadouken:liberar on.');
export const GUARDA_LIGADA = () => T('hadouken: guarda de consumo ligada de novo.');
export const GUARDA_NAO_ALTERADA = () => T('hadouken: nada mudou. O config.json do hadouken não pôde ser lido ou gravado; corrija o arquivo e tente de novo.');

// Semana do Fable na barra (§8.3 com as emendas E2 e E7): a §7 mudou, e o
// Fable tem leitura oficial (uso-oficial.json, pelo /usage). Até 15 min, o
// número; mais velha, "≥" com a idade (a semana só sobe até o reset); sem
// leitura válida, ou lida antes do reset do Fable, "sem leitura oficial".
function semanaFable(u, agoraMs, t) {
  const SEM = t.semLeituraFable;
  if (u === null || typeof u !== 'object') return SEM;
  if (!numeroFinito(u.pct) || u.pct < 0 || u.pct > 100 || !numeroFinito(u.idadeMs) || u.idadeMs < 0) return SEM;
  if (u.resetsAtMs !== null && !(numeroFinito(u.resetsAtMs) && u.resetsAtMs > agoraMs)) return SEM;
  if (u.idadeMs <= FRESCA_FABLE_MS) return `${t.semanaFable} ${pct(u.pct)}%`;
  const idade = u.idadeMs < H ? `${Math.floor(u.idadeMs / 60_000)} min` : `${Math.floor(u.idadeMs / H)} h`;
  return `${t.semanaFable} ≥ ${pct(u.pct)}% ${t.leituraDe(idade)}`;
}

// Segmento da barra (§8.3). Vazio com a guarda armada e sessão fora do Fable.
// M3 da revisão final da parte 1: a liberação em vigor aparece também ao lado
// das travas que ela não cobre (a statusline só a passa com a cobertura
// ativa); a barra mostra toda liberação (§6.5, R1). M4: erroRecente (evento
// 'erro' de hook nos últimos 15 min, statusline.js) mostra "guarda com erro"
// (§4.5), uma vez só; com a guarda desligada, só "guarda desligada". `textos`:
// os da barra no idioma escolhido (textos-barra.js).
export function segmentoBarra(o, agoraMs, textos = textosDaBarra('pt')) {
  const t = textos.guarda;
  try {
    if (!o.marcada) return t.semGuarda;
    const partes = [];
    const valendo = o.status !== 'desligada' && o.status !== 'erro';
    if (o.status === 'desligada') partes.push(t.desligada);
    else if (o.status === 'erro') partes.push(t.erro);
    else if (o.status === 'sem-leitura') partes.push(t.semLeitura);
    else if (o.status === 'disparada') partes.push(`${t.guarda}: ${[...new Set(o.ativas.map((k) => (k === 'ilegivel' ? t.ilegivel : ROTULO[k] ?? t.guarda)))].join(' + ')}`);
    if (valendo && o.erroRecente === true) partes.push(t.erro);
    if (valendo && o.liberacao) {
      partes.push(`${t.liberadaAte} ${quandoLocal(segundos(Date.parse(o.liberacao.ate)), agoraMs, textos.quando)}`);
      if (!o.origemConhecida) partes.push(t.semOrigem);
    }
    if (o.fableSessao) {
      const horas = o.config.fableDespachosHoras;
      const n = contarNaJanela(o.despachosFable, horas, agoraMs).length;
      partes.push(t.despachos(n, inteiro(o.config.fableDespachosMax), inteiro(horas)), semanaFable(o.usoFable ?? null, agoraMs, t));
    }
    return partes.join(' · ');
  } catch {
    return t.erro;
  }
}
