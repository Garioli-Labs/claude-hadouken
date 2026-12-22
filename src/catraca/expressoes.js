// Expressões. Cada leitura devolve o que a leitura de fora precisa saber:
// `logica` (resumo da sequência de `&&`/`||`), `padroes` (padrões que só
// contam se o literal virar destino), `atribui`, `ternario`, `funcao` e nome.
import { Partes } from './partes.js';

const NADA = Object.freeze({});
const RESERVADAS = new Set('break case catch const continue debugger default delete do else enum export extends finally for if in instanceof return switch throw try typeof var void while with'.split(' '));
const PREFIXOS = new Set(['!', '~', '+', '-', '++', '--', 'typeof', 'void', 'delete']);
const ATRIBUICOES = new Set(['=', '+=', '-=', '*=', '/=', '%=', '**=', '<<=', '>>=', '>>>=', '&=', '|=', '^=', '&&=', '||=', '??=']);
const LOGICAS = new Set(['&&', '||', '??']);
const FORCA = new Map([
  ['??', 1], ['||', 2], ['&&', 3], ['|', 4], ['^', 5], ['&', 6], ['==', 7], ['!=', 7], ['===', 7], ['!==', 7],
  ['<', 8], ['>', 8], ['<=', 8], ['>=', 8], ['in', 8], ['instanceof', 8], ['as', 8], ['satisfies', 8],
  ['<<', 9], ['>>', 9], ['>>>', 9], ['+', 10], ['-', 10], ['*', 11], ['/', 11], ['%', 11], ['**', 12],
]);
const ACABA_AWAIT = new Set([')', ']', '}', ',', ';', ':', '=', '.', '?.', '=>', '?', '&&', '||', '??', '==', '===', '!=', '!==', 'in', 'of', 'instanceof', '*', '%', '&', '|']);
const PODE_SER_SETA = /\s*[=/]/y;
const DE_MEMBRO = new Set(['get', 'set', 'async']);
const RAIZ_DE_TESTE = new Set(['test', 'it', 'xit', 'xtest', 'fit', 't', 'describe', 'xdescribe', 'suite']);

// Sequência de operadores lógicos sem parênteses que contem: só o começo de
// cada sequência de `&&` pesa.
function juntarLogica(a, op, b) {
  let pontos = (a?.pontos ?? 0) + (b?.pontos ?? 0);
  if (op === '&&') pontos += (a?.ultimo === '&&' ? 0 : 1) - (b?.primeiro === '&&' ? 1 : 0);
  return {
    pontos,
    primeiro: a?.primeiro ?? op,
    ultimo: b?.ultimo ?? op,
    iguais: (!a || (a.iguais && a.primeiro === op)) && (!b || (b.iguais && b.primeiro === op)),
  };
}

export class Expressoes extends Partes {
  expressao(semIn) {
    let v = this.atribuicao(semIn);
    while (this.aceitar(',')) {
      this.atribuicao(semIn);
      v = NADA;
    }
    return v;
  }

  atribuicao(semIn) {
    if (this.eh('yield') && this.funcao.gerador) return this.producao(semIn);
    const seta = this.seta(semIn);
    if (seta) return seta;
    const v = this.condicional(semIn);
    if (this.eh('>')) this.relerMaior();
    if (!ATRIBUICOES.has(this.v)) return v;
    const op = this.v;
    if (op === '&&=' || op === '||=' || op === '??=') this.desvio();
    if (op === '=') this.funcao.complexidade += v.padroes ?? 0;
    this.avancar();
    if (v.nome) this.sugerirNome(v.nome);
    this.atribuicao(semIn);
    return { atribui: op === '=' };
  }

  producao(semIn) {
    this.avancar();
    if (this.quebra || this.tipo === 'fim' || [')', ']', '}', ',', ';', ':'].includes(this.v)) return NADA;
    this.aceitar('*');
    this.atribuicao(semIn);
    return NADA;
  }

  condicional(semIn) {
    const v = this.binario(0, semIn);
    if (!this.eh('?')) return v;
    this.avancar();
    this.desvio();
    this.estrutura();
    this.dentro(() => {
      const { noSim } = this;
      this.noSim = true;
      this.atribuicao();
      this.noSim = noSim;
      this.exigir(':');
      this.atribuicao(semIn);
    });
    return { ternario: true };
  }

