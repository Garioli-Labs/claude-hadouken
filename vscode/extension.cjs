'use strict';

// Extensão do painel no VS Code (spec E4, Task 4): um item na barra de status
// com 5h, semana e Fable, sem webview e sem dependências. A extensão é fina: a
// lógica mora no plugin (src/uso/painel.js), carregada pelo shim estável
// <dirDados>/bin/painel.mjs que o SessionStart mantém (sincronizarShims), e
// aqui só há o relógio e o desenho:
// - a cada 5 s o item é redesenhado com estadoPainel, que só lê arquivos;
// - depois do desenho, se esta janela não tem leitura em curso, pede
//   talvezAtualizar({}) sem esperar. É ele que decide se lê de fato: 30 s entre
//   leituras, uma só entre todas as janelas (trava), só com sessão ativa e
//   nunca com pouca RAM (E3). O motivo devolvido vai para o estadoPainel
//   seguinte (ultimoMotivo), que o mostra na dica;
// - o comando "Claude Hadouken: atualizar uso agora" pede
//   talvezAtualizar({ forcar: true }), que ainda respeita a trava e a pausa por
//   RAM (Foco 4), e redesenha;
// - sem o shim (nenhuma sessão do Claude Code abriu com o plugin nesta
//   máquina, ou a pasta de dados é inválida), o item diz "abra uma sessão do
//   Claude Code" e o import só é tentado de novo depois de 60 s; o comando
//   manual tenta na hora (Foco 5). Um painel que lança é descartado e
//   recarregado pela mesma regra (plugin atualizado com a janela aberta).
// Spec v0.5.3 VS Code §3: com o shim novo (painel-api.js), o item traz a logo
// animada no começo (no mesmo item desde a v0.5.7, na cor do texto da barra,
// para aparecer em qualquer tema), segmentos de energia no lugar das
// porcentagens soltas e a seta da versão nova; o clique abre a janela. Um
// shim velho, só com estadoPainel e talvezAtualizar, segue como antes:
// `$(pulse)` e o clique atualiza o uso (foco 1).
// Nenhum callback lança: tudo fica em try/catch, e nenhuma promessa fica sem
// tratamento. CommonJS, porque o VS Code carrega a extensão com require; o
// ESM do plugin entra por import() dinâmico.

const vscode = require('vscode');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  NOME_CONTA, PASTA_CONTAS, COMPLETO_WIN, apiDe, barraSaudeValida, chamar, completo, contaValida, criarCarregador, criarGravador, dirDados,
  estadoDaTela, estadoValido, idiomaDoPlugin, mensagemValida, objetoSimples, versoesDe,
} = require('./nucleo.cjs');

const RELOGIO_MS = 5_000;
// No máximo um pedido de leitura a cada 30 s por janela, diga o painel o que
// disser: se a gravação do uso-oficial.json falhar (disco cheio), a recência
// gravada não segura o próximo tique, e sem este piso cada tique de 5 s
// rodaria outro `claude` (E3, RAM).
const PEDIDO_MIN_MS = 30_000;
const COMANDO = 'claudeHadouken.atualizarUso';

