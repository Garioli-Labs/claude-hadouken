# v0.7.0 — `/hadouken:config` central e id da sessão na barra

Spec da frente única v0.7.0 do hadouken, sem card. Grill de 02/12 a 15/12/2026, protótipo do painel em 04–08/12/2026. Base: `origin/main` `0f60e6d` (v0.6.0).

## 0. Estado atual verificado

Leitura no worktree `v070-config-central`, em `0f60e6d`. As linhas citadas são desse commit.

### 0.1 Barra de status

- A statusline lê o JSON da sessão no stdin e só desenha para sessão registrada (`src/statusline.js:65`, gate `sessaoAtiva`). `entrada.session_id` é usado no gate, na guarda e na marca do roteamento (`src/statusline.js:36,68`); `formatarBarra` recebe a `entrada` inteira (`src/statusline.js:103`) e não lê `session_id`.
- `formatarBarra` (`src/formato.js:66-121`) monta, em ordem: `modelo·effort` (`:76-80`), `ctx` (`:82-85`), `cache` (`:89-95`), guarda (`:97-98`), saúde (`:103-104`), marca do roteamento (`:108`), `hadouken N.N.N` (`:112`), unidos por ` │ `. `PARTES_BARRA = ['modelo','ctx','cache']` só documenta (`:45`).
- As faixas de cor de `ctx` e `cache` vêm do `config.json` por `faixasBarra(dir)` (`src/config/ler.js:172`, chamada em `src/statusline.js:95`).
- O id da sessão aceito pelo plugin casa `^[A-Za-z0-9_-]{1,64}$` e não é membro de `Object.prototype` (`src/base.js:33,174`).

```text
$ grep -n "session_id" src/formato.js
(exit 1 — nenhuma linha)
$ grep -rn "barra.mostrar" src test vscode
(nenhuma linha)
$ grep -c formatarBarra test/formato.test.js test/estado.test.js
test/formato.test.js:29
test/estado.test.js:2
```

### 0.2 Configuração

- A tabela única da configuração é `ITENS` (`src/config/tabela.js:31-81`): 51 itens, 25 booleanos e 26 inteiros. Por grupo: guarda 13, barra 4 (faixas de cor, `:38-41`), alertas 3, painel 2, aprendizado 1, roteamento 9, protecoes 4, saude 15. `PARES` (`:85-90`) guarda os pares com ordem; `ITEM` (`:93`) indexa por id.
- Leitura e validação: `lerConfiguracao(dir)` (`src/config/ler.js:97`), `validar(mudancas, lido)` → `{ ok, erros, afrouxa }` (`:128`).
- Gravação: `gravarConfiguracao(dir, mudancas, { versao, agoraMs })` (`src/config/gravar.js:203`), `voltarAoPadrao` (`:215`), `desfazer(dir, token, opcoes)` (`:229`). Retorno ok: `{ ok: true, versao, desfazer: { antes, versaoDepois, ate }, afrouxou }` (`:196`). Motivos de recusa: `mudou` (trava ocupada `:173`, versão diferente `:185`, token vencido `:232`), `invalido` com `erros`, `erro`. Trava `config.json.lock` vence em 10 s (`:148-149`).
- Agentes e janela gravam no mesmo `config.json`, fora de `ITENS`:
  - `agentes` — `src/agentes/config.js` (`lerArgsAgentes :106`, `combinarAgente :137`, `gravarAgente :153`, `validarAgentes :30`); paleta `src/agentes/paleta.js:14-24` (10 agentes).
  - `janela` — `src/janela.js` (`lerArgsJanela :211`, `validarJanela :53`, `gravarJanela :258`, `descreverJanela :235`).
  - `roteamento.subir[agente]` — `gravarSubida` (`src/roteamento/config.js:62-79`), chamada só pela aprovação do aprendizado (`src/aprendizado/comando.js:176`).
- `gravarAgente`, `gravarJanela` e `gravarSubida` regravam o `config.json` inteiro sem a trava, a versão e o token de desfazer de `gravarOps` (`src/agentes/config.js:153-181`, `src/janela.js:258-277`, `src/roteamento/config.js:62-79`). Não existe função que remova uma subida.
- O item `aprendizado.ligado` de `ITENS` não decide nada: o estado real é `ligado.json` (`src/uso/painel-api.js:25-34`). `git grep -n -F aprendizado.ligado -- src vscode` → `src/config/tabela.js:47` (definição), `src/uso/painel-api.js:33` (sobrescreve com o `ligado.json`), `vscode/janela/janela.js:113,226,493` (exclui).
- `agentes` e `janela` não estão em `ITENS` nem nas abas do VS Code:

```text
$ grep -n -E "'agentes'|'janela'" src/config/tabela.js vscode/janela/janela.js
(nenhuma linha)
```

- Aprendizado ligado mora em `ligado.json` e `settings.json` (OTel), por `ligarAprendizado`/`desligarAprendizado` (`src/uso/painel-api.js:109,124`). Modo leve mora em `saude-modo.json`, acaba em 4 h (`src/saude/modo.js:10,17,29`), gravado por `mudarModo` (`src/uso/painel-api.js:160-165`) e por `/hadouken:saude leve|normal` (`src/hooks/saude.js:24-38`).

### 0.3 Comandos e portão

- Cada comando de configuração é uma skill `disable-model-invocation: true` com corpo inerte e um hook `UserPromptExpansion` que sempre bloqueia a expansão (`decision: block`), então o modelo não é chamado (`hooks/hooks.json:75-88`: liberar `:76`, aprender `:78`, limites `:80`, saude `:82`, janela `:84`, agentes `:86`).
- Portão comum (`src/hooks/comum.js`): `entrypointSdk()` recusa `CLAUDE_CODE_ENTRYPOINT` `sdk*` (`:145-148`); `digitado(entrada)` exige `command_source = 'plugin'` e `expansion_type = 'slash_command'` (`:142-144`). Cada hook confere o próprio `command_name` (`limites.js:48`, `agentes.js:57`, `janela.js:38`).
- `/hadouken:limites` aceita os grupos guarda, barra, alertas, protecoes, saude (`src/config/pedido.js:10`), booleano por `liga`/`desliga` (`:22-25`), inteiro de até 4 dígitos (`:26`).
- Guarda de agenda: nega `CronCreate`, `ScheduleWakeup`, `RemoteTrigger` e MCP de agenda (`src/hooks/guarda-agenda.js:29,34`) cujo texto case `VIGIA` (`:51`: liberar, aprender, janela, agentes, limites) ou `pedeLiberacao` (`src/guarda/caminho.js:759-764`, mesma lista).
- `src/guarda/mensagens.js:117` (`AGENDA_LIBERAR_TEXTO`) e `SECURITY.md:43` (S10), `:61` (S31) citam `/hadouken:agentes` e `/hadouken:janela`. No repositório inteiro, 31 arquivos citam `hadouken:agentes` ou `hadouken:janela` (`git grep -c -E "hadouken:(agentes|janela)" origin/main | wc -l` → `31`).
- N1/N2 (`src/roteamento/regras.js:7-11,42-46`): N1 nega `Explore`, `hadouken:busca` e `hadouken:varredor` com família `opus`/`fable` ou effort `xhigh`/`max` não aprovados; N2 nega `hadouken:busca`, `hadouken:varredor` e `hadouken:mecanico` com família `opus`/`fable` pedida por parâmetro e não aprovada. Aprovado = `roteamento.subir[agente] === familia` ou `agentes.<nome>.model === familia` / `.effort === effort` (`:25-33`). `/hadouken:agentes` não registra mudança de agente como afrouxar (`src/hooks/agentes.js:46-53` não chama `afrouxa`).
- `frouxo` por item (`src/config/tabela.js`, lido em `src/config/ler.js:120-125`): `roteamento.negarN1` e `negarN2` (`:48-49`) e `guarda.perguntar` (`:33`) têm `frouxo: null`, então desligar N1/N2 ou ligar `perguntar` (pergunta em vez de bloquear, `src/hooks/guarda-despacho.js:107,118`) não conta como afrouxar.
- A guarda trata a janela de trabalho como afrouxamento porque ela adia a projeção G2 (`src/guarda/caminho.js:752-754`, `src/hooks/guarda-agenda.js:44-46`, `src/guarda/avaliar.js:81`, `SECURITY.md:43`). Desligar o aprendizado solta o aperto que ele aplicou (`src/guarda/aperto.js:15-17`). `desfazer()` não devolve `afrouxa` (`src/config/gravar.js:236-239`).
- `/hadouken:limites padrao` restaura os 5 grupos, inclusive `guarda.ligada` e `protecoes.*` (`src/hooks/limites.js:35`, texto `src/config/mensagens.js:11`).
- As mensagens de bloqueio N1/N2 apontam `/hadouken:liberar` (`src/guarda/mensagens.js:85-86`). A skill de roteamento cita `/hadouken:agentes` e `/hadouken:janela` (`skills/roteamento/SKILL.md:23,55,85`).
- `/hadouken:aprender` já liga e desliga o aprendizado (`skills/aprender/SKILL.md:3`: `status | ligar | desligar | desfazer | aprovar | recusar`).

