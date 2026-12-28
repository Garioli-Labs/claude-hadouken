# Desenho

Abra ao criar ou dividir módulos, definir interface, camada, serviço, modelo de domínio, transação ou API.
Páginas de Ousterhout, Richards e Ford, Arquitetura Limpa e Refatoração são do PDF; as demais, impressas. O nome completo da obra vem na primeira citação.

## Módulos e interfaces

### Módulo profundo `modulo-profundo`
**Faça**: dê ao módulo uma interface bem mais simples que o que ele esconde e resolva a complexidade inevitável dentro dele. Elimine método que só repassa a chamada.
**Porque**: a interface custa a todos que usam; a implementação, só a quem mantém.
**Não vale quando**: é um despachante, são várias implementações da mesma interface, ou o chamador sabe decidir melhor.
**Fonte**: Ousterhout, A Philosophy of Software Design, cap. 4, p. 34–41; cap. 7, p. 66–70; cap. 8, p. 77–80.

### Interface um pouco genérica, função só de hoje `interface-generica`
**Faça**: implemente só o que é preciso agora, mas nomeie e parametrize a interface sem citar a tela ou o caso que a pediu.
**Porque**: a interface geral fica menor e esconde mais, mesmo sem reuso.
**Fonte**: Ousterhout, cap. 6, p. 54–64.
**Divergência**: Fowler (Refatoração, p. 94–96) prefere não antecipar flexibilidade; por isso a generalidade fica na interface, nunca em função especulativa.

### Esconda decisões, não só campos `esconder-decisoes`
**Faça**: mantenha cada decisão (formato, protocolo, regra) num só módulo. Peça a operação ao dono do dado; não crie get e set por hábito.
**Porque**: decisão repetida em dois módulos obriga a mudar os dois.
**Não vale quando**: o objeto só carrega dados para exibir, ou o chamador precisa da informação.
**Fonte**: Ousterhout, cap. 5, p. 44–53; Aniche, OO e SOLID para Ninjas, cap. 5, p. 57–73; Martin, Código Limpo, cap. 6, p. 93–99.

### Junte o que muda junto `junto-o-que-muda`
**Faça**: separe código que muda a pedido de áreas diferentes; mantenha junto o que muda pelo mesmo motivo.
**Porque**: a mudança de uma área deixa de quebrar a outra.
**Não vale quando**: as partes resultantes não são conceitos completos.
**Fonte**: Martin, Arquitetura Limpa, cap. 7, p. 83–89; Aniche, cap. 2, p. 19–20; Aquiles, Desbravando SOLID, cap. 3, p. 19–20.
**Divergência**: críticos citados por Aquiles (p. 69–71) acham "responsabilidade" vago; daí a exceção acima.

### Desenhe na proporção do custo de desfazer `custo-de-desfazer`
**Faça**: em decisão cara (dados, contrato público, divisão do sistema), compare ao menos duas alternativas antes de codar. No barato, decida e siga.
**Porque**: a primeira ideia raramente é a melhor, e comparar custa pouco perto de refazer.
**Fonte**: Ousterhout, cap. 11, p. 110–113; Software Engineering at Google, cap. 5 e 10.

### Projeto simples, nesta ordem `projeto-simples`
**Faça**: primeiro os testes passam; depois não há conhecimento repetido; o código mostra a intenção; e, por último, há o mínimo de classes e métodos.
**Porque**: a ordem desempata: clareza vale mais que ter menos peças.
**Fonte**: Kent Beck, em Martin, Código Limpo, cap. 12, p. 165–166.

## SOLID e dependências

### Regra de negócio depende só do estável `regra-no-estavel`
**Faça**: não importe banco, web nem framework na regra de negócio. Declare a interface do lado de quem usa, receba a implementação pelo construtor e monte tudo num ponto só.
**Porque**: detalhe muda mais que regra, e a regra passa a ser testável sozinha.
**Não vale quando**: o concreto é estável, como os tipos da linguagem, ou o app é pequeno e isolar custa mais que trocar.
**Fonte**: Martin, Arquitetura Limpa, cap. 11, p. 106–110; cap. 22, p. 219–227; Aquiles, cap. 4, p. 100–103.
**Divergência**: Aquiles (p. 428–429) registra que isolar tudo nem sempre compensa; daí a exceção acima.

