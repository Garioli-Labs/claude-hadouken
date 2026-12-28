# Entrega

Abra ao dividir, revisar, integrar ou lançar uma mudança; ao mexer em build, dependência, CI ou chamada externa; ao remover código em uso; e ao estimar ou dizer "pronto".
SWEG = Software Engineering at Google (Winters, Manshreck e Wright).

## Mudança e integração

### Mudança pequena, de um assunto só `mudanca-pequena`
**Faça**: divida em partes que se testam, revisam e revertem sozinhas, de horas a uns dois dias. Correção de bug corrige só o bug e traz o teste que o pegaria.
**Porque**: mudança pequena se revisa rápido, mostra a origem da falha e se reverte sem estrago.
**Não vale quando**: dividir esconde o conjunto; cerca de 200 linhas é referência, não bloqueio.
**Fonte**: SWEG, cap. 9; DORA, Working in small batches (dora.dev); Hunt e Thomas, Programador Pragmático 2ª ed., tópico 27.

### Integração diária ao tronco `integracao-diaria`
**Faça**: leve o trabalho à linha principal ao menos uma vez por dia, em ramo de vida curta.
**Porque**: ramos longos acumulam conflitos de significado que o merge não percebe.
**Não vale quando**: é código aberto com colaboradores pouco conhecidos, ou ramo de lançamento que será abandonado.
**Fonte**: Fowler, Refatoração 2ª ed., cap. 2, p. 88–90; DORA, Trunk-based development; SWEG, cap. 16.

### Recurso novo atrás de flag `atras-de-flag`
**Faça**: integre o incompleto desligado, ligue aos poucos e apague o caminho velho depois que o novo se provar.
**Porque**: dá para desligar o recurso sem novo release.
**Não vale quando**: o recurso é sigiloso: o código pode ser lido mesmo desligado.
**Fonte**: SWEG, cap. 24; Fowler, Refatoração 2ª ed., cap. 2, p. 89.

### Descrição com o quê e o porquê `descricao-completa`
**Faça**: a primeira linha resume; o corpo diz o que muda e por quê. O que o próximo leitor precisar saber fica também no código.
**Porque**: "correção de bug" não ajuda quem investiga depois, e poucos procuram explicação no log.
**Fonte**: SWEG, cap. 9; Ousterhout, A Philosophy of Software Design 2ª ed., 16.3, p. pdf 160–161.

## Revisão

### Outro par de olhos antes de integrar `outro-par-de-olhos`
**Faça**: releia o próprio diff, rode as checagens e só então peça revisão. Em geral, um revisor basta; dê o primeiro retorno em cerca de um dia.
**Porque**: revisores extras custam mais e acham cada vez menos; aprovação externa pesada piora a entrega, sem evidência de reduzir falhas.
**Fonte**: SWEG, caps. 9 e 19; DORA, Streamlining change approval e Trunk-based development.
**Divergência**: a DORA pede revisão síncrona, na hora; o Google revisa por ferramenta. Convergem em revisão leve e rápida, feita por pares.

### Comentário de revisão completo e acionável `comentario-acionavel`
**Faça**: mande tudo de uma vez, diga o que corrigir e pergunte antes de supor erro. Se a solução do autor é igualmente boa, aceite-a. O autor responde a cada ponto.
**Porque**: comentário em conta-gotas ou sem saída trava a mudança.
**Fonte**: SWEG, caps. 9 e 19.

## Integração contínua e análise estática

### Checagem rápida barra, checagem lenta vem depois `checagem-rapida`
**Faça**: antes de integrar, rode só testes rápidos e confiáveis; o resto roda logo depois, com alguém avisado. Mire retorno em menos de dez minutos.
**Porque**: esperar tudo custa caro, e falha alheia bloqueia inocentes.
**Não vale quando**: o repositório é pequeno e a suíte inteira cabe antes.
**Fonte**: SWEG, cap. 23; DORA, Test automation.

