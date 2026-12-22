// Tipos do TypeScript: lidos para saber onde acabam, sem contar nada.
import { Cursor } from './cursor.js';

const OPERADORES = new Set(['keyof', 'unique', 'readonly']);
const NAO_COMECA_MEMBRO = new Set(['(', '<', ':', '?', '!', ',', ';', '}', '=', ')']);

export class Tipos extends Cursor {
  // Um modificador só é modificador se o que vem depois ainda é o membro.
  ehModificador(nomes) {
    return this.tipo === 'nome' && nomes.has(this.v) && this.depois(() => !this.quebra && this.tipo !== 'fim' && !NAO_COMECA_MEMBRO.has(this.v));
  }

  anotacaoDeTipo() {
    if (!this.ts || !this.aceitar(':')) return false;
    this.tipoDeRetorno();
    return true;
  }

  tipoDeRetorno() {
    if (this.eh('asserts') && this.depois(() => this.tipo === 'nome' && !this.quebra && this.v !== 'is')) this.avancar();
    this.umTipo();
    if (this.eh('is') && !this.quebra) {
      this.avancar();
      this.umTipo();
    }
  }

  umTipo(semCondicao = false) {
    if (this.tipoFuncao()) return;
    this.tipoUniao(semCondicao);
    if (semCondicao || !this.eh('extends') || this.quebra) return;
    this.avancar();
    this.umTipo(true);
    this.exigir('?');
    this.umTipo();
    this.exigir(':');
    this.umTipo();
  }

  tipoFuncao() {
    if (this.eh('abstract') && this.depois(() => this.eh('new'))) this.avancar();
    const construtor = this.eh('new');
    if (construtor) this.avancar();
    const generico = this.eh('<');
    if (generico) this.parametrosDeTipo();
    const funcao = construtor || generico || (this.eh('(') && this.depois(() => this.comecaParametros()));
    if (!funcao) return false;
    this.parametros();
    this.exigir('=>');
    this.tipoDeRetorno();
    return true;
  }

  // Depois do `(`: `(a: T`, `(a, `, `(a?`, `()`, `(...` e `(a) =>` são
  // parâmetros; o resto é tipo entre parênteses, mesmo com `=>` adiante.
  comecaParametros() {
    if (this.eh(')') || this.eh('...')) return true;
    if (this.eh('{') || this.eh('[')) this.pularPar();
    else this.exigirNome();
    if (this.eh(')')) return this.depois(() => this.eh('=>'));
    return [':', ',', '?', '='].includes(this.v);
  }

  tipoUniao(semCondicao) {
    if (this.eh('|') || this.eh('&')) this.avancar();
    for (;;) {
      if (!this.tipoFuncao()) this.tipoComSufixo(semCondicao);
      if (!this.eh('|') && !this.eh('&')) return;
      this.avancar();
    }
  }

  tipoComSufixo(semCondicao) {
    while (OPERADORES.has(this.v) && this.depois(() => this.tipo !== 'ponto' || '([{'.includes(this.v))) this.avancar();
    if (this.eh('infer') && this.depois(() => this.ehNome())) this.tipoInferido(semCondicao);
    else this.tipoPrimario();
    while (!this.quebra && this.eh('[')) {
      this.avancar();
      if (!this.eh(']')) this.umTipo();
      this.exigir(']');
    }
  }

  tipoInferido(semCondicao) {
    this.avancar();
    this.exigirNome();
    if (!this.eh('extends')) return;
    this.tentar(() => {
      this.avancar();
      this.umTipo(true);
      return semCondicao || !this.eh('?');
    });
  }

  tipoPrimario() {
    if (this.tipo === 'template') this.template(() => this.umTipo());
    else if (this.tipo === 'string' || this.tipo === 'numero') this.avancar();
    else if (this.eh('-')) {
      this.avancar();
      this.avancar();
    } else if (this.eh('(')) {
      this.avancar();
      this.umTipo();
      this.exigir(')');
    } else if (this.eh('{')) this.tipoObjeto();
    else if (this.eh('[')) this.tipoTupla();
    else this.tipoComNome();
  }

