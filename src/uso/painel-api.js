import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirDados } from '../base.js';
import { idiomaAtual } from '../idioma-textos.js';
import { textosDaBarra } from '../textos-barra.js';

// O que o shim <dirDados>/bin/painel.mjs expõe à extensão do VS Code (spec
// v0.5.3 VS Code §2.2). estadoPainel, talvezAtualizar e o resto de
// uso/painel.js seguem como vêm (export *); os outros nomes já levam a pasta
// de dados e a raiz do plugin, que a extensão não sabe. Cada embrulho tem
// try e devolve null, ou { ok: false, motivo: 'erro' } onde o original
// devolve um resultado, em vez de lançar. Os módulos entram por import()
// dinâmico: um que falhe só cala o próprio nome.

export * from './painel.js';

// Dois níveis acima de src/uso/.
const RAIZ_PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ERRO = Object.freeze({ ok: false, motivo: 'erro' });

// A raiz do plugin, para a extensão rodar o instalador numa conta nova (v0.5.9).
export async function raizDoPlugin() {
  return RAIZ_PLUGIN;
}
const erro = () => ({ ...ERRO });

// O .vscode/settings.json da pasta aberta está no git? A extensão avisa antes
// de gravar a conta nele.
export async function versionadoNoGit(pasta) {
  try {
    return await (await import('../versionado.js')).versionadoNoGit(pasta, '.vscode/settings.json');
  } catch {
    return false;
  }
}

// Quem grava por aqui sem dizer a superfície é a janela do VS Code (spec v0.7.0
// §3.5); o CLI do painel passa a da sessão em `opcoes.superficie`.
const superficieDe = (opcoes) => (typeof opcoes?.superficie === 'string' ? opcoes.superficie : 'vscode');

// R-E1: ligar ou desligar o aprendizado afrouxa; registra só se o estado mudou
// e o ligado.json ficou como o pedido (registroFicou: desligar que não saiu).
async function comRastro(ligar, opcoes, fazer) {
  let antes = null;
  try { antes = (await import('../aprendizado/arquivos.js')).ligadoExiste(dirDados()); } catch { /* sem o estado de antes: sem rastro */ }
  const r = await fazer();
  try {
    if (r?.ok === true && r.registroFicou !== true && antes === !ligar) {
      (await import('../config/afrouxada.js')).registrarAfrouxada(dirDados(), superficieDe(opcoes), 'aprendizado', Date.now());
    }
  } catch { /* sem rastro; o aprendizado já mudou */ }
  return r;
}

// O interruptor do aprendizado mostra o estado real (ligado.json), não a
// chave do config.json, que o ligar e o desligar não gravam.
export async function lerConfiguracao() {
  try {
    const dir = dirDados();
    const lido = (await import('../config/ler.js')).lerConfiguracao(dir);
    try {
      const ligado = dir !== null && (await import('../aprendizado/arquivos.js')).ligadoExiste(dir);
      for (const i of lido.itens) if (i.id === 'aprendizado.ligado') i.valor = ligado;
    } catch { /* fica o valor do config.json */ }
    return lido;
  } catch {
    return null;
  }
}

export async function validar(mudancas) {
  try {
    const ler = await import('../config/ler.js');
    return ler.validar(mudancas, ler.lerConfiguracao(dirDados()));
  } catch {
    return null;
  }
}

export async function gravarConfiguracao(mudancas, opcoes) {
  try {
    return (await import('../config/gravar.js')).gravarConfiguracao(dirDados(), mudancas, { versao: opcoes?.versao, agoraMs: Date.now(), superficie: superficieDe(opcoes) });
  } catch {
    return erro();
  }
}

export async function voltarAoPadrao(ids, opcoes) {
  try {
    return (await import('../config/gravar.js')).voltarAoPadrao(dirDados(), ids, { versao: opcoes?.versao, agoraMs: Date.now(), superficie: superficieDe(opcoes) });
  } catch {
    return erro();
  }
}

export async function desfazer(token, opcoes) {
  try {
    return (await import('../config/gravar.js')).desfazer(dirDados(), token, { agoraMs: Date.now(), superficie: superficieDe(opcoes) });
  } catch {
    return erro();
  }
}

export async function talvezConsultarVersao(opcoes) {
  try {
    const { talvezConsultarVersao: consultar } = await import('../atualizacao/versao.js');
    return await consultar({ forcar: opcoes?.forcar === true, dir: dirDados() });
  } catch {
    return { motivo: 'falhou' };
  }
}

export async function estadoVersao() {
  try {
    return (await import('../atualizacao/versao.js')).estadoVersao({ dir: dirDados(), raizPlugin: RAIZ_PLUGIN });
  } catch {
    return null;
  }
}