### Build quebrado vem primeiro `build-primeiro`
**Faça**: investigue a falha antes de empilhar trabalho sobre ela. Prefira reverter a mudança culpada.
**Porque**: reverter costuma ser o caminho mais rápido e seguro.
**Fonte**: SWEG, cap. 23; Martin, The Clean Coder, cap. 7, p. 110–111; Martin, Desenvolvimento Ágil Limpo, cap. 4, p. 146–149.
**Divergência**: Martin manda parar tudo; para o Google, causa entendida e sem efeito em produção não bloqueia. Vale o Google.

### Teste instável tratado como defeito `instavel-e-defeito`
**Faça**: corrija a causa. Se precisar suspender, marque o teste com a tarefa aberta e o dono, em vez de comentá-lo.
**Porque**: alarme falso ensina a ignorar alarme, e teste comentado é esquecido.
**Fonte**: SWEG, cap. 23; DORA, Test automation.

### Aviso de análise que leva a uma ação `aviso-com-acao`
**Faça**: mostre achados nas linhas alteradas, com o conserto. Mantenha a regra só se menos de 10% dos avisos forem ignorados ou errados; para quebrar o build no compilador, só correção, zero falso positivo e base já limpa.
**Porque**: alarme falso faz abandonar a ferramenta, e mexer em código antigo pode criar bug.
**Não vale quando**: o problema é de segurança ou bug grave; aí se aceita mais ruído e se olha a base toda.
**Fonte**: SWEG, cap. 20.

### Erro repetido vira checagem automática `erro-vira-checagem`
**Faça**: deixe formatação e padrões mecânicos com a ferramenta. Quando um bug ou comentário de revisão se repetir, avalie criar uma regra.
**Porque**: a máquina não esquece, e a revisão fica para o que exige julgamento.
**Não vale quando**: o erro é raro; a regra precisa pagar o próprio peso.
**Fonte**: SWEG, caps. 8, 9 e 20.

## Build e dependências

### Build de um comando, igual em toda máquina `build-de-um-comando`
**Faça**: automatize construir, testar e empacotar, com scripts no repositório. Mesmas entradas dão o mesmo resultado.
**Porque**: passo manual varia de pessoa para pessoa e não se repete.
**Fonte**: SWEG, cap. 18; Hunt e Thomas, Programador Pragmático 1ª ed., seção 42, p. 252–259.

### Versão fixada, atualização em passos pequenos `versao-fixada`
**Faça**: registre versão exata e hash de cada dependência, e declare toda a que seu código importa. Atualize com frequência e confie nos testes, não só no número da versão.
**Porque**: com "a mais recente", o build quebra sem mudança sua; SemVer é estimativa humana de risco.
**Não vale quando**: o projeto é pequeno e curto; aí a gestão automática pode bastar.
**Fonte**: SWEG, caps. 1, 18 e 21.

### Dependência nova passa por perguntas `perguntas-da-dependencia`
**Faça**: veja se o projeto já resolve isso. Se não, confira testes, mantenedor, promessa de compatibilidade e custo de sair. Evite segunda versão ou fork do que já existe.
**Porque**: em código que dura, importar é assumir manutenção.
**Não vale quando**: o código é descartável; duas versões podem coexistir durante uma migração.
**Fonte**: SWEG, caps. 16 e 21; Richards e Ford, Fundamentals of Software Architecture, cap. 22, p. pdf 528–529.

## Mudança em larga escala e remoção

### Quem muda a API leva os chamadores junto `levar-chamadores`
**Faça**: crie o novo ao lado, faça o antigo encaminhar para ele, migre em fatias testadas e só então remova. Acima de umas 500 edições, prefira ferramenta. Barre usos novos do antigo.
**Porque**: com muitos usuários, todo comportamento observável vira dependência de alguém (Lei de Hyrum), e migração deixada para cada um raramente termina.
**Não vale quando**: você controla todos os chamadores e cabe mudar tudo de uma vez.
**Fonte**: SWEG, caps. 1, 15 e 22; Fowler, Refatoração 2ª ed., caps. 2 e 6, p. 87–88 e 171–174.

### Descontinuação com substituto, dono e prazo `descontinuar`
**Faça**: tenha o substituto pronto, um responsável pela migração, marcos e data. Marcar como obsoleto só freia usos novos.
**Porque**: sem dono, a remoção não anda.
**Não vale quando**: o código é só velho; idade não o torna obsoleto.
**Fonte**: SWEG, cap. 15.

