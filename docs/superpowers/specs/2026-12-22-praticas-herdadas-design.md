# Práticas herdadas e cards — desenho

Data: 22/12/2026. Estado: rascunho, à espera da conferência das fontes.
Par da [catraca por projeto](2026-12-21-catraca-por-projeto-design.md); os
dois saem na 0.9.0.

## Intenção

Quem usa o Hadouken programa com as boas práticas dos grandes autores sem
precisar pedir, e aprende essas práticas enquanto trabalha. A conversa
principal e todo agente que altera código herdam o mesmo estudo. Quando
uma prática é aplicada, a pessoa vê o que foi feito, como e por quê, com o
autor e o capítulo. Tudo isso com o mínimo de tokens.

## As três camadas

| Camada | O que é | Quando gasta tokens |
|---|---|---|
| 1. Índice | texto factual curto, sempre presente | uma escrita no cache por sessão, depois leitura de cache |
| 2. Catálogo | skill `hadouken:praticas`, um arquivo por tema | só quando o tema é aberto |
| 3. Catraca | medida por script | nunca |

## Objetivos

1. **Índice da conversa principal.**
   - Entra por uma entrada própria de `SessionStart`, com script próprio.
     Na mesma saída do `session-start.js` ele tomaria espaço dos pedidos do
     usuário devolvidos após um resumo, que hoje ocupam o que sobra até
     9.800 caracteres.
   - Roda em `startup`, `resume`, `clear` e `compact`. Em `resume` só entra
     se o texto ainda não estiver na conversa.
   - Teto de 1.800 caracteres, conferido por teste. O texto tem 1.585,
     cerca de 500 tokens (estimativa por caracteres).
   - Texto fixo por versão, sem hora nem contador, para não quebrar o
     cache.
   - Escrito como fato, não como ordem, como pede a
     [documentação dos ganchos](https://code.claude.com/docs/en/hooks).
2. **Índice dos agentes.**
   - Entra por `SubagentStart`, em agentes que alteram ou revisam código.
     Teto de 600 caracteres; o texto tem 510.
   - Fora: `Explore`, `Plan`, `web-fetch`, `hadouken:busca`,
     `hadouken:varredor`, `hadouken:pesquisa` e `hadouken:redator`. Eles não
     escrevem código, e o cache do agente é pago à parte.
   - Agente de nome desconhecido recebe o índice: na dúvida, herda.
3. **Catálogo.**
   - `skills/praticas/SKILL.md`, com um mapa de uma linha por tema, e cinco
     arquivos: testes, código, desenho, entrega e agentes de IA.
   - Cada entrada traz a regra, o motivo, quando não vale, a fonte com
     capítulo e página e, se houver, a divergência entre autores.
   - Cada arquivo tem no máximo 14 mil caracteres, conferido por teste.
4. **Cards.**
   - Um card sai quando uma prática mudou o que foi feito, ou quando houve
     uma decisão de desenho. Sem isso, não sai. No máximo dois por entrega.
   - Formato, no fim da resposta:

     ```
     Prática: teste de caracterização (Feathers, cap. 13)
     O que foi feito: 4 testes fixam o cálculo atual antes da mudança.
     Como: entradas reais do arquivo de exemplo, saída copiada do código.
     Por quê: sem eles, a mudança poderia alterar um valor sem ninguém ver.
     ```
   - Trabalho de agente entra no mesmo card, com o nome do agente.
   - O card só cita o que uma ferramenta mostrou. Fonte e página vêm do
     catálogo, nunca da memória do modelo.
   - Em `/hadouken:config`: `cards` com `completo` (padrão), `curto` (só a
     primeira linha) e `desligado`.
5. **Escolha da pessoa.**
   - `praticas: false` desliga o índice em todos os projetos, e a lista
     `praticasDesligadas` desliga por projeto.
   - O `CLAUDE.md` do projeto e o pedido da pessoa prevalecem, e o índice
     diz isso.
   - Skill de terceiro instalada, como as de Matt Pocock, continua valendo:
     o catálogo a indica pelo nome quando ela cobre o tema.

## Não objetivos

- Ensinar o que o modelo já faz bem sem ajuda: cada linha do índice precisa
  mudar um comportamento.
- Bloquear por prática não seguida. Quem barra é só a catraca, e só na CI.
- Output style próprio: ele não chega aos agentes.
- Reproduzir trechos dos livros.

## Restrições

- Síntese em palavras próprias; citação literal de até 25 palavras, com
  página.
- Nenhuma chamada de modelo ou de rede nos ganchos.
- Nenhum PDF, nota de leitura ou texto-fonte no repositório.
- Falha do gancho é silenciosa e não atrasa a sessão.
- Limite de peso de `test/peso-plugin.test.js` mantido.

## Como saber que funciona

- Teste: o índice sai em cada origem de `SessionStart`, no tamanho certo, e
  não encolhe os pedidos devolvidos após um resumo.
- Teste: cada tipo de agente recebe ou não o índice, conforme o objetivo 2.
- Teste: toda fonte citada no catálogo está na lista de fontes aprovadas.
- Prova de valor, antes do lançamento: as mesmas tarefas curtas com e sem o
  índice, comparando teste entregue, escopo e tokens. Linha que não mudar
  nada sai.

## Como ficou na 0.9.0

- Índice com 1.761 caracteres na conversa (com card completo) e 540 nos
  agentes. Os tetos de 1.800 e 600 são conferidos por teste.
- As opções são `qualidade.praticas`, `qualidade.cards` e
  `qualidade.cardsCurtos`. `/hadouken:config projeto praticas desliga` vale
  para um projeto.
- O efeito do índice na qualidade do trabalho não foi medido.

## Medida do efeito (0.9.2)

Seis tarefas pequenas em JavaScript, três rodadas com o índice e três sem ele
(36 sessões em Opus 5.6, efeito só com vantagem em duas das três rodadas):

- Teste entregue: na mudança de código sem teste, 3 de 3 com o índice e 0 de
  3 sem; na função nova, 3 de 3 e 1 de 3.
- Sem diferença: os 36 trabalhos passaram nos testes ocultos do pedido, com o
  mesmo escopo; regra repetida, falha de rede e texto hostil saíram certos
  dos dois lados.
- Custo: 19% a mais por tarefa, com 33% mais tokens de saída.
- Não medido: desenho, comentário, relato, card e tarefas grandes.
