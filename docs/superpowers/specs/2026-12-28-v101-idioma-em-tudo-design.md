# v1.0.1: inglês em tudo o que a pessoa lê, e instalação da extensão sem briga

## Por quê

Na 1.0.0 a opção de idioma vale só na barra e no Hadouken Ensina. A janela de
configuração, os avisos e as respostas dos comandos seguem em português, e quem
usa o sistema em inglês vê as duas línguas misturadas. Junto vão dois defeitos
vistos ao instalar a 1.0.0.

## Instalação da extensão

1. **Duas instalações ao mesmo tempo.** O início da sessão dispara uma em
   segundo plano; `painel instalar` digitado logo depois disputa o mesmo `.vsix`
   e sai com `escrita`. Passa a haver uma trava (`painel/instalando.lock`, com
   pid). Quem chega depois espera; se a outra instalou a mesma versão, responde
   ok sem repetir. Trava de processo morto, ou velha demais, não segura ninguém.
2. **Pausa de 24 h.** A parte `painel` sai do teto de tempo dos ganchos. O
   limite passa a ser `tentativa.json`: uma por hora, conferida antes de carregar
   o instalador. Sem isso, um PC sem VS Code o carregava em toda sessão.

## Idioma

### Alternativas

- **A. Texto em português no código, dicionário inglês ao lado** (escolhida).
  `` T`hadouken: ${n} agentes` `` procura `hadouken: {0} agentes` no dicionário
  inglês da área. Em português não lê dicionário nenhum. O código continua
  legível, e a mudança em cada arquivo é pequena.
- **B. Chaves e dois arquivos por área**, como `textos-barra.js`. Bom para poucos
  textos; com uns 700, o código vira chave sem sentido e tudo muda de lugar.
- **C. Traduzir na saída**, por comparação. Frase montada com números não se
  reconhece com segurança.

### Regras

- `src/idioma-textos.js` exporta `textos(area)`, que devolve `T`. `T` aceita
  molde (`` T`…${x}` ``) e texto fixo (`T('…')`). Dicionário em
  `src/idioma/en/<area>.json`: `{ "texto {0}": "text {0}" }`. A ordem dos `{n}`
  pode mudar. Chave ausente devolve o português: nunca quebra um gancho.
- Só texto do código entra em `T`; valor lido de arquivo nunca vira chave.
- Idioma: `geral.idioma` do config.json; `sistema` segue `idioma.json`. Lido na
  primeira vez que um texto é pedido e guardado por 2 s, porque a extensão do VS
  Code fica aberta por horas e a pessoa pode trocar o idioma nela. Nada
  guardado: português; o início da sessão e o `cli.js` descobrem e gravam antes
  do primeiro texto, uma vez na vida.
- Traduz-se no uso (função ou getter), nunca na carga: a extensão do VS Code fica
  aberta, e a barra carrega módulos cujos textos não usa.
- Data, hora e decimal seguem o idioma. Antes de mudar um texto, conferir se
  alguém o lê de volta: `QUANDO_COM_HORA` (guarda/mensagens.js) e `tira`
  (painel-grade.ts) leem.
- A janela do terminal (`hooks/painel.tsx`) e as telas do VS Code têm os textos
  delas em objeto `pt`/`en`, e recebem o idioma de quem lê a configuração.

### O que muda de idioma

Janela de configuração (terminal e VS Code), avisos do início de sessão e dos
prompts, mensagens da guarda, saúde, aprendizado e catraca, e respostas de todos
os comandos, inclusive o instalador.

### O que fica em português

- Palavras digitadas nos comandos (`liga`, `padrao`, `agentes`): são contrato.
- Texto que só o Claude lê (práticas, regra do roteamento, skills).
- Nome e descrição dos comandos: o Claude Code não os troca por idioma.
- Eventos e registros em arquivo, e o que sai na CI do repositório da pessoa.

## Como se prova

- Um teste varre `src/` e confere que toda chave de `T` existe no dicionário, que
  não sobra chave sem uso e que os `{n}` dos dois lados são os mesmos.
- Idioma de prova: com `HADOUKEN_IDIOMA=prova`, `T` cerca cada texto com marcas.
  Ganchos e comandos reais rodam assim, e nada do que sai pode estar fora delas.
  Procurar acento não basta: "gravado" não tem.
- A suíte de hoje continua valendo em português, com `HADOUKEN_IDIOMA=pt` num só
  lugar, o apoio dos testes; roda também com o sistema em inglês, após cada área.
- p95 da barra na meta de 250 ms.
