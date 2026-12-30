import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  abrirTetosDoHook, dentroDeSubagente, emitirPartes, falharAberto, lerSaudeDoHook, rodarHook, tentar, textoCheio,
} from './comum.js';
import { caminhoDoAmbiente, dirDados, idValido } from '../base.js';
import { registrarSessao } from '../ativas.js';

// Hook SessionStart (spec 6.5, 8.2 e adendo A/B da Task 7; E4 da v0.3.0).
// Roda em toda origem (startup, resume, clear, compact e qualquer outra), sem
// matcher:
// 1. registra a sessão em <dirDados>/ativas/, o que liga a barra e os alertas
//    para ela (o gate de ativação);
// 2. sincroniza os shims estáveis de <dirDados>/bin/ com a versão do plugin
//    em uso: a registrada no Claude Code (instalacao.js, v0.5.7), senão a
//    desta sessão (CLAUDE_PLUGIN_ROOT);
// 3. mostra ao usuário (systemMessage) uma linha com o consumo atual, mais uma
//    linha fixa para cada passo anterior que falhou e, se a instalação do item
//    do VS Code falhou (v0.5.2), uma com o motivo. Desde a v0.8.0 nada disso
//    entra no contexto do Claude, que recebe só a regra do roteamento, as
//    subidas de agente e o modo leve;
// 4. depois da saída, com os shims em dia e sem HADOUKEN_SEM_PAINEL=1,
//    dispara em segundo plano a instalação da extensão do painel no VS Code
//    (dispararPainel). Nada deste passo entra no contexto (zero tokens), e o
//    hook não espera o filho;
// 5. grava a marca da guarda e o modelo da sessão (spec v0.4.0 §4.3);
// 6. fotografa os campos da guarda (disableAllHooks, enabledPlugins, hooks)
//    dos três settings da sessão em <dirDados>/config-base.json, a base do
//    hook ConfigChange (Task 19b, guarda/config-base.js). Roda em toda origem,
//    mas só grava o que a sessão ainda não tem: um compact, clear ou resume
//    da mesma sessão não troca a base dela (fix round 1). A fotografia nunca
//    derruba nem muda a saída: erro vira o evento 'erro' config-foto.
// 7. com o aprendizado ligado (otel/ligado.json), o anúncio e os avisos do
//    aprendizado vão ao usuário pelo systemMessage (spec aprendizado §4.6,
//    R13), fora do contexto do Claude; depois da saída, a vida do Collector e
//    o passo de aprendizado (passo.js). Desligado, nada disso é carregado; só
//    um otel/coletor.pid que sobrou de um desligar cuja parada falhou (Task
//    10) carrega passo.js, para uma parada por melhor esforço.
// 8. descobre o idioma do computador antes do primeiro texto, se ainda não
//    souber, e o confere depois da saída (idioma.js).
// session_id ausente ou inválido, ou sem diretório de dados: nenhum registro,
// nenhuma linha, nenhuma escrita. O mesmo dentro de um subagente
// (dentroDeSubagente, spec v0.4.0 §10, item 3).
//
// Texto injetado (spec 8.1, S1): só números validados, horários formatados e
// rótulos fixos de linha-estado.js. Nada de estado.json, do stdin, do
// ambiente ou de um motivo de erro entra como texto.

// Roda o cli.js destacado, sem ligar o hook ao fim dele.
function rodarSolto(dir, raiz, args) {
  const filho = spawn(process.execPath, [path.join(raiz, 'src', 'cli.js'), ...args], {
    cwd: dir, detached: true, stdio: 'ignore', windowsHide: true, env: { ...process.env, CLAUDE_PLUGIN_ROOT: raiz },
  });
  filho.on('error', () => {});
  filho.unref();
}

