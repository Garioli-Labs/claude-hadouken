# Código: escrever, tratar erros e refatorar

Abra ao escrever ou revisar função, nome, comentário, parâmetro, condicional, estado ou erro, e antes de refatorar.

## Função

### Extraia por intenção, não por tamanho `extrair-intencao`
**Faça**: extraia o trecho que exige esforço para entender, se ele tem um nome que diz o quê e pode ser lido sem conhecer quem o chama. Mantenha um só nível de detalhe por função e a auxiliar abaixo de quem a chama.
**Porque**: o leitor segue pela intenção e só abre o corpo quando precisa.
**Não vale quando**: o nome não diz mais que o próprio código.
**Fonte**: Fowler, Refatoração 2ª ed., cap. 6, p. 149–152; Ousterhout, Philosophy 2ª ed., seção 9.7, p. pdf 90–92; Martin, Código Limpo, cap. 3, p. 35–37, e cap. 5, p. 77–84.
**Divergência**: Martin (p. 34) quer até umas 20 linhas, mas admite não ter pesquisa; Fowler e Ousterhout não decidem por linhas, então tamanho é só sinal.

### Junte funções que só se entendem juntas `juntar-funcoes`
**Faça**: se é preciso abrir duas funções para entender uma, ou se uma só repassa a chamada, junte-as ou mude a fronteira.
**Porque**: cada divisão cria uma interface a mais para aprender.
**Não vale quando**: o repasse escolhe entre implementações ou implementa uma interface comum.
**Fonte**: Ousterhout, seções 7.1, 7.2 e 9.7, p. pdf 67–70 e 92–94; Fowler, cap. 6 "Internalizar função", p. 159–162.

### Agrupe parâmetros que andam juntos `agrupar-parametros`
**Faça**: procure o conceito que os une e crie um tipo; não passe o que a função obtém sozinha com facilidade.
**Porque**: lista longa confunde na chamada e tende a crescer.
**Não vale quando**: o objeto criaria uma dependência indesejada entre módulos.
**Fonte**: Fowler, caps. 3, 6 e 11, p. 111, 185–190 e 375–378; Aquiles, Desbravando SOLID, seção 4.10, p. 104–109; Martin, Código Limpo, cap. 3, p. 39–42.
**Divergência**: só Martin dá limite (evitar três, não usar mais); os outros não fixam número.

### Dê uma função a cada modo, em vez de flag `sem-flag`
**Faça**: troque o booleano literal que muda o fluxo por funções com nomes próprios.
**Porque**: `true` na chamada não diz o que faz.
**Não vale quando**: o valor é dado que circula pelo programa, não um literal de controle.
**Fonte**: Fowler, cap. 11, p. 365–370; Martin, Código Limpo, cap. 3, p. 40–41.

## Nomes

### Escolha o nome preciso e renomeie ao aprender `nome-preciso`
**Faça**: o nome, lido sozinho, deve sugerir o que a coisa é ou faz, inclusive o efeito colateral; quanto maior o alcance, mais descritivo. Achou melhor, renomeie.
**Porque**: nome vago causa erro; nome difícil de achar costuma indicar desenho confuso.
**Não vale quando**: a variável vive em poucas linhas; aí `i` basta.
**Fonte**: Ousterhout, cap. 14, p. pdf 142–147; Fowler, caps. 3 e 6, p. 108 e 182–183; Martin, Código Limpo, cap. 2, p. 18–23.

### Use um termo por conceito `um-termo`
**Faça**: siga o vocabulário do projeto e do negócio; não use dois termos para a mesma ideia nem o mesmo termo para duas. Corte sufixos vazios como `Data` e `Info`.
**Porque**: o leitor reaproveita o que já aprendeu e não supõe diferença onde não há.
**Fonte**: Martin, Código Limpo, cap. 2, p. 19–21 e 26; Ousterhout, seções 14.4 e 14.5, p. pdf 147–149; Evans, DDD Reference, p. 3–4.

## Comentários

