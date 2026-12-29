import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nucleo from './nucleo.cjs';

// O Hadouken no Orca (v1.1.0): o uso na barra de status e as duas telas, as
// mesmas do VS Code. Como lá, a lógica mora no plugin do Claude Code, carregada
// pelo shim da pasta de dados; aqui só há o relógio e a conversa com o Orca.
//
// Cada tela pergunta e recebe de volta a lista de mensagens a desenhar. A página
// só existe com o painel à vista (o Orca a fecha ao esconder), então nada é lido
// para uma tela que ninguém vê.

const { arquivoDaPasta, apiDe, chamar, criarCarregador, criarGravador, estadoDaTela, estadoValido, ID_LICAO, idiomaDoPlugin, mensagemDe, mensagemValida, semEstado, versoesDe } = nucleo;

const RELOGIO_MS = 5_000;
const PEDIDO_MIN_MS = 30_000; // o mesmo piso do VS Code entre leituras do uso
const CONSULTA_VERSAO_TIQUES = 120;
const ENSINA_FECHOU_MS = 10_000; // a tela pergunta a cada 2 s
const RESPOSTA_MAX = 900_000; // o Orca recusa resposta de tela acima de 1 MiB
const TEXTO_BARRA_MAX = 64;
const DICA_MAX = 256;
const TEXTOS = Object.freeze({
  pt: Object.freeze({ semModulo: 'Hadouken: abra uma sessão do Claude Code', semLeitura: 'Hadouken: sem leitura', itemDesconhecido: 'item desconhecido' }),
  en: Object.freeze({ semModulo: 'Hadouken: open a Claude Code session', semLeitura: 'Hadouken: no reading', itemDesconhecido: 'unknown setting' }),
});
const TOM = Object.freeze({ __proto__: null, aviso: 'warning', erro: 'danger' });

const semMarcacao = (dica) => dica.replace(/\*\*/g, '').replace(/\n{2,}/g, '\n').trim();
const cortar = (texto, max) => (texto.length <= max ? texto : `${texto.slice(0, max - 1)}…`);

// As lições vêm da mais nova para a mais antiga; as que não cabem ficam de fora.
function licoesQueCabem(licoes) {
  let total = 0;
  const corte = licoes.findIndex((l) => (total += Buffer.byteLength(JSON.stringify(l))) > RESPOSTA_MAX);
  return corte === -1 ? licoes : licoes.slice(0, corte);
}

const tentar = (f) => Promise.resolve().then(f).catch(() => null);

// Uma mensagem por vez: a resposta de uma não leva o que era de outra.
function criarFila() {
  let fim = Promise.resolve();
  return (tarefa) => {
    const vez = fim.then(tarefa);
    fim = vez.catch(() => {});
    return vez;
  };
}

// A pasta do projeto em foco, só desta máquina: o Claude de um projeto remoto
// guarda os dados dele lá.
function criarProjetoEmFoco(orca) {
  const pastas = new Map();
  return async () => {
    const id = (await orca.host.call('workspace.readContext', {}))?.workspaceId;
    if (typeof id !== 'string') return null;
    if (!pastas.has(id)) {
      const { workspaces } = await orca.host.call('workspace.list', {});
      const w = workspaces.find((x) => x.id === id && (x.hostId === null || x.hostId === 'local'));
      if (w === undefined) return null; // de outra máquina, ou ainda fora da lista
      pastas.set(id, w.path);
    }
    return { id, pasta: pastas.get(id) };
  };
}

