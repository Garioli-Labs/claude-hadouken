import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import nucleo from '../../vscode/nucleo.cjs';
import { textos } from '../idioma-textos.js';
import { acharZed } from './achar.js';
import { ABAS, ajustes, desenhar, limpo } from './tela.js';

// O painel do Hadouken numa aba de terminal do Zed (v1.2.0): limites,
// configuração e Ensina, pelo teclado. Usa a mesma API das telas do VS Code e do
// Orca; o que é só daqui é o teclado e o relógio.
//
// O Ensina fica ligado enquanto a aba dele está aberta, como no VS Code.

const T = textos('consumo');
const { arquivoDaPasta, criarCarregador, estadoDaTela, ID_LICAO, versoesDe } = nucleo;

const TIQUE_MS = 2_000;
const ESTADO_MS = 5_000;
const LEITURA_MIN_MS = 30_000; // o mesmo piso do VS Code entre leituras do uso
const AVISO_MS = 15_000; // o prazo do desfazer
const SUPERFICIE = 'zed'; // quem gravou, no rastro do que afrouxou

const chamar = (m, nome, ...args) => Promise.resolve().then(() => (typeof m[nome] === 'function' ? m[nome](...args) : null)).catch(() => null);

const MOTIVOS = Object.freeze({
  __proto__: null,
  mudou: () => T('A configuração mudou em outro lugar; os valores novos já estão aqui. Tente de novo.'),
  erro: () => T('Não deu para salvar agora.'),
});

export function abrirNoZed(arquivo, linha, exe = acharZed()) {
  return new Promise((resolve) => {
    if (exe === null) resolve(false);
    else execFile(exe, [linha === null ? arquivo : `${arquivo}:${linha}`], { windowsHide: true, timeout: 10_000 }, (erro) => resolve(!erro));
  });
}

// Com um arquivo solto aberto, a raiz que o Zed informa é o próprio arquivo.
function pastaDe(raiz) {
  try {
    return raiz !== null && fs.statSync(raiz).isFile() ? path.dirname(raiz) : raiz;
  } catch {
    return raiz;
  }
}

// O que as três abas dividem: a tela, as leituras do plugin, o aviso e o desfazer.
function criarBase({ pasta, carregador, agora }) {
  const janela = `zed-${process.pid}-${randomBytes(4).toString('hex')}`;
  const ui = { aba: 'limites', ajuste: null, editando: null, licao: null, aviso: null };
  const tela = { estado: null, licoes: null, versao: null, ui };
  let desfazer = null; // o que o z desfaz, até ui.aviso sair
  let lidoEm = -Infinity;
  let proximaLeituraEm = -Infinity;
  let leitura = null;
  let ultimoMotivo;
  let ensinaAberto = false;

  const avisar = (texto, { erro = false, volta = null } = {}) => {
    desfazer = volta;
    ui.aviso = { texto, erro, ate: agora() + AVISO_MS };
  };
  const pegar = async (forcar = false) => { carregador.trocarSeShimMudou(); return carregador.carregar(forcar); };

  const lerEstado = async (m) => {
    lidoEm = agora();
    tela.versao = versoesDe(await chamar(m, 'estadoVersao')).instalada;
    tela.estado = await estadoDaTela(m, { ultimoMotivo, semLeitura: T('sem leitura') });
  };

  // Uma leitura do uso por vez; ela leva segundos e a tela não espera.
  const lerUso = (m, opcoes) => {
    proximaLeituraEm = agora() + LEITURA_MIN_MS;
    leitura ??= Promise.resolve()
      .then(() => m.talvezAtualizar(opcoes))
      .then((r) => { ultimoMotivo = typeof r?.motivo === 'string' ? r.motivo : undefined; lidoEm = -Infinity; }, () => {})
      .finally(() => { leitura = null; });
    return leitura;
  };

  const lerEnsina = async (m) => {
    ensinaAberto = true;
    const r = pasta === null ? null : await chamar(m, 'ensinaEstado', { pastas: [pasta], janela, visivel: true });
    tela.licoes = pasta === null ? null : (r?.licoes ?? tela.licoes ?? []);
  };
  const fecharEnsina = async () => {
    if (!ensinaAberto) return;
    ensinaAberto = false;
    await (await pegar())?.ensinaFechar?.(janela);
  };

  const tique = async (forcar = false) => {
    if (ui.aviso !== null && agora() >= ui.aviso.ate) { ui.aviso = null; desfazer = null; }
    const m = await pegar(forcar);
    if (m === null) { tela.estado = null; return; }
    if (agora() - lidoEm >= ESTADO_MS) await lerEstado(m);
    if (agora() >= proximaLeituraEm) lerUso(m, {});
    if (ui.aba === 'ensina') await lerEnsina(m);
  };

  const irPara = async (aba) => {
    ui.aba = aba;
    ui.editando = null;
    // O aviso, e o z que ele oferece, são da aba em que a mudança foi feita.
    ui.aviso = null;
    desfazer = null;
    if (aba !== 'ensina') await fecharEnsina();
    else if (tela.estado !== null) await lerEnsina(await pegar());
  };

  const voltarAtras = async () => {
    if (desfazer === null) return;
    const volta = desfazer;
    const r = await Promise.resolve().then(volta).catch(() => null);
    if (r?.ok === true) avisar(T('Desfeito.'));
    else avisar((MOTIVOS[r?.motivo] ?? MOTIVOS.erro)(), { erro: true });
    const m = await pegar();
    if (m !== null) await lerEstado(m);
  };
  // Uma leitura em curso termina antes: a pedida pela pessoa não se perde.
  const lerUsoAgora = (m) => Promise.resolve(leitura).then(() => lerUso(m, { forcar: true }));

  return { tela, ui, pasta, avisar, pegar, lerEstado, lerUsoAgora, lerEnsina, fecharEnsina, tique, irPara, voltarAtras };
}