### Abstração só com variação real `abstracao-com-variacao`
**Faça**: crie interface quando houver segunda implementação ou dependência a inverter. Se o mesmo switch por tipo se repete, troque por polimorfismo.
**Porque**: interface sem variação é código a mais para manter.
**Não vale quando**: o contrato é público, para plugins ou terceiros; já um switch isolado e simples pode ficar.
**Fonte**: Fowler, Patterns of Enterprise Application Architecture (PEAA), cap. 18, p. 476–479; Aquiles, cap. 5, p. 133–135 e 156–157; Aniche, cap. 2, p. 21; cap. 4, p. 47.

### Interface estreita por cliente `interface-estreita`
**Faça**: divida a interface quando clientes usam partes distintas dela ou uma implementação precisa deixar método vazio.
**Porque**: ninguém deve mudar por causa de método que não usa.
**Não vale quando**: a divisão é preventiva e só gera interfaces de um método.
**Fonte**: Martin, Arquitetura Limpa, cap. 10, p. 102–105; Aquiles, cap. 8, p. 217–224 e 234–235; Aniche, cap. 7, p. 89–94.

### Herança só para "é um" de verdade `heranca-e-um`
**Faça**: herde só se o filho cumpre todo o contrato do pai, sem exigir mais nem prometer menos. Para reusar código, componha.
**Porque**: o filho fica preso aos detalhes do pai.
**Fonte**: Aquiles, cap. 7, p. 203–210; Aniche, cap. 6, p. 75–88; Ousterhout, cap. 19, p. 176–178.
**Divergência**: Fowler (Refatoração, p. 433–459) aceita começar pela herança e trocar quando doer; aqui a composição vem antes por acoplar menos.

### Nenhum ciclo entre módulos `sem-ciclo`
**Faça**: verifique ciclos de dependência no build. Quebre o ciclo com uma interface ou extraindo a parte comum.
**Porque**: na prática, módulos em ciclo viram um só para testar e entregar.
**Fonte**: Martin, Arquitetura Limpa, cap. 14, p. 128–135; Aquiles, cap. 10, p. 310–314; Richards e Ford, Fundamentals of Software Architecture, cap. 6, p. 139–148.

## Camadas, limites e estilos

### Borda fina `borda-fina`
**Faça**: no controller, traduza a entrada, chame o caso de uso e traduza a saída. Regra fica no domínio; revalide no servidor o que vem do cliente.
**Porque**: a mesma regra serve a tela, API e tarefa agendada sem cópia.
**Fonte**: Fowler, PEAA, cap. 2, p. 30–32; cap. 17, p. 457; Aniche, cap. 2, p. 15–18; Martin, Arquitetura Limpa, cap. 20, p. 207–213.

### Limite quando a falta dele custa mais `limite-que-paga`
**Faça**: crie camada ou fronteira ao ver atrito real, como mudança que vaza ou teste difícil. Reavalie conforme o sistema cresce.
**Porque**: limite demais pesa todo dia; limite tardio sai caro.
**Fonte**: Martin, Arquitetura Limpa, cap. 24 e 25, p. 233–245.

### Comece num processo só `um-processo`
**Faça**: separe em serviço apenas com motivo concreto, como escala ou disponibilidade diferentes. Antes, separe em módulos.
**Porque**: chamada remota é lenta, falha e complica transação e depuração.
**Não vale quando**: as partes já têm exigências operacionais bem distintas.
**Fonte**: Fowler, PEAA, cap. 7, p. 87–91; Martin, Arquitetura Limpa, cap. 16, p. 170–176; Richards e Ford, cap. 7, p. 150–154.

### Pastas de topo pelo negócio `pastas-pelo-negocio`
**Faça**: agrupe o primeiro nível por funcionalidade (pedidos, cobrança), não por tipo técnico, quando as mudanças seguem o negócio.
**Porque**: a mudança fica num lugar só.
**Não vale quando**: o app é pequeno, em camadas simples; nenhuma divisão é sempre a certa.
**Fonte**: Martin, Arquitetura Limpa, cap. 21, p. 214–218; Evans, DDD Reference, p. 15; Richards e Ford, cap. 8, p. 166–173.