// Dispara `node <raiz>/src/cli.js painel instalar` destacado quando a versão
// do plugin ainda não está instalada no VS Code e não houve tentativa na
// última hora (precisaInstalar). A tentativa é marcada aqui, antes do
// disparo, para duas sessões abertas juntas não dispararem duas vezes. O
// filho não herda stdin, stdout nem stderr (o Claude Code recebe o fim do
// hook sem esperar a instalação), roda com o cwd na pasta de dados (nunca no
// repo aberto) e sem janela no Windows. Melhor esforço: nunca lança, e um
// erro do spawn só é engolido.
async function dispararPainel(dir, agoraMs, raizEmUso) {
  try {
    const raiz = caminhoDoAmbiente(raizEmUso);
    if (raiz === null) return;
    // Caminho rápido do dia a dia: versão já instalada, ou tentada há menos de
    // uma hora (PC sem VS Code). Leituras de JSON pequenas, com o estado.js que
    // este hook já carregou, e nada do instalador (vsix, zlib) entra no processo.
    const { lerJson } = await import('../estado.js');
    const plugin = lerJson(path.join(raiz, '.claude-plugin', 'plugin.json'), 64 * 1024);
    const instalado = lerJson(path.join(dir, 'painel', 'instalado.json'), 4 * 1024);
    const versaoDe = (r) => (r.ok && r.valor !== null && typeof r.valor === 'object' && typeof r.valor.versao === 'string' ? r.valor.versao : null);
    const atual = plugin.ok && plugin.valor !== null && typeof plugin.valor === 'object' && typeof plugin.valor.version === 'string' ? plugin.valor.version : null;
    if (atual !== null && versaoDe(instalado) === atual) return;
    if ((await import('../painel/falha.js')).tentouHaPouco(dir, agoraMs)) return;
    const { marcarTentativa, precisaInstalar, versaoDoPlugin } = await import('../painel/instalar-painel.js');
    const versao = versaoDoPlugin(raiz);
    if (versao === null || !precisaInstalar({ dir, versao, agoraMs })) return;
    if (!marcarTentativa({ dir, agoraMs }).ok) return;
    rodarSolto(dir, raiz, ['painel', 'instalar']);
  } catch {
    // sem painel nesta sessão; a barra e o contexto não mudam
  }
}

// Os painéis do Orca (v1.1.0) e do Zed (v1.2.0) acompanham a versão do plugin,
// só em quem os instalou; uma tentativa por hora, como o painel do VS Code. O do
// Orca só dentro de um terminal dele, onde ele está aberto. Melhor esforço: nunca
// lança.
async function acompanharVersao(dir, agoraMs, raizEmUso, pasta, comando) {
  try {
    const raiz = caminhoDoAmbiente(raizEmUso);
    const { gravarJsonAtomico, lerJson } = await import('../estado.js');
    const arquivo = path.join(dir, pasta, 'instalado.json');
    const instalado = lerJson(arquivo, 64 * 1024);
    if (raiz === null || !instalado.ok) return;
    const plugin = lerJson(path.join(raiz, '.claude-plugin', 'plugin.json'), 64 * 1024);
    if (!plugin.ok || instalado.valor.versao === plugin.valor.version || agoraMs - Date.parse(instalado.valor.em) < 3_600_000) return;
    // Marcada antes: outra sessão que abra agora não dispara outra vez.
    if (!gravarJsonAtomico(arquivo, { ...instalado.valor, em: new Date(agoraMs).toISOString() }).ok) return;
    rodarSolto(dir, raiz, [comando, 'atualizar']);
  } catch { /* fica para a próxima sessão */ }
}

// O Orca só atualiza de dentro dele, aberto; o Zed, de qualquer sessão.
async function acompanharEditores(dir, agoraMs, raizEmUso) {
  if (process.env.ORCA_PANE_KEY) await acompanharVersao(dir, agoraMs, raizEmUso, 'orca-plugin', 'orca');
  await acompanharVersao(dir, agoraMs, raizEmUso, 'zed', 'zed');
}

// otel/coletor.pid como arquivo regular (lstat; link não conta): com o
// aprendizado desligado, é tudo o que se olha (o fs já veio com base.js).
function pidDeColetor(arquivo) {
  try {
    return fs.lstatSync(arquivo, { throwIfNoEntry: false })?.isFile() === true;
  } catch {
    return false;
  }
}