### Entender antes de apagar, evoluir antes de reescrever `entender-antes`
**Faça**: descubra por que o trecho estranho existe. Antes de propor sistema novo, some o custo de migrar e desligar o velho.
**Porque**: esse custo quase sempre é subestimado, e melhorar no lugar costuma sair mais barato.
**Fonte**: SWEG, caps. 3 e 15; Martin, Desenvolvimento Ágil Limpo, cap. 2, p. 79–83.

## Release e métricas

### Correção de emergência pelo caminho normal `emergencia-normal`
**Faça**: leve a correção urgente pelo mesmo pipeline das outras. Mantenha-o rápido o bastante para isso.
**Porque**: o atalho pula os testes.
**Fonte**: Jez Humble, podcast Thoughtworks com Dave Farley, 06/03/2020.
**Divergência**: o Google (SWEG, cap. 23) admite emergência com o mínimo de testes; trate como exceção.

### Sistema sempre pronto para lançar e reverter `pronto-para-reverter`
**Faça**: lance pouco e com frequência, com critérios definidos antes. Versione a configuração estática junto, promova o mesmo artefato entre ambientes e tenha reversão confiável.
**Porque**: com poucas mudanças por release, o diagnóstico é simples; muitos bugs de produção vêm de configuração.
**Não vale quando**: publicar cada mudança é inviável; ainda assim, mantenha a prontidão.
**Fonte**: SWEG, caps. 23 e 24; Martin, Desenvolvimento Ágil Limpo, cap. 2, p. 78–79.

### Vazão e instabilidade medidas juntas `vazao-e-instabilidade`
**Faça**: acompanhe por serviço tempo até produção, frequência, recuperação, taxa de falha e retrabalho. Use como pista, nunca como meta ou nota de pessoa.
**Porque**: número que vira meta passa a ser manipulado; ganho de velocidade com mais falhas é falso.
**Fonte**: DORA, Software delivery metrics; Farley, Modern Software Engineering (amostra InformIT); SWEG, cap. 7.

## Resiliência em produção

### Tempo limite em toda chamada externa `tempo-limite`
**Faça**: defina limite explícito em rede e banco. Teste também o serviço que aceita a conexão e nunca responde.
**Porque**: o padrão pode ser esperar para sempre, e resposta lenta prende recursos: é pior que nenhuma.
**Fonte**: Nygard, Release It! 2ª ed., cap. 4 (amostra), p. 9–12; Nygard, entrevista InfoQ, 2007; slides Velocity 2012.

### Disjuntor em vez de insistência `disjuntor`
**Faça**: conte as falhas; passado o limite, pare de chamar, espere e teste com uma chamada. Enquanto isso, degrade a função ou enfileire o que é crítico. Registre a mudança de estado.
**Porque**: falhas vêm em grupo; repetir na hora falha de novo e multiplica a carga.
**Fonte**: Nygard, slides Velocity 2012.
**Divergência**: o Google trata repetir como normal, mas com espera; evite o laço imediato.

### Nova tentativa espaçada e sem efeito dobrado `tentar-de-novo`
**Faça**: repita com espera crescente e variação aleatória, de preferência na biblioteca de chamadas. Se a operação altera estado, use um identificador criado pelo cliente e reconheça a repetição.
**Porque**: o servidor pode cair depois de gravar e antes de responder.
**Fonte**: SWEG, cap. 25 e nota 14; Vernon, DDD Destilado, cap. 4, p. 60–70.

### Recursos isolados por consumidor `recursos-isolados`
**Faça**: separe pools ou partições para que uma parte lenta não esgote as outras; proteja o essencial do acessório.
**Porque**: a falha parcial não vira queda total.
**Não vale quando**: o uso menos eficiente de recursos não compensa.
**Fonte**: Nygard, slides Velocity 2012 (Bulkheads).

### Limite em toda consulta e resposta `limite-na-consulta`
**Faça**: pagine ou limite resultados na consulta e na API, e teste com volume realista.
**Porque**: a base de teste é pequena; a de produção cresce até derrubar quem lê tudo.
**Fonte**: Nygard, slides Velocity 2012.

