# v0.8.3: código melhor, com medida

## Pedido

Melhorar o Hadouken em rodadas, com as boas práticas da Anthropic e da literatura de
programação, para garantir código bom, limpo, organizado e rápido.

## Ponto de partida (medido em 20/12/2026, sobre a 0.8.2)

| Medida | Valor |
|---|---|
| Ciclos de importação | 0 |
| Exportações sem uso | 0 |
| Linhas duplicadas | 1,09% |
| Funções com complexidade ciclomática acima de 20 | 71 |
| Funções com complexidade cognitiva acima de 20 | 70 |
| Funções com mais de 5 parâmetros | 19 |
| Blocos com mais de 4 níveis | 27 |
| Funções Python próprias acima de 20 | 19 de 177 |

Fora da medida: graphify e `vendor/` (de terceiros) e `hooks/painel.tsx`.

## Critérios

1. **Primeiro o que está errado, depois o que está feio.** Defeito real entra antes de estrutura.
2. **Ordem por complexidade × frequência de mudança** (Tornhill, *Your Code as a Crime Scene*).
   Código complexo que ninguém mexe fica como está.
3. **Módulo fundo, interface pequena** (Ousterhout, *A Philosophy of Software Design*). Não dividir
   função só para baixar um número.
4. **Nome, função com um assunto, sem repetição** (Martin, *Código Limpo*) e **dependência para
   dentro** (Martin, *Arquitetura Limpa*).
5. **Comportamento preso por teste antes de mexer** (Feathers, *Trabalho Eficaz com Código Legado*),
   em passos pequenos (Fowler, *Refatoração*). Na guarda, teste provado por mutação.
6. **Desempenho medido**, antes e depois, nos hooks.
7. **Reaproveitar antes de escrever.** Nos 617 PRs do crewAI, os de agentes tiveram quase o dobro
   da redundância dos de pessoas (0,29 contra 0,15; um projeto só, em Python; arXiv 2601.21276).
8. **Conferir todas as medidas, não só a que se quis baixar**: refatoração por IA pode trocar um
   problema por outro (arXiv 2611.32676).
9. **Não corrigir todo achado**: "If you fix every finding, you end up with extra abstraction
   layers" (Anthropic, https://code.claude.com/docs/en/best-practices).

## Restrições

- Extração no mesmo arquivo nos hooks: módulo novo é uma leitura a mais em cada prompt.
- Mesma saída, mesma ordem de efeitos, mesma falha aberta em cada etapa.
- `kit/hooks/dependencias.js` continua cópia de `src/instalar/dedup.js` (o kit não tem `src/`).
- Os leitores de `otlp.js` não mudam: máquina de estados tem número alto por natureza.

## Rodadas

1. Perda de registro na trava do aviso de config afrouxada; parâmetros e variáveis mortos.
2. Pontos quentes: `session-start.js`, `guarda-despacho.js`, `prompt-submit.js` e
   `guarda/caminho.js`, este só se a mutação mostrar que os testes o seguram.
3. O que a segunda medição apontar.

## Resultado

| Medida | Antes | Depois |
|---|---|---|
| Linhas duplicadas em `src/` (mesmo medidor nos dois) | 1,16% | 0,77% |
| Complexidade ciclomática acima de 20 | 71 | 68 |
| Complexidade cognitiva acima de 20 | 70 | 67 |
| Mais de 5 parâmetros | 19 | 18 |
| Mais de 4 níveis | 27 | 26 |
| Funções com mais de 80 linhas | 7 | 5 |
| Variáveis sem uso e atribuições inúteis | 9 | 0 |

- Defeitos corrigidos: a perda de registro na trava e o segundo terminal do botão atualizar.
- Os hooks reescritos dão a mesma saída e gravam os mesmos arquivos em 400 cenários sorteados.
- **A velocidade dos hooks não mudou.** A primeira medição deu 15% a favor do código novo, mas era
  efeito da pasta: trocando o código entre as pastas, os dois empatam.
- A mutação achou sete buracos reais nos testes de `soAcrescentaGanchos`; agora há testes
  diretos. A única que ainda passa neles e no teste antigo é equivalente (o `catch` já nega).
- Ficou como está: leitores de texto e de formato (`otlp.js`, `trecho.js`, `transcripts.js`,
  `simular`), complexos por natureza.

## Quando parar

Quando uma rodada não tiver candidato que seja ponto quente, tenha teste provado e melhore uma
medida sem piorar outra nem o tempo dos hooks. No máximo três rodadas.