function teclasDosLimites({ tela, ui, avisar, pegar, lerEstado, lerUsoAgora, tique }, mudou) {
  return {
    u: async () => {
      const m = await pegar();
      if (m === null) return;
      avisar(T('Lendo o uso…'));
      lerUsoAgora(m).then(async () => { ui.aviso = null; await tique(); mudou(); }).catch(() => {});
    },
    l: async () => {
      const acao = tela.estado?.saude?.acaoLeve ?? null;
      const m = await pegar();
      if (acao === null || m === null) return;
      await chamar(m, 'mudarModo', acao === 'ligar');
      await lerEstado(m);
    },
  };
}

function criarConfiguracao({ tela, ui, avisar, pegar, lerEstado }) {
  const lista = () => ajustes(tela.estado);
  const escolhido = () => lista().find((i) => i.id === ui.ajuste) ?? lista()[0];
  const mover = (passo) => {
    const itens = lista();
    const n = itens.indexOf(escolhido()) + passo;
    ui.ajuste = itens[Math.min(itens.length - 1, Math.max(0, n))]?.id ?? null;
  };
  const pularGrupo = (sentido) => {
    const itens = lista();
    const grupos = [...new Set(itens.map((i) => i.grupo))];
    const n = Math.min(grupos.length - 1, Math.max(0, grupos.indexOf(escolhido()?.grupo) + sentido));
    ui.ajuste = itens.find((i) => i.grupo === grupos[n])?.id ?? null;
  };

  const depoisDeGravar = async (m, r) => {
    if (r?.ok === true) {
      const frouxo = Array.isArray(r.afrouxou) && r.afrouxou.length > 0;
      avisar(frouxo ? T('Salvo, e já vale. Ficou mais frouxo que antes; z desfaz.') : T('Salvo. z desfaz.'), { volta: () => m.desfazer(r.desfazer, { superficie: SUPERFICIE }) });
    } else {
      const erros = r?.motivo === 'invalido' && Array.isArray(r.erros) ? r.erros.map((e) => e?.texto).filter((x) => typeof x === 'string') : [];
      avisar(erros.length > 0 ? erros.join(' · ') : (MOTIVOS[r?.motivo] ?? MOTIVOS.erro)(), { erro: true });
    }
    await lerEstado(m);
  };
  const gravar = async (i, valor) => {
    const m = await pegar();
    if (m === null) return;
    if (i.id === 'aprendizado.ligado') {
      // Mexe no settings.json do Claude Code: tem gravação própria, sem desfazer.
      const r = await chamar(m, valor ? 'ligarAprendizado' : 'desligarAprendizado', { superficie: SUPERFICIE });
      if (r?.ok === true) avisar(T('Salvo.'));
      else avisar(MOTIVOS.erro(), { erro: true });
      await lerEstado(m);
      return;
    }
    await depoisDeGravar(m, await chamar(m, 'gravarConfiguracao', { [i.id]: valor }, { versao: tela.estado.config.versao, superficie: SUPERFICIE }));
  };
  const mudar = async (i) => {
    if (i.tipo === 'inteiro') { ui.editando = String(i.valor); return; }
    if (i.tipo === 'booleano') { await gravar(i, !i.valor); return; }
    const opcoes = Object.keys(i.opcoes);
    await gravar(i, opcoes[(opcoes.indexOf(i.valor) + 1) % opcoes.length]);
  };
  const editar = async ({ name, sequence }) => {
    if (name === 'escape') ui.editando = null;
    else if (name === 'backspace') ui.editando = ui.editando.slice(0, -1);
    else if (/^\d$/.test(sequence ?? '') && ui.editando.length < 6) ui.editando += sequence;
    else if (name === 'return' || name === 'enter') {
      const texto = ui.editando;
      ui.editando = null;
      if (texto !== '' && Number(texto) !== escolhido().valor) await gravar(escolhido(), Number(texto));
    }
  };

  const teclas = {
    up: () => mover(-1), down: () => mover(1), pageup: () => pularGrupo(-1), pagedown: () => pularGrupo(1), home: () => mover(-Infinity), end: () => mover(Infinity),
    return: () => escolhido() && mudar(escolhido()),
    space: () => escolhido() && mudar(escolhido()),
    p: async () => {
      const i = escolhido();
      const m = await pegar();
      if (i === undefined || m === null || i.valor === i.padrao) return;
      if (i.id === 'aprendizado.ligado') await gravar(i, i.padrao);
      else await depoisDeGravar(m, await chamar(m, 'voltarAoPadrao', [i.id], { versao: tela.estado.config.versao, superficie: SUPERFICIE }));
    },
  };
  return { editar, teclas };
}