  binario(minimo, semIn) {
    let v = this.unario();
    for (;;) {
      if (this.eh('>')) this.relerMaior();
      const op = this.v;
      const forca = FORCA.get(op);
      if (!forca || forca <= minimo || (semIn && op === 'in')) return v;
      if (op === 'as' || op === 'satisfies') {
        if (!this.ts || this.quebra) return v;
        this.avancar();
        this.umTipo();
        v = this.semFuncao(v);
        continue;
      }
      this.avancar();
      const direita = this.binario(op === '**' ? forca - 1 : forca, semIn);
      v = LOGICAS.has(op) ? this.logico(v, op, direita) : NADA;
    }
  }

  // Um invólucro de tipo mantém a lógica e o ternário, mas não é a função.
  semFuncao(v) { return v.logica || v.ternario ? { logica: v.logica, ternario: v.ternario, comTernario: v.comTernario } : NADA; }

  logico(a, op, b) {
    this.desvio();
    const logica = juntarLogica(a.logica, op, b.logica);
    this.funcao.cognitiva += logica.pontos - (a.logica?.pontos ?? 0) - (b.logica?.pontos ?? 0);
    return { logica, comTernario: [a, b].some((x) => x.ternario || x.comTernario) };
  }

  isentarCurto(v) {
    if (v.logica?.iguais && !v.comTernario) this.funcao.cognitiva -= v.logica.pontos;
  }

  unario() {
    if (PREFIXOS.has(this.v)) {
      this.avancar();
      this.unario();
      return NADA;
    }
    if (this.eh('await') && this.depois(() => this.tipo !== 'fim' && !ACABA_AWAIT.has(this.v))) {
      this.avancar();
      this.unario();
      return NADA;
    }
    if (this.eh('<') && this.ts && !this.jsx) {
      this.argumentosDeTipo();
      return this.semFuncao(this.unario());
    }
    return this.sufixo();
  }

  sufixo() {
    const v = this.acesso();
    if (this.quebra || (!this.eh('++') && !this.eh('--'))) return v;
    this.avancar();
    return NADA;
  }

  // Membros, chamadas, índice e template com etiqueta.
  acesso(limite = NADA) {
    const ini = this.inicios.length;
    let v = this.primario();
    for (;;) {
      const antes = this.fimAnterior;
      v = this.passo(v, ini, limite);
      if (this.fimAnterior === antes) return v;
    }
  }

  passo(v, ini, { semChamada, semIndice }) {
    if (this.eh('.')) return this.membro(v);
    if (this.eh('?.') && !semChamada) return this.opcional(v, ini);
    if (this.eh('(')) return semChamada ? v : this.chamada(v, ini);
    if (this.eh('[')) {
      if (semIndice) return v;
      this.indice();
      return NADA;
    }
    if (this.tipo === 'template') {
      this.template();
      return this.seguirCaminho(v, '()');
    }
    if (this.eh('!') && this.ts && !this.quebra) {
      this.avancar();
      return this.semFuncao(v);
    }
    if (this.eh('<') && this.ts) this.argumentosEmExpressao();
    return v;
  }

  membro(v) {
    this.avancar();
    if (this.tipo !== 'nome' && this.tipo !== 'privado') this.falhar();
    const nome = this.texto.slice(this.ini, this.fim);
    this.avancar();
    return { ...this.seguirCaminho(v, nome), nome };
  }

  opcional(v, ini) {
    this.avancar();
    this.desvio();
    if (this.eh('<') && this.ts) this.argumentosDeTipo();
    if (this.eh('(')) return this.chamada(v, ini);
    if (this.eh('[')) this.indice();
    else if (this.tipo === 'template') this.template();
    else {
      if (this.tipo !== 'nome' && this.tipo !== 'privado') this.falhar();
      this.avancar();
    }
    return NADA;
  }

  indice() {
    this.avancar();
    this.semDuvida(() => this.expressao());
    this.exigir(']');
  }

  seguirCaminho(v, passo) { return v.caminho ? { caminho: [...v.caminho, passo] } : NADA; }

