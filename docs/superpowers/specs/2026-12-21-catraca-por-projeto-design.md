# Catraca de qualidade por projeto — desenho

Data: 21/12/2026. Estado: rascunho para aprovação.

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

1. **Arquivos no projeto (escolhida).** Um comando grava no projeto a CI,
   a configuração das ferramentas, o medidor e a base. O projeto não
   depende do Hadouken nem do repositório dele para rodar, e um projeto
   privado continua privado. Atualizar é rodar o comando de novo.
2. CI central no repositório do Hadouken: atualiza tudo de uma vez, mas
   prende o projeto de terceiros à versão e à disponibilidade do Hadouken.
   Descartada porque o recurso é para estranhos.
3. Serviço externo de qualidade de código: manda o código para fora e
   costuma ser pago. Descartada.

## Objetivos (esta entrega)

1. **Comando de instalação** na skill nova `hadouken-kit:catraca`. Ele
   detecta a linguagem e o que o projeto já tem (CI do GitHub, linter,
   pasta de testes), mostra à pessoa o que vai gravar e grava:
   - `.catraca/package.json` e `package-lock.json`, com as ferramentas em
     versão exata;
   - `.catraca/eslint.config.mjs`;
   - `.catraca/medir.mjs`;
   - `.catraca/base.json`, a medida do código de hoje;
   - `.github/workflows/catraca.yml`;
   - `.catraca/node_modules` no `.gitignore`.
2. **Linguagem da v1: JavaScript e TypeScript** (`.js`, `.mjs`, `.cjs`,
   `.jsx`, `.ts`, `.tsx`). O medidor tem uma divisa por linguagem: cada
   linguagem devolve `{arquivo: {regra: contagem}}`, e o resto (comparar,
   gravar, relatar) é comum.
3. **Medidas.**
   - As da 0.8.3: complexidade ciclomática e cognitiva acima de 20,
     função com mais de 80 linhas, mais de 5 parâmetros, mais de 4 níveis
     de aninhamento, as regras recomendadas do ESLint e linhas repetidas
     (jscpd).
   - Duas novas:
     - `arquivo-grande`: 1 por arquivo com mais de 400 linhas de código.
       A medida é contagem e não tamanho bruto, para que acrescentar uma
       linha a um arquivo grande não barre o PR.
     - `testes`: o número de testes de cada arquivo de teste. Os
       arquivos de teste são `*.test.*`, `*.spec.*` e os que estão em
       `test/`, `tests/` e `__tests__/`. Contam as chamadas `test(`,
       `it(` e `Deno.test(`. É a única medida em que cair é piorar.
4. **Veredito.**
   - Piorou: a CI fica vermelha e lista `arquivo: regra antes → agora`.
   - Melhorou: a CI fica verde e avisa que basta gravar a base para
     travar a melhora.
   - Igual: verde.
   - A catraca do próprio Hadouken mantém "melhorou = vermelho" com a
     opção `--exigir-gravar`.
5. **Aceitar do seu jeito** é um comando só,
   `node .catraca/medir.mjs --gravar`. A base muda no PR e fica à vista
   na revisão. Ao barrar, a skill mostra as duas saídas lado a lado:
   corrigir, que é a recomendação, ou aceitar.
6. **Aviso na sessão.** Um gancho `PostToolUse` com `if: Bash(git commit*)`
   só dispara a medida em segundo plano e sai em menos de 50 ms. A medida
   leva uns 10 s e grava o resultado no estado do Hadouken. No próximo
   pedido, se piorou, uma linha vai só ao usuário (`systemMessage`) e
   nunca ao Claude.
   - Só age se `.catraca/node_modules` já existe.
   - Nunca instala nada, nunca bloqueia o commit, nunca chama modelo.
   - Medida que falha ou passa de 60 s é descartada em silêncio.
7. **Regra na main é passo à parte.** O comando oferece e só cria o
   ruleset com o "sim" da pessoa, via `gh`, e só se a pessoa for dona ou
   administradora do repositório.
8. **Uma fonte só do medidor.** O `medir.mjs` passa a morar na skill. A
   CI do Hadouken roda a cópia da skill, e o jscpd não vê duas cópias.

