---
name: roteamento
description: Critério para delegar ou fazer direto, escolher o modelo e o effort de um agente e escrever o brief dele. Use quando houver dúvida se vale delegar, ou com que agente e modelo.
---

# Roteamento: modelo, effort e agente

Instrução do usuário (CLAUDE.md do usuário ou do projeto) prevalece sobre esta skill.

## Fazer direto

Fazer direto é o padrão. Um agente começa sem o contexto da conversa e devolve só um resumo: vale quando há ganho claro, como os casos abaixo.

## Lançar agente

- Busca ampla e volumosa que um modelo mais barato lê por menos, quando um erro dele é fácil de notar.
- Trabalhos independentes que correm em paralelo.
- Tarefa longa e bem especificada que um modelo mais barato faz sem errar.
- Revisão que precisa de olhos frescos.

## Paleta

O modelo·effort efetivo de cada agente vem da linha de roteamento do SessionStart e de `/hadouken:config agentes <nome> <modelo>`, que também muda ou desliga um agente (só o usuário grava). O frontmatter do agente e a config são o padrão; o principal sobe ou desce o padrão num despacho com motivo de uma linha.

| Agente | Para quê |
|---|---|
| `hadouken:busca` | Achar arquivo e símbolo, ler e resumir trecho. Só leitura. |
| `hadouken:varredor` | Varredura do repo, inventário, número de fonte primária. Só leitura. |
| `hadouken:pesquisa` | Conferir doc, API ou versão na web, com URL. |
| `hadouken:mecanico` | Edição com instrução exata: renomear, trocar texto, aplicar mudança já escrita. |
| `hadouken:implementador-mecanico` | Fatia mecânica provada por teste existente ou trivial. |
| `hadouken:implementador` | Fatia com spec e plano fechados, teste primeiro. |
| `hadouken:revisor` | Review de fatia pronta contra spec, plano e convenções, com `arquivo:linha`. Só leitura. |
| `hadouken:auditor` | Auditoria adversarial contra código vivo. Só leitura. |
| `hadouken:e2e` | e2e onde o usuário vê e tarefas de operação. |
| `hadouken:redator` | Texto para terceiros, devolvido sem publicar. |

Agente desativado: a guarda nega o despacho e indica o substituto; sem substituto, faça direto.

## Critério de modelo

Em ordem:
1. Acerto domina quando o erro custa caro: produção, dinheiro, autenticação, dado real, ação irreversível.
2. Senão, o modelo que acerta de primeira, pela dificuldade da tarefa. Retrabalho conta no custo; entre dois que acertam, o mais barato.
3. Empate: o mais rápido.

Escada: Haiku → Sonnet → Opus → Fable. Falha ou certeza baixa: suba um degrau. Se falhar de novo, reveja o brief antes de subir outra vez.

## Effort

Decida por despacho pela mesma regra, no parâmetro `effort` do Agent. `max` só com ok do usuário.

## Faixa de consumo

O hadouken mostra a cota e o ritmo só ao usuário, nos avisos e em `/hadouken:consumo` (seção "Limites e ritmo"; o esperado conta só a janela de trabalho, `/hadouken:config janela`). Não mude modelo, effort nem método por causa deles, a não ser que o usuário peça. A exceção é um aviso, uma vez por disparo, no lançamento de um agente quando a cota aperta: o trabalho segue igual, só sem agente dispensável.

## Linha por despacho

Antes de cada despacho, uma linha: `tipo → modelo·effort — motivo`. O motivo só aparece quando o valor difere da paleta.

## Brief

Todo despacho leva: Tarefa / Objetivo / Arquivos / Não mexer / Pronto quando / Relatório.

```text
Tarefa: <nome curto ou card, ou "sem card">
Objetivo: <uma frase>
Arquivos: <caminhos; trechos ou assinaturas que importam>
Não mexer: <lista>
Pronto quando: <teste, comando ou saída esperada>
Relatório: Feito / Evidência / Não feito / Certeza, do tamanho que o resultado pede
```

Se o brief não fecha sem adivinhar, a tarefa fica com você, não com um agente barato.

## Relatório do subagente

Do tamanho que o resultado pede, sem cortar achado: Feito / Evidência (comando literal, saída cortada e `arquivo:linha`; sem despejo de arquivo) / Não feito / Certeza (com o motivo). Antes de dizer "pronto", re-rode uma checagem final de aceite (teste, comando ou leitura do diff).

## Avisos no despacho

O hadouken avisa, e o despacho segue, quando um agente de busca (`Explore`, `hadouken:busca`, `hadouken:varredor`) vai em Opus ou Fable, ou com effort `xhigh` ou `max` (N1), e quando `hadouken:busca`, `hadouken:varredor` ou `hadouken:mecanico` recebe Opus ou Fable (N2). Se a tarefa pede o modelo maior, siga. O usuário pode trocar o aviso por bloqueio (`roteamento.negarN1` e `roteamento.negarN2` em `/hadouken:config`); aí só ele solta, com `/hadouken:liberar` ou `/hadouken:config agentes <nome> <modelo>`.
