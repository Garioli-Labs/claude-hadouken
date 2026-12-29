// A trava dos terceiros do kit: o kit só aceita skills, comandos e agentes que
// não rodam nada sozinhos. Recusa o que o Claude Code executa fora do uso
// normal de uma skill, pelo lugar, pelo plugin.json e pelo texto. O que sai
// daqui vai para título de issue e saída do job: do texto de fora, só caminhos
// numa lista fechada de caracteres. Maiúsculas não contam: Windows e macOS
// abrem Hooks/ como hooks/.
import path from 'node:path';

// Na raiz do plugin; com "/" no fim, pasta.
const LUGARES = ['hooks/', 'monitors/', 'bin/', 'workflows/', 'output-styles/', 'themes/', 'settings.json', '.mcp.json', '.lsp.json'];
const COMPONENTES = ['skills', 'commands', 'agents'];
// Chave fora daqui é recusada: um tipo novo de componente não passa sem alguém olhar.
const CHAVES = new Set([
  '$schema', 'name', 'displayName', 'version', 'description', 'author', 'homepage', 'documentationUrl', 'supportUrl',
  'privacyPolicyUrl', 'repository', 'license', 'keywords', ...COMPONENTES,
]);
const LEITURA = new Set(['Read', 'Grep', 'Glob']);
const PROIBIDAS_NO_TEXTO = { hooks: 'hooks', mcpservers: 'mcpServers', permissionmode: 'permissionMode' };
const QUEBRA = /\r\n|[\n\r\u0085\u2028\u2029]/;

export const caminhoLimpo = (c) => String(c).replace(/[^A-Za-z0-9._/-]/g, '?').slice(0, 80);
const eTexto = (v) => typeof v === 'string';
// O campo é um caminho, uma lista ou, em commands, { nome: { source } }. Um
// item com qualquer outra coisa (texto no próprio plugin.json, ferramentas)
// fica como veio, e caminhoRuim o recusa.
const soFonte = (v) => (v !== null && typeof v === 'object' && Object.keys(v).every((k) => k === 'source' || k === 'description') ? v.source : v);
function listaDe(campo) {
  if (campo === undefined) return [];
  if (campo !== null && typeof campo === 'object' && !Array.isArray(campo)) return Object.values(campo).map(soFonte);
  return [campo].flat();
}
const dentro = (caminho, pasta) => caminho === pasta || caminho.startsWith(`${pasta}/`);

function caminhoRuim(p) {
  return !eTexto(p) || !p.startsWith('./') || p.includes('\\') || p.split('/').includes('..');
}

// Os lugares de skills, comandos e agentes, relativos à raiz do plugin e em
// minúsculas: a pasta padrão e o que o plugin.json declara. '' é a raiz.
function lugaresDe(manifesto, tipo) {
  const campo = listaDe(manifesto[tipo]).filter((p) => !caminhoRuim(p));
  return [tipo, ...campo.map((p) => path.posix.normalize(p).replace(/^\.$|\/+$/g, '').toLowerCase())];
}

function doManifesto(manifesto) {
  const motivos = Object.keys(manifesto).filter((k) => !CHAVES.has(k)).map((k) => `plugin.json ${caminhoLimpo(k)}`);
  for (const tipo of COMPONENTES) {
    if (listaDe(manifesto[tipo]).some(caminhoRuim)) motivos.push(`plugin.json ${tipo} com caminho inválido`);
  }
  return motivos;
}

// entradas: [{ path, mode, type }] da árvore do git, no repositório inteiro.
// Devolve só as da raiz do plugin, com o caminho relativo a ela.
function daRaiz(entradas, raiz) {
  const base = raiz ? `${raiz}/` : '';
  return entradas.filter((e) => eTexto(e?.path) && e.path.startsWith(base)).map((e) => ({ ...e, rel: e.path.slice(base.length) }));
}

const eLink = (e) => e.mode === '120000';

export function proibidos({ entradas, raiz, manifesto }) {
  if (manifesto === null || typeof manifesto !== 'object' || Array.isArray(manifesto)) return ['sem plugin.json'];
  const daqui = daRaiz(entradas, raiz);
  const minusculos = daqui.map((e) => e.rel.toLowerCase());
  const motivos = LUGARES.filter((l) => minusculos.some((c) => dentro(c, l.replace(/\/$/, ''))));
  for (const e of daqui) if (e.type === 'commit' || e.mode === '160000') motivos.push(`submódulo ${caminhoLimpo(e.rel)}`);
  const componentes = COMPONENTES.flatMap((t) => lugaresDe(manifesto, t)).filter((l) => l !== '');
  for (const e of daqui.filter(eLink)) {
    const c = e.rel.toLowerCase();
    if (componentes.some((l) => dentro(c, l) || dentro(l, c))) motivos.push(`link ${caminhoLimpo(e.rel)}`);
  }
  return [...motivos, ...doManifesto(manifesto)].sort();
}

