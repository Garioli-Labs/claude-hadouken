// Sugestão para a sessão principal (spec roteamento §7). Só o hook decide,
// sem modelo. Precisa das últimas 15 respostas; null em qualquer dúvida.
// v0.8.0: só sugere subir o effort. As sugestões de baixar modelo ou effort
// saíram: trabalho simples agora não diz nada sobre a próxima tarefa.
const N = 15;
const BAIXO = new Set(['low', 'medium']);

function dificuldade(rs) {
  const falhas = new Map();
  for (const r of rs) for (const x of r.resultados) if (x.falhou && x.comandoHash) falhas.set(x.comandoHash, (falhas.get(x.comandoHash) ?? 0) + 1);
  if ([...falhas.values()].some((n) => n >= 3)) return true;
  return rs.some((r) => r.ferramentas.some((f) => f.reverte === true));
}

// A desestruturação fica dentro do try: uma entrada ausente devolve null.
export function sugerirSessao(entrada) {
  try {
    const { respostas, modelo, effort } = entrada;
    if (!Array.isArray(respostas) || respostas.length < N || typeof modelo !== 'string' || typeof effort !== 'string') return null;
    const rs = respostas.slice(-N);
    if (BAIXO.has(effort) && dificuldade(rs)) return { chave: 'effort-high', economia: 1 };
    return null;
  } catch {
    return null;
  }
}