// Spec v0.4.0 §4.3 e §11: a marca "sessão com a guarda" e o modelo da
// sessão (o campo model do SessionStart, quando vier). Uma exceção aqui
// registra 'erro' e não tira a linha de consumo nem os shims (§4.5). A
// marca que não grava (marcarSessao devolve ok false, sem lançar; ex.:
// guarda-sessoes como arquivo) também vira 'erro', e o modelo segue.
async function marcarGuarda({ entrada, dir, sessionId, agoraMs }) {
  const reg = await import('../guarda/registros.js');
  if (!reg.marcarSessao(dir, sessionId).ok) reg.anexarEvento(dir, 'erro', 'SessionStart', agoraMs);
  const modelo = reg.normalizarModelo(entrada.model);
  if (modelo !== null) reg.gravarModeloSessao(dir, sessionId, modelo, agoraMs);
}

// Task 19b: a fotografia dos settings da sessão (o do usuário e os dois do
// projeto no cwd; sem cwd absoluto na entrada, o do processo, que o Claude
// Code abre no projeto), sob o session_id; o que a sessão já tem fica.
// Exceção (o hash, a casa que não se lê) ou gravação que falha: 'erro'
// config-foto, e o SessionStart segue igual.
async function fotografarConfig({ entrada, dir, sessionId, agoraMs }) {
  const foto = await import('../guarda/config-base.js');
  const cwd = typeof entrada.cwd === 'string' && path.isAbsolute(entrada.cwd) ? entrada.cwd : process.cwd();
  let casa = null;
  try { casa = os.homedir(); } catch { /* sem casa: o do usuário só pelo CLAUDE_CONFIG_DIR */ }
  const arquivos = foto.settingsDaSessao({ cwd, configDir: process.env.CLAUDE_CONFIG_DIR, casa });
  if (!foto.fotografar(dir, sessionId, arquivos, agoraMs).ok) (await import('../guarda/registros.js')).anexarEvento(dir, 'erro', 'config-foto', agoraMs);
}

// A linha de consumo e o aviso da janela de trabalho inválida (v0.6.0: a conta
// fica nas 168 h). P-b: fora da janela, com o uso subindo nas últimas 2 h, a
// cauda de 7d projeta em relógio; qualquer falha deixa a janela.
async function linhaDeConsumo({ dir, agoraMs, linhas, est, plano }) {
  const lido = est.lerJson(path.join(dir, est.ARQ_ESTADO));
  const estado = lido.ok ? est.validarEstado(lido.valor, agoraMs) : null;
  const { janela, aviso } = await tentar(async () => (await import('../janela.js')).lerJanela(dir), { janela: null, aviso: null });
  const trabalho = await tentar(
    async () => (await import('../previsao.js')).trabalhoDaProjecao({ historico: estado?.historico, agoraMs, trabalho: janela }),
    janela,
  );
  return { consumo: linhas.linhaEstado(est.leiturasComPiso(estado, agoraMs), agoraMs, est.ultimaLeitura(estado, agoraMs), plano, janela, trabalho), avisoJanela: aviso };
}

