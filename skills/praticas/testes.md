# Testes

Abra ao escrever ou revisar teste, corrigir bug, escolher dublê, tratar teste instável ou mudar código sem teste.

## O que testar e em que nível

### Entregue a mudança com o teste dela `teste-junto`
**Faça**: toda mudança de comportamento traz, no mesmo trabalho, um teste automatizado que falharia sem ela. Cubra também o caminho de erro.
**Porque**: o teste é o que permite mudar depois sem medo.
**Não vale quando**: é código gerado, acesso trivial a campo ou pura delegação.
**Fonte**: SWE at Google, cap. 11, "The Beyoncé Rule"; Aniche, TDD, cap. 11, p. 131–135; Ousterhout, Philosophy, seção 19.3, pdf 179–180.

### Liste os casos antes, com os limites `casos-limite`
**Faça**: anote os cenários antes de codar: abaixo, no limite e acima; vazio, um e vários; erro. Funcionalidade nova ganha critério de aceite executável. Mantenha um teste por classe de equivalência e apague os repetidos.
**Porque**: os erros se concentram nos limites, e teste repetido só custa manutenção.
**Fonte**: Aniche, Testes Automatizados, cap. 1, p. 16–26; Beck, "Canon TDD" (2023), passo 1; Martin, Clean Coder, cap. 7, p. 100–107.

### Teste no nível mais baixo que prova o comportamento `nivel-do-teste`
**Faça**: regra de negócio em teste de unidade; consulta e integração em teste de integração; ponta a ponta só para os poucos fluxos críticos.
**Porque**: teste estreito é rápido, estável e aponta onde quebrou.
**Não vale quando**: a dúvida é a ligação entre partes; dublê não prova isso. A proporção 80/15/5 do Google é orientação aproximada.
**Fonte**: SWE at Google, cap. 11, "Test Scope"; Martin, Clean Coder, cap. 8, p. 115–119; Aniche, Testes Automatizados, cap. 7, p. 152–153.

### Teste o acesso a dados contra um banco de verdade `banco-de-verdade`
**Faça**: não simule a conexão. Use o mesmo motor da produção, com estado conhecido antes de cada teste (rollback ou limpeza).
**Porque**: o que se quer provar é a consulta, e o dublê não a executa.
**Não vale quando**: a classe só usa o repositório; aí o dublê dele basta.
**Fonte**: Aniche, TDD, cap. 10, p. 123–127; Aniche, Testes Automatizados, cap. 4, p. 85–102.
**Divergência**: há quem prefira banco em memória, que é mais rápido; Aniche declara o mesmo motor como preferência dele (p. 98).

### Corte o teste na fronteira com terceiros `fronteira-terceiros`
**Faça**: evite chamar a API real de terceiro em teste automático. Envolva-a numa classe sua, use fake ou resposta gravada e confira o dublê contra o real à parte. De biblioteca nova, teste o comportamento do qual você depende.
**Porque**: o serviço externo traz custo e falha alheia; dublê nunca conferido envelhece calado.
**Fonte**: SWE at Google, cap. 13, "Faking", e cap. 14, "Reducing the size of your SUT" e "Record/replay proxies"; Fowler, PEAA, cap. 18, p. 466–470 e 504–505; Martin, Código Limpo, cap. 8, p. 115–118 (biblioteca).

### Tire a regra de trás da tela `regra-fora-da-tela`
**Faça**: deixe a tela sem decisão e teste a regra por baixo dela. Nos poucos testes de tela, ponha seletores e cliques num objeto da página.
**Porque**: a tela muda por motivos que não são a regra.
**Não vale quando**: o que se testa é a própria interface.
**Fonte**: Martin, Clean Coder, cap. 7, p. 109–110; Martin, Arquitetura Limpa, caps. 23 e 28, p. 228–232 e 262–266; Aniche, Testes Automatizados, cap. 5, p. 118–129.

## TDD e passo