### 0.4 Painel do VS Code

- A janela monta abas por `GRUPOS` (`vscode/janela/janela.js:13-17`: guarda, barra, alertas, aprendizado, painel, roteamento, protecoes, saude) e fala com `src/uso/painel-api.js`. Mensagens tratadas em `vscode/extension.cjs:563-588`: `salvar` → `gravarConfiguracao` (`:565`), `voltarPadrao` (`:566`), `desfazer` (`:567-577`), `ligarAprendizado`/`desligarAprendizado` (`:581-582`), `ligarLeve`/`desligarLeve` → `mudarModo` (`:583-585`). A aba desenha booleano novo de um grupo existente sem mudança (`vscode/janela/janela.js:290`).

### 0.5 Módulo de hooks (mods do Claude Code) — medido no protótipo

Protótipo em `~/.claude/dev-mods/7b901deb-…/hadouken-proto` e `proto-intruso`, Claude Code 2.1.334–2.1.336.

1. `hooks.json` com `hooks` (comandos) e `modules` juntos passa no `claude plugin validate` ("Validation passed with warnings", lista os dois). O `hooks.json` do hadouken não tem `modules`:

```text
$ grep -n "modules" hooks/hooks.json
(nenhuma linha)
```

2. `$.command.register({ name: 'config' })` é recusado ("/config" é comando do Claude Code); comando registrado não tem prefixo de plugin. Um hook `command.run` com matcher `{ command: 'hadouken-proto:config' }` intercepta a skill homônima: digitado sem argumento, respondeu "command.run interceptou a skill (origin: composer)" e o `UserPromptExpansion` não rodou. Com argumento (`liga`), o hook chamou `next(e)` e o `UserPromptExpansion` rodou ("UserPromptExpansion operation blocked by hook: proto: forma digitada"; marca gravada 2026-12-08T17:57:32Z com `expansion_type: slash_command`).
3. O CHANGELOG traz "Added Claude Mods" na 2.1.287 (`changelog.md:4745`), mas o módulo já roda na 2.1.286 (quadro abaixo). O hadouken exige 2.1.251 (`package.json:7`). A carga do `hooks.json` é tudo ou nada: a 2.1.250 "registrou zero hooks do plugin" por um evento desconhecido (`SECURITY.md:14`). Medida de 15/12/2026 com o `hooks.json` de `0f60e6d` acrescido de `"modules": ["./painel.tsx"]` (módulo do protótipo como substituto) e controle sem `modules`, sessão `-p` offline, `CLAUDE_CONFIG_DIR` e `HADOUKEN_HOME` isolados, `HADOUKEN_SEM_PAINEL=1`:

| Versão | marca do SessionStart (com / sem módulo) | hook de `/hadouken:limites` (com / sem) | `plugin validate` com módulo | `command.run` do módulo (`-p`) | `.catch` captura erro |
|---|---|---|---|---|---|
| 2.1.251 | sim / sim | sim / sim | falha: `"session.start" is not an event` | não roda | — |
| 2.1.286 | sim / sim | sim / sim | passa | roda, `origin=sdk` | sim |
| 2.1.287 | sim / sim | sim / sim | passa | roda, `origin=sdk` | sim |
| 2.1.300 | sim / sim | sim / sim | passa; acusa hook de portão sem `.catch` | roda, `origin=sdk` | sim |
| 2.1.319 | sim / sim | sim / sim | passa; acusa hook de portão sem `.catch` | roda, `origin=sdk` | sim |
| 2.1.348 | sim / sim | sim / sim | passa; acusa hook de portão sem `.catch` | roda, `origin=sdk` | sim |

  Marca do SessionStart: `<HADOUKEN_HOME>/ativas/<id>` e `guarda-sessoes/<id>` (`src/ativas.js:130-154`). Saída do hook nas 12 sessões: "UserPromptExpansion operation blocked by hook: hadouken: nada mudado. /hadouken:limites só vale digitado numa sessão normal, não em -p nem no SDK." O `validate` passa com o módulo quando o `atom` e o tipo do estado declaram o dono certo (`plugin: 'hadouken'`); com o dono errado falha em todas as ≥2.1.286 ("only a value's owner writes it"). Colunas do `command.run` e do `.catch`: substituto com a skill `config` e um hook que responde sem `next(e)`; `-p "/hadouken:config"` e `-p "/hadouken:config liga"` responderam pelo módulo ("ZZE2E command.run origin=sdk args=liga"); na 2.1.251 o comando seguiu ao modelo ("Not logged in"). Com o hook lançando de propósito, o `.catch` respondeu com `next.error` presente e o comando não caiu no núcleo. Bisseção entre 2.1.252 e 2.1.285 (270, 278, 282, 284, 285): o módulo não roda em nenhuma e todas gravam a marca do SessionStart; até a 2.1.278 a falha é calada; na 2.1.282, 2.1.284 e 2.1.285 o Claude Code mostra "hooks module not loaded: hooks modules are not turned on for installed plugins in this process (early access: set CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1 in its environment to load them)". Primeira versão em que o módulo roda: 2.1.286. Apontado para a pasta do plugin, o `validate` lê o `marketplace.json`; o `plugin.json` se valida pelo caminho do arquivo.
4. `ui.press` (`UiPressArgument`): `surface` (`terminal`/`desktop`/`vscode`/`mobile`) é reescrevível por outro plugin com `next({ ...e, surface })` — no kit de teste, montado em `mobile`, chegou `terminal`; `element`, `plugin` e `requestId` não mudam. Não há método em `$` nem ferramenta que dispare press em botão de outro plugin: os dois `press` dos tipos são do kit de teste (`EnginePress`, `index.d.ts:24594`; mount de teste, `:25125`). `ui.input` e `ui.select` também trazem `surface`; só `ui.press` foi medido.
5. `CommandRunInput` traz `args` e `origin`, sem `command_source` (`index.d.ts:2494-2521`). `PromptOrigin` tem 16 kinds (`:13896-14010`): `composer` (Enter do próprio usuário no terminal), `bridge` (Controle Remoto, celular ou web), `sdk` (`claude -p`, Agent SDK), `task-notification`, `scheduled-trigger` (tarefa agendada ou `/loop`), `peer`, `peer-send-message`, `projects-relay`, `channel` (Slack/Telegram por MCP), `coordinator`, `observer`, `observer-activity`, `auto-continuation`, `unclassified` (canal que o motor não atesta, inclusive socket do mesmo usuário), `slack-ping`, `plugin`. `next(e)` repassa `origin` como recebido. No kit de teste o hook de `command.run` de outro plugin não roda, então a reescrita de `origin` por plugin não foi medida (§9.1-2).
6. `$.process.run(['node', …])` de dentro do módulo: sem shell, cwd da sessão, prazo de 30 s; em sessão, o texto do comando (emitido depois do `process.run`) saiu sem travar. `process.run` rejeita quando o processo não inicia ou passa do prazo (`index.d.ts:5081-5082`) e herda o ambiente da sessão, `HADOUKEN_HOME` incluído (`:12741-12743`).
7. Hook de módulo que lança, estoura prazo ou responde fora da forma é pulado e o comando segue ao núcleo (fail-open), salvo com `.catch` no registro (`index.d.ts:5807-5812,6351-6352`). O `validate` da 2.1.300 e da 2.1.348 acusa "gating hook without .catch: command.run{command=hadouken:config}" no substituto; o da 2.1.286 e o da 2.1.287 não emitem a linha, mas aceitam o `.catch` e capturam o erro (§0.5-3). `$.ui.open` pode devolver `{ isPlaced: false }` (`:3389-3402`).

## 1. Problema

O hadouken espalha a configuração em quatro comandos digitados (`/hadouken:limites`, `/hadouken:agentes`, `/hadouken:janela`, `/hadouken:saude leve`) e numa aba do VS Code que só existe no VS Code. No terminal não há tela para ver e mudar tudo num lugar. E a barra não mostra o id da sessão, então não dá para achar a sessão corrente na tabela "Sessões abertas" do `/hadouken:consumo` nem retomá-la por `claude --resume <id>`.

## 2. Solução

- `/hadouken:config` é o lugar central da configuração. Sem argumento, abre um painel no terminal com todos os itens, operado como o `/config` do Claude Code: lista, seta, Enter, grava na hora. Com argumento, é a forma digitada de qualquer item, inclusive agentes e janela.
- `/hadouken:limites` fica só para os itens numéricos. `/hadouken:agentes` e `/hadouken:janela` saem.
- A barra ganha cinco caixas de marcar (`barra.mostrar.*`) e o segmento do id da sessão, desligado por padrão.

