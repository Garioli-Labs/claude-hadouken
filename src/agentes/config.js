import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { ehObjeto } from '../base.js';
import { lerJson } from '../estado.js';
import { gravarConfigTravado } from '../config/trava.js';
import { ARQ_CONFIG } from '../guarda/config.js';
import { PALETA } from './paleta.js';
import { avaliarRoteamento } from '../roteamento/regras.js';
import { textos } from '../idioma-textos.js';

// Chave `agentes` do config.json (spec v0.6.0 §4 Fatia 4):
//   { "<nome>": { "model": "haiku|sonnet|opus|fable", "effort": "low|...|max", "ativo": true|false } }
// <nome> é um agente da PALETA, sem o prefixo do plugin. Campo fora do enum ou
// com tipo errado é descartado e vira um aviso de texto fixo; nome e valor do
// usuário nunca entram no aviso, salvo um nome que já cabe na regex abaixo.
// Nunca lança.
const T = textos('guarda');
const CONFIG_MAX_BYTES = 64 * 1024;
export const MODELS = new Set(['haiku', 'sonnet', 'opus', 'fable']);
export const EFFORTS = new Set(['low', 'medium', 'high', 'xhigh', 'max']);
// "Ausente" de model/effort, o mesmo critério da paleta (injeção) e do perfil
// efetivo: undefined, null ou ''. Campo presente com outro valor não é ausente.
export const ausente = (v) => v === undefined || v === null || v === '';
const NOMES = new Set(PALETA.map((p) => p.nome));
const NOME_NO_AVISO = /^[A-Za-z0-9_-]{1,64}$/;
const avisoLeitura = () => T('não consegui ler agentes em config.json');

const CAMPOS = Object.freeze([
  ['model', (v) => typeof v === 'string' && MODELS.has(v)],
  ['effort', (v) => typeof v === 'string' && EFFORTS.has(v)],
  ['ativo', (v) => typeof v === 'boolean'],
]);

export function validarAgentes(valor) {
  const agentes = {};
  const avisos = [];
  try {
    if (valor === undefined) return { agentes, avisos };
    if (!ehObjeto(valor)) return { agentes, avisos: [T('agentes inválido; ignorado')] };
    for (const nome of Object.keys(valor)) {
      if (!NOMES.has(nome)) {
        avisos.push(NOME_NO_AVISO.test(nome) ? T`agentes.${nome} inválido; ignorado` : T('agentes: nome inválido; ignorado'));
        continue;
      }
      const entrada = valor[nome];
      if (!ehObjeto(entrada)) {
        avisos.push(T`agentes.${nome} inválido; ignorado`);
        continue;
      }
      const limpa = {};
      for (const [campo, valido] of CAMPOS) {
        if (!Object.hasOwn(entrada, campo)) continue;
        if (valido(entrada[campo])) limpa[campo] = entrada[campo];
        else avisos.push(T`agentes.${nome}.${campo} inválido; ignorado`);
      }
      if (Object.keys(limpa).length > 0) agentes[nome] = limpa;
    }
    return { agentes, avisos };
  } catch {
    return { agentes: {}, avisos: [T('agentes inválido; ignorado')] };
  }
}

// Os avisos como o usuário os vê: sem repetidos (ordem mantida), no máximo
// `max` e, quando corta, a linha "… e mais N avisos." Pura; nunca lança.
export function resumirAvisos(avisos, max = 5) {
  try {
    const unicos = [...new Set(Array.isArray(avisos) ? avisos : [])];
    if (unicos.length <= max) return unicos;
    return [...unicos.slice(0, max), T`… e mais ${unicos.length - max} avisos.`];
  } catch {
    return [];
  }
}

