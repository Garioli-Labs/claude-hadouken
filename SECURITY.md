# Política de segurança

*English version below.*

## Versões com suporte

Só a versão mais recente, a última release publicada, recebe correções de segurança. Atualize para ela antes de relatar.

| Versão | Suporte |
|---|---|
| Última release | sim |
| Qualquer versão anterior | não |

A v0.5.1 precisa do Claude Code 2.1.251 ou mais novo. Em CLI anterior à 2.1.251 o plugin não funciona: nenhum hook carrega e, sem o registro do SessionStart, a barra também fica vazia. No spike S11 da parte 2, a 2.1.250 recusou os eventos `PreModelSwitch` e `PostModelSwitch` do `hooks.json` e registrou zero hooks do plugin. Ficam de fora a guarda (P1 a P5), a linha de consumo do início de sessão, os avisos e a barra. A mínima é 2.1.251; a 2.1.250 falhou, e a 2.1.251 não foi testada isoladamente.

## Como relatar uma vulnerabilidade

Use o relato privado de vulnerabilidades do GitHub: aba **Security** deste repositório → **Report a vulnerability**. Nunca relate uma vulnerabilidade por issue, pull request ou discussão pública.

Ajuda incluir a versão do plugin, o sistema operacional, a versão do Node, os passos para reproduzir e o impacto. Use só dados sintéticos: não anexe transcripts reais, caminhos pessoais, credenciais nem tokens de acesso.

## Prazo de resposta

Confirmamos o recebimento em até 7 dias.

## Escopo

O código do plugin neste repositório: `src/`, `hooks/`, `skills/`, `.claude-plugin/`, `bench/`, `.github/`, `kit/` (hadouken-kit) e `rea/` (hadouken-rea). O Claude Code, o `gh`, o Node.js e o GitHub têm canais próprios e ficam fora deste escopo.

A garantia do plugin (spec, seção 8.1): nenhum dado lido por ele vira código executado, comando de shell, caminho de API arbitrário, sequência de terminal ou instrução com a autoridade do plugin no contexto do Claude. Isso vale para os arquivos em `~/.claude/hadouken/`, os transcripts, o JSON da statusline, o stdin dos hooks, as respostas do GitHub e os argumentos de skill.

Uma exceção declarada, desde a v0.8.0: depois que o Claude Code resume a conversa, o plugin devolve ao contexto os pedidos e as respostas do próprio usuário, relidos do transcript daquela sessão (`src/saude/pedidos.js`). O texto vai como citação, com a data e a nota de que uma autorização valeu só para a ação daquele momento. Entram só mensagens que o Claude Code marca como da pessoa, as respostas às perguntas do Claude e a pergunta que antecede uma resposta curta; texto colado vai marcado e cortado, e saída de ferramenta não entra. São até 8 mil caracteres, 700 por item; nada é gravado. Quem altera o transcript consegue alterar esse texto, como já altera a conversa retomada. `alertas.pedidos` desliga.

