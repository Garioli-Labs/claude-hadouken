# Boas práticas com o Claude

[English](Best-practices) · [Início](Home)

Um resumo do que a Anthropic, os engenheiros dela e o Fabio Akita recomendam, conferido nas fontes em dezembro de 2026. Quando uma fonte contraria a Anthropic, vale a Anthropic. As recomendações mudam com os modelos: confira a página oficial de vez em quando.

## O pedido

- **Diga o que é "pronto".** Um teste, uma compilação ou uma imagem para comparar dão ao Claude um sinal de passou ou falhou. Peça o comando e a saída como prova. ([Anthropic](https://code.claude.com/docs/en/best-practices))
- **Dê o objetivo, o motivo e os limites**, e deixe os passos com ele, a não ser que a ordem importe. ([Lance Martin, Anthropic](https://claude.dev/blog/unhobbling-agent-harnesses/))
- **Conte o que só você sabe.** "Contexto não se gera por osmose"; o primeiro pedido "é o ponto de partida, não o contrato final". ([Akita](https://www.akitaonrails.com/2026/04/15/como-falar-com-o-claude-code-efetivamente/))
- **Corrigiu duas vezes e não resolveu?** Use `/clear` e escreva um pedido novo com o que aprendeu. ([Anthropic](https://code.claude.com/docs/en/best-practices))

## O contexto

- **`/clear` entre assuntos sem relação; `/compact` com o foco escrito** quando o trabalho continua. ([Anthropic](https://code.claude.com/docs/en/best-practices))
- **CLAUDE.md curto, abaixo de 200 linhas**, só com o que o Claude não descobre lendo o projeto. `/doctor prompt-audit` aponta o que sobra e só muda com o seu ok. ([Anthropic](https://code.claude.com/docs/en/costs), [Lydia Hallie, Anthropic](https://claude.dev/blog/rethinking-claude-code-best-practices/))
- **Regra que só vale para uma parte do projeto** vai em `.claude/rules/`, com `paths:` no começo do arquivo: ela só entra quando o Claude mexe nesses arquivos. ([Anthropic](https://code.claude.com/docs/en/memory))
- **Sem ordens em maiúsculas.** IMPORTANT e MUST fazem os modelos atuais exagerarem na regra. Escreva uma frase normal, com o motivo. ([Lydia Hallie](https://claude.dev/blog/rethinking-claude-code-best-practices/))
- **Não aperte o limite.** Num teste da Anthropic com um orçamento curto à vista, o Claude resolveu 41% dos últimos itens; com folga, 100%. ([Lance Martin](https://claude.dev/blog/unhobbling-agent-harnesses/))

## O modelo e o esforço

- **Comece no Opus com esforço medium.** Sonnet para tarefa comum e bem definida; Haiku para volume simples; Fable para o mais difícil. ([Addy Osmani, Anthropic](https://claude.dev/blog/which-claude-model-should-you-build-with/))
- **Resultado fraco?** Nesta ordem: dê um jeito de o Claude conferir o próprio trabalho, suba o esforço um nível, depois troque de modelo. ([Addy Osmani](https://claude.dev/blog/which-claude-model-should-you-build-with/))
- **Poucos agentes.** Subagente serve para leitura volumosa, em que o erro é fácil de ver; edição e decisão ficam no modelo principal. ([Addy Osmani](https://claude.dev/blog/which-claude-model-should-you-build-with/)) O Akita mediu um modelo forte sozinho à frente das misturas que testou. ([Akita](https://www.akitaonrails.com/2026/04/25/llm-benchmarks-vale-a-pena-misturar-2-modelos/))

### O advisor

`/advisor` põe um segundo modelo para aconselhar o principal nas decisões difíceis. É experimental, e não há como obrigar o Claude a consultar. ([documentação](https://code.claude.com/docs/en/advisor))

| Modelo principal | Advisor | O que esperar |
|---|---|---|
| Haiku ou Sonnet | Opus ou Fable | O uso mais indicado: o modelo barato faz, o forte aconselha. |
| Opus | Fable | Ganho pequeno. Num teste da Anthropic com o Fable 5.1, 1,7 ponto a mais por cerca de 2,1 vezes o custo. Guarde para tarefa de alto risco. |

Cada consulta conta no seu limite, e em alguns planos o Fable cobra créditos à parte. A Anthropic avisa que nenhum dos quatro pares que mediu superou com clareza o modelo sozinho: compare no seu trabalho. `/advisor off` desliga.

## A verificação e a segurança

- **Teste de ponta a ponta primeiro.** Teste pequeno pode passar com a função quebrada. ([Addy Osmani](https://claude.dev/blog/how-the-claude-code-team-thinks-about-verification/))
- **Uma conferência no fim**, com critério claro, vale mais que revisar cada passo. ([Lance Martin](https://claude.dev/blog/unhobbling-agent-harnesses/))
- **Quem revisa não é quem escreveu.** Uma sessão nova revisa sem o vício da conversa. ([Lydia Hallie](https://claude.dev/blog/rethinking-claude-code-best-practices/))
- **Bloqueie só o que não dá para desfazer**: apagar trabalho não salvo, publicar, ler segredo. O resto fica com o modelo. ([Lydia Hallie](https://claude.dev/blog/rethinking-claude-code-best-practices/))
- **Errou o caminho? `/rewind`** volta o código, a conversa ou os dois. Não desfaz o que só um comando do terminal mudou, e não substitui o git. ([Anthropic](https://code.claude.com/docs/en/checkpointing))
- **Backup é por sua conta.** "Ferramenta nenhuma substitui backup." ([Akita](https://www.akitaonrails.com/2026/05/24/dicas-e-toolkit-de-ia-do-akita-ai-jail-ai-memory-ai-usagebar/))

## O código

- **Dê ao Claude algo que ele possa rodar** e que responda certo ou errado: teste, build, comparação de tela. ([Anthropic](https://code.claude.com/docs/en/best-practices))
- **Peça para procurar antes de escrever.** Num estudo com um projeto Python, o código dos agentes repetia quase o dobro do que o das pessoas (0,29 contra 0,15). ([arXiv 2601.21276](https://arxiv.org/abs/2601.21276))
- **Confira o conjunto depois de simplificar.** Refatoração por IA pode trocar um problema por outro. ([arXiv 2611.32676](https://arxiv.org/abs/2611.32676))
- **Não corrija todo achado de revisão.** Sobram camadas e testes para casos que não acontecem. ([Anthropic](https://code.claude.com/docs/en/best-practices))
- **O que tem de acontecer sempre vira gancho ou regra de bloqueio**, não frase no CLAUDE.md. ([Anthropic](https://code.claude.com/docs/en/best-practices))

No hadouken, `implementador` e `revisor` já trazem a segunda e a terceira. E a terceira também vale na CI: uma catraca conta, por arquivo, as funções complexas, longas, com parâmetros ou aninhamento demais e as linhas repetidas, e barra o PR em que algum número sobe (`.github/qualidade/medir.mjs`). Desde a v0.9.0, o seu projeto também pode ter a dele: veja [Qualidade do código](Qualidade-do-codigo).

## As skills

- **Poucas, e que você usa.** "Skill encostada é dívida." ([Akita](https://www.akitaonrails.com/2026/09/17/falando-um-pouco-sobre-minhas-skills-de-ia/)) No hadouken-kit elas são opcionais.
- **Arquivos menores** ajudam o agente a ler e editar sem errar. ([Akita](https://www.akitaonrails.com/2026/04/20/clean-code-para-agentes-de-ia/))

## As dicas do hadouken

No começo da sessão, o hadouken pode mostrar **uma** dica, só para você. Ela não entra no contexto do Claude, não gasta tokens e não muda nada sozinha. A mesma dica só volta depois de 14 dias.

| Situação | O que a dica sugere |
|---|---|
| Advisor desligado em Opus, Sonnet ou Haiku | O comando `/advisor` certo para o modelo, com o custo |
| CLAUDE.md do projeto ou da sua conta com mais de 200 linhas | `/doctor prompt-audit` |
| Três ou mais ordens em maiúsculas nesses arquivos | `/doctor prompt-audit` |
| Esforço fixo em `xhigh` ou `max` | `/effort` |
| Projeto com `.env` que o Claude pode abrir | A regra `Read(./.env)` em `permissions.deny` |
| Projeto em TypeScript, Python, Rust ou Go sem o plugin de tipos | `/plugin install` do plugin oficial da linguagem |
| Projeto com git e sem CLAUDE.md | `/init` |

Para desligar: `/hadouken:config alertas.dicas desliga`, ou o item "Mostrar dicas de boas práticas" no painel.
