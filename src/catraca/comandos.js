// Comandos, classes, módulos e declarações do TypeScript.
import { Expressoes } from './expressoes.js';

const DE_CLASSE = new Set(['public', 'private', 'protected', 'static', 'abstract', 'override', 'readonly', 'declare', 'accessor', 'async', 'get', 'set']);
const PODE_SER_ROTULO = /\s*[:/]/y;
const COMANDOS = new Map(Object.entries({
  '{': 'blocoDeComandos', ';': 'avancar', '@': 'classeDecorada', var: 'declaracao', const: 'declaracao', let: 'declaracao', using: 'declaracao', await: 'declaracao',
  function: 'funcaoComum', async: 'funcaoComum', class: 'classe', abstract: 'classe', if: 'se', for: 'para', while: 'enquanto', do: 'faca',
  switch: 'escolha', try: 'tente', with: 'comObjeto', return: 'saida', throw: 'saida', break: 'desvioComRotulo', continue: 'desvioComRotulo',
  debugger: 'desvioComRotulo', import: 'importa', export: 'exporta', enum: 'enumeracao', type: 'apelidoTs', interface: 'interfaceTs',
  namespace: 'espacoDeNomes', module: 'espacoDeNomes', global: 'espacoDeNomes', declare: 'declara',
}));

export class Comandos extends Expressoes {
  programa() {
    while (this.tipo !== 'fim') this.comando();
  }

  blocoDeComandos() {
    this.exigir('{');
    while (!this.eh('}')) this.comando();
    this.avancar();
  }

  comando() {
    const metodo = this.tipo === 'nome' || this.tipo === 'ponto' ? COMANDOS.get(this.v) : null;
    if (metodo && (this.tipo === 'ponto' || this.ehComando())) this[metodo]();
    else if (this.ehNome() && this.segue(PODE_SER_ROTULO) && this.depois(() => this.eh(':'))) {
      this.avancar();
      this.avancar();
      this.comando();
    } else {
      this.expressao();
      this.fimDeComando();
    }
  }

  // Palavras que só às vezes abrem comando (`type`, `let`, `async`…).
  ehComando() {
    const nomeNaLinha = () => this.ehNome() && !this.quebra;
    switch (this.v) {
      case 'let': return this.depois(() => (this.ehNome() && this.v !== 'in' && this.v !== 'instanceof') || this.eh('[') || this.eh('{'));
      case 'using': return this.depois(() => nomeNaLinha() && this.v !== 'in' && this.v !== 'of');
      case 'await': return this.depois(() => this.eh('using') && !this.quebra && this.depois(nomeNaLinha));
      case 'async': return this.depois(() => this.eh('function') && !this.quebra);
      case 'import': return this.depois(() => !this.eh('(') && !this.eh('.'));
      case 'const': return true;
      case 'type': case 'interface': case 'namespace': case 'abstract': case 'declare': return this.ts && this.depois(nomeNaLinha);
      case 'module': return this.ts && this.depois(() => (this.ehNome() || this.tipo === 'string') && !this.quebra);
      case 'global': return this.ts && this.depois(() => this.eh('{'));
      default: return true;
    }
  }

  declaracao() {
    if (this.eh('const') && this.depois(() => this.eh('enum'))) {
      this.avancar();
      this.enumeracao();
      return;
    }
    this.variaveis();
    this.fimDeComando();
  }

  variaveis(semIn) {
    this.aceitar('await');
    do {
      this.avancarSe(['var', 'let', 'const', 'using']);
      const nome = this.alvo();
      if (this.ts) this.aceitar('!');
      this.anotacaoDeTipo();
      if (!this.eh('=')) continue;
      this.avancar();
      this.sugerirNome(nome);
      this.atribuicao(semIn);
    } while (this.aceitar(','));
  }

  avancarSe(palavras) { if (palavras.includes(this.v)) this.avancar(); }

  // ── controle ──
  condicaoEntreParenteses() {
    this.exigir('(');
    this.expressao();
    this.exigir(')');
  }

  se() {
    this.estrutura();
    this.bloco(() => {
      for (;;) {
        this.avancar();
        this.desvio();
        this.condicaoEntreParenteses();
        this.dentro(() => this.comando());
        if (!this.eh('else')) return;
        this.avancar();
        this.funcao.cognitiva++;
        if (this.eh('if')) continue;
        this.dentro(() => this.comando());
        return;
      }
    });
  }