O modelo de ameaças inteiro, com cada defesa e cada limite, está em [docs/seguranca/modelo-de-ameacas.md](https://github.com/Garioli-Labs/claude-hadouken/blob/main/docs/seguranca/modelo-de-ameacas.md). Os códigos citados no código e na wiki (S1, L3, R1…) são os de lá.

O que a guarda **não** segura, em resumo: um comando que grava direto na pasta de dados ou nos settings pelo shell, ou que esconde o que faz (R1); subagentes abertos por caminhos que não passam pelo gancho de despacho (R6); e a cota, que no padrão só avisa. A guarda evita gasto por engano; ela não é uma barreira contra quem quer contorná-la.

**Limite honesto:** uma skill ou um programa malicioso que já executa código como o mesmo usuário do sistema pode alterar qualquer arquivo desse usuário, inclusive o `settings.json` e o próprio plugin. Nenhum plugin impede isso. O que este plugin garante é não ampliar esse poder e desfazer, a cada sessão, adulterações dos seus shims.

## O que o plugin nunca faz

- **Rede:** sem o aprendizado ligado, a única conexão que o plugin abre por conta própria é a consulta de versão nova (`src/atualizacao/versao.js`, S34), e só com a extensão do VS Code, o plugin do Orca ou o painel no Zed: um GET da última release deste repositório em `api.github.com`, no máximo a cada 6 h depois de um sucesso e 1 h depois de uma falha. Ela não leva nada seu além do que toda conexão revela, como o endereço IP; para desligá-la, desligue "Avisar versão nova" nos ajustes (`painel.avisarVersaoNova`). A outra saída para a rede é `gh api` somente leitura: o comando é sempre `gh api <endpoint>`, sem `-f`, `-F`, `--input` nem `--method`, portanto sempre GET. Quem o chama é o relatório `/hadouken:consumo`, para os repos listados em `~/.claude/hadouken/config.json`. Se nenhum repo estiver configurado ali, ele usa o repo do remoto `origin` da pasta atual, lido localmente com `git remote get-url origin`, que não acessa a rede. São no máximo 3 repos por chamada, com cache de 15 minutos. Desde a v0.3.0, o painel do VS Code roda `claude -p /usage` (S26): quem fala com a Anthropic é o próprio Claude Code, pelo comando oficial dele, com a sua sessão. O plugin não lê a credencial, não chama endpoint nenhum e não gasta tokens: o `/usage` é comando local, sem modelo. Desde a v0.4.0, com o aprendizado ligado (opcional, desligado por padrão), há mais duas: o download único do Collector (`src/aprendizado/baixar.js`, L7) e o OTLP que o Claude Code manda ao Collector em `127.0.0.1`, que não sai da máquina (L4).
- **Telemetria:** nenhuma. Nada é enviado a nenhum serviço, nem ao autor do plugin. O aprendizado local recebe o OpenTelemetry do Claude Code só em `127.0.0.1` e o guarda filtrado na pasta de dados (L3); nada vai a serviço nenhum.
- **Tokens e credenciais:** o plugin não lê, não registra e não guarda token ou credencial de acesso. O login do GitHub pertence ao `gh`, e o ambiente do processo passa ao `gh` sem que o plugin examine os valores das variáveis. Os "tokens" do relatório são contagens de uso lidas dos transcripts. Dos transcripts, o índice guarda só o caminho relativo de cada arquivo, ids de sessão e de requisição, números, datas, modelo, effort e o nome do projeto.
- **Gravação fora de `~/.claude/hadouken/`:** fora do `/hadouken:catraca-ci`, que grava três arquivos no projeto quando você o digita (v0.9.0), o plugin só grava dentro de `~/.claude/hadouken/`, ou da pasta indicada por `HADOUKEN_HOME` quando essa variável está definida (veja "Variáveis de ambiente", abaixo). A única exceção é `~/.claude/settings.json` (ou o arquivo indicado por `HADOUKEN_SETTINGS`, quando definida), que só muda quando o comando do instalador roda com `--aplicar`, ou com `--remover` para desfazer, e nesse caso só a chave `statusLine` muda. O instalador de um comando também grava ali `extraKnownMarketplaces["claude-hadouken"]` (K1); ele não escreve `enabledPlugins`: a dedup só roda `claude plugin disable <D> --scope user` na cópia do kit instalada como dependência (`auto: true`). O caminho documentado para isso é `/hadouken:instalar`, que o modelo não pode acionar e que pede confirmação explícita antes de gravar. Junto com o `settings.json`, na mesma pasta `~/.claude/`, o instalador cria um backup (`settings.json.bak-hadouken-<instante em ms>`, modo 0600; guarda os 5 mais recentes e apaga os seus mais antigos) e um temporário da troca atômica (`settings.json.hadouken-<hex>.tmp`, removido logo em seguida). Se `~/.claude/` não existir, ele a cria. A outra exceção (v0.3.0) é a extensão do painel: o CLI do VS Code a instala na pasta de extensões dele (S27). Se você instalar o Hadouken no Zed (v1.2.0), ele também grava a extensão na pasta de extensões do Zed, uma tarefa no `tasks.json` e uma linha no `settings.json` dele; `zed remover` tira as três (S37). Desde a v0.4.0, o `ligar` e o `desligar` do aprendizado mudam só as chaves de telemetria do `env` do mesmo `settings.json`, com o mesmo gravador e a mesma cópia (L5).

O plugin lê, sem gravar: os transcripts em `~/.claude/projects/` (ou `$CLAUDE_CONFIG_DIR/projects`), o JSON que o Claude Code entrega à statusline e o stdin dos hooks. Para as dicas de boas práticas (v0.8.0), também conta linhas e ordens em maiúsculas no `CLAUDE.md` do projeto e da conta, e lê `advisorModel`, `effortLevel`, `enabledPlugins` e `permissions.deny` nos `settings.json`; do `.env` e dos arquivos de linguagem do projeto, só vê se existem (v0.9.0); o texto desses arquivos não é guardado nem mostrado.

## Variáveis de ambiente

O ambiente da sessão do Claude Code é confiável. Quem o controla (o `env` do `settings.json` de um projeto, direnv, um devcontainer, o shell que abriu o Claude Code) já controla `PATH` e `NODE_OPTIONS`, e com eles qualquer programa que a sessão roda; isso fica fora do escopo. As variáveis abaixo valem sempre que estão definidas, não só nos testes do plugin, e de caminho só aceitam um caminho absoluto completo (no Windows, com letra de unidade ou UNC):

- `HADOUKEN_HOME`: a pasta de dados, no lugar de `~/.claude/hadouken/`; tudo o que o plugin grava, inclusive os shims em `bin/`, vai para ela. Definida com qualquer outro valor (relativo, vazio, só espaços; no Windows, também `\pasta` ou `C:pasta`), o plugin fica sem pasta de dados: a barra e os hooks não gravam nada, o `/hadouken:consumo` só lê, o instalador recusa com o motivo `pasta-dados-invalida`, e a pasta padrão nunca é usada no lugar. Antes de gravar, o instalador mostra a pasta e de onde ela vem (`pastaDados` e `origemPastaDados`), e a skill `/hadouken:instalar` avisa quando ela vem desta variável: a barra gravada no `settings.json` aponta para essa pasta em todo projeto. O mesmo vale para a recusa quando o `settings.json` é um link: a chave `manual` que ela oferece para colar à mão aponta para essa pasta.
- `HADOUKEN_SETTINGS`: o `settings.json` que o instalador edita, no lugar de `<CLAUDE_CONFIG_DIR>/settings.json` ou `~/.claude/settings.json`. Definida com qualquer outro valor, o instalador recusa com o motivo `hadouken-settings-invalido` e nunca cai no arquivo padrão.
- `HADOUKEN_TESTE_GH`: só o valor exato `ausente` tem efeito: o `/hadouken:consumo` não chama o `gh`, e a seção do GitHub sai indisponível. Os testes do plugin a usam. Qualquer outro valor é ignorado, e nenhum valor dela vira programa: o `gh` é sempre o achado no `PATH`, por caminho absoluto.
- `HADOUKEN_SEM_PAINEL`: com o valor exato `1`, o SessionStart não instala nem atualiza a extensão do painel no VS Code (v0.3.0). Se a variável estiver no ambiente do próprio VS Code, a extensão já instalada também para de rodar o `/usage`. Para tirar o painel de vez: `code --uninstall-extension gariolilabs.claude-hadouken-painel` e recarregar a janela.
- `HADOUKEN_SAUDE_DISPARAR`: com o valor exato `0`, os hooks não sobem o coletor da saúde do PC e só gravam um marcador na pasta de dados; com `1`, sobem mesmo sob `node --test`. Os testes e o bench do plugin a usam. Qualquer outro valor é ignorado (v0.5.5).

---

# Security policy (English)

## Supported versions

Only the latest version, the most recent published release, receives security fixes. Please update to it before reporting.

| Version | Supported |
|---|---|
| Latest release | yes |
| Any earlier version | no |

v0.5.1 needs Claude Code 2.1.251 or newer. On a CLI earlier than 2.1.251 the plugin does not work: no hook loads and, without the SessionStart registration, the status bar stays empty too. In spike S11 of part 2, 2.1.250 rejected the `PreModelSwitch` and `PostModelSwitch` events in `hooks.json` and registered zero hooks from the plugin. The guard (P1 to P5), the usage line at session start, the notices and the status bar are all missing. The minimum is 2.1.251; 2.1.250 failed, and 2.1.251 was not tested on its own.

## Reporting a vulnerability

Use GitHub private vulnerability reporting: the **Security** tab of this repository → **Report a vulnerability**. Never report a vulnerability in a public issue, pull request or discussion.

It helps to include the plugin version, operating system, Node version, steps to reproduce and the impact. Use synthetic data only: do not attach real transcripts, personal paths, credentials or access tokens.

## Response target

We acknowledge every report within 7 days.

## Scope

The plugin code in this repository: `src/`, `hooks/`, `skills/`, `.claude-plugin/`, `bench/`, `.github/`, `kit/` (hadouken-kit) and `rea/` (hadouken-rea). Claude Code, `gh`, Node.js and GitHub have their own channels and are out of scope.

The plugin's guarantee (spec, section 8.1): no data it reads ever becomes executed code, a shell command, an arbitrary API path, a terminal sequence or an instruction carrying the plugin's authority in Claude's context. This covers the files in `~/.claude/hadouken/`, transcripts, the status line JSON, hook stdin, GitHub responses and skill arguments.

One declared exception, since v0.8.0: after Claude Code summarises the conversation, the plugin gives back to the context the user's own requests and answers, reread from that session's transcript (`src/saude/pedidos.js`). The text is quoted, dated and carries a note that an authorisation covered only the action of that moment. Only messages Claude Code marks as coming from the person go in, plus answers to Claude's questions and the question right before a short answer; pasted text is marked and cut, and tool output is left out. It is capped at 8,000 characters, 700 per item, and nothing is written. Whoever can change the transcript can change this text, just as they can change the resumed conversation. `alertas.pedidos` turns it off.

The whole threat model, with each defence and each limit, is in [docs/seguranca/threat-model.md](https://github.com/Garioli-Labs/claude-hadouken/blob/main/docs/seguranca/threat-model.md). The codes cited in the code and in the wiki (S1, L3, R1…) are the ones there.

What the guard does **not** hold, in short: a command that writes straight to the data folder or to the settings through the shell, or that hides what it does (R1); subagents opened through paths that skip the dispatch hook (R6); and the quota, which by default only warns. The guard prevents spending by mistake; it is not a barrier against someone who wants to get around it.

**Honest limit:** a malicious skill or program that already runs code as the same OS user can change any file of that user, including `settings.json` and the plugin itself. No plugin can prevent that. This plugin guarantees that it does not widen that power, and that it undoes tampering with its shims on every session.

## What the plugin never does

- **Network:** with learning off, the only connection the plugin opens on its own is the new version check (`src/atualizacao/versao.js`, S34), and only with the VS Code extension, the Orca plugin or the Zed panel: a GET of this repository's latest release on `api.github.com`, at most every 6 h after a success and 1 h after a failure. It carries nothing of yours beyond what any connection reveals, such as the IP address; to turn it off, turn off "Announce new versions" in the settings (`painel.avisarVersaoNova`). The other network access is read-only `gh api`: the command is always `gh api <endpoint>`, without `-f`, `-F`, `--input` or `--method`, so it is always a GET. It is run by the `/hadouken:consumo` report, for the repos listed in `~/.claude/hadouken/config.json`. If no repo is configured there, it uses the repo of the `origin` remote of the current folder, read locally with `git remote get-url origin`, which does not touch the network. At most 3 repos per call, with a 15-minute cache. Since v0.3.0, the VS Code panel runs `claude -p /usage` (S26): Claude Code itself talks to Anthropic, through its own official command and your session. The plugin reads no credential, calls no endpoint and spends no tokens: `/usage` is a local command, with no model call. Since v0.4.0, with learning on (optional, off by default), there are two more: the one-time Collector download (`src/aprendizado/baixar.js`, L7) and the OTLP that Claude Code sends to the Collector on `127.0.0.1`, which never leaves the machine (L4).
- **Telemetry:** none. Nothing is sent to any service, including the plugin's author. Local learning receives Claude Code's OpenTelemetry only on `127.0.0.1` and keeps it, filtered, in the data folder (L3); nothing goes to any service.
- **Tokens and credentials:** the plugin never reads, logs or stores an access token or credential. The GitHub login belongs to `gh`, and the process environment is passed to `gh` without the plugin examining variable values. The "tokens" in the report are usage counts read from transcripts. From transcripts, the index keeps only each file's relative path, session and request ids, numbers, dates, model, effort and the project name.
- **Writes outside `~/.claude/hadouken/`:** apart from `/hadouken:catraca-ci`, which writes three files to the project when you type it (v0.9.0), the plugin writes only inside `~/.claude/hadouken/`, or the folder named by `HADOUKEN_HOME` when that variable is set (see "Environment variables" below). The single exception is `~/.claude/settings.json` (or the file named by `HADOUKEN_SETTINGS`, when set), which changes only when the installer command runs with `--aplicar`, or with `--remover` to undo it, and then only the `statusLine` key changes. The one-command installer also writes `extraKnownMarketplaces["claude-hadouken"]` there (K1); it does not write `enabledPlugins`: the dedup only runs `claude plugin disable <D> --scope user` on the kit's copy installed as a dependency (`auto: true`). The documented path for this is `/hadouken:instalar`, which the model cannot trigger and which asks for explicit confirmation before writing. Next to `settings.json`, in the same `~/.claude/` folder, the installer creates a backup (`settings.json.bak-hadouken-<time in ms>`, mode 0600; it keeps the 5 most recent and deletes its older ones) and a temporary file for the atomic swap (`settings.json.hadouken-<hex>.tmp`, removed right away). If `~/.claude/` does not exist, it creates it. The other exception (v0.3.0) is the panel extension, which the VS Code CLI installs into its own extensions folder (S27). If you install Hadouken in Zed (v1.2.0), it also writes the extension to Zed's extensions folder, one task to its `tasks.json` and one line to its `settings.json`; `zed remover` takes all three out (S37). Since v0.4.0, learning's `ligar` and `desligar` change only the telemetry keys in the `env` of the same `settings.json`, with the same writer and the same backup (L5).

The plugin reads, without writing: the transcripts in `~/.claude/projects/` (or `$CLAUDE_CONFIG_DIR/projects`), the JSON Claude Code hands to the status line, and hook stdin. For the best practice tips (v0.8.0), it also counts lines and orders in capitals in the project and account `CLAUDE.md`, and reads `advisorModel`, `effortLevel`, `enabledPlugins` and `permissions.deny` from the `settings.json` files; for the project's `.env` and language files it only checks that they exist (v0.9.0); the text of those files is neither stored nor shown.

## Environment variables

The Claude Code session environment is trusted. Whoever controls it (a project's `settings.json` `env`, direnv, a devcontainer, the shell that started Claude Code) already controls `PATH` and `NODE_OPTIONS`, and with them any program the session runs; that is out of scope. The variables below apply whenever they are set, not only in the plugin's tests, and as paths they accept only a complete absolute path (on Windows, with a drive letter or UNC):

- `HADOUKEN_HOME`: the data folder, instead of `~/.claude/hadouken/`; everything the plugin writes, the shims in `bin/` included, goes there. Set to any other value (relative, empty, blank; on Windows, also `\folder` or `C:folder`), it leaves the plugin without a data folder: the bar and the hooks write nothing, `/hadouken:consumo` only reads, the installer refuses with reason `pasta-dados-invalida`, and the default folder is never used instead. Before writing, the installer shows the folder and where it came from (`pastaDados` and `origemPastaDados`), and the `/hadouken:instalar` skill warns when it comes from this variable: the bar saved in `settings.json` points to that folder in every project. The same goes for the refusal when `settings.json` is a link: the `manual` key it offers to paste by hand points to that folder.
- `HADOUKEN_SETTINGS`: the `settings.json` the installer edits, instead of `<CLAUDE_CONFIG_DIR>/settings.json` or `~/.claude/settings.json`. Set to any other value, the installer refuses with reason `hadouken-settings-invalido` and never falls back to the default file.
- `HADOUKEN_TESTE_GH`: only the exact value `ausente` has an effect: `/hadouken:consumo` does not call `gh`, and the GitHub section is reported as unavailable. The plugin's tests use it. Any other value is ignored, and no value of it ever becomes a program: `gh` is always the one found on `PATH`, by absolute path.
- `HADOUKEN_SEM_PAINEL`: with the exact value `1`, SessionStart neither installs nor updates the VS Code panel extension (v0.3.0). If the variable is in VS Code's own environment, an already installed extension also stops running `/usage`. To remove the panel for good: `code --uninstall-extension gariolilabs.claude-hadouken-painel` and reload the window.
- `HADOUKEN_SAUDE_DISPARAR`: with the exact value `0`, the hooks do not start the PC health collector and only write a marker in the data folder; with `1`, they start it even under `node --test`. The plugin's tests and bench use it. Any other value is ignored (v0.5.5).
