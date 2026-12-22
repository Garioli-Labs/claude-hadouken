import { execFileSync } from 'node:child_process';

// Leituras do git para a catraca, só leitura. A pasta medida pode ser hostil:
// nada de diff externo, textconv, fsmonitor nem paginador vindos da
// configuração dela, e quem chama escolhe o executável e a pasta de trabalho.
const FIXOS = ['-c', 'core.fsmonitor=false', '-c', 'core.quotepath=off', '--no-pager', '--literal-pathspecs'];
const SHA = /^[0-9a-f]{40}([0-9a-f]{24})?$/;
export const ehSha = (v) => typeof v === 'string' && SHA.test(v);

export function abrirGit(topo, { executavel = 'git', cwd = topo, prazoMs = 10_000 } = {}) {
  const rodar = (args, extra = {}) => execFileSync(executavel, [...FIXOS, '-C', topo, ...args], {
    cwd, timeout: prazoMs, windowsHide: true, maxBuffer: 256 * 1024 * 1024, stdio: ['pipe', 'pipe', 'ignore'],
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1' }, ...extra,
  });
  const texto = (...args) => { try { return rodar(args).toString('utf8').trim(); } catch { return null; } };
  const lista = (args) => rodar(args).toString('utf8').split('\0');

  // [{ antes, agora }]: caminho de cada lado, null quando nasceu ou saiu.
  function mudancas(base, alvo) {
    const p = lista(['diff', '--no-ext-diff', '--no-textconv', '-M', '--name-status', '-z', base, alvo]);
    const r = [];
    for (let i = 0; i + 1 < p.length;) {
      const tipo = p[i++][0];
      if (tipo === 'R' || tipo === 'C') r.push({ antes: tipo === 'R' ? p[i] : null, agora: p[i + 1] });
      else r.push({ antes: tipo === 'A' ? null : p[i], agora: tipo === 'D' ? null : p[i] });
      i += tipo === 'R' || tipo === 'C' ? 2 : 1;
    }
    return r;
  }

  // Linhas novas por arquivo; binário conta zero.
  function linhasNovas(base, alvo) {
    const p = lista(['diff', '--no-ext-diff', '--no-textconv', '--no-renames', '--numstat', '-z', base, alvo]);
    return new Map(p.map((l) => l.split('\t')).filter((c) => c.length === 3).map(([novas, , nome]) => [nome, Number(novas) || 0]));
  }

  const arquivos = (rev) => lista(['ls-tree', '-r', '--name-only', '-z', rev]).filter(Boolean);

  // Os arquivos da pasta de trabalho, com os novos, sem os ignorados.
  const listar = () => lista(['ls-files', '-z', '--cached', '--others', '--exclude-standard']).filter(Boolean);

  // Os que o sparse checkout não pôs na pasta.
  const esparsos = () => lista(['ls-files', '-t', '-z']).filter((l) => l.startsWith('S ')).map((l) => l.slice(2));

  // Map<arquivo, texto> de uma revisão ('' = o índice), num processo só. Fora: o que não
  // existe, o que passa de `maxBytes` e nome com quebra de linha.
  function conteudos(rev, nomes, maxBytes) {
    const pedidos = nomes.filter((n) => !/[\r\n]/.test(n));
    const r = new Map();
    if (pedidos.length === 0) return r;
    const saida = rodar(['cat-file', '--batch'], { input: pedidos.map((n) => `${rev}:${n}\n`).join('') });
    let i = 0;
    for (const nome of pedidos) {
      const fim = saida.indexOf(0x0a, i);
      if (fim === -1) break;
      const m = / blob (\d+)$/.exec(saida.toString('utf8', i, fim));
      i = fim + 1;
      if (m === null) {
        // Submódulo e link saem como ausentes; outro objeto traz o corpo.
        const outro = / (?:tree|commit|tag) (\d+)$/.exec(saida.toString('utf8', fim - 40 < 0 ? 0 : fim - 40, fim));
        if (outro !== null) i += Number(outro[1]) + 1;
        continue;
      }
      const tamanho = Number(m[1]);
      if (tamanho <= maxBytes) r.set(nome, saida.toString('utf8', i, i + tamanho));
      i += tamanho + 1;
    }
    return r;
  }

  return { texto, mudancas, linhasNovas, arquivos, listar, esparsos, conteudos };
}
