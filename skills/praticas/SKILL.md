---
name: praticas
description: Práticas de engenharia de grandes autores, com motivo, exceção e página da fonte, por tema (testes, código, desenho, entrega, agentes de IA), e o formato do card didático. Use ao decidir como testar, dividir, desenhar, entregar ou delegar, e antes de escrever um card.
---

# Práticas de engenharia

O pedido do usuário e o CLAUDE.md prevalecem sobre este catálogo. Abra só o tema da decisão que está na mesa.

| Tema | Abra quando |
|---|---|
| [testes.md](testes.md) | escrever ou mudar teste, corrigir bug, mexer em código sem teste, usar mock |
| [codigo.md](codigo.md) | nomear, dividir função, tratar erro, comentar, tirar repetição, refatorar |
| [desenho.md](desenho.md) | separar módulos, escolher padrão, modelar domínio, decidir algo caro de desfazer, desempenho |
| [entrega.md](entrega.md) | commit, revisão, CI, versão, migração, chamada externa, incidente |
| [agentes.md](agentes.md) | escrever pedido, brief, CLAUDE.md ou skill, delegar, conferir agente, segurança com IA |

Quando houver uma skill instalada que cubra o passo a passo, use-a: `mattpocock-skills:tdd` (teste primeiro), `mattpocock-skills:codebase-design` (desenho de módulo), `mattpocock-skills:diagnosing-bugs` (bug difícil), `mattpocock-skills:grilling` (pôr um plano à prova), `hadouken-kit:mutacao` (provar que os testes pegam erro).

## Card

Sai no fim da entrega quando uma prática mudou o que foi feito ou houve decisão de desenho. Nos outros casos, não sai. No máximo dois.

```
Prática: teste de caracterização (Feathers, Código Legado, cap. 13)
O que foi feito: 4 testes fixam o cálculo atual antes da mudança.
Como: entradas reais do arquivo de exemplo, saída copiada do código.
Por quê: sem eles, a mudança poderia alterar um valor sem ninguém ver.
```

- Escreva para quem está aprendendo: frases curtas, com o caso concreto desta entrega.
- "O que foi feito" só traz o que uma ferramenta mostrou nesta sessão.
- Autor, obra e página saem do tema aberto, não da memória.
- Trabalho de um agente diz qual agente o fez.
- Se o ambiente pedir card curto, fica só a linha da prática e o que mudou.
