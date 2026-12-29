'use strict';

// O que as telas do Hadouken precisam e que não depende de quem as mostra: a
// extensão do VS Code e o plugin do Orca carregam este arquivo. Vai junto com
// cada um deles (e não em src/) porque o cliente instalado pode ser de uma
// versão diferente da do plugin. Só módulos node:, nunca `vscode`.

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const NOVA_CARGA_MS = 60_000;
// Cada import com ?t= novo deixa o grafo anterior na memória. Um painel que
// lança sai de uso e é recarregado, mas no máximo MAX_RECARGAS vezes por
// processo; depois disso a janela fica em "abra uma sessão" até ser
// recarregada (Reload Window), e a memória não cresce (RAM).
const MAX_RECARGAS = 5;
const TEXTO_MAX = 120;
// Caminho absoluto completo no Windows, a mesma regra de base.js
// (COMPLETO_WIN): letra de unidade, ou UNC com servidor e compartilhamento,
// fora os caminhos de dispositivo (\\?\ e \\.\).
const COMPLETO_WIN = /^(?:[A-Za-z]:[\\/]|[\\/]{2}(?![?.][\\/])[^\\/]+[\\/]+[^\\/])/;
const VERSAO = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

// O que o shim tem além dos dois nomes de sempre.
const apiDe = (m) => ({
  janela: typeof m.lerConfiguracao === 'function' && typeof m.gravarConfiguracao === 'function',
  versao: typeof m.estadoVersao === 'function',
  evento: typeof m.ultimoEvento === 'function',
});

// Chama m[nome]() se a API tem o nome; null em qualquer falha. Nunca rejeita.
const chamar = (m, nome) => Promise.resolve().then(() => (typeof m[nome] === 'function' ? m[nome]() : null)).catch(() => null);

// Spec vscode §4.4: só esta lista de mensagens da janela, cada uma com a forma
// conferida; o resto é ignorado.
const TIPOS_MENSAGEM = new Set(['pronto', 'salvar', 'voltarPadrao', 'desfazer', 'atualizarUso', 'atualizarHadouken', 'ligarAprendizado', 'desligarAprendizado', 'ligarLeve', 'desligarLeve', 'conta', 'abrirEnsina']);
const CHAVE_CONFIG = /^[a-zA-Z0-9.]{1,60}$/;
const VALOR_OPCAO = /^[a-z]{1,20}$/;
const VERSAO_CONFIG = /^([0-9a-f]{16}|ausente)$/;
const MAX_CHAVES = 40;
const DESFAZER_MS = 15_000;
const objetoSimples = (o) => o !== null && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype;

// A mensagem da janela numa forma limpa, ou null.
function mensagemValida(msg) {
  if (!objetoSimples(msg) || typeof msg.tipo !== 'string' || !TIPOS_MENSAGEM.has(msg.tipo)) return null;
  if (msg.tipo === 'salvar') {
    const m = msg.mudancas;
    if (!objetoSimples(m) || typeof msg.versao !== 'string' || !VERSAO_CONFIG.test(msg.versao)) return null;
    const chaves = Object.keys(m);
    if (chaves.length === 0 || chaves.length > MAX_CHAVES) return null;
    if (!chaves.every((k) => CHAVE_CONFIG.test(k) && (Number.isSafeInteger(m[k]) || typeof m[k] === 'boolean' || (typeof m[k] === 'string' && VALOR_OPCAO.test(m[k]))))) return null;
    return { tipo: 'salvar', mudancas: Object.fromEntries(chaves.map((k) => [k, m[k]])), versao: msg.versao };
  }
  if (msg.tipo === 'voltarPadrao') {
    const ids = msg.ids;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_CHAVES || typeof msg.versao !== 'string' || !VERSAO_CONFIG.test(msg.versao)) return null;
    if (!ids.every((k) => typeof k === 'string' && CHAVE_CONFIG.test(k))) return null;
    return { tipo: 'voltarPadrao', ids: [...ids], versao: msg.versao };
  }
  return { tipo: msg.tipo };
}

// Os erros de validação do plugin, só com id e texto curtos.
const errosLimpos = (erros) => (Array.isArray(erros) ? erros : [])
  .filter((e) => e !== null && typeof e === 'object' && typeof e.texto === 'string')
  .slice(0, MAX_CHAVES)
  .map((e) => ({ id: typeof e.id === 'string' ? e.id.slice(0, 60) : null, texto: e.texto.slice(0, 200) }));

const pctValido = (p) => p === null || (typeof p === 'number' && Number.isFinite(p) && p >= 0 && p <= 1000);
const completo = (p) => typeof p === 'string' && (process.platform === 'win32' ? COMPLETO_WIN.test(p) : p.startsWith('/'));

