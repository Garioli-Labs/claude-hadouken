// Otimizações da sessão (spec roteamento §9: O1 e O2). Puras; o hook
// decide quando chamar. Nunca lança. O O5 (sugerir /compact) saiu na v0.8.0:
// pedia perda de contexto por economia.
const O1_VEZES = 3;
const O1_LINHAS = 300;
const O2_BYTES = 30 * 1024;
const COMANDOS = new Set(['Bash', 'PowerShell']);

function o1(rs) {
  const vezes = new Map();
  for (const r of rs) for (const f of r.ferramentas) {
    if (f.nome !== 'Read' || !f.leituraInteira || !f.arquivoHash) continue;
    const res = r.resultados.find((x) => x.nome === 'Read');
    if (!res || res.linhasLidas < O1_LINHAS) continue;
    vezes.set(f.arquivoHash, (vezes.get(f.arquivoHash) ?? 0) + 1);
  }
  return [...vezes.values()].some((n) => n >= O1_VEZES);
}
const o2 = (rs) => rs.some((r) => r.resultados.some((x) => COMANDOS.has(x.nome) && x.bytes > O2_BYTES));

// A desestruturação fica dentro do try: uma entrada ausente devolve [].
export function otimizacoesDaSessao(entrada) {
  try {
    const { respostas, otimizacoes } = entrada;
    const rs = Array.isArray(respostas) ? respostas : [];
    const s = [];
    if (otimizacoes.leiturasRepetidas && o1(rs)) s.push({ chave: 'O1', economia: 2 });
    if (otimizacoes.saidaGrande && o2(rs)) s.push({ chave: 'O2', economia: 1 });
    return s;
  } catch {
    return [];
  }
}
