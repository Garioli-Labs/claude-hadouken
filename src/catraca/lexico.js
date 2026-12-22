// Leitor de tokens de JS, TS e JSX, um por vez, sob demanda do analisador:
// só ele sabe se `/` abre regex, se `}` fecha template e se `<` abre JSX.
// Token com defeito vira tipo 'erro' e só quebra se o analisador o consumir.
import { NOME, NOME_JSX } from './letras.js';

// Lançado sempre o mesmo objeto: a tentativa que falha é comum e barata.
export const ERRO_SINTAXE = new SyntaxError('sintaxe não entendida');

const QUEBRA = /[\n\r\u2028\u2029]/;
const ESPACO = /\s+/y;
const NOME_ASCII = /[A-Za-z_$][\w$]*/y;
const NUMERO = /0[xXbBoO][\da-fA-F_]+n?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?[\d_]+)?n?/y;
const PONTUACAO = /\.\.\.|=>|===?|!==?|\*\*=?|\+\+|--|&&=?|\|\|=?|\?\?=?|\?\.(?!\d)|<<=?|<=|[-+*/%&|^]=|[{}()[\];,<>+\-*/%&|^!~?:=.@]/y;
// `>` sai sozinho, porque fecha argumento de tipo; o binário pede a junção.
const MAIOR = />>>=|>>=|>=|>>>|>>|>/y;
const TEXTO_JSX = /[^{<]+/y;

function casar(regra, texto, pos) {
  regra.lastIndex = pos;
  return regra.test(texto) ? regra.lastIndex : -1;
}

function fimDoNome(texto, pos) {
  const fim = casar(NOME_ASCII, texto, pos);
  const c = texto.charCodeAt(fim < 0 ? pos : fim);
  return c === 92 || c > 127 ? casar(NOME, texto, pos) : fim;
}

function fimDaString(texto, pos, comEscape) {
  const aspas = texto.charCodeAt(pos);
  for (let i = pos + 1; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    if (c === aspas) return i + 1;
    if (!comEscape) continue;
    if (c === 92) i += texto.startsWith('\r\n', i + 1) ? 2 : 1;
    else if (c === 10 || c === 13) return -1;
  }
  return -1;
}

// Do acento (ou do `}` que fecha a troca) até o próximo `${` ou o acento final.
function fimDoTemplate(texto, pos) {
  for (let i = pos + 1; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    if (c === 96) return i + 1;
    if (c === 92) i++;
    else if (c === 36 && texto.charCodeAt(i + 1) === 123) return i + 2;
  }
  return -1;
}

function fimDaRegex(texto, pos) {
  let classe = false;
  for (let i = pos + 1; i < texto.length; i++) {
    const c = texto[i];
    if (QUEBRA.test(c)) return -1;
    if (c === '\\') i++;
    else if (c === '[') classe = true;
    else if (c === ']') classe = false;
    else if (c === '/' && !classe) {
      const fim = fimDoNome(texto, i + 1);
      return fim < 0 ? i + 1 : fim;
    }
  }
  return -1;
}

export class Lexico {
  constructor(texto) {
    this.texto = texto;
    this.inicios = [];
    this.fins = [];
    this.fimAnterior = 0;
    this.ler(/^\uFEFF?#!/.test(texto) ? texto.search(/[\n\r]|$/) : 0);
  }

  definir(tipo, ini, fim) {
    this.tipo = fim < 0 ? 'erro' : tipo;
    this.ini = ini;
    this.fim = fim < 0 ? ini + 1 : fim;
    // Só nome e pontuação são comparados pelo analisador.
    this.v = tipo === 'nome' || tipo === 'ponto' ? this.texto.slice(ini, this.fim) : '';
  }

  // Pula espaço e comentário; devolve onde começa o próximo token.
  pular(pos) {
    const { texto } = this;
    this.quebra = false;
    for (;;) {
      let fim = casar(ESPACO, texto, pos);
      if (fim < 0 && texto.charCodeAt(pos) === 47) {
        const c = texto.charCodeAt(pos + 1);
        if (c === 47) {
          const resto = casar(/[^\n\r\u2028\u2029]*/y, texto, pos);
          fim = resto;
        } else if (c === 42) {
          const fecha = texto.indexOf('*/', pos + 2);
          fim = fecha < 0 ? texto.length : fecha + 2;
        }
      }
      if (fim < 0) return pos;
      if (!this.quebra) this.quebra = QUEBRA.test(texto.slice(pos, fim));
      pos = fim;
    }
  }

  ler(de, modo) {
    const { texto } = this;
    if (modo === 'texto' && de < texto.length && !'{<'.includes(texto[de])) {
      this.quebra = false;
      this.definir('jsx', de, casar(TEXTO_JSX, texto, de));
      return;
    }
    const pos = this.pular(de);
    const c = texto.charCodeAt(pos);
    if (pos >= texto.length) this.definir('fim', pos, pos);
    else if (c === 34 || c === 39) this.definir('string', pos, fimDaString(texto, pos, modo !== 'tag'));
    else if (c === 96) this.definir('template', pos, fimDoTemplate(texto, pos));
    else if ((c >= 48 && c <= 57) || (c === 46 && /\d/.test(texto[pos + 1]))) this.definir('numero', pos, casar(NUMERO, texto, pos));
    else if (c === 35) this.definir('privado', pos, fimDoNome(texto, pos + 1));
    else {
      const fim = modo === 'tag' ? casar(NOME_JSX, texto, pos) : fimDoNome(texto, pos);
      if (fim > 0) this.definir('nome', pos, fim);
      else this.definir('ponto', pos, casar(PONTUACAO, texto, pos));
    }
  }

  // Aceita o token atual e lê o seguinte.
  avancar(modo) {
    if (this.tipo === 'erro' || this.tipo === 'fim') throw ERRO_SINTAXE;
    this.inicios.push(this.ini);
    this.fins.push(this.fim);
    this.fimAnterior = this.fim;
    this.ler(this.fim, modo);
  }

  // Lê de novo o token atual, agora que o analisador sabe o que ele é.
  relerRegex() { this.definir('regex', this.ini, fimDaRegex(this.texto, this.ini)); }

  relerTemplate() { this.definir('template', this.ini, fimDoTemplate(this.texto, this.ini)); }

  relerMaior() { this.definir('ponto', this.ini, casar(MAIOR, this.texto, this.ini)); }

  templateAcabou() { return this.texto.charCodeAt(this.fim - 1) === 96 && this.fim - this.ini > 1; }

  guardar() {
    const { tipo, ini, fim, v, quebra, fimAnterior } = this;
    return { campos: { tipo, ini, fim, v, quebra, fimAnterior }, n: this.inicios.length };
  }

  voltar(ponto) {
    Object.assign(this, ponto.campos);
    this.inicios.length = ponto.n;
    this.fins.length = ponto.n;
  }
}