function teclasDoEnsina({ tela, ui, pasta, avisar, pegar, lerEnsina }, abrir) {
  const licaoAtual = () => tela.licoes?.find((l) => l.chave === ui.licao) ?? tela.licoes?.[0];
  const moverLicao = (passo) => {
    const n = tela.licoes?.indexOf(licaoAtual()) ?? -1;
    if (n !== -1) ui.licao = tela.licoes[Math.min(tela.licoes.length - 1, Math.max(0, n + passo))].chave;
  };
  // Devolve se ficou guardado.
  const saber = async (id, sim) => {
    const m = await pegar();
    if (m === null || (id !== null && !ID_LICAO.test(id)) || await chamar(m, 'ensinaSabida', id, sim) !== true) return false;
    ui.licao = null;
    await lerEnsina(m);
    return true;
  };
  const naoSalvou = () => avisar(MOTIVOS.erro(), { erro: true });
  const verNoCodigo = async (l) => {
    // Só arquivo que existe dentro do projeto: o caminho vem da conversa.
    const arquivo = pasta === null ? null : arquivoDaPasta(l.caminho, [pasta]);
    if (arquivo === null || !await abrir(arquivo, l.linha)) avisar(T`Não deu para abrir ${limpo(l.arquivo)}.`, { erro: true });
  };

  return {
    up: () => moverLicao(-1), down: () => moverLicao(1),
    return: () => licaoAtual() && verNoCodigo(licaoAtual()),
    s: async () => {
      const l = licaoAtual();
      if (l === undefined) return;
      if (await saber(l.id, true)) avisar(T('Certo, não explico mais essa. z desfaz.'), { volta: async () => ({ ok: await saber(l.id, false) }) });
      else naoSalvou();
    },
    t: async () => { if (!await saber(null, false)) naoSalvou(); },
  };
}