### Comente o porquê `comentar-porque`
**Faça**: registre motivo, restrição, unidade, limite ou dúvida que o código não mostra. Se o comentário só explica o que o bloco faz, tente antes extrair ou renomear.
**Porque**: comentário que repete o código não informa e envelhece.
**Fonte**: Fowler, cap. 3, p. 124–125; Ousterhout, cap. 13, p. pdf 121–127 e 136–137; Hunt e Thomas, Programador Pragmático 1ª ed., seção 44, p. 270–273.
**Divergência**: Martin vê comentário como fracasso (p. 54), Ousterhout como parte do desenho; ambos aceitam o porquê.

### Documente o contrato da API pública `contrato-documentado`
**Faça**: descreva comportamento, argumentos, retorno, efeitos, erros e pré-condições, sem contar como funciona por dentro.
**Porque**: a assinatura não diz tudo o que o chamador precisa saber.
**Fonte**: Ousterhout, seção 13.5, p. pdf 129–136; SWE at Google, cap. 10, "Reference Documentation"; Martin, Código Limpo, cap. 4, p. 55–59.

### Atualize o comentário junto e apague código morto `comentario-em-dia`
**Faça**: no diff, corrija o comentário que a mudança invalidou; remova código comentado ou sem uso.
**Porque**: comentário falso engana, e o controle de versão guarda o que saiu.
**Fonte**: Ousterhout, seções 16.2 a 16.5, p. pdf 159–163; Martin, Código Limpo, cap. 17, p. 282–288; Fowler, cap. 8, p. 286–288.

## Condicionais

### Trate o caso raro com guarda e nomeie a condição `guarda`
**Faça**: saia cedo nos casos excepcionais e deixe o caminho principal sem aninhamento; dê nome à condição composta.
**Porque**: a guarda mostra o que é exceção; o nome, o motivo do teste.
**Não vale quando**: os dois ramos são comportamento normal; use `if/else`.
**Fonte**: Fowler, cap. 10, p. 310–322; Martin, Código Limpo, cap. 17 (G28), p. 297.

### Concentre num só lugar a variação por tipo `variacao-num-lugar`
**Faça**: se a mesma decisão por tipo se repete em vários pontos, leve-a para polimorfismo ou para um registro de tratadores.
**Porque**: cada caso novo obrigaria a achar todas as cópias.
**Não vale quando**: a condicional é única e simples; a maioria pode ficar.
**Fonte**: Fowler, caps. 3 e 10, p. 118 e 322–340; Aniche, OO e SOLID para Ninjas, p. 21 e 50–54; Richards e Ford, Fundamentals, cap. 12, p. pdf 242–249.
**Divergência**: Martin (p. 295) suspeita de todo `switch`; Fowler discorda de trocar todos.

### Faça o caso normal absorver as bordas `bordas-no-normal`
**Faça**: antes de mais um `if`, procure uma representação em que vazio, ausente ou limite siga o fluxo comum, como lista vazia ou objeto de caso especial.
**Porque**: some a checagem repetida em cada chamador.
**Não vale quando**: os casos têm sentidos diferentes, como ausente e desconhecido.
**Fonte**: Ousterhout, seção 6.8, p. pdf 64–65; Fowler, cap. 10, p. 340–353; Fowler, PEAA, cap. 18, p. 496–497.

## Estado e dados

### Reduza o alcance do estado mutável `menos-estado`
**Faça**: evite global mutável, calcule o derivável e torne imutável o que não muda por natureza; o resto fica atrás de funções.
**Porque**: quanto maior o alcance, mais difícil saber quem alterou.
**Não vale quando**: a mutação é local, ou o conceito muda por natureza, como um pedido.
**Fonte**: Fowler, caps. 3, 6 e 9, p. 111–113, 177–182 e 297–305; Aniche, OO e SOLID, seção 8.6, p. 113–115; Martin, Arquitetura Limpa, cap. 6, p. 71–78.

### Separe pergunta de comando `pergunta-ou-comando`
**Faça**: evite função que responde e também altera estado observável; se houver efeito, ponha-o no nome.
**Porque**: a consulta pode ser chamada e movida sem medo.
**Não vale quando**: o efeito não é observável, como cache; Fowler não a segue sempre.
**Fonte**: Fowler, cap. 11, p. 358–361; Martin, Código Limpo, cap. 3, p. 43–45.