## 3. Cenários e regras de negócio

### 3.1 Barra

- R-B1. Cada segmento `modelo·effort`, `ctx`, `cache`, `sessão`, `versão` aparece só se a caixa correspondente estiver marcada.
- R-B2. Padrões: `modelo`, `ctx`, `cache`, `versao` marcadas; `sessao` desmarcada. Sem a chave no `config.json`, vale o padrão (nenhuma migração).
- R-B3. O segmento da sessão é o `session_id` inteiro do stdin, sem rótulo e sem cor, na penúltima posição (antes de `hadouken N.N.N`; depois de guarda, saúde e marca).
- R-B4. Guarda, saúde e marca do roteamento não têm caixa; seguem os interruptores que já têm.

### 3.2 Comandos

- R-C1. `/hadouken:config` sem argumento: com mods, abre o painel; sem mods (abaixo da 2.1.286, a primeira em que o módulo roda, §0.5-3), mostra a tabela de todos os itens em texto.
- R-C2. `/hadouken:config <item> <valor>`, `<item> padrao`, `padrao`: qualquer item de `ITENS` menos `aprendizado.ligado`, que é recusado com "use /hadouken:aprender ligar|desligar"; booleano por `liga`/`desliga`, inteiro de até 4 dígitos. A tabela mostra o aprendizado pelo estado real (`ligado.json`).
- R-C3. `/hadouken:config agentes <gramática de lerArgsAgentes>` e `/hadouken:config janela <gramática de lerArgsJanela>`: a mesma gramática e os mesmos validadores da v0.6.0, com o prefixo.
- R-C4. `/hadouken:limites` aceita só itens `tipo: 'inteiro'`; booleano é recusado com "use /hadouken:config"; `/hadouken:limites padrao` restaura só os inteiros e responde "limites voltaram ao padrão; para voltar também guarda e proteções: /hadouken:config padrao".
- R-C5. `/hadouken:config padrao` restaura os itens de `ITENS` menos `aprendizado.ligado`; agentes e janela têm `padrao` próprios (`agentes <nome> padrao`, `janela off`).
- R-C6. Toda forma digitada que chega ao `UserPromptExpansion` passa pelo portão comum (`entrypointSdk`, `digitado`, `src/hooks/comum.js:142-148`) e bloqueia a expansão; no caminho do CLI (R-C7) a superfície `mobile` faz o papel do portão; o argumento digitado nunca volta no texto.
- R-C7. Com mods, o módulo intercepta por `command.run` os quatro comandos que gravam configuração ou soltam a guarda — `hadouken:config`, `hadouken:limites`, `hadouken:aprender`, `hadouken:liberar` — e roteia por lista fechada de origem (§0.5-5):
  - `composer`, `sdk` ou `origin` ausente: `next(e)` (exceto `hadouken:config` sem argumento e `composer`, que abre o painel, R-P1); o hook do comando decide como na v0.6.0 (`entrypointSdk` recusa `-p` e Agent SDK; Desktop e VS Code seguem aceitos, decisão 25). No terminal, um `claude -p` aberto pelo Bash recebe `sdk-cli` (spike S12) e o hook o recusa; no VS Code o filho herda `claude-vscode` (C23, `src/hooks/guarda-filha.js:20-23`) e passa: resíduo declarado para `config`, `limites` e `aprender` (o `liberar` tem a regra fixa da P4).
  - `bridge` e `unclassified` sem argumento em `hadouken:config`: CLI `digitado` com argumento vazio (tabela, superfície `mobile`); não abre o painel nem consome o aviso da §3.5.
  - `bridge` e `unclassified`: superfície `mobile`. `config` e `limites` vão ao CLI (`digitado`), que aplica a gramática e só aperta (§3.4); `aprender` com `status` ou sem argumento segue por `next(e)`, o resto recusa; `liberar` recusa.
  - Qualquer outra (`scheduled-trigger`, `task-notification`, `peer`, `peer-send-message`, `projects-relay`, `channel`, `coordinator`, `observer`, `observer-activity`, `auto-continuation`, `slack-ping`, `plugin`) e kind desconhecido: recusa sem `next(e)`.
  - Cada hook tem `.catch`: erro, prazo ou resposta inválida → `next(e)` para `composer`, `sdk` e origem ausente; recusa para o resto. `process.run` que rejeita → recusa.
  - Sem mods (T1), vale só o portão comum.

### 3.3 Painel

- R-P1. Abre só quando o `command.run` de `hadouken:config` chega sem argumento, com `origin.kind === 'composer'`, e `$.ui.open` coloca o painel. Sem argumento e origem que a R-C7 manda a `next(e)` ou à superfície `mobile`: `next(e)`, e o hook mostra a tabela em texto (no `-p`, o hook recusa por `entrypointSdk`). Sem argumento e origem que a R-C7 recusa: recusa. `isPlaced: false`: `next(e)`, tabela em texto.
- R-P2. Abas: guarda, barra, alertas, protecoes, saude, painel, aprendizado, roteamento, agentes, janela. Cada linha: rótulo da tabela, valor atual, `(padrão: x)` quando difere, faixa `mín–máx` nos inteiros, "apertado pelo aprendizado: x" quando `aperto < valor`. Texto só de `tabela.js`, da paleta e de `descreverJanela`, nunca do arquivo.
- R-P3. Booleano: Enter alterna e grava. Inteiro: Enter abre campo; Enter grava. Agente: modelo (`padrão`, `haiku`, `sonnet`, `opus`, `fable`, `off`) e effort por seleção. Janela: campo de texto na gramática de `lerArgsJanela`, ou `off`. Subida aprovada (`roteamento.subir[agente]`): a aba Roteamento traz a lista "subidas aprovadas", uma linha por agente, inclusive fora da paleta (ex.: `Explore`), com remover; os agentes da paleta mostram a subida também na própria linha, procurando a chave `hadouken:<nome>` (a que o aprendizado grava) e depois o nome curto; o remover da linha manda a chave que existe no arquivo. Adicionar subida continua só pela aprovação do aprendizado. Escolher um modelo para um agente desligado o religa: o painel grava `ativo: true` junto, porque `combinarAgente` mantém `ativo: false` ao trocar só o modelo (`src/agentes/config.js:137-143`).
- R-P4. Grava na hora; a linha mostra "gravado" ou o motivo da recusa; mudança sem efeito não grava. "Desfazer última" usa o token de `desfazer` e vale só para itens de `ITENS`; agente, janela e subida não geram token, e a linha mostra o valor anterior.
- R-P5. Aprendizado: o primeiro Enter só arma ("baixa o coletor e grava no settings.json — Enter de novo confirma"); o segundo liga ou desliga. A chamada ao CLI usa `timeoutMs: 600000` (o download do coletor vai até 450 s, `src/aprendizado/baixar.js:37`; o hook do `/hadouken:aprender` tem 600 s, `hooks/hooks.json:79`).
- R-P6. Modo leve: interruptor na aba Saúde; ligado mostra "até HH:MM".
- R-P7. Afrouxar (§3.4) só com `surface` na lista `terminal`, `desktop`, `vscode`; qualquer outra (`mobile` ou nome desconhecido) recusa na linha com o motivo. Vale para `ui.press`, `ui.input` e `ui.select`. Apertar passa em qualquer superfície.

### 3.4 O que é afrouxar

- Item de `ITENS`: o que `validar(...).afrouxa` disser, com estes valores em `tabela.js`: `roteamento.negarN1` e `negarN2` com `frouxo: 'desligar'`; `guarda.perguntar` com `frouxo: 'ligar'` (false → true afrouxa), sentido que `validar` reconhece. Gravar o valor atual ou voltar ao padrão num item com aperto ativo do aprendizado afrouxa (solta o aperto), no painel e na forma digitada; sem aperto, a mesma gravação responde `semEfeito`.
- Agente: afrouxa só quando a mudança aprova algo que o valor ANTERIOR não aprovava. `afrouxaAgente(nome, antes, depois)` decide por valor, não por marca: para cada par modelo × effort de despacho, avalia N1/N2 com a config `antes` e com a config `depois`; afrouxa se algum par passa a ser aprovado. Exemplos: `busca` de `opus·xhigh` para `opus` aperta; `busca` de `opus` para `fable` afrouxa (N1 negava `fable` antes); `fable` para `opus` afrouxa (a config aprova o valor exato; `opus` não era aprovado); `xhigh` para `max` afrouxa. Religar um agente desligado (`on`, `padrao` ou escolher modelo depois de `off`) afrouxa: o agente desligado era negado em todo despacho. Desligar, rebaixar e remover subida apertam; voltar ao padrão aperta, salvo quando religa. Effort alto num agente que N1/N2 não cobrem (ex.: `mecanico` em `max`) não afrouxa por esta regra, embora custe mais (decisão 19).
- Janela: toda gravação afrouxa, inclusive `off`: com `horizonte7dH` entre o estouro previsto com janela e sem ela, tirar a janela pode impedir o G2 de disparar (reproduzido na auditoria da Fatia 6: segunda 11:00, 73 %, 3 pt/h → estouro em 6 h com `seg-sex 9-21` e 9 h sem janela).
- Aprendizado no painel: ligar e desligar só nas superfícies permitidas — desligar solta o aperto; ligar baixa um binário e grava o `settings.json`.
- Desfazer: afrouxa quando desfaz um aperto; o CLI calcula `afrouxa` sobre o estado que o token restaura.
- Modo leve e as 5 caixas `barra.mostrar.*`: não afrouxam (`frouxo: null`).

