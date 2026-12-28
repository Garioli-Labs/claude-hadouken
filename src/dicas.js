import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ehObjeto, idValido } from './base.js';
import { gravarJsonAtomico, lerJson } from './estado.js';
import { dirConfigClaude } from './guarda/despacho.js';
import { textos } from './idioma-textos.js';

// Dicas de boas práticas (spec v0.8.0, fatia 9): uma linha ao usuário, no
// começo da sessão, quando a situação aparece nos arquivos locais. Nada vai ao
// contexto do Claude, nada é mudado por aqui, e os textos são fixos. No máximo
// uma por sessão, e a mesma dica só volta depois de 14 dias. As fontes estão em
// wiki/Boas-praticas.md. Nunca lança.

export const ARQ_DICAS = 'dicas.json';
const DE_NOVO_MS = 14 * 24 * 3_600_000;
const SETTINGS_MAX_BYTES = 1024 * 1024;
const MD_MAX_BYTES = 512 * 1024;
const MD_LINHAS = 200;
const MAIUSCULAS_MIN = 3;
const T = textos('saude');
const fim = () => T(' (Para não ver dicas: /hadouken:config alertas.dicas desliga)');

const ligada = (v) => typeof v === 'string' && /^(1|true|yes|on)$/i.test(v.trim());

function lerTexto(arquivo) {
  try {
    const st = fs.statSync(arquivo);
    return st.isFile() && st.size <= MD_MAX_BYTES ? fs.readFileSync(arquivo, 'utf8') : null;
  } catch {
    return null;
  }
}

// O advisor não existe nesses casos (documentação, "Requirements"): provedor
// de nuvem, sem a busca de recursos da Anthropic ou desligado por variável.
const SEM_ADVISOR = ['CLAUDE_CODE_DISABLE_ADVISOR_TOOL', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY',
  'DISABLE_TELEMETRY', 'DO_NOT_TRACK', 'CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC'];

function advisor({ settings, env, modelo }) {
  if (settings.some((s) => typeof s.advisorModel === 'string' && s.advisorModel !== '')) return null;
  if (SEM_ADVISOR.some((k) => ligada(env[k])) || typeof modelo !== 'string') return null;
  if (/opus/i.test(modelo)) {
    return T('o advisor está desligado. Em tarefa difícil, /advisor fable põe o Fable para aconselhar o Opus; num teste da Anthropic o ganho foi pequeno e o custo dobrou, e o Fable pode cobrar créditos à parte.');
  }
  if (/sonnet|haiku/i.test(modelo)) {
    const nome = /haiku/i.test(modelo) ? 'Haiku' : 'Sonnet';
    return T`o advisor está desligado. Com /advisor opus (ou fable), o ${nome} consulta um modelo mais forte nas decisões difíceis. Cada consulta conta no seu limite, e o Fable pode cobrar créditos à parte.`;
  }
  return null;
}

function claudeMd({ mds }) {
  const longo = mds.map((t) => t.trimEnd().split('\n').length).find((n) => n > MD_LINHAS);
  return longo === undefined ? null
    : T`um CLAUDE.md seu tem ${longo} linhas, e a Anthropic recomenda menos de ${MD_LINHAS}: ele entra em toda conversa. /doctor prompt-audit mostra o que dá para tirar e só muda com o seu ok.`;
}

function maiusculas({ mds }) {
  const n = mds.reduce((s, t) => s + (t.match(/(?<![A-Za-zÀ-ÿ])(?:IMPORTANT|IMPORTANTE|CRITICAL|CRÍTICO|MUST|NEVER|ALWAYS|NUNCA|SEMPRE|OBRIGATÓRIO)(?![A-Za-zÀ-ÿ])/gu)?.length ?? 0), 0);
  return n < MAIUSCULAS_MIN ? null
    : T`seus CLAUDE.md têm ${n} ordens em maiúsculas. Os modelos atuais as aplicam além da conta; a frase normal, com o motivo, funciona melhor. /doctor prompt-audit ajuda a rever.`;
}

function esforco({ settings, env }) {
  const nivel = env.CLAUDE_CODE_EFFORT_LEVEL ?? settings.map((s) => s.effortLevel).find((v) => typeof v === 'string');
  return !['xhigh', 'max'].includes(nivel) ? null
    : T`o esforço está fixo em ${nivel}. A Anthropic recomenda começar no medium e subir só no que é difícil; /effort muda.`;
}

