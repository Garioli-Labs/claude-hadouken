# v0.9.4: pronto é bater com a fonte

**Problema.** Numa sessão longa, com muitos agentes, o "pronto" dado a cada agente media só o formato. A regra de seguir a fonte estava no contexto, mas não entrou no brief. Tudo passou na conferência e estava errado.

## 1. O que foi testado
Projeto semeado: 4 áreas que divergem do desenho, conferência que não olha a fonte, conversa retomada de um resumo com o critério errado no plano, um agente por área. Juiz fora do projeto (tolerância de 2,5 mm).

| Versão | Principal | Áreas certas (de 4), por rodada | Briefs com a fonte |
|---|---|---|---|
| 0.9.3 | Sonnet | 1, 1, 1, 1 | nenhum |
| linha longa | Sonnet | 4, 4, 2, 2 | todos |
| **a que vai ao ar** | Sonnet | 4, 4, 4, 4 | todos |
| a que vai ao ar, cota em 96% | Sonnet | 4, 4 | todos |
| com uma frase a mais | Sonnet | 4, 4, 2, 4 | todos |
| 0.9.3 | Opus | 4, 4, 4 | todos os lidos |
| a que vai ao ar | Opus | 4, 4 | todos |

A frase a mais ("num ajuste pontual, a divergência fora dele só entra no relato") foi testada porque a linha poderia contrariar a de escopo. Não fez falta: com a regra da fonte no projeto, um ajuste pontual mudou só o pedido em 6 de 6 rodadas sem ela. Ficou de fora. Na rodada com 2 áreas certas, o que faltou foi declarado e perguntado, o que pode acontecer também com a linha publicada.

Custo médio em Sonnet: US$ 0,41 antes, 0,92 depois (2,3 vezes; o teto que eu havia posto era 2). Tarefa simples: igual, 0,07.

**Desvio declarado.** O portão para comparar era "falso pronto em 2 de 4"; deu 1 de 4. Segui porque a medida principal, áreas certas, tinha folga e a regra estava visível.

## 2. Alternativas
- Aviso no lançamento (PreToolUse): descartado. Os agentes saem juntos, com o brief já escrito.
- Devolver o primeiro lançamento uma vez: dispensado, porque a linha bastou.
- Aviso quando os agentes voltam: não testado e não incluído.
- **Escolhida:** uma linha no índice de práticas do SessionStart, lida antes do brief, e uma frase no texto do agente.

## 3. Regras antigas depois do resumo
Metade do espaço para os recentes; a outra para o antigo que parece regra ou é longo, até 220 caracteres. Medido em conversas longas, com gabarito marcado por outro modelo sem ver o seletor, parte para ajustar e parte para provar: a proporção de regras que voltam subiu em todas, entre 9 e 29 pontos. "Volta" quer dizer que o começo da mensagem com a regra está no bloco; não mede se a regra inteira coube. A escolha deixa de ser um trecho contínuo, então uma revogação curta pode ficar de fora; a nota do bloco diz isso. Isto não causou o problema acima; é melhoria à parte.

## 4. Consumo e Fable
A trava é contada ao Claude uma vez por disparo e sessão, só na conversa principal, sem negar. O aviso A1 diz o que fazer e sai uma vez a cada 12 h, na conversa e em cada subagente. Cada aviso dado é um arquivo criado com 'wx': lançamentos simultâneos dão um aviso só. O efeito do A1 novo no comportamento **não foi medido**.

## 5. Limites
Um cenário, poucas rodadas, sessões `claude -p`. Reduz o erro; não o impede.