// O que a extensão mostra, no idioma da pessoa (v1.0.1). Os dois objetos têm as
// mesmas chaves.
const TEXTOS = Object.freeze({
  pt: Object.freeze({
    semModulo: '$(pulse) Hadouken: abra uma sessão do Claude Code',
    semLeitura: 'Hadouken: sem leitura',
    nomeItem: 'Claude Hadouken: uso',
    semana: 'sem',
    conta: (nome, comando) => `**Conta:** ${nome} · [trocar](command:${comando})`,
    principal: 'Principal',
    itemDesconhecido: 'item desconhecido',
    versaoNova: (v) => `hadouken ${v} disponível`,
    atualizar: 'Atualizar',
    depois: 'Depois',
    abraPasta: 'Abra uma pasta nesta janela para escolher a conta do Claude dela.',
    novaConta: '$(add) Nova conta…',
    estaJanela: 'esta janela',
    qualConta: 'Conta do Claude nesta janela',
    nomeDaConta: 'Nome da conta (ex.: Trabalho)',
    nomeInvalido: 'Use letras, números e espaços, até 32 (e não "Principal").',
    nomeRepetido: 'Já existe uma conta com esse nome.',
    noGit: 'O .vscode/settings.json deste projeto está no git, e a pasta da conta fica gravada nele. Se não quiser compartilhar, ponha-o no .gitignore.',
    continuar: 'Continuar',
    contaDaJanela: (nome) => `Conta desta janela: ${nome}. Sessões novas do Claude Code usam ela; feche e reabra as que estão abertas.`,
    contaCriada: (nome) => `Conta ${nome} criada. No terminal que abriu, o hadouken se instala nela e o claude abre: digite /login e entre com a conta ${nome}. Uma vez só.`,
  }),
  en: Object.freeze({
    semModulo: '$(pulse) Hadouken: open a Claude Code session',
    semLeitura: 'Hadouken: no reading',
    nomeItem: 'Claude Hadouken: usage',
    semana: 'week',
    conta: (nome, comando) => `**Account:** ${nome} · [switch](command:${comando})`,
    principal: 'Main',
    itemDesconhecido: 'unknown setting',
    versaoNova: (v) => `hadouken ${v} is available`,
    atualizar: 'Update',
    depois: 'Later',
    abraPasta: 'Open a folder in this window to choose its Claude account.',
    novaConta: '$(add) New account…',
    estaJanela: 'this window',
    qualConta: 'Claude account for this window',
    nomeDaConta: 'Account name (e.g. Work)',
    nomeInvalido: 'Use letters, numbers and spaces, up to 32 (and not "principal").',
    nomeRepetido: 'An account with that name already exists.',
    noGit: 'This project’s .vscode/settings.json is in git, and the account folder is saved in it. If you don’t want to share it, add it to .gitignore.',
    continuar: 'Continue',
    contaDaJanela: (nome) => `Account for this window: ${nome}. New Claude Code sessions use it; close and reopen the ones that are open.`,
    contaCriada: (nome) => `Account ${nome} created. In the terminal that opened, hadouken installs into it and claude starts: type /login and sign in with the ${nome} account. Just once.`,
  }),
});
const COR = Object.freeze({ __proto__: null, aviso: 'statusBarItem.warningBackground', erro: 'statusBarItem.errorBackground' });
const COMANDO_JANELA = 'claudeHadouken.abrirJanela';

// 5 quadros a 120 ms, em loop (v0.5.7); nada com movimento reduzido ou
// painel.animarLogo false.
const QUADROS = Object.freeze(['$(hadouken-0)', '$(hadouken-1)', '$(hadouken-2)', '$(hadouken-3)', '$(hadouken-4)']);
const QUADRO_MS = 120;
const quadros = () => [...QUADROS];

// Barra de vida: 8 segmentos, em meios (55% são 4 cheios, 1 meio e 3 vazios).
const SEGMENTOS = 8;
function segmentos(pct) {
  if (typeof pct !== 'number' || !Number.isFinite(pct)) return null;
  const meios = Math.round((Math.min(100, Math.max(0, pct)) / 100) * SEGMENTOS * 2);
  const cheios = Math.floor(meios / 2);
  const meio = meios % 2;
  return [
    ...Array(cheios).fill('$(hadouken-seg-cheio)'),
    ...Array(meio).fill('$(hadouken-seg-meio)'),
    ...Array(SEGMENTOS - cheios - meio).fill('$(hadouken-seg-vazio)'),
  ];
}

function movimentoReduzido() {
  try {
    const v = vscode.workspace.getConfiguration('workbench').get('reduceMotion');
    return v === 'on'; // 'auto' segue o sistema, que a extensão não lê: anima (ruling: o webview respeita prefers-reduced-motion por CSS)
  } catch {
    return false;
  }
}

const CHAVE_AVISADA = 'claudeHadouken.versaoAvisada';
const CONSULTA_VERSAO_TIQUES = 120; // 10 min com o relógio de 5 s

// null: sem o plugin para dizer, vale o idioma do VS Code (sem ele, português).
let idioma = null;
function idiomaDaTela() {
  if (idioma !== null) return idioma;
  const doVsCode = vscode.env?.language;
  return typeof doVsCode !== 'string' || /^pt\b/i.test(doVsCode) ? 'pt' : 'en';
}
const tx = () => TEXTOS[idiomaDaTela()];