### Ponha a decisão junto dos dados `decisao-com-dados`
**Faça**: em vez de ler o estado de um objeto para decidir por ele, peça a operação ao objeto; não crie setter sem motivo.
**Porque**: a regra fica num lugar só, e a mudança não se espalha.
**Não vale quando**: é leitura para exibição ou estrutura de dados simples.
**Fonte**: Aniche, OO e SOLID, cap. 5, p. 57–71; Fowler, cap. 3, p. 115–116; Martin, Código Limpo, cap. 6, p. 97–99.

### Crie objetos já válidos e tipos para valores com regra `nasce-valido`
**Faça**: exija no construtor o obrigatório; dê tipo próprio a dinheiro, período ou código com validação.
**Porque**: evita estado incompleto e troca de argumentos parecidos.
**Não vale quando**: o tipo extra complica algo que um texto resolve.
**Fonte**: Aniche, OO e SOLID, cap. 8, p. 99–111; Fowler, cap. 7, p. 221–226; Fowler, PEAA, cap. 18, p. 486–491.

## Erros

### Elimine o caso de erro antes de tratá-lo `eliminar-erro`
**Faça**: tente redefinir a operação para que a situação seja normal, ou resolva a falha dentro do módulo.
**Porque**: cada exceção exposta cobra tratamento de todos os chamadores.
**Não vale quando**: o chamador precisa saber da falha para agir certo.
**Fonte**: Ousterhout, cap. 10, p. pdf 95–103 e 108–109.

### Devolva ausência esperada como valor `ausencia-como-valor`
**Faça**: busca sem resultado volta como vazio, opcional ou caso especial, não como `null` solto; exceção fica para o que não devia ocorrer.
**Porque**: `null` esquecido falha longe da origem.
**Não vale quando**: a ausência viola o que a rotina podia supor; aí é exceção.
**Fonte**: Hunt e Thomas, seção 24, p. 147–150; Martin, Código Limpo, cap. 7, p. 109–112; Aniche, OO e SOLID, seção 8.3, p. 108–109.

### Falhe cedo e com contexto `falhar-cedo`
**Faça**: diante de estado impossível, pare e diga a operação, o esperado e o obtido; não engula o erro. Asserção cobre só pressuposto interno; dado de fora se valida.
**Porque**: seguir com dado suspeito causa mais estrago que parar.
**Não vale quando**: há recurso a liberar antes de parar.
**Fonte**: Hunt e Thomas, seções 22 e 23, p. 142–147; Martin, Código Limpo, cap. 7, p. 107; Fowler, cap. 10, p. 353–356.

### Trate o erro longe do caminho principal `erro-longe`
**Faça**: separe a função que faz o trabalho da que trata a falha; se vários pontos reagem igual, deixe subir até um tratador comum. Traduza os erros de biblioteca na fronteira.
**Porque**: a lógica fica legível e a resposta ao erro não se repete.
**Não vale quando**: o erro é frequente e subir encarece a recuperação.
**Fonte**: Martin, Código Limpo, caps. 3 e 7, p. 45–47 e 103–109; Ousterhout, seção 10.7, p. pdf 103–107.

### Libere o recurso onde ele foi aberto `liberar-onde-abriu`
**Faça**: abra e feche arquivo, conexão, transação ou trava no mesmo bloco, com liberação garantida em caso de erro.
**Porque**: separados, uma mudança de regra pula o fechamento.
**Não vale quando**: a posse passa adiante; declare então quem libera.
**Fonte**: Hunt e Thomas, seção 25, p. 151–158.

## Repetição e convenção

### Una conhecimento repetido, não texto parecido `unir-conhecimento`
**Faça**: num módulo, regra de negócio tem um só lugar já na segunda cópia; código só parecido espera a terceira. Se a abstração passar a exigir um `if` por chamador, desfaça.
**Porque**: regra em dois lugares diverge, e abstração errada prende casos distintos.
**Não vale quando**: as cópias mudam por motivos diferentes, ou um pouco de repetição deixa o teste mais claro.
**Fonte**: Hunt e Thomas, Programador Pragmático 2ª ed., tópico 9, p. 3–7 do trecho; Fowler, caps. 2 e 8, p. 78 e 264–271; Martin, Arquitetura Limpa, cap. 16, p. 172–173.
**Divergência**: em Código Limpo (p. 167–169) Martin remove até a repetição pequena.