### Escreva o teste antes quando houver dúvida `teste-antes`
**Faça**: comece pelo teste em correção de bug e quando a lógica ou a interface estiver em aberto. Um teste por vez: falha, passa, arruma.
**Porque**: o teste é o primeiro cliente do código, e mudar a interface ainda é barato.
**Não vale quando**: é adaptador fino de infraestrutura; escreva o teste logo depois.
**Fonte**: Aniche, TDD, caps. 5, 10 e 11, p. 53–54, 127, 131–132; Beck, "Canon TDD" (2023).
**Divergência**: Martin quer teste antes quase sempre (Clean Coder, p. 79–84); Ousterhout só em bug (19.4). Ficou o que todos sustentam: o teste chega junto. Com agente de IA, Böckeler (2026) não viu ganho no ritual, em amostra pequena.

### Ajuste o passo ao risco `passo-ao-risco`
**Faça**: passo curto na dúvida, maior quando tudo vai bem. Vermelho inesperado sem causa óbvia: volte ao último verde e divida.
**Porque**: com passo curto, a causa da falha está no que acabou de mudar.
**Fonte**: Aniche, TDD, cap. 4, p. 35–45; Fowler, Refatoração, caps. 4 e 5, p. 134–135 e 146.

### Veja o teste falhar `ver-falhar`
**Faça**: rode o teste novo antes do código, ou estrague o código de propósito, e confira que ele falha pelo motivo certo.
**Porque**: teste que nunca falhou pode não testar nada.
**Fonte**: Fowler, Refatoração, cap. 4, p. 133–143; Aniche, TDD, caps. 4 e 11, p. 44 e 135; Hunt e Thomas, Programador Pragmático, Dica 64, p. 266.

### Leia o teste difícil como aviso de desenho `teste-dificil`
**Faça**: se o cenário é enorme, há dublês demais ou dá vontade de testar método privado, reveja a classe antes de forçar o teste.
**Porque**: costuma ser sinal de responsabilidade demais ou acoplamento.
**Não vale quando**: a dificuldade vem da infraestrutura. É indício: confirme no código.
**Fonte**: Aniche, TDD, caps. 5, 7 e 8, p. 55–56, 84 e 106–107; Martin, Ágil Limpo, cap. 5, p. 159–160.

### Trate o vermelho sem enfraquecer o teste `vermelho-honesto`
**Faça**: conserte ou reverta logo. Não apague, pule nem afrouxe asserção para passar, nem copie para o esperado o valor que o código deu. Se o teste parece errado, diga e pergunte.
**Porque**: o teste deixa de conferir o código e passa a repeti-lo.
**Não vale quando**: o comportamento mudou de propósito; aí mude o teste e avise. No teste de caracterização, fixar o valor atual é o objetivo.
**Fonte**: Beck, "Canon TDD" (2023) e "Beyond the Vibes" (2025); Martin, Ágil Limpo, cap. 4, p. 146–149; SWE at Google, cap. 12, "Strive for Unchanging Tests".

## Escrita do teste

### Prove um comportamento por teste, e diga qual no nome `um-comportamento`
**Faça**: separe preparação, ação e verificação. O nome diz situação e resultado esperado; se pede "e", talvez sejam dois testes.
**Porque**: no relatório de falha, muitas vezes só o nome aparece.
**Fonte**: SWE at Google, cap. 12, "Test Behaviors, Not Methods"; Martin, Código Limpo, cap. 9, p. 124–131; Aniche, TDD, cap. 6, p. 61–62.
**Divergência**: há quem peça um assert por teste; Martin e Aniche aceitam vários sobre o mesmo conceito.

### Afirme o resultado inteiro, com valor literal `resultado-inteiro`
**Faça**: escreva o esperado à mão, sem recalculá-lo como o código faz. Em lista, confira o conteúdo, não só o tamanho. Use asserção que mostre esperado e obtido.
**Porque**: esperado recalculado repete o erro do código.
**Fonte**: SWE at Google, cap. 12, "Don't Put Logic in Tests" e "Write Clear Failure Messages"; Aniche, TDD, cap. 6, p. 67–69.

