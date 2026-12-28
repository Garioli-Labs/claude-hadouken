import { combinarAgente, EFFORTS, gravarAgente, lerAgentes } from './agentes/config.js';
import { PALETA, paletaEfetiva } from './agentes/paleta.js';
import { dirDados, ehObjeto } from './base.js';
import { lerAvisoAfrouxadas, marcarAfrouxadasVistas } from './config/afrouxada.js';
import { afrouxaOperacao, executarPedidoConfig, registrarAfrouxadas, SUPERFICIES_AFROUXAR } from './config/comando.js';
import { validar } from './config/ler.js';
import { ITEM, ITENS } from './config/tabela.js';
import { idiomaAtual } from './idioma-textos.js';
import { descreverJanela, gravarJanela, lerArgsJanela, lerJanela } from './janela.js';
import { AGENTE_SUBIDA, lerConfigRoteamento, removerSubida } from './roteamento/config.js';
import { lerModo } from './saude/modo.js';
import {
  desfazer as desfazerGravacao, desligarAprendizado, gravarConfiguracao, lerConfiguracao, ligarAprendizado, mudarModo, voltarAoPadrao,
} from './uso/painel-api.js';

// CLI do painel do /hadouken:config (spec v0.7.0 §4.1): o módulo de hooks
// chama `node painel-cli.js <comando> <json>` por $.process.run e lê uma linha
// JSON do stdout. Sai sempre com 0; o argumento enviado nunca volta na saída
// (R-C6): só texto fixo, ou o texto de tabela.js que o validar devolve.
//
// Portão de afrouxar (spec v0.7.0 R-P7, Fatia 6): todo comando que grava leva
// `superficie` (texto; ausente ou de outro tipo → invalido). Se a operação
// afrouxa (afrouxaOperacao) e a superfície não é terminal, desktop nem vscode,
// a resposta é { ok: false, motivo: 'superficie' } e nada é gravado. O que só
// aperta passa de qualquer superfície.

const INVALIDO = Object.freeze({ ok: false, motivo: 'invalido' });
const SUPERFICIE = Object.freeze({ ok: false, motivo: 'superficie' });
const ERRO = Object.freeze({ ok: false, motivo: 'erro' });
const MUDOU = Object.freeze({ ok: false, motivo: 'mudou' });
const idDeItem = (id) => typeof id === 'string' && Object.hasOwn(ITEM, id);
// O aprendizado liga e desliga por outro caminho (baixa um binário, R-P5): não é item gravável.
const gravavel = (id) => idDeItem(id) && id !== 'aprendizado.ligado';
const NOMES_AGENTE = new Set(PALETA.map((p) => p.nome));
const MODELOS_AGENTE = new Set(['padrao', 'haiku', 'sonnet', 'opus', 'fable', 'off']);
const MOTIVO_FIXO = /^[a-z0-9-]{1,40}$/;

const temSuperficie = (dados) => typeof dados.superficie === 'string';

// `recusa` null deixa seguir; o resultado de recusa fecha o comando. `afrouxa`
// é calculado em toda superfície (spec §3.5, R-E1): depois de uma gravação com
// sucesso que afrouxou, registrar() deixa o rastro. Só chamar com `superficie`
// já conferida por temSuperficie.
async function portao(dados, op) {
  const afrouxa = await afrouxaOperacao(dirDados(), op);
  const recusa = afrouxa && !SUPERFICIES_AFROUXAR.includes(dados.superficie) ? { ...SUPERFICIE } : null;
  return { recusa, afrouxa };
}

// R-E1: o evento e o aviso só depois de gravação com sucesso, que mudou algo e
// afrouxou. Nunca lança; falha aqui não muda a resposta (E5).
async function registrar(dados, afrouxa, r, alvos) {
  if (afrouxa && r.ok === true && r.semEfeito !== true) await registrarAfrouxadas(dirDados(), dados.superficie, alvos, Date.now());
}

// O resultado de gravarConfiguracao, voltarAoPadrao e gravarSubida/Agente/Janela
// para o painel; nada do que o usuário digitou volta (R-C6).
function resultado(r) {
  if (r.ok) {
    if (r.semEfeito === true) return { ok: true, semEfeito: true, versao: r.versao };
    return r.desfazer === undefined ? { ok: true, versao: r.versao } : { ok: true, versao: r.versao, desfazer: r.desfazer, afrouxou: r.afrouxou };
  }
  if (r.motivo === 'invalido') return Array.isArray(r.erros) ? { ok: false, motivo: 'invalido', erros: r.erros } : { ...INVALIDO };
  if (r.motivo === 'mudou') return { ...MUDOU };
  return r.motivo === 'valor' || r.motivo === 'nome' ? { ...INVALIDO } : { ...ERRO };
}

