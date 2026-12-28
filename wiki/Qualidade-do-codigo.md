# Qualidade do código

[English](Code-quality)

Desde a v0.9.0, o hadouken ajuda o Claude a programar melhor e mostra a você por que ele fez de um jeito e não de outro. São três partes, ligadas por padrão, e cada uma pode ser desligada. As práticas e a catraca também se desligam só num projeto.

## Práticas herdadas

Toda conversa começa com um índice curto de práticas de engenharia: escopo, teste, repetição, desenho, falha, segurança e relato. Os agentes que mexem em código, ou o revisam, recebem uma versão ainda menor. Você não precisa chamar nada.

O índice tem cerca de 2.000 caracteres na conversa e 600 em cada agente. Agentes de busca e de pesquisa não o recebem, para não gastar tokens.

**A linha "Pronto" (v0.9.4)** diz que, se você deu uma fonte a seguir (desenho, planilha, tela), pronto é bater com ela, e que cada agente recebe essa comparação. Ela foi medida num projeto de teste: 4 áreas divergentes do desenho, uma conferência que só via o formato e um agente por área, com o Sonnet conduzindo. Sem a linha, 1 das 4 áreas ficou certa em todas as 4 rodadas. Com ela, as 4 ficaram certas nas 4 rodadas, com cerca do dobro do custo, porque o trabalho que faltava passou a ser feito. O Opus já acertava sem a linha. Um ajuste pontual continuou pontual em 6 de 6 rodadas. É um cenário só e poucas rodadas: reduz o erro, não o elimina.

O detalhe fica na skill `hadouken:praticas`, que o Claude só abre quando a decisão pede. São cinco temas: testes, código, desenho, entrega e agentes de IA. Cada prática traz o motivo, quando não usar e a fonte, com a página ou o capítulo. Quando dois autores discordam, o catálogo diz qual vale em cada caso.

O seu pedido e o seu CLAUDE.md valem mais que o catálogo.

**O que ele muda, medido na 0.9.2:** em seis tarefas pequenas de JavaScript, três vezes com o índice e três sem, o Claude passou a entregar testes onde antes quase não entregava (6 de 6 contra 1 de 6, nas duas tarefas de código sem teste). Nas outras medidas (pedido atendido, escopo, regra repetida, falha de rede, texto hostil) não houve diferença: os dois lados acertaram. Cada tarefa custou 19% a mais. Tarefa grande, desenho e cards não foram medidos.

### Os cards

Quando uma prática muda o trabalho, ou há uma decisão de desenho, o Claude fecha a entrega com um card:

```
Prática: teste de caracterização (Feathers, Código Legado, cap. 13)
O que foi feito: 4 testes fixam o cálculo atual antes da mudança.
Como: entradas reais do arquivo de exemplo, saída copiada do código.
Por quê: sem eles, a mudança poderia alterar um valor sem ninguém ver.
```

São no máximo dois por entrega. Se um agente fez o trabalho, o card diz qual. Com o [Hadouken Ensina](Hadouken-Ensina) aberto, a explicação vai para o painel, no lugar do card.

## A catraca

Depois de um commit, o hadouken mede o que mudou e **avisa só você** se o código piorou. Ele mede com um medidor próprio, na sua máquina, sem instalar nada e sem gastar tokens. Mede JavaScript e TypeScript, com JSX e TSX.

| O que mede | Limite |
|---|---|
| Complexidade da função (caminhos possíveis) | 20 |
| Esforço para ler a função | 20 |
| Linhas da função | 80 |
| Parâmetros | 5 |
| Aninhamento | 4 |
| Linhas do arquivo (menos arquivo só de textos ou dados) | 400 |
| Linhas repetidas no projeto | mais de 10 novas |
| Dependência em ciclo entre pastas | qualquer uma nova |
| Teste desligado ou sem verificação | qualquer um novo |

Os números são escolha do hadouken; nenhum livro dá um número para barrar. O que já estava ruim não gera aviso: só o que piorou. O aviso traz o nome do conserto e, se você tiver a skill que ajuda (as do Matt Pocock, por exemplo), o comando dela.

Num projeto muito grande (mais de 1.500 arquivos de código ou 8 MB), a sessão procura repetição e ciclo só entre os arquivos que mudaram.

