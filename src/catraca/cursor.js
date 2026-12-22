// Contadores por função e ajudas de leitura sobre o leitor de tokens. A
// análise conta enquanto lê, sem montar árvore: voltar atrás numa tentativa
// é devolver os contadores da função atual e cortar as listas.
import { ERRO_SINTAXE, Lexico } from './lexico.js';

const FECHA = { '(': ')', '[': ']', '{': '}' };

function novaFuncao(nome, ini, token, pai) {
  return {
    nome, ini, fim: ini, token, tokenFim: token, pai, chamadaNaHora: false, gerador: false,
    parametros: 0, complexidade: 1, cognitiva: 0, nivel: 0, profundidade: 0, aninhamento: 0,
  };
}

export class Cursor extends Lexico {
  constructor(texto, { ts, jsx }) {
    super(texto);
    this.ts = ts;
    this.jsx = jsx;
    this.funcoes = [];
    this.chamadasDeTeste = [];
    this.imports = [];
    this.dica = null;
    this.funcao = novaFuncao('', 0, 0, null);
  }

  // ── leitura ──
  falhar() { throw ERRO_SINTAXE; }

  eh(v) { return this.v === v; }

  ehNome() { return this.tipo === 'nome'; }

  aceitar(v) {
    if (this.v !== v) return false;
    this.avancar();
    return true;
  }

  exigir(v, modo) {
    if (this.v !== v) this.falhar();
    this.avancar(modo);
  }

  exigirNome() {
    if (this.tipo !== 'nome') this.falhar();
    const { v } = this;
    this.avancar();
    return v;
  }

  // Fim de comando com o ponto e vírgula opcional da linguagem.
  fimDeComando() {
    if (this.aceitar(';')) return;
    if (!this.quebra && this.v !== '}' && this.tipo !== 'fim') this.falhar();
  }

  // ── tentativa ──
  guardar() {
    const { funcao } = this;
    return Object.assign(super.guardar(), {
      funcao, contas: { ...funcao },
      funcoes: this.funcoes.length, testes: this.chamadasDeTeste.length, imports: this.imports.length,
    });
  }

  voltar(ponto) {
    super.voltar(ponto);
    this.funcao = ponto.funcao;
    Object.assign(this.funcao, ponto.contas);
    this.funcoes.length = ponto.funcoes;
    this.chamadasDeTeste.length = ponto.testes;
    this.imports.length = ponto.imports;
  }

  // Roda `ler`; se ele falhar ou devolver falso, volta como se nada fosse.
  tentar(ler) {
    const ponto = this.guardar();
    try {
      const r = ler();
      if (r) return r;
    } catch (e) {
      if (e !== ERRO_SINTAXE) throw e;
    }
    this.voltar(ponto);
    return false;
  }

  // Olha adiante sem consumir. O token atual pode ser um erro do leitor.
  espiar(ler) {
    let r = false;
    this.tentar(() => { r = ler(); return false; });
    return r;
  }

  // O token seguinte ao atual satisfaz a condição?
  depois(condicao) {
    return this.espiar(() => { this.avancar(); return condicao(); });
  }

  // Teste rápido no texto logo após o token atual, sem ler o próximo.
  segue(regra) {
    regra.lastIndex = this.fim;
    return regra.test(this.texto);
  }

  pularPar() {
    const pilha = [];
    do {
      if (FECHA[this.v]) pilha.push(FECHA[this.v]);
      else if (this.tipo === 'template' && !this.templateAcabou()) pilha.push('`');
      else if (this.v === '}' && pilha.at(-1) === '`') {
        this.relerTemplate();
        if (this.templateAcabou()) pilha.pop();
      } else if (this.v === pilha.at(-1)) pilha.pop();
      this.avancar();
    } while (pilha.length);
  }

  // ── contas ──
  desvio() { this.funcao.complexidade++; }

  // Estrutura de controle: pesa 1 mais o nível em que está.
  estrutura() { this.funcao.cognitiva += this.funcao.nivel + 1; }

  dentro(ler) {
    this.funcao.nivel++;
    const r = ler();
    this.funcao.nivel--;
    return r;
  }

  bloco(ler) {
    const f = this.funcao;
    f.profundidade++;
    if (f.profundidade > f.aninhamento) f.aninhamento = f.profundidade;
    ler();
    f.profundidade--;
  }

  // Valor de campo e bloco `static`: o ESLint conta os desvios deles fora da
  // função em volta.
  semDesvios(ler) {
    const f = this.funcao;
    const { complexidade } = f;
    ler();
    f.complexidade = complexidade;
  }

  // ── funções ──
  abrirFuncao(ini, token, nome) {
    const dica = this.dica?.pos === ini ? this.dica.nome : '';
    this.funcao = novaFuncao(nome || dica || '(anônima)', ini, token, this.funcao);
    this.funcoes.push(this.funcao);
    return this.funcao;
  }

  fecharFuncao() {
    const f = this.funcao;
    f.fim = this.fimAnterior;
    f.tokenFim = this.fins.length;
    this.funcao = f.pai;
    return f;
  }

  // Assinatura sem corpo (sobrecarga, `declare`, abstrata) não é função.
  descartarFuncao() {
    this.funcoes.splice(this.funcoes.lastIndexOf(this.funcao));
    this.funcao = this.funcao.pai;
  }

  sugerirNome(nome) { this.dica = { pos: this.ini, nome }; }
}