## Domínio

### Modelo na medida da regra `modelo-na-medida`
**Faça**: regra simples cabe em função direta por operação. Regra rica pede modelo de domínio, com o comportamento na entidade e poucos setters públicos. Gaste esse esforço no núcleo do negócio.
**Porque**: modelo só com dados cobra o custo e não dá o benefício.
**Não vale quando**: o código é funcional; ali, separar dado e função é normal.
**Fonte**: Fowler, PEAA, cap. 2, p. 25–30; Vernon, DDD Destilado, cap. 3, p. 46–47; cap. 5, p. 88–92.

### Uma linguagem por contexto `linguagem-por-contexto`
**Faça**: use no código os termos do negócio. Se a palavra muda de sentido entre áreas, crie um modelo por contexto.
**Porque**: um modelo único para todos vira ambíguo.
**Fonte**: Evans, DDD Reference, p. 2–4; Vernon, DDD Destilado, cap. 2, p. 12–17.

### Tradução na fronteira `traducao-na-fronteira`
**Faça**: converta o modelo alheio para o seu na entrada. Entre contextos, prefira duplicar um tipo a compartilhá-lo.
**Porque**: tipo compartilhado faz a mudança de um quebrar o outro.
**Não vale quando**: traduzir custa mais que adotar o modelo do outro.
**Fonte**: Evans, DDD Reference, p. 28–38; Vernon, DDD Destilado, cap. 4, p. 54–60; Richards e Ford, cap. 17, p. 378–390.

### Valor imutável com tipo próprio `valor-imutavel`
**Faça**: dê tipo a dinheiro, período ou CPF, validado ao criar e sem alteração. Não use ponto flutuante para dinheiro.
**Porque**: valor inválido não circula e a conta fecha.
**Não vale quando**: o objeto tem identidade e ciclo de vida.
**Fonte**: Evans, DDD Reference, p. 12; Fowler, PEAA, cap. 18, p. 486–495; Aniche, cap. 8, p. 109–115.

### Agregado pequeno, um por transação `agregado-pequeno`
**Faça**: ponha no agregado só o que precisa estar consistente na hora. Cite outros agregados por ID e altere um por transação.
**Porque**: agregado grande gera conflito e carga à toa.
**Não vale quando**: há razão nomeada, como criação em lote ou falta de mensageria; é regra prática, não lei.
**Fonte**: Vernon, Effective Aggregate Design, parte I, p. 3–6; parte II, p. 7–11; Evans, DDD Reference, p. 16.

### Evento gravado com o dado `evento-com-dado`
**Faça**: salve o evento, com nome no passado, na mesma transação do agregado e publique depois. O consumidor deve aceitar repetição. Event Sourcing é outra decisão: pese o histórico completo contra o custo de CQRS e de cache.
**Porque**: assim o evento não se perde, e entrega repetida não duplica efeito.
**Fonte**: Vernon, DDD Destilado, cap. 4, p. 68–69; cap. 6, p. 101–111.

## Transação e concorrência

### Transação curta `transacao-curta`
**Faça**: abra e feche a transação na mesma requisição, sem esperar o usuário no meio.
**Porque**: transação longa segura recursos e derruba a vazão.
**Não vale quando**: há pouca concorrência e o banco aguenta.
**Fonte**: Fowler, PEAA, cap. 5, p. 72–75.

### Versão contra edição perdida `versao-contra-perda`
**Faça**: em edição que atravessa requisições, grave só se o número de versão ainda for o lido. Não use data e hora como versão.
**Porque**: sem isso, o último a salvar apaga o trabalho do outro.
**Não vale quando**: conflito é frequente ou perder trabalho é inaceitável; use trava antecipada.
**Fonte**: Fowler, PEAA, cap. 16, p. 416–425.

### Pouco estado compartilhado `pouco-compartilhado`
**Faça**: prefira dado imutável ou isolado. Se compartilhar, o dono do recurso oferece a operação completa, de uma vez.
**Porque**: checar e depois agir, em dois passos, abre corrida.
**Fonte**: Hunt e Thomas, The Pragmatic Programmer, 2ª ed., tópico 34; Martin, Código Limpo, cap. 13, p. 174–180; Fowler, PEAA, cap. 5, p. 66–67.