### 3.5 Registro do que afrouxou

Decisão 21: toda gravação que afrouxa pelo código do plugin deixa rastro e avisa a pessoa na sessão seguinte.

- R-E1. Gravação com sucesso que afrouxa (§3.4) grava o evento `config-afrouxada` em `guarda-eventos.json` e soma o alvo ao aviso pendente `config-afrouxada-avisar.json`. Os itens de `ITENS` registram no gravador comum (`gravarOps` em `src/config/gravar.js`: `gravarConfiguracao`, `voltarAoPadrao`, `desfazer`), por qualquer caminho: forma digitada, painel, janela do VS Code (`src/uso/painel-api.js`, superfície `vscode`) e import direto (superfície `desconhecida`). Agentes e janela registram na forma digitada e no CLI do painel; `aprendizado` registra em `src/uso/painel-api.js` (painel e VS Code), só quando o estado muda. O `afrouxa` é calculado em toda superfície. `gravar` com vários itens registra um evento por item que afrouxou.
- R-E2. Detalhe do evento e do item: `<superficie>:<alvo>`, com alvo = id do item (`guarda.teto5h`), `agente.<nome>`, `janela` ou `aprendizado`; voltar ao padrão e desfazer registram um alvo por id que afrouxou. Detalhe fora da regra `DETALHE` (`src/guarda/registros.js:56-57`) é gravado como `null` no evento, como os outros eventos, e como `desconhecido` no aviso, para o aviso não sumir; superfície que não é texto vira `desconhecida`.
- R-E3. Enquanto houver aviso pendente, todo SessionStart mostra à pessoa, no `systemMessage` (fora do contexto do Claude): "hadouken: a config foi afrouxada desde a última sessão: <alvo> (<superfície>, <dd/mm HH:MM>) (×N); … e mais N. Para revisar: /hadouken:config." Até 5 alvos, por prioridade — `guarda.*`, `protecoes.*`, `roteamento.*`, `agente.*`, `janela`, `aprendizado`, resto — e, na mesma prioridade, o mais recente; "(×N)" quando o alvo afrouxou N > 1 vezes; "e mais N" conta os alvos não mostrados. O aviso só sai quando a pessoa abre o `/hadouken:config` (decisão 24): a forma digitada que passou os portões lê o aviso antes de executar, antepõe a linha à resposta e apaga só os alvos lidos (mesmo `alvo`, `n` e `ultimo`); o painel lê sem apagar, abre, e só com `isPlaced === true` mostra a linha no topo e apaga os alvos lidos. O afrouxamento feito pela própria ação fica no aviso e aparece na vez seguinte: nenhuma ação apaga o próprio rastro. SessionStart, `-p`, SDK, `/hadouken:limites`, o Controle Remoto e as releituras do painel não apagam.
- R-E4. Apertar, gravação sem efeito e recusa (superfície, `mudou`, `invalido`, erro) não registram.
- R-E5. Ficam com o registro que já têm: `/hadouken:liberar off|on` (evento `guarda-ligada` e "guarda desligada" na barra) e `/hadouken:aprender` digitado (fluxo próprio).

## 4. Arquitetura

### 4.1 Arquivos que nascem

| Arquivo | Responsabilidade |
|---|---|
| `skills/config/SKILL.md` | skill `config`, `disable-model-invocation: true`, corpo inerte ("o hook não rodou; nada mudado") |
| `src/hooks/config.js` | `UserPromptExpansion` de `hadouken:config`: portão, roteia para itens (`gravarConfiguracao`/`voltarAoPadrao`), `agentes` (`src/agentes/config.js`), `janela` (`src/janela.js`); sem argumento, tabela em texto |
| `src/config/pedido.js` (função nova `lerPedidoConfig`) | gramática fechada do `/hadouken:config` |
| `src/config/comando.js` | `executarPedidoConfig({ dir, comando, args, agoraMs, superficie })` com `comando` = `config` ou `limites`: gramática, `afrouxa` de toda mudança (§3.4) e portão de superfície antes de gravar; único caminho de `src/hooks/config.js`, do `/hadouken:limites` e de `src/painel-cli.js digitado`, para as formas não divergirem |
| `src/config/trava.js` | trava `config.json.lock`, versão (sha) e backup de `gravarOps`, usados por `src/config/gravar.js`, `src/agentes/config.js`, `src/janela.js`, `src/roteamento/config.js` e `src/guarda/config.js`; existe para evitar o ciclo `roteamento/config.js → gravar.js` (reproduzido: `ReferenceError: Cannot access 'PADRAO_ROTEAMENTO' before initialization`) |
| `src/painel-cli.js` | CLI do painel: um comando por chamada (`ler`, `gravar`, `padrao`, `desfazer`, `agente`, `subida-remover`, `janela`, `aprendizado`, `modo`, `digitado`), JSON no argumento, JSON no stdout, sai sempre com 0; aplica a regra de superfície (recebe `superficie`) e calcula `afrouxa` de toda mudança (§3.4), por `src/config/comando.js` |
| `hooks/painel.tsx` | módulo de hooks: `command.run` de `hadouken:config`, `hadouken:limites`, `hadouken:aprender` e `hadouken:liberar`, cada um com `.catch` (R-P1, R-C7); `ui.render` do painel, `ui.press`/`ui.input`/`ui.select`; chama `src/painel-cli.js` por `$.process.run(['node', <raiz>/src/painel-cli.js, ...])`, prazo padrão de 30 s e 600 s no aprendizado |
| `types/index.d.ts` | contrato do `$.state` do painel (aba, foco, linha em edição, última mensagem, token de desfazer, confirmação armada); dono `plugin: 'hadouken'` no tipo e no `atom` do módulo |
| `hooks/painel.test.tsx` | testes do módulo no `claude plugin test`, superfícies `terminal`, `desktop`, `mobile` e uma desconhecida |
| `src/config/afrouxada.js` | `registrarAfrouxada(dir, superficie, alvo, agoraMs)`: evento `config-afrouxada` e alvo somado ao aviso pendente; `avisoAfrouxadas(dir)`: a linha da R-E3, a linha fixa de ilegível ou `null`, só leitura; `lerAvisoAfrouxadas(dir)`: `{ linha, vistos }`; `marcarAfrouxadasVistas(dir, vistos)`: remove só os alvos vistos (aviso ilegível: arquivo e link por `unlink`, pasta só se vazia, nunca recursivo). Registrar e consumir sob a trava própria `config-afrouxada-avisar.lock` (técnica de `src/config/trava.js`). Nenhuma lança |

### 4.2 Arquivos que mudam

