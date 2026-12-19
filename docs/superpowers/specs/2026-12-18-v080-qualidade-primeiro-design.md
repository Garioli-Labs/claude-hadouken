# v0.8.0: qualidade primeiro

Pedido do Sr. Garioli em 2026-12-18: rever o Hadouken à luz das diretrizes novas da Anthropic, para que ele ajude e nunca piore a entrega, em desenho (IFC, DWG, EPRJ) e em desenvolvimento.

Base lida: plugin 0.6.0 instalado (`0f60e6d`). Base do código: `origin/worktree-v070-config-central` (`889c5d1`, PR #24 do Fernando, ainda em rascunho). A v0.7.0 dele trata de como configurar; esta, de como o Hadouken se comporta. Só entra na `main` depois dela.

## 1. O que foi medido

Transcripts de `~/.claude/projects` deste PC, 13 sessões:

- 209 compactações automáticas na conversa principal (subagentes fora da conta), em 11 das 13 sessões. Nenhuma sessão passou de ~270 mil tokens de contexto.
- As três sessões com mais citações a arquivos IFC/DWG/EPRJ tiveram 20, 48 e 15 compactações automáticas, com até 10 num dia só.
- O changelog do Claude Code diz que o ajuste automático compacta perto de 400 mil tokens na maioria dos modelos atuais de 1M, e que `/autocompact` grava a janela por modelo.
- O teto vem de `autoCompactWindow: 300000` em `~/.claude/settings.json`. O código do Hadouken 0.6.0 não cita essa chave, e o `settings.json.bak` e o backup que o próprio Hadouken fez em setembro já a traziam. Quem a gravou: não apurado.
- Em 2026-12-18 a chave continua em 300000 neste PC. A liberação que o Sr. Garioli relata não aparece nestes dados (outro PC, outra conta ou registro apagado: a confirmar).

Logo, a trava de contexto não é do Hadouken, mas ele não a mostra e empurra no mesmo sentido.

## 2. Onde o Hadouken 0.6.0 puxa a qualidade para baixo

| Ponto | Onde | Efeito |
|---|---|---|
| Sugere `/compact` com contexto alto e cache caindo ou pausa de 5 min | `src/roteamento/otimizacoes.js`, `fila.js` (O5) | Pede perda de contexto por economia |
| Sugere baixar effort ou trocar para Sonnet quando as edições são pequenas | `src/roteamento/sessao.js` | Edição pequena não é prova de tarefa simples |
| `modo econômico` desce um degrau de modelo pelo ritmo da semana | `skills/roteamento/SKILL.md` | A cota decide a qualidade |
| Linha de consumo em toda sessão e alertas de ritmo no contexto do Claude | `hooks/session-start.js`, `prompt-submit.js` | Orçamento mostrado ao modelo |
| Avisos de RAM repetidos, um deles "sem subagente" | `src/saude/` | Limita o método de trabalho |
| Projeção de 7d (G2) pede aprovação em todo despacho | `src/guarda/`, `hooks/guarda-despacho.js` | Entre 01/12 e 16/12 disparou e se soltou várias vezes no mesmo dia |
| Régua com uma skill por etapa e "acione sozinho" | `kit/hooks/fluxo.js`, `kit/skills/fluxo` | Processo fixo para qualquer tarefa |
| Relatório de subagente limitado a 40 linhas; brief só com caminhos | `skills/roteamento`, `agents/*.md` | Detalhe de desenho se perde na volta |

## 3. O que a documentação da Anthropic diz

- Prompting Claude Fable 5.2: rever instruções fixas de delegar, orçamento de tokens mostrado ao modelo, cautelas acumuladas e regras absolutas; são restos de modelos antigos.
- Prompting Claude Opus 5.5: effort é o controle principal, começando em `medium`; em desenho técnico, imagem em alta resolução, ferramentas de recorte e medida e effort maior melhoram a leitura.
- Skill authoring best practices: "Claude is already very smart"; só o que ele não sabe; avaliar com e sem a skill antes de escrever mais.

Conferido de novo em 2026-12-18, para as fatias 3 a 5:

- Prompting Claude Fable 5.2, "Review prompts and harnesses designed for earlier models": o tamanho do orçamento de tokens mostrado muda quanto o modelo gasta; nos testes de código em `high` e `xhigh`, tirar um orçamento grande baixou o custo com desempenho equivalente. O conselho é testar sem ele. Não prova que a nossa linha de cota piorava a entrega: isso fica para a fatia 6.
- O mesmo guia: instruções permanentes de delegar, cautelas acumuladas e regras absolutas ("never") devem sair ou ganhar escopo e motivo.
- Hooks reference (Claude Code), "Add context for Claude": o `additionalContext` deve trazer fatos, não ordens, e fica gravado na conversa, então valores que mudam envelhecem quando ela é retomada. `systemMessage` é o aviso mostrado ao usuário.
- Prompting Claude Opus 5.5, "Tools for complex visual inputs" (base da v0.8.1): em desenho técnico ajudam imagens de resolução mais alta e ferramentas para recortar, ampliar, medir e conferir (PIL, OpenCV); elas rendem mais com effort maior.
- O mesmo guia, "Time signals for multiagent harnesses": sob pressão de tempo o modelo pode pesquisar e conferir um pouco menos.

## 4. Princípios

1. O Hadouken informa o usuário; só interrompe o Claude diante de risco real.
2. Cota e RAM nunca rebaixam modelo, effort ou contexto sozinhas.
3. O que entra no contexto do Claude precisa provar que melhora a entrega.
4. Nada sai como "melhor" sem comparação com e sem o plugin, incluindo uma tarefa de desenho.
5. Nada contraria a recomendação atual da Anthropic; a página é conferida e citada. Outras fontes só complementam.

## 5. Decisões do Sr. Garioli (2026-12-18 e 19)

| # | Decisão |
|---|---|
| 1 | Contexto: o Hadouken mostra o limite e as compactações, avisa quando se repetem e indica o `/autocompact`. Quem muda é o usuário. |
| 2 | Cota nunca interrompe: nem projeção nem teto param o trabalho. A proteção de arquivos continua; a de sessões filhas só vale com `guarda.interromper` (decisão de 19/12, depois de medir os bloqueios). |
| 3 | Duas etapas: esta versão remove o que atrapalha e faz o teste com e sem o plugin; a orientação de desenho técnico vem na v0.8.1, baseada no resultado. |
| 4 | Pedidos perdidos nos resumos: já na 0.8.0, ligado por padrão, com botão e até 8 mil letras por resumo. |
| 5 | Advisor: sugerir para todos (Fable para Opus; Opus ou Fable para Sonnet e Haiku), com o custo junto. Quem liga é o usuário. |
| 6 | Boas práticas da Anthropic e do Akita: dica na hora, só ao usuário, no máximo uma por sessão, com botão, e guia na wiki. |

As perguntas falavam em v0.7.0 e v0.7.1. O número mudou porque a 0.7.0 já é a do PR #24.

## 6. Fatias

Só as decisões acima foram aprovadas. A fatia 3 foi aprovada em 2026-12-18 ("pode tirar os avisos do contexto e mostrar só pra mim"). A fatia 4 foi aprovada no mesmo dia ("Avisar, sem bloquear"), com a observação dele de que 40 linhas de relatório é pouco. A fatia 5 também foi aprovada em 2026-12-18 ("Régua curta, sem ordens").

1. **Cota não interrompe.** Item novo `guarda.interromper`, desligado por padrão. Desligado: P1, P2, P3 e G5 não perguntam nem negam, na conversa principal e nos subagentes; a trava segue gravada e na barra. Ligado: vale o comportamento da 0.7.0, com `guarda.perguntar` escolhendo entre perguntar e bloquear. Quem já tinha `perguntar: false` explícito continua no bloqueio rígido. P5 e agenda não mudam. A P4 entrou na mesma chave em 2026-12-19: em 30 dias negou 61 comandos (39 por trava de cota, 22 pela regra do texto de liberação), e os que deu para abrir eram trabalho comum. Os outros ganchos registrados só avisam, só registram ou não bloquearam nada no período.
2. **Contexto à vista.** Janela de compactação efetiva e compactações da sessão no `/hadouken:saude`; aviso só ao usuário (`systemMessage`) quando se repetem. Sai o O5. O `PostCompact` só conta (o Claude Code descarta o `systemMessage` dele) e o aviso sai no `SessionStart` de origem `compact` ou no prompt seguinte: da 2ª compactação automática em diante, no máximo um por dia em cada conversa. Interruptor: `alertas.compactacoes`. Não enxerga `--autocompact` nem managed settings.
3. **Consumo e RAM fora do contexto do Claude.** As linhas de consumo, ritmo, projeção e saúde do PC, e as de manutenção (atalhos, registro, painel), vão só ao usuário (`systemMessage`), com texto de aviso em vez de ordem. Ao Claude chegam a regra de roteamento, as subidas de agente, a liberação da guarda e o modo leve, que o usuário liga. Com `guarda.interromper` desligado, a agenda também não fala de cota. O kit deixa de mandar ler a linha de consumo, e a skill de roteamento deixa de mudar modelo pelo ritmo (parte da fatia 4 que ficaria sem sentido). O relatório de custo dos hooks não conta mais o `systemMessage` como contexto. Lado ruim aceito: com a memória cheia, o Claude não reduz o ritmo sozinho; o usuário pede `/hadouken:saude leve`.
4. **Roteamento por critério.** Saem as sugestões de rebaixar modelo ou effort (fica só a de subir o effort) e o limite de 40 linhas do relatório, na skill e em seis agentes. N1 e N2 passam a avisar e o despacho segue; `roteamento.negarN1` e `roteamento.negarN2`, agora desligados por padrão, religam o bloqueio. Os avisos dizem o fato, sem mandar. Na skill, fazer direto vira o padrão, sem o gatilho fixo de "acima de 3 chamadas, lance agente", e o modelo é escolhido pela dificuldade da tarefa.
5. **Régua curta.** Com a régua padrão, o início da sessão traz três linhas: quais skills existem, que são opcionais e onde está o mapa (`hadouken-kit:fluxo` e `/hadouken-kit:regua`). A lista por etapa só entra no contexto quando o usuário ou o repositório montou a própria régua. A skill fluxo vira referência, não roteiro. Roteamento, modo leve, O1, O2, subidas de agente e o aviso da P2 passam a dizer o fato, sem mandar, como pede a referência de hooks; o modo leve deixa de rebaixar modelo e effort, que não pesam no PC.
6. **Avaliação.** As mesmas tarefas (código, pesquisa e um desenho técnico) com a 0.6.0, com esta versão e sem plugin.
   - **Desenho técnico, rodada única (2026-12-18).** Modelo IFC a partir de PDF, fotos e notas; Opus 5.5 nas três. Quantidade, tamanho e altura das peças corretas nas três.
   - 0.6.0: três grupos de placas da Parede 03 deslocados 0,62 m em relação ao PDF. v0.8.0 e sem plugin: no lugar. Avaliação visual cega: sem plugin 8,5; v0.8.0 8,5; 0.6.0 7,1.
   - Tempo: 22,4 min (0.6.0), 22,6 (v0.8.0), 24,9 (sem plugin). Pico de contexto: 199 mil, 199 mil e 222 mil tokens; nenhuma compactação, com limite de 300 mil.
   - Limites: uma rodada não separa efeito do plugin de sorte; nenhuma sessão acionou skill ou agente; "sem plugin" desliga também os de terceiros. Código e pesquisa não foram rodados.
   - **Limite de contexto (2026-12-19).** O mesmo desenho, duas vezes, com a v0.8.0 e limite de 100 mil: 10 e 11 compactações, contra nenhuma com 300 mil. Placas certas nas duas, em quantidade e posição. Avaliação visual cega: 8,6 e 8,6 com 100 mil; 8,1 com 300 mil (diferença pequena).
   - Custo equivalente na API: US$ 7,32 e 7,50, contra 3,50. Tempo: 27,1 e 28,3 min, contra 22,6.
   - Leitura: nesta tarefa, o limite apertado dobrou o custo e não piorou a entrega. A hipótese de que ele causou as entregas ruins não se confirmou; trabalhos mais longos, DWG e EPRJ não foram testados.
   - O aviso de compactação cita o limite do `settings.json` mesmo quando a sessão recebeu outro por `--settings`.
7. **Pedidos de volta depois do resumo.** No `SessionStart` de origem `compact`, os pedidos e as respostas do usuário voltam ao contexto, relidos do transcript (`src/saude/pedidos.js`). O `PreCompact` pede ao resumo que preserve decisões, e cala quando o usuário deu instrução própria. Interruptor: `alertas.pedidos`. O caminho é o que a referência de hooks indica para repor contexto.
   - Conferido num projeto real do usuário: um pedido de posição de equipamento, perdido no resumo 6, estaria nos blocos dos resumos 4 a 9. Do 10 em diante sai, porque os mais novos têm prioridade.
   - **Com e sem o recurso (2026-12-19).** Uma conversa de 12 pedidos com um resumo depois de cada um, Opus 5.5, duas rodadas de cada lado. O bloco entrou nos 12 resumos das rodadas ligadas. Empate: 20 de 20 decisões certas nas quatro, inclusive as duas que mudaram no caminho. Nenhum ganho medido: sem o recurso a nota já era a máxima, então este teste não consegue mostrar melhora. No caso real acima foi conferido só que o pedido estaria no bloco, não que a entrega melhoraria.
   - Tamanho do bloco no teste: de cerca de 800 a 3.700 letras, crescendo com os pedidos.
   - Perguntas repetidas: em 13 conversas, 188 perguntas em texto, 17 repetidas no mesmo trecho e 8 depois de um resumo. Nas 4 mais parecidas, a pergunta não tinha tido resposta clara. O recurso não promete acabar com elas.
8. **Advisor.** O Hadouken não grava `advisorModel` nem força consulta (não há configuração para isso). Só a dica da fatia 9 sugere, com o comando e o custo. O par Opus com Fable entrou por decisão do usuário, com a ressalva medida pela Anthropic: 1,7 ponto por cerca de 2,1 vezes o custo, com o Fable 5.1.
9. **Dicas e guia.** `src/dicas.js`: advisor desligado, CLAUDE.md longo, ordens em maiúsculas e esforço fixo no alto. Uma por sessão, a mesma só depois de 14 dias, só por `systemMessage`. Interruptor: `alertas.dicas`. Guia: `wiki/Boas-praticas.md` e a irmã em inglês. Na skill de roteamento, sai "protege o contexto principal", que a Anthropic hoje lista como conselho superado.

## 7. Em aberto

- Origem do `autoCompactWindow` e onde ele foi liberado.
- Causa das entregas ruins de CAD. O histórico de um projeto real do usuário mostra dois casos:
  - **Cota no contexto.** A sessão abriu com a linha de cota em 99%. O Claude recomendou parar duas vezes antes de começar. O primeiro modelo saiu em cerca de 17 minutos e foi recusado, com 170 mil tokens e nenhuma compactação. A recomendação de parar veio da linha de cota; que a pressa também veio dela é provável, não provado. A fatia 3 tirou a linha do contexto.
  - **Compactação em trabalho longo.** Um pedido de posição está nos resumos 4 e 5 e some do 6. Depois dele, o Claude pôs as peças no lugar errado, e o usuário teve de repetir o pedido. O teste da fatia 6 não pega esse caso, porque teve um pedido só.
  - A janela não mudou no período: as 84 compactações das três conversas de CAD (83 automáticas) saíram entre 206 e 277 mil tokens, quase todas perto de 267 mil.
- Linha de base da suíte no Windows em `889c5d1`: 2838 testes, 14 falhas, antes de qualquer mudança desta versão.
