# Agentes sempre no modelo mais novo da família — desenho

Data: 22/12/2026. Estado: rascunho para aprovação. Sai na 0.9.0.

## Intenção

Todo agente lançado roda no modelo mais novo da família pedida. Quando algo
impede, a pessoa fica sabendo o que é e como resolver, sem ter de procurar.

## O que acontece hoje

Os agentes do Hadouken pedem a família (`haiku`, `sonnet`, `opus`,
`fable`), sem versão. Isso ajuda, mas não garante o modelo mais novo.
Segundo a documentação oficial
([modelos](https://code.claude.com/docs/en/model-config),
[subagentes](https://code.claude.com/docs/en/sub-agents)), lida em 22/12/2026:

- Se a conversa está na mesma família, o agente roda na versão da conversa.
  Conversa num Opus antigo leva o agente para o Opus antigo.
- O apelido depende da versão instalada do Claude Code. Opus 5.6 e Sonnet
  5.6 pedem a 2.1.354 ou mais nova.
- `ANTHROPIC_DEFAULT_<FAMÍLIA>_MODEL` pode prender a família a uma versão,
  e `availableModels` pode proibir a mais nova.
- Fora da API da Anthropic, o apelido pode demorar a acompanhar. Hoje o
  `haiku` é 5.5 na API e 4.5 nos outros provedores.
- O despacho só aceita apelido no parâmetro `model`, não versão completa.

## Objetivos

1. **Teste:** nenhum agente do plugin tem versão no `model`, só a família.
2. **Conferência do modelo real.** O `PostToolUse` do Agent traz
   `tool_response.resolvedModel`. O gancho guarda família, versão e
   provedor nos dados locais. Não chama modelo e não gasta tokens.
3. **Saber qual é a mais nova,** sem rede: a maior versão entre a tabela que
   vem com o plugin e a maior já vista nesta máquina com o mesmo provedor.
4. **Aviso só ao usuário,** uma vez por causa e por versão, com a causa e o
   conserto:
   - Claude Code desatualizado: atualizar;
   - conversa em versão antiga da mesma família: trocar com `/model`;
   - variável ou lista que prende a versão: o nome dela e onde está.
   - Causa não identificada: o aviso diz que não sabe.
5. **`/hadouken:saude`** mostra, por família, a versão usada e a mais nova
   conhecida.
6. **Escolha da pessoa:** quem fixou uma versão de propósito marca "manter"
   em `/hadouken:config`, e o aviso para.

## Não objetivos

- Trocar o modelo da conversa, atualizar o Claude Code ou mexer em variável
  sozinho.
- Barrar o despacho: o agente roda, e o aviso vem depois.
- Escrever versão completa nos agentes: ela envelhece a cada lançamento.
- Trocar de família. Continua valendo o modelo certo para cada tarefa; esta
  parte só cuida da versão.

## A conferir na construção

- Se `resolvedModel` vem também nos agentes em segundo plano e nos retomados.
  A documentação diz que sim para os primeiros.
- Se `ANTHROPIC_DEFAULT_*` vence a regra da mesma família: não está claro na
  documentação.