### Teste pela interface pública `interface-publica`
**Faça**: chame como o usuário do módulo chama e verifique o que ele observa. Numa refatoração pura, os testes não mudam.
**Porque**: teste preso ao interior quebra sem haver defeito.
**Não vale quando**: em código legado não há outro caminho; Feathers aceita tornar o método público e tratar o incômodo como sinal de classe a extrair.
**Fonte**: SWE at Google, cap. 12, "Test via Public APIs"; Aniche, TDD, cap. 7, p. 79–80; Feathers, Código Legado, cap. 10, p. 133–137.

### Prefira teste claro a teste sem repetição `teste-claro`
**Faça**: cada teste monta o próprio estado e não depende de ordem. Deixe no corpo todo valor que explica o resultado e evite `if` e laço. Leve para builder ou função auxiliar só a montagem irrelevante.
**Porque**: ninguém testa o teste; ele precisa estar certo à primeira leitura.
**Fonte**: SWE at Google, cap. 11, "Properties common to all test sizes", e cap. 12, "DAMP, Not DRY"; Aniche, TDD, cap. 6, p. 58–64.
**Divergência**: Aniche centraliza mais a montagem; vale a clareza, e só o detalhe irrelevante sai do corpo.

## Dublês

### Use o objeto real; dublê só na fronteira `objeto-real`
**Faça**: mantenha reais entidades, valores e dependências rápidas e determinísticas. Troque o que é lento, instável ou externo, nesta ordem: fake, stub, verificação de chamada.
**Porque**: dublê copia o contrato à mão e pode mentir.
**Fonte**: SWE at Google, cap. 13, "Real Implementations" e "Faking"; Aniche, TDD, cap. 10, p. 121–123; Aniche, Testes Automatizados, cap. 3, p. 83–84.
**Divergência**: o estilo londrino isola cada classe com mocks; ficou o real porque o mock prende o teste à implementação.

### Verifique o estado, não a chamada `estado-nao-chamada`
**Faça**: afirme o resultado observável. Verifique chamada só quando ela é o efeito (enviar, salvar) e não há real nem fake viável, ou quando a contagem é o comportamento. Confira só os argumentos relevantes.
**Porque**: chamada feita não prova que funcionou.
**Fonte**: SWE at Google, cap. 12, "Test State, Not Interactions", e cap. 13, "Interaction Testing".
**Divergência**: Aniche usa verificação de chamada com mais liberdade para efeitos (Testes Automatizados, cap. 3, p. 63–77).

### Receba relógio, rede e banco de fora `dependencia-de-fora`
**Faça**: passe por construtor ou parâmetro o que faz E/S ou lê a hora; evite chamada estática a isso dentro da regra.
**Porque**: sem ponto de troca, o teste depende do ambiente.
**Fonte**: Aniche, TDD, cap. 8, p. 94–95 e 102–103; Aniche, Testes Automatizados, cap. 3, p. 77–83; SWE at Google, cap. 13, "Seams".

## Saúde da suíte

### Separe a suíte rápida da lenta `suite-rapida`
**Faça**: teste de unidade sem banco, rede, disco nem configuração especial, rodado a cada mudança. O lento roda à parte, com dono.
**Porque**: suíte lenta deixa de ser rodada.
**Fonte**: Feathers, cap. 2, p. 12–14 (já achava 1/10 s lento por teste); SWE at Google, cap. 11, "Test Size", e cap. 14, "Owning Large Tests".

### Conserte o teste instável na causa `teste-instavel`
**Faça**: procure relógio, ordem, estado compartilhado, rede e concorrência. Troque pausa fixa por espera de condição com prazo. Código concorrente: rode muitas vezes, variando a ordem das threads. Se precisar desligar, registre motivo e dono.
**Porque**: repetir até passar esconde a causa e ensina a ignorar falhas.
**Fonte**: SWE at Google, cap. 11, "Flaky Tests Are Expensive", cap. 14, "Driving out flakiness", e cap. 23, "CI Challenges"; Martin, Código Limpo, cap. 13, p. 180–184.