const PASTA_CONTAS = '.claude-contas';
const NOME_CONTA = /^[a-z0-9-]{1,32}$/;

// A pasta só vale se for ~/.claude-contas/<nome>: um .vscode/settings.json
// de repositório não leva o painel a carregar código de outra pasta.
function contaValida(c, home) {
  try {
    if (!completo(c) || c.includes('\0') || typeof home !== 'string' || !path.isAbsolute(home)) return null;
    const r = path.resolve(c).replace(/[\\/]+$/, '');
    const igual = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
    const nome = path.basename(r);
    return igual(path.dirname(r), path.join(home, PASTA_CONTAS)) && NOME_CONTA.test(nome) && nome !== 'principal' ? r : null;
  } catch {
    return null;
  }
}

// Pasta de dados com a regra de dirDados (base.js): HADOUKEN_HOME, quando
// definida, só vale como caminho absoluto completo sem NUL, e definida com
// qualquer outro valor dá null (nunca a pasta padrão); sem ela,
// ~/.claude/hadouken. Nunca lança.
function dirDados() {
  try {
    const configurado = process.env.HADOUKEN_HOME;
    if (configurado !== undefined) {
      if (!completo(configurado) || configurado.includes('\0')) return null;
      const resolvido = path.resolve(configurado);
      return completo(resolvido) ? resolvido : null;
    }
    const home = os.homedir();
    if (typeof home !== 'string' || !path.isAbsolute(home)) return null;
    // v0.5.9: CLAUDE_CONFIG_DIR de uma conta (~/.claude-contas/<nome>) leva
    // os dados para <conta>/hadouken, como em base.js.
    const conta = contaValida(process.env.CLAUDE_CONFIG_DIR, home);
    return path.join(conta ?? path.join(home, '.claude'), 'hadouken');
  } catch {
    return null;
  }
}

// O módulo do plugin para um processo: carga, troca quando o plugin atualiza e
// descarte do que lançou.
function criarCarregador() {
  let modulo = null;
  // O texto do painel.mjs quando o módulo carregou (v0.5.7): o SessionStart
  // regrava o shim quando o plugin muda de versão, e o tique compara.
  let shimCarregado = null;
  let cargaFalhouEm = null;
  let descartes = 0;
  let carregando = null;

  // Importa <dirDados>/bin/painel.mjs com um ?t= novo (um import que falhou não
  // fica guardado para a próxima tentativa) e confere os dois nomes combinados.
  // Rejeita em qualquer falha. O ?t= leva também um contador: dois imports no
  // mesmo milissegundo teriam o mesmo endereço e o segundo devolveria o módulo
  // velho guardado, que ficaria até o shim mudar de novo.
  let importes = 0;
  async function importarPainel() {
    const dir = dirDados();
    if (dir === null) throw new Error('sem pasta de dados');
    const texto = lerShim();
    importes += 1;
    const m = await import(`${pathToFileURL(path.join(dir, 'bin', 'painel.mjs')).href}?t=${Date.now()}-${importes}`);
    if (typeof m.estadoPainel !== 'function' || typeof m.talvezAtualizar !== 'function') throw new Error('painel incompleto');
    shimCarregado = texto;
    return m;
  }

  // O painel.mjs (uma linha, poucas centenas de bytes), ou null. Nunca lança.
  function lerShim() {
    try {
      const dir = dirDados();
      return dir === null ? null : fs.readFileSync(path.join(dir, 'bin', 'painel.mjs'), 'utf8').slice(0, 4096);
    } catch {
      return null;
    }
  }

  // Plugin atualizado: o shim agora aponta para outra versão, e o módulo
  // carregado sai de uso sem contar como descarte. O próximo carregar importa o
  // novo, sem Reload Window. Shim ilegível: fica o que está. Nunca lança.
  function trocarSeShimMudou() {
    if (modulo === null || shimCarregado === null) return;
    const texto = lerShim();
    if (texto === null || texto === shimCarregado) return;
    modulo = null;
    shimCarregado = null;
    cargaFalhouEm = null;
  }

  // O módulo do painel, ou null. Só importa quando ainda não carregou; depois de
  // uma falha, só de novo depois de NOVA_CARGA_MS, a não ser com `forcar`. Quem
  // pede durante uma carga recebe a mesma; com `forcar`, se ela falhar, tenta
  // uma vez mais na hora. Nunca rejeita.
  function carregar(forcar) {
    if (modulo !== null) return Promise.resolve(modulo);
    if (carregando !== null) return forcar ? carregando.then((m) => (m !== null ? m : carregar(true))) : carregando;
    if (descartes >= MAX_RECARGAS) return Promise.resolve(null);
    if (!forcar && cargaFalhouEm !== null && Date.now() - cargaFalhouEm < NOVA_CARGA_MS) return Promise.resolve(null);
    // Os .then rodam depois desta atribuição, então `carregando` sempre volta a null.
    carregando = importarPainel().then(
      (m) => { modulo = m; cargaFalhouEm = null; return m; },
      () => { cargaFalhouEm = Date.now(); return null; },
    ).then((m) => { carregando = null; return m; });
    return carregando;
  }

  // Um painel que lançou sai de uso; a próxima carga segue NOVA_CARGA_MS.
  function descartar(m) {
    if (modulo !== null && modulo === m) {
      modulo = null;
      cargaFalhouEm = Date.now();
      descartes++;
    }
  }

  return { carregar, descartar, trocarSeShimMudou, atual: () => modulo };
}