  chamada(v, ini) {
    if (v.funcao) v.funcao.chamadaNaHora = true;
    const abre = this.inicios.length;
    this.avancar();
    if (v.solto === 'require' && this.tipo === 'string') this.anotarImport(false);
    this.lista(')');
    if (v.caminho) this.chamadasDeTeste.push({ caminho: v.caminho, ini, abre, fim: this.fins.length });
    return this.seguirCaminho(v, '()');
  }

  anotarImport(tipo) {
    this.imports.push({ alvo: this.texto.slice(this.ini + 1, this.fim - 1), pos: this.ini, tipo });
  }

  // Itens até `fecha`; devolve quantos valores padrão há se virar destino.
  lista(fecha) { return this.semDuvida(() => this.itens(fecha)); }

  itens(fecha) {
    let padroes = 0;
    while (!this.eh(fecha)) {
      if (this.aceitar(',')) continue;
      const espalha = this.aceitar('...');
      const v = this.atribuicao();
      padroes += (v.padroes ?? 0) + (v.atribui && !espalha ? 1 : 0);
      if (!this.eh(fecha)) this.exigir(',');
    }
    this.avancar();
    return padroes;
  }

  // `f<T>(x)` ou `a < b`: só é tipo se o que vem depois confirma.
  argumentosEmExpressao() {
    this.tentar(() => {
      this.argumentosDeTipo();
      if (this.eh('(') || this.tipo === 'template') return true;
      if (this.eh('<') || this.eh('>') || this.eh('+') || this.eh('-')) return false;
      return this.quebra || this.tipo === 'fim' || FORCA.has(this.v) || (this.tipo === 'ponto' && !['{', '[', '!', '~', '++', '--', '@'].includes(this.v));
    });
  }

  primario() {
    if (this.tipo === 'nome') return this.primarioComNome();
    if (this.tipo === 'template') {
      this.template();
      return NADA;
    }
    if (this.tipo === 'ponto') return this.primarioComPonto();
    if (this.tipo === 'jsx') this.falhar();
    this.avancar();
    return NADA;
  }

  primarioComPonto() {
    switch (this.v) {
      case '(': return this.parenteses();
      case '[':
        this.avancar();
        return { padroes: this.lista(']') };
      case '{': return this.objeto();
      case '/': case '/=':
        this.relerRegex();
        this.avancar();
        return NADA;
      case '<':
        if (!this.jsx) this.falhar();
        this.elemento();
        return NADA;
      case '@':
        this.decoradores();
        this.classe();
        return NADA;
      default: return this.falhar();
    }
  }

  // Dentro de par fechado, a dúvida do `a ? (b) : c => d` não existe.
  semDuvida(ler) {
    const { noSim } = this;
    this.noSim = false;
    const r = ler();
    this.noSim = noSim;
    return r;
  }

  parenteses() {
    this.avancar();
    const v = this.semDuvida(() => this.expressao());
    this.exigir(')');
    return v.funcao ? v : { logica: v.logica, ternario: v.ternario, comTernario: v.comTernario };
  }

  primarioComNome() {
    const { v } = this;
    if (v === 'function' || (v === 'async' && this.depois(() => this.eh('function') && !this.quebra))) return { funcao: this.funcaoComum() };
    if (v === 'class') {
      this.classe();
      return NADA;
    }
    if (v === 'new') return this.novo();
    if (v === 'import') return this.importDinamico();
    if (RESERVADAS.has(v)) this.falhar();
    this.avancar();
    return RAIZ_DE_TESTE.has(v) ? { nome: v, solto: v, caminho: [v] } : { nome: v, solto: v };
  }

  novo() {
    this.avancar();
    if (this.aceitar('.')) this.exigirNome();
    else {
      if (this.eh('new')) this.novo();
      else this.acesso({ semChamada: true });
      if (this.eh('(')) {
        this.avancar();
        this.lista(')');
      }
    }
    return NADA;
  }

  importDinamico() {
    this.avancar();
    if (this.aceitar('.')) this.exigirNome();
    if (!this.eh('(')) return NADA;
    this.avancar();
    if (this.tipo === 'string') this.anotarImport(false);
    this.lista(')');
    return NADA;
  }