Na sessão, nada é barrado. O hadouken também avisa quando a mudança passa de 1.000 linhas novas de código, porque revisar tudo de uma vez deixa erro passar.

### Barrar no PR

Para o GitHub recusar o PR que piora o código, digite `/hadouken:catraca-ci`. O comando grava três arquivos no projeto e não faz commit:

| Arquivo | Para que serve |
|---|---|
| `.catraca/medir.mjs` | O medidor, num arquivo só. Quem não tem o hadouken também roda. |
| `.catraca/base.json` | A medida de hoje, os limites e a tolerância. |
| `.github/workflows/catraca.yml` | A checagem do PR. Só lê o código e não instala pacotes. |

Faça o commit e, para a checagem ser obrigatória, marque `catraca` nas regras da branch no GitHub.

- **O que deixa vermelho:** só o que este PR piorou. A conta é do projeto inteiro, então melhorar um arquivo compensa piorar outro. Se a branch de destino já estava pior que a base, o PR diz isso e não paga por ela.
- **Arquivo fora da medida:** código gerado, minificado ou que o medidor não entende não conta. O PR lista os que ficaram de fora.
- **Aceitar uma piora:** `node .catraca/medir.mjs --gravar`. Se for o Claude a rodar, o Claude Code pede o seu clique antes. O PR lista a piora aceita, para quem revisa ver.
- **Mudar os limites:** edite `limiares` e `tolerancia` em `.catraca/base.json`. O PR mostra que os limites mudaram.
- **Atualizar o medidor:** digite o comando de novo. A base e o workflow que você editou ficam como estão.
- **Tirar:** apague os três arquivos.

## Agentes no modelo mais novo

Pedir um agente como `opus` ou `sonnet` não garante a versão mais nova: numa conversa em versão antiga, por exemplo, o agente da mesma família a acompanha ([Anthropic](https://code.claude.com/docs/en/model-config)). O hadouken confere em que versão cada agente rodou. Se não foi a mais nova que ele conhece, avisa você, com a causa e o conserto quando consegue achá-los.

Ele não barra o agente nem troca o modelo por conta própria. O `/hadouken:saude` mostra a versão usada em cada família, na linha `Agentes`.

## Escolher o que vale

| Quero | Digite |
|---|---|
| Desligar a catraca só neste projeto | `/hadouken:config projeto catraca desliga` |
| Desligar as práticas só neste projeto | `/hadouken:config projeto praticas desliga` |
| Desligar as práticas em tudo | `/hadouken:config qualidade.praticas desliga` |
| Ficar sem os cards | `/hadouken:config qualidade.cards desliga` |
| Cards de uma linha | `/hadouken:config qualidade.cardsCurtos liga` |
| Desligar a catraca em tudo | `/hadouken:config qualidade.catraca desliga` |
| Manter uma versão antiga de propósito | `/hadouken:config modelos manter opus` |
| Desligar o aviso de modelo antigo | `/hadouken:config qualidade.modelos desliga` |

O que vale para tudo também está na aba Qualidade do painel e da janela do VS Code. O que é de um projeto só, e o `modelos manter`, se digita.

## Fontes

- **Livros:** Código Limpo, O Codificador Limpo, Arquitetura Limpa e Desenvolvimento Ágil Limpo (Robert C. Martin); O Programador Pragmático (Hunt e Thomas); Refatoração e Padrões de Arquitetura de Aplicações Corporativas (Martin Fowler); Domain-Driven Design (Eric Evans); Trabalho Eficaz com Código Legado (Michael Feathers); Fundamentos da Arquitetura de Software (Richards e Ford); Software Engineering at Google; os de Mauricio Aniche; e Desbravando SOLID (Alexandre Aquiles).
- **Material público dos autores:** Kent Beck, Vaughn Vernon, John Ousterhout, Birgitta Böckeler, Matt Pocock, Fabio Akita, Simon Willison, Andrej Karpathy, Chip Huyen, Lilian Weng, Hamel Husain, Shreya Shankar, Mitchell Hashimoto, Dave Farley, Michael Nygard, e os relatórios do DORA.
- **Documentação:** Anthropic, OpenAI e OWASP.

O catálogo é uma síntese em palavras próprias. Nenhum livro vai junto com o plugin.
