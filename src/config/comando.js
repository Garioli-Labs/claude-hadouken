// O caminho único de /hadouken:config e /hadouken:limites (spec v0.7.0 §4.1):
// gramática, gravação e texto da resposta. O hook de cada comando, e depois o
// CLI do painel, só chamam executarPedidoConfig, para as formas não divergirem.
// O texto sai só de config/mensagens.js e da tabela (tabela.js): o argumento
// digitado nunca volta (R-C6). O portão de superfície (R-P7): quem grava
// diz de que superfície vem (`superficie`); afrouxar (afrouxaOperacao) só vale
// em SUPERFICIES_AFROUXAR; ausente ou desconhecida vale como mobile e só
// aperta. Os ramos `agentes` e `janela` (R-C3, Fatia 3) gravam pela trava e
// pela versão de trava.js, sem backup e sem token de desfazer.

import { textos } from '../idioma-textos.js';

const T = textos('config');

const ID_APRENDIZADO = 'aprendizado.ligado';
export const SUPERFICIES_AFROUXAR = Object.freeze(['terminal', 'desktop', 'vscode']);

// Se a operação afrouxa a proteção (afrouxar = aprovar o que o valor anterior
// não aprovava; spec §3.4, A6). `op` é uma de:
//   { tipo: 'gravar', mudancas }        itens e valores
//   { tipo: 'padrao', ids }             itens que voltam ao padrão
//   { tipo: 'desfazer', token }         os `antes` do token (null = padrão)
//   { tipo: 'agente', nome, valor }     a entrada nova do agente (null = padrão)
//   { tipo: 'subida-remover' }          só aperta
//   { tipo: 'janela', remover }         toda gravação de janela afrouxa, inclusive off (§3.4)
//   { tipo: 'aprendizado' }             ligar e desligar só em superfície permitida
//   { tipo: 'modo' }                    modo leve só aperta
// Tipo desconhecido, forma inválida ou falha: afrouxa (na dúvida, recusa).
export async function afrouxaOperacao(dir, op) {
  try {
    switch (op?.tipo) {
      case 'gravar': case 'padrao': case 'desfazer': return await afrouxaItens(dir, op);
      case 'agente': return await afrouxaEntradaAgente(dir, op);
      case 'subida-remover': case 'modo': return false;
      case 'janela': return true;
      case 'aprendizado': return true;
      default: return true;
    }
  } catch {
    return true;
  }
}

async function afrouxaItens(dir, op) {
  const [{ lerConfiguracao, validar }, { ITEM }] = await Promise.all([import('./ler.js'), import('./tabela.js')]);
  let valores;
  if (op.tipo === 'gravar') valores = op.mudancas;
  else if (op.tipo === 'padrao') valores = Object.fromEntries(op.ids.map((id) => [id, ITEM[id].padrao]));
  else valores = Object.fromEntries(Object.entries(op.token.antes).map(([id, v]) => [id, v === null ? ITEM[id].padrao : v]));
  return validar(valores, lerConfiguracao(dir)).afrouxa.length > 0;
}

async function afrouxaEntradaAgente(dir, { nome, valor }) {
  const [c, { paletaEfetiva }] = await Promise.all([import('../agentes/config.js'), import('../agentes/paleta.js')]);
  const efetivo = (entrada) => paletaEfetiva({ [nome]: entrada }).find((a) => a.nome === nome);
  const atual = c.lerAgentes(dir).agentes;
  return c.afrouxaAgente(nome, efetivo(Object.hasOwn(atual, nome) ? atual[nome] : null), efetivo(valor));
}

const podeAfrouxar = (superficie) => SUPERFICIES_AFROUXAR.includes(superficie);