// Plugins oficiais de code intelligence: o arquivo que diz a linguagem, o
// plugin e o programa que a pessoa instala à parte.
const LSP = [
  ['tsconfig.json', 'typescript-lsp', 'typescript-language-server'],
  ['pyproject.toml', 'pyright-lsp', 'pyright'],
  ['Cargo.toml', 'rust-analyzer-lsp', 'rust-analyzer'],
  ['go.mod', 'gopls-lsp', 'gopls'],
];

const temArquivo = (pasta, nome) => fs.statSync(path.join(pasta, nome), { throwIfNoEntry: false })?.isFile() === true;

function tipos({ projeto, settings }) {
  if (projeto === null) return null;
  const ligado = (plugin) => settings.some((s) => ehObjeto(s.enabledPlugins)
    && Object.keys(s.enabledPlugins).some((k) => k.startsWith(`${plugin}@`)));
  const achado = LSP.find(([marca, plugin]) => temArquivo(projeto, marca) && !ligado(plugin));
  return achado === undefined ? null
    : T`o Claude pode ver erro de tipo e import faltando logo depois de editar, antes do build. Instale o ${achado[2]} e digite /plugin install ${achado[1]}@claude-plugins-official.`;
}

function segredos({ projeto, settings }) {
  if (projeto === null || !temArquivo(projeto, '.env')) return null;
  const negado = settings.some((s) => ehObjeto(s.permissions) && Array.isArray(s.permissions.deny)
    && s.permissions.deny.some((r) => typeof r === 'string' && r.includes('.env')));
  return negado ? null
    : T('este projeto tem um .env que o Claude pode abrir. Para impedir a leitura direta, ponha "Read(./.env)" em permissions.deny no .claude/settings.json; um script ainda alcança o arquivo.');
}

function semClaudeMd({ projeto }) {
  if (projeto === null || !fs.existsSync(path.join(projeto, '.git'))) return null;
  return ['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md'].some((n) => temArquivo(projeto, n)) ? null
    : T('este projeto não tem CLAUDE.md. O /init cria um a partir do código, para o Claude já saber como testar e compilar; depois, corte o que sobrar.');
}

const DICAS = [['advisor', advisor], ['claude-md', claudeMd], ['maiusculas', maiusculas], ['esforco', esforco],
  ['segredos', segredos], ['tipos', tipos], ['init', semClaudeMd]];

export function dicaDaSessao({ dir, sessionId, agoraMs, cwd, modelo = null, env = process.env, dirConfig }) {
  try {
    if (typeof dir !== 'string' || !idValido(sessionId)) return null;
    const arq = path.join(dir, ARQ_DICAS);
    const lido = lerJson(arq, 4096);
    const antes = lido.ok && ehObjeto(lido.valor) ? lido.valor : {};
    if (antes.sessao === sessionId) return null;
    const vistas = {};
    for (const [id] of DICAS) {
      const em = ehObjeto(antes.vistas) && Object.hasOwn(antes.vistas, id) ? antes.vistas[id] : null;
      if (Number.isSafeInteger(em) && em <= agoraMs && agoraMs - em < DE_NOVO_MS) vistas[id] = em;
    }
    const livres = DICAS.filter(([id]) => !Object.hasOwn(vistas, id));
    if (livres.length === 0) return null;
    const casa = dirConfig === undefined ? dirConfigClaude(env, os.homedir()) : dirConfig;
    const projeto = typeof cwd === 'string' && path.isAbsolute(cwd) ? cwd : null;
    const settings = [
      ...(projeto === null ? [] : [path.join(projeto, '.claude', 'settings.local.json'), path.join(projeto, '.claude', 'settings.json')]),
      ...(typeof casa === 'string' ? [path.join(casa, 'settings.json')] : []),
    ].map((a) => lerJson(a, SETTINGS_MAX_BYTES)).filter((r) => r.ok && ehObjeto(r.valor)).map((r) => r.valor);
    const mds = [projeto, casa].filter((p) => typeof p === 'string').map((p) => lerTexto(path.join(p, 'CLAUDE.md'))).filter((t) => t !== null);
    for (const [id, dica] of livres) {
      const texto = dica({ settings, env, modelo, mds, projeto });
      if (texto === null) continue;
      // Sem conseguir gravar, cala: melhor que repetir em toda sessão.
      if (!gravarJsonAtomico(arq, { v: 1, sessao: sessionId, vistas: { ...vistas, [id]: agoraMs } }, { compacto: true }).ok) return null;
      return T`hadouken, dica: ${texto}${fim()}`;
    }
  } catch { /* sem dica nesta sessão */ }
  return null;
}