- `hooks/hooks.json`: `"modules": ["./painel.tsx"]`; entrada `UserPromptExpansion` de `hadouken:config`; saem as de `janela` e `agentes`.
- `.claude-plugin/plugin.json`: `"types": "./types/index.d.ts"`; versão.
- `src/config/tabela.js`: 5 itens `barra.mostrar.*` (§4.4); `frouxo: 'desligar'` em `roteamento.negarN1`/`negarN2`; `frouxo: 'ligar'` em `guarda.perguntar`; comentário dos sentidos (`:7-8`).
- `vscode/janela/janela.js`: a cópia da regra de afrouxar (`:100-106`) reconhece `'ligar'`; o aviso "desfaz o aperto do aprendizado neste item" (`:36`) só nos itens que o aprendizado aperta (`APERTO`, `src/config/gravar.js:26`).
- `src/config/ler.js`: `partesBarra(dir)` → `{ modelo, ctx, cache, sessao, versao }`, na mesma leitura de `faixasBarra` (uma leitura do `config.json` por redesenho); `validar` reconhece `frouxo: 'ligar'`.
- `src/config/gravar.js`, `src/agentes/config.js`, `src/janela.js`, `src/roteamento/config.js`: `gravarAgente`, `gravarJanela` e `gravarSubida` passam pela trava e pela versão de `src/config/trava.js` (`gravar.js` importa a trava de lá), sem token de desfazer; mudança sem efeito não grava (como `src/agentes/config.js:175`); função nova `removerSubida(dir, agente, { versao, agoraMs })`. `gravarGuardaLigada` (`src/guarda/config.js`, chamada pelo `/hadouken:liberar off|on`) também passa pela trava, sem versão e sem backup, com até 5 tentativas de 20 ms quando a trava está ocupada: em corrida com outra gravação no mesmo instante, nenhuma das duas some.
- `src/formato.js`: `formatarBarra` aceita `partes` e `sessao`; pula parte desmarcada; segmento da sessão penúltimo.
- `src/statusline.js`: passa `partes` e `entrada.session_id`.
- `src/config/pedido.js`, `src/hooks/limites.js`, `src/config/mensagens.js`, `skills/limites/SKILL.md`: `limites` só inteiros e texto do `padrao` (R-C4); textos do `config`.
- `src/agentes/config.js`: `afrouxaAgente(nome, antes, depois)` sobre a entrada já combinada (§3.4).
- `src/hooks/guarda-agenda.js:51` e `src/guarda/caminho.js:759-764`: vigiam `hadouken:config` (não `/config` solto, que casaria `/config.json` e o `/config` do Claude Code); mantêm os nomes antigos.
- `src/guarda/mensagens.js:117`, `src/hooks/guarda-agenda.js:54`, `skills/roteamento/SKILL.md:23,55,85`, comentários e textos de uso em `src/agentes/config.js` e `src/janela.js`: `/hadouken:config agentes …`, `/hadouken:config janela …`. As mensagens N1/N2 (`src/guarda/mensagens.js:85-86`) seguem apontando `/hadouken:liberar`.
- `SECURITY.md`: S10 e S31 com os nomes novos; S10 registra que, com mods, a origem fecha o disparo agendado nos quatro comandos; item novo S32 (§4.5).
- `README.md`, `README.en.md`, `wiki/`: comando central; `limites` só números.
- `src/guarda/registros.js`: `'config-afrouxada'` em `TIPOS_EVENTO`.
- `src/config/comando.js` e `src/painel-cli.js`: `afrouxa` calculado em toda superfície; depois de gravação com sucesso que afrouxou, `registrarAfrouxada` (R-E1).
- `src/hooks/session-start.js`: `avisoAfrouxadas` entra no `aoUsuario` (`systemMessage`) em toda sessão, sem apagar; sem aviso pendente, custa um `lstat`, como `reparos-avisar.json`.
- `src/config/gravar.js` (`gravarOps`) e `src/uso/painel-api.js`: registro da R-E1 com `opcoes.superficie`; `src/config/comando.js` e `src/painel-cli.js` passam a superfície e registram só agentes e janela.
- `src/hooks/config.js`, `src/painel-cli.js` (`ler` devolve `afrouxadas`; `visto: true` consome) e `hooks/painel.tsx` (abertura lê com `visto: true`, linha no topo): consumo da R-E3.
- `.github/workflows/ci.yml`: job `kit` em `ubuntu-latest`, Node 24, `npm install -g @anthropic-ai/claude-code@2.1.352`, `claude plugin validate .claude-plugin/plugin.json` e `claude plugin test .`; o job `instalacao` não muda.

### 4.3 Arquivos que saem

`skills/agentes/`, `skills/janela/`, `src/hooks/agentes.js`, `src/hooks/janela.js` (a lógica migra para `src/hooks/config.js`; `src/agentes/*` e `src/janela.js` ficam).

### 4.4 Modelo de dado

Chaves novas em `~/.claude/hadouken/config.json`, grupo `barra`, `tipo: 'booleano'`, `frouxo: null`:

| id | caminho | rótulo | padrão |
|---|---|---|---|
| `barra.mostrar.modelo` | `barra.mostrar.modelo` | Barra: mostrar modelo | `true` |
| `barra.mostrar.ctx` | `barra.mostrar.ctx` | Barra: mostrar contexto | `true` |
| `barra.mostrar.cache` | `barra.mostrar.cache` | Barra: mostrar cache | `true` |
| `barra.mostrar.sessao` | `barra.mostrar.sessao` | Barra: mostrar id da sessão | `false` |
| `barra.mostrar.versao` | `barra.mostrar.versao` | Barra: mostrar versão | `true` |

Sem migração: chave ausente vale o padrão. Agentes, janela, subida, `ligado.json` e `saude-modo.json` não mudam de formato nem de lugar.

Evento novo em `~/.claude/hadouken/guarda-eventos.json` (formato que já existe, `{ eventos: [{ at, tipo, detalhe }] }`, os 200 mais novos): `tipo: 'config-afrouxada'`, `detalhe` da R-E2.

Arquivo novo `~/.claude/hadouken/config-afrouxada-avisar.json`, gravado por `gravarJsonAtomico`, lido com `lstat` e teto de 16 KiB como `reparos-avisar.json` (`src/saude/reparo.js:76-103`), apagado só quando a pessoa abre o `/hadouken:config` (R-E3):

| campo | tipo | regra |
|---|---|---|
| `v` | inteiro | `1` |
| `alvos` | lista de 1 a 64 | `{ alvo, superficies: [texto], n: inteiro ≥ 1, ultimo: ISO 8601 }`, um por alvo da R-E2 |

Fora do formato (E3): `alvos` vazio ou com mais de 64, campo fora do tipo, `alvo` fora da regra `DETALHE`, `ultimo` que não é data ISO; também link simbólico, pasta ou arquivo acima do teto.

### 4.5 Segurança

- Com mods, os quatro comandos de configuração e liberação só seguem ao hook com `composer`, `sdk` (o hook recusa `-p` e Agent SDK pelo entrypoint) ou sem origem; um `claude -p` aberto pelo Bash no VS Code herda `claude-vscode` e passa, e a P4 só nega `claude` pelo Bash com a guarda disparada (resíduo declarado para `config`, `limites` e `aprender`; o `liberar` tem a regra fixa da P4; a gravação deixa o evento da §3.5 e o alvo no aviso); Controle Remoto e canal não atestado só apertam; tarefa agendada, `/loop`, notificação, outra sessão, canal de MCP, coordenador, observador e plugin são recusados (R-C7). Isso fecha, com mods, o disparo agendado que o `SECURITY.md:136` deixa só ao `disable-model-invocation`. O motor pula hook de módulo que lança ou estoura prazo (fail-open); o `.catch` de cada hook fecha.
- S32 (novo): "`surface` do clique, da entrada e da seleção é reescrevível por outro plugin instalado. O portão de afrouxar por superfície barra o app móvel e superfície desconhecida; `desktop` e `vscode` são permitidas por decisão do mantenedor. Plugin malicioso já roda processo como o usuário e grava o `config.json` direto (S14); a forja não lhe dá poder novo."
- O modelo não alcança o painel: não há ferramenta nem método que dispare clique.
- O CLI do painel está no mesmo caso da R1/S14: o modelo já alcança `gravarConfiguracao` pelo shell (`node -e "import('./src/config/gravar.js')…"`), e o CLI só encurta o caminho; a `superficie` que ele recebe é autodeclarada. Mitigações: as da S14 (P4 best-effort, texto do bloqueio, barra mostrando toda liberação) e o registro da §3.5: a gravação que afrouxa pelo CLI chamado pelo shell, com `superficie` forjada, também grava o evento e o aviso da sessão seguinte. A escrita direta no `config.json` pelo shell e a remoção do aviso pendente continuam sem rastro (R1). Nenhuma regra nova na P4, que negaria também `node --test test/painel-cli.test.js` e o próprio e2e.

## 5. Fatias

Cada fatia entrega comportamento observável; a anterior continua funcionando.

### Fatia 1 — Barra com partes escolhidas e id da sessão

5 itens em `tabela.js`, `partesBarra`, `formatarBarra`, `statusline`. Prova: marcar "mostrar id da sessão" → a barra do terminal mostra o UUID antes de `hadouken 0.6.0` (a versão sobe na Fatia 7); desmarcar "mostrar contexto" → `ctx` some. A marcação roda pela mesma função que a aba do VS Code chama (`src/uso/painel-api.js`), porque os shims da extensão apontam a versão instalada (`src/hooks/session-start.js:14-16`); a prova visual na aba só vale depois da 0.7.0 instalada. `/hadouken:limites barra.mostrar.sessao liga` também funciona nesta fatia (o grupo barra ainda é aceito).

### Fatia 2 — `/hadouken:config` digitado; `/hadouken:limites` só números

Skill, hook, `lerPedidoConfig`, mensagens, recusa de `aprendizado.ligado`, vigia da agenda e `pedeLiberacao` com `hadouken:config`. Prova: `/hadouken:config` → tabela de todos os itens; `/hadouken:config barra.mostrar.sessao liga` → barra muda; `/hadouken:limites barra.mostrar.sessao liga` → recusa "use /hadouken:config"; `/hadouken:limites guarda.teto5h 90` → gravado; `/hadouken:limites padrao` → texto que aponta `/hadouken:config padrao`; tarefa agendada com `/hadouken:config guarda.teto5h 99` → negada.

