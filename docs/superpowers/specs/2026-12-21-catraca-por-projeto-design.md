# Catraca de qualidade por projeto — desenho

Data: 21/12/2026. Estado: rascunho para aprovação (revisão 2: automática, medidor próprio).

## Intenção

Um recurso público do Hadouken para qualquer pessoa, em qualquer projeto
dela: o código escrito com o Claude não pode piorar sem que ela veja e
decida. A pessoa sempre escolhe entre o que o Hadouken recomenda e fazer
do jeito dela, e o projeto nunca fica travado esperando o Hadouken. Tem
que ser rápido de instalar, sem configuração manual, e se ajustar ao
projeto.

A catraca do próprio Hadouken (PRs #29 e #30) é o protótipo: mede por
arquivo e por regra, compara com uma base versionada, barra no PR o que
piora e guarda o que melhora.

## Por que "não piorar" e não limite fixo

- Nenhum limite numérico de tamanho ou complexidade de função aparece em
  duas fontes independentes. Ousterhout critica limite arbitrário, e
  Martin discorda dele
  ([APOSD vs. Clean Code](https://github.com/johnousterhout/aposd-vs-clean-code), 2024–2025).
  A catraca compara o projeto com ele mesmo, e o limite das regras serve de
  alarme, não de meta.
- Num experimento de um só app (150 mil linhas), arquivos menores
  derrubaram os tokens de entrada por mudança de um agente
  ([Edwards-Alexander, martinfowler.com](https://martinfowler.com/articles/exploring-gen-ai/refactoring-economic-benefit.html), 30/07/2026).
  O número exato é conferido na página antes de ir para a wiki.
- Agente fora do trilho apaga ou desliga teste
  ([Kent Beck](https://newsletter.kentbeck.com/p/augmented-coding-beyond-the-vibes), 25/06/2025).
- CI que barra regressão foi o que segurou 16 agentes em paralelo num
  projeto grande
  ([Carlini, Anthropic](https://www.anthropic.com/engineering/building-c-compiler), 05/02/2026).

## Abordagens

1. **Automática no núcleo, com medidor próprio (escolhida).** Quem
   instalou o Hadouken já quer a catraca, então ninguém precisa chamá-la.
   O medidor é do Hadouken, sem dependências e sem baixar nada. Ele
   compara cada commit com o anterior, sem base guardada e sem gravar nada
   no projeto. A barreira no PR é uma oferta de um clique.
2. Baixar ESLint, sonarjs e jscpd uma vez (cerca de 98 MB) para a pasta do
   Hadouken. A medida fica igual à da CI, mas exige internet e disco e
   cobre só JS e TS. Descartada pelo usuário.
3. Comando que grava `.catraca/` em cada projeto, com as ferramentas
   instaladas no projeto: exige que a pessoa chame, e ocupa 98 MB por
   projeto. Descartada.
4. CI central no repositório do Hadouken, ou serviço externo: prende o
   projeto de terceiros ao Hadouken, ou manda código para fora.
   Descartadas.

## Objetivos (esta entrega)

1. **Medidor próprio completo** em `src/catraca/`, sem dependências.
   - Tem um analisador léxico e sintático de verdade, com comentários,
     strings, template, regex, JSX e anotações de tipo do TypeScript.
   - Dá, por função: complexidade ciclomática (a regra `complexity` do
     ESLint), complexidade cognitiva (a regra S3776 do Sonar), linhas de
     código (sem linhas em branco nem comentários), parâmetros e
     aninhamento máximo.
   - Dá, por arquivo: linhas de código, número de testes e blocos
     repetidos, com o mesmo critério do jscpd (60 tokens).
   - Linguagens da v1: JS e TS (`.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`,
     `.tsx`). Cada linguagem entra por uma divisa e devolve as mesmas
     medidas. Python, Rust, C#, Go e Java vêm depois, uma por versão.
   - Fora do medidor: as regras de erro do ESLint (variável sem uso,
     comparação errada, código inalcançável). Elas exigem um analisador
     do tamanho do próprio ESLint e continuam no linter do projeto e na
     CI.
2. **Critério de completo.**
   - Num conjunto fixo de projetos JS e TS públicos, mais o próprio
     Hadouken, cada medida por função precisa bater com a da ferramenta de
     referência (ESLint, sonarjs e jscpd, nas versões do lockfile) em pelo
     menos 98% das funções.
   - Toda diferença que sobrar fica listada e explicada no teste.
   - O conjunto e as respostas de referência ficam gravados nos testes, e
     a comparação roda com as ferramentas só em desenvolvimento, nunca no
     plugin.
3. **Limiares, os mesmos da 0.8.3.**
   - Por função: complexidade acima de 20, cognitiva acima de 20, mais de
     80 linhas, mais de 5 parâmetros, aninhamento acima de 4.
   - Por arquivo: mais de 400 linhas de código.
   - Ficam em `catraca` no `config.json` do Hadouken, com opção de
     ajuste por projeto.
4. **Catraca automática na sessão.**
   - A cada pedido, o gancho `UserPromptSubmit` que já existe lê
     `.git/HEAD` e o ref: é leitura de arquivo, sem rodar git.
   - Se o HEAD mudou desde o último pedido, dispara a medida em segundo
     plano e sai na hora.
   - A medida pega os arquivos que mudaram entre o HEAD anterior e o novo
     (`git diff -M --name-status`) e mede cada um antes e depois
     (`git show`). Assim:
     - renomear não conta como piora;
     - arquivo dividido só piora se a soma subir;
     - as medidas são contagens acima dos limiares, e `testes` piora
       quando cai. Teste com `skip`, `todo`, `xit` ou `xtest` não conta.
   - No pedido seguinte, se piorou, uma linha vai só ao usuário
     (`systemMessage`), nunca ao Claude. Ela diz o arquivo, a medida
     (antes → agora) e a skill que ajuda, e só cita skill instalada:
     - complexidade, tamanho ou aninhamento:
       `mattpocock-skills:codebase-design`;
     - testes: `mattpocock-skills:tdd` ou `hadouken-kit:mutacao`.
   - Fica em silêncio quando: não há git, a linguagem não é medida, é
     commit de merge, a medida falha, ou passa de 20 s.
   - Nunca bloqueia, nunca chama modelo, nunca grava no projeto.
5. **Desligar:** `catraca: false` no `config.json` desliga em todos os
   projetos. Uma lista `catracaDesligada` desliga por projeto. Os dois
   ficam em `/hadouken:config`. Vem ligado.
6. **Barreira no PR, como oferta.**
   - Na primeira sessão num projeto com remoto no GitHub, uma linha ao
     usuário oferece o comando `/hadouken:catraca-ci`.
   - O comando grava `.catraca/medir.mjs` (o mesmo medidor, num arquivo só
     e sem dependências), `.catraca/base.json` e
     `.github/workflows/catraca.yml`.
   - Depois oferece, à parte e só com o "sim", a regra na main via `gh`.
   - Nunca grava no repositório sem o comando.
   - O veredito na CI:
     - piorou: vermelho, com `arquivo: medida antes → agora`;
     - melhorou: verde, com o aviso de que dá para travar com `--gravar`;
     - igual: verde.
   - Aceitar uma piora é `node .catraca/medir.mjs --gravar`. A CI compara
     a base do PR com a da branch de destino e lista no resumo "pioras
     aceitas neste PR".
   - Um gancho pede o clique do usuário antes de o Claude rodar
     `--gravar` ou editar `base.json`. É só um freio. A proteção de
     verdade é a lista no PR.
   - Rodar o comando de novo troca o medidor e só troca o workflow se ele
     ainda for igual ao gerado (há uma marca no arquivo). Preserva a base.
     Se a versão nova mudar a contagem, mostra a diferença e pergunta
     antes de regravar.
7. **O próprio Hadouken** mantém a catraca com ESLint e jscpd na CI, porque
   ela também serve de referência para o critério do item 2.

## Não objetivos

- Refazer as regras de erro do ESLint.
- Outras linguagens nesta versão.
- Dicas por tipo de projeto com os recursos pouco usados da Anthropic:
  segunda entrega, com desenho próprio.
- Skills de terceiros novas no kit: contraria o kit enxuto de 19/12.
  A catraca só cita as que já estão instaladas.
- CI fora do GitHub: o `medir.mjs` roda em qualquer lugar, mas só o
  workflow do GitHub é gerado.

## Antiobjetivos

- Travar commit, sessão ou PR sem que a pessoa tenha ligado a barreira.
- Gravar no repositório, ou mexer na configuração dele, sem o comando ou
  o "sim" da pessoa.
- Baixar ferramenta, mandar código para fora ou gastar tokens.
- Dependência no núcleo do plugin.

## Restrições

- O repositório é público: nenhum nome, dado ou número de projeto de
  usuário em spec, teste, commit ou wiki.
- Workflow gerado: ações com SHA fixo, `permissions: contents: read`,
  Node 24 e nenhum `npm install`.
- A medida de um commit comum (até 20 arquivos) leva menos de 2 s, e a do
  projeto inteiro no PR, menos de 10 s num projeto médio. Um teste mede o
  tempo sobre o próprio Hadouken.
- O peso do plugin continua dentro do limite de `peso-plugin.test.js`.
- Testes verdes no Windows e no WSL, com Node 20 e 24, antes do push.
  Versão nova do plugin: 0.9.0, porque é um recurso novo grande. O kit não muda.

## O que fica com quem constrói

- Que projetos públicos entram no conjunto de referência, desde que
  tenham licença permissiva e cubram JS, TS, JSX e testes.
- Como `/hadouken:catraca-ci` embute o medidor num arquivo só.
- O texto exato das mensagens, curto e com a recomendação primeiro.
- Onde o gancho grava o resultado, sempre dentro da pasta de estado do
  Hadouken.
