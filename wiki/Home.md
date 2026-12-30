# hadouken

[English](Home-en)

Plugin do Claude Code que mostra o consumo real (sessão de 5 horas, semana, semana do Fable, contexto e cache), avisa o Claude quando é hora de mudar de marcha e segura o despacho caro quando o consumo passa do ponto.

## Sumário

- [Barra de status](Barra-de-status)
- [Painel e janela do VS Code](Painel-e-janela-do-VS-Code)
- [Orca](Orca)
- [Zed](Zed)
- [Avisos e alertas](Avisos-e-alertas)
- [Guarda de consumo](Guarda-de-consumo), com as proteções que você liga e desliga e o roteamento
- [Relatório `/hadouken:consumo`](Relatorio-de-consumo)
- [Aprendizado](Aprendizado)
- [Limites e configuração](Limites)
- [hadouken-kit](Kit) e [hadouken-rea](REA)
- [Comandos](Comandos)
- [Boas práticas com o Claude](Boas-praticas)
- [Problemas comuns](Problemas-comuns), incluindo "atualizei e o plugin sumiu"
- Nesta página: [Instalação](#instalação), [Roteiro](#roteiro), [Notas de quebra da 0.8.0](#notas-de-quebra-da-080), [da 0.7.0](#notas-de-quebra-da-070), [da 0.6.0](#notas-de-quebra-da-060), [Contribuindo](#contribuindo) e [Licença](#licença)

## Por que existe

O Claude Code mostra os limites quando você pede (`/usage`). No resto do tempo você trabalha às cegas: descobre que a janela de 5 horas acabou quando ela acaba, e que a semana foi embora na quarta-feira.

Faltam duas coisas:

1. **Referência de ritmo.** "58 % da semana usada" é muito ou pouco? Depende de quantas horas da semana já passaram. O plugin calcula quanto você *deveria* ter usado num ritmo linear e compara.
2. **O Claude saber.** Se o Claude sabe que a janela de 5 horas está em 83 %, ele para de abrir subagentes em paralelo. Em 91 %, fecha a tarefa em curso em vez de começar outra.

O princípio que guia tudo: **qualidade antes da economia**. Economizar corta volume, paralelismo e releitura e desce um degrau no modelo e effort padrão, menos em tarefa de erro caro; nunca corta testes, review nem verificação. Quando sobra folga na semana, o padrão sobe um degrau e a folga vai para qualidade (review extra), não para volume.

---

## Em 30 segundos

O plugin faz quatro coisas:

1. **Uma barra de status**, sempre no rodapé do Claude Code. Ela diz, em duas linhas, o modelo, o effort e o projeto desta sessão, quanto falta para o resumo automático da conversa e quanto veio do cache.

   ![Barra de status do hadouken: projeto loja; Model: Opus 5.5 · Effort: high; 126 mil tokens de contexto restantes e Cache 92%, os dois em verde](https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/docs/imagens/barra-calma.svg)

2. **Um item na barra de status do VS Code**, com os limites da conta: a sessão de 5 horas, a semana e a semana do Fable, com os números da aba Uso do claude.ai. Passe o mouse para ver quando cada janela reinicia e a previsão, na mesma frase do claude.ai.

   ![Item do hadouken na barra de status do VS Code, com o mouse em cima: 5h 42% · sem 59% · Fable 71%. A dica mostra, por janela, a porcentagem, o reinício e a previsão: sessão de 5h em 42%, reinicia às 15:30 e, nesse ritmo, esgota por volta das 14:04; semana de todos os modelos em 59%, não esgota antes do reinício de segunda às 22:00; semana do Fable em 71%, esgota segunda de manhã. Depois, 2 sessões ativas, a idade da leitura oficial (12 s) e a fonte: statusline do Claude Code e claude /usage, sem tokens](https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/docs/imagens/painel.svg)

3. **Avisos curtos para você.** Quando uma janela muda de faixa (por exemplo, a de 5 horas passa de 80 %), ou quando o ritmo atual a leva a 100 % antes do reset, você vê uma linha no chat. O Claude não recebe esses avisos e não muda o jeito de trabalhar por causa da cota.
4. **Um relatório sob demanda**, `/hadouken:consumo`: para onde foram os tokens (por projeto, modelo, subagentes e sessão, e quanto pesou cada sessão aberta na última hora) e os minutos do GitHub Actions.

> [!TIP]
> Todas as imagens e exemplos deste README são a saída real do código do plugin, rodado sobre **dados sintéticos** (projetos `meu-projeto` e `outro-projeto`, sessões inventadas). O relógio dos exemplos está parado num **sábado, 12:00**; a semana da conta começou na segunda anterior às 22:00. As imagens são refeitas com `node docs/imagens/gerar.mjs`.

---

## Instalação

### Um comando

No terminal (fora do Claude Code), num PC novo ou para atualizar:

```bash
curl -fsSL https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/install.sh | bash
```

No Windows, no PowerShell:

```powershell
irm https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/install.ps1 | iex
```

Ele confere o Node (20+), o git e o Claude Code (2.1.251+); se faltar algum, mostra a lista e pergunta uma vez antes de instalar (Node e git pelo winget ou pelo brew, o Claude Code pelo instalador oficial). Depois instala o `hadouken` e o `hadouken-kit`; os terceiros e o `hadouken-rea` ele só sugere, com o comando de instalar (`○ <nome>: sugerido (rode …)`), e nunca os instala nem liga. Em seguida põe a barra, instala o item do VS Code, liga a atualização automática e, se você aceitar, os extras (Python, as ferramentas da `yu-ux-web-expert` e o `gh`). O aprendizado local liga por padrão; para ficar sem ele, use `--sem-aprender` ou desligue depois na janela, e quem já o desligou continua desligado. No fim, um resumo de uma linha por item; rodar de novo atualiza e pula o que já está certo.

Opções (no bash, `| bash -s -- <opções>`; no PowerShell, `$env:HADOUKEN_INSTALAR = '<opções>'` antes do `irm`):

| Opção | Faz |
|---|---|
| `--sim` | responde sim às perguntas; não troca uma barra de outro plugin |
| `--substituir-barra` | troca uma `statusLine` que não é a do hadouken (com backup) |
| `--sem-extras` | não instala os extras |
| `--sem-aprender` | não liga o aprendizado local (no PowerShell, também `-SemAprender`) |

O `--com-aprendizado` das versões anteriores continua aceito e não muda nada.

O item do VS Code não está na loja: o instalador monta o pacote em `~/.claude/hadouken/painel/claude-hadouken-painel-<versão>.vsix`. Para instalar em outro PC sem rodar o comando único, copie esse arquivo e rode `code --install-extension <arquivo>.vsix`.

O passo a passo abaixo é o caminho manual, com os mesmos resultados.

### Requisitos

- **Claude Code 2.1.251 ou mais novo.** A guarda precisa dele. Em versões anteriores, a troca de modelo (P3) e a liberação pelo `/hadouken:liberar` não existem, e o plugin não funciona: nenhum hook carrega e, sem o registro do SessionStart, a barra também fica vazia. Na 2.1.250, o Claude Code recusa os eventos de troca de modelo do `hooks.json` e não registra nenhum hook do plugin. Ficam sem a guarda, sem a linha de consumo do início de sessão, sem os avisos, sem a P1 a P5 e sem a barra. A mínima é 2.1.251; a 2.1.250 falhou, e a 2.1.251 não foi testada isoladamente.
- **Node.js 20 ou mais novo**, no `PATH`.
- **Plano Pro ou Max** para ver os limites: o Claude Code só entrega os limites de 5 h e 7 dias à statusline nessas contas (ou atrás de um gateway com limite de gasto), e só depois da primeira resposta da API na sessão. Sem isso, o plugin funciona, mas os limites ficam sem leitura no painel, nos avisos e no relatório.
- Opcional, para o painel: **VS Code**. O plugin acha o `code` no `PATH` (no Windows, `code.cmd`) e, no Mac, também dentro do `Visual Studio Code.app` em `/Applications` ou `~/Applications`, sem precisar do "Shell Command: Install 'code' command in PATH". Para a leitura do Fable, o executável `claude` em `~/.local/bin` ou no `PATH` (no Windows, `claude.exe`).
- Opcional: [`gh`](https://cli.github.com/) com login feito, para a seção do GitHub.
- Opcional: `git`, para descobrir o repo pelo `origin` quando não há `config.json`.

### Passo a passo

**1. Adicione o marketplace e instale o plugin.** Dentro do Claude Code:

```text
/plugin marketplace add Garioli-Labs/claude-hadouken
/plugin install hadouken@claude-hadouken
```

O `/plugin install` abre o painel com os detalhes do plugin; escolha **Install for you (user scope)** para tê-lo em todos os projetos.

Prefere o terminal? Os comandos equivalentes instalam sem abrir sessão nenhuma, e o plugin carrega na próxima vez que você iniciar o Claude Code:

```bash
claude plugin marketplace add Garioli-Labs/claude-hadouken
claude plugin install hadouken@claude-hadouken
```

**2. Abra uma sessão nova.**

> [!IMPORTANT]
> **Só sessões iniciadas depois da instalação usam o plugin.** Sessões que já estavam abertas, e os agentes que rodam nelas, continuam exatamente como estavam: sem barra, sem avisos, sem nada gravado.
>
> Isso é garantido pelo próprio plugin, não por sorte: ele só age em sessões registradas pelo seu hook de início de sessão. Se o Claude Code carregar os hooks do plugin no meio de uma sessão antiga, eles ficam mudos; se essa sessão rodar o comando da barra, a barra sai vazia. Subagentes seguem a sessão-mãe: os lançados numa sessão nova usam o plugin, os de uma sessão antiga, não.

**3. Na sessão nova, instale a barra de status:**

```text
/hadouken:instalar
```

A barra só pode ser definida no seu `settings.json` de usuário (um plugin não consegue fazer isso sozinho), por isso existe este comando. Ele:

- mostra a alteração exata e **pede sua confirmação** antes de gravar;
- grava **só** a chave `statusLine`, preservando todo o resto do arquivo;
- faz **backup** antes, ao lado do arquivo: `settings.json.bak-hadouken-<instante em ms>` (guarda os 5 mais recentes);
- se você já tem outra barra, mostra a atual e pergunta se deve substituí-la; a resposta recomendada é manter, e sem um "substituir" nada muda;
- recusa sem tocar em nada se o `settings.json` tiver JSON inválido, for um link, estiver somente leitura, ou tiver um número que mudaria de valor ao ser regravado;
- respeita `CLAUDE_CONFIG_DIR` quando ela é um caminho absoluto;
- **não pode ser acionado pelo Claude** por conta própria: só você o dispara.

A barra aparece na próxima atualização da interface. Duas coisas para saber antes de confirmar:

- Com uma `statusLine` configurada, o Claude Code deixa de mostrar a maior parte das dicas de teclado do rodapé, como `esc to interrupt` e `? for shortcuts`.
- Sessões abertas antes da instalação do plugin passam a rodar o novo comando na hora, mas não ganham a barra: nela ela fica vazia até a sessão ser reaberta. Se você substituiu uma barra que já existia, essas sessões ficam sem barra até serem reabertas.

**4. O painel no VS Code se instala sozinho.** Com o VS Code instalado (o comando `code` no `PATH`, ou no Mac o app em `/Applications`), o início de sessão instala a extensão do painel em segundo plano, sem pedir nada e sem gastar tokens. Numa janela do VS Code que já estava aberta, o item pode só aparecer depois de recarregá-la (`Developer: Reload Window`). Para não instalar, ou para remover, veja [Instalar, desligar e remover](Painel-e-janela-do-VS-Code#instalar-desligar-e-remover).

### O que o `/hadouken:instalar` muda, e como desfazer

| Pergunta | Resposta |
|---|---|
| Que arquivo muda? | O seu `settings.json` de usuário (`~/.claude/settings.json`, ou o de `CLAUDE_CONFIG_DIR`). O caminho exato aparece antes da confirmação. |
| O que muda nele? | Só a chave `statusLine`, que passa a chamar `node "<pasta de dados>/bin/statusline.mjs"`. Todo o resto do arquivo fica como estava. |
| E se eu já tiver uma barra? | Ela é mostrada, e a resposta recomendada é mantê-la. Só um "Substituir a barra atual" troca. |
| Tem backup? | Sim, antes de gravar: `settings.json.bak-hadouken-<instante em ms>`, ao lado do arquivo. Os 5 mais recentes ficam guardados. |
| Como desfazer? | `node "$HOME/.claude/hadouken/bin/cli.mjs" instalar --remover`, no terminal (ou no Claude Code, com `!` na frente). Tira só a barra do hadouken, também com backup; se a `statusLine` do arquivo for outra, não mexe em nada. |
| E para voltar exatamente ao arquivo de antes? | Copie o backup `settings.json.bak-hadouken-*` de volta sobre o `settings.json`. Mudanças feitas no arquivo depois do backup se perdem. |

### Atualizar

Quem instalou pelo comando único tem a atualização automática ligada: o Claude Code atualiza o marketplace e os plugins do Hadouken depois da primeira mensagem de uma sessão, e a versão nova vale na sessão seguinte (`DISABLE_AUTOUPDATER=1` desliga). Para atualizar na hora, rode o comando único de novo, use **Update now** na aba **Installed** do `/plugin`, ou, no terminal:

```bash
claude plugin marketplace update claude-hadouken
claude plugin update hadouken@claude-hadouken
```

**Quem instalou antes da v0.5.2:** o plugin trocou de nome, de `claude-hadouken` para `hadouken` (o Claude Code reserva os nomes que começam com `claude-`). O marketplace leva o seu `enabledPlugins` para o nome novo, mas o plugin precisa ser instalado uma vez com ele: rode o comando único de novo ou, no terminal, `claude plugin install hadouken@claude-hadouken`. Os comandos passam a ser `/hadouken:liberar`, `/hadouken:aprender`, `/hadouken:consumo` e os demais.

A barra não precisa ser reinstalada. A `statusLine` chama um script estável da pasta de dados (`bin/statusline.mjs`), e esse script aponta para a versão do plugin que o último início de sessão carregou (abrir, retomar, `/clear` ou `/compact` contam como início). O painel do VS Code carrega a lógica do mesmo jeito, por `bin/painel.mjs`. Na v0.3.0, a barra perde os segmentos de 5 h e 7 dias, a linha do início de sessão muda e o painel entra. Na prática:

- **Até alguma sessão começar com a v0.3.0**, todas seguem com a anterior, com 5 h e 7 dias na barra, e o painel não é instalado.
- **Depois que uma sessão começa com a v0.3.0**, todas as sessões que já mostravam a barra, inclusive as abertas antes da atualização, passam à barra nova, só com a sessão, no próximo redesenho. Esse início de sessão também instala o painel no VS Code, em segundo plano (veja [Instalar, desligar e remover](Painel-e-janela-do-VS-Code#instalar-desligar-e-remover)); numa janela do VS Code que já estava aberta, pode ser preciso recarregá-la.
- **Os hooks de uma sessão que já estava aberta** seguem com o código da versão anterior até essa sessão recomeçar. Os avisos antes de cada prompt não mudaram na v0.3.0, então nada muda neles. Isso vem de como o Claude Code carrega os hooks de cada sessão, não do plugin, e pode mudar entre versões do Claude Code.
- **Um `/clear`, `/compact` ou `/resume` numa sessão que ainda roda a versão anterior** aponta a barra de todas as sessões de volta para ela, enquanto ela estiver no disco: volta o visual anterior, com 5 h e 7 dias na barra. Nada quebra. Se a pasta da versão anterior for removida depois desse momento, a barra fica vazia, sem erro.
- **Só um início de sessão com a versão nova** resolve: abrir uma sessão nova (ou retomar uma sessão num processo novo do Claude Code), ou um `/clear` ou `/compact` numa sessão que já roda a versão nova. A barra nova volta no próximo redesenho.
- **Sessão que nunca carregou o plugin** continua sem barra e sem gravar nada, antes e depois da atualização.

**Depois de atualizar, reinicie as sessões que estavam abertas** (feche e abra de novo). Assim todas rodam a versão nova, e nenhuma aponta a barra de volta para a anterior.

---

## Roteiro

O plugin completo tem quatro subprojetos, cada um com spec, plano e revisão próprios:

| Subprojeto | O que faz | Status |
|---|---|---|
| **A. Leitor de consumo** | Barra, painel no VS Code, avisos, guarda e relatório. | **v1.0.0** (este) |
| B. Roteador | Lançador dinâmico de sessão, agente principal fixo, agentes por modelo × effort, regras injetadas e checagem de divergência com as regras do projeto. | Planejado |
| C. Planejador | Planejamento de sessão e de semana a partir do plano do projeto e do custo medido por tarefa. | Planejado |
| D. Guardas do GitHub | Guardas de pushes e de CI em mudança só de documentação, e sugestões de melhoria. | Planejado |

- **v0.2.0** = barra mais bonita: as porcentagens também em quadradinhos (`▰▰▰▱▱▱▱▱`), a marca do ritmo semanal na barrinha de 7 dias, cores para ctx e cache e um `/consumo` mais fácil de ler (painel com barrinhas, coluna parte do total, nomes curtos, vírgula decimal e milhar); e, para várias sessões ao mesmo tempo, o número de sessões ativas na barra, a previsão de estouro de cada janela (`→100% 13:10`), o aviso de projeção ao Claude e a seção "Sessões abertas (última hora)" no `/consumo`.
- **v0.3.0** = painel no VS Code: 5 h, semana e Fable num item da barra de status, com o Fable lido do `/usage` oficial sem gastar tokens, a previsão na mesma frase do claude.ai e uma leitura enxuta, para gastar pouca RAM. A barra do terminal fica só com a sessão (modelo·effort, ctx e cache), e a linha do início de sessão troca o esperado e o modo pela frase de previsão da semana.
- **v0.4.0** = a guarda: em vez de só avisar, segurar o despacho de subagentes, o uso do Fable e o despacho caro quando o consumo passa do ponto, com a liberação só pelo usuário (`/hadouken:liberar`), e proteger os arquivos do plugin e os campos dos settings que desligariam a guarda. O `/consumo` ganha "Guarda (7 dias)" e "Custo dos hooks (7 dias)"; os avisos ganham a leitura-piso, o reset em minutos, o horário da volta e o ritmo da semana; a barra se redesenha a cada minuto com a sessão parada; e a retomada de uma sessão parada mostra os tokens de cache a reescrever. E o aprendizado local, opcional: o hadouken aprende com o OpenTelemetry do Claude Code, só nesta máquina e sem tokens, ajusta o conforto dentro de limites fixos, só aperta a guarda sozinho e deixa afrouxar e trocar de modelo como sugestão.
- **v0.5.0** = o hadouken-kit e o hadouken-rea, opcionais no mesmo marketplace: o kit instala e fixa as skills do fluxo (superpowers, Matt Pocock, yu-ux-web-expert, graphify e outras), diz ao Claude o momento de cada uma e avisa quando uma dependência lança versão principal nova; o REA liga o servidor MCP de engenharia reversa. E os ajustes menores da revisão da v0.4.0.
- **v0.5.1** = acompanha o mattpocock-skills 1.3.1 (27 skills), faz o REA subir sob junção ou link e avisar quando o Node não serve, e deixa o aviso semanal ler o superpowers que o marketplace oficial instala, sem reabrir issue nem repassar texto de terceiro.
- **v0.5.2** = o instalador de um comando (Windows, Mac e Linux), os terceiros do kit fixados no próprio marketplace com atualização automática, o robô semanal do kit e o plugin renomeado para `hadouken`.
- **v0.5.4** = a janela do hadouken no VS Code, com todas as configurações, Salvar e Desfazer; o `/hadouken:limites`; o roteamento de modelo e effort, com os agentes prontos e as otimizações; quatro proteções que o usuário pode desligar e o fim do bloqueio por engano de comandos que citam a pasta do projeto; o aviso de versão nova com o botão Atualizar; o aprendizado local ligado por padrão (`--sem-aprender` para ficar sem); e a documentação nesta wiki.
- **v0.5.5** = segurança, estabilidade, compatibilidade e uso de RAM.
- **v0.5.6** = o plano Pro ou Max nas estimativas, agentes ociosos e menos tokens por sessão.
- **v0.5.9** = planos Pro, Max e Ultra; o kit só com as skills do Garioli e sugestão das de terceiros; a barra em cada perfil do VS Code; uma conta do Claude Code por janela.
- **v0.5.10** = no macOS, a RAM livre passa a contar a memória disponível (a leitura oficial do uso e o aviso de RAM voltam a funcionar) e o próprio Claude deixa de ser sugerido para fechar; a extensão do VS Code não fica mais presa no módulo antigo depois de uma atualização.
- **v0.6.0** = a paleta de dez agentes (`hadouken:busca`, `varredor`, `pesquisa`, `mecanico`, `implementador-mecanico`, `implementador`, `revisor`, `auditor`, `e2e` e `redator`), com o modelo e o effort de cada um mudando pelo `/hadouken:agentes` (na 0.7.0, `/hadouken:config agentes`; veja [Comandos](Comandos#agentes-que-o-claude-usa)); a janela de trabalho do ritmo, pelo `/hadouken:janela` (na 0.7.0, `/hadouken:config janela`; veja [A janela de trabalho](Guarda-de-consumo#a-janela-de-trabalho)); o `hadouken-kit` 1.3.0, que desliga a cópia em dobro que ele instalou (veja [Dependências e cópias em dobro](Kit#dependências-e-cópias-em-dobro)), com a régua de desenvolvimento, a auditoria e o teste de mutação; e a skill `roteamento` reescrita, com o critério de modelo e effort, o brief e o relatório do subagente. Antes de atualizar, leia as [notas de quebra](#notas-de-quebra-da-060).
- **v0.7.0** = o `/hadouken:config` como entrada central da configuração (painel no terminal e forma digitada, com `agentes` e `janela` dentro; `/hadouken:limites` só numérico) e o id da sessão na barra, com cinco caixas para escolher o que ela mostra.
- **v0.8.0** = qualidade primeiro. A cota avisa e não interrompe; os avisos de consumo, ritmo e RAM vão só a você, fora do contexto do Claude; o roteamento informa em vez de bloquear; a régua do kit (1.4.0) vira um resumo opcional; os seus pedidos voltam ao Claude depois de cada resumo da conversa; o limite de contexto fica à vista; e entram as dicas e o guia de [boas práticas](Boas-praticas), com o advisor. Leia as [notas de quebra](#notas-de-quebra-da-080).
- **v0.8.1 e v0.8.2** (sem lançamento próprio; vão junto com a 0.8.3) = kit mais enxuto: `fullstack-dev-skills` e `ui-ux-pro-max` deixam de ser sugeridas (quem já as tem continua com elas).
- **v0.8.3** = código mais limpo, com medida: o aviso de configuração afrouxada não perde mais registro com muitas sessões ao mesmo tempo, dois cliques em atualizar abrem um terminal só, e os agentes `implementador` e `revisor` procuram o que já existe antes de aceitar código novo (veja [Boas práticas](Boas-praticas#o-código)).
- **v0.9.0** = qualidade do código. O Claude e os agentes herdam práticas de grandes autores, com cards que explicam a que foi usada; a catraca avisa quando um commit piora o código e, se você quiser, barra no PR; e o hadouken confere se os agentes rodam no modelo mais novo (veja [Qualidade do código](Qualidade-do-codigo)).
- **v0.9.1** = o `hadouken-kit` 2.0.0, menor e conferido peça por peça. As duas skills do kit entram sozinhas quando a situação pede; a auditoria de páginas roda com um comando e não perde mais as ferramentas a cada atualização. Saem o Graphify e a régua (`/hadouken-kit:regua`): para dizer ao Claude qual skill usar em cada etapa, escreva uma linha no seu `CLAUDE.md`. Quem instalou o Graphify pelo Hadouken pode apagar a pasta `~/.claude/hadouken/venv`; o Hadouken não a apaga sozinho.
- **v0.9.2** = nada novo para aprender, só conferência. A catraca não acusa mais de "grande demais" um arquivo só de textos ou dados, como o de traduções; o robô semanal passa a acompanhar também o `superpowers`, conferido na 7.0.2; e o efeito das práticas foi medido (veja [Qualidade do código](Qualidade-do-codigo)).
- **v0.9.3** = o hadouken pode deixar um resumo do consumo num arquivo para outro programa desta máquina ler, como um painel ou um avisador no celular. Vem desligado (veja [Resumo para outro programa](Avisos-e-alertas#resumo-para-outro-programa-v093)).
- **v0.9.4** = "pronto" passa a ser bater com a fonte que você deu, também no pedido feito a cada agente (veja [Qualidade do código](Qualidade-do-codigo)); as regras que você disse no começo voltam mais depois de um resumo; e o Claude fica sabendo, uma vez, quando a cota aperta (veja [Avisos e alertas](Avisos-e-alertas#a-cota-apertando-contada-ao-claude-v094)).
- **v0.9.5** = senha ou chave com pontuação no meio também volta omitida depois de um resumo; e o fim da sessão não começa o que não dá tempo de terminar.
- **v0.9.6** = o painel do `/hadouken:config` ficou no jeito do `/config` do Claude Code: abas, busca e setas. O painel agora pede o Claude Code 2.1.333 ou mais novo; abaixo disso aparece a tabela em texto.
- **v0.9.7** = correções no painel do `/hadouken:config`: Enter logo depois de uma seta vale para a linha certa, setas rápidas não perdem passos, remover uma subida pede confirmação e o horário de trabalho aparece inteiro.
- **v0.9.8** = a barra de baixo mostra o que ajuda a decidir: os tokens do contexto junto do percentual e até que horas o cache vale (ou quanto custa quando venceu). A versão do hadouken sai da barra por padrão, e a linha encolhe em terminal estreito (veja [Barra de status](Barra-de-status)).
- **v0.9.9** = na barra, o contexto vira contagem regressiva até o resumo automático (`restam 126k`), entram o nome do projeto e, sempre, o acerto do cache; a hora de vencimento deu lugar a um aviso em minutos, só quando falta pouco. Com a versão ligada, ela começa pela bola de energia do hadouken.
- **v0.9.10** = a barra passa a ter duas linhas: em cima, onde você está (modelo e projeto); embaixo, como está a sessão (contexto e cache). Os textos ficam em inglês, como `52k to auto-compact`. E a sessão aberta na sua pasta de usuário mostra o nome dela, em vez do nome da pasta (veja [Barra de status](Barra-de-status)).
- **v1.0.0** = o [Hadouken Ensina](Hadouken-Ensina), um painel no VS Code que explica, ao lado do código, por que cada mudança foi feita e em que livro ou autor ela se apoia. E a barra em português ou inglês, no idioma do sistema (veja [Idioma](Barra-de-status#idioma)). A janela de configuração, os avisos e as respostas dos comandos ainda saíam em português.
- **v1.0.1** = tudo o que aparece na tela segue o idioma do sistema: a janela de configuração (no terminal e no VS Code), os avisos, os bloqueios da guarda, os relatórios e as respostas dos comandos. O nome dos comandos e as palavras que você digita (`liga`, `padrao`) continuam os mesmos. Corrigida também a instalação da extensão do VS Code: duas sessões abertas ao mesmo tempo não brigam mais pela instalação, e a lentidão dela não a deixa mais de fora por 24 h.
- **v1.0.2** = os textos que ainda saíam só em português: os instaladores (`install.sh` e `install.ps1`), as perguntas do `/hadouken:instalar`, o resultado do `/hadouken:catraca-ci` rodado de novo e o nome dos ícones no VS Code.
- **v1.0.3** = barra mais rápida no Windows: o código dela agora vem num arquivo só, em vez de mais de trinta abertos a cada atualização. O que aparece na barra não muda.
- **v1.0.4** = a barra diz o que é o modelo: `Modelo: Opus 5.6 · Esforço: médio` (em inglês, `Model: Opus 5.6 · Effort: medium`).
- **v1.0.5** = pacote mais leve: os planos de desenvolvimento saíram do download, e o modelo de ameaças ganhou página própria em `docs/seguranca/`. Nada muda no uso.
- **v1.0.6** = correções de segurança: a troca de conta no VS Code usa só o git instalado no sistema, nunca um que venha no projeto aberto; a auditoria de páginas do kit abre o Chromium com o sandbox ligado; e o `SECURITY.md` passa a listar a consulta de versão nova.
- **v1.1.0** = o hadouken no [Orca](Orca): o uso na barra de status, a janela e o Hadouken Ensina na lateral, com o medidor de uso do próprio Orca funcionando junto. O aviso do Ensina passa a ficar sempre à vista, também no VS Code.
- **v1.2.0** = o hadouken no [Zed](Zed): os limites, a configuração e o Hadouken Ensina numa aba de terminal, pelo teclado, e as lições escritas acima da linha que o Claude mudou.
- **v1.2.1** (esta) = o plano da conta volta a ser reconhecido. No Ultra, que não tem limite de 5 h, esse medidor some da barra do VS Code, do painel, do Orca e do Zed, em vez de dizer "sem leitura"; no Pro e no Max ele continua. Os relatórios voltam a dizer qual é o plano.

### Notas de quebra da 0.8.0

- **A cota não interrompe mais.** Para a guarda voltar a perguntar ou bloquear: `/hadouken:config guarda.interromper liga`. O bloqueio de sessões `claude` abertas pelo Claude também só vale com essa opção. A proteção dos arquivos do hadouken continua.
- **Modelo forte em busca só gera aviso.** Para voltar a bloquear: `/hadouken:config roteamento.negarN1 liga` e `/hadouken:config roteamento.negarN2 liga`.
- **O Claude deixa de ver cota, ritmo e RAM.** Com a memória cheia, ele não reduz o ritmo sozinho: peça `/hadouken:saude leve`.
- **Palavras suas voltam ao contexto depois de um resumo** ([como funciona](Avisos-e-alertas#seus-pedidos-depois-de-um-resumo-v080)). Para desligar: `/hadouken:config alertas.pedidos desliga`.

### Notas de quebra da 0.7.0

- **`/hadouken:agentes` e `/hadouken:janela` saíram.** Use `/hadouken:config agentes …` e `/hadouken:config janela …`, com os mesmos argumentos. `/hadouken:config` sem argumento abre o painel no terminal (Claude Code 2.1.333 ou mais novo; abaixo disso, a tabela em texto). Veja [Comandos](Comandos#o-painel-e-a-forma-digitada).
- **`/hadouken:limites` ficou só com os itens numéricos.** Os liga-desliga vão para o `/hadouken:config <item> liga|desliga`; o `limites` recusa booleano e aponta o comando.
- **Barra com caixas.** Seis caixas `barra.mostrar.*` escolhem o que a barra mostra; a do id da sessão e a da versão vêm desligadas ([Barra de status](Barra-de-status#o-id-da-sessão)).
- **Afrouxar tem portão por origem.** Pelo Controle Remoto (celular), a forma digitada só aperta, a partir do Claude Code 2.1.333 (abaixo disso o hook não distingue a origem e trata como terminal); no Desktop e no VS Code a origem não foi medida (se vier `unclassified`, só aperta).

### Notas de quebra da 0.6.0

- **Agentes renomeados ou removidos.** `hadouken:executor` saiu (use `hadouken:implementador`) e `hadouken:revisor-critico` saiu (use `hadouken:auditor`). `hadouken:mecanico`, `busca`, `pesquisa` e `revisor` continuam; entram `varredor`, `implementador-mecanico`, `implementador`, `auditor`, `e2e` e `redator`.
- **`hadouken:revisor` desceu de Opus para Sonnet** (Sonnet · high). Para ter o Opus de volta: `/hadouken:config agentes revisor opus high` (na 0.6.0, `/hadouken:agentes revisor opus high`).
- **O instalador deixa de desligar a cópia de outro marketplace e passa a desligar a cópia em dobro que o kit instalou.** Até a 0.5.9, ele desligava no `settings.json` as cópias antigas dos terceiros (`mattpocock-skills@mattpocock` e outras). Agora ele só roda `claude plugin disable <plugin> --scope user` na cópia do `claude-hadouken` que um kit antigo instalou como dependência (`auto: true`), quando há outra cópia equivalente ligada e nada depende dela; o que você instalou nunca é desligado, e o instalador nunca instala terceiro (só sugere). O início de sessão do kit avisa de cópia em dobro (veja [Dependências e cópias em dobro](Kit#dependências-e-cópias-em-dobro)).
- **O hook de despacho atua com a guarda desligada.** A paleta (negar agente desligado ou removido e pôr o modelo e o effort da sua config) vale mesmo com `"ligada": false` na guarda.
- **A negação de agente removido só alcança a sessão aberta antes da atualização.** Depois dela, `executor` e `revisor-critico` somem do Claude Code, e a mensagem com o substituto não aparece.

O `hadouken-kit` 1.3.0 declara o `hadouken` ≥ 0.6.0 como dependência; com um `hadouken` menor o kit fica desabilitado.

---

## Contribuindo

Contribuições são bem-vindas. Regras da casa:

- **Zero dependências**, de runtime e de desenvolvimento. Só a biblioteca padrão do Node (20+), módulos ES.
- **Testes:** `npm test`, na raiz do repo. Toda mudança vem com teste; toda defesa de segurança vem com um teste de entrada maliciosa.
- **Benchmarks:** `node bench/rodar-todos.mjs` (só relatam; não falham por lentidão).
- **Fixtures só sintéticas:** nada de transcripts reais, caminhos pessoais, e-mails ou ids de sessão reais.
- **Textos da interface em português do Brasil e em inglês** (`src/idioma/en`); **commits em inglês**, com prefixo por área (`core:`, `installer:`, `ci:`, `docs:`).
- **Dado ausente nunca vira zero:** `—`, `indisponível: <motivo>` ou "sem leitura".
- **Imagens do README:** `node docs/imagens/gerar.mjs` refaz as imagens de `docs/imagens/` a partir da saída real do código, sobre dados sintéticos. Rode de novo quando mudar a barra, o painel, os avisos ou o relatório.
- Vulnerabilidades: pelo [SECURITY.md](https://github.com/Garioli-Labs/claude-hadouken/blob/main/SECURITY.md), nunca por issue pública.

## Licença

[MIT](https://github.com/Garioli-Labs/claude-hadouken/blob/main/LICENSE) © 2026 Lucas Garioli.