  laco(ler) {
    this.desvio();
    this.estrutura();
    this.bloco(ler);
  }

  corpoDoLaco() { this.dentro(() => this.comando()); }

  para() {
    this.laco(() => {
      this.avancar();
      this.aceitar('await');
      this.exigir('(');
      this.cabecaDoPara();
      if (this.eh('of') || this.eh('in')) {
        this.avancar();
        this.expressao();
      } else {
        this.exigir(';');
        if (!this.eh(';')) this.expressao();
        this.exigir(';');
        if (!this.eh(')')) this.expressao();
      }
      this.exigir(')');
      this.corpoDoLaco();
    });
  }

  cabecaDoPara() {
    if (this.eh(';')) return;
    if (['var', 'let', 'const', 'using', 'await'].includes(this.v) && this.ehComando()) this.variaveis(true);
    else {
      const v = this.expressao(true);
      if (this.eh('of') || this.eh('in')) this.funcao.complexidade += v.padroes ?? 0;
    }
  }

  enquanto() {
    this.laco(() => {
      this.avancar();
      this.condicaoEntreParenteses();
      this.corpoDoLaco();
    });
  }

  faca() {
    this.laco(() => {
      this.avancar();
      this.corpoDoLaco();
      this.exigir('while');
      this.condicaoEntreParenteses();
    });
    this.aceitar(';');
  }

  comObjeto() {
    this.bloco(() => {
      this.avancar();
      this.condicaoEntreParenteses();
      this.comando();
    });
  }

  escolha() {
    this.estrutura();
    this.bloco(() => {
      this.avancar();
      this.condicaoEntreParenteses();
      this.exigir('{');
      this.dentro(() => { while (!this.eh('}')) this.caso(); });
      this.avancar();
    });
  }

  caso() {
    if (this.aceitar('case')) {
      this.desvio();
      this.expressao();
    } else this.exigir('default');
    this.exigir(':');
    while (!this.eh('case') && !this.eh('default') && !this.eh('}')) this.comando();
  }

  tente() {
    this.bloco(() => {
      this.avancar();
      this.blocoDeComandos();
      if (this.eh('catch')) {
        this.avancar();
        this.desvio();
        this.estrutura();
        if (this.aceitar('(')) {
          this.alvo();
          this.anotacaoDeTipo();
          this.exigir(')');
        }
        this.dentro(() => this.blocoDeComandos());
      }
      if (this.aceitar('finally')) this.blocoDeComandos();
    });
  }

  saida() {
    this.avancar();
    if (!this.quebra && !this.eh(';') && !this.eh('}') && this.tipo !== 'fim') this.expressao();
    this.fimDeComando();
  }

  desvioComRotulo() {
    this.avancar();
    if (this.ehNome() && !this.quebra) {
      this.avancar();
      this.funcao.cognitiva++;
    }
    this.fimDeComando();
  }

  // ── classes ──
  classeDecorada() {
    this.decoradores();
    this.comando();
  }

  classe() {
    this.aceitar('abstract');
    this.exigir('class');
    if (this.ehNome() && this.v !== 'extends' && this.v !== 'implements') this.avancar();
    if (this.ts && this.eh('<')) this.parametrosDeTipo();
    if (this.aceitar('extends')) {
      this.acesso();
      if (this.ts && this.eh('<')) this.argumentosDeTipo();
    }
    if (this.ts && this.aceitar('implements')) this.listaDeTipos();
    this.exigir('{');
    while (!this.eh('}')) if (!this.aceitar(';')) this.membroDeClasse();
    this.avancar();
  }

  membroDeClasse() {
    const { ini } = this;
    const token = this.inicios.length;
    this.decoradores();
    if (this.eh('static') && this.depois(() => this.eh('{'))) {
      this.blocoEstatico();
      return;
    }
    while (this.ehModificador(DE_CLASSE)) this.avancar();
    const gerador = this.aceitar('*');
    if (this.ts && this.eh('[') && this.depois(() => this.ehNome() && this.depois(() => this.eh(':')))) {
      this.membroDeTipo();
      this.fimDeComando();
      return;
    }
    const nome = this.chave();
    if (this.ts && !this.aceitar('?')) this.aceitar('!');
    if (this.eh('(') || this.eh('<')) {
      if (!this.metodo(ini, token, nome, gerador)) this.fimDeComando();
      return;
    }
    this.anotacaoDeTipo();
    if (this.aceitar('=')) {
      this.sugerirNome(nome);
      this.semDesvios(() => this.atribuicao());
    }
    this.fimDeComando();
  }