  tipoComNome() {
    if (this.eh('typeof') && this.depois(() => this.ehNome())) this.avancar();
    if (this.eh('import')) {
      this.avancar();
      this.pularPar();
    } else this.exigirNome();
    while (this.eh('.')) {
      this.avancar();
      if (this.tipo === 'privado') this.avancar();
      else this.exigirNome();
    }
    if (this.eh('<') && !this.quebra) this.argumentosDeTipo();
  }

  // `[a: T, b?: U, ...V[]]`
  tipoTupla() {
    this.avancar();
    while (!this.eh(']')) {
      this.aceitar('...');
      if (this.ehNome() && this.depois(() => this.eh(':') || (this.eh('?') && this.depois(() => this.eh(':'))))) {
        this.avancar();
        this.aceitar('?');
        this.avancar();
      }
      this.umTipo();
      this.aceitar('?');
      if (!this.eh(']')) this.exigir(',');
    }
    this.avancar();
  }

  tipoObjeto() {
    this.exigir('{');
    while (!this.eh('}')) {
      this.membroDeTipo();
      if (!this.aceitar(',') && !this.aceitar(';') && !this.quebra && !this.eh('}')) this.falhar();
    }
    this.avancar();
  }

  membroDeTipo() {
    if (this.eh('+') || this.eh('-')) this.avancar();
    while (this.ehModificador(MODIFICADORES_DE_TIPO)) this.avancar();
    if (this.eh('new') && this.depois(() => this.eh('(') || this.eh('<'))) this.avancar();
    if (this.eh('[')) this.chaveDeTipo();
    else if (!this.eh('(') && !this.eh('<')) this.avancar();
    if (this.eh('+') || this.eh('-')) this.avancar();
    this.aceitar('?');
    if (this.eh('<')) this.parametrosDeTipo();
    if (this.eh('(')) this.parametros();
    if (this.aceitar(':')) this.tipoDeRetorno();
  }

  // `[k: string]`, `[K in T as U]` ou `[Symbol.iterator]`
  chaveDeTipo() {
    this.avancar();
    if (this.ehNome() && this.depois(() => this.eh(':') || this.eh('in'))) {
      this.avancar();
      this.avancar();
      this.umTipo();
      if (this.aceitar('as')) this.umTipo();
      this.exigir(']');
      return;
    }
    while (!this.eh(']')) this.avancar();
    this.avancar();
  }

  // `<in T extends U = V>`
  parametrosDeTipo() {
    this.exigir('<');
    while (!this.eh('>')) {
      while (MODIFICADORES_DE_PARAMETRO.has(this.v) && this.depois(() => this.ehNome() && this.v !== 'extends')) this.avancar();
      this.exigirNome();
      if (this.aceitar('extends')) this.umTipo();
      if (this.aceitar('=')) this.umTipo();
      if (!this.eh('>')) this.exigir(',');
    }
    this.avancar();
  }

  argumentosDeTipo() {
    this.exigir('<');
    do this.umTipo(); while (this.aceitar(','));
    this.exigir('>');
  }

  interfaceTs() {
    this.avancar();
    this.exigirNome();
    if (this.eh('<')) this.parametrosDeTipo();
    if (this.aceitar('extends')) this.listaDeTipos();
    this.tipoObjeto();
  }

  listaDeTipos() {
    do this.umTipo(); while (this.aceitar(','));
  }

  apelidoTs() {
    this.avancar();
    this.exigirNome();
    if (this.eh('<')) this.parametrosDeTipo();
    this.exigir('=');
    this.umTipo();
    this.fimDeComando();
  }
}

const MODIFICADORES_DE_TIPO = new Set(['readonly', 'get', 'set']);
const MODIFICADORES_DE_PARAMETRO = new Set(['const', 'in', 'out']);