// Lê a chave `agentes` de <dir>/config.json a cada chamada. Arquivo ausente ou
// sem a chave: sem agentes e sem aviso. Arquivo presente mas ilegível (JSON
// quebrado, acima de 64 KiB, pasta, fora do formato): sem agentes e o aviso de
// leitura (A8); o despacho segue sem override.
export function lerAgentes(dir) {
  try {
    if (typeof dir !== 'string') return { agentes: {}, avisos: [] };
    const arquivo = path.join(dir, ARQ_CONFIG);
    const lido = lerJson(arquivo, CONFIG_MAX_BYTES);
    if (!lido.ok) {
      const ausente = lido.motivo === 'ausente' && !fs.existsSync(arquivo);
      return { agentes: {}, avisos: ausente ? [] : [avisoLeitura()] };
    }
    if (!ehObjeto(lido.valor)) return { agentes: {}, avisos: [avisoLeitura()] };
    if (!Object.hasOwn(lido.valor, 'agentes')) return { agentes: {}, avisos: [] };
    return validarAgentes(lido.valor.agentes);
  } catch {
    return { agentes: {}, avisos: [avisoLeitura()] };
  }
}

// --- Comando /hadouken:config agentes (spec v0.6.0 §4 Fatia 4, Tarefa 7; prefixo da v0.7.0, R-C3) ---

const ARGS_MAX = 128;
const uso = () => T('Uso: /hadouken:config agentes [<agente> <modelo> [effort] | <agente> off | <agente> on | <agente> padrao]');
const erro = (msg) => ({ acao: 'erro', msg });
const lista = (conjunto) => [...conjunto].join(', ');

// O texto digitado depois de /hadouken:config agentes. Vazio → mostrar; `<nome> padrao`
// → remover; `<nome> on|off` → gravar {ativo}; `<nome> <model> [effort]` →
// gravar {model, effort?}. Modelo e effort vêm de validarAgentes (a mesma
// lista da leitura). Nenhum trecho do texto digitado volta na mensagem
// (R-C6). Nunca lança.
export function lerArgsAgentes(texto) {
  try {
    if (texto === undefined || texto === null || texto === '') return { acao: 'mostrar' };
    if (typeof texto !== 'string' || texto.length > ARGS_MAX) return erro(uso());
    // NFC antes de comparar: "padrão" decomposto (a + til combinante) não
    // casaria com o literal.
    const t = texto.normalize('NFC').trim().toLowerCase();
    if (t === '') return { acao: 'mostrar' };
    const [nome, a, b, ...resto] = t.split(/\s+/);
    if (!NOMES.has(nome)) {
      return erro(T`agente desconhecido. Agentes: ${[...NOMES].join(', ')}.`);
    }
    if (a === undefined || resto.length > 0) return erro(uso());
    if (a === 'on' || a === 'off' || a === 'padrao' || a === 'padrão') {
      if (b !== undefined) return erro(uso());
      if (a === 'padrao' || a === 'padrão') return { acao: 'remover', nome };
      return { acao: 'gravar', nome, valor: { ativo: a === 'on' } };
    }
    if (!MODELS.has(a)) return erro(T`modelo inválido. Use: ${lista(MODELS)}.`);
    if (b === undefined) return { acao: 'gravar', nome, valor: { model: a } };
    if (!EFFORTS.has(b)) return erro(T`effort inválido. Use: ${lista(EFFORTS)}.`);
    return { acao: 'gravar', nome, valor: { model: a, effort: b } };
  } catch {
    return erro(uso());
  }
}

// A entrada nova de agentes.<nome> a partir da atual e do pedido de
// lerArgsAgentes. Com model, troca o par model·effort (sem effort, o effort
// volta ao padrão do agente) e mantém `ativo`; sem model, troca só `ativo`.
// Pura.
export function combinarAgente(atual, valor) {
  const base = ehObjeto(atual) ? atual : {};
  if (!Object.hasOwn(valor, 'model')) return { ...base, ...valor };
  const nova = { model: valor.model };
  if (Object.hasOwn(valor, 'effort')) nova.effort = valor.effort;
  if (base.ativo === false) nova.ativo = false;
  return nova;
}

// Se N1 ou N2 negariam um despacho de `nome` com `familia` e `effort`, dada a
// entrada efetiva do agente (a aprovação do usuário). Agente desligado ou
// sem entrada não aprova nada: só passa o que N1/N2 não negam de saída. É
// avaliarRoteamento, a função do roteamento, sem regra duplicada aqui.
const CONFIG_NEGAR = Object.freeze({ negarN1: true, negarN2: true, avisos: false, subir: {} });
function negado(nome, entrada, familia, effort) {
  const aprova = ehObjeto(entrada) && entrada.ativo !== false;
  const perfil = { agente: `hadouken:${nome}`, familia, effort, origem: 'parametro', effortDaSessao: false, doArquivo: null };
  const { decisao } = avaliarRoteamento({
    perfil, descricao: '', prompt: '', recentes: [], config: CONFIG_NEGAR, liberado: false, agoraMs: 0, agentes: aprova ? { [nome]: entrada } : {},
  });
  return decisao === 'negar';
}