### Fatia 3 — Agentes e janela no `/hadouken:config`

Ramos `agentes` e `janela`, remoção das skills e hooks, gravação de agentes, janela e subida pela trava e versão, mensagens, `SECURITY.md` S10/S31. Prova: `/hadouken:config agentes busca opus` → despacho `hadouken:busca` com `model: opus` passa; `/hadouken:config agentes busca padrao` → N1 nega; `/hadouken:agentes` → comando desconhecido; `/hadouken:config janela seg-sex 9-21` → SessionStart com o esperado da janela; a gravação de `guarda.teto7d` pela função que a extensão chama (`src/uso/painel-api.js`) enquanto `/hadouken:config janela …` grava → nenhuma das duas se perde (uma recebe `mudou`); os shims da extensão apontam a versão instalada (`src/hooks/session-start.js:14-16`), então a prova na aba do VS Code só vale depois da 0.7.0 instalada.

### Fatia 4 — Painel abre e alterna

Começa repetindo a medida da §0.5-3 com o módulo real (§9.1-1); se uma versão suportada perder hooks de comando, a arquitetura volta à decisão do mantenedor antes de seguir. `hooks/painel.tsx` com o `command.run` de `hadouken:config` já com `.catch`, `src/painel-cli.js` (`ler`, `gravar`), `types/index.d.ts`, portão de abertura (R-P1). Prova: `/hadouken:config` → painel; Enter em "Barra: mostrar id da sessão" → barra mostra o UUID; `-p "/hadouken:config"` → não abre.

### Fatia 5 — Painel completo

Inteiros e pares, padrão por item e geral, desfazer, conflito `mudou`, agentes, janela, subida, aprendizado com confirmação, modo leve. Prova: editar `guarda.teto5h`; cruzar `barra.ctx.amarelo` acima do vermelho → recusa na linha; desfazer; a leitura pela função que a extensão chama (`src/uso/painel-api.js`) mostra o valor novo (os shims da extensão apontam a versão instalada, `src/hooks/session-start.js:14-16`; a aba do VS Code só vale depois da 0.7.0 instalada); `agentes revisor opus high` no painel → despacho com opus; janela gravada; modo leve "até HH:MM".

### Fatia 6 — Portão de afrouxar por superfície

`superficie` no `painel-cli.js` (lista de permitidas), `afrouxaAgente`, `frouxo` de `negarN1`/`negarN2`/`perguntar`, janela, aprendizado e desfazer sob a regra, origem da forma digitada nos quatro comandos com `.catch` (R-C7), S32. Prova: no kit de teste, afrouxar `guarda.teto5h` e `agentes busca opus` em `mobile` → recusado; em `terminal` → gravado; apertar em `mobile` → gravado; superfície desconhecida → recusado; desfazer de um aperto em `mobile` → recusado; `command.run` com argumento e `origin: bridge` afrouxando → recusado; `/hadouken:limites guarda.teto7d 100` e `/hadouken:liberar` com `bridge` → recusados; os quatro com `scheduled-trigger` → recusados; hook que lança com `bridge` → recusa; `plugin validate` sem a linha "gating hook without .catch". O kit é a evidência: o mantenedor não usa Controle Remoto (17/12/2026).

### Fatia 7 — Versão e documentação

0.7.0 em `package.json:3`, `.claude-plugin/plugin.json:4`, `.claude-plugin/marketplace.json:7`; README, wiki, imagem da barra com o id. Prova: `/hadouken:saude` mostra 0.7.0; README cita `/hadouken:config` como entrada.

### Fatia 8 — Registro do que afrouxou e kit no CI

`src/config/afrouxada.js`, tipo de evento, chamadas em `comando.js` e `painel-cli.js`, aviso no SessionStart, `SECURITY.md` (R1, S14), job `kit` no CI. Prova: em sessão isolada, `/hadouken:config guarda.teto5h 95` (afrouxa) → `guarda-eventos.json` com `config-afrouxada` `terminal:guarda.teto5h`; sessão nova → a mensagem de abertura mostra a linha da R-E3; outra sessão → a linha de novo; `/hadouken:config` digitado → a resposta começa pela linha; sessão seguinte → sem a linha; `-p "/hadouken:config"` → recusado pelo hook (`entrypointSdk`), aviso intacto; `/hadouken:config guarda.teto5h 85` (aperta) → sem evento; o CLI do painel chamado por script com `superficie: 'terminal'` afrouxando → evento e aviso; job `kit` verde no push do PR.

## 6. Casos de borda

| # | Cenário | Tratamento |
|---|---|---|
| B1 | `session_id` válido fora do formato UUID | mostra inteiro |
| B2 | `session_id` ausente ou inválido em `formatarBarra` | segmento some, sem `—` |
| B3 | 5 caixas desmarcadas e sem guarda, saúde e marca | linha vazia permitida |
| B4 | `modelo` desmarcado | effort some junto |
| B5 | `barra.mostrar.x` com tipo errado no arquivo | padrão do item e aviso na tabela do `/hadouken:config` |
| B6 | `config.json` ilegível | barra com os padrões |
| B7 | `/hadouken:config padrao` | tudo ao padrão, sessão some; `/hadouken:limites padrao` não mexe nas caixas |
| B8 | subagente ou sessão filha | mostra o id que vier no stdin |
| B9 | terminal estreito | UUID não é truncado pelo plugin |
| B10 | `NO_COLOR` | sem efeito no segmento |
| T1 | Claude Code de 2.1.251 a 2.1.285 (módulo não roda; da 2.1.282 à 2.1.285 o Claude Code mostra "hooks module not loaded", §0.5-3) | `/hadouken:config` sem argumento → tabela em texto; forma digitada funciona; guarda intacta (§0.5-3); `claude plugin validate` da 2.1.251 falha com o módulo, sem efeito na carga |
| T2 | `-p`, Agent SDK | forma digitada recusada pelo hook (`RECUSADO_ENTRYPOINT`); painel não abre |
| T3 | `node` do CLI falha, trava ou passa de 30 s | linha "não gravado", valor exibido volta ao do arquivo; na forma digitada, recusa |
| T4 | `config.json` mudou por fora entre ler e gravar | `mudou` → recarrega e avisa; não regrava sozinho |
| T5 | item apertado pelo aprendizado | linha mostra o aperto; afrouxar avisa "desfaz o aperto" |
| T6 | afrouxar em `mobile` | recusado na linha; apertar passa |
| T7 | inteiro fora da faixa ou não inteiro | recusado com a faixa; nada gravado |
| T8 | painel aberto em 2 sessões | cada gravação atômica; a segunda cai em T4 |
| T9 | hot reload com painel aberto | redesenha lendo o arquivo; nenhum valor só na memória do módulo |
| T10 | `/hadouken:limites <booleano> liga` | recusado com "use /hadouken:config" |
| T11 | download do coletor do aprendizado falha | estado real segue desligado; linha mostra a falha |
| T12 | painel mais estreito que a linha | rótulo quebra; valor e estado nunca cortados |
| M1 | `/hadouken:agentes` ou `/hadouken:janela` depois da atualização | comando desconhecido do Claude Code (aceito, decisão 17) |
| M2 | tarefa agendada com `/hadouken:config …` | guarda de agenda nega |
| M3 | `config.json` da 0.6.0 com `agentes` e `janela` | lido sem mudança |
| M4 | skill de roteamento | cita `/hadouken:config agentes <nome> <modelo>`; mensagens N1/N2 seguem em `/hadouken:liberar` |
| M5 | sessão aberta antes da atualização | roda os hooks antigos até `/exit` + `claude -c` (aviso de versão existente, `src/instalacao.js:155-156`) |
| M6 | `/hadouken:limites padrao` com a guarda desligada | guarda segue desligada; o texto aponta `/hadouken:config padrao` |
| P1 | painel pedido pelo Controle Remoto (`bridge`) | não abre; tabela em texto (R-P1) |
| P2 | `scheduled-trigger`, `peer`, `plugin`, `task-notification` | não abre |
| P3 | painel aberto no terminal e botão apertado pelo celular | `surface: mobile` → só aperta |
| P4 | `agentes busca opus` em `mobile` | recusado (afrouxa N1) |
| P5 | outro plugin reescreve `surface` | S32: aceito como risco equivalente a S14 |
| P6 | modelo roda `node src/painel-cli.js gravar …` pelo shell | risco R1/S14 (§4.5); P4 best-effort |
| P7 | forma digitada com argumento pelo Controle Remoto (`bridge`) | CLI com superfície `mobile`: aperta, afrouxar recusado |
| P8 | `surface` fora da lista conhecida | tratado como não permitido para afrouxar |
| P9 | "desfazer última" que desfaz um aperto, em `mobile` | recusado |
| T13 | ligar o aprendizado leva mais de 30 s | prazo de 600 s; morte por prazo cai em T11 |
| T14 | Desktop ou VS Code carimbam `sdk` | segue ao hook como na v0.6.0 (`claude-vscode` passa no `entrypointSdk`) |
| T16 | Desktop ou VS Code carimbam `unclassified` | superfície `mobile`: aperta, afrouxar recusado; sem medida nesta frente (§9.1-5) |
| T17 | `$.ui.open` devolve `isPlaced: false` | `next(e)`: tabela em texto |
| T18 | Enter num valor igual ao gravado; remover subida inexistente | nada gravado, sem giro de backup |
| P10 | `/hadouken:limites guarda.teto7d 100` pelo Controle Remoto | CLI com superfície `mobile`: recusado (afrouxa) |
| P11 | `/hadouken:liberar` pelo Controle Remoto | recusado |
| P12 | `/hadouken:aprender desligar` pelo Controle Remoto; `status` | recusado; `status` responde |
| P13 | um dos quatro comandos por tarefa agendada, `/loop`, canal de MCP ou outra sessão, com mods | recusado pelo módulo |
| P14 | hook do módulo lança, estoura prazo, ou o `process.run` falha | `.catch`: `composer`/`sdk`/sem origem seguem ao hook; o resto recusa |
| T15 | `/hadouken:config aprendizado.ligado desliga` | recusado: "use /hadouken:aprender ligar|desligar" |
| E1 | gravação que afrouxa e falha (`mudou`, `invalido`, erro) ou é recusada pela superfície | sem evento e sem aviso |
| E2 | apertar ou gravação sem efeito | sem evento e sem aviso |
| E3 | aviso pendente ilegível, acima de 16 KiB, link simbólico, pasta ou com campos fora do formato | linha fixa "o aviso de config afrouxada está ilegível; revise com /hadouken:config." em toda sessão, até a pessoa abrir o `/hadouken:config` (remoção segura; pasta com conteúdo fica e a linha segue) |
| E4 | várias sessões abrem com aviso pendente; sessão sem pessoa (`-p`, SDK, `claude -p` aberto pelo Bash) | todas mostram a linha ou nada; nenhuma apaga o aviso |
| E5 | falha ao gravar o evento ou o aviso | a gravação da config fica; nada lança; a resposta ao usuário não muda |
| E6 | muitos afrouxamentos antes da revisão, inclusive inundação de um alvo para esconder outro | o aviso agrega por alvo (até 64, com contagem); a linha mostra 5 por prioridade, com `guarda.*` e `protecoes.*` primeiro, e "e mais N" |
| E7 | o evento sai do registro (200 mais novos) antes da sessão seguinte | o aviso não depende do registro |
| E8 | o shell grava o `config.json` direto ou apaga o aviso pendente | sem rastro (R1, `SECURITY.md`) |
| E10 | vários processos registram ao mesmo tempo; um registro chega entre a leitura e o consumo | a trava do aviso serializa: nenhum alvo se perde; o consumo remove só os alvos lidos |
| E11 | `ui.open` lança ou devolve `isPlaced: false` | o aviso fica; a resposta do hook segue |
| E9 | o cálculo de `afrouxa` falha numa gravação com sucesso | conta como afrouxou (§3.4, na dúvida, afrouxa): evento e aviso, possivelmente falsos |

