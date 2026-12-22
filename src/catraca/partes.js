// Partes comuns a expressões e comandos: chaves, desestruturação,
// parâmetros, template e JSX.
import { Tipos } from './tipos.js';

const DE_PARAMETRO = new Set(['public', 'private', 'protected', 'readonly', 'override']);

export class Partes extends Tipos {
  // Chave de objeto ou de membro de classe; devolve o nome, se houver.
  chave() {
    if (this.aceitar('[')) {
      this.expressao();
      this.exigir(']');
      return '';
    }
    if (this.tipo === 'ponto' || this.tipo === 'template') this.falhar();
    const nome = this.texto.slice(this.ini, this.fim).replace(/^['"]|['"]$/g, '');
    this.avancar();
    return nome;
  }

  // Alvo de declaração ou parâmetro; devolve o nome quando é um só.
  alvo() {
    if (this.eh('{')) this.alvoObjeto();
    else if (this.eh('[')) this.alvoLista();
    else return this.exigirNome();
    return '';
  }

  alvoComPadrao() {
    this.alvo();
    this.valorPadrao();
  }

  // `= valor` num padrão é um desvio: o ESLint conta cada um.
  valorPadrao() {
    if (!this.aceitar('=')) return;
    this.desvio();
    this.atribuicao();
  }

  alvoObjeto() {
    this.avancar();
    while (!this.eh('}')) {
      if (this.aceitar('...')) this.alvo();
      else {
        this.chave();
        if (this.aceitar(':')) this.alvoComPadrao();
        else this.valorPadrao();
      }
      if (!this.eh('}')) this.exigir(',');
    }
    this.avancar();
  }

  alvoLista() {
    this.avancar();
    while (!this.eh(']')) {
      if (this.aceitar(',')) continue;
      this.aceitar('...');
      this.alvoComPadrao();
      if (!this.eh(']')) this.exigir(',');
    }
    this.avancar();
  }

  // Devolve quantos são. `this: void` do TypeScript não conta.
  parametros() {
    this.exigir('(');
    let n = 0;
    while (!this.eh(')')) {
      this.decoradores();
      while (this.ts && DE_PARAMETRO.has(this.v) && this.depois(() => this.ehNome() || this.eh('{') || this.eh('['))) this.avancar();
      this.aceitar('...');
      const nome = this.alvo();
      if (this.ts) this.aceitar('?');
      const vazio = this.eh(':') && this.depois(() => this.eh('void') && this.depois(() => this.eh(',') || this.eh(')')));
      this.anotacaoDeTipo();
      this.valorPadrao();
      if (nome !== 'this' || !vazio) n++;
      if (!this.eh(')')) this.exigir(',');
    }
    this.avancar();
    return n;
  }

  decoradores() {
    while (this.aceitar('@')) this.acesso({ semIndice: true });
  }

  template(ler = () => this.expressao()) {
    while (!this.templateAcabou()) {
      this.avancar();
      ler();
      if (!this.eh('}')) this.falhar();
      this.relerTemplate();
    }
    this.avancar();
  }

  // ── JSX ── `depois` é o modo de leitura do que vem após o elemento.
  elemento(depois) {
    this.exigir('<', 'tag');
    if (this.eh('>')) return this.filhos('', depois);
    const nome = this.nomeDeTag();
    if (this.ts && this.eh('<')) this.argumentosDaTag();
    while (!this.eh('>') && !this.eh('/')) this.atributo();
    if (this.eh('>')) return this.filhos(nome, depois);
    this.exigir('/', 'tag');
    return this.exigir('>', depois);
  }

  argumentosDaTag() {
    this.argumentosDeTipo();
    this.ler(this.fimAnterior, 'tag');
  }

  nomeDeTag() {
    let nome = '';
    if (this.tipo !== 'nome') this.falhar();
    while (this.tipo === 'nome' || this.eh('.') || this.eh(':')) {
      if (this.tipo === 'nome' && /[\w$]$/.test(nome)) break;
      nome += this.v;
      this.avancar('tag');
    }
    return nome;
  }

  atributo() {
    if (this.eh('{')) {
      this.avancar();
      this.exigir('...');
      this.atribuicao();
      this.exigir('}', 'tag');
      return;
    }
    this.nomeDeTag();
    if (!this.eh('=')) return;
    this.avancar('tag');
    if (this.tipo === 'string') this.avancar('tag');
    else if (this.eh('{')) this.trocaJsx('tag');
    else this.elemento('tag');
  }

  // `{x && <A/>}` como filho ou atributo não pesa na cognitiva.
  trocaJsx(modo) {
    this.avancar();
    if (this.aceitar('...')) this.atribuicao();
    else if (!this.eh('}')) this.isentarCurto(this.expressao());
    this.exigir('}', modo);
  }

  filhos(nome, depois) {
    this.exigir('>', 'texto');
    for (;;) {
      if (this.tipo === 'jsx') this.avancar('texto');
      else if (this.eh('{')) this.trocaJsx('texto');
      else if (!this.eh('<')) this.falhar();
      else if (this.espiar(() => { this.avancar('tag'); return this.eh('/'); })) break;
      else this.elemento('texto');
    }
    this.avancar('tag');
    this.exigir('/', 'tag');
    if ((this.eh('>') ? '' : this.nomeDeTag()) !== nome) this.falhar();
    this.exigir('>', depois);
  }
}