// Só o que o item usa, com o texto limitado; o que não tiver forma de estado
// vira "sem leitura".
function estadoValido(e, semLeitura) {
  if (e === null || typeof e !== 'object' || typeof e.texto !== 'string') return { texto: semLeitura, nivel: 'sem-leitura', dica: '' };
  const p = e.pcts;
  // Sem h5 (Ultra sem a janela de 5 h): o item mostra só semana e Fable.
  const ok = p !== null && typeof p === 'object' && (p.h5 === undefined || pctValido(p.h5)) && pctValido(p.d7) && pctValido(p.fable);
  const pcts = !ok ? null : p.h5 === undefined ? { d7: p.d7, fable: p.fable } : { h5: p.h5, d7: p.d7, fable: p.fable };
  return { texto: e.texto.slice(0, TEXTO_MAX), nivel: e.nivel, dica: typeof e.dica === 'string' ? e.dica : '', pcts };
}

// A saúde do PC (v0.5.5, Task 13) na forma que a janela desenha, ou null. O
// plugin já decide tudo; aqui só passa o que tem a forma combinada, com os
// textos cortados. Os nomes de app vão como texto (a página usa textContent).
const CHAVES_SAUDE = new Set(['ram', 'gpu', 'cpu', 'disco', 'bateria', 'paradas']);
const URGENCIAS = new Set(['calma', 'atencao', 'urgente']);
const texto = (s, max) => (typeof s === 'string' ? s.slice(0, max) : null);
const inteiroOuNull = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : null);

function medidaValida(x) {
  if (x === null || typeof x !== 'object' || !CHAVES_SAUDE.has(x.chave) || !URGENCIAS.has(x.urgencia)) return null;
  const rotulo = texto(x.rotulo, 40);
  const valor = texto(x.valor, 80);
  if (rotulo === null || valor === null) return null;
  const pct = typeof x.pct === 'number' && Number.isFinite(x.pct) && x.pct >= 0 && x.pct <= 100 ? x.pct : null;
  return { chave: x.chave, rotulo, pct, valor, urgencia: x.urgencia };
}

function saudeValida(s) {
  if (s === null || typeof s !== 'object' || Array.isArray(s)) return null;
  const lista = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
  return {
    idadeMs: inteiroOuNull(s.idadeMs),
    leve: s.leve === true,
    ateMs: inteiroOuNull(s.ateMs),
    medidas: lista(s.medidas, 8).map(medidaValida).filter((x) => x !== null),
    sugestoes: lista(s.sugestoes, 5)
      .filter((a) => a !== null && typeof a === 'object' && typeof a.nome === 'string' && inteiroOuNull(a.rssBytes) !== null)
      .map((a) => ({ nome: a.nome.slice(0, 60), rssBytes: a.rssBytes })),
    acaoLeve: s.acaoLeve === 'ligar' || s.acaoLeve === 'desligar' ? s.acaoLeve : null,
    resumo: texto(s.resumo, 600) ?? '',
  };
}

// O segmento da saúde na barra: só a forma que montarBarra produz (até 24
// caracteres, sem "$(" de ícone nem marcação).
const BARRA_SAUDE = /^[A-Za-z0-9 :%°,]{1,24}$/;
const barraSaudeValida = (b) => (typeof b === 'string' && BARRA_SAUDE.test(b) ? b : null);

// O idioma que a pessoa escolheu no plugin, do mesmo idiomaAtual dele; null
// sem o plugin para dizer. Nunca rejeita.
async function idiomaDoPlugin(m) {
  try {
    const raiz = await m.raizDoPlugin();
    const { idiomaAtual } = await import(pathToFileURL(path.join(raiz, 'src', 'idioma-textos.js')).href);
    return idiomaAtual(dirDados()) === 'en' ? 'en' : 'pt';
  } catch {
    return null;
  }
}