export default function activate(orca) {
  const { carregar, descartar, trocarSeShimMudou, atual } = criarCarregador();
  let idioma = null;
  let ultimoMotivo;
  let versoes = { nova: null, instalada: null };
  let leitura = null;
  let proximoPedidoEm = 0;
  let tiques = 0;
  let barraEnviada = '';
  const tx = () => TEXTOS[idioma ?? 'en'];

  // `daTela`: o idioma do Orca, que a página informa; vale sem o plugin.
  const lerIdioma = async (m, daTela) => {
    const doPlugin = await idiomaDoPlugin(m);
    if (doPlugin !== null) idioma = doPlugin;
    else if (typeof daTela === 'string') idioma = /^pt\b/i.test(daTela) ? 'pt' : 'en';
  };

  // ---------------------------------------------------------- barra de status
  const estadoDaBarra = (m) => {
    if (m === null) return { text: tx().semModulo, tone: 'neutral', tooltip: 'Hadouken' };
    const e = estadoValido(m.estadoPainel(ultimoMotivo === undefined ? {} : { ultimoMotivo }), tx().semLeitura);
    const seta = versoes.nova === null ? '' : ` ↑ ${versoes.nova}`;
    return { text: cortar(e.texto, TEXTO_BARRA_MAX - seta.length) + seta, tone: TOM[e.nivel] ?? 'neutral', tooltip: cortar(semMarcacao(e.dica), DICA_MAX) || 'Hadouken' };
  };
  const desenharBarra = async (m) => {
    let estado;
    try {
      estado = estadoDaBarra(m);
    } catch {
      descartar(m);
      estado = estadoDaBarra(null);
    }
    const texto = JSON.stringify(estado);
    if (texto === barraEnviada) return;
    await orca.host.call('statusBar.update', { id: 'uso', ...estado });
    barraEnviada = texto;
  };

  // Uma leitura por vez. Nunca rejeita.
  const lerUso = (m, opcoes) => {
    leitura ??= Promise.resolve()
      .then(() => m.talvezAtualizar(opcoes))
      .then((r) => { ultimoMotivo = typeof r?.motivo === 'string' ? r.motivo : undefined; }, () => descartar(m))
      .then(() => desenharBarra(atual()))
      .catch(() => {})
      .finally(() => { leitura = null; });
    return leitura;
  };
  const atualizarUso = async (m) => {
    if (leitura !== null) await leitura;
    await lerUso(m, { forcar: true });
  };

  const tique = async () => {
    try {
      trocarSeShimMudou();
      const m = await carregar(false);
      await lerIdioma(m);
      if (m !== null) {
        if (tiques % CONSULTA_VERSAO_TIQUES === 0) tentar(() => m.talvezConsultarVersao?.({}));
        tiques += 1;
        versoes = versoesDe(await chamar(m, 'estadoVersao'));
      }
      await desenharBarra(m);
      if (m !== null && Date.now() >= proximoPedidoEm) {
        proximoPedidoEm = Date.now() + PEDIDO_MIN_MS;
        lerUso(m, {});
      }
    } catch (e) {
      orca.log(`tique: ${e?.message}`);
    }
  };

  // --------------------------------------------------------- tela de limites
  let saida = [];
  const postar = (msg) => { saida.push(msg); };
  const enviarEstado = async (m) => {
    await lerIdioma(m);
    postar(await estadoDaTela(m, {
      ultimoMotivo, semLeitura: tx().semLeitura, versaoNova: versoes.nova, versaoInstalada: versoes.instalada, conta: null, idioma: idioma ?? 'en', movimentoReduzido: false,
    }));
  };
  const { gravar, desfazer } = criarGravador({ postar, enviarEstado, itemDesconhecido: () => tx().itemDesconhecido });

  const ACOES = {
    tique: () => true,
    pronto: () => true,
    desfazer: (m) => desfazer(m),
    // A leitura leva segundos; o resultado chega no próximo tique da tela.
    atualizarUso: (m) => { atualizarUso(m); return true; },
    salvar: async (m, msg) => { await gravar(m, 'gravarConfiguracao', msg.mudancas, msg.versao); return false; },
    voltarPadrao: async (m, msg) => { await gravar(m, 'voltarAoPadrao', msg.ids, msg.versao); return false; },
    ligarAprendizado: async (m) => { await chamar(m, 'ligarAprendizado'); return true; },
    desligarAprendizado: async (m) => { await chamar(m, 'desligarAprendizado'); return true; },
    ligarLeve: async (m) => { await tentar(() => m.mudarModo(true)); return true; },
    desligarLeve: async (m) => { await tentar(() => m.mudarModo(false)); return true; },
    // Abrir terminal pediria outra permissão ao Orca só para isto: a tela mostra
    // o comando, e a pessoa roda onde quiser.
    atualizarHadouken: async (m) => {
      const c = await tentar(() => m.comandoAtualizar(process.platform));
      if (typeof c?.texto === 'string') postar({ tipo: 'comando', texto: c.texto });
      return false;
    },
  };

  // As ações devolvem se o estado inteiro vai junto na resposta.
  const tratarLimites = async (bruta) => {
    const msg = bruta?.tipo === 'tique' ? { tipo: 'tique' } : mensagemValida(bruta);
    if (msg === null || !Object.hasOwn(ACOES, msg.tipo)) return [];
    saida = [];
    const m = await carregar(msg.tipo === 'pronto');
    await lerIdioma(m, bruta.locale);
    if (m === null || !apiDe(m).janela) return [{ tipo: semEstado(m), idioma: idioma ?? 'en' }];
    if (await ACOES[msg.tipo](m, msg)) await enviarEstado(m);
    return saida;
  };

  // ---------------------------------------------------------- Hadouken Ensina
  const janela = `orca-${process.pid}-${randomBytes(4).toString('hex')}`;
  const projetoEmFoco = criarProjetoEmFoco(orca);
  let licoes = [];
  let fechou = null;

  // O Orca não avisa quando fecha a página: quem parou de perguntar, fechou.
  const marcarAberta = () => {
    clearTimeout(fechou);
    fechou = setTimeout(() => tentar(async () => (await carregar(false))?.ensinaFechar?.(janela)), ENSINA_FECHOU_MS);
    fechou.unref?.();
  };

  const verNoCodigo = async (chave) => {
    const projeto = await projetoEmFoco();
    const arquivo = projeto === null ? null : arquivoDaPasta(licoes.find((l) => l.chave === chave)?.caminho, [projeto.pasta]);
    if (arquivo === null) return [{ tipo: 'sem-arquivo' }];
    // O Orca só abre caminho relativo ao projeto, com barra normal.
    const relativo = path.relative(fs.realpathSync.native(projeto.pasta), arquivo).split(path.sep).join('/');
    await orca.host.call('editor.open', { workspaceId: projeto.id, path: relativo });
    return [];
  };

  const tratarEnsina = async (msg) => {
    const m = await carregar(msg?.tipo === 'pronto');
    if (msg?.tipo === 'ver') {
      try { return await verNoCodigo(msg.chave); } catch { return [{ tipo: 'sem-arquivo' }]; }
    }
    if (msg?.tipo === 'saber' && typeof msg.saber === 'boolean' && typeof msg.id === 'string' && ID_LICAO.test(msg.id)) await m?.ensinaSabida?.(msg.id, msg.saber);
    else if (msg?.tipo === 'todas') await m?.ensinaSabida?.(null, false);
    else if (msg?.tipo !== 'pronto' && msg?.tipo !== 'tique') return [];
    marcarAberta();
    if (typeof m?.ensinaEstado !== 'function') return [mensagemDe(semEstado(m))];
    const projeto = await projetoEmFoco();
    const e = await m.ensinaEstado({ pastas: projeto === null ? [] : [projeto.pasta], janela, visivel: true });
    if (e === null) return [];
    licoes = licoesQueCabem(e.licoes ?? []);
    return [mensagemDe({ ...e, licoes })];
  };

  // Mensagem nenhuma derruba o worker: a tela fica com o que já mostrava.
  const atender = (nome, tratar) => {
    const naVez = criarFila();
    orca.panels.handle(nome, (msg) => naVez(() => tratar(msg)).catch((e) => {
      orca.log(`${nome}: ${e?.message}`);
      return [];
    }));
  };
  atender('limites', tratarLimites);
  atender('ensina', tratarEnsina);

  orca.commands.register('atualizar', async () => {
    const m = await carregar(true);
    await lerIdioma(m);
    if (m === null) await desenharBarra(null);
    else await atualizarUso(m);
  });

  setInterval(tique, RELOGIO_MS);
  return tique();
}