// Depois de uma gravação de agente ou de janela com sucesso que afrouxou (spec
// §3.5, R-E1): um evento e um item de aviso por alvo, no módulo carregado só
// aqui. Os itens registram no gravador (gravar.js). Nunca lança e a resposta ao
// usuário não depende dele (E5); o CLI do painel usa a mesma.
export async function registrarAfrouxadas(dir, superficie, alvos, agoraMs) {
  try {
    const { registrarAfrouxada } = await import('./afrouxada.js');
    for (const alvo of alvos) registrarAfrouxada(dir, superficie, alvo, agoraMs);
  } catch { /* sem registro; a config já foi gravada */ }
}
const descricaoAprendizado = () => T('Aprendizado ligado: /hadouken:aprender ligar\\|desligar');

// Os itens que /hadouken:limites mostra e restaura: os inteiros dos grupos dele.
const ehLimite = (grupos) => (i) => i.tipo === 'inteiro' && grupos.includes(i.grupo);

// `aprendizado.ligado` vale pelo ligado.json, não pelo config.json (R-C2).
async function itensDaTabela(dir, lido, comando, GRUPOS_LIMITES) {
  if (comando === 'limites') return lido.itens.filter(ehLimite(GRUPOS_LIMITES));
  const { ligadoExiste } = await import('../aprendizado/arquivos.js');
  const ligado = ligadoExiste(dir);
  // `config padrao` não o restaura (R-C5): padrão null vira "—" na tabela e a
  // descrição aponta o comando que o muda.
  return lido.itens.map((i) => (i.id === ID_APRENDIZADO ? { ...i, valor: ligado, aperto: null, padrao: null, rotulo: descricaoAprendizado() } : i));
}

function idsDoPadraoTudo(comando, ITENS, GRUPOS_LIMITES) {
  if (comando === 'limites') return ITENS.filter(ehLimite(GRUPOS_LIMITES)).map((i) => i.id);
  return ITENS.filter((i) => i.id !== ID_APRENDIZADO).map((i) => i.id);
}

// A tabela do `config` termina com a paleta efetiva dos agentes e a janela.
async function linhasAgentesEJanela(dir, msg) {
  const [c, { PALETA, paletaEfetiva }, j] = await Promise.all([import('../agentes/config.js'), import('../agentes/paleta.js'), import('../janela.js')]);
  const lido = c.lerAgentes(dir);
  const linhas = paletaEfetiva(lido.agentes).map((e) => msg.linhaAgente(e, PALETA.find((p) => p.nome === e.nome), lido.agentes[e.nome]));
  const { janela, aviso } = j.lerJanela(dir);
  let linhaJanela = T('Janela: sem janela, ritmo em 168 h.');
  if (janela !== null) linhaJanela = T`Janela: ${j.descreverJanela(janela)}.`;
  else if (aviso !== null) linhaJanela = T`Janela: ${aviso}.`;
  return [msg.CABECALHO_AGENTES(), ...linhas, ...c.resumirAvisos(lido.avisos), '', linhaJanela];
}

// /hadouken:config agentes …: a gramática, a paleta e os validadores da 0.6.0
// (src/agentes/config.js). Mudança sem efeito responde como o sucesso.
async function executarAgentes({ dir, args, agoraMs, superficie }, msg) {
  const [c, { PALETA, paletaEfetiva }, { versaoConfig }] = await Promise.all([import('../agentes/config.js'), import('../agentes/paleta.js'), import('./trava.js')]);
  const pedido = c.lerArgsAgentes(args);
  if (pedido.acao === 'erro') return T`hadouken: nada mudado. ${pedido.msg}`;
  const linhas = () => {
    const lido = c.lerAgentes(dir);
    return { lido, linhas: paletaEfetiva(lido.agentes).map((e) => msg.linhaAgente(e, PALETA.find((p) => p.nome === e.nome), lido.agentes[e.nome])) };
  };
  if (pedido.acao === 'mostrar') {
    const { lido, linhas: todas } = linhas();
    return [msg.CABECALHO_AGENTES(), ...todas, msg.SINTAXE_AGENTES(), ...c.resumirAvisos(lido.avisos)].join('\n');
  }
  // A versão antes da leitura do agente atual: se outro gravador entrar no
  // meio, a gravação recusa com `mudou` em vez de combinar com o que já era.
  const versao = versaoConfig(dir);
  const atual = c.lerAgentes(dir).agentes[pedido.nome];
  const valor = pedido.acao === 'remover' ? null : c.combinarAgente(atual, pedido.valor);
  const afrouxa = await afrouxaOperacao(dir, { tipo: 'agente', nome: pedido.nome, valor });
  if (!podeAfrouxar(superficie) && afrouxa) return msg.RECUSADO_SUPERFICIE();
  const r = c.gravarAgente(dir, pedido.nome, valor, { versao, agoraMs });
  if (!r.ok) return r.motivo === 'mudou' ? msg.MUDOU() : msg.AGENTES_NAO_GRAVADO();
  if (afrouxa && r.semEfeito !== true) await registrarAfrouxadas(dir, superficie, [`agente.${pedido.nome}`], agoraMs);
  const linha = linhas().linhas.find((l) => l.startsWith(`${pedido.nome}:`));
  return pedido.acao === 'remover' ? msg.agentePadrao(pedido.nome, linha) : msg.agenteGravado(linha);
}