function linkSai(rel, destino) {
  if (/^[/\\]|^[A-Za-z]:|\\/.test(destino)) return true;
  const alvo = path.posix.normalize(path.posix.join(path.posix.dirname(rel), destino));
  return alvo === '..' || alvo.startsWith('../');
}

// O destino dos links que sobraram: fora da raiz do plugin, recusa.
export async function linksParaFora({ entradas, raiz }, lerBlob) {
  const motivos = [];
  for (const e of daRaiz(entradas, raiz).filter(eLink)) {
    if (linkSai(e.rel, await lerBlob(e.sha))) motivos.push(`link ${caminhoLimpo(e.rel)}`);
  }
  return motivos.sort();
}

// Os arquivos que o Claude Code carrega como skill, comando ou agente. A
// raiz conta como skill quando tem SKILL.md.
export function textosDosComponentes({ entradas, raiz, manifesto }) {
  const skills = lugaresDe(manifesto, 'skills');
  const outros = [...lugaresDe(manifesto, 'commands'), ...lugaresDe(manifesto, 'agents')];
  return daRaiz(entradas, raiz).filter((e) => {
    const c = e.rel.toLowerCase();
    if (e.type === 'tree' || eLink(e) || !c.endsWith('.md')) return false;
    if (c === 'skill.md') return true;
    if (path.posix.basename(c) === 'skill.md' && skills.some((l) => l === '' || dentro(c, l))) return true;
    return outros.some((l) => l === '' || dentro(c, l));
  }).map((e) => e.path).sort();
}

// As chaves de primeiro nível do frontmatter com o texto do valor, ou null se
// ele não está na forma simples que dá para conferir sem um leitor de YAML.
function chavesDoFrontmatter(texto) {
  if (!/^\s*---/.test(texto)) return [];
  const linhas = texto.split(QUEBRA);
  const fim = linhas.findIndex((l, i) => i > 0 && /^---\s*$/.test(l));
  if (!/^---\s*$/.test(linhas[0]) || fim < 0) return null;
  const chaves = [];
  for (const l of linhas.slice(1, fim)) {
    if (/^\s*(#.*)?$/.test(l)) continue;
    const m = /^(["']?)([A-Za-z][\w-]*)\1\s*:(?:\s+(.*))?$/.exec(l);
    if (m) chaves.push({ chave: m[2].toLowerCase().replace(/[-_]/g, ''), valor: m[3] ?? '' });
    else if (chaves.length > 0 && /^(\s|- )/.test(l)) chaves.at(-1).valor += `\n${l}`;
    else return null;
  }
  return chaves;
}

const soLeitura = (valor) => valor.split(/[\s,[\]"']+/).filter((t) => t !== '' && t !== '-').every((t) => LEITURA.has(t));

// Comando que o Claude Code roda ao carregar o texto: !`cmd` no começo da
// linha ou depois de espaço, e bloco de código aberto com "!".
const COMANDO = /(^|\s)!`|^\s*(`{3,}|~{3,})\s*!/m;

export function motivosDoTexto(bruto, caminho) {
  const texto = bruto.replace(/^\uFEFF/, '');
  const motivos = COMANDO.test(texto) ? ['comando embutido'] : [];
  const chaves = chavesDoFrontmatter(texto);
  if (chaves === null) motivos.push('frontmatter ilegível');
  for (const { chave, valor } of chaves ?? []) {
    if (Object.hasOwn(PROIBIDAS_NO_TEXTO, chave)) motivos.push(PROIBIDAS_NO_TEXTO[chave]);
    if (chave === 'allowedtools' && !soLeitura(valor)) motivos.push('allowed-tools');
  }
  return motivos.map((m) => `${m} em ${caminhoLimpo(caminho)}`);
}

// Título de issue tem limite de tamanho: os primeiros motivos e a contagem.
export function resumirMotivos(motivos) {
  const resto = motivos.length - 2;
  return motivos.slice(0, 2).join(', ') + (resto > 0 ? ` e mais ${resto}` : '');
}
