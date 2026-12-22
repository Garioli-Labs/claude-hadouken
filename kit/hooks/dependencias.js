// Avaliação das dependências de terceiros do kit no SessionStart (spec v0.6.0,
// Fatia 1). O cache do kit não tem src/: este arquivo é a cópia autocontida de
// src/instalar/dedup.js (TERCEIROS_KIT, repoDeOrigem, lerRepos,
// dependenciasDoManifesto, avaliarDependencias), e test/kit-dependencias.test.js garante o mesmo
// resultado das duas cópias para as mesmas fixtures. Só importa node:. Nada
// aqui escreve em disco nem lança: leitura falhou → null → sem aviso falso.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TERCEIROS_KIT = Object.freeze([
  'superpowers@claude-plugins-official', 'mattpocock-skills@claude-hadouken', 'poka-yoke@claude-hadouken',
  'fullstack-dev-skills@claude-hadouken', 'ui-ux-pro-max@claude-hadouken',
]);

const TETO_JSON = 4 * 1024 * 1024;
const ABRIR_LEITURA = fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0);
const DONO_REPO = /^[^/\s]+\/[^/\s]+$/;
const URL_GITHUB = /^(?:https?:\/\/(?:www\.)?github\.com\/|git@github\.com:)([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i;
// URL com esquema (inclui `C:`), SSH `git@` e caminho absoluto não são relativos.
const NAO_RELATIVO = /^(?:[A-Za-z][A-Za-z0-9+.-]*:|git@|\/)/;

const ehObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const minusculo = (r) => (typeof r === 'string' && DONO_REPO.test(r) ? r.toLowerCase() : null);

// Arquivo regular até o teto, lido pelo mesmo descritor que o fstat conferiu.
function lerJson(arquivo) {
  let fd;
  try {
    fd = fs.openSync(arquivo, ABRIR_LEITURA);
    const info = fs.fstatSync(fd);
    if (!info.isFile() || info.size > TETO_JSON) return { ok: false };
    let texto = fs.readFileSync(fd, 'utf8');
    if (texto.charCodeAt(0) === 0xfeff) texto = texto.slice(1);
    return { ok: true, valor: JSON.parse(texto) };
  } catch {
    return { ok: false };
  } finally {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch { /* já fechado */ } }
  }
}

// A origem de um plugin, como `dono/repo[/subpasta]` em minúsculas, sem `./`
// e sem `/` no fim (spec v0.6.0, D4 e D11): source relativo `./<sub>` ou
// `<sub>` → o repo do marketplace e <sub> (`.` e `./` → só o repo); github →
// repo; url de github.com (https, https://www. ou SSH git@github.com:) →
// dono/repo sem `.git`; git-subdir de github.com → o repo e o `path`; o resto
// → null (só o nome vale). git-subdir sem `path` não tem origem.
const subpasta = (p) => p.toLowerCase().replace(/^(?:\.\/)+/, '').replace(/^\.$/, '').replace(/\/+$/, '');
const comSubpasta = (repo, sub) => (repo === null || sub === '' ? repo : `${repo}/${sub}`);

export function repoDeOrigem(source, repoMarketplace = null) {
  if (typeof source === 'string') return source !== '' && !NAO_RELATIVO.test(source) ? comSubpasta(minusculo(repoMarketplace), subpasta(source)) : null;
  if (!ehObjeto(source)) return null;
  if (source.source === 'github') return minusculo(source.repo);
  if ((source.source === 'url' || source.source === 'git-subdir') && typeof source.url === 'string') {
    const m = URL_GITHUB.exec(source.url);
    const repo = m === null ? null : minusculo(`${m[1]}/${m[2]}`);
    if (source.source === 'url') return repo;
    return typeof source.path === 'string' ? comSubpasta(repo, subpasta(source.path)) : null;
  }
  return null;
}

// id → repo de origem, de <pasta>/known_marketplaces.json e do
// .claude-plugin/marketplace.json de cada installLocation. Marketplace
// ilegível é pulado; registro ilegível dá Map vazio.
export function lerRepos(pastaPlugins) {
  const repos = new Map();
  try {
    if (typeof pastaPlugins !== 'string') return repos;
    const conhecidos = lerJson(path.join(pastaPlugins, 'known_marketplaces.json'));
    if (!conhecidos.ok || !ehObjeto(conhecidos.valor)) return repos;
    for (const [marketplace, entrada] of Object.entries(conhecidos.valor)) {
      try {
        if (!ehObjeto(entrada) || typeof entrada.installLocation !== 'string') continue;
        const catalogo = lerJson(path.join(entrada.installLocation, '.claude-plugin', 'marketplace.json'));
        if (!catalogo.ok || !ehObjeto(catalogo.valor) || !Array.isArray(catalogo.valor.plugins)) continue;
        const repoDoMarketplace = repoDeOrigem(entrada.source);
        const achados = [];
        for (const plugin of catalogo.valor.plugins) {
          if (ehObjeto(plugin) && typeof plugin.name === 'string') achados.push([`${plugin.name}@${marketplace}`, repoDeOrigem(plugin.source, repoDoMarketplace)]);
        }
        for (const [id, repo] of achados) repos.set(id, repo);
      } catch { /* este marketplace é pulado */ }
    }
    return repos;
  } catch {
    return new Map();
  }
}

const nomeDe = (id) => id.split('@')[0];
const marketplaceDe = (id) => id.slice(id.indexOf('@') + 1);

// O id que uma entrada de `dependencies` do plugin.json nomeia (doc oficial):
// "nome" (o marketplace do próprio dependente), "nome@marketplace" ou
// { name, marketplace?, version? }. Entrada inválida → null.
function idDaDependencia(d, marketplaceProprio) {
  const nome = typeof d === 'string' ? d : (ehObjeto(d) ? d.name : null);
  if (typeof nome !== 'string' || nome === '') return null;
  const partes = nome.split('@');
  if (typeof d === 'string') {
    if (partes.length === 1) return `${nome}@${marketplaceProprio}`;
    return partes.length === 2 && partes[0] !== '' && partes[1] !== '' ? nome : null;
  }
  if (partes.length !== 1) return null;
  if (d.marketplace === undefined) return `${nome}@${marketplaceProprio}`;
  return typeof d.marketplace === 'string' && d.marketplace !== '' ? `${nome}@${d.marketplace}` : null;
}

// Os ids de que o plugin depende, de <installPath>/.claude-plugin/plugin.json.
// Manifesto ausente, ilegível ou de forma errada → [] (sem dependências).
export function dependenciasDoManifesto(installPath, idDependente) {
  try {
    if (typeof installPath !== 'string' || installPath === '' || typeof idDependente !== 'string' || !idDependente.includes('@')) return [];
    const r = lerJson(path.join(installPath, '.claude-plugin', 'plugin.json'));
    if (!r.ok || !ehObjeto(r.valor) || !Array.isArray(r.valor.dependencies)) return [];
    const proprio = marketplaceDe(idDependente);
    return r.valor.dependencies.map((d) => idDaDependencia(d, proprio)).filter((id) => id !== null);
  } catch {
    return [];
  }
}

// plugins: Map<id, {version, enabled, scope, auto?, dependencias?}>; repos:
// Map<id, string|null>; testado: Record<id, string>. `auto` (instalado como
// dependência) e `dependencias` (ids de que o plugin depende, lidos do
// manifesto) vêm dos registros. Uma avaliação por dependência, na ordem de deps:
//   propria     a cópia do kit está ligada e nenhuma outra a substitui
//   equivalente outra cópia ligada satisfaz; a do kit está ausente ou desligada
//   duplicada   a do kit e a equivalente estão ligadas
//   ausente     nenhuma cópia ligada (a do kit pode estar instalada e desligada)
// `desligada`: outra cópia (mesmo nome, ou mesma origem quando nenhum outro
// plugin do marketplace dela tem essa origem) instalada e desligada, ou null.
// `auto`: a cópia do kit foi instalada como dependência (só essa pode ser
// desligada pelo instalador). `dependentes`: os plugins ligados, no escopo do
// usuário, que declaram depender dela (desligá-la falharia).
export function avaliarDependencias({ deps, plugins, repos, testado } = {}) {
  const mapa = plugins instanceof Map ? plugins : new Map();
  const reposDe = repos instanceof Map ? repos : new Map();
  const versoesTestadas = ehObjeto(testado) ? testado : {};
  const doUsuario = [...mapa].filter(([, p]) => ehObjeto(p) && p.scope === 'user');
  return (Array.isArray(deps) ? deps : []).map((id) => {
    const nome = nomeDe(id);
    const repo = reposDe.get(id) ?? null;
    const propria = doUsuario.find(([k]) => k === id)?.[1];
    // D4 (decisão do mantenedor, 10/11/2026): a origem só vale quando nenhum outro
    // plugin do marketplace de `k` tem a mesma origem; compartilhada → só o nome.
    const origemUnica = (k) => ![...reposDe].some(([j, r]) => j !== k && r === repo && marketplaceDe(j) === marketplaceDe(k));
    const outraCopia = ([k]) => marketplaceDe(k) !== marketplaceDe(id) && (nomeDe(k) === nome || (repo !== null && reposDe.get(k) === repo && origemUnica(k)));
    const primeiro = (lista) => lista.map(([k]) => k).sort()[0] ?? null;
    const equivalente = primeiro(doUsuario.filter((e) => e[1].enabled === true && outraCopia(e)));
    const desligada = primeiro(doUsuario.filter((e) => e[1].enabled !== true && outraCopia(e)));
    const ligada = propria?.enabled === true;
    const estado = equivalente === null ? (ligada ? 'propria' : 'ausente') : (ligada ? 'duplicada' : 'equivalente');
    const testada = versoesTestadas[id];
    const versaoDele = equivalente === null ? null : mapa.get(equivalente).version;
    const difere = typeof versaoDele === 'string' && typeof testada === 'string' && versaoDele !== testada;
    const dependentes = doUsuario.filter(([k, e]) => k !== id && e.enabled === true && Array.isArray(e.dependencias) && e.dependencias.includes(id)).map(([k]) => k).sort();
    return { id, nome, estado, instalada: propria !== undefined, equivalente, desligada, versao: difere ? { equivalente: versaoDele, testada } : null, auto: propria?.auto === true, dependentes };
  });
}

// <pastaConfig>/plugins/installed_plugins.json (só entradas scope "user")
// cruzado com enabledPlugins de <pastaConfig>/settings.json: enabled só quando
// o valor é exatamente true; id sem chave conta como desligado. Cada entrada
// leva o installPath, `auto` (a entrada user marca `auto: true`) e, se ligada,
// as `dependencias` do manifesto dela (G1 e G3). Qualquer
// leitura que falhe, ou arquivo de forma errada → null (silêncio): inclui
// `plugins[id]` que não é lista (formato v1) e registro sem o hadouken-kit no
// escopo do usuário (D12).
const ID_KIT = 'hadouken-kit@claude-hadouken';

export function lerRegistro(pastaConfig) {
  try {
    if (typeof pastaConfig !== 'string' || pastaConfig === '') return null;
    const instalados = lerJson(path.join(pastaConfig, 'plugins', 'installed_plugins.json'));
    if (!instalados.ok || !ehObjeto(instalados.valor) || !ehObjeto(instalados.valor.plugins)) return null;
    const settings = lerJson(path.join(pastaConfig, 'settings.json'));
    if (!settings.ok || !ehObjeto(settings.valor)) return null;
    const habilitados = settings.valor.enabledPlugins ?? {};
    if (!ehObjeto(habilitados)) return null;
    const plugins = new Map();
    for (const [id, entradas] of Object.entries(instalados.valor.plugins)) {
      if (!Array.isArray(entradas)) return null;
      const doUsuario = entradas.find((e) => ehObjeto(e) && e.scope === 'user');
      if (doUsuario === undefined) continue;
      const enabled = habilitados[id] === true;
      const installPath = typeof doUsuario.installPath === 'string' ? doUsuario.installPath : null;
      plugins.set(id, {
        version: typeof doUsuario.version === 'string' ? doUsuario.version : null, enabled, scope: 'user',
        installPath, auto: doUsuario.auto === true, dependencias: enabled ? dependenciasDoManifesto(installPath, id) : [],
      });
    }
    if (!plugins.has(ID_KIT)) return null;
    return { plugins, repos: lerRepos(path.join(pastaConfig, 'plugins')) };
  } catch {
    return null;
  }
}

// Uma linha por cópia em dobro, na ordem da avaliação; ausente (o terceiro é
// só sugerido), propria e equivalente não geram linha. Todo comando é para o
// terminal (com a guarda ligada o Claude não roda `claude` na sessão).
// Duplicada cuja cópia do kit tem dependente ligado: sem linha, o disable
// falharia. Duplicada sem `auto` (o usuário instalou as duas): só avisa que
// fazem o mesmo.
export function linhasAviso(avaliacao) {
  const linhas = [];
  for (const a of Array.isArray(avaliacao) ? avaliacao : []) {
    if (!ehObjeto(a) || typeof a.id !== 'string') continue;
    if (a.estado === 'duplicada') {
      if (Array.isArray(a.dependentes) && a.dependentes.length > 0) continue;
      linhas.push(a.auto === true
        ? `hadouken-kit: ${a.nome} em dobro (${a.equivalente} e ${a.id}). Desligue a cópia do kit, no terminal: claude plugin disable ${a.id} --scope user`
        : `hadouken-kit: ${a.nome} em dobro (${a.equivalente} e ${a.id}); as duas fazem o mesmo. Para ficar com uma, no terminal: claude plugin disable ${a.id} --scope user`);
    }
  }
  return linhas;
}

// CLAUDE_CONFIG_DIR quando absoluto; senão ~/.claude.
export function pastaConfig(env = process.env, casa = os.homedir()) {
  const c = env?.CLAUDE_CONFIG_DIR;
  return typeof c === 'string' && path.isAbsolute(c) ? c : path.join(casa, '.claude');
}

// A marca de quem recusou o mattpocock-skills (recusar-matt.js e o instalador
// a gravam), na pasta de dados do hadouken: HADOUKEN_HOME (inválido → null),
// a da conta em ~/.claude-contas/<nome>, senão ~/.claude/hadouken. É a regra de
// dirDados (src/base.js); test/kit-dependencias.test.js confere as duas.
const COMPLETO = process.platform === 'win32' ? /^(?:[A-Za-z]:[\\/]|[\\/]{2}(?![?.][\\/])[^\\/]+[\\/]+[^\\/])/ : /^\//;
const absolutoCompleto = (p) => typeof p === 'string' && COMPLETO.test(p) && !p.includes('\0');
export const CAMINHO_RECUSAR = fileURLToPath(new URL('./recusar-matt.js', import.meta.url)).replaceAll('\\', '/');
export const ARQ_RECUSA_MATT = 'mattpocock-recusado.json';
export function marcaDaRecusa(env = process.env, casa = os.homedir()) {
  const h = env?.HADOUKEN_HOME;
  if (h !== undefined) return absolutoCompleto(h) ? path.join(path.resolve(h), ARQ_RECUSA_MATT) : null;
  const c = env?.CLAUDE_CONFIG_DIR;
  const conta = absolutoCompleto(c) ? path.resolve(c) : '';
  const nome = path.basename(conta);
  const igual = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
  const ehConta = /^[a-z0-9-]{1,32}$/.test(nome) && nome !== 'principal' && igual(path.dirname(conta), path.join(casa, '.claude-contas'));
  return path.join(ehConta ? conta : path.join(casa, '.claude'), 'hadouken', ARQ_RECUSA_MATT);
}

// O mattpocock-skills nesta máquina (mantenedor, 2026-12-22):
//   ligado   alguma cópia ligada no escopo do usuário → usar as melhores
//   falta    nenhuma cópia, e o usuário não recusou → recomendar
//   sem      recusado, ou instalado e desligado (escolha do usuário)
//   null     não dá para saber (registro ilegível, só noutro escopo)
export function estadoDoMatt(env = process.env) {
  try {
    const config = pastaConfig(env);
    const registro = lerRegistro(config);
    if (registro === null) return null;
    const doMatt = (id) => nomeDe(id) === 'mattpocock-skills';
    const copias = [...registro.plugins].filter(([id]) => doMatt(id));
    if (copias.some(([, p]) => p.enabled)) return 'ligado';
    if (copias.length > 0) return 'sem';
    const bruto = lerJson(path.join(config, 'plugins', 'installed_plugins.json'));
    if (!bruto.ok || Object.keys(bruto.valor.plugins).some(doMatt)) return null;
    if (fs.existsSync(path.join(config, 'skills', 'mattpocock-skills'))) return null;
    // Sem pasta de dados não há onde guardar o não: melhor não perguntar.
    const marca = marcaDaRecusa(env);
    return marca === null || fs.existsSync(marca) ? 'sem' : 'falta';
  } catch {
    return null;
  }
}

// O texto do systemMessage do SessionStart: as linhas de aviso unidas por \n,
// ou null quando não há problema ou a leitura falhou. Nunca lança.
export function avisoDaSessao(env = process.env) {
  try {
    const registro = lerRegistro(pastaConfig(env));
    if (registro === null) return null;
    const avaliacao = avaliarDependencias({ deps: TERCEIROS_KIT, plugins: registro.plugins, repos: registro.repos });
    const linhas = linhasAviso(avaliacao);
    return linhas.length === 0 ? null : linhas.join('\n');
  } catch {
    return null;
  }
}