### Freio em automação destrutiva `freio-na-automacao`
**Faça**: separe ação segura de insegura; limite alcance e ritmo da insegura, com tempo para alguém intervir.
**Porque**: automação erra depressa e em massa.
**Fonte**: Nygard, GOTO Book Club, 24/02/2023.

### Análise de falha sem culpados `sem-culpados`
**Faça**: registre linha do tempo, causa, impacto e ações com dono. Pergunte por que o teste não pegou.
**Porque**: caçar culpado esconde a causa.
**Fonte**: SWEG, cap. 2; Hunt e Thomas, Programador Pragmático 1ª ed., seção 18, p. 112–120.

## Documentação

### Documento muda junto com o código `documento-junto`
**Faça**: atualize na mesma mudança, no repositório, com dono e um propósito por documento. O que envelheceu, apague ou marque, apontando o atual.
**Porque**: longe do código e sem dono, apodrece.
**Fonte**: SWEG, cap. 10; Hunt e Thomas, Programador Pragmático 1ª ed., seção 44, p. 270–277.

### Decisão cara registrada por escrito `decisao-registrada`
**Faça**: decida rápido o que é fácil de desfazer. No que é caro, compare alternativas antes e grave um ADR de 1 a 2 páginas: contexto, decisão, status e consequências. Decisão trocada fica marcada como substituída.
**Porque**: sem o porquê, alguém desfaz a escolha e traz o problema de volta.
**Fonte**: Nygard, Documenting Architecture Decisions, 2011; Richards e Ford, Fundamentals, cap. 19, p. pdf 436–449; SWEG, caps. 5 e 10.

## Planejamento e compromisso

### Estimativa em faixa, separada de promessa `estimativa-em-faixa`
**Faça**: quebre a tarefa, dê melhor caso, provável e pior caso, e diga as suposições. Prometa só o que depende de você e sabe que cumpre.
**Porque**: quem ouve um número único entende compromisso.
**Fonte**: Martin, The Clean Coder, cap. 10, p. 135–147; Hunt e Thomas, Programador Pragmático 1ª ed., seção 13, p. 86–91.

### Escopo cede antes da qualidade `escopo-cede`
**Faça**: ao ver que o prazo não fecha, avise logo, com dados, e proponha cortar escopo. Não corte testes nem revisão; diga "não" ao inviável, em vez de "vou tentar".
**Porque**: código sujo atrasa, e aviso tardio não deixa replanejar.
**Fonte**: Martin, Desenvolvimento Ágil Limpo, cap. 1, p. 56–63; Martin, The Clean Coder, caps. 2 e 4, p. 23–26 e 71–72.

### Pronto é critério de aceite passando `pronto-e-aceite`
**Faça**: combine antes critérios executáveis; só diga "pronto" quando passarem, e liste o que falta.
**Porque**: "90% pronto" esconde o trabalho restante.
**Fonte**: Martin, The Clean Coder, caps. 4 e 7, p. 73 e 100–103; Martin, Desenvolvimento Ágil Limpo, cap. 3, p. 114–116.

### Fatia fina de ponta a ponta, a mais valiosa primeiro `fatia-fina`
**Faça**: entregue um caminho simples que atravesse todas as camadas, mostre e amplie. Quem usa ou paga decide a ordem.
**Porque**: ver funcionando muda o pedido, e errar cedo custa pouco.
**Não vale quando**: a dúvida é pontual; faça um protótipo e jogue fora.
**Fonte**: Hunt e Thomas, Programador Pragmático 1ª ed., seções 10 e 11, p. 70–79; Martin, Desenvolvimento Ágil Limpo, caps. 1 e 3, p. 63 e 100–111.

### Impasse resolvido com dado, ajuda ou recuo `impasse`
**Faça**: se a discussão não converge, faça um experimento. Se travou, peça ajuda; se o caminho piora a cada passo, volte.
**Porque**: quanto mais se investe no caminho errado, mais difícil é largá-lo.
**Fonte**: Martin, The Clean Coder, caps. 4 e 9, p. 73–76, 126–127 e 131–132.