## 7. Decisões de teste

- **Bom teste** exercita a superfície pública e confere o efeito observável (stdout do hook, arquivo gravado, linha da barra, JSON do CLI, árvore do painel).
- **Costuras:**
  1. **Barra** — `formatarBarra` com `partes` e `sessao` (B1–B10); `partesBarra` com `config.json` de fixture. Prior art: `test/formato.test.js`, `test/statusline.test.js`.
  2. **Hooks** — JSON no stdin, JSON no stdout, HOME temporário: `UserPromptExpansion` de `config` (itens, agentes, janela, portão, T10), `limites` só inteiros, guarda de agenda com `hadouken:config`. Prior art: `test/limites.test.js`, `test/agentes-comando.test.js`, `test/janela-comando.test.js`, `test/guarda-hooks.test.js`.
  3. **CLI do painel** — `node src/painel-cli.js <comando> <json>` com HOME temporário: cada comando, `mudou`, `invalido`, regra de superfície com lista de permitidas, `afrouxa` de item, agente, janela, aprendizado e desfazer, `removerSubida`, `digitado` com superfície `mobile`.
  4. **Módulo** — `claude plugin test` em `hooks/painel.test.tsx`, superfícies `terminal`, `desktop`, `mobile` e uma desconhecida: abre só com `composer`; sem argumento e origem recusada → recusa; com argumento e `composer` chama `next`; com argumento e `bridge` vai ao CLI com `mobile`; `ui.press`, `ui.input`, `ui.select`; recusa afrouxar fora da lista; T3 com `process.run` simulado; R-C7 nos quatro comandos com cada um dos 16 kinds, um desconhecido e origem ausente; `.catch` com hook que lança; `isPlaced: false`.
- **Gravação concorrente** — agentes, janela e subida contra `gravarConfiguracao` com trava ocupada e versão diferente (prior art `test/config-gravar.test.js`).
- Paridade: a lista de ids que o painel mostra é igual a `ITENS` + agentes da paleta + janela.
- Regressão: a suíte inteira passa. Mudam: `test/agentes-comando.test.js` e `test/janela-comando.test.js` (migram para `config`); os que afirmam `GRUPOS_LIMITES` aceitando booleano; as asserções de `formatarBarra` com `partes`; `test/renome.test.js:43-45`; `test/guarda-ameacas.test.js:87-89` (contagem de hooks: 50 → 51 na Fatia 2, 49 na Fatia 3); `test/hooks-entrada-hostil.test.js:38-43`; `test/roteamento-skill.test.js:36-37`; `test/protecoes.test.js:94`; `test/guarda-hooks.test.js` (vigia com `hadouken:config`).
- **Mutação** no fim, antes do PR, só nas linhas alteradas (`hadouken-kit:mutacao`).

## 8. Fora do escopo

- Régua do `hadouken-kit`, regras e prazos do `/hadouken:liberar`, aprovações do aprendizado, plano da conta. Desses comandos só a origem entra, pela R-C7.
- Falso positivo da guarda em comando de shell só de leitura com `claude` + `hadouken` + `$`/`{`/`?` (frente própria).
- Aba nova no VS Code para agentes e janela.
- Adicionar subida de agente pelo painel.

## 9. Perguntas abertas

### 9.1 Fatos a medir

1. (Fatia 4, medido em 18/12/2026) O quadro da §0.5-3 se repete com o módulo real: em 2.1.251, 2.1.285, 2.1.286, 2.1.348 e 2.1.352, `-p` com `--plugin-dir`, a marca do SessionStart e os hooks de comando de `/hadouken:limites` e `/hadouken:config` respondem; o `validate` da 2.1.251 falha só por `"session.start" is not an event`, sem efeito na carga; a 2.1.285 avisa "hooks module not loaded"; o módulo roda a partir da 2.1.286.
2. (Fatia 6, medido em 18/12/2026) Outro plugin não consegue reescrever `origin` do `command.run` de `hadouken:config`: em sessão real com uma cópia do `proto-intruso` (`next({ ...e, origin: { kind: 'bridge' } })`), o Claude Code pula o hook do intruso ("command.run hook skipped: … next() passed an argument with an origin other than the engine set") e o hadouken recebe a origem real (`composer`).
3. (Fatias 4 e 5, medido em 18/12/2026) `$.process.run` não pede permissão ao usuário: nenhum pedido em sessão real com `--permission-mode default` nem em modo automático. Latência medida entre o Enter e o "gravado" no painel: 0,27–0,78 s. No `timeoutMs`, o Claude Code mata o filho e rejeita a chamada; o painel mostra "não gravado" e relê o arquivo.
4. (Fatia 8) O job `kit` roda `claude plugin validate` e `claude plugin test` no GitHub Actions sem login? Medido no primeiro push do PR.
5. Que `origin.kind` o Desktop e a extensão do VS Code carimbam num comando digitado? Sem medida nesta frente: o mantenedor usa só o terminal (17/12/2026). `composer` ou `sdk`: nada muda para quem usa esses clientes; `unclassified`: a forma digitada lá só aperta (D1). O README registra a limitação; o Controle Remoto fica provado pelo kit de teste.

### 9.2 Decisões do mantenedor