  // ── funções ──
  // `function` declarada ou em expressão; devolve null se não tem corpo.
  funcaoComum() {
    const { ini } = this;
    const token = this.inicios.length;
    this.aceitar('async');
    this.exigir('function');
    const gerador = this.aceitar('*');
    const nome = this.ehNome() ? this.exigirNome() : '';
    this.abrirFuncao(ini, token, nome).gerador = gerador;
    return this.assinaturaECorpo();
  }

  assinaturaECorpo() {
    if (this.ts && this.eh('<')) this.parametrosDeTipo();
    this.funcao.parametros = this.parametros();
    this.anotacaoDeTipo();
    if (!this.eh('{')) {
      if (!this.ts) this.falhar();
      this.descartarFuncao();
      return null;
    }
    this.semDuvida(() => this.blocoDeComandos());
    return this.fecharFuncao();
  }

  metodo(ini, token, nome, gerador) {
    this.abrirFuncao(ini, token, nome).gerador = gerador;
    return this.assinaturaECorpo();
  }

  // Função de seta que começa aqui, ou false.
  seta(semIn) {
    if (!this.podeSerSeta() || this.naoSeta?.has(this.ini)) return false;
    const { ini, noSim } = this;
    const r = this.tentar(() => this.lerSeta(semIn, noSim));
    this.noSim = noSim;
    if (r) return { funcao: r };
    (this.naoSeta ??= new Set()).add(ini);
    return false;
  }

  podeSerSeta() {
    if (this.eh('(')) return this.depois(() => this.tipo === 'nome' || [')', '...', '{', '[', '@'].includes(this.v));
    if (this.eh('<')) return this.ts && (!this.jsx || this.depois(() => this.genericoEmTsx()));
    if (this.tipo !== 'nome' || RESERVADAS.has(this.v)) return false;
    const { v } = this;
    if (v !== 'async' && !this.segue(PODE_SER_SETA)) return false;
    return this.depois(() => (this.eh('=>') && !this.quebra) || (v === 'async' && !this.quebra && (this.ehNome() || this.eh('(') || this.eh('<'))));
  }

  // Em TSX, `<T,>` e `<T extends U>` abrem genérico; `<T>` abre elemento.
  genericoEmTsx() {
    if (this.eh('const')) this.avancar();
    return this.ehNome() && this.depois(() => this.eh(',') || this.eh('=') || (this.eh('extends') && this.depois(() => !['=', '>', '/'].includes(this.v))));
  }

  lerSeta(semIn, noSim) {
    this.abrirFuncao(this.ini, this.inicios.length, '');
    if (this.eh('async') && this.depois(() => !this.eh('=>'))) this.avancar();
    let comTipo = false;
    if (this.ehNome()) {
      this.avancar();
      this.funcao.parametros = 1;
    } else {
      if (this.eh('<')) this.parametrosDeTipo();
      this.funcao.parametros = this.parametros();
      comTipo = this.anotacaoDeTipo();
    }
    if (this.quebra) return false;
    this.exigir('=>');
    if (this.eh('{')) this.semDuvida(() => this.blocoDeComandos());
    else this.atribuicao(semIn);
    // `a ? (b) : c => d`: sem outro `:` adiante, o tipo de retorno era o senão.
    if (comTipo && noSim && !this.eh(':')) return false;
    return this.fecharFuncao();
  }

  // ── objeto ──
  objeto() { return this.semDuvida(() => this.propriedades()); }

  propriedades() {
    this.avancar();
    let padroes = 0;
    while (!this.eh('}')) {
      if (this.aceitar('...')) padroes += this.atribuicao().padroes ?? 0;
      else padroes += this.propriedade();
      if (!this.eh('}')) this.exigir(',');
    }
    this.avancar();
    return { padroes };
  }

  propriedade() {
    const { ini } = this;
    const token = this.inicios.length;
    while (this.ehModificador(DE_MEMBRO)) this.avancar();
    const gerador = this.aceitar('*');
    const nome = this.chave();
    if (this.eh('(') || this.eh('<')) {
      if (!this.metodo(ini, token, nome, gerador)) this.falhar();
      return 0;
    }
    if (this.aceitar(':')) {
      this.sugerirNome(nome);
      const v = this.atribuicao();
      return (v.padroes ?? 0) + (v.atribui ? 1 : 0);
    }
    this.valorPadrao();
    return 0;
  }
}
