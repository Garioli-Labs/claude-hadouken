// O caminho único de /hadouken:config e /hadouken:limites (spec v0.7.0 §4.1):
// gramática, gravação e texto da resposta. O hook de cada comando, e depois o
// CLI do painel, só chamam executarPedidoConfig, para as formas não divergirem.
// O texto sai só de config/mensagens.js e da tabela (tabela.js): o argumento
// digitado nunca volta (R-C6). O portão de superfície (afrouxar só em
// terminal, desktop e vscode, R-P7) entra com o parâmetro `superficie`
// na Fatia 6; hoje o portão é o do hook (digitado, entrypointSdk).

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
  const lido = lerConfiguracao(dir);
  if (pedido.acao === 'mostrar') return msg.tabela(await itensDaTabela(dir, lido, comando, GRUPOS_LIMITES), lido.avisos, comando);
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
