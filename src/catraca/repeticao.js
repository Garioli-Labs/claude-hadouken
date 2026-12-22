// Blocos repetidos, com o critério do jscpd: janelas de `minimo` tokens
// iguais, estendidas enquanto as duas cópias seguem iguais, com ao menos
// cinco linhas, só entre arquivos da mesma linguagem.
const MINIMO_DE_LINHAS = 5;
const BASE_A = 0x01000193;
const BASE_B = 0x5bd1e995;

const FORMATO = { mjs: 'js', cjs: 'js' };

function formatoDe(arquivo) {
  const ext = arquivo.slice(arquivo.lastIndexOf('.') + 1).toLowerCase();
  return FORMATO[ext] ?? ext;
}

function agrupar(arquivos) {
  const grupos = new Map();
  const comTokens = arquivos.filter((a) => a?.tokens?.valores?.length).sort((x, y) => (x.arquivo < y.arquivo ? -1 : Number(x.arquivo > y.arquivo)));
  for (const a of comTokens) {
    const f = formatoDe(a.arquivo);
    if (!grupos.has(f)) grupos.set(f, []);
    grupos.get(f).push(a);
  }
  return grupos.values();
}

// Todos os tokens do grupo em fila, cada texto trocado por um número.
function enfileirar(grupo) {
  const numeros = new Map();
  const comecos = [0];
  for (const a of grupo) comecos.push(comecos.at(-1) + a.tokens.valores.length);
  const fila = new Int32Array(comecos.at(-1));
  let i = 0;
  for (const { tokens } of grupo) {
    for (const v of tokens.valores) {
      if (!numeros.has(v)) numeros.set(v, numeros.size + 1);
      fila[i++] = numeros.get(v);
    }
  }
  return { fila, comecos };
}

function potencia(base, n) {
  let r = 1;
  for (let i = 0; i < n; i++) r = Math.imul(r, base);
  return r;
}

// Uma chave de 53 bits por janela; quem casa é conferido token a token.
function* janelas(fila, de, ate, minimo) {
  const [saiA, saiB] = [potencia(BASE_A, minimo - 1), potencia(BASE_B, minimo - 1)];
  let [a, b] = [0, 0];
  for (let i = de; i < ate; i++) {
    if (i >= de + minimo) {
      a = (a - Math.imul(fila[i - minimo], saiA)) | 0;
      b = (b - Math.imul(fila[i - minimo], saiB)) | 0;
    }
    a = (Math.imul(a, BASE_A) + fila[i]) | 0;
    b = (Math.imul(b, BASE_B) + fila[i]) | 0;
    if (i >= de + minimo - 1) yield (a >>> 0) * 2 ** 21 + (b >>> 11);
  }
}

class Busca {
  constructor(grupo, minimo) {
    Object.assign(this, enfileirar(grupo), { grupo, minimo, vistas: new Map(), achados: [] });
  }

  arquivoDe(pos) {
    let [a, b] = [0, this.grupo.length - 1];
    while (a < b) {
      const meio = (a + b + 1) >> 1;
      if (this.comecos[meio] <= pos) a = meio; else b = meio - 1;
    }
    return a;
  }

  iguais(x, y) {
    for (let i = 0; i < this.minimo; i++) if (this.fila[x + i] !== this.fila[y + i]) return false;
    return true;
  }

  linhaDe(n, pos) { return this.grupo[n].tokens.inicio[pos - this.comecos[n]]; }

  // Quanto dá para recuar com as duas cópias iguais, sem passar do fim do
  // último achado contra o mesmo arquivo.
  recuo(antes, agora, n, piso) {
    const limite = Math.min(antes - this.comecos[n], agora - piso);
    let k = 0;
    while (k < limite && this.fila[antes - k - 1] === this.fila[agora - k - 1]) k++;
    return k;
  }

  fechar(aberto, atual, pisos) {
    if (!aberto) return;
    const { n, antes, agora, tamanho } = aberto;
    const lado = (i, pos) => {
      const { arquivo, tokens } = this.grupo[i];
      const p = pos - this.comecos[i];
      return { arquivo, inicio: tokens.inicio[p], fim: tokens.fim[p + tamanho - 1] };
    };
    const a = lado(n, antes);
    const b = lado(atual, agora);
    if (a.fim - a.inicio + 1 < MINIMO_DE_LINHAS) return;
    this.achados.push(n === atual && a.inicio > b.inicio ? { a: b, b: a } : { a, b });
    pisos.set(n, agora + tamanho);
  }

  continua(aberto, agora, atual) {
    if (!aberto) return false;
    const [x, y] = [aberto.antes + aberto.tamanho, agora + this.minimo - 1];
    return x < this.comecos[aberto.n + 1] && y < this.comecos[atual + 1] && this.fila[x] === this.fila[y];
  }

  abrir(chave, agora, atual, pisos) {
    const antes = this.vistas.get(chave);
    if (antes === undefined) {
      this.vistas.set(chave, agora);
      return null;
    }
    if (!this.iguais(antes, agora)) return null;
    const n = this.arquivoDe(antes);
    const k = this.recuo(antes, agora, n, pisos.get(n) ?? this.comecos[atual]);
    return { n, antes: antes - k, agora: agora - k, tamanho: this.minimo + k };
  }

  percorrer(atual) {
    const pisos = new Map();
    let agora = this.comecos[atual];
    let aberto = null;
    for (const chave of janelas(this.fila, agora, this.comecos[atual + 1], this.minimo)) {
      if (this.continua(aberto, agora, atual)) aberto.tamanho++;
      else {
        this.fechar(aberto, atual, pisos);
        aberto = this.abrir(chave, agora, atual, pisos);
      }
      agora++;
    }
    this.fechar(aberto, atual, pisos);
  }
}

export function repetidos(arquivos, minimo = 60) {
  const achados = [];
  for (const grupo of agrupar(arquivos)) {
    const busca = new Busca(grupo, minimo);
    for (let i = 0; i < grupo.length; i++) busca.percorrer(i);
    achados.push(...busca.achados);
  }
  const vistos = new Set();
  return achados.filter(({ a, b }) => {
    const chave = JSON.stringify([a.arquivo, a.inicio, b.arquivo, b.inicio]);
    return !vistos.has(chave) && vistos.add(chave);
  }).map((x) => ({ ...x, linhas: x.a.fim - x.a.inicio + 1 }));
}