### Use cobertura para achar buraco, não como meta `cobertura-como-mapa`
**Faça**: procure código importante sem teste. Para saber se os testes pegam erro, altere o código de propósito (mutação) e veja se algum falha.
**Porque**: cobertura conta linha executada, não resultado conferido.
**Fonte**: Fowler, Refatoração, cap. 4, p. 143–144; SWE at Google, cap. 11, "A Note on Code Coverage"; Böckeler, "TDD inside the agent loop" (2026), para mutação.
**Divergência**: Martin exige 100% no Clean Coder (p. 13–14), mas no Ágil Limpo aceita cerca de 85% e pede para não reprovar o build por isso (p. 157–159).

## Bug e código legado

### Reproduza o bug num teste antes de corrigir `bug-no-teste`
**Faça**: escreva o teste que falha por causa do bug, corrija e veja passar. Depois teste mais em volta.
**Porque**: teste escrito depois pode nem acionar o bug, e bugs andam em grupo.
**Fonte**: Ousterhout, seção 19.4, pdf 180–181; Fowler, Refatoração, cap. 4, p. 133–143; Martin, Código Limpo, cap. 17, T6, p. 310.

### Fixe o comportamento atual antes de mudar código sem teste `caracterizacao`
**Faça**: escreva uma asserção que vai falhar, deixe a falha mostrar o valor real e fixe esse valor. Se parecer bug, marque como suspeito e pergunte.
**Porque**: em produção, alguém pode depender do que o código faz hoje.
**Não vale quando**: o sistema nunca foi implantado; aí corrija o bug achado.
**Fonte**: Feathers, caps. 2 e 13, p. 9–19 e 177–187; Aniche, TDD, cap. 11, p. 138.

### Ponha o teste onde o efeito aparece `teste-no-efeito`
**Faça**: siga o que a mudança afeta (retorno, parâmetro alterado, global) até um ponto que concentre os efeitos e teste ali.
**Porque**: um ponto cobre várias mudanças sem quebrar toda dependência.
**Não vale quando**: a área já foi conquistada; troque por testes de unidade.
**Fonte**: Feathers, caps. 11 e 12, p. 147–175.

### Sem como testar o antigo, teste o novo à parte `teste-a-parte`
**Faça**: escreva a lógica em método ou classe nova, com teste, e só a chame do código antigo.
**Porque**: o código novo não aumenta a parte sem teste.
**Não vale quando**: dá para pôr o antigo em teste; prefira isso.
**Fonte**: Feathers, caps. 6 e 8, p. 57–75 e 85.

### Quebre dependência em passos mecânicos `quebra-mecanica`
**Faça**: tente criar a classe num teste; os erros mostram o que prende. Antes de haver teste, só o mínimo para testar: uma coisa por vez, copiando assinaturas sem mudá-las. Aceite código um pouco mais feio e limpe depois.
**Porque**: esse passo é feito sem rede.
**Fonte**: Feathers, Apresentação e caps. 2, 9, 23 e 25, p. ix, 16–19, 103–104, 293–300 e 305.

| Técnica (Feathers, cap. 25) | Quando usar |
|---|---|
| Parametrizar Construtor (p. 355) | o construtor cria o colaborador incômodo |
| Parametrizar Método (p. 359) | o método cria o objeto que se quer trocar |
| Extrair Interface (p. 339) | falta um tipo para o dublê; das mais seguras |
| Adaptar Parâmetro (p. 306) | o parâmetro é difícil de simular e extrair interface não serve |
| Extrair e Sobrescrever Chamada (p. 327) | o problema é uma única chamada estática ou global |
| Criar Subclasse e Sobrescrever Método (p. 376) | basta anular ou observar um método no teste |
| Expor Método Estático (p. 324) | a classe não instancia e o método não usa a instância |
| Extrair Objeto Método (p. 310) | método longo que usa a instância, numa classe que não instancia no teste |
| Introduzir Método de Escrita Estático (p. 348) | singleton impede o teste; restaure o estado ao fim |
