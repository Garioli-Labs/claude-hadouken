'use strict';

// O painel Hadouken Ensina (v1.0.0): a parte dele que roda na extensão. As
// lições vêm prontas do plugin (src/ensina/api.js); aqui ficam a janela, o
// relógio dela e o salto para o código. Nunca abre sozinho nem tira o foco de
// quem está escrevendo.

const vscode = require('vscode');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const TIPO = 'claudeHadouken.ensina';
const COMANDO_ENSINA = 'claudeHadouken.abrirEnsina';
const RELOGIO_MS = 2_000;
const CAMINHO_MAX = 1_000;
const ID = /^[a-z0-9-]{2,60}$/;

const minusculo = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
function dentroDe(pasta, alvo) {
  const rel = path.relative(minusculo(pasta), minusculo(alvo));
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

// O caminho real de um arquivo destas pastas, ou null. A forma é recusada antes
// de tocar o disco: abrir um caminho de rede já manda a credencial do Windows
// para o servidor dele.
function arquivoDaPasta(caminho, pastas) {
  if (typeof caminho !== 'string' || caminho.length > CAMINHO_MAX || caminho.includes('\0')) return null;
  const forma = process.platform === 'win32' ? /^[A-Za-z]:[\\/][^:]*$/ : /^\/[^/]/;
  if (!forma.test(caminho) || !pastas.some((p) => dentroDe(p, path.resolve(caminho)))) return null;
  try {
    const real = fs.realpathSync.native(caminho);
    const dentro = pastas.some((p) => dentroDe(fs.realpathSync.native(p), real));
    return dentro && fs.statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}

// A primeira linha (de zero) onde o trecho está agora: outra edição pode tê-lo
// empurrado. A mais perto de onde ele nasceu; -1 quando já mudou.
function localizar(texto, licao) {
  if (typeof licao.depois !== 'string' || licao.depois === '') return -1;
  const linhas = texto.split(/\r?\n/);
  const trecho = licao.depois.split('\n');
  const bate = (i) => trecho.every((l, k) => linhas[i + k]?.startsWith(l));
  let melhor = -1;
  for (let i = 0; i + trecho.length <= linhas.length; i += 1) {
    if (bate(i) && (melhor === -1 || Math.abs(i + 1 - licao.inicio) < Math.abs(melhor + 1 - licao.inicio))) melhor = i;
  }
  return melhor;
}

const opcoesDe = (ctx) => ({ enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(ctx.extensionUri, 'janela')] });
const criarMarca = (ctx) => vscode.window.createTextEditorDecorationType({ gutterIconPath: vscode.Uri.joinPath(ctx.extensionUri, 'janela', 'bola.svg'), gutterIconSize: 'contain' });

// A bola do Hadouken ao lado do trecho, nos editores à vista.
function marcarEditores(marca, licoes) {
  for (const editor of vscode.window.visibleTextEditors) {
    const alvo = minusculo(editor.document.uri.fsPath);
    const texto = editor.document.getText();
    editor.setDecorations(marca, licoes.filter((l) => minusculo(l.caminho) === alvo).flatMap((l) => {
      const linha = localizar(texto, l);
      return linha === -1 ? [] : [{ range: new vscode.Range(linha, 0, linha, 0), hoverMessage: `Hadouken Ensina: ${l.nome}` }];
    }));
  }
}

// Abre o arquivo com o trecho selecionado; trecho que já mudou, na linha onde
// nasceu. Falso quando não há arquivo destas pastas para abrir.
async function abrirNoTrecho(licao, pastas) {
  const arquivo = licao === undefined ? null : arquivoDaPasta(licao.caminho, pastas);
  if (arquivo === null) return false;
  const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(arquivo));
  const achada = localizar(doc.getText(), licao);
  const de = achada === -1 ? Math.min((licao.linha ?? 1) - 1, doc.lineCount - 1) : achada;
  const ate = achada === -1 ? de : achada + licao.depois.split('\n').length - 1;
  await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.One, selection: new vscode.Range(de, 0, ate, doc.lineAt(ate).text.length) });
  return true;
}

// Sem o plugin, ou com um anterior ao painel (a extensão pode se atualizar antes).
const semEstado = (m) => (m ? 'plugin-antigo' : 'sem-plugin');
const mensagemDe = (e) => (typeof e === 'string' ? { tipo: e } : { tipo: 'licoes', idioma: e.idioma, licoes: e.licoes, escondidas: e.escondidas });

