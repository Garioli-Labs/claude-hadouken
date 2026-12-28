import { compararVersoes } from '../atualizacao/versao.js';
import { deTexto } from './registro.js';
import { comparar, lerVersao } from './versao.js';
import { textos } from '../idioma-textos.js';

// Por que o agente rodou numa versão antiga, e o conserto (spec dos modelos
// novos, objetivo 4). A primeira causa que se confirma vence. O texto nunca
// repete valor de variável, só o nome dela; o que não se confirma é dito como
// não sabido.

const T = textos('guarda');

// Opus 5.6 e Sonnet 5.6 pedem o Claude Code 2.1.354 (documentação, "modelos").
const CLAUDE_MINIMO = '2.1.354';
const PEDEM_MINIMO = Object.freeze({ opus: 'Opus', sonnet: 'Sonnet' });
const COM_APELIDO_NOVO = Object.freeze({ maior: 5, menor: 6 });
const VERSAO_CLAUDE = /^\s*v?(\d{1,4}\.\d{1,4}\.\d{1,4})/;

const antiga = (id, familia, nova) => {
  const v = lerVersao(id);
  return v !== null && v.familia === familia && comparar(v, nova) < 0;
};

const prende = (nome) => T`Causa: a variável ${nome} prende os agentes a uma versão antiga. Apague-a ou troque o valor (nas variáveis do sistema ou em "env" no settings.json) e reinicie o Claude Code.`;

function porVariavel({ familia, env }, nova) {
  const daFamilia = `ANTHROPIC_DEFAULT_${String(familia).toUpperCase()}_MODEL`;
  const causas = [['variavel-familia', daFamilia], ['variavel-subagente', 'CLAUDE_CODE_SUBAGENT_MODEL']];
  const achada = causas.find(([, nome]) => antiga(env?.[nome], familia, nova));
  return achada === undefined ? null : { id: achada[0], texto: prende(achada[1]) };
}

function porConversa({ familia, usada, modeloConversa }, nova) {
  const v = lerVersao(modeloConversa);
  const rodou = deTexto(usada);
  if (v === null || rodou === null || v.familia !== familia || comparar(v, rodou) !== 0 || comparar(v, nova) >= 0) return null;
  return { id: 'conversa', texto: T('Causa: a conversa está nessa mesma versão, e o agente da mesma família a acompanha. Troque com /model.') };
}

function porClaudeCode({ familia, versaoClaude }, nova) {
  if (!Object.hasOwn(PEDEM_MINIMO, familia) || comparar(nova, COM_APELIDO_NOVO) < 0) return null;
  const m = typeof versaoClaude === 'string' ? VERSAO_CLAUDE.exec(versaoClaude) : null;
  if (m === null || compararVersoes(m[1], CLAUDE_MINIMO) >= 0) return null;
  return {
    id: 'claude-code',
    texto: T`Causa: o ${PEDEM_MINIMO[familia]} 5.6 pede o Claude Code ${CLAUDE_MINIMO} ou mais novo, e o instalado é anterior. Atualize o Claude Code.`,
  };
}

const DESCONHECIDA = Object.freeze({
  id: 'desconhecida',
  get texto() { return T('Não sei a causa. Pode ser a lista de modelos permitidos da sua organização (availableModels): veja em /model se o mais novo aparece.'); },
});

export function causaDaDefasagem(dados = {}) {
  const nova = deTexto(dados.maisNova);
  if (nova === null) return DESCONHECIDA;
  return porVariavel(dados, nova) ?? porConversa(dados, nova) ?? porClaudeCode(dados, nova) ?? DESCONHECIDA;
}
