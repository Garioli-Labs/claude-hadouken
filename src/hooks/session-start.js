import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rodarHook, emitirContexto, emitirJson, falharAberto, dentroDeSubagente } from './comum.js';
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
// session_id ausente ou inválido, ou sem diretório de dados: nenhum registro,
// nenhuma linha, nenhuma escrita. O mesmo dentro de um subagente
// (dentroDeSubagente, spec v0.4.0 §10, item 3).
//
// Texto injetado (spec 8.1, S1): só números validados, horários formatados e
// rótulos fixos de linha-estado.js. Nada de estado.json, do stdin, do
// ambiente ou de um motivo de erro entra como texto.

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
    // Caminho rápido do dia a dia: versão já instalada. Duas leituras de JSON
    // pequenas, com o estado.js que este hook já carregou, e nada do
    // instalador (vsix, zlib) entra no processo.
    const { lerJson } = await import('../estado.js');
    const plugin = lerJson(path.join(raiz, '.claude-plugin', 'plugin.json'), 64 * 1024);
    const instalado = lerJson(path.join(dir, 'painel', 'instalado.json'), 4 * 1024);
    const versaoDe = (r) => (r.ok && r.valor !== null && typeof r.valor === 'object' && typeof r.valor.versao === 'string' ? r.valor.versao : null);
    const atual = plugin.ok && plugin.valor !== null && typeof plugin.valor === 'object' && typeof plugin.valor.version === 'string' ? plugin.valor.version : null;
    if (atual !== null && versaoDe(instalado) === atual) return;
    const { marcarTentativa, precisaInstalar, versaoDoPlugin } = await import('../painel/instalar-painel.js');
    const versao = versaoDoPlugin(raiz);
    if (versao === null || !precisaInstalar({ dir, versao, agoraMs })) return;
    if (!marcarTentativa({ dir, agoraMs }).ok) return;
    const filho = spawn(process.execPath, [path.join(raiz, 'src', 'cli.js'), 'painel', 'instalar'], {
      cwd: dir,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      env: { ...process.env, CLAUDE_PLUGIN_ROOT: raiz },
    });
    filho.on('error', () => {});
    filho.unref();
  } catch {
    // sem painel nesta sessão; a barra e o contexto não mudam
  }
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
  const registro = registrarSessao(sessionId, agoraMs);
  // Spec v0.4.0 §4.3 e §11: a marca "sessão com a guarda" e o modelo da
  // sessão (o campo model do SessionStart, quando vier). Uma exceção aqui
  // registra 'erro' e não tira a linha de consumo nem os shims (§4.5). A
  // marca que não grava (marcarSessao devolve ok false, sem lançar; ex.:
  // guarda-sessoes como arquivo) também vira 'erro', e o modelo segue.
  await falharAberto(dir, 'SessionStart', agoraMs, async () => {
    const reg = await import('../guarda/registros.js');
    if (!reg.marcarSessao(dir, sessionId).ok) reg.anexarEvento(dir, 'erro', 'SessionStart', agoraMs);
    const modelo = reg.normalizarModelo(entrada.model);
    if (modelo !== null) reg.gravarModeloSessao(dir, sessionId, modelo, agoraMs);
  });
  // Task 19b: a fotografia dos settings da sessão (o do usuário e os dois do
  // projeto no cwd; sem cwd absoluto na entrada, o do processo, que o Claude
  // Code abre no projeto), sob o session_id; o que a sessão já tem fica.
  // Exceção (o hash, a casa que não se lê) ou gravação que falha: 'erro'
  // config-foto, e o SessionStart segue igual.
  await falharAberto(dir, 'config-foto', agoraMs, async () => {
    const foto = await import('../guarda/config-base.js');
    const cwd = typeof entrada.cwd === 'string' && path.isAbsolute(entrada.cwd) ? entrada.cwd : process.cwd();
    let casa = null;
    try { casa = os.homedir(); } catch { /* sem casa: o do usuário só pelo CLAUDE_CONFIG_DIR */ }
    const arquivos = foto.settingsDaSessao({ cwd, configDir: process.env.CLAUDE_CONFIG_DIR, casa });
    if (!foto.fotografar(dir, sessionId, arquivos, agoraMs).ok) (await import('../guarda/registros.js')).anexarEvento(dir, 'erro', 'config-foto', agoraMs);
  });
  const [{ sincronizarShims }, { ARQ_ESTADO, lerJson, validarEstado, leiturasComPiso, ultimaLeitura }, linhas, instalacao] = await Promise.all([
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
  const lido = lerJson(path.join(dir, ARQ_ESTADO));
  const estado = lido.ok ? validarEstado(lido.valor, agoraMs) : null;
  // v0.6.0: a janela de trabalho do config.json; inválida, o aviso vai ao
  // usuário (aoUsuario, abaixo) e a conta fica nas 168 h.
  let janela = { janela: null, aviso: null };
  try {
    janela = (await import('../janela.js')).lerJanela(dir);
  } catch { /* sem janela nesta sessão: 168 h */ }
  // P-b: fora da janela, com o uso subindo nas últimas 2 h, a cauda de 7d
  // projeta em relógio; qualquer falha deixa a janela.
  let trabalhoProjecao = janela.janela;
  try {
    trabalhoProjecao = (await import('../previsao.js')).trabalhoDaProjecao({ historico: estado?.historico, agoraMs, trabalho: janela.janela });
  } catch { /* a janela */ }
  // v0.8.0: `manutencao` (consumo, shims, registro, painel) vai só ao usuário;
  // `saida` é o contexto do Claude.
  const saida = [];
  const manutencao = [linhas.linhaEstado(leiturasComPiso(estado, agoraMs), agoraMs, ultimaLeitura(estado, agoraMs), plano, janela.janela, trabalhoProjecao)];
  if (!registro.ok) manutencao.push(linhas.linhaSemRegistro(registro.motivo));
  if (!shims.ok) manutencao.push(linhas.linhaShimIndisponivel(shims.motivo));
  // v0.5.2: a instalação do item do VS Code falhou e a versão atual não está
  // instalada: uma linha com o motivo e o conserto (rótulos fixos). Com
  // HADOUKEN_SEM_PAINEL=1, nada. Um import que falha só tira a linha.
  let painelPendente = false;
  if (process.env.HADOUKEN_SEM_PAINEL !== '1') {
    try {
      const motivo = (await import('../painel/falha.js')).falhaPendente({ dir, raizPlugin: raizEmUso });
      painelPendente = motivo !== null;
      if (motivo !== null) manutencao.push(linhas.linhaPainel(motivo));
    } catch { /* sem a linha do painel nesta sessão */ }
  }
  // Aprendizado (spec aprendizado §4.6, §11, R13): arquivos.js é leve;
  // passo.js só carrega com o aprendizado ligado. Um import que falha não
  // tira a linha de consumo: segue como desligado.
  let apr = null;
  try {
    apr = await import('../aprendizado/arquivos.js');
  } catch { /* sem aprendizado nesta sessão */ }
  const aprendizadoLigado = apr !== null && apr.ligadoExiste(dir);
  // Spec v0.5.5 §6.F: as partes opcionais passam pelo teto de tempo. Sem o
  // módulo, roda tudo como antes.
  let tetos = { rodar: async (_nome, fn) => fn(), fechar: () => {}, novas: () => [] };
  try {
    tetos = (await import('../saude/tetos.js')).abrirTetos(dir, agoraMs);
  } catch { /* sem teto nesta sessão */ }
  let aprendizado = [];
  if (aprendizadoLigado) {
    try {
      aprendizado = (await tetos.rodar('aprendizado', async () => (await import('../aprendizado/passo.js')).linhasDoInicio({ dir, agoraMs }))) ?? [];
    } catch { /* sem linha do aprendizado nesta sessão */ }
  }
  // Spec v0.5.5 §6.B e §6.C: avisos da saúde e, com o modo leve ligado, a
  // orientação de trabalho leve; o coletor é disparado depois da saída.
  let saude = { claude: null, usuario: null, depois: () => {} };
  let hookSaude = null;
  try {
    hookSaude = await import('../saude/hook.js');
    saude = await hookSaude.saudeNoHook({ dir, sessionId, agoraMs, tetos, dirProjeto: typeof entrada.cwd === 'string' ? entrada.cwd : undefined });
  } catch { /* sem saúde nesta sessão */ }
  if (saude.claude !== null) saida.push(saude.claude);
  // Ao usuário, fora do contexto do Claude (systemMessage): o consumo e a
  // manutenção, a linha de retomada (spec v0.4.0 §10, item 11: ao retomar com o cache expirado) e
  // as do aprendizado (R13).
  const retomada = linhas.linhaRetomada(entrada);
  const aoUsuario = [...manutencao, retomada, janela.aviso, ...aprendizado, saude.usuario].filter((x) => typeof x === 'string' && x.length > 0);
  // Spec roteamento §2: a regra curta vai sempre, por último; um import que
  // falha só a tira.
  try {
    const [{ linhasRegra }, { paletaEfetiva }, { lerAgentes, resumirAvisos }] = await Promise.all([import('../roteamento/regra.js'), import('../agentes/paleta.js'), import('../agentes/config.js').catch(() => ({ lerAgentes: () => ({ agentes: {}, avisos: [] }), resumirAvisos: (a) => a }))]);
    // v0.6.0: a paleta efetiva (padrão + `agentes` do config.json); os avisos
    // da config vão ao usuário, fora do contexto do Claude.
    const { agentes, avisos } = lerAgentes(dir);
    aoUsuario.push(...resumirAvisos(avisos));
    saida.push(...linhasRegra(paletaEfetiva(agentes)));
  } catch { /* sem a regra nesta sessão */ }
  // As subidas de agente aprovadas pelo usuário (roteamento.subir): o Claude
  // passa o model no despacho, e a N2 não o nega.
  try {
    const { subir } = (await import('../roteamento/config.js')).lerConfigRoteamento(dir).config;
    const pares = Object.entries(subir).map(([a, f]) => `${a} com model: ${f}`);
    if (pares.length > 0) saida.push(`hadouken: modelo que o usuário escolheu para estes agentes, informado no despacho: ${pares.join('; ')}.`);
  } catch { /* sem a linha nesta sessão */ }
  // Spec v0.5.5 §6.G e §6.H: versão abaixo do suportado e conflito com outro
  // plugin (conflitos.json, do coletor), ao usuário, uma vez por combinação.
  try {
    const aviso = await tetos.rodar('versao', async () => {
      const { configSaude } = await import('../config/ler.js');
      const versaoClaude = typeof entrada.version === 'string' ? entrada.version : process.env.CLAUDE_CODE_VERSION;
      return (await import('../saude/aviso-compat.js')).avisoCompat({
        dir, agoraMs, raizPlugin: process.env.CLAUDE_PLUGIN_ROOT, versaoClaude, config: configSaude(dir), painelPendente,
      });
    });
    if (typeof aviso === 'string') aoUsuario.push(aviso);
  } catch { /* sem o aviso nesta sessão */ }
  // Spec v0.5.5 §6.J: o resumo de economia, no primeiro SessionStart da
  // semana ISO, ao usuário.
  try {
    const linha = await tetos.rodar('economia', async () => {
      const { configSaude } = await import('../config/ler.js');
      return (await import('../saude/economia.js')).linhaDaSemana({ dir, agoraMs, config: configSaude(dir) });
    });
    if (typeof linha === 'string') aoUsuario.push(linha);
  } catch { /* sem o resumo nesta sessão */ }
  // Spec v0.5.5 §6.E: o aviso único do que o coletor reparou. No caso de
  // sempre (nada reparado) custa um stat; o módulo só carrega quando há aviso.
  try {
    if (fs.existsSync(path.join(dir, 'reparos-avisar.json'))) {
      const aviso = (await import('../saude/reparo.js')).avisoReparos(dir);
      if (typeof aviso === 'string') aoUsuario.push(aviso);
    }
  } catch { /* fica para a próxima sessão */ }
  // Spec v0.7.0 §3.5 (R-E3): o que afrouxou a config desde a última sessão, só
  // ao usuário, em toda sessão enquanto o aviso existir. Este hook só lê: quem
  // consome é a pessoa abrindo o /hadouken:config (digitado ou painel), nunca uma
  // sessão sem pessoa (-p, SDK, agendada). Sem aviso custa um lstat (pega também
  // link solto); o módulo só carrega quando há.
  try {
    if (fs.lstatSync(path.join(dir, 'config-afrouxada-avisar.json'), { throwIfNoEntry: false }) !== undefined) {
      const aviso = (await import('../config/afrouxada.js')).avisoAfrouxadas(dir);
      if (typeof aviso === 'string') aoUsuario.push(aviso);
    }
  } catch { /* fica para a próxima sessão */ }
  // O teto que desligou o aprendizado ou o coletor neste hook avisa já; o do
  // painel, que roda depois da saída, fica no evento 'reparo' e no
  // /hadouken:saude.
  if (hookSaude !== null) aoUsuario.push(...await hookSaude.avisosDoTeto(tetos));
  // v0.5.7: esta sessão roda uma versão que já não é a instalada.
  if (instalacao !== null && raizEmUso !== raizSessao) {
    try {
      const linha = instalacao.linhaSessaoAntiga(instalacao.versaoDe(raizSessao), instalacao.versaoDe(raizEmUso));
      if (linha !== null) aoUsuario.push(linha);
    } catch { /* sem a linha nesta sessão */ }
  }
  // v0.8.0: compactações repetidas, só ao usuário (saude/contexto.js).
  try {
    if (entrada.source === 'compact' && (await import('../config/ler.js')).avisarCompactacoes(dir)) {
      const aviso = (await import('../saude/contexto.js')).avisoContexto({ dir, sessionId, agoraMs, cwd: entrada.cwd });
      if (aviso !== null) aoUsuario.push(aviso);
    }
  } catch { /* sem o aviso nesta sessão */ }
  // v0.8.0, fatia 9: no máximo uma dica de boas práticas por sessão, só ao
  // usuário. Depois de um resumo não: ali já sai o aviso do contexto.
  try {
    if (entrada.source !== 'compact' && (await import('../config/ler.js')).mostrarDicas(dir)) {
      const { modeloDaSessao } = await import('../guarda/registros.js');
      const dica = (await import('../dicas.js')).dicaDaSessao({ dir, sessionId, agoraMs, cwd: entrada.cwd, modelo: modeloDaSessao(dir, sessionId, agoraMs) });
      if (dica !== null) aoUsuario.push(dica);
    }
  } catch { /* sem a dica nesta sessão */ }
  // v0.8.0, fatia 7: os pedidos do usuário, relidos do transcript desta
  // conversa, de volta ao contexto. 9.800: a folga até o teto de 10.000
  // caracteres que o Claude Code dá ao additionalContext de cada hook.
  try {
    if (entrada.source === 'compact' && (await import('../config/ler.js')).devolverPedidos(dir)) {
      const bloco = (await import('../saude/pedidos.js')).blocoPedidos({ transcript: entrada.transcript_path, teto: 9800 - saida.join('\n').length });
      if (bloco !== null) saida.push(bloco);
    }
  } catch { /* sem os pedidos nesta sessão */ }
  if (aoUsuario.length === 0) emitirContexto('SessionStart', saida.join('\n'));
  else if (saida.length === 0) emitirJson({ systemMessage: aoUsuario.join('\n') });
  else emitirJson({ systemMessage: aoUsuario.join('\n'), hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: saida.join('\n') } });
  if (shims.ok && process.env.HADOUKEN_SEM_PAINEL !== '1') await tetos.rodar('painel', () => dispararPainel(dir, agoraMs, raizEmUso));
  tetos.fechar();
  await saude.depois();
  if (aprendizadoLigado) {
    try {
      (await import('../aprendizado/passo.js')).depoisDoInicio({ dir, sessionId, source: entrada.source, agoraMs });
    } catch { /* o passo registra os próprios erros; um import que falha só pula o passo */ }
  } else if (apr !== null && pidDeColetor(apr.caminhos(dir).pid)) {
    try {
      (await import('../aprendizado/passo.js')).pararSemLigado({ dir, agoraMs });
    } catch { /* melhor esforço: a próxima sessão tenta de novo */ }
  }
}, undefined, undefined, undefined, { prazoMs: 4000 });
