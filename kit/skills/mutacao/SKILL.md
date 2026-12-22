---
name: mutacao
description: Teste de mutação no fim de uma frente, antes do PR, só nas linhas alteradas no branch. Use quando a implementação e os testes estão prontos e falta provar que os testes pegam erro de verdade; não use no meio da frente nem sobre o código inteiro.
---

# Mutação

Mutação altera o código de propósito (troca `>` por `>=`, remove uma chamada) e roda os testes. Teste que continua verde com o código alterado não prova aquela linha: o mutante **sobrevive**.

## Quando

Fim da frente, antes do PR. Nunca no meio do trabalho.

## O que mutar

Só as linhas alteradas no branch, com tudo commitado. Este comando lista as faixas do `git diff -U0`, sem testes nem docs, e já monta o argumento do StrykerJS (`--mutate "arq:ini-fim"`):

```bash
node "${CLAUDE_PLUGIN_ROOT}/skills/mutacao/scripts/linhas.mjs" [base]
```

Sem `base`, vale o ponto em que o branch saiu da principal. Se a lista for grande, comece pelos arquivos com regra de negócio e diga o que ficou de fora.

Para mutmut, Stryker.NET e PIT, rode nos arquivos alterados e descarte os sobreviventes fora das linhas do `git diff -U0`.

## Ferramenta por stack

| Stack | Ferramenta |
|---|---|
| JS/TS | StrykerJS, rodado por `npx` (não vira dependência do projeto) |
| Python | mutmut |
| .NET | Stryker.NET |
| JVM | PIT |
| Outras | Não há ferramenta conhecida: diga isso ao usuário e peça a escolha; não invente uma |

Config temporária fora do repo; nada de config ou dependência nova commitada.

## Cada sobrevivente

Todo sobrevivente em linha alterada tem um destino:

1. **Morto com teste**: escreva o teste que falha com o mutante e passa com o código real.
2. **Justificado no PR**: uma linha dizendo por que o mutante é equivalente ou irrelevante (por exemplo, não muda o comportamento observável).

Sobrevivente sem destino bloqueia o PR.

## Sem nota percentual

Não existe nota mínima de mutação. O critério é cada sobrevivente nas linhas alteradas ter destino, não um número.