// Os avisos e as linhas opcionais, na ordem em que saem. Cada um põe o que tem
// a dizer em `aoUsuario` (systemMessage) ou em `aoClaude` (contexto); um que
// falha só tira a própria linha (tentar).
const OPCIONAIS = [
  // Spec roteamento §2: a regra curta vai sempre. v0.6.0: com a paleta efetiva
  // (padrão + `agentes` do config.json); os avisos da config vão ao usuário.
  async function regraDoRoteamento({ dir, aoUsuario, aoClaude }) {
    const [{ linhasRegra }, { paletaEfetiva }, { lerAgentes, resumirAvisos }] = await Promise.all([import('../roteamento/regra.js'), import('../agentes/paleta.js'), import('../agentes/config.js').catch(() => ({ lerAgentes: () => ({ agentes: {}, avisos: [] }), resumirAvisos: (a) => a }))]);
    const { agentes, avisos } = lerAgentes(dir);
    aoUsuario.push(...resumirAvisos(avisos));
    aoClaude.push(...linhasRegra(paletaEfetiva(agentes)));
  },
  // As subidas de agente aprovadas pelo usuário (roteamento.subir): o Claude
  // passa o model no despacho, e a N2 não o nega.
  async function subidasDeAgente({ dir, aoClaude }) {
    const { subir } = (await import('../roteamento/config.js')).lerConfigRoteamento(dir).config;
    const pares = Object.entries(subir).map(([a, f]) => `${a} com model: ${f}`);
    if (pares.length > 0) aoClaude.push(`hadouken: modelo que o usuário escolheu para estes agentes, informado no despacho: ${pares.join('; ')}.`);
  },
  // Spec v0.5.5 §6.G e §6.H: versão abaixo do suportado e conflito com outro
  // plugin (conflitos.json, do coletor), uma vez por combinação.
  async function compatibilidade({ entrada, dir, agoraMs, tetos, painelPendente, aoUsuario }) {
    const aviso = await tetos.rodar('versao', async () => {
      const { configSaude } = await import('../config/ler.js');
      const versaoClaude = typeof entrada.version === 'string' ? entrada.version : process.env.CLAUDE_CODE_VERSION;
      return (await import('../saude/aviso-compat.js')).avisoCompat({
        dir, agoraMs, raizPlugin: process.env.CLAUDE_PLUGIN_ROOT, versaoClaude, config: configSaude(dir), painelPendente,
      });
    });
    if (typeof aviso === 'string') aoUsuario.push(aviso);
  },
  // Spec v0.5.5 §6.J: o resumo de economia, no primeiro SessionStart da
  // semana ISO.
  async function economiaDaSemana({ dir, agoraMs, tetos, aoUsuario }) {
    const linha = await tetos.rodar('economia', async () => {
      const { configSaude } = await import('../config/ler.js');
      return (await import('../saude/economia.js')).linhaDaSemana({ dir, agoraMs, config: configSaude(dir) });
    });
    if (typeof linha === 'string') aoUsuario.push(linha);
  },
  // Spec v0.5.5 §6.E: o aviso único do que o coletor reparou. No caso de
  // sempre (nada reparado) custa um stat; o módulo só carrega quando há aviso.
  async function reparos({ dir, aoUsuario }) {
    if (!fs.existsSync(path.join(dir, 'reparos-avisar.json'))) return;
    const aviso = (await import('../saude/reparo.js')).avisoReparos(dir);
    if (typeof aviso === 'string') aoUsuario.push(aviso);
  },
  // Spec v0.7.0 §3.5 (R-E3): o que afrouxou a config desde a última sessão, só
  // ao usuário, em toda sessão enquanto o aviso existir. Este hook só lê: quem
  // consome é a pessoa abrindo o /hadouken:config (digitado ou painel), nunca uma
  // sessão sem pessoa (-p, SDK, agendada). Sem aviso custa um lstat (pega também
  // link solto); o módulo só carrega quando há.
  async function configAfrouxada({ dir, aoUsuario }) {
    if (fs.lstatSync(path.join(dir, 'config-afrouxada-avisar.json'), { throwIfNoEntry: false }) === undefined) return;
    const aviso = (await import('../config/afrouxada.js')).avisoAfrouxadas(dir);
    if (typeof aviso === 'string') aoUsuario.push(aviso);
  },
  // O teto que desligou uma parte neste hook avisa já.
  async function partesDesligadas({ saude, aoUsuario }) {
    aoUsuario.push(...await saude.avisosDoTeto());
  },
  // v0.5.7: esta sessão roda uma versão que já não é a instalada.
  async function versaoAntiga({ instalacao, raizEmUso, raizSessao, aoUsuario }) {
    if (instalacao === null || raizEmUso === raizSessao) return;
    const linha = instalacao.linhaSessaoAntiga(instalacao.versaoDe(raizSessao), instalacao.versaoDe(raizEmUso));
    if (linha !== null) aoUsuario.push(linha);
  },
  // v0.8.0: compactações repetidas (saude/contexto.js).
  async function compactacoes({ entrada, dir, sessionId, agoraMs, aoUsuario }) {
    if (entrada.source !== 'compact' || !(await import('../config/ler.js')).avisarCompactacoes(dir)) return;
    const aviso = (await import('../saude/contexto.js')).avisoContexto({ dir, sessionId, agoraMs, cwd: entrada.cwd });
    if (aviso !== null) aoUsuario.push(aviso);
  },
  // v0.8.0, fatia 9: no máximo uma dica de boas práticas por sessão. Depois de
  // um resumo não: ali já sai o aviso do contexto.
  async function dica({ entrada, dir, sessionId, agoraMs, aoUsuario }) {
    if (entrada.source === 'compact' || !(await import('../config/ler.js')).mostrarDicas(dir)) return;
    const { modeloDaSessao } = await import('../guarda/registros.js');
    const texto = (await import('../dicas.js')).dicaDaSessao({ dir, sessionId, agoraMs, cwd: entrada.cwd, modelo: modeloDaSessao(dir, sessionId, agoraMs) });
    if (texto !== null) aoUsuario.push(texto);
  },
  // v0.8.0, fatia 7: os pedidos do usuário, relidos do transcript desta
  // conversa, de volta ao contexto; por último, porque ocupa o que sobrou.
  // 9.800: a folga até o teto de 10.000 caracteres que o Claude Code dá ao
  // additionalContext de cada hook.
  async function pedidosDoUsuario({ entrada, dir, aoClaude }) {
    if (entrada.source !== 'compact' || !(await import('../config/ler.js')).devolverPedidos(dir)) return;
    const { blocoPedidos, prazoDaLeitura } = await import('../saude/pedidos.js');
    const bloco = blocoPedidos({ transcript: entrada.transcript_path, teto: 9800 - aoClaude.join('\n').length, prazoMs: prazoDaLeitura(performance.now()) });
    if (bloco !== null) aoClaude.push(bloco);
  },
];