// `pasta`: a do projeto aberto no Zed (ou o arquivo solto), ou null. `mudou`:
// chamado quando a tela precisa ser redesenhada.
export function criarPainel({ pasta, mudou, carregador = criarCarregador(), abrir = abrirNoZed, agora = Date.now }) {
  const base = criarBase({ pasta: pastaDe(pasta), carregador, agora });
  const { tela, ui, tique, irPara, voltarAtras } = base;
  const { editar, teclas: config } = criarConfiguracao(base);
  const TECLAS = { limites: teclasDosLimites(base, mudou), config, ensina: teclasDoEnsina(base, abrir) };

  // `k`: a tecla como o readline a entrega. Devolve false quando é para sair.
  const tecla = async (k) => {
    if (k.ctrl && k.name === 'c') return false;
    // O Esc sozinho chega com meta.
    if (k.ctrl || (k.meta && k.name !== 'escape')) return true;
    if (ui.editando !== null) { await editar(k); return true; }
    if (k.name === 'q') return false;
    const vizinha = { left: -1, right: 1, tab: k.shift ? -1 : 1 }[k.name];
    if (vizinha !== undefined) await irPara(ABAS[(ABAS.indexOf(ui.aba) + vizinha + ABAS.length) % ABAS.length]);
    // Sem o plugin só há uma coisa a fazer, em qualquer aba: tentar de novo.
    else if (tela.estado === null) {
      if (k.name === 'u') await tique(true);
    } else if (k.name === 'z') await voltarAtras();
    else {
      const daAba = TECLAS[ui.aba];
      const nome = k.name === 'enter' ? 'return' : k.name;
      if (Object.hasOwn(daAba, nome ?? '')) await daAba[nome]();
    }
    return true;
  };

  return { tela, tique, tecla, fechar: base.fecharEnsina };
}

const ENTRAR = '\x1b[?1049h\x1b[?25l\x1b[?7l';
const SAIR = '\x1b[?7h\x1b[?25h\x1b[?1049l';

// Dentro do Claude Code, ou sem um terminal de verdade, não abre: a
// configuração é da pessoa, e aqui ela muda com uma tecla.
export const podeAbrir = ({ entrada, saida, env = process.env }) => entrada.isTTY === true && saida.isTTY === true && !env.CLAUDECODE;

export async function rodarPainel({ pasta, entrada = process.stdin, saida = process.stdout, env = process.env, tiqueMs = TIQUE_MS, ...deps }) {
  if (!podeAbrir({ entrada, saida, env })) return false;
  let mostrado = '';
  let acabou = false;
  const desenharJa = () => {
    if (acabou) return; // o terminal já foi devolvido
    const linhas = desenhar(painel.tela, { colunas: saida.columns || 80, linhas: (saida.rows || 24) - 1 }); // o Zed corta a última linha ao meio
    const texto = `\x1b[H${linhas.map((l) => `${l}\x1b[K`).join('\r\n')}\x1b[J`;
    if (texto !== mostrado) saida.write(texto);
    mostrado = texto;
  };
  const painel = criarPainel({ pasta, mudou: desenharJa, ...deps });
  // Uma coisa por vez: tecla no meio de uma gravação espera a vez dela.
  let fila = Promise.resolve();
  const naFila = (f) => { fila = fila.then(f).catch(() => {}).then(desenharJa); return fila; };

  const restaurar = () => { saida.write(SAIR); };
  process.once('exit', restaurar);
  saida.write(ENTRAR);
  readline.emitKeypressEvents(entrada);
  entrada.setRawMode(true);
  entrada.resume();
  let relogio;
  await new Promise((resolve) => {
    entrada.on('keypress', (_, k) => {
      if (k.ctrl && k.name === 'c') resolve(); // não espera a fila
      else naFila(async () => { if (!await painel.tecla(k)) resolve(); });
    });
    for (const evento of ['end', 'close', 'error']) entrada.once(evento, resolve);
    for (const sinal of ['SIGTERM', 'SIGHUP']) process.once(sinal, resolve);
    saida.on('error', resolve);
    saida.on('resize', () => { mostrado = ''; naFila(() => {}); });
    let ocupado = false;
    const tique = () => {
      if (ocupado) return;
      ocupado = true;
      naFila(() => painel.tique()).finally(() => { ocupado = false; });
    };
    relogio = setInterval(tique, tiqueMs);
    tique();
  });
  acabou = true;
  clearInterval(relogio);
  await painel.fechar().catch(() => {});
  entrada.setRawMode(false);
  entrada.pause();
  process.removeListener('exit', restaurar);
  restaurar();
  return true;
}

