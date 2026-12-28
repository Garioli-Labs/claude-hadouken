# Hadouken Ensina

[English](Hadouken-Ensina-en)

Um painel no VS Code, ao lado do código, que explica o porquê de cada mudança enquanto o Claude trabalha: a prática usada, por que ela serve ali, o trecho antes e depois e o livro ou autor de onde ela vem.

![O painel Hadouken Ensina: o nome da prática, o porquê naquele código, o trecho antes e depois, a fonte e as lições anteriores](https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/docs/imagens/ensina.png)

## Abrir

Rode o comando **Hadouken Ensina** na paleta de comandos (`Ctrl+Shift+P`, ou `Cmd+Shift+P` no Mac), ou clique em **Abrir o Hadouken Ensina** na [janela do hadouken](Painel-e-janela-do-VS-Code#a-janela-do-hadouken). Ele nunca abre sozinho nem tira o cursor de onde você está escrevendo. Se estava aberto quando o VS Code fechou, volta aberto.

O Claude fica sabendo do painel no seu próximo pedido. As lições começam dali em diante.

## O que cada lição mostra

- **A prática**, pelo nome, e **por que ela serve naquele código**, em até duas frases.
- **Antes e depois**, tirados da edição que o Claude fez, não do que ele disse ter feito.
- **Quando não vale**: toda prática tem um limite.
- **A fonte**, com autor e página, do mesmo catálogo das [boas práticas](Boas-praticas).

**Ver no código** abre o arquivo com o trecho selecionado, e a bola de energia do hadouken marca a linha na margem do editor. **Já sei essa** esconde a prática dali em diante; dá para desfazer na hora ou rever todas depois.

São no máximo três lições por resposta. Mudança que não ensina nada não vira lição.

## Quanto custa

Fechado, nada. Aberto, o Claude recebe um aviso de cerca de 3 mil caracteres uma vez por conversa (e de novo depois de um resumo automático) e escreve uma linha curta por lição, no lugar do card do fim da entrega. O painel em si só lê arquivos desta máquina: não chama modelo nem usa a rede.

Essa linha aparece também na conversa, assim:

```text
Ensina: guarda | src/pagamento.js:15 | Os casos que valem zero saem logo, e o preço fica à vista.
```

## Limites

- Só aparecem mudanças feitas pelas ferramentas de edição do Claude. Arquivo mudado por um comando no terminal rende a lição, mas sem o antes e depois.
- Quem decide o que ensinar é o Claude: ele pode deixar passar uma prática.
- Vale para conversas abertas numa pasta deste VS Code. Conversas do Agent SDK, sem ninguém olhando, ficam de fora.
- **Ver no código** não abre arquivo de pasta de rede (`\\servidor\pasta`), por segurança. A lição aparece igual.
- Na [conta desta janela](Painel-e-janela-do-VS-Code#conta-desta-janela), o painel mostra as conversas dessa conta.
- O idioma segue o da [barra](Barra-de-status#idioma); o porquê sai no idioma em que o Claude está escrevendo.