// `visto: true` (só a abertura do painel, caminho de pessoa) consome o aviso de
// config afrouxada depois de lê-lo; qualquer outro valor, ou a ausência, só lê.
// Nenhum outro comando deste CLI consome (decisão do mantenedor, 18/12).
async function ler(dados) {
  const lido = await lerConfiguracao();
  const dir = dirDados();
  if (lido === null || dir === null) return { ...ERRO };
  const itens = lido.itens.map(({ id, grupo, rotulo, unidade, tipo, min, max, opcoes, padrao, valor, aperto }) => ({ id, grupo, rotulo, unidade, tipo, min, max, opcoes, padrao, valor, aperto }));
  const subir = lerConfigRoteamento(dir).config.subir;
  const agentes = paletaEfetiva(lerAgentes(dir).agentes).map((a) => {
    const p = PALETA.find((x) => x.nome === a.nome);
    // O aprendizado grava a subida como `hadouken:<nome>` (ajustar.js); o nome curto também vale.
    // `subidaChave` é a chave que existe no arquivo: o botão da linha remove por ela.
    const chave = [`hadouken:${a.nome}`, a.nome].find((c) => Object.hasOwn(subir, c)) ?? null;
    return { nome: a.nome, model: a.model, effort: a.effort, ativo: a.ativo, padrao: { model: p.model, effort: p.effort }, subida: chave === null ? null : subir[chave], subidaChave: chave };
  });
  const subidas = Object.entries(subir).map(([agente, familia]) => ({ agente, familia })).sort((a, b) => (a.agente < b.agente ? -1 : 1));
  const j = lerJanela(dir);
  const modo = lerModo(dir, Date.now());
  const { linha: afrouxadas, vistos } = lerAvisoAfrouxadas(dir);
  if (dados.visto === true && afrouxadas !== null) marcarAfrouxadasVistas(dir, vistos);
  return {
    ok: true,
    // A janela tem os textos dela e não importa o JS do plugin: pede o idioma aqui.
    idioma: idiomaAtual() === 'en' ? 'en' : 'pt',
    versao: lido.versao,
    itens,
    avisos: lido.avisos,
    agentes,
    subidas,
    janela: { texto: j.janela === null ? null : descreverJanela(j.janela), aviso: j.aviso },
    aprendizado: { ligado: lido.itens.find((i) => i.id === 'aprendizado.ligado')?.valor === true },
    modo: { leve: modo.leve, ateMs: modo.ateMs },
    afrouxadas,
  };
}

async function gravar(dados) {
  const { mudancas, versao } = dados;
  if (!ehObjeto(mudancas) || typeof versao !== 'string') return INVALIDO;
  const ids = Object.keys(mudancas);
  if (ids.length === 0 || !ids.every(gravavel) || !temSuperficie(dados)) return INVALIDO;
  const { recusa } = await portao(dados, { tipo: 'gravar', mudancas });
  if (recusa !== null) return recusa;
  const lido = await lerConfiguracao();
  if (lido === null) return { ...ERRO };
  // Enter num valor igual ao gravado não grava nem gira backup (R-P4, T18),
  // salvo se há aperto do aprendizado a soltar: a forma digitada solta o aperto
  // (validar.afrouxa não vazio), então a gravação segue (auditoria v0.7.0, achado 3).
  const atual = new Map(lido.itens.map((i) => [i.id, i.valor]));
  if (lido.versao === versao && ids.every((id) => atual.has(id) && Object.is(atual.get(id), mudancas[id])) && validar(mudancas, lido).afrouxa.length === 0) return { ok: true, semEfeito: true, versao };
  // O registro de quem afrouxou (R-E1) mora no gravador, que recebe a superfície.
  return resultado(soApertados(await gravarConfiguracao(mudancas, { versao, superficie: dados.superficie }), lido));
}

// O `afrouxou` que o painel recebe lista só o item que tinha aperto do aprendizado quando a gravação
// começou (`lido`): é o que o painel usa para dizer "desfez o aperto" (e2e F5 a).
function soApertados(r, lido) {
  if (!r.ok || !Array.isArray(r.afrouxou)) return r;
  return { ...r, afrouxou: r.afrouxou.filter((id) => lido.itens.find((i) => i.id === id)?.aperto != null) };
}