| # | Decisão | Data |
|---|---|---|
| 1 | id da sessão na barra do terminal | 02/12/2026 |
| 2 | UUID inteiro (recomendação era 8 caracteres) | 02/12/2026 |
| 3 | 5 caixas `barra.mostrar.*`; guarda, saúde e marca sem caixa | 02/12/2026 |
| 4 | sessão penúltima, antes da versão | 02/12/2026 |
| 5 | sessão desligada por padrão | 02/12/2026 |
| 7 | frente única, id junto com o painel (recomendação era duas frentes) | 03/12/2026 |
| 8 | painel próprio gravando no `config.json` atual | 03/12/2026 |
| 9 | painel abre só com `composer`; afrouxar só fora de `mobile`; S32 | 04/12 e 15/12/2026 |
| 10b | `/hadouken:limites` só itens inteiros; liga/desliga pelo `config` | 04/12/2026 |
| 11 | paridade com as abas de config do VS Code, confirmação no aprendizado | 04/12/2026 |
| 12 | grava na hora, desfazer última | 04/12/2026 |
| 13 | protótipo, spec, auditoria, plano, fatias; execução em subagente | 04/12/2026 |
| 14 | 22 casos de borda B1–B10, T1–T12 | 04/12/2026 |
| 15 | `config` é o lugar central; agentes e janela operáveis (recomendação era só leitura) | 09/12/2026 |
| 16 | painel cobre ITENS, agentes, janela, aprendizado, modo leve; fora régua, liberação, aprovações, plano | 15/12/2026 |
| 17 | `/hadouken:agentes` e `/hadouken:janela` saem (recomendação era manter como atalhos) | 15/12/2026 |
| 18 | `src/config/trava.js` nasce (trava, versão e backup fora de `gravar.js`) | 18/12/2026 |
| 19 | afrouxar agente = só aprovação nova em relação ao valor anterior | 18/12/2026 |
| 20 | subida aprovada fora da paleta na aba Roteamento | 18/12/2026 |
| 21 | evento `config-afrouxada` e aviso na sessão seguinte entram nesta frente (recomendação era a frente seguinte) | 18/12/2026 |
| 22 | `claude plugin test` entra no CI, job `kit` com o Claude Code em versão fixa | 18/12/2026 |
| 23 | coletor do aprendizado pode ser baixado no e2e, só nos settings da sessão isolada | 18/12/2026 |
| 24 | o aviso de config afrouxada persiste em toda sessão até a pessoa abrir o `/hadouken:config`; sessão sem pessoa não o consome | 18/12/2026 |
| 25 | a origem `sdk` segue ao hook (D1), para não recusar Desktop e VS Code se carimbarem `sdk`; o `claude -p` filho no VS Code fica como resíduo declarado (a recusa de `sdk` no módulo, feita sem pergunta na Fatia 8, foi revertida) | 18/12/2026 |

Decisões derivadas das auditorias de 15/12/2026, aprovadas pelo mantenedor em 17/12/2026:

- D1. Origem por lista fechada (R-C7): `composer`, `sdk` e origem ausente seguem ao hook (Desktop e VS Code como na v0.6.0); `bridge` e `unclassified` só apertam; as outras 12 e kind desconhecido recusam.
- D2. `roteamento.negarN1`/`negarN2` com `frouxo: 'desligar'` e `guarda.perguntar` com `frouxo: 'ligar'`. Efeito fora do painel: a aba do VS Code mostra o aviso de afrouxar nesses três itens (`vscode/janela/janela.js:100-106`); `/hadouken:limites` não muda (`src/hooks/limites.js:44`).
- D3. Toda janela que não seja `off` conta como afrouxar; desligar o aprendizado e desfazer um aperto também.
- D4. O CLI do painel fica no caso R1/S14, sem regra nova na P4.
- D5. `aprendizado.ligado` sai da forma `<item> <valor>`; a forma digitada aponta `/hadouken:aprender ligar|desligar`, que já existe; o painel liga e desliga pelo estado real.
- D6. Gramática prefixada de agentes e janela; vigia da agenda mantém os nomes antigos e não vigia `/config` solto; subida só removível no painel; agente desligado religa ao escolher modelo.
- D7. Sem card Jira (repositório sem convenção de card, ok do mantenedor em 04/12/2026).
- D8. O módulo aplica a R-C7 também a `/hadouken:limites`, `/hadouken:aprender` e `/hadouken:liberar`: pelo Controle Remoto, `limites` só aperta, `aprender` só mostra `status`, `liberar` recusa; tarefa agendada, `/loop` e as demais origens não humanas recusam nos quatro. Sem isso, o portão de superfície do `config` se contorna digitando `/hadouken:limites` no celular.
- D9. "Desfazer última" só para itens de `ITENS`; agente, janela e subida sem token.

## 10. e2e passo a passo

Artefatos com prefixo `ZZE2E`; cópia de `~/.claude/hadouken/config.json` em `~/.claude/jobs/7b901deb/tmp/ZZE2E-config.json` antes, restauração no fim. Plugin do branch por `claude --plugin-dir <worktree>`. Sessão isolada (versões antigas, `-p`) sempre com `HADOUKEN_HOME` em pasta `ZZE2E-` e `HADOUKEN_SEM_PAINEL=1`: sem esta, o SessionStart roda `code --install-extension` no VS Code real. `claude plugin validate .claude-plugin/plugin.json` (não a pasta).

1. **Baseline**: `node --test` em `0f60e6d` → total e falhas; print da barra; saída de `/hadouken:limites`.
2. **Cada fatia**: `node --test` verde; `claude plugin validate .claude-plugin/plugin.json` e `claude plugin test .` a partir da Fatia 4; diff resumido.
3. **Barra (Fatia 1)**: marcar "mostrar id da sessão" pela função da aba do VS Code (`src/uso/painel-api.js`; a aba só vale depois da 0.7.0 instalada, `src/hooks/session-start.js:14-16`) → barra mostra o mesmo UUID do nome do transcript da sessão; desmarcar `ctx` → some; `config.json` sem as chaves → barra da baseline.
4. **Config digitado (Fatia 2)**: `/hadouken:config`; `/hadouken:config barra.mostrar.sessao liga`; `/hadouken:limites barra.mostrar.sessao liga` → recusa; `/hadouken:limites guarda.teto5h 90` → gravado; `/hadouken:limites padrao` → texto aponta `/hadouken:config padrao`; `/hadouken:config aprendizado.ligado desliga` → recusa; `CronCreate` com `/hadouken:config guarda.teto5h 99` → negado; `/hadouken:config padrao`.
5. **Agentes e janela (Fatia 3)**: `/hadouken:config agentes busca opus` + despacho `hadouken:busca` com `model: opus` → passa; `padrao` → N1 nega; `/hadouken:agentes` → desconhecido; `/hadouken:config janela seg-sex 9-21` → nova sessão mostra o esperado; `janela off`; a função da extensão (`src/uso/painel-api.js`) e `/hadouken:config janela …` gravando juntos → uma recebe `mudou`, nada se perde.
6. **Painel (Fatias 4–5)**: primeiro a medida da §9.1-1 com o módulo real (marca do SessionStart, `/hadouken:limites` e `-p "/hadouken:config"` respondido pelo módulo, nas versões medidas, pastas `~/.claude/jobs/7b901deb/tmp/ZZE2E-cc-<versão>`); `/hadouken:config` → painel; cada tipo de linha; par cruzado; desfazer; leitura pela função da extensão (`src/uso/painel-api.js`); duas sessões (T8); `claude -p "/hadouken:config"` → não abre.
7. **Portão (Fatia 6)**: `claude plugin test` em `mobile` e em superfície desconhecida, e com `origin: bridge`: `/hadouken:config guarda.teto7d 100` → recusado; `guarda.teto7d 80` → gravado; `/hadouken:limites guarda.teto7d 100` → recusado; `/hadouken:liberar` → recusado; `/hadouken:aprender status` → responde; medir §9.1-2 com `proto-intruso`.
8. **Registro (Fatia 8)**: `/hadouken:config guarda.teto5h 95` → evento `config-afrouxada` `terminal:guarda.teto5h`; sessão nova → linha da R-E3 na abertura; outra sessão → a linha de novo; `/hadouken:config` (painel) → linha no topo; sessão seguinte → sem a linha; `-p "/hadouken:config"` → recusado, aviso intacto; apertar → sem evento; aprendizado ligado pelo painel com o coletor baixado (decisão 23) → ligado e evento `terminal:aprendizado`; desligar → desligado; job `kit` verde no PR.
9. **Mutação**: relatório nas linhas alteradas; sobreviventes tratados.
10. **Auditoria**: rodada do `hadouken:auditor` no diff final.
11. **Resíduo zero**: restaurar `config.json` da cópia; apagar `ZZE2E-*`; apagar `~/.claude/dev-mods/7b901deb-…/hadouken-proto` e `proto-intruso`; em `~/.claude/jobs/7b901deb/tmp/`, apagar `ZZE2E-*` e levar ao ok do mantenedor o que não tem prefixo (`npmcache` 2,7 GB, `cfg-old`, `cfg-new`, `old-copy`, `old-ctrl`, `home`, `proto-*.txt`, `validate*.txt`, `test*.txt`, `changelog.md`); conferir por `ls` e leitura do `config.json`.
