// Os testes conferem os textos em português, também num computador em inglês
// (o da CI). Os processos filhos herdam a variável com o process.env.
process.env.HADOUKEN_IDIOMA ??= 'pt';
