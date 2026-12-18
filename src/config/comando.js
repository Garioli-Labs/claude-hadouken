// O caminho único de /hadouken:config e /hadouken:limites (spec v0.7.0 §4.1):
// gramática, gravação e texto da resposta. O hook de cada comando, e depois o
// CLI do painel, só chamam executarPedidoConfig, para as formas não divergirem.
// O texto sai só de config/mensagens.js e da tabela (tabela.js): o argumento
// digitado nunca volta (R-C6). O portão de superfície (afrouxar só em
// terminal, desktop e vscode, R-P7) entra com o parâmetro `superficie`
// na Fatia 6; hoje o portão é o do hook (digitado, entrypointSdk). Os ramos
// `agentes` e `janela` (R-C3, Fatia 3) gravam pela trava e pela versão de
// trava.js, sem backup e sem token de desfazer.

const ID_APRENDIZADO = 'aprendizado.ligado';
const DESCRICAO_APRENDIZADO = 'Aprendizado ligado: /hadouken:aprender ligar\\|desligar';

// Os itens que /hadouken:limites mostra e restaura: os inteiros dos grupos dele.
const ehLimite = (grupos) => (i) => i.tipo === 'inteiro' && grupos.includes(i.grupo);

// `aprendizado.ligado` vale pelo ligado.json, não pelo config.json (R-C2).
async function itensDaTabela(dir, lido, comando, GRUPOS_LIMITES) {
  if (comando === 'limites') return lido.itens.filter(ehLimite(GRUPOS_LIMITES));
  const { ligadoExiste } = await import('../aprendizado/arquivos.js');
  const ligado = ligadoExiste(dir);
  // `config padrao` não o restaura (R-C5): padrão null vira "—" na tabela e a
  // descrição aponta o comando que o muda.
  return lido.itens.map((i) => (i.id === ID_APRENDIZADO ? { ...i, valor: ligado, aperto: null, padrao: null, rotulo: DESCRICAO_APRENDIZADO } : i));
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
  let linhaJanela = 'Janela: sem janela, ritmo em 168 h.';
  if (janela !== null) linhaJanela = `Janela: ${j.descreverJanela(janela)}.`;
  else if (aviso !== null) linhaJanela = `Janela: ${aviso}.`;
  return [msg.CABECALHO_AGENTES, ...linhas, ...c.resumirAvisos(lido.avisos), '', linhaJanela];
}

// /hadouken:config agentes …: a gramática, a paleta e os validadores da 0.6.0
// (src/agentes/config.js). Mudança sem efeito responde como o sucesso.
async function executarAgentes({ dir, args, agoraMs }, msg) {
  const [c, { PALETA, paletaEfetiva }, { versaoConfig }] = await Promise.all([import('../agentes/config.js'), import('../agentes/paleta.js'), import('./trava.js')]);
  const pedido = c.lerArgsAgentes(args);
  if (pedido.acao === 'erro') return `hadouken: nada mudado. ${pedido.msg}`;
  const linhas = () => {
    const lido = c.lerAgentes(dir);
    return { lido, linhas: paletaEfetiva(lido.agentes).map((e) => msg.linhaAgente(e, PALETA.find((p) => p.nome === e.nome), lido.agentes[e.nome])) };
  };
  if (pedido.acao === 'mostrar') {
    const { lido, linhas: todas } = linhas();
    return [msg.CABECALHO_AGENTES, ...todas, msg.SINTAXE_AGENTES, ...c.resumirAvisos(lido.avisos)].join('\n');
  }
  // A versão antes da leitura do agente atual: se outro gravador entrar no
  // meio, a gravação recusa com `mudou` em vez de combinar com o que já era.
  const versao = versaoConfig(dir);
  const atual = c.lerAgentes(dir).agentes[pedido.nome];
  const r = pedido.acao === 'remover'
    ? c.gravarAgente(dir, pedido.nome, null, { versao, agoraMs })
    : c.gravarAgente(dir, pedido.nome, c.combinarAgente(atual, pedido.valor), { versao, agoraMs });
  if (!r.ok) return r.motivo === 'mudou' ? msg.MUDOU : msg.AGENTES_NAO_GRAVADO;
  const linha = linhas().linhas.find((l) => l.startsWith(`${pedido.nome}:`));
  return pedido.acao === 'remover' ? msg.agentePadrao(pedido.nome, linha) : msg.agenteGravado(linha);
}

// /hadouken:config janela …: a gramática e o validador da 0.6.0 (src/janela.js).
async function executarJanela({ dir, args, agoraMs }, msg) {
  const [j, { versaoConfig }] = await Promise.all([import('../janela.js'), import('./trava.js')]);
  const pedido = j.lerArgsJanela(args);
  if (pedido.acao === 'erro') return `hadouken: nada mudado. ${pedido.msg}`;
  if (pedido.acao === 'mostrar') {
    const { janela, aviso } = j.lerJanela(dir);
    if (janela !== null) return msg.janelaAtual(j.descreverJanela(janela));
    return aviso === null ? msg.JANELA_SEM : `hadouken: ${aviso}.`;
  }
  const r = j.gravarJanela(dir, pedido.acao === 'remover' ? null : pedido.valor, { versao: versaoConfig(dir), agoraMs });
  if (!r.ok) return r.motivo === 'mudou' ? msg.MUDOU : msg.JANELA_NAO_GRAVADA;
  if (pedido.acao === 'remover') return msg.JANELA_REMOVIDA;
  return msg.janelaGravada(j.descreverJanela(j.validarJanela(pedido.valor).janela));
}

// comando: 'config' | 'limites'. Devolve o texto do `reason` do hook.
export async function executarPedidoConfig({ dir, comando, args, agoraMs }) {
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
  if (pedido.acao === 'invalido') return config ? msg.CONFIG_INVALIDO : msg.INVALIDO;
  if (pedido.acao === 'usar-config') return msg.USAR_CONFIG;
  if (pedido.acao === 'usar-aprender') return msg.USAR_APRENDER;
  if (pedido.acao === 'agentes') return executarAgentes({ dir, args: pedido.args, agoraMs }, msg);
  if (pedido.acao === 'janela') return executarJanela({ dir, args: pedido.args, agoraMs }, msg);
  const lido = lerConfiguracao(dir);
  if (pedido.acao === 'mostrar') {
    const extras = config ? await linhasAgentesEJanela(dir, msg) : [];
    return msg.tabela(await itensDaTabela(dir, lido, comando, GRUPOS_LIMITES), lido.avisos, comando, extras);
  }
  const opcoes = { versao: lido.versao, agoraMs };
  let r;
  if (pedido.acao === 'gravar') r = gravarConfiguracao(dir, { [pedido.id]: pedido.valor }, opcoes);
  else if (pedido.acao === 'padrao') r = voltarAoPadrao(dir, [pedido.id], opcoes);
  else r = voltarAoPadrao(dir, idsDoPadraoTudo(comando, ITENS, GRUPOS_LIMITES), opcoes);
  if (!r.ok) {
    if (r.motivo === 'invalido') return msg.recusado(r.erros);
    return r.motivo === 'mudou' ? msg.MUDOU : msg.NAO_GRAVADO;
  }
  if (pedido.acao === 'padrao-tudo') return config ? msg.CONFIG_PADRAO_TUDO : msg.PADRAO_LIMITES;
  const item = ITEM[pedido.id];
  if (pedido.acao === 'padrao') return msg.padrao(item);
  const antes = lido.itens.find((i) => i.id === pedido.id);
  return msg.gravado(item, pedido.valor, r.afrouxou.includes(pedido.id) && antes.aperto !== null);
}