## APIs

### API remota grossa `api-grossa`
**Faça**: junte numa chamada o que o cliente precisa, com objeto de transporte próprio, sem expor a entidade.
**Porque**: cada ida à rede custa, e o modelo interno fica livre para mudar.
**Não vale quando**: a chamada é no mesmo processo.
**Fonte**: Fowler, PEAA, cap. 7, p. 89–92; cap. 15, p. 388–401.

### Contrato evolui em paralelo `contrato-em-paralelo`
**Faça**: crie o novo, migre os usuários e só então remova o velho. Exponha pouco e diga o que promete.
**Porque**: com muitos usuários, alguém depende até do que não foi prometido.
**Não vale quando**: você controla todos os chamadores; mude de uma vez.
**Fonte**: Fowler, Refatoração, p. 87–88 e 171–174; SWE at Google, cap. 1 e 21.

### Evento com necessidade nomeada `evento-necessario`
**Faça**: use chamada direta por padrão. Passe a fila ou evento quando o atraso é aceitável e há motivo dito, como capacidades diferentes.
**Porque**: assíncrono alivia a espera, mas dificulta erro, ordem e depuração.
**Fonte**: Richards e Ford, cap. 18, p. 413; cap. 14, p. 298–305.
**Divergência**: Vernon (DDD Destilado, p. 60–70) acha mensagem mais robusta entre contextos; ali, considere-a primeiro.

## Desempenho

### Meça antes e depois `medir-antes`
**Faça**: escreva simples, meça com carga realista, mexa só no ponto quente e desfaça o que não trouxe ganho. Entre soluções igualmente simples, fique com a mais eficiente. Desconfie de laço dentro de laço sobre dado que cresce.
**Porque**: o palpite sobre o gargalo costuma errar.
**Não vale quando**: há tempo real rígido; ali cada parte tem orçamento.
**Fonte**: Ousterhout, cap. 20, p. 183–193; Fowler, Refatoração, p. 97–101; Hunt e Thomas, 1ª ed., seção 32, p. 199–205.

## Padrões

### Tabela de padrões
Padrão é ponto de partida, não meta. Fonte: Fowler, PEAA, na página entre parênteses. A seleção é deste catálogo.

| Problema | Padrão | Quando não |
|---|---|---|
| Expor operações a vários clientes | Service Layer (133) | um só cliente e um só recurso |
| Persistir objeto parecido com a tabela | Active Record (160) | lógica rica ou esquema diferente |
| Modelo e esquema mudam separados | Data Mapper (165) | lógica simples |
| Gravar junto tudo que mudou | Unit of Work (184) | script simples: salve direto |
| Mesmo registro em dois objetos | Identity Map (195) | valores imutáveis |
| Dado relacionado pouco usado | Lazy Load (200) | leitura item a item em laço |
| Muitas consultas espalhadas | Repository (322) | sistema pequeno |
| Gravar objeto de valor | Embedded Value (268) | tem identidade |
| Gravar grafo que não se consulta | Serialized LOB (272) | precisa de consulta |
| Hierarquia no banco | Single Table Inheritance (278) | muitas colunas vazias |
| Tratamento comum a toda requisição | Front Controller (344) | site simples |
| Fluxo de telas com ordem | Application Controller (379) | navegação livre |
| Travar antes de editar | Pessimistic Offline Lock (426) | cabe numa transação de banco |
| Travar um grupo editado junto | Coarse-Grained Lock (438) | relação artificial, só para travar |
| Sessão sem estado no servidor | Client Session State (456) | muito dado, ou sensível sem cifra |
| Serviço externo de uso difícil | Gateway (466) | autor quase não vê desvantagem |
| Implementação varia por ambiente | Plugin (499) | autor não dá exceção |
| Checagem de nulo repetida | Special Case (496) | autor não dá exceção; separe ausente de desconhecido |
| Serviço externo atrapalha o teste | Service Stub (504) | o stub fica complexo |