// /hadouken:config janela …: a gramática e o validador da 0.6.0 (src/janela.js).
async function executarJanela({ dir, args, agoraMs, superficie }, msg) {
  const [j, { versaoConfig }] = await Promise.all([import('../janela.js'), import('./trava.js')]);
  const pedido = j.lerArgsJanela(args);
  if (pedido.acao === 'erro') return T`hadouken: nada mudado. ${pedido.msg}`;
  if (pedido.acao === 'mostrar') {
    const { janela, aviso } = j.lerJanela(dir);
    if (janela !== null) return msg.janelaAtual(j.descreverJanela(janela));
    return aviso === null ? msg.JANELA_SEM() : `hadouken: ${aviso}.`;
  }
  const afrouxa = await afrouxaOperacao(dir, { tipo: 'janela', remover: pedido.acao === 'remover' });
  if (!podeAfrouxar(superficie) && afrouxa) return msg.RECUSADO_SUPERFICIE();
  const r = j.gravarJanela(dir, pedido.acao === 'remover' ? null : pedido.valor, { versao: versaoConfig(dir), agoraMs });
  if (!r.ok) return r.motivo === 'mudou' ? msg.MUDOU() : msg.JANELA_NAO_GRAVADA();
  if (afrouxa && r.semEfeito !== true) await registrarAfrouxadas(dir, superficie, ['janela'], agoraMs);
  if (pedido.acao === 'remover') return msg.JANELA_REMOVIDA();
  return msg.janelaGravada(j.descreverJanela(j.validarJanela(pedido.valor).janela));
}

// /hadouken:config modelos …: quem fixou uma versão antiga de propósito cala o
// aviso daquela família (modelos/registro.js).
async function executarModelos({ dir, args }, msg) {
  const [{ lerArgsModelos }, { marcarManter, resumo }] = await Promise.all([import('./pedido.js'), import('../modelos/registro.js')]);
  const pedido = lerArgsModelos(args);
  if (pedido === null) return msg.MODELOS_INVALIDO();
  if (pedido.familia !== null && !marcarManter(dir, pedido.familia, pedido.manter).ok) return msg.NAO_GRAVADO();
  return msg.modelos(resumo(dir));
}

// /hadouken:config projeto …: a exceção de um projeto só. A pasta vem da
// sessão, nunca do argumento.
async function executarProjeto({ dir, args, agoraMs, cwd }, msg) {
  const [{ lerArgsProjeto }, { gravarNoProjeto }, { configQualidade }, { versaoConfig }] = await Promise.all([
    import('./pedido.js'), import('../qualidade/config.js'), import('./ler.js'), import('./trava.js'),
  ]);
  const pedido = lerArgsProjeto(args);
  if (pedido === null) return msg.PROJETO_INVALIDO();
  if (typeof cwd !== 'string') return msg.PROJETO_SEM_PASTA();
  if (pedido.recurso !== null) {
    const r = gravarNoProjeto(dir, { ...pedido, cwd }, { versao: versaoConfig(dir), agoraMs });
    if (!r.ok) return r.motivo === 'mudou' ? msg.MUDOU() : msg.NAO_GRAVADO();
  }
  return msg.projeto(configQualidade(dir, cwd));
}