// Afrouxar um agente = passar a aprovar algo que o valor ANTERIOR não
// aprovava (A6, spec §3.4). `antes` e `depois` são a entrada efetiva `{ model,
// effort, ativo }` (paletaEfetiva). Por VALOR: para cada par modelo × effort
// de despacho possível, N1 e N2 avaliam com a config `antes` e com a
// `depois`; afrouxa se algum par passa de negado a aprovado. Trocar opus por
// fable ou xhigh por max afrouxa; desligar, rebaixar, voltar ao padrão e
// `busca` de opus·xhigh para opus apertam. Pura; nunca lança (na dúvida,
// afrouxa).
export function afrouxaAgente(nome, antes, depois) {
  try {
    // Desligado, o agente é negado no despacho (guarda-despacho): ligar de novo
    // aprova o que o valor anterior negava, qualquer que seja o modelo
    // (auditoria v0.7.0, achado 2).
    if (ehObjeto(antes) && antes.ativo === false && !(ehObjeto(depois) && depois.ativo === false)) return true;
    for (const familia of MODELS) {
      for (const effort of EFFORTS) {
        if (negado(nome, antes, familia, effort) && !negado(nome, depois, familia, effort)) return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}

// Troca só agentes.<nome> do config.json de <dir>, preservando as outras
// chaves (guarda, janela) e os outros agentes, pela trava e pela versão de
// config/trava.js (gravarConfigTravado: sem backup, sem token de desfazer).
// `valor` é validado por validarAgentes; `ativo: true` é o padrão e não é
// gravado, e uma entrada que fica vazia sai, como `valor` null; `agentes` sai
// quando esvazia. `opcoes = { versao?, agoraMs? }`: com `versao`, outro
// gravador entre a leitura e esta gravação dá { ok: false, motivo: 'mudou' };
// sem `versao`, só a trava vale. Sem efeito (remover o que não há, valor
// igual ao gravado): { ok: true, semEfeito: true }, sem tocar no arquivo e
// sem criar config.json. Arquivo presente mas ilegível ('ilegivel') ou fora do
// formato (config ou `agentes` que não é objeto: 'formato'): não grava, para
// não apagar o que o usuário escreveu. Nunca lança.
export function gravarAgente(dir, nome, valor, opcoes) {
  try {
    if (typeof dir !== 'string' || dir === '') return { ok: false, motivo: 'dir' };
    if (typeof nome !== 'string' || !NOMES.has(nome)) return { ok: false, motivo: 'nome' };
    let entrada = null;
    if (valor !== null) {
      const v = validarAgentes({ [nome]: valor });
      if (v.avisos.length > 0 || !Object.hasOwn(v.agentes, nome)) return { ok: false, motivo: 'valor' };
      const { ativo, ...resto } = v.agentes[nome];
      entrada = ativo === false ? { ...resto, ativo } : resto;
      if (Object.keys(entrada).length === 0) entrada = null;
    }
    const agoraMs = Number.isFinite(opcoes?.agoraMs) ? opcoes.agoraMs : Date.now();
    return gravarConfigTravado(dir, { versao: opcoes?.versao, agoraMs }, (config) => {
      const tem = Object.hasOwn(config, 'agentes');
      if (tem && !ehObjeto(config.agentes)) return 'formato';
      const agentes = tem ? config.agentes : {};
      if (entrada === null) {
        if (!Object.hasOwn(agentes, nome)) return null;
        const { [nome]: _removido, ...sobra } = agentes;
        const { agentes: _antigos, ...semAgentes } = config;
        return Object.keys(sobra).length === 0 ? semAgentes : { ...config, agentes: sobra };
      }
      const novo = { ...config, agentes: { ...agentes, [nome]: entrada } };
      return isDeepStrictEqual(novo, config) ? null : novo;
    });
  } catch {
    return { ok: false, motivo: 'erro' };
  }
}