// Volta itens ao padrão (sem `ids`: todos os de ITENS, menos o aprendizado).
async function padrao(dados) {
  const { versao } = dados;
  if (typeof versao !== 'string') return INVALIDO;
  const ids = dados.ids === undefined ? ITENS.map((i) => i.id).filter(gravavel) : dados.ids;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every(gravavel) || !temSuperficie(dados)) return INVALIDO;
  const { recusa } = await portao(dados, { tipo: 'padrao', ids });
  if (recusa !== null) return recusa;
  const lido = await lerConfiguracao();
  if (lido === null) return { ...ERRO };
  if (lido.versao !== versao) return { ...MUDOU };
  const atual = new Map(lido.itens.map((i) => [i.id, i.valor]));
  // Com aperto do aprendizado a soltar (validar.afrouxa não vazio), segue para gravar (mesmo furo de `gravar`).
  const valoresDoPadrao = Object.fromEntries(ids.map((id) => [id, ITEM[id].padrao]));
  if (ids.every((id) => atual.has(id) && Object.is(atual.get(id), ITEM[id].padrao)) && validar(valoresDoPadrao, lido).afrouxa.length === 0) return { ok: true, semEfeito: true, versao };
  return resultado(soApertados(await voltarAoPadrao(ids, { versao, superficie: dados.superficie }), lido));
}

// Desfaz a última gravação de itens pelo token (D9: só itens têm token).
async function desfazer(dados) {
  const { token } = dados;
  if (!ehObjeto(token) || !ehObjeto(token.antes)) return INVALIDO;
  // antes vazio não desfaz nada: gravaria sem mudar item algum.
  const ids = Object.keys(token.antes);
  if (ids.length === 0 || !ids.every(gravavel) || !temSuperficie(dados)) return INVALIDO;
  // O token vem do painel (estado do módulo): quem o forja não solta a guarda
  // sem o portão. Os valores do token passam por afrouxaOperacao como qualquer gravação.
  const { recusa } = await portao(dados, { tipo: 'desfazer', token });
  if (recusa !== null) return recusa;
  const r = await desfazerGravacao(token, { superficie: dados.superficie });
  // O token novo que a gravação devolve não vale: desfazer não se desfaz.
  return r.ok ? { ok: true, versao: r.versao } : resultado(r);
}

// A entrada nova de agentes.<nome> para a escolha do painel (R-P3).
function entradaDoAgente(nome, atual, escolha) {
  if (Object.hasOwn(escolha, 'effort')) {
    const efetivo = typeof atual.model === 'string' ? atual.model : PALETA.find((p) => p.nome === nome).model;
    return combinarAgente(atual, { model: efetivo, effort: escolha.effort });
  }
  if (escolha.model === 'off') return combinarAgente(atual, { ativo: false });
  // Escolher um modelo religa o agente: combinarAgente mantém `ativo: false`.
  const { ativo: _ativo, ...nova } = combinarAgente(atual, { model: escolha.model });
  return nova;
}

function ehPadraoDoAgente(nome, valor) {
  const e = paletaEfetiva({ [nome]: valor }).find((a) => a.nome === nome);
  const p = PALETA.find((x) => x.nome === nome);
  return e.model === p.model && e.effort === p.effort && e.ativo === true;
}

async function agente(dados) {
  const { nome, escolha, versao } = dados;
  if (typeof versao !== 'string' || typeof nome !== 'string' || !NOMES_AGENTE.has(nome) || !ehObjeto(escolha) || !temSuperficie(dados)) return INVALIDO;
  const chaves = Object.keys(escolha);
  if (chaves.length !== 1) return INVALIDO;
  const dir = dirDados();
  if (dir === null) return { ...ERRO };
  let valor;
  if (chaves[0] === 'model' && typeof escolha.model === 'string' && MODELOS_AGENTE.has(escolha.model)) {
    if (escolha.model === 'padrao') valor = null;
    else valor = entradaDoAgente(nome, atualDoAgente(dir, nome), { model: escolha.model });
  } else if (chaves[0] === 'effort' && typeof escolha.effort === 'string' && EFFORTS.has(escolha.effort)) {
    valor = entradaDoAgente(nome, atualDoAgente(dir, nome), { effort: escolha.effort });
  } else return INVALIDO;
  // Resultado igual ao padrão do agente (modelo e effort padrão, ativo): sai a entrada, sem `model` redundante.
  if (valor !== null && ehPadraoDoAgente(nome, valor)) valor = null;
  const { recusa, afrouxa } = await portao(dados, { tipo: 'agente', nome, valor });
  if (recusa !== null) return recusa;
  if (valor !== null && (await semMudanca(dir, nome, valor, versao))) return { ok: true, semEfeito: true, versao };
  const r = gravarAgente(dir, nome, valor, { versao, agoraMs: Date.now() });
  await registrar(dados, afrouxa, r, [`agente.${nome}`]);
  return resultado(r);
}

// Escolha que deixa modelo, effort e estado do agente como já valem (R-P4):
// não grava entrada redundante. Só com a versão em dia; versão velha segue
// para o gravarAgente, que devolve 'mudou'.
async function semMudanca(dir, nome, valor, versao) {
  const lido = await lerConfiguracao();
  if (lido === null || lido.versao !== versao) return false;
  const efetivo = (agentes) => paletaEfetiva(agentes).find((a) => a.nome === nome);
  const atual = efetivo(lerAgentes(dir).agentes);
  const novo = efetivo({ [nome]: valor });
  return atual.model === novo.model && atual.effort === novo.effort && atual.ativo === novo.ativo;
}