export async function comandoAtualizar(plataforma = process.platform) {
  try {
    return (await import('../atualizacao/versao.js')).comandoAtualizar(plataforma);
  } catch {
    return null;
  }
}

export async function ultimoEvento() {
  try {
    return (await import('../eventos/eventos.js')).ultimoEvento(dirDados());
  } catch {
    return null;
  }
}

// Como passoAprendizado em instalar-tudo.js: a prévia e o ligar com o código
// dela, no settings.json do usuário.
export async function ligarAprendizado(opcoes) {
  return comRastro(true, opcoes, ligarAprendizadoSemRastro);
}

async function ligarAprendizadoSemRastro() {
  try {
    const [{ arquivoSettings }, apr] = await Promise.all([import('../configuracao.js'), import('../aprendizado/ligar.js')]);
    const dir = dirDados();
    const settings = arquivoSettings();
    if (dir === null || !settings.ok) return { ok: false, motivo: dir === null ? 'sem-pasta' : settings.motivo };
    const base = { dir, arquivo: settings.arquivo };
    const p = apr.previa(base);
    if (!p.ok) return p;
    return await apr.ligar({ ...base, codigo: p.codigo, agoraMs: Date.now() });
  } catch {
    return erro();
  }
}

export async function desligarAprendizado(opcoes) {
  return comRastro(false, opcoes, desligarAprendizadoSemRastro);
}

async function desligarAprendizadoSemRastro() {
  try {
    const [{ arquivoSettings }, apr] = await Promise.all([import('../configuracao.js'), import('../aprendizado/ligar.js')]);
    const dir = dirDados();
    const settings = arquivoSettings();
    if (dir === null || !settings.ok) return { ok: false, motivo: dir === null ? 'sem-pasta' : settings.motivo };
    return apr.desligar({ dir, arquivo: settings.arquivo, agoraMs: Date.now() });
  } catch {
    return erro();
  }
}

// A seção "PC agora" (spec v0.5.5 §6.L): o estado já decidido, ou null com a
// saúde desligada. Só lê saude.json; o coletor não sobe daqui, porque no
// VS Code o process.execPath é o editor (src/saude/janela.js).
export async function estadoSaude() {
  try {
    return (await import('../saude/janela.js')).estadoJanela({ dir: dirDados(), agoraMs: Date.now(), raizPlugin: RAIZ_PLUGIN });
  } catch {
    return null;
  }
}

// O segmento da saúde na barra do VS Code, o mesmo da statusline ("PC: RAM
// 94%", "leve"), ou null. Barato (faixas.js e modo.js) e sem o disparo do
// coletor que a statusline faz.
export async function barraSaude() {
  try {
    const dir = dirDados();
    return dir === null ? null : (await import('../saude/barra.js')).saudeNaBarra(dir, Date.now(), textosDaBarra(idiomaAtual(dir))).barra;
  } catch {
    return null;
  }
}

// O botão do modo leve: true liga por 4 h, false volta ao normal.
export async function mudarModo(leve) {
  if (typeof leve !== 'boolean') return { ok: false, motivo: 'invalido' };
  try {
    const dir = dirDados();
    if (dir === null) return { ok: false, motivo: 'sem-pasta' };
    return (await import('../saude/modo.js')).gravarModo(dir, leve, Date.now()).ok ? { ok: true } : erro();
  } catch {
    return erro();
  }
}

// O resumo de 7 dias do roteamento (spec roteamento §8), como o passo do
// aprendizado o monta; null se o módulo faltar ou falhar.
export async function resumoRoteamento7d() {
  try {
    const [{ lerDespachos }, { resumoRoteamento }] = await Promise.all([
      import('../roteamento/registro.js'), import('../roteamento/retrabalho.js'),
    ]);
    return resumoRoteamento({ despachos: lerDespachos(dirDados(), Date.now()), respostasSubagente: [] });
  } catch {
    return null;
  }
}

// v1.0.0: o painel Hadouken Ensina (ensina/api.js).
export async function ensinaEstado(opcoes) {
  try {
    return (await import('../ensina/api.js')).estadoEnsina(opcoes);
  } catch {
    return null;
  }
}

export async function ensinaSabida(id, saber) {
  try {
    return (await import('../ensina/api.js')).marcarSabida(id, saber);
  } catch {
    return false;
  }
}

export async function ensinaFechar(janela) {
  try {
    (await import('../ensina/api.js')).fecharEnsina(janela);
  } catch { /* o aviso de aberto vence sozinho */ }
}