function criarEnsina({ ctx, carregar, montarHtml }) {
  const janela = `${process.pid}-${crypto.randomBytes(4).toString('hex')}`;
  let painel = null;
  let relogio = null;
  let licoes = [];
  let enviado = '';
  let lendo = false;
  let marca = null;

  const pastas = () => (vscode.workspace.workspaceFolders ?? []).map((p) => p.uri.fsPath);
  const postar = (msg) => { Promise.resolve(painel?.webview.postMessage(msg)).catch(() => {}); };

  const marcar = () => { if (marca !== null) marcarEditores(marca, licoes); };

  const mostrar = (e) => {
    const msg = mensagemDe(e);
    const texto = JSON.stringify(msg);
    if (texto === enviado) return;
    enviado = texto;
    licoes = e?.licoes ?? [];
    postar(msg);
    marcar();
  };

  const ler = async () => {
    const m = await carregar(false);
    const visivel = painel?.visible === true;
    const e = typeof m?.ensinaEstado === 'function' ? await m.ensinaEstado({ pastas: pastas(), janela, visivel }) : semEstado(m);
    if (painel === null) await m?.ensinaFechar?.(janela); // fechou durante a leitura, que regravou o aviso
    else if (visivel) mostrar(e);
  };

  // Uma leitura por vez; a que falhar fica para o próximo tique.
  const atualizar = () => {
    if (painel === null || lendo) return undefined;
    lendo = true;
    return ler().catch(() => {}).finally(() => { lendo = false; });
  };

  const mostrarCodigo = async (chave) => {
    if (await abrirNoTrecho(licoes.find((l) => l.chave === chave), pastas())) marcar();
    else postar({ tipo: 'sem-arquivo' });
  };

  const receber = async (msg) => {
    try {
      if (msg?.tipo === 'pronto') enviado = '';
      else if (msg?.tipo === 'ver') return await mostrarCodigo(msg.chave);
      else if (msg?.tipo === 'saber' && typeof msg.saber === 'boolean' && ID.test(msg.id)) await (await carregar(false))?.ensinaSabida?.(msg.id, msg.saber);
      else if (msg?.tipo === 'todas') await (await carregar(false))?.ensinaSabida?.(null, false);
      else return undefined;
      return await atualizar();
    } catch {
      postar({ tipo: 'sem-arquivo' });
      return undefined;
    }
  };

  const desmontar = () => {
    painel = null;
    licoes = [];
    clearInterval(relogio);
    marca?.dispose();
    marca = null;
    carregar(false).then((m) => m?.ensinaFechar?.(janela)).catch(() => {});
  };

  const montar = (novo) => {
    painel = novo;
    enviado = '';
    novo.webview.options = opcoesDe(ctx);
    marca = criarMarca(ctx);
    novo.onDidDispose(() => { if (painel === novo) desmontar(); });
    novo.onDidChangeViewState(() => atualizar());
    novo.webview.onDidReceiveMessage(receber);
    novo.webview.html = montarHtml(novo, { html: 'ensina.html', css: 'ensina.css', js: 'ensina.js' });
    clearInterval(relogio);
    relogio = setInterval(atualizar, RELOGIO_MS);
    atualizar();
  };

  const abrir = () => {
    if (painel !== null) painel.reveal();
    else montar(vscode.window.createWebviewPanel(TIPO, 'Hadouken Ensina', vscode.ViewColumn.Beside, opcoesDe(ctx)));
  };

  const guardar = (descartavel) => ctx.subscriptions.push(descartavel);
  guardar({ dispose: () => painel?.dispose() });
  guardar(vscode.commands.registerCommand(COMANDO_ENSINA, abrir));
  guardar(vscode.window.onDidChangeVisibleTextEditors(marcar));
  // Aberto quando o VS Code fechou: volta aberto.
  guardar(vscode.window.registerWebviewPanelSerializer(TIPO, { deserializeWebviewPanel: async (velho) => (painel === null ? montar(velho) : velho.dispose()) }));
}

module.exports = { COMANDO_ENSINA, criarEnsina, arquivoDaPasta, localizar };