function atualDoAgente(dir, nome) {
  const { agentes } = lerAgentes(dir);
  return Object.hasOwn(agentes, nome) ? agentes[nome] : {};
}

async function subidaRemover(dados) {
  const { agente: nome, versao } = dados;
  if (typeof versao !== 'string' || typeof nome !== 'string' || !AGENTE_SUBIDA.test(nome) || !temSuperficie(dados)) return INVALIDO;
  const dir = dirDados();
  if (dir === null) return { ...ERRO };
  const { recusa } = await portao(dados, { tipo: 'subida-remover' });
  if (recusa !== null) return recusa;
  return resultado(removerSubida(dir, nome, { versao, agoraMs: Date.now() }));
}

async function trocarJanela(dados) {
  const { texto, versao } = dados;
  if (typeof versao !== 'string' || typeof texto !== 'string' || !temSuperficie(dados)) return INVALIDO;
  const pedido = lerArgsJanela(texto);
  if (pedido.acao !== 'gravar' && pedido.acao !== 'remover') return INVALIDO;
  const dir = dirDados();
  if (dir === null) return { ...ERRO };
  const { recusa, afrouxa } = await portao(dados, { tipo: 'janela', remover: pedido.acao === 'remover' });
  if (recusa !== null) return recusa;
  const r = gravarJanela(dir, pedido.acao === 'remover' ? null : pedido.valor, { versao, agoraMs: Date.now() });
  await registrar(dados, afrouxa, r, ['janela']);
  return resultado(r);
}

// Liga ou desliga o aprendizado (baixa o coletor: o módulo chama com prazo de 600 s, R-P5).
async function aprendizado(dados) {
  if (typeof dados.ligar !== 'boolean' || !temSuperficie(dados)) return INVALIDO;
  const { recusa } = await portao(dados, { tipo: 'aprendizado' });
  if (recusa !== null) return recusa;
  // O rastro de afrouxar (R-E1) sai do painel-api, que só registra se o estado mudou (E2).
  const r = dados.ligar ? await ligarAprendizado({ superficie: dados.superficie }) : await desligarAprendizado({ superficie: dados.superficie });
  // Desligou, mas o ligado.json não saiu: para o resto do plugin segue ligado.
  if (r.ok) return r.registroFicou === true ? { ok: false, motivo: 'registro' } : { ok: true };
  return { ok: false, motivo: typeof r.motivo === 'string' && MOTIVO_FIXO.test(r.motivo) ? r.motivo : 'erro' };
}

async function modo(dados) {
  if (typeof dados.leve !== 'boolean' || !temSuperficie(dados)) return INVALIDO;
  const { recusa } = await portao(dados, { tipo: 'modo' });
  if (recusa !== null) return recusa;
  const r = await mudarModo(dados.leve);
  const dir = dirDados();
  if (!r.ok || dir === null) return { ...ERRO };
  return { ok: true, ateMs: lerModo(dir, Date.now()).ateMs };
}

// A forma digitada de /hadouken:config e /hadouken:limites para o módulo que
// atende o Controle Remoto (R-C7): o mesmo caminho dos hooks, com a superfície
// da sessão. O texto vem pronto de config/mensagens.js; o argumento não volta.
async function digitado(dados) {
  const { comando, args } = dados;
  if ((comando !== 'config' && comando !== 'limites') || typeof args !== 'string' || !temSuperficie(dados)) return INVALIDO;
  const dir = dirDados();
  if (dir === null) return { ...ERRO };
  return { ok: true, texto: await executarPedidoConfig({ dir, comando, args, agoraMs: Date.now(), superficie: dados.superficie }) };
}

const COMANDOS = Object.freeze({ ler, gravar, padrao, desfazer, agente, 'subida-remover': subidaRemover, janela: trocarJanela, aprendizado, modo, digitado });

async function principal(comando, texto) {
  if (typeof comando !== 'string' || !Object.hasOwn(COMANDOS, comando)) return INVALIDO;
  let dados;
  try {
    dados = JSON.parse(texto ?? '{}');
  } catch {
    return INVALIDO;
  }
  if (!ehObjeto(dados)) return INVALIDO;
  return COMANDOS[comando](dados);
}

let resposta;
try {
  resposta = await principal(process.argv[2], process.argv[3]);
} catch {
  resposta = { ok: false, motivo: 'erro' };
}
process.stdout.write(`${JSON.stringify(resposta)}\n`);
process.exitCode = 0;