// comando: 'config' | 'limites'. Devolve o texto do `reason` do hook.
// superficie: 'terminal' | 'desktop' | 'vscode' afrouxam; qualquer outra (ou
// ausente) só aperta (R-P7). O hook passa 'terminal'; o CLI do painel, a da
// sessão.
export async function executarPedidoConfig({ dir, comando, args, agoraMs, superficie, cwd }) {
  const config = comando === 'config';
  const [{ lerPedidoLimites, lerPedidoConfig, GRUPOS_LIMITES }, { lerConfiguracao }, { gravarConfiguracao, voltarAoPadrao }, { ITEM, ITENS }, msg] = await Promise.all([
    import('./pedido.js'),
    import('./ler.js'),
    import('./gravar.js'),
    import('./tabela.js'),
    import('./mensagens.js'),
  ]);
  const argumento = typeof args === 'string' ? args : '';
  const pedido = config ? lerPedidoConfig(argumento) : lerPedidoLimites(argumento);
  if (pedido.acao === 'invalido') return config ? msg.CONFIG_INVALIDO() : msg.INVALIDO();
  if (pedido.acao === 'usar-config') return msg.USAR_CONFIG();
  if (pedido.acao === 'usar-aprender') return msg.USAR_APRENDER();
  if (pedido.acao === 'agentes') return executarAgentes({ dir, args: pedido.args, agoraMs, superficie }, msg);
  if (pedido.acao === 'janela') return executarJanela({ dir, args: pedido.args, agoraMs, superficie }, msg);
  if (pedido.acao === 'modelos') return executarModelos({ dir, args: pedido.args }, msg);
  if (pedido.acao === 'projeto') return executarProjeto({ dir, args: pedido.args, agoraMs, cwd }, msg);
  const lido = lerConfiguracao(dir);
  if (pedido.acao === 'mostrar') {
    const extras = config ? await linhasAgentesEJanela(dir, msg) : [];
    return msg.tabela(await itensDaTabela(dir, lido, comando, GRUPOS_LIMITES), lido.avisos, comando, extras);
  }
  // O registro de quem afrouxou (R-E1) mora no gravador, que recebe a superfície.
  const opcoes = { versao: lido.versao, agoraMs, superficie };
  const ids = pedido.acao === 'padrao-tudo' ? idsDoPadraoTudo(comando, ITENS, GRUPOS_LIMITES) : [pedido.id];
  const op = pedido.acao === 'gravar' ? { tipo: 'gravar', mudancas: { [pedido.id]: pedido.valor } } : { tipo: 'padrao', ids };
  const afrouxa = await afrouxaOperacao(dir, op);
  if (!podeAfrouxar(superficie) && afrouxa) return msg.RECUSADO_SUPERFICIE();
  let r;
  if (pedido.acao === 'gravar') r = gravarConfiguracao(dir, op.mudancas, opcoes);
  else r = voltarAoPadrao(dir, ids, opcoes);
  if (!r.ok) {
    if (r.motivo === 'invalido') return msg.recusado(r.erros);
    return r.motivo === 'mudou' ? msg.MUDOU() : msg.NAO_GRAVADO();
  }
  if (pedido.acao === 'padrao-tudo') return config ? msg.CONFIG_PADRAO_TUDO() : msg.PADRAO_LIMITES();
  const item = ITEM[pedido.id];
  if (pedido.acao === 'padrao') return msg.padrao(item);
  const antes = lido.itens.find((i) => i.id === pedido.id);
  return msg.gravado(item, pedido.valor, r.afrouxou.includes(pedido.id) && antes.aperto !== null);
}