  // O bloco tem profundidade própria e não conta para a função em volta.
  blocoEstatico() {
    this.avancar();
    const f = this.funcao;
    const { profundidade, aninhamento } = f;
    f.profundidade = 0;
    this.semDesvios(() => this.blocoDeComandos());
    Object.assign(f, { profundidade, aninhamento });
  }

  // ── módulos ──
  importa() {
    this.avancar();
    if (this.tipo === 'string') {
      this.origem(false);
      return;
    }
    let tipo = this.palavraType();
    if (this.eh('defer') || this.eh('source')) this.tentar(() => { this.avancar(); return !this.eh('from') && !this.eh(','); });
    if (this.ehNome() && this.v !== 'from') {
      this.avancar();
      if (this.eh('=')) {
        this.importaComIgual();
        return;
      }
      if (this.aceitar(',')) this.nomes();
    } else tipo = this.nomes() || tipo;
    this.exigir('from');
    this.origem(tipo);
  }

  // `import type X`, `export type {…}`; `type` também pode ser o nome.
  palavraType() {
    return this.ts && this.eh('type') && this.depois(() => (this.ehNome() && (this.v !== 'from' || this.depois(() => this.eh('from')))) || this.eh('{') || this.eh('*')) && this.aceitar('type');
  }

  // `import X = require('y')` ou `import X = A.B`
  importaComIgual() {
    this.avancar();
    this.expressao();
    this.fimDeComando();
  }

  // `{ a, type B as C }` ou `* as x`; verdadeiro se todos são só tipo.
  nomes() {
    if (this.aceitar('*')) {
      if (this.aceitar('as')) this.avancar();
      return false;
    }
    this.exigir('{');
    let todos = !this.eh('}');
    while (!this.eh('}')) {
      if (!this.ts || !this.eh('type') || this.depois(() => this.eh(',') || this.eh('}') || this.eh('as'))) todos = false;
      while (!this.eh(',') && !this.eh('}')) this.avancar();
      this.aceitar(',');
    }
    this.avancar();
    return todos;
  }

  origem(tipo) {
    if (this.tipo !== 'string') this.falhar();
    this.anotarImport(tipo);
    this.avancar();
    if (this.eh('with') || (this.eh('assert') && !this.quebra)) {
      this.avancar();
      this.objeto();
    }
    this.fimDeComando();
  }

  exporta() {
    this.avancar();
    if (this.aceitar('default')) {
      this.exportaPadrao();
      return;
    }
    if (this.ts && this.aceitar('=')) {
      this.expressao();
      this.fimDeComando();
      return;
    }
    if (this.ts && this.eh('as')) {
      this.avancar();
      this.avancar();
      this.exigirNome();
      this.fimDeComando();
      return;
    }
    const tipo = this.ts && this.eh('type') && this.depois(() => this.eh('{') || this.eh('*')) && this.aceitar('type');
    if (!this.eh('{') && !this.eh('*')) {
      this.comando();
      return;
    }
    const todos = this.nomes();
    if (this.aceitar('from')) this.origem(tipo || todos);
    else this.fimDeComando();
  }

  exportaPadrao() {
    const metodo = ['function', 'async', 'class', 'abstract', 'interface', '@'].includes(this.v) && COMANDOS.get(this.v);
    if (metodo && (this.eh('@') || this.ehComando())) {
      this.sugerirNome('default');
      this[metodo]();
      return;
    }
    this.sugerirNome('default');
    this.atribuicao();
    this.fimDeComando();
  }

  // ── TypeScript ──
  enumeracao() {
    this.exigir('enum');
    this.exigirNome();
    this.exigir('{');
    while (!this.eh('}')) {
      this.chave();
      if (this.aceitar('=')) this.atribuicao();
      if (!this.eh('}')) this.exigir(',');
    }
    this.avancar();
  }

  espacoDeNomes() {
    if (!this.aceitar('global')) {
      this.avancar();
      do this.avancar(); while (this.aceitar('.'));
    }
    if (this.eh('{')) this.blocoDeComandos();
    else this.fimDeComando();
  }

  declara() {
    this.avancar();
    this.comando();
  }
}