9. **Configuração por projeto** em `.catraca/config.json`, criada pelo
   comando a partir do que ele detecta e editável pela pessoa. Ela guarda
   as pastas medidas, as exclusões (sempre `node_modules`, `dist`,
   `build`, `coverage`, `vendor` e o que o `.gitignore` já ignora) e os
   limiares. O Hadouken passa a usar a mesma estrutura: `.github/qualidade/`
   vira `.catraca/`, com a configuração dele.
10. **Quem aceita uma piora é a pessoa.** O Claude pode propor o
    `--gravar`, mas um gancho `PreToolUse` pede a confirmação da pessoa
    (`ask`) antes de rodar. É um clique: ela escolhe sem travar o
    trabalho, e o agente não consegue liberar a própria piora. Na CI, o job
    compara a base do PR com a da branch de destino e lista no resumo
    "pioras aceitas neste PR", para quem revisa ver.
11. **Arquivo renomeado ou movido.** Antes de comparar, o medidor casa os
    nomes antigos com os novos pela detecção de renomeação do git
    (`git diff -M`, a partir da branch de destino na CI e do último commit
    na sessão). Renomear não conta como piora. Um arquivo dividido em
    outros só piora se a soma das contagens subir.
12. **Contagem de testes.** Conta `test(`, `it(`, `test.only(` e `it.only(`,
    além de `test.each` e `it.each` (1 cada). Não contam `.skip`, `.todo`,
    `xit`, `xtest` nem `describe`. É feita por análise léxica, sem
    comentários nem strings. Desligar um teste derruba a contagem.
13. **Rodar o comando de novo.**
    - Troca: o medidor, a configuração do ESLint, o `package.json` e o
      lockfile.
    - Preserva: a base e o `config.json`.
    - O workflow só é trocado se ainda for igual ao gerado, conferido por
      uma marca no próprio arquivo. Se a pessoa o editou, o comando mostra
      a diferença e pergunta.
    - Se a versão nova das ferramentas mudar as contagens, o comando
      mostra o que mudou e pergunta antes de regravar a base.
    - O lockfile vai pronto dentro da skill, então todo projeto instala as
      mesmas versões.

## Não objetivos

- Outras linguagens (Python com ruff, Rust com clippy, C# com analisadores
  .NET, Go): entram depois pela divisa, uma por versão.
- Dicas por tipo de projeto com os recursos pouco usados da Anthropic:
  ficam para a segunda entrega, com desenho próprio.
- Skills de terceiros novas no kit: contraria o kit enxuto de 19/12 e é
  uma pergunta à parte. Esta entrega só aponta para as que já estão no kit:
  - `mattpocock-skills:codebase-design`, quando sobe complexidade ou
    arquivo-grande;
  - `mattpocock-skills:tdd` e `hadouken-kit:mutacao`, quando cai
    `testes`;
  - `mattpocock-skills:code-review`, na revisão do PR.
- CI fora do GitHub (GitLab, Bitbucket): o medidor roda em qualquer lugar,
  mas o workflow gerado é só do GitHub.

## Antiobjetivos

- Travar o commit local ou a sessão.
- Mexer em configuração de repositório sem o "sim" da pessoa.
- Mandar código para serviço externo.
- Gastar tokens: nada chama modelo. Quando barra, o Claude só lê a
  saída da CI se a pessoa pedir.
- Instalar dependência no núcleo do plugin.

## Restrições

- O repositório é público: nenhum nome, dado ou número de projeto de
  usuário em spec, teste, commit ou wiki.
- Workflow gerado:
  - ações com SHA fixo;
  - `permissions: contents: read`;
  - `npm ci --prefix .catraca --ignore-scripts --no-audit --no-fund`;
  - Node 24.
- Medida em até cerca de 10 s num projeto médio. Um teste mede o tempo
  sobre o próprio Hadouken.
- Testes verdes no Windows e no WSL, com Node 20 e 24, antes do push.
  Versão nova do plugin (0.8.4) e do kit (1.6.0).

## O que fica com quem constrói

- Como detectar TypeScript e ligar o parser `typescript-eslint`, em versão
  exata.
- O texto exato das mensagens, curto e com a recomendação primeiro.
- Onde o gancho grava o resultado, sempre dentro da pasta de estado do
  Hadouken.