// Relido a cada atualização: a troca de idioma vale sem recarregar a janela.
async function lerIdioma(m) {
  idioma = await idiomaDoPlugin(m);
}

// ------------------------------------------------------- conta por janela (v0.5.9)
// Cada conta é uma pasta em ~/.claude-contas/<nome>, usada como
// CLAUDE_CONFIG_DIR. A janela guarda a escolha nas configurações do workspace
// (claudeCode.environmentVariables e terminal.integrated.env.<so>); a conta é
// só a pasta e o nome que a pessoa deu: nada de e-mail nem credencial.
const COMANDO_CONTA = 'claudeHadouken.conta';

// "Ação 2" -> "acao-2"; null para o que não serve (ou "principal").
function nomeDeConta(texto) {
  if (typeof texto !== 'string') return null;
  const n = texto.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-');
  return NOME_CONTA.test(n) && n !== 'principal' ? n : null;
}
const rotuloConta = (n) => n.charAt(0).toUpperCase() + n.slice(1).replace(/-/g, ' ');

// As variáveis do Claude Code com a conta (ou sem ela, para a Principal),
// mantendo as outras da pessoa.
function varsComConta(vars, pasta) {
  const resto = Array.isArray(vars) ? vars.filter((v) => objetoSimples(v) && v.name !== 'CLAUDE_CONFIG_DIR') : [];
  return pasta === null ? resto : [...resto, { name: 'CLAUDE_CONFIG_DIR', value: pasta }];
}
function envComConta(env, pasta) {
  const r = objetoSimples(env) ? { ...env } : {};
  delete r.CLAUDE_CONFIG_DIR;
  if (pasta !== null) r.CLAUDE_CONFIG_DIR = pasta;
  return r;
}
function pastaDaJanela(vars) {
  if (!Array.isArray(vars)) return null;
  const v = vars.find((x) => objetoSimples(x) && x.name === 'CLAUDE_CONFIG_DIR');
  return v !== undefined ? contaValida(v.value, os.homedir()) : null;
}
function listarContas(raiz) {
  try {
    return fs.readdirSync(raiz, { withFileTypes: true })
      .filter((d) => d.isDirectory() && NOME_CONTA.test(d.name) && d.name !== 'principal')
      .map((d) => d.name).sort();
  } catch {
    return [];
  }
}
// Instalador do plugin (que traz o kit) na conta nova, e o claude para o
// /login. null para uma raiz que não dá para pôr entre aspas com segurança.
function comandoNovaConta(raiz, plataforma) {
  if (typeof raiz !== 'string') return null;
  if (plataforma === 'win32') {
    if (!COMPLETO_WIN.test(raiz) || /["`$\0\r\n]/.test(raiz)) return null;
    return { shellPath: 'powershell.exe', texto: `powershell -NoProfile -ExecutionPolicy Bypass -File "${path.win32.join(raiz, 'install.ps1')}" --sim --sem-extras; claude` };
  }
  if (!raiz.startsWith('/') || /["`$\\\0\r\n]/.test(raiz)) return null;
  return { shellPath: undefined, texto: `bash "${path.posix.join(raiz, 'install.sh')}" --sim --sem-extras; claude` };
}
const soDoTerminal = () => (process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'osx' : 'linux');
// O valor do workspace e o global. O objeto do terminal é mesclado entre os
// escopos; a lista do Claude Code não: o do workspace substitui o global.
function valoresDe(cfg, chave) {
  const i = typeof cfg.inspect === 'function' ? cfg.inspect(chave) : undefined;
  return i !== undefined ? { ws: i.workspaceValue, global: i.globalValue } : { ws: cfg.get(chave), global: undefined };
}
// .vscode/settings.json versionado no git? Nunca lança; sem git, false.
function versionadoNoGit(pasta) {
  return new Promise((resolve) => {
    try {
      require('node:child_process').execFile('git', ['ls-files', '--error-unmatch', '.vscode/settings.json'], { cwd: pasta, timeout: 3_000, windowsHide: true }, (erro) => resolve(erro === null));
    } catch {
      resolve(false);
    }
  });
}

// Estado do módulo, dividido entre as ativações do mesmo processo.
const { carregar, descartar, trocarSeShimMudou, atual } = criarCarregador();
let relogio = null;

// "5h ▮▮▮▮▯▯▯▯ 55% · sem — · Fable …", com os glifos da fonte hadouken.
function textoComSegmentos(pcts) {
  const parte = (rotulo, p) => (p === null ? `${rotulo} —` : `${rotulo} ${segmentos(p).join('')} ${Math.floor(p)}%`);
  const partes = [parte(tx().semana, pcts.d7), parte('Fable', pcts.fable)];
  return (pcts.h5 === undefined ? partes : [parte('5h', pcts.h5), ...partes]).join(' · ');
}

function activate(ctx) {
  try {
    const item = vscode.window.createStatusBarItem('claudeHadouken.uso', vscode.StatusBarAlignment.Right, 100);
    item.name = tx().nomeItem;
    item.command = COMANDO;
    item.text = tx().semModulo;
    item.show();
    ctx.subscriptions.push(item);
    let ativo = true;
    let ultimoMotivo;
    let leitura = null;
    let proximoPedidoEm = 0;
    // A logo vai no começo do próprio item (v0.5.7), na cor do texto da barra,
    // e gira os quadros sem parar, como um gif; parada no quadro 0 com
    // movimento reduzido, painel.animarLogo false ou a janela sem foco.
    let comLogo = false;
    let textoBase = tx().semModulo;
    let quadro = 0;
    let reduzido = movimentoReduzido();
    let animarLigado = true;
    let versaoNova = null;
    let versaoInstalada = null;
    let saudeBarra = null;
    // Conta desta janela: o nome, '' para a Principal, ou null quando só existe ela.
    let contaNome = null;
    const contaDaTela = () => (contaNome === null || contaNome === '' ? tx().principal : rotuloConta(contaNome));
    // A janela (§4): uma só.
    let janela = null;
    let terminal = null;
    let tiquesDeConsulta = 0;

    const pintar = () => {
      try { item.text = comLogo ? `${QUADROS[quadro]} ${textoBase}` : textoBase; } catch { /* item já descartado */ }
    };
    const animacao = setInterval(() => {
      if (!ativo || !comLogo) return;
      const parado = !animarLigado || reduzido || vscode.window.state?.focused === false;
      const proximo = parado ? 0 : (quadro + 1) % QUADROS.length;
      if (proximo === quadro) return;
      quadro = proximo;
      pintar();
    }, QUADRO_MS);

    // Versão e configuração do shim novo. Nunca rejeita.
    const lerExtras = async (m) => {
      const api = apiDe(m);
      const [ver, cfg, barra] = await Promise.all([
        api.versao ? chamar(m, 'estadoVersao') : null,
        api.janela ? chamar(m, 'lerConfiguracao') : null,
        chamar(m, 'barraSaude'),
      ]);
      if (!ativo) return;
      saudeBarra = barraSaudeValida(barra);
      ({ nova: versaoNova, instalada: versaoInstalada } = versoesDe(ver));
      const itens = cfg !== null && typeof cfg === 'object' && Array.isArray(cfg.itens) ? cfg.itens : [];
      animarLigado = itens.find((i) => i !== null && typeof i === 'object' && i.id === 'painel.animarLogo')?.valor !== false;
      reduzido = movimentoReduzido();
    };

    // Desenha com o painel `m` (null: sem módulo). Nunca lança.
    const redesenhar = (m) => {
      if (!ativo) return;
      try {
        item.name = tx().nomeItem;
        if (m === null) {
          comLogo = false;
          textoBase = tx().semModulo;
          pintar();
          item.command = COMANDO;
          item.backgroundColor = undefined;
          item.tooltip = undefined;
          return;
        }
        const api = apiDe(m);
        const e = estadoValido(m.estadoPainel(ultimoMotivo === undefined ? {} : { ultimoMotivo }), tx().semLeitura);
        item.command = api.janela ? COMANDO_JANELA : COMANDO;
        if (api.evento) {
          const seta = versaoNova === null ? '' : ` $(hadouken-seta) ${versaoNova}`;
          comLogo = true;
          textoBase = `${e.pcts === null ? e.texto : textoComSegmentos(e.pcts)}${saudeBarra === null ? '' : ` · ${saudeBarra}`}${seta}`;
        } else {
          comLogo = false;
          textoBase = `$(pulse) ${e.texto}`;
        }
        pintar();
        const cor = typeof e.nivel === 'string' ? COR[e.nivel] : undefined;
        item.backgroundColor = cor === undefined ? undefined : new vscode.ThemeColor(cor);
        if (contaNome === null) {
          item.tooltip = e.dica === '' ? undefined : new vscode.MarkdownString(e.dica);
        } else {
          const md = new vscode.MarkdownString(`${tx().conta(contaDaTela(), COMANDO_CONTA)}${e.dica === '' ? '' : `\n\n${e.dica}`}`);
          md.isTrusted = { enabledCommands: [COMANDO_CONTA] };
          item.tooltip = md;
        }
      } catch {
        descartar(m);
        comLogo = false;
        textoBase = tx().semModulo;
        pintar();
      }
    };

    const postar = (msg) => {
      try {
        if (janela !== null) Promise.resolve(janela.webview.postMessage(msg)).catch(() => {});
      } catch {
        // painel já descartado
      }
    };

    // O estado inteiro para a janela. Nunca rejeita.
    const enviarEstado = async (m) => {
      if (janela === null || m === null) return;
      try {
        await lerIdioma(m);
        postar(await estadoDaTela(m, {
          ultimoMotivo, semLeitura: tx().semLeitura, versaoNova, versaoInstalada, conta: contaDaTela(), idioma: idiomaDaTela(), movimentoReduzido: movimentoReduzido(),
        }));
      } catch {
        // a janela fica com o estado anterior
      }
    };
    const { gravar, desfazer } = criarGravador({ postar, enviarEstado, itemDesconhecido: () => tx().itemDesconhecido });

    // Um terminal "hadouken" só, para a janela e para a notificação: vivo,
    // só mostra; senão, cria e manda o comando fixo do plugin.
    const mostrarTerminalVivo = () => {
      if (terminal === null || terminal.exitStatus !== undefined) return false;
      terminal.show();
      return true;
    };
    const abrirTerminalAtualizar = async (m) => {
      if (mostrarTerminalVivo()) return;
      const c = await Promise.resolve().then(() => m.comandoAtualizar(process.platform)).catch(() => null);
      if (c === null || typeof c !== 'object' || typeof c.texto !== 'string') return;
      // Outro clique pode ter aberto o terminal durante a espera.
      if (mostrarTerminalVivo()) return;
      terminal = vscode.window.createTerminal(process.platform === 'win32' ? { name: 'hadouken', shellPath: 'powershell.exe' } : { name: 'hadouken' });
      terminal.sendText(c.texto);
      terminal.show();
    };

    const tratarMensagem = async (bruta) => {
      try {
        const msg = mensagemValida(bruta);
        if (msg === null) return;
        const m = await carregar(false);
        if (m === null || !apiDe(m).janela) return;
        switch (msg.tipo) {
          case 'pronto': break;
          case 'salvar': await gravar(m, 'gravarConfiguracao', msg.mudancas, msg.versao); return;
          case 'voltarPadrao': await gravar(m, 'voltarAoPadrao', msg.ids, msg.versao); return;
          case 'desfazer': if (!await desfazer(m)) return; break;
          case 'atualizarUso': await vscode.commands.executeCommand(COMANDO); break;
          case 'abrirEnsina': await vscode.commands.executeCommand('claudeHadouken.abrirEnsina'); return;
          case 'conta': await vscode.commands.executeCommand(COMANDO_CONTA); return;
          case 'atualizarHadouken': await abrirTerminalAtualizar(m); return;
          case 'ligarAprendizado': await chamar(m, 'ligarAprendizado'); break;
          case 'desligarAprendizado': await chamar(m, 'desligarAprendizado'); break;
          case 'ligarLeve':
          case 'desligarLeve':
            if (typeof m.mudarModo === 'function') await Promise.resolve().then(() => m.mudarModo(msg.tipo === 'ligarLeve')).catch(() => null);
            break;
          default: return;
        }
        await enviarEstado(m);
      } catch {
        // mensagem nenhuma derruba a extensão
      }
    };

    const montarHtml = (painel, nomes = { html: 'index.html', css: 'janela.css', js: 'janela.js' }) => {
      const base = ctx.extensionUri;
      const uri = (...partes) => String(painel.webview.asWebviewUri(vscode.Uri.joinPath(base, ...partes)));
      const nonce = crypto.randomBytes(18).toString('base64');
      const fonte = painel.webview.cspSource;
      const csp = `default-src 'none'; img-src ${fonte} data:; style-src ${fonte}; script-src 'nonce-${nonce}'; font-src ${fonte}`;
      const modelo = fs.readFileSync(path.join(base.fsPath, 'janela', nomes.html), 'utf8');
      const trocas = { csp, nonce, css: uri('janela', nomes.css), js: uri('janela', nomes.js), bola: uri('janela', 'bola.svg'), lang: idiomaDaTela() === 'en' ? 'en' : 'pt-BR' };
      return modelo.replace(/\{\{(csp|nonce|css|js|bola|lang)\}\}/g, (_, k) => trocas[k]);
    };

    const abrirJanela = async () => {
      try {
        if (janela !== null) {
          janela.reveal(vscode.ViewColumn.Beside);
          return;
        }
        const painel = vscode.window.createWebviewPanel('claudeHadouken.janela', 'hadouken', vscode.ViewColumn.Beside, {
          enableScripts: true,
          retainContextWhenHidden: false,
          localResourceRoots: [vscode.Uri.joinPath(ctx.extensionUri, 'janela'), vscode.Uri.joinPath(ctx.extensionUri, 'icones')],
        });
        janela = painel;
        painel.onDidDispose(() => { if (janela === painel) janela = null; });
        painel.webview.onDidReceiveMessage((msg) => tratarMensagem(msg));
        painel.webview.html = montarHtml(painel);
      } catch {
        // sem janela; a barra continua
      }
    };

    // Uma leitura por vez nesta janela: quem pede durante uma leitura recebe a
    // mesma promessa. Guarda o motivo e redesenha no fim. Nunca rejeita.
    const ler = (m, opcoes) => {
      if (leitura !== null) return leitura;
      leitura = Promise.resolve()
        .then(() => m.talvezAtualizar(opcoes))
        .then(
          (r) => { ultimoMotivo = r !== null && typeof r === 'object' && typeof r.motivo === 'string' ? r.motivo : undefined; },
          () => { descartar(m); },
        )
        .then(() => {
          leitura = null;
          redesenhar(atual());
        })
        .catch(() => { leitura = null; });
      return leitura;
    };

    // Spec §5 (Task 11): a versão nova avisa uma vez por versão, em todas as
    // janelas (globalState); "Depois" só grava, e a marca no item continua.
    const avisarVersao = (m) => {
      try {
        const v = versaoNova;
        if (v === null || !ctx.globalState || ctx.globalState.get(CHAVE_AVISADA) === v) return;
        Promise.resolve(ctx.globalState.update(CHAVE_AVISADA, v)).catch(() => {});
        const { versaoNova: aviso, atualizar, depois } = tx();
        Promise.resolve(vscode.window.showInformationMessage(aviso(v), atualizar, depois))
          .then((r) => (r === atualizar && ativo ? abrirTerminalAtualizar(m) : undefined))
          .catch(() => {});
      } catch {
        // sem aviso; a marca no item fica
      }
    };

    // A consulta em si decide as 6 h (talvezConsultarVersao); aqui só não
    // chama a cada 5 s.
    // Conta tiques (120 de 5 s = 10 min), não o relógio de parede.
    const talvezConsultar = (m) => {
      if (typeof m.talvezConsultarVersao !== 'function') return;
      const vez = tiquesDeConsulta;
      tiquesDeConsulta = (tiquesDeConsulta + 1) % CONSULTA_VERSAO_TIQUES;
      if (vez !== 0) return;
      Promise.resolve().then(() => m.talvezConsultarVersao({})).catch(() => {});
    };

    const tique = () => {
      trocarSeShimMudou();
      carregar(false)
        .then(async (m) => {
          await lerIdioma(m);
          if (m !== null) {
            talvezConsultar(m);
            await lerExtras(m);
            avisarVersao(m);
          }
          redesenhar(m);
          if (m !== null && janela !== null && janela.visible !== false && apiDe(m).janela) enviarEstado(m);
          if (m !== null && leitura === null && ativo && Date.now() >= proximoPedidoEm) {
            proximoPedidoEm = Date.now() + PEDIDO_MIN_MS;
            ler(m, {});
          }
        })
        .catch(() => {});
    };

    if (relogio !== null) clearInterval(relogio);
    const esteRelogio = setInterval(tique, RELOGIO_MS);
    relogio = esteRelogio;
    ctx.subscriptions.push({
      dispose() {
        ativo = false;
        clearInterval(esteRelogio);
        clearInterval(animacao);
        try { janela?.dispose(); } catch { /* já fechada */ }
        janela = null;
        if (relogio === esteRelogio) relogio = null;
      },
    });
    ctx.subscriptions.push(vscode.commands.registerCommand(COMANDO, async () => {
      try {
        const m = await carregar(true);
        await lerIdioma(m);
        if (m === null) {
          redesenhar(null);
          return;
        }
        if (leitura !== null) await leitura;
        await ler(m, { forcar: true });
      } catch {
        // o comando nunca lança
      }
    }));
    ctx.subscriptions.push(vscode.commands.registerCommand(COMANDO_JANELA, abrirJanela));
    try {
      require('./ensina.cjs').criarEnsina({ ctx, carregar, montarHtml });
    } catch {
      // sem o Hadouken Ensina; a barra e a janela continuam
    }

    // Conta desta janela (v0.5.9). O processo da extensão é um por janela:
    // pôr o CLAUDE_CONFIG_DIR nele leva o painel para os dados da conta.
    // O CLAUDE_CONFIG_DIR que a janela herdou: a Principal volta a ele.
    const envOriginal = process.env.CLAUDE_CONFIG_DIR;
    const raizContas = () => {
      const home = os.homedir();
      return typeof home === 'string' && path.isAbsolute(home) ? path.join(home, PASTA_CONTAS) : null;
    };
    const atualizarRotulo = () => {
      const raiz = raizContas();
      const contas = raiz === null ? [] : listarContas(raiz);
      if (contas.length === 0) {
        contaNome = null;
        return;
      }
      const c = process.env.CLAUDE_CONFIG_DIR;
      const p = completo(c) ? path.resolve(c) : null;
      const igual = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
      contaNome = p !== null && igual(path.dirname(p), raiz) && contas.includes(path.basename(p)) ? path.basename(p) : '';
    };
    const aplicarConta = (pasta) => {
      const alvo = pasta ?? envOriginal;
      if (alvo === undefined) delete process.env.CLAUDE_CONFIG_DIR;
      else process.env.CLAUDE_CONFIG_DIR = alvo;
      atualizarRotulo();
      carregar(false).then((m) => redesenhar(m), () => null);
    };
    const gravarConta = async (pasta) => {
      const cc = vscode.workspace.getConfiguration('claudeCode');
      const v = valoresDe(cc, 'environmentVariables');
      // Parte do valor que vale hoje (o global, sem um do workspace) e só
      // põe ou tira o CLAUDE_CONFIG_DIR; sem sobra própria, volta ao global.
      let vars = varsComConta(v.ws ?? v.global, pasta);
      if (pasta === null && (vars.length === 0 || JSON.stringify(vars) === JSON.stringify(varsComConta(v.global, null)))) vars = undefined;
      await cc.update('environmentVariables', vars, vscode.ConfigurationTarget.Workspace);
      const ti = vscode.workspace.getConfiguration('terminal.integrated');
      const chave = `env.${soDoTerminal()}`;
      let env = envComConta(valoresDe(ti, chave).ws, pasta);
      if (pasta === null && Object.keys(env).length === 0) env = undefined;
      await ti.update(chave, env, vscode.ConfigurationTarget.Workspace);
      aplicarConta(pasta);
    };
    const escolherConta = async () => {
      try {
        await lerIdioma(await carregar(false));
        const t = tx();
        const pastas = vscode.workspace.workspaceFolders;
        const raiz = raizContas();
        if (!Array.isArray(pastas) || pastas.length === 0 || raiz === null) {
          void vscode.window.showInformationMessage(t.abraPasta);
          return;
        }
        const contas = listarContas(raiz);
        const itens = [
          { label: t.principal, pasta: null, conta: '' },
          ...contas.map((n) => ({ label: rotuloConta(n), pasta: path.join(raiz, n), conta: n })),
          { label: t.novaConta, nova: true },
        ].map((i) => (i.conta === (contaNome ?? '') ? { ...i, description: t.estaJanela } : i));
        const e = await vscode.window.showQuickPick(itens, { placeHolder: t.qualConta });
        if (e === undefined || e === null) return;
        let pasta = e.pasta ?? null;
        let nome = null;
        if (e.nova === true) {
          const digitado = await vscode.window.showInputBox({
            prompt: t.nomeDaConta,
            validateInput: (valor) => {
              const n = nomeDeConta(valor);
              if (n === null) return t.nomeInvalido;
              return contas.includes(n) ? t.nomeRepetido : null;
            },
          });
          nome = nomeDeConta(digitado);
          if (nome === null || contas.includes(nome)) return;
          pasta = path.join(raiz, nome);
        }
        if (await versionadoNoGit(pastas[0].uri.fsPath)) {
          const r = await vscode.window.showWarningMessage(t.noGit, { modal: true }, t.continuar);
          if (r !== t.continuar) return;
        }
        if (nome !== null) fs.mkdirSync(pasta, { recursive: true });
        await gravarConta(pasta);
        if (nome === null) {
          void vscode.window.showInformationMessage(t.contaDaJanela(e.label));
          return;
        }
        const m = await carregar(false);
        const raizPlugin = m !== null && typeof m.raizDoPlugin === 'function' ? await Promise.resolve().then(() => m.raizDoPlugin()).catch(() => null) : null;
        const c = comandoNovaConta(raizPlugin, process.platform) ?? { shellPath: process.platform === 'win32' ? 'powershell.exe' : undefined, texto: 'claude' };
        const tela = vscode.window.createTerminal({ name: `hadouken: ${rotuloConta(nome)}`, ...(c.shellPath === undefined ? {} : { shellPath: c.shellPath }), env: { CLAUDE_CONFIG_DIR: pasta } });
        tela.sendText(c.texto);
        tela.show();
        void vscode.window.showInformationMessage(t.contaCriada(rotuloConta(nome)));
      } catch {
        // a troca de conta nunca derruba a extensão
      }
    };
    ctx.subscriptions.push(vscode.commands.registerCommand(COMANDO_CONTA, escolherConta));
    try {
      const inicial = pastaDaJanela(vscode.workspace.getConfiguration('claudeCode').get('environmentVariables'));
      if (inicial !== null) process.env.CLAUDE_CONFIG_DIR = inicial;
      atualizarRotulo();
      if (typeof vscode.workspace.onDidChangeConfiguration === 'function') {
        ctx.subscriptions.push(vscode.workspace.onDidChangeConfiguration((ev) => {
          if (!ev.affectsConfiguration('claudeCode.environmentVariables')) return;
          const p = pastaDaJanela(vscode.workspace.getConfiguration('claudeCode').get('environmentVariables'));
          if ((p ?? envOriginal) !== process.env.CLAUDE_CONFIG_DIR) aplicarConta(p);
        }));
      }
    } catch {
      // sem conta: a Principal
    }
    tique();
  } catch {
    // a extensão nunca lança
  }
}

function deactivate() {
  try {
    if (relogio !== null) clearInterval(relogio);
    relogio = null;
  } catch {
    // nada a limpar
  }
}

module.exports = { activate, deactivate, _teste: { TEXTOS, quadros, segmentos, dirDados, nomeDeConta, varsComConta, envComConta, pastaDaJanela, comandoNovaConta } };