const versaoOuNull = (v) => (typeof v === 'string' && VERSAO.test(v) ? v : null);
const versoesDe = (v) => ({ nova: versaoOuNull(v?.nova), instalada: versaoOuNull(v?.instalada) });

// A mensagem 'estado' que janela.js desenha. Rejeita se o painel lançar.
async function estadoDaTela(m, { ultimoMotivo, semLeitura, ...resto }) {
  const [config, roteamento, saude] = await Promise.all([
    chamar(m, 'lerConfiguracao'), chamar(m, 'resumoRoteamento7d'), chamar(m, 'estadoSaude'),
  ]);
  const { pcts, texto: linha, nivel, dica } = estadoValido(m.estadoPainel(ultimoMotivo === undefined ? {} : { ultimoMotivo }), semLeitura);
  return { tipo: 'estado', painel: { pcts, texto: linha, nivel, dica }, config, roteamento, saude: saudeValida(saude), ...resto };
}

// Salvar, voltar ao padrão e desfazer. O token de desfazer fica aqui, nunca na
// página. `desfazer` devolve se o estado deve ser reenviado.
function criarGravador({ postar, enviarEstado, itemDesconhecido }) {
  let tokenDesfazer = null;
  const recusar = (motivo, extra) => postar({ tipo: 'recusado', motivo, ...extra });

  // Salvar e voltar ao padrão: as chaves só podem ser as da tabela do
  // plugin (os ids que o lerConfiguracao devolve); config mudada em outro
  // lugar volta com a config nova (foco 2).
  const gravar = async (m, nome, argumento, versao) => {
    const cfg = await chamar(m, 'lerConfiguracao');
    const ids = new Set(cfg !== null && typeof cfg === 'object' && Array.isArray(cfg.itens) ? cfg.itens.map((i) => i?.id) : []);
    const chaves = Array.isArray(argumento) ? argumento : Object.keys(argumento);
    if (!chaves.every((k) => ids.has(k))) {
      recusar('invalido', { erros: [{ id: null, texto: itemDesconhecido() }] });
      return;
    }
    const r = await Promise.resolve().then(() => m[nome](argumento, { versao })).catch(() => null);
    if (r !== null && typeof r === 'object' && r.ok === true) {
      tokenDesfazer = r.desfazer !== undefined ? { token: r.desfazer, ate: Date.now() + DESFAZER_MS } : null;
      postar({ tipo: 'salvo', desfazerAte: Date.now() + DESFAZER_MS });
      await enviarEstado(m);
      return;
    }
    const motivo = r !== null && typeof r === 'object' && typeof r.motivo === 'string' ? r.motivo : 'erro';
    if (motivo === 'mudou') recusar('mudou', { config: await chamar(m, 'lerConfiguracao') });
    else if (motivo === 'invalido') recusar('invalido', { erros: errosLimpos(r.erros) });
    else recusar('erro');
  };

  const desfazer = async (m) => {
    const t = tokenDesfazer;
    tokenDesfazer = null;
    if (t === null || Date.now() > t.ate) {
      recusar('mudou', { config: await chamar(m, 'lerConfiguracao') });
      return false;
    }
    const r = await Promise.resolve().then(() => m.desfazer(t.token)).catch(() => null);
    if (r === null || typeof r !== 'object' || r.ok !== true) recusar(r?.motivo === 'mudou' ? 'mudou' : 'erro', { config: await chamar(m, 'lerConfiguracao') });
    return true;
  };

  return { gravar, desfazer };
}

// ------------------------------------------------------------- Hadouken Ensina
const CAMINHO_MAX = 1_000;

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

const ID_LICAO = /^[a-z0-9-]{2,60}$/;

// Sem o plugin, ou com um anterior ao painel (a extensão pode se atualizar antes).
const semEstado = (m) => (m ? 'plugin-antigo' : 'sem-plugin');
const mensagemDe = (e) => (typeof e === 'string' ? { tipo: e } : { tipo: 'licoes', idioma: e.idioma, licoes: e.licoes, escondidas: e.escondidas });

module.exports = {
  NOME_CONTA, PASTA_CONTAS, COMPLETO_WIN, apiDe, arquivoDaPasta, barraSaudeValida, chamar, completo, contaValida, criarCarregador, criarGravador,
  dirDados, estadoDaTela, estadoValido, ID_LICAO, idiomaDoPlugin, localizar, mensagemDe, mensagemValida, minusculo, objetoSimples, semEstado, versoesDe,
};