// Depois da saída: com o aprendizado ligado, a vida do Collector e o passo;
// desligado, só para um coletor que sobrou.
async function seguirAprendizado({ entrada, dir, sessionId, agoraMs, apr, aprendizadoLigado }) {
  if (aprendizadoLigado) (await import('../aprendizado/passo.js')).depoisDoInicio({ dir, sessionId, source: entrada.source, agoraMs });
  else if (apr !== null && pidDeColetor(apr.caminhos(dir).pid)) (await import('../aprendizado/passo.js')).pararSemLigado({ dir, agoraMs });
}

rodarHook(async (entrada) => {
  if (entrada === null || !Object.hasOwn(entrada, 'session_id')) return;
  const sessionId = entrada.session_id;
  if (!idValido(sessionId)) return;
  // Spec v0.4.0 §10, item 3: dentro de um subagente (o SessionStart:compact
  // dele chega com o session_id da mãe), nada. Nem registro, nem shims, nem
  // linha, nem modelo: o `model` ali é o do subagente, e gravá-lo como o da
  // sessão soltaria a P2 e a P3 numa sessão Fable.
  if (dentroDeSubagente(entrada)) return;
  const dir = dirDados();
  if (dir === null) return;
  const agoraMs = Date.now();
  await tentar(async () => (await import('../idioma.js')).descobrirIdioma(dir));
  const sessao = { entrada, dir, sessionId, agoraMs };
  const registro = registrarSessao(sessionId, agoraMs);
  await falharAberto(dir, 'SessionStart', agoraMs, () => marcarGuarda(sessao));
  await falharAberto(dir, 'config-foto', agoraMs, () => fotografarConfig(sessao));
  const [{ sincronizarShims }, est, linhas, instalacao] = await Promise.all([
    import('../shim.js'),
    import('../estado.js'),
    import('./linha-estado.js'),
    import('../instalacao.js').catch(() => null),
  ]);
  const plano = await import('../conta/plano.js').then((m) => m.planoEfetivo(dir), () => null);
  // v0.5.7: atalhos e extensão seguem a versão registrada no Claude Code, não
  // a desta sessão; uma sessão aberta antes da atualização (retomada,
  // compactação) não os puxa mais para trás.
  const raizSessao = process.env.CLAUDE_PLUGIN_ROOT;
  const raizEmUso = instalacao === null ? raizSessao : instalacao.raizEmUso(raizSessao);
  const shims = sincronizarShims(raizEmUso);
  const { consumo, avisoJanela } = await linhaDeConsumo({ dir, agoraMs, linhas, est, plano });
  const aoUsuario = [consumo];
  if (!registro.ok) aoUsuario.push(linhas.linhaSemRegistro(registro.motivo));
  if (!shims.ok) aoUsuario.push(linhas.linhaShimIndisponivel(shims.motivo));
  // v0.5.2: a instalação do item do VS Code falhou e a versão atual não está
  // instalada: uma linha com o motivo e o conserto (rótulos fixos). Com
  // HADOUKEN_SEM_PAINEL=1, nada.
  const comPainel = process.env.HADOUKEN_SEM_PAINEL !== '1';
  const falhaDoPainel = comPainel ? await tentar(async () => (await import('../painel/falha.js')).falhaPendente({ dir, raizPlugin: raizEmUso })) : null;
  if (falhaDoPainel !== null) await tentar(() => aoUsuario.push(linhas.linhaPainel(falhaDoPainel)));
  // Aprendizado (spec aprendizado §4.6, §11, R13): arquivos.js é leve;
  // passo.js só carrega com o aprendizado ligado. Um import que falha não
  // tira a linha de consumo: segue como desligado.
  const apr = await tentar(() => import('../aprendizado/arquivos.js'));
  const aprendizadoLigado = apr !== null && apr.ligadoExiste(dir);
  const tetos = await abrirTetosDoHook(dir, agoraMs);
  const aprendizado = aprendizadoLigado
    ? await tentar(() => tetos.rodar('aprendizado', async () => (await import('../aprendizado/passo.js')).linhasDoInicio({ dir, agoraMs }))) ?? []
    : [];
  const saude = await lerSaudeDoHook({ dir, sessionId, agoraMs, tetos, dirProjeto: typeof entrada.cwd === 'string' ? entrada.cwd : undefined });
  const aoClaude = saude.claude === null ? [] : [saude.claude];
  // A linha de retomada: spec v0.4.0 §10, item 11 (ao retomar com o cache expirado).
  aoUsuario.push(...[linhas.linhaRetomada(entrada), avisoJanela, ...aprendizado, saude.usuario].filter(textoCheio));
  const ctx = { ...sessao, aoUsuario, aoClaude, tetos, saude, instalacao, raizSessao, raizEmUso, painelPendente: falhaDoPainel !== null };
  for (const opcional of OPCIONAIS) await tentar(() => opcional(ctx));
  emitirPartes('SessionStart', aoUsuario, aoClaude);
  await tentar(async () => (await import('../idioma.js')).guardarIdiomaDoSistema(dir));
  // Fora do teto de tempo: roda no máximo uma vez por hora, até a versão entrar,
  // e a pausa de 24 h atrasava a atualização da extensão.
  if (shims.ok && comPainel) await dispararPainel(dir, agoraMs, raizEmUso);
  if (shims.ok) await acompanharEditores(dir, agoraMs, raizEmUso);
  tetos.fechar();
  await saude.depois();
  // O passo registra os próprios erros; um import que falha só pula o passo.
  await tentar(() => seguirAprendizado({ ...sessao, apr, aprendizadoLigado }));
}, undefined, undefined, undefined, { prazoMs: 4000 });