### Siga a convenção local e deixe a ferramenta formatar `convencao-local`
**Faça**: imite o arquivo e o projeto; use o formatador deles; não traga estilo novo sem migrar o resto. Evite construção que surpreenda o leitor.
**Porque**: ter uma resposta única vale mais que qual ela é.
**Fonte**: SWE at Google, cap. 8, "Be consistent" e "Avoid error-prone and surprising constructs"; Ousterhout, caps. 17 e 18, p. pdf 165–175; Martin, Código Limpo, cap. 5, p. 75–76 e 89.

## Refatorar

### Refatore em passos pequenos, com testes verdes `passos-pequenos`
**Faça**: rode os testes a cada passo; se falhar e a causa não for óbvia, volte ao último verde e reduza o passo. Sem testes, fixe antes o comportamento atual.
**Porque**: o erro fica no último passo, fácil de achar.
**Não vale quando**: sem testes, só cabem refatorações automáticas seguras ou o mínimo para conseguir testar.
**Fonte**: Fowler, caps. 2 e 4, p. 71–72, 90–93 e 134–135; Feathers, Código Legado, cap. 13, p. 177–187.

### Separe arrumação de mudança de comportamento `arrumar-separado`
**Faça**: em cada passo, ou muda a estrutura ou muda o que o programa faz. Commits separados são recomendados.
**Porque**: se algo quebra, sabe-se que tipo de mudança causou.
**Fonte**: Fowler, cap. 2, p. 73 e 81–82; Beck, Tidy First?, "Separate Tidying" (via notas de pkardas); Hunt e Thomas, seção 33, p. 206–211.
**Divergência**: Fowler não está convencido de separar commits; por isso a regra é separar o passo.

### Arrume o que a tarefa toca `arrumar-o-tocado`
**Faça**: antes da mudança, arrume só o que a torna mais fácil; ao passar, melhore algo pequeno. O que for longo, anote.
**Porque**: a arrumação se paga na mudança que facilita.
**Não vale quando**: ninguém precisa mudar nem entender o código feio.
**Fonte**: Fowler, cap. 2, p. 78–85; Beck, "30% Tidying?" e "Tidying Versus Sooner"; Martin, Código Limpo, cap. 1, p. 14.
**Divergência**: refatoração como fase própria é rara para Fowler (p. 81) e nunca para Martin (Ágil Limpo, p. 163–164).

### Migre interface publicada em paralelo `migrar-em-paralelo`
**Faça**: crie a nova, faça a antiga delegar a ela, migre os chamadores e só então remova a antiga.
**Porque**: nada quebra no meio do caminho.
**Não vale quando**: você controla todos os chamadores e troca tudo de uma vez.
**Fonte**: Fowler, cap. 6, p. 171–174; Beck, "Tidying: New Interface, Old Implementation".

## Do sinal à refatoração

Nomes e páginas de Fowler, Refatoração 2ª ed. Linhas com * são aproximação nossa: o livro não trata essas medidas. Leia o código antes de aplicar.

| Sinal | Refatoração | p. |
|---|---|---|
| Função longa | Extrair função; antes, Substituir variável temporária por consulta | 149–159; 226–230 |
| Função ou módulo com etapas distintas | Separar em fases | 200–206 |
| Complexidade* | Decompor condicional; Consolidar expressão condicional | 310–313; 313–316 |
| Complexidade por `switch` repetido* | Substituir condicional por polimorfismo | 322–340 |
| Checagem repetida de nulo ou valor especial | Introduzir caso especial | 340–353 |
| Aninhamento* | Substituir condicional aninhada por cláusulas de guarda | 316–322 |
| Laço que faz duas coisas | Dividir laço | 277–280 |
| Parâmetros que andam juntos | Introduzir objeto de parâmetros | 185–190 |
| Parâmetro que a função pode obter | Substituir parâmetro por consulta | 375–378 |
| Parâmetro de flag | Remover argumento de flag | 365–370 |
| Arquivo grande* ou classe grande | Extrair classe; Mover função | 230–233; 244–254 |
| Repetição | Extrair função; se só parecida, antes Deslocar instruções | 149–159; 271–277 |
| Repetição que só muda o valor | Parametrizar função | 361–365 |
