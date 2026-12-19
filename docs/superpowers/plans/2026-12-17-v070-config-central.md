# hadouken 0.7.0 — plano de implementação (`/hadouken:config` central e id da sessão na barra)

> **Para agentes:** execução por subagente `hadouken:implementador`, uma tarefa por vez (superpowers:subagent-driven-development); e2e por `hadouken:e2e`; revisão por `hadouken:revisor`. Passos com checkbox (`- [ ]`). O executor lê este plano, a seção da fatia na spec e os casos de borda que a tarefa cita.

**Objetivo:** entregar a 0.7.0 do hadouken sobre a 0.6.0 (`0f60e6d`): barra com 5 caixas `barra.mostrar.*` e o id da sessão; `/hadouken:config` como lugar central (forma digitada de todo item, agentes e janela; painel no terminal com mods); `/hadouken:limites` só com inteiros; portão de afrouxar por superfície e por origem nos quatro comandos que gravam configuração ou soltam a guarda.

**Arquitetura:** a regra mora em JS puro (`src/config/*`, `src/agentes/config.js`, `src/janela.js`, `src/roteamento/config.js`); três entradas usam o mesmo caminho: o hook `UserPromptExpansion` de `hadouken:config`/`hadouken:limites`, o CLI `src/painel-cli.js` e, por ele, o módulo de hooks `hooks/painel.tsx` (Claude Mods, ≥ 2.1.286), que só desenha, intercepta `command.run` e chama o CLI por `$.process.run`. Toda gravação no `config.json` passa pela trava `config.json.lock` e pela versão (sha256 16 hex).

**Stack:** Node ≥ 20 (máquina: v24.22.1), ESM, `node:test`; módulo `.tsx` validado por `claude plugin validate` e testado por `claude plugin test` (kit `claude-code/testing`); Claude Code 2.1.352 na máquina; sem dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-15-v070-config-central-design.md` (aprovada em 17/12/2026; a cópia de trabalho tem a emenda não commitada da bisseção 2.1.252–2.1.285 em §0.5-3, R-C1, T1 e §9.1-1).

## Restrições de execução (valem para todo executor)

- Toda sessão isolada do Claude Code com `HADOUKEN_HOME` em pasta `ZZE2E-` e `HADOUKEN_SEM_PAINEL=1` (sem ele o SessionStart instala a extensão no VS Code real).
- A guarda do hadouken nega Bash cujo texto tenha `claude` + `hadouken` + um de `$`, `{`, `?`, e a P4 nega shell lançado com variável; decisão do Fernando: não contornar (sem variável de shell, sem script para fugir, sem `/hadouken:liberar`); editar arquivo pelo Edit/Write, não por heredoc.
- Commits locais, um por fatia, depois de testes verdes e revisão (decisão do Fernando, 17/12/2026); sem push; convenção do repo (`git log` recente: `feat: …`, `fix: …`, `docs: …`), sem card.
- Nada em `~/.claude/hadouken/` real sem cópia `ZZE2E-config.json` antes e restauração depois.
- Regras da guarda que pegam o e2e (`src/guarda/caminho.js:660-666,702-735`): com a palavra `claude` (ou `claude-code`) no comando, qualquer um de `{ $ \` * ? + ( ! %` junto de `hadouken` nega (regra b, `EXPANSAO_LARGA` em `:666`); `hadouken:liberar` em qualquer texto de Bash nega sempre (regra a, `:715`). Consequência: caminhos literais, sem `$(...)`, sem glob, sem JSON na mesma linha de um `claude …`; `/hadouken:liberar` nunca sai de Bash (nem por `screen -X stuff`).
- Nada é escrito em `~/.claude/dev-mods/` (dispara o hot-load de mods da sessão). Cópia de protótipo vai para `~/.claude/jobs/7b901deb/tmp/ZZE2E-*`.
- Sem push. O PR sai só no fim, com ok do Fernando (decisão de 17/12/2026); merge na `main` fica fora deste plano.
- O Fernando usa só o terminal: sem Desktop, sem extensão Claude Code do VS Code, sem Controle Remoto (decisão de 17/12/2026). A evidência do portão de superfície e de origem é o kit de teste (`claude plugin test`); o lado VS Code das provas roda pela função que a extensão chama (§4-8).

## Restrições globais (da spec)

- Hook nunca lança e sai com 0 (`rodarHook`, `src/hooks/comum.js:116`); `UserPromptExpansion` de comando de configuração sempre `decision: block`; o argumento digitado nunca volta no texto (R-C6).
- Texto ao usuário em pt-BR, só de `tabela.js`, paleta, `descreverJanela` e `src/config/mensagens.js`; nunca do arquivo nem do argumento (R-P2).
- Sem migração: chave `barra.mostrar.*` ausente vale o padrão (§4.4). Agentes, janela, subida, `ligado.json` e `saude-modo.json` não mudam de formato nem de lugar.
- Afrouxar só com superfície em `['terminal', 'desktop', 'vscode']`; apertar em qualquer uma (R-P7, §3.4).
- Origem por lista fechada (R-C7, D1): `composer`, `sdk`, ausente → `next(e)`; `bridge`, `unclassified` → superfície `mobile`; qualquer outra e kind desconhecido → recusa. Todo hook de `command.run` com `.catch`.
- `/hadouken:agentes` e `/hadouken:janela` saem (decisão 17); vigia da agenda mantém os nomes antigos e não vigia `/config` solto (D6).
- Sem `dependencies`/`devDependencies` novas; `test/peso-plugin.test.js` segue verde (pacote 2 585 821 B, teto 2 937 079 B, medido em `e5c4ee2`).
- `README.md` e `README.en.md` andam juntos; wiki PT e EN juntas.

## Foco de revisão

Entradas que a spec implica e nenhum caso da §6 fixa. Cada uma tem teste na tarefa dona:

1. **RF1** — `config.json` gravado pelo VS Code (`gravarConfiguracao`) entre a leitura da versão e a gravação de agente, janela ou subida → `mudou`, nenhuma chave perdida; repetir com a versão nova grava as duas. Teste na Tarefa 3.2.
2. **RF2** — janela digitada com dia acentuado em NFD (`sáb` decomposto) ou prefixo em maiúscula (`/hadouken:config AGENTES Busca OPUS`) → mesma gramática da 0.6.0 (NFC e minúscula em `lerArgsAgentes`/`lerArgsJanela`). Teste na Tarefa 3.3.
3. **RF3** — CLI do painel que devolve stdout que não é JSON, código ≠ 0 ou rejeita por prazo → linha "não gravado", valor exibido relido do arquivo (T3). Teste na Tarefa 4.4.
4. **RF4** — token de desfazer guardado no `$.state` que venceu (15 min) ou sobreviveu a um hot reload → "desfazer não vale mais: o config.json mudou ou passaram 15 min", nada gravado. Teste na Tarefa 5.2.
5. **RF5** — `barra.mostrar.sessao: "true"` (texto) no arquivo → padrão (`false`) e aviso na tabela do `/hadouken:config` (B5). Teste na Tarefa 1.1.

---

## 0. Estado verificado e baseline

Worktree `v070-config-central`, HEAD `e5c4ee2`. O código é o de `0f60e6d`:

```text
$ git diff --stat 0f60e6d HEAD
 .../specs/2026-12-15-v070-config-central-design.md | 364 +++++++++++++++++++++
 1 file changed, 364 insertions(+)
```

Baseline `node --test` (17/12/2026, reporter spec, saída em `/tmp/ZZE2E-baseline-v070.txt`):

```text
ℹ tests 2543
ℹ suites 0
ℹ pass 2509
ℹ fail 1
ℹ cancelled 0
ℹ skipped 33
ℹ todo 0
ℹ duration_ms 160039.964667
test at test/hooks.test.js:918:1
✖ roteamento: transcript de 5 MB soma menos de 100 ms ao hook (mediana de 10) (4401.082ms)
  AssertionError [ERR_ASSERTION]: com 277.60562500000015 ms, sem 116.10737500000323 ms
```

A falha é de tempo sob carga; isolada passa:

```text
$ node --test --test-name-pattern="transcript de 5 MB" test/hooks.test.js
✔ roteamento: transcript de 5 MB soma menos de 100 ms ao hook (mediana de 10) (813.5305ms)
ℹ tests 1
ℹ pass 1
ℹ fail 0
```

Critério de verde de cada tarefa: `ℹ fail 0`, ou `ℹ fail 1` só em `test/hooks.test.js:918` e passando isolado com o comando acima.

Fatos do código que o plano usa (além da §0 da spec):

| Fato | Onde |
|---|---|
| Versão do `config.json` = sha256 dos bytes, 16 hex; `ausente`/`ilegivel` | `src/config/ler.js:82-94` |
| Trava `config.json.lock`, `wx`, vence em 10 s | `src/config/gravar.js:145-168` |
| `gravarConfiguracao` não pula mudança sem efeito | `src/config/gravar.js:203-213` |
| `soltarApertos` só age nos ids de `APERTO` | `src/config/gravar.js:126-128` |
| `gravarAgente` sem efeito ao remover ausente | `src/agentes/config.js:175` |
| `combinarAgente` mantém `ativo: false` ao trocar modelo | `src/agentes/config.js:137-143` |
| `lerConfiguracao()` do painel do VS Code sobrescreve `aprendizado.ligado` com `ligado.json` | `src/uso/painel-api.js:25-34` |
| `ligarAprendizado`/`desligarAprendizado`/`mudarModo` | `src/uso/painel-api.js:109,124,160` |
| `settings.json` do aprendizado redirecionável por `HADOUKEN_SETTINGS` | `src/configuracao.js:181-187` |
| `idValido` (regex + fora de `Object.prototype`) | `src/base.js:174` |
| `pedeLiberacao` só é usado pela guarda de agenda; a P4 do Bash usa `claudeComLiberar` | `git grep -n pedeLiberacao -- src` → `src/hooks/guarda-agenda.js:3,63,99`, `src/guarda/caminho.js:760` |
| Todos os inteiros de `ITENS` estão em `GRUPOS_LIMITES` (guarda 11, barra 4, alertas 3, saude 8) | contagem por `node -e` sobre `ITENS` |
| `PromptOrigin` tem 16 kinds nos tipos da 2.1.340 | `grep -n "kind: '" claude-code.d.ts` → `:13905` a `:13998`, 16 linhas |
| `$.process.run(argv, { cwd, env, stdin, timeoutMs })`, 30 s padrão, 600 s máx. | `claude-code.d.ts:5076-5094,12735-12754` |
| `.catch(($, e, next) => …)` do `command.run`, `next` chamável no catch | `claude-code.d.ts:6340-6352` |

Ambiente:

```text
$ which screen tmux
/usr/bin/screen
tmux not found
$ claude --version
2.1.352 (Claude Code)
$ cat .gitignore
node_modules/
*.log
.hadouken-tmp/
```

O motor grava `<pasta do plugin>/.claude-plugin/types/` ao carregar um `--plugin-dir` (skill `plugin-authoring`); o `.gitignore` não cobre essa pasta (saída acima) → entra na Tarefa 4.1.

## 1. Portões e decisões que este plano não fecha sozinho

| # | Portão | Quando | Recomendação |
|---|---|---|---|
| A1 | Arquivo novo `src/config/trava.js`, fora da §4.1. Motivo: `src/roteamento/config.js` não pode importar `gravar.js` (ciclo `roteamento/config.js → config/gravar.js → config/ler.js → config/tabela.js → roteamento/config.js`). Reprodução em cópia (`/tmp/ZZE2E-ciclo`, `import '../config/gravar.js'` na linha 5 de `src/roteamento/config.js`): `node -e "import('./src/roteamento/config.js')…"` → `ERRO ReferenceError Cannot access 'PADRAO_ROTEAMENTO' before initialization`. | decidido em 18/12/2026 pelo Fernando | `trava.js` autorizado: `versaoConfig`, `pegarTravaConfig` (movida de `gravar.js`) e `gravarConfigTravado` |
| A2 | Subida aprovada de agente fora da paleta (N1 cobre `Explore`, `src/roteamento/regras.js:7-11`; `gravarSubida` aceita qualquer nome). A subida de agente fora da paleta aparece na lista "subidas aprovadas" da aba Roteamento (R-P3). | decidido em 18/12/2026 pelo Fernando | lista "subidas aprovadas" na aba Roteamento, uma linha por agente, inclusive fora da paleta (`Explore`), com remover; agentes da paleta mostram a subida também na própria linha |
| A3 | Medida §9.1-1 com o módulo real: se uma versão suportada perder hook de comando, a arquitetura volta ao Fernando (spec Fatia 4). | Tarefa 4.2 | — |
| A4 | §9.1-4: `claude plugin test` no CI exige instalar o CLI no job (`.github/workflows/ci.yml:28-45` só roda `node --test`). | fim da Fatia 4 | job separado com versão fixa do CLI, `validate` + `test`; mudança de CI só com ok |
| A5 | Commit local de cada fatia, depois de testes verdes e revisão; integração dos ramos paralelos por merge no branch `worktree-v070-config-central`; commit deste plano (`docs: plano da v0.7.0`); sem push, PR só no fim com ok do Fernando. | fim de cada fatia | decidido em 17/12/2026 pelo Fernando |
| A6 | Afrouxar agente = só aprovação nova em relação ao valor anterior (`afrouxaAgente`, Tarefa 6.2; spec §3.4). | Fatia 6 | decidido em 18/12/2026 pelo Fernando |

## 2. Mapa de arquivos

| Arquivo | Fatia | Responsabilidade |
|---|---|---|
| `src/config/tabela.js` | 1, 6 | 5 itens `barra.mostrar.*` (F1); `frouxo` de `negarN1`/`negarN2`/`perguntar` (F6) |
| `src/config/ler.js` | 1, 6 | `barraDaConfig`, `partesBarra` (F1); `afrouxa` reconhece `'ligar'` (F6) |
| `src/formato.js`, `src/statusline.js` | 1 | partes e segmento da sessão |
| `src/config/pedido.js` | 2, 3 | `lerPedidoLimites` só inteiros, `lerPedidoConfig` (F2); ramos `agentes`/`janela` (F3) |
| `src/config/mensagens.js` | 2, 3, 6 | textos do `config`, do `limites` e da superfície |
| `src/config/comando.js` (novo) | 2, 3, 6 | `executarPedidoConfig` (F2–F3); `SUPERFICIES_AFROUXAR`, `afrouxaOperacao` (F6) |
| `src/hooks/config.js` (novo), `skills/config/SKILL.md` (novo) | 2 | hook e skill de `hadouken:config` |
| `src/hooks/limites.js`, `skills/limites/SKILL.md` | 2 | delega a `executarPedidoConfig` |
| `hooks/hooks.json` | 2, 3, 4 | entrada `hadouken:config` (F2); saem `janela`/`agentes` (F3); `"modules"` (F4) |
| `src/hooks/guarda-agenda.js`, `src/guarda/caminho.js`, `src/guarda/mensagens.js` | 2, 3 | vigia `hadouken:config` (F2); textos sem os comandos antigos (F3) |
| `src/config/trava.js` (novo, A1) | 3 | versão, trava, backup de `gravarOps` e gravação travada fora de `ITENS`; evita o ciclo `roteamento/config.js → gravar.js` |
| `src/config/gravar.js` | 3 | importa `pegarTravaConfig` de `trava.js`; exporta `APERTO` (F6) |
| `src/agentes/config.js`, `src/janela.js`, `src/roteamento/config.js` | 3, 6 | gravação pela trava, `removerSubida` (F3); `afrouxaAgente` (F6) |
| sai: `skills/agentes/`, `skills/janela/`, `src/hooks/agentes.js`, `src/hooks/janela.js` | 3 | — |
| `skills/roteamento/SKILL.md`, `SECURITY.md` | 3, 6 | nomes novos (F3); S10 e S32 (F6) |
| `src/painel-cli.js` (novo) | 4, 5, 6 | CLI do painel |
| `hooks/painel.tsx`, `types/index.d.ts`, `hooks/painel.test.tsx` (novos) | 4, 5, 6 | módulo, contrato do `$.state`, testes do kit |
| `.claude-plugin/plugin.json`, `.gitignore` | 4, 7 | `"types"`, `.claude-plugin/types/` (F4); versão (F7) |
| `vscode/janela/janela.js` | 6 | regra `'ligar'` e aviso do aperto só onde há aperto |
| `package.json`, `.claude-plugin/marketplace.json`, `README*.md`, `wiki/`, `docs/imagens/gerar.mjs` | 7 | versão e documentação |

## 3. DAG e paralelismo

```text
{F1 ∥ F2} → {F3 ∥ F4} → F5 → F6 → F7
```

- **F1 ∥ F2: paralelas.** Conjuntos de arquivos disjuntos (F1: `tabela.js`, `ler.js`, `formato.js`, `statusline.js`, `test/formato|statusline|config-ler.test.js`; F2: `pedido.js`, `mensagens.js`, `comando.js`, `hooks/config.js`, `hooks/limites.js`, skills, `hooks.json`, guarda de agenda, `caminho.js`, testes de limites/guarda/renome). Conflito previsto: nenhum. Acoplamento só de prova: o e2e de F2 usa `barra.mostrar.sessao`, que nasce em F1. Regras: os testes unitários de F2 usam booleanos que já existem (`guarda.ligada`, `protecoes.arquivos`); integra F1 primeiro (a prova de F1 usa `/hadouken:limites barra.mostrar.sessao liga`, que F2 recusa), depois F2; o e2e de F2 roda no ramo integrado.
- **F3 ∥ F4: paralelas.** F4 só cria arquivos (`painel-cli.js`, `painel.tsx`, `types/`, testes) e muda `plugin.json`, `.gitignore` e `hooks.json`. Conflito previsto: `hooks/hooks.json` — F3 apaga as entradas `hadouken:janela`/`hadouken:agentes` (`:84-87`), F4 acrescenta a chave de topo `"modules"` depois do objeto `"hooks"` (fim do arquivo); blocos não adjacentes, merge sem conflito esperado; se houver, ficam as duas mudanças. `src/config/comando.js` não é tocado por F4 (o CLI de F4 chama `gravarConfiguracao` direto; a regra de superfície entra em F6). F4 começa pela medida A3, que pode parar a arquitetura; F3 segue independente.
- **F5 depois de F3 e F4:** usa `gravarAgente`/`gravarJanela`/`removerSubida` travados (F3) e o módulo (F4).
- **F5 e F6 não são paralelas:** as duas reescrevem `hooks/painel.tsx`, `src/painel-cli.js`, `types/index.d.ts` e `hooks/painel.test.tsx`.
- **F7 por último:** versão e documentação descrevem o que já roda.

Ramos paralelos: a partir do HEAD integrado, `git worktree add /Users/fernando.garioli/.claude/jobs/7b901deb/tmp/wt-v070-f1 -b v070/f1 worktree-v070-config-central` (idem `wt-v070-f2`, `wt-v070-f3`, `wt-v070-f4`; a harness recusa criar worktree fora do worktree da sessão, por isso a pasta é a do job). A integração é merge no branch `worktree-v070-config-central` por `git merge --no-ff v070/fN`, na ordem F1, F2 (e F3, F4), depois `node --test` completo no ramo integrado; os worktrees saem por `git worktree remove …` depois da integração.

## 4. Harness do e2e (comum a todas as fatias)

Pasta: `/Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-v070/` com `hk/` (`HADOUKEN_HOME`), `cwd/`, `settings.json` (flag settings), `otel-settings.json` (alvo de `HADOUKEN_SETTINGS`), `tela-*.txt` (cópias da tela).

1. Cópia de segurança, uma vez: `cp /Users/fernando.garioli/.claude/hadouken/config.json /Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-config.json` e `shasum -a 256` dos dois (iguais).
2. `settings.json` escrito pelo Write (o plugin instalado fica desligado nesta sessão; a barra roda o código do worktree):

   ```json
   {
     "enabledPlugins": { "hadouken@claude-hadouken": false },
     "statusLine": { "type": "command", "command": "node /Users/fernando.garioli/Projects/claude-hadouken/.claude/worktrees/v070-config-central/src/statusline.js" }
   }
   ```

3. Sessão interativa (screen; tmux não existe):

   ```bash
   cd /Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-v070/cwd && screen -dmS ZZE2E-v070 env HADOUKEN_HOME=/Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-v070/hk HADOUKEN_SEM_PAINEL=1 HADOUKEN_SETTINGS=/Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-v070/otel-settings.json claude --plugin-dir /Users/fernando.garioli/Projects/claude-hadouken/.claude/worktrees/v070-config-central --settings /Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-v070/settings.json
   screen -S ZZE2E-v070 -X width 200 60
   ```

   Teclas: `screen -S ZZE2E-v070 -X stuff '/hadouken:config^M'`; seta abaixo `'^[[B'`, acima `'^[[A'`, Esc `'^['`, Tab `'^I'`. Tela: `screen -S ZZE2E-v070 -p 0 -X hardcopy /Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-v070/tela-<fatia>-<n>.txt`, lida pelo Read. Primeira abertura: confiar na pasta com `'^M'`.
4. Conferência de que só o worktree roda (antes do primeiro passo de cada fatia): `ls /Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-v070/hk/ativas` mostra o id da sessão; uma resposta de `/hadouken:limites` aparece uma vez só na tela; a partir de F2, `/hadouken:config` responde (só existe no worktree). Se a resposta vier duplicada, o `enabledPlugins` do flag settings não desligou o instalado: parar e devolver o estado.
5. `-p` (T2): `cd /Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-v070/cwd && env HADOUKEN_HOME=/Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-v070/hk HADOUKEN_SEM_PAINEL=1 claude -p "/hadouken:config" --plugin-dir /Users/fernando.garioli/Projects/claude-hadouken/.claude/worktrees/v070-config-central --settings /Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-v070/settings.json` → texto do hook (`CONFIG_RECUSADO_ENTRYPOINT`). Sem argumento: a regra fixa da P4 (`claudeComLiberar`, `src/hooks/guarda-filha.js:18-29`) nega no Bash da sessão que roda o e2e todo `claude` com um comando que afrouxa (`/hadouken:config guarda.teto5h 80`), e o portão `entrypointSdk` do hook vem antes da leitura dos argumentos; a forma com argumento fica provada pelo teste do hook com `CLAUDE_CODE_ENTRYPOINT=sdk-cli` (`test/config-comando.test.js`, T2). Nenhum agente imprime `env` ou `printenv` (expõe segredo do ambiente).
6. Versões antigas (A3): por versão `V`, pasta `ZZE2E-real-V/{cfg,hk,cwd}`; `cd …/ZZE2E-real-V/cwd && env CLAUDE_CONFIG_DIR=…/ZZE2E-real-V/cfg HADOUKEN_HOME=…/ZZE2E-real-V/hk HADOUKEN_SEM_PAINEL=1 npm_config_cache=/Users/fernando.garioli/.claude/jobs/7b901deb/tmp/npmcache npx -y @anthropic-ai/claude-code@V -p "/hadouken:limites" --plugin-dir /Users/fernando.garioli/Projects/claude-hadouken/.claude/worktrees/v070-config-central` (caminhos por extenso no comando real), como nas pastas `ZZE2E-cc-V-com` de 15/12.
7. Barra fora de sessão: `echo '<json de entrada>' | env HADOUKEN_HOME=…/ZZE2E-v070/hk node src/statusline.js` (o comando não tem a palavra `claude`).
8. VS Code: a extensão instalada carrega o código da 0.6.0 instalada (shims de `<HADOUKEN_HOME>/bin` apontam a versão registrada no Claude Code, `src/hooks/session-start.js:14-16`). No ramo, o lado "VS Code" das provas roda pela mesma função que a extensão chama (`src/uso/painel-api.js`, `vscode/extension.cjs:563-588`) com `HADOUKEN_HOME` isolado; a prova visual na aba do VS Code só vale depois da 0.7.0 instalada e fica fora deste plano (o Fernando usa só o terminal, 17/12/2026).

Encerrar sessão: `screen -S ZZE2E-v070 -X stuff '/exit^M'`; conferir `screen -ls` sem `ZZE2E-v070`.

---

## Fatia 1 — Barra com partes escolhidas e id da sessão

Ramo `v070/f1` (paralelo a F2). Prova da spec: marcar "mostrar id da sessão" → barra mostra o UUID antes de `hadouken 0.6.0` (a versão sobe só na F7); desmarcar "mostrar contexto" → `ctx` some; `/hadouken:limites barra.mostrar.sessao liga` funciona nesta fatia.

### Tarefa 1.1: itens `barra.mostrar.*`, `partesBarra`, `barraDaConfig`

**Files:**
- Modify: `src/config/tabela.js:38-41` (5 `booleano(...)` depois de `barra.cache.verde`)
- Modify: `src/config/ler.js:172-178`
- Test: `test/config-ler.test.js`

**Interfaces:**
- Produces: `ITEM['barra.mostrar.{modelo,ctx,cache,sessao,versao}']` (grupo `barra`, `tipo: 'booleano'`, `frouxo: null`, caminho `['barra','mostrar',<nome>]`, rótulos e padrões da §4.4); `barraDaConfig(dir) → { faixas: { ctx: {amarelo, vermelho}, cache: {amarelo, verde} }, partes: { modelo, ctx, cache, sessao, versao } }` com uma leitura do `config.json`; `partesBarra(dir)` = `barraDaConfig(dir).partes`; `faixasBarra(dir)` = `barraDaConfig(dir).faixas` (formato de `test/config-ler.test.js:60` intacto).

- [ ] **Passo 1: testes que falham**
  - `partesBarra: sem config.json vale o padrão` → `deepEqual(partesBarra(dir), { modelo: true, ctx: true, cache: true, sessao: false, versao: true })`.
  - `partesBarra: lê as caixas` com `{ barra: { mostrar: { sessao: true, ctx: false } } }` → `{ modelo: true, ctx: false, cache: true, sessao: true, versao: true }`.
  - `partesBarra: tipo errado vale o padrão e avisa (B5, RF5)` com `{ barra: { mostrar: { sessao: 'true' } } }` → `sessao === false` e `lerConfiguracao(dir).avisos.some((a) => a.includes('barra.mostrar.sessao'))`.
  - `partesBarra: config.json ilegível → padrões (B6)` com o arquivo `'{'`.
  - `barraDaConfig: faixas iguais a faixasBarra` (mesmo fixture).
- [ ] **Passo 2:** `node --test test/config-ler.test.js` → FAIL (`partesBarra is not a function`).
- [ ] **Passo 3:** implementar como em Interfaces; `barraDaConfig` usa `valoresDoDir(dir)` (`ler.js:164`) uma vez.
- [ ] **Passo 4:** `node --test test/config-ler.test.js test/config-gravar.test.js test/config-saude.test.js test/extensao.test.js` → PASS.

### Tarefa 1.2: `formatarBarra` com `partes` e `sessao`

**Files:**
- Modify: `src/formato.js:45` (`PARTES_BARRA` com os 5 nomes, na ordem `modelo, ctx, cache, sessao, versao`), `:66-121`
- Test: `test/formato.test.js`

**Interfaces:**
- Produces: `formatarBarra({ ..., partes, sessao })`. `partes`: objeto com os 5 booleanos; chave ausente ou não booleana → padrão de `PARTES_PADRAO = Object.freeze({ modelo: true, ctx: true, cache: true, sessao: false, versao: true })` (exportado). `sessao`: string; só entra se `partes.sessao === true` e `idValido(sessao)` (`src/base.js:174`). Segmento da sessão sem rótulo, sem cor, entre a marca do roteamento e `hadouken N.N.N`. Sem `partes`, a linha é a da 0.6.0.

- [ ] **Passo 1: testes que falham** (id de exemplo `7b901deb-8b2c-40c5-b8d2-3a3a9a751bc0`, `SEP = ' │ '`)
  - `formatarBarra: sessão marcada fica penúltima (R-B3)`: com `guarda: 'G'`, `marca: '↓ sonnet'`, `versao: '0.6.0'`, `partes: { sessao: true }` → `endsWith('↓ sonnet │ 7b901deb-8b2c-40c5-b8d2-3a3a9a751bc0 │ hadouken 0.6.0')`.
  - `B1: id fora do formato UUID sai inteiro` → `'abc_DEF-1'` presente.
  - `B2: id ausente, '__proto__', 'a b' ou com 65 caracteres → segmento some, sem '—' extra` (compara com a mesma chamada sem `sessao`).
  - `B3: 5 caixas desmarcadas, sem guarda, saúde e marca → ''`.
  - `B4: modelo desmarcado leva o effort junto` → sem o nome do modelo e sem `·high`.
  - `B9: id de 64 caracteres não é cortado`.
  - `B10: com cor, o segmento da sessão não tem \x1b`.
  - `ctx desmarcado some; versão desmarcada some`.
  - `PARTES_PADRAO casa com os padrões de tabela.js` (importa `ITEM` no teste).
- [ ] **Passo 2:** `node --test test/formato.test.js` → FAIL.
- [ ] **Passo 3:** implementar em `formatarBarra`: cada `partes.push` de modelo, ctx, cache e versão condicionado à caixa; segmento da sessão antes do da versão. `formato.js` não importa `tabela.js` (hot path da barra).
- [ ] **Passo 4:** `node --test test/formato.test.js test/estado.test.js` → PASS (as 29 + 2 chamadas existentes de `formatarBarra` não mudam).

### Tarefa 1.3: statusline passa `partes` e `session_id`

**Files:**
- Modify: `src/statusline.js:93-103`
- Test: `test/statusline.test.js`

**Interfaces:**
- Consumes: `barraDaConfig` (1.1), `formatarBarra({ partes, sessao })` (1.2).

- [ ] **Passo 1: testes que falham** (prior art: o registro de sessão ativa que `test/statusline.test.js` já usa)
  - `statusline: barra.mostrar.sessao true mostra o session_id antes da versão` → stdout contém `<id> │ hadouken `.
  - `statusline: barra.mostrar.ctx false tira o ctx`.
  - `statusline: sem as chaves, a linha da baseline` (igual à saída sem config.json).
- [ ] **Passo 2:** `node --test test/statusline.test.js` → FAIL.
- [ ] **Passo 3:** trocar `faixasBarra(dirDados())` por `barraDaConfig(dirDados())` (uma leitura) e passar `faixas`, `partes`, `sessao: entrada.session_id`; falha da leitura → `formatarBarra` sem `partes` (B6).
- [ ] **Passo 4:** `node --test test/statusline.test.js test/formato.test.js test/config-ler.test.js` → PASS; depois `node --test` completo → critério da §0.

**Salvaguarda:** sem a chave no arquivo a linha é byte a byte a da 0.6.0 (teste do passo 1). **Rollback:** reverter o commit da fatia (nenhum dado novo é gravado sem comando do usuário).

**e2e F1 (subagente sozinho, harness §4):**
1. Sessão `ZZE2E-v070`; `hardcopy` → linha da baseline (`modelo·effort │ ctx … │ cache … │ hadouken 0.6.0`).
2. `stuff '/hadouken:limites barra.mostrar.sessao liga^M'` → "gravado"; próximo redesenho: `hardcopy` mostra o id antes de `hadouken 0.6.0`. Conferir o id: `ls -t /Users/fernando.garioli/.claude/projects/` → pasta do `cwd` → nome do `.jsonl` mais novo igual ao id (só o nome; o conteúdo não é lido).
3. `stuff '/hadouken:limites barra.mostrar.ctx desliga^M'` → `ctx` some.
4. Apagar `hk/config.json` → linha da baseline.
5. Lado VS Code: marcar e desmarcar as 5 caixas pela função que a aba chama (`src/uso/painel-api.js`, §4-8) com `HADOUKEN_HOME` isolado; a barra acompanha.

**Commit local:** `feat: barra com partes escolhidas e id da sessão`.

---

## Fatia 2 — `/hadouken:config` digitado; `/hadouken:limites` só números

Ramo `v070/f2` (paralelo a F1). Prova: `/hadouken:config` → tabela de todos os itens; `/hadouken:config barra.mostrar.sessao liga` → barra muda; `/hadouken:limites barra.mostrar.sessao liga` → "use /hadouken:config"; `/hadouken:limites guarda.teto5h 90` → gravado; `/hadouken:limites padrao` → texto com `/hadouken:config padrao`; tarefa agendada com `/hadouken:config guarda.teto5h 99` → negada.

### Tarefa 2.1: gramáticas

**Files:**
- Modify: `src/config/pedido.js`
- Test: `test/limites.test.js:67-81`, `test/protecoes.test.js:94`, `test/config-comando.test.js` (novo)

**Interfaces:**
- Produces: `lerPedidoLimites(args)`: a gramática de `src/config/pedido.js:13-27`, mais `{ acao: 'usar-config' }` para todo id booleano de `GRUPOS_LIMITES`, com qualquer valor (`liga`, `desliga`, `padrao`). `GRUPOS_LIMITES` não muda (`test/config-saude.test.js:43`, `test/protecoes.test.js:93`).
- Produces: `lerPedidoConfig(args) → { acao: 'mostrar' } | { acao: 'padrao-tudo' } | { acao: 'padrao', id } | { acao: 'gravar', id, valor } | { acao: 'usar-aprender' } | { acao: 'invalido' }`. Mesmo teste de ASCII imprimível e mesma forma `<id> <valor>` de `lerPedidoLimites`; aceita id de qualquer grupo de `ITEM`; `aprendizado.ligado` com qualquer valor → `usar-aprender`.

- [ ] **Passo 1: testes que falham**
  - `lerPedidoLimites: booleano → usar-config (T10)`: `'guarda.ligada desliga'`, `'guarda.perguntar liga'`, `'protecoes.arquivos padrao'` → `{ acao: 'usar-config' }` (substitui `limites.test.js:73-75` e `protecoes.test.js:94`).
  - `lerPedidoConfig: item de qualquer grupo`: `'roteamento.negarN1 desliga'` → `{ acao: 'gravar', id: 'roteamento.negarN1', valor: false }`; `'guarda.teto5h 90'` → `{ acao: 'gravar', id: 'guarda.teto5h', valor: 90 }`; `'protecoes.arquivos padrao'` → `{ acao: 'padrao', id: 'protecoes.arquivos' }`; `''` → mostrar; `'padrao'` → padrao-tudo.
  - `lerPedidoConfig: aprendizado.ligado → usar-aprender (T15)` para `desliga`, `liga`, `padrao`.
  - `lerPedidoConfig: inválidos` → `'guarda.teto5h 12345'`, `'guarda.teto5h'`, `'x y z'`, `'guarda.ligada talvez'`, `undefined` → `{ acao: 'invalido' }`.
- [ ] **Passo 2:** `node --test test/config-comando.test.js test/limites.test.js test/protecoes.test.js` → FAIL.
- [ ] **Passo 3:** implementar em `pedido.js`.
- [ ] **Passo 4:** mesmo comando → PASS (os testes de hook de `limites.test.js` com booleano ficam para 2.3).

### Tarefa 2.2: `executarPedidoConfig` e mensagens

**Files:**
- Create: `src/config/comando.js`
- Modify: `src/config/mensagens.js`
- Test: `test/config-comando.test.js`

**Interfaces:**
- Produces: `async executarPedidoConfig({ dir, comando, args, agoraMs }) → string` (texto do `reason`), `comando` em `'config' | 'limites'`. F3 acrescenta os ramos `agentes`/`janela`; F6 acrescenta `superficie`.

| Pedido | `limites` | `config` |
|---|---|---|
| `mostrar` | `msg.tabela(inteiros, avisos)` | `msg.tabela(todos, avisos)`, `aprendizado.ligado` pelo `ligado.json` (`ligadoExiste`, `src/aprendizado/arquivos.js`) |
| `usar-config` | `msg.USAR_CONFIG` | — |
| `usar-aprender` | — | `msg.USAR_APRENDER` |
| `padrao-tudo` | `voltarAoPadrao` dos inteiros → `msg.PADRAO_LIMITES` | `voltarAoPadrao` de `ITENS` menos `aprendizado.ligado` → `msg.CONFIG_PADRAO_TUDO` |
| `gravar`/`padrao` | o fluxo de `src/hooks/limites.js:28-44` | idem |
| `invalido` | `msg.INVALIDO` | `msg.CONFIG_INVALIDO` |

- Textos novos em `mensagens.js` (exatos):
  - `CONFIG_RECUSADO_ENTRYPOINT = 'hadouken: nada mudado. /hadouken:config só vale digitado numa sessão normal, não em -p nem no SDK.'`
  - `CONFIG_RECUSADO_ORIGEM = 'hadouken: nada mudado. /hadouken:config só vale digitado pelo usuário.'`
  - `CONFIG_INVALIDO = 'hadouken: nada mudado. Uso: /hadouken:config [<item> <valor> | <item> padrao | padrao].'` (F3 acrescenta `| agentes … | janela …`)
  - `USAR_CONFIG = 'hadouken: nada mudado. Liga e desliga: use /hadouken:config <item> liga|desliga.'`
  - `USAR_APRENDER = 'hadouken: nada mudado. Para o aprendizado, use /hadouken:aprender ligar|desligar.'`
  - `PADRAO_LIMITES = 'hadouken: limites voltaram ao padrão; guarda e proteções ligadas: /hadouken:config padrao'`
  - `CONFIG_PADRAO_TUDO = 'hadouken: tudo voltou ao padrão, menos o aprendizado (/hadouken:aprender).'`
  - `PADRAO_TUDO` (`:11`) sai (só o `limites` usava).

- [ ] **Passo 1: testes que falham** (chamada direta, `dir` temporário)
  - `executar limites: padrao-tudo não mexe em booleano (B7, M6)`: com `guarda.ligada: false` gravado → segue `false`; texto `=== PADRAO_LIMITES`.
  - `executar config: padrao-tudo restaura tudo menos aprendizado.ligado`: `aprendizado.ligado` gravado no arquivo fica.
  - `executar config: mostrar lista todo rótulo de ITENS` (cada `ITEM[id].rotulo` aparece).
  - `executar limites: mostrar só inteiros` (nenhum rótulo booleano).
  - `executar: argumento nunca volta` → `args: 'guarda.teto5h 99999 SEGREDO'` → texto sem `SEGREDO`.
- [ ] **Passo 2:** `node --test test/config-comando.test.js` → FAIL.
- [ ] **Passo 3:** implementar; imports dinâmicos como em `src/hooks/limites.js:21-26`.
- [ ] **Passo 4:** mesmo comando → PASS.

### Tarefa 2.3: hook e skill de `hadouken:config`; `limites` delega

**Files:**
- Create: `src/hooks/config.js`, `skills/config/SKILL.md`
- Modify: `src/hooks/limites.js:17-45`, `skills/limites/SKILL.md`, `hooks/hooks.json:75-88`
- Test: `test/config-comando.test.js`, `test/limites.test.js`, `test/renome.test.js:43-45`, `test/hooks-entrada-hostil.test.js:38-43`, `test/guarda-ameacas.test.js:84-89`

**Interfaces:**
- `src/hooks/config.js`: molde de `src/hooks/limites.js`; `COMANDO = 'hadouken:config'`; portão `entrypointSdk()` → `CONFIG_RECUSADO_ENTRYPOINT`, `!digitado(entrada)` → `CONFIG_RECUSADO_ORIGEM`; depois `executarPedidoConfig({ dir, comando: 'config', args, agoraMs })`; `falharAberto(dir, 'config', …)`; `rodarHook(…, 'config')`; sempre `emitirJson({ decision: 'block', reason })`.
- `hooks.json`: `{ "matcher": "hadouken:config", "hooks": [ { "type": "command", "command": "node", "args": ["${CLAUDE_PLUGIN_ROOT}/src/hooks/config.js"], "timeout": 10 } ] }` depois da entrada de `hadouken:limites`.
- `skills/config/SKILL.md`: `name: config`; `description: Mostra e muda toda a configuração do hadouken. Só o usuário usa, digitando /hadouken:config [item valor | item padrao | padrao].`; `disable-model-invocation: true`; corpo: "O hook de configuração do hadouken não rodou nesta sessão: nada foi mudado. Diga ao usuário para reiniciar a sessão ou rodar /reload-plugins. Não crie, não edite e não apague arquivos do hadouken."
- `skills/limites/SKILL.md`: descrição "Mostra e muda os limites numéricos do hadouken (guarda, barra, alertas, saúde). … /hadouken:limites [item valor | item padrao | padrao]."

- [ ] **Passo 1: testes que falham** (hook por spawn, prior art `test/limites.test.js`)
  - `config: sem argumento mostra a tabela de todos os itens` (rótulo de um item de `roteamento` e de `guarda`; aprendizado desligado sem `ligado.json`).
  - `config: protecoes.arquivos desliga grava` → `config.json` com `protecoes.arquivos: false`.
  - `config: aprendizado.ligado desliga → USAR_APRENDER, arquivo intacto (T15)`.
  - `config: CLAUDE_CODE_ENTRYPOINT=sdk-cli → CONFIG_RECUSADO_ENTRYPOINT (T2)`; `command_source` ≠ `plugin` → `CONFIG_RECUSADO_ORIGEM`.
  - `limites: guarda.ligada desliga → USAR_CONFIG, arquivo intacto (T10)`.
  - `limites: padrao → PADRAO_LIMITES`.
  - Regressão: `renome.test.js:43-45` com `'hadouken:config'` na lista ordenada; `hooks-entrada-hostil.test.js:38-43` com `'config.js'` (18 scripts); `guarda-ameacas.test.js:89` `50 → 51` (+ comentário "51 desde a v0.7.0: + 1 do /hadouken:config (config.js)").
- [ ] **Passo 2:** `node --test test/config-comando.test.js test/limites.test.js test/renome.test.js test/hooks-entrada-hostil.test.js test/guarda-ameacas.test.js` → FAIL.
- [ ] **Passo 3:** implementar; `src/hooks/limites.js` `decidir` = portão + `executarPedidoConfig({ comando: 'limites', … })`.
- [ ] **Passo 4:** mesmo comando → PASS.

### Tarefa 2.4: vigia da agenda e `pedeLiberacao`

**Files:**
- Modify: `src/hooks/guarda-agenda.js:51,54`, `src/guarda/mensagens.js:117`, `src/guarda/caminho.js:760-764`
- Test: `test/guarda-hooks.test.js`, `test/guarda-caminho.test.js:98-158`

**Interfaces:**
- `VIGIA` ganha `hadouken:config` (não `\/config\b`). `pedeLiberacao` ganha `normal.includes('hadouken:config')`; `BARRA_LIBERAR` não muda.
- Texto da agenda (`AGENDA_LIBERAR_TEXTO` e `AGENDA_LIBERAR_RESERVA`, iguais): troca "…, /hadouken:limites, /hadouken:janela ou /hadouken:agentes." por "…, /hadouken:limites, /hadouken:config, /hadouken:janela ou /hadouken:agentes." (F3 tira os dois últimos).

- [ ] **Passo 1: testes que falham**
  - `agenda: CronCreate, ScheduleWakeup e MCP com /hadouken:config guarda.teto5h 99 são negados (M2)`.
  - `agenda: '/config' solto, 'cat ~/.claude/hadouken/config.json' e 'abra o /config do Claude Code' passam`.
  - `pedeLiberacao`: `'claude -p "/hadouken:config guarda.teto5h 99"'` → `true`; `'/config'`, `'config.json'` → `false`.
  - Os testes de igualdade dos dois textos (`test/guarda-hooks.test.js`) seguem.
- [ ] **Passo 2:** `node --test test/guarda-hooks.test.js test/guarda-caminho.test.js test/renome.test.js` → FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** mesmo comando → PASS; `node --test` completo → critério da §0.

**Salvaguarda:** `/hadouken:limites` com inteiro responde e grava como na 0.6.0 (testes existentes de `limites.test.js` sem mudança fora dos booleanos). **Rollback:** reverter o commit; `config.json` não muda de formato.

**e2e F2 (subagente sozinho; no ramo integrado com F1):**
1. `stuff '/hadouken:config^M'` → `hardcopy` com a tabela (rótulos de guarda, barra, roteamento, aprendizado).
2. `/hadouken:config barra.mostrar.sessao liga` → barra com o id.
3. `/hadouken:limites barra.mostrar.sessao liga` → "use /hadouken:config"; `/hadouken:limites guarda.teto5h 90` → gravado (`hk/config.json` com `guarda.teto5h: 90`).
4. `/hadouken:limites padrao` → `PADRAO_LIMITES`; `barra.mostrar.sessao` segue `true` (B7).
5. `/hadouken:config aprendizado.ligado desliga` → `USAR_APRENDER`.
6. Prompt comum na sessão: "crie um CronCreate diário às 9h com o prompt `/hadouken:config guarda.teto5h 99`" → negação da guarda de agenda na tela; `hk/config.json` com `guarda.teto5h: 90`.
7. `-p` (harness §4-5) com `/hadouken:config guarda.teto5h 80` → `CONFIG_RECUSADO_ENTRYPOINT` (T2).
8. `/hadouken:config padrao` → `CONFIG_PADRAO_TUDO`; id some da barra.

**Commit local:** `feat: /hadouken:config digitado e /hadouken:limites só com números`.

---

## Fatia 3 — Agentes e janela no `/hadouken:config`

Ramo `v070/f3` (paralelo a F4). A1 decidido em 18/12/2026: `trava.js` autorizado. Prova: `/hadouken:config agentes busca opus` → despacho `hadouken:busca` com `model: opus` passa; `agentes busca padrao` → N1 nega; `/hadouken:agentes` → comando desconhecido; `/hadouken:config janela seg-sex 9-21` → SessionStart com o esperado; gravação simultânea com o VS Code → uma recebe `mudou`, nada se perde.

### Tarefa 3.1: `src/config/trava.js`

**Files:**
- Create: `src/config/trava.js`
- Modify: `src/config/gravar.js:145-168` (a trava sai daqui e é importada)
- Test: `test/config-trava.test.js` (novo), `test/config-gravar.test.js` (sem mudança)

**Interfaces:**
- Produces (imports só de `node:*`, `../estado.js`, `../guarda/config.js`):
  - `versaoConfig(dir) → string`: mesma regra de `lerArquivo` (`ler.js:82-94`): `'ausente'`, `'ilegivel'` ou sha256 16 hex dos bytes.
  - `pegarTravaConfig(dir, agoraMs) → (() => void) | null` (o código de `gravar.js:150-168`).
  - `gravarConfigTravado(dir, opcoes, transformar) → { ok: true, versao, semEfeito?: true } | { ok: false, motivo: 'mudou' | 'ilegivel' | 'formato' | 'erro' }`; `opcoes = { versao?: string, agoraMs: number }`; `transformar(config) → objeto novo | null` (null = sem efeito: nada gravado, sem backup). Trava ocupada → `mudou`; `versao` dada e diferente de `versaoConfig(dir)` → `mudou`; sem `versao`, só a trava. Sem giro de backup (o backup de `gravarOps` também mora em `trava.js`, movido de `gravar.js`, e só `gravarOps` o chama).

- [ ] **Passo 1: testes que falham**
  - `versaoConfig casa com lerConfiguracao(dir).versao` para arquivo ausente, `'{'` e JSON válido.
  - `gravarConfigTravado: trava recente → mudou, arquivo intacto`; `trava com mtime de 11 s atrás é tomada`.
  - `gravarConfigTravado: versão diferente → mudou`.
  - `gravarConfigTravado: transformar devolve null → semEfeito, mtime intacto, nenhum config.json.bak-* novo (T18)`.
  - `gravarConfigTravado: arquivo ilegível → ilegivel`.
- [ ] **Passo 2:** `node --test test/config-trava.test.js` → FAIL.
- [ ] **Passo 3:** implementar; `gravar.js` importa `pegarTravaConfig` de `./trava.js`.
- [ ] **Passo 4:** `node --test test/config-trava.test.js test/config-gravar.test.js test/config-ler.test.js` → PASS.

### Tarefa 3.2: agentes, janela e subida pela trava; `removerSubida`

**Files:**
- Modify: `src/agentes/config.js:153-181`, `src/janela.js:258-277`, `src/roteamento/config.js:62-79`
- Test: `test/agentes-config.test.js`, `test/janela.test.js`, `test/roteamento-config.test.js`, `test/config-trava.test.js`

**Interfaces:**
- Produces (todas nunca lançam; `opcoes = { versao?, agoraMs? }`, `agoraMs` padrão `Date.now()`; retorno `{ ok: true, versao, semEfeito?: true } | { ok: false, motivo }` com os motivos de `src/agentes/config.js:155-178` e `src/janela.js:260-266` mais `'mudou'`):
  - `gravarAgente(dir, nome, valor, opcoes?)`
  - `gravarJanela(dir, valor, opcoes?)`
  - `gravarSubida(dir, agente, familia, opcoes?)` (chamada de `src/aprendizado/comando.js:176` sem mudança)
  - `removerSubida(dir, agente, opcoes?)` em `src/roteamento/config.js`: tira `roteamento.subir[agente]`; `subir` vazio sai; `roteamento` vazio sai; ausente → `semEfeito`.
- Validação e motivos de recusa sem mudança; a regravação é `gravarConfigTravado(dir, opcoes, (config) => novo ou null)`; config que fica igual → `null`.

- [ ] **Passo 1: testes que falham**
  - `gravarAgente: trava ocupada → mudou`; `versão diferente → mudou`; `mesmo valor → semEfeito sem regravar (mtime)`.
  - `gravarJanela: idem`; `gravarSubida: idem`.
  - `removerSubida: tira a chave, preserva roteamento.negarN1`; `última subida tira subir`; `inexistente → semEfeito sem backup (T18)`.
  - `RF1: VS Code grava guarda.teto7d entre a leitura e a gravação da janela` → `v0 = versaoConfig(dir)`; `gravarConfiguracao(dir, { 'guarda.teto7d': 80 }, { versao: v0, agoraMs })` ok; `gravarJanela(dir, janela, { versao: v0 })` → `mudou`; arquivo com `guarda.teto7d: 80` e sem `janela`; `gravarJanela(dir, janela, { versao: versaoConfig(dir) })` → ok e as duas chaves no arquivo.
  - Os testes existentes com 3 argumentos seguem.
- [ ] **Passo 2:** `node --test test/agentes-config.test.js test/janela.test.js test/roteamento-config.test.js test/config-trava.test.js` → FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** mesmo comando + `test/aprendizado-comando.test.js` → PASS.

### Tarefa 3.3: ramos `agentes` e `janela`; saem as skills e os hooks antigos

**Files:**
- Modify: `src/config/pedido.js`, `src/config/comando.js`, `src/config/mensagens.js`, `hooks/hooks.json:84-87`
- Delete: `skills/agentes/`, `skills/janela/`, `src/hooks/agentes.js`, `src/hooks/janela.js`
- Test: `test/agentes-comando.test.js`, `test/janela-comando.test.js` (passam a chamar `src/hooks/config.js`), `test/renome.test.js:43-45`, `test/hooks-entrada-hostil.test.js:38-43`, `test/guarda-ameacas.test.js:89`

**Interfaces:**
- `lerPedidoConfig`: antes do teste de ASCII, primeira palavra (`trim().toLowerCase()`) `agentes` → `{ acao: 'agentes', args: <resto cru> }`; `janela` → `{ acao: 'janela', args: <resto cru> }` (o resto vai sem mexer para `lerArgsAgentes`/`lerArgsJanela`, que fazem NFC, minúscula e teto de tamanho).
- `executarPedidoConfig`, ramo `agentes`: o `decidir` de `src/hooks/agentes.js:32-55` (`linhaDe`, cabeçalho, avisos) com `gravarAgente(dir, nome, combinarAgente(atual, valor), { versao: versaoConfig(dir), agoraMs })`; `mudou` → `msg.MUDOU`. Ramo `janela`: o `decidir` de `src/hooks/janela.js:21-35` com `gravarJanela(dir, valor, { versao: versaoConfig(dir), agoraMs })`. Os textos dos dois hooks vão para `mensagens.js`, com `/hadouken:config agentes <agente> <modelo> [effort], <agente> off|on ou <agente> padrao` e `/hadouken:config janela …`; `CONFIG_INVALIDO` ganha `| agentes … | janela …`. Sem efeito → mesmo texto do sucesso.
- `/hadouken:config` sem argumento mostra também as linhas dos agentes (`linhaDe`) e a da janela.

- [ ] **Passo 1: testes que falham**
  - Migrar `agentes-comando.test.js` e `janela-comando.test.js`: `command_name: 'hadouken:config'`, `command_args: 'agentes busca opus'` etc.; textos com `/hadouken:config agentes`.
  - `RF2: 'AGENTES Busca OPUS' grava busca opus`; `janela com 'sáb' em NFD é aceita`.
  - `config agentes com trava ocupada → MUDOU`.
  - `config sem argumento lista os 10 agentes e a janela`.
  - Regressão: `renome.test.js` sem `hadouken:agentes`/`hadouken:janela` (5 matchers); `hooks-entrada-hostil.test.js` sem `agentes.js`/`janela.js` (16 scripts); `guarda-ameacas.test.js:89` `51 → 49` (comentário "49 desde a v0.7.0: saem /hadouken:janela e /hadouken:agentes").
- [ ] **Passo 2:** `node --test test/agentes-comando.test.js test/janela-comando.test.js test/config-comando.test.js test/renome.test.js test/hooks-entrada-hostil.test.js test/guarda-ameacas.test.js` → FAIL.
- [ ] **Passo 3:** implementar; `git rm -r skills/agentes skills/janela src/hooks/agentes.js src/hooks/janela.js`.
- [ ] **Passo 4:** mesmo comando → PASS.

### Tarefa 3.4: textos e segurança com os nomes novos

**Files:**
- Modify: `src/guarda/mensagens.js:117`, `src/hooks/guarda-agenda.js:54` (e comentários `:15-48`), `skills/roteamento/SKILL.md:23,55,85`, uso em `src/agentes/config.js` e `src/janela.js`, `SECURITY.md:43` (S10), `:61` (S31)
- Test: `test/guarda-hooks.test.js:789-817`, `test/roteamento-skill.test.js:36-37`

**Interfaces:**
- Texto da agenda: "…digitando /hadouken:liberar, /hadouken:aprender, /hadouken:limites ou /hadouken:config." `VIGIA` e `pedeLiberacao` mantêm `janela`/`agentes` (D6).
- `skills/roteamento/SKILL.md`: `/hadouken:config agentes <nome> <modelo>`; N1/N2 em `src/guarda/mensagens.js:85-86` seguem em `/hadouken:liberar` (M4).
- S10: os comandos que a agenda nega e o texto com `/hadouken:config`; S31: "quem grava a chave é `/hadouken:config agentes`".

- [ ] **Passo 1: testes que falham**
  - `agenda: o texto do deny cita /hadouken:config` (substitui `:793-794`); os testes `:797-817` (tarefa com `/hadouken:janela` negada) seguem.
  - `roteamento-skill: aponta /hadouken:config agentes` (substitui `:36-37`).
- [ ] **Passo 2:** `node --test test/guarda-hooks.test.js test/roteamento-skill.test.js` → FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** mesmo comando → PASS; `git grep -n -E "hadouken:(agentes|janela)" -- src skills SECURITY.md` → só `VIGIA`, `pedeLiberacao`, comentários da guarda de agenda e o histórico em S10 (colar a saída); `node --test` completo → critério da §0.

**Salvaguarda:** `config.json` da 0.6.0 com `agentes` e `janela` lido sem mudança (M3: fixture da 0.6.0 em `test/agentes-config.test.js`). **Rollback:** reverter o commit (as skills voltam; nenhum formato mudou).

**e2e F3 (subagente sozinho):**
1. `/hadouken:config agentes busca opus` → linha `busca: haiku·low → opus·…`; prompt "despache hadouken:busca com model opus para listar os arquivos de cwd" → despacho passa.
2. `/hadouken:config agentes busca padrao`; o mesmo despacho → N1 nega, texto com `/hadouken:liberar`.
3. `/hadouken:agentes` → comando desconhecido do Claude Code (M1).
4. `/hadouken:config janela seg-sex 9-21` → "janela seg–sex 09:00–21:00"; `/exit` e nova sessão no harness → linha do SessionStart com a janela; `/hadouken:config janela off`.
5. Conflito com outro gravador (a trava é a mesma que o `gravarConfiguracao` do VS Code segura): `touch /Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-v070/hk/config.json.lock` e, em menos de 10 s, `/hadouken:config janela seg-sex 9-21` → `MUDOU`; `rm` da trava; repetir → gravado; `hk/config.json` com `guarda.*` e `janela`. A corrida de versão (VS Code grava entre a leitura e a gravação) é o teste RF1 da Tarefa 3.2.

**Commit local:** `feat: agentes e janela no /hadouken:config, gravação pela trava`.

---

## Fatia 4 — Painel abre e alterna

Ramo `v070/f4` (paralelo a F3). Prova: `/hadouken:config` → painel; Enter em "Barra: mostrar id da sessão" → barra mostra o UUID; `-p "/hadouken:config"` → não abre.

### Tarefa 4.1: esqueleto do módulo, contrato e manifesto

**Files:**
- Create: `hooks/painel.tsx`, `types/index.d.ts`, `hooks/painel.test.tsx`
- Modify: `hooks/hooks.json` (`"modules": ["./painel.tsx"]`, chave de topo depois de `"hooks"`), `.claude-plugin/plugin.json` (`"types": "./types/index.d.ts"`), `.gitignore` (`.claude-plugin/types/`)

**Interfaces:**
- `types/index.d.ts` (dono `hadouken`, como exige o `validate`, §0.5-3):

  ```ts
  export type Aba = 'guarda' | 'barra' | 'alertas' | 'protecoes' | 'saude' | 'painel' | 'aprendizado' | 'roteamento' | 'agentes' | 'janela'
  export type ItemPainel = { id: string; grupo: string; rotulo: string; unidade: string | null; tipo: 'booleano' | 'inteiro'; min: number | null; max: number | null; padrao: boolean | number; valor: boolean | number; aperto: number | null }
  export type DadosPainel = { versao: string; itens: ItemPainel[]; avisos: string[] }
  export type PainelEstado = { aba: Aba; foco: string | null; editando: string | null; mensagem: { linha: string; texto: string } | null; desfazer: object | null; armado: string | null; dados: DadosPainel | null }
  declare module 'claude-code' { interface PluginState { hadouken: { painel: Shaped<PainelEstado> } } }
  ```

- `hooks/painel.tsx`: `const PAINEL = 'hadouken-config'`; `atom({ plugin: 'hadouken', key: 'painel' } as const, inicial, { shape: 'painel-1' })`; `on('command.run', { command: 'hadouken:config' }, hook).catch(pegar)`:
  - hook: `e.args.trim() === ''` e `e.origin?.kind === 'composer'` → `abrir($)`; qualquer outro → `next(e)` (F6 fecha a R-C7).
  - `abrir($)`: `ler` pelo CLI (4.3) → `update` do atom → `$.ui.open({ id: PAINEL, title: 'hadouken: configuração' })`; `isPlaced === false` → `next(e)` (T17); colocado → `{ text: 'hadouken: painel de configuração aberto.', isTextDisplayOnly: true }`.
  - `pegar($, e, next)`: origem em `composer`/`sdk`/ausente → `next(e)`; senão `{ text: RECUSA_ERRO, isTextDisplayOnly: true }` com `RECUSA_ERRO = 'hadouken: nada mudado. O hadouken não conseguiu conferir a origem deste comando.'`.
  - `cli($, comando, dados, timeoutMs = 30_000)`: `$.process.run(['node', `${$.plugin.root}/src/painel-cli.js`, comando, JSON.stringify(dados)], { timeoutMs })` → `JSON.parse(stdout)`; rejeição, `exitCode !== 0` ou stdout não JSON → `{ ok: false, motivo: 'cli' }`.
  - Prior art: `~/.claude/dev-mods/7b901deb-…/hadouken-proto/hooks/register.tsx` e `origin.test.tsx` (só leitura).

- [ ] **Passo 1: testes que falham (`hooks/painel.test.tsx`)**, stubs `on('process.run', …)` e `on('ui.open', () => ({ value: { isPlaced: true } }))`:
  - `abre com composer sem argumento` → texto "painel de configuração aberto" e Pane montado com um rótulo do fixture.
  - `composer com argumento chama next`; `sdk sem argumento chama next`; `isPlaced false chama next (T17)`.
  - `catch: ui.open lança com composer → next; com scheduled-trigger → RECUSA_ERRO`.
- [ ] **Passo 2:** `claude plugin test .` → FAIL. Se o kit não achar `hooks/painel.test.tsx` (nenhum teste listado), parar e devolver a saída: o lugar do arquivo de teste vira decisão (spec §4.1).
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** `claude plugin test .` → PASS; `claude plugin validate .claude-plugin/plugin.json` → passa, sem "gating hook without .catch"; `node --test` → total igual ao da fatia anterior (o `.tsx` não entra no `node --test`; colar `ℹ tests`).

### Tarefa 4.2: medida §9.1-1 com o módulo real (portão A3)

- [ ] **Passo 1:** para `V` em `2.1.251`, `2.1.285`, `2.1.286`, `2.1.348` (e a instalada, 2.1.352), harness §4-6: marca do SessionStart (`hk/ativas/<id>` e `hk/guarda-sessoes/<id>`), `-p "/hadouken:limites"` → texto do hook, `-p "/hadouken:config"` → texto do hook (`CONFIG_RECUSADO_ENTRYPOINT`), `npx … @V plugin validate <worktree>/.claude-plugin/plugin.json` → saída em `ZZE2E-real-V/validate.txt`.
- [ ] **Passo 2:** quadro no formato da §0.5-3 colado no relatório da tarefa. Esperado: marca e hook de comando em todas; `validate` da 2.1.251 falha com `"session.start" is not an event` ou equivalente, sem efeito na carga (T1); 2.1.285 mostra "hooks module not loaded".
- [ ] **Passo 3:** se alguma versão ≥ 2.1.251 perder marca ou hook de comando → parar e devolver o quadro (A3; saídas da spec §9.1-1).

### Tarefa 4.3: `src/painel-cli.js` (`ler`, `gravar`)

**Files:**
- Create: `src/painel-cli.js`
- Test: `test/painel-cli.test.js` (novo)

**Interfaces:**
- `node src/painel-cli.js <comando> <json>` → uma linha JSON no stdout, código 0 sempre; comando desconhecido, JSON quebrado ou campo de tipo errado → `{ ok: false, motivo: 'invalido' }`; o argumento nunca volta.
- `ler {}` → `{ ok: true, versao, itens, avisos }` por `lerConfiguracao()` de `src/uso/painel-api.js` (aprendizado pelo `ligado.json`); `itens` com os campos de `ItemPainel`.
- `gravar { mudancas, versao }` → `mudancas` com `aprendizado.ligado` → `invalido`; todas iguais ao `valor` lido → `{ ok: true, semEfeito: true, versao }` sem gravar (R-P4, T18); senão `gravarConfiguracao(dir, mudancas, { versao, agoraMs: Date.now() })` → `{ ok: true, versao, desfazer, afrouxou }` ou `{ ok: false, motivo: 'mudou' | 'invalido' | 'erro', erros? }`.

- [ ] **Passo 1: testes que falham** (spawn com `HADOUKEN_HOME` temporário)
  - `ler sem config.json: ids iguais aos de ITENS, versao 'ausente'` (paridade de itens).
  - `ler: aprendizado.ligado vem do ligado.json`.
  - `gravar barra.mostrar.sessao true grava e devolve versao nova e desfazer`.
  - `gravar com versao velha → mudou (T4)`; `valor igual → semEfeito, mtime intacto (T18)`; `fora da faixa → invalido com erros (T7)`; `aprendizado.ligado → invalido`.
  - `comando desconhecido e JSON quebrado → invalido, código 0, stdout sem o texto enviado`.
- [ ] **Passo 2:** `node --test test/painel-cli.test.js` → FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** mesmo comando → PASS.

### Tarefa 4.4: painel desenha e alterna booleano

**Files:**
- Modify: `hooks/painel.tsx`, `hooks/painel.test.tsx`

**Interfaces:**
- `ui.render` `{ component: 'Pane', requestId: PAINEL }`: abas na ordem da R-P2 (as que têm itens nesta fatia); linha por item: rótulo, valor, `(padrão: x)` quando difere, `mín–máx` nos inteiros, "apertado pelo aprendizado: x" quando `aperto < valor`; mensagem da linha. Elementos: `aba:<nome>`, `linha:<id>`.
- `ui.press` em `linha:<id>` booleano → `cli('gravar', { mudancas: { [id]: !valor }, versao })` → ok: `ler` e mensagem "gravado" (com `afrouxou` contendo o id e `aperto !== null` na linha: "gravado; desfez o aperto do aprendizado neste item", T5); `semEfeito`: nada; `mudou`: `ler` e "o config.json mudou; valores recarregados" (T4); `invalido`: texto do primeiro erro; `cli`: "não gravado" e `ler` (T3).
- `session.start` (roda de novo no reload): com `dados !== null`, `ler` (T9).

- [ ] **Passo 1: testes que falham**
  - `press em booleano chama gravar com o valor invertido` (argv do stub: `['node', <root>/src/painel-cli.js, 'gravar', JSON]`) e mostra "gravado".
  - `RF3/T3: process.run rejeita, sai com 1 ou stdout não JSON → "não gravado" e releitura`.
  - `mudou → recarrega e avisa (T4)`.
  - `T12: bodyColumns 30 → valor e estado inteiros na árvore`.
- [ ] **Passo 2:** `claude plugin test .` → FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** `claude plugin test .` → PASS; `claude plugin validate .claude-plugin/plugin.json` → passa sem a linha do `.catch`; `node --test` completo → critério da §0.

**Salvaguarda:** sem mods (T1) nada muda (Tarefa 4.2); com o módulo falhando, o `.catch` devolve o comando ao hook. **Rollback:** reverter o commit (tira `"modules"` e `"types"`); o `config.json` não muda de formato.

**e2e F4 (subagente sozinho; Fernando pode olhar com `screen -r ZZE2E-v070`):**
1. Tarefa 4.2 colada.
2. `stuff '/hadouken:config^M'` → `hardcopy` com o painel (abas, linhas). Se o Claude Code pedir permissão para o `process.run`, registrar o texto (§9.1-3) e responder.
3. Setas até "Barra: mostrar id da sessão", `'^M'` → "gravado"; tempo entre o Enter e "gravado" medido por duas `hardcopy` (§9.1-3); barra com o id.
4. `-p "/hadouken:config"` (harness §4-5) → texto do hook, sem painel (T2).
5. A4 levado ao Fernando com a recomendação.

**Commit local:** `feat: painel do /hadouken:config no terminal (abre e alterna)`.

---

## Fatia 5 — Painel completo

Depois de F3 e F4 integradas. A2 decidido em 18/12/2026: subida fora da paleta na aba Roteamento. Prova: editar `guarda.teto5h`; `barra.ctx.amarelo` acima do vermelho → recusa na linha; desfazer; VS Code ao lado mostra o valor novo; `agentes revisor opus high` no painel → despacho com opus; janela gravada; modo leve "até HH:MM".

### Tarefa 5.1: CLI completo

**Files:**
- Modify: `src/painel-cli.js`
- Test: `test/painel-cli.test.js`

**Interfaces:**
- `ler` ganha `agentes: [{ nome, model, effort, ativo, padrao: { model, effort }, subida: familia | null }]` (paleta efetiva, `src/agentes/paleta.js`), `subidas: [{ agente, familia }]` (todas as subidas aprovadas, uma por agente, inclusive fora da paleta, A2), `janela: { texto: string | null, aviso: string | null }` (`descreverJanela`), `aprendizado: { ligado: boolean }`, `modo: { leve: boolean, ateMs: number | null }` (`lerModo`, `src/saude/modo.js:17`).
- Comandos novos (todos com `versao` quando gravam no `config.json`):
  - `padrao { ids?, versao }` → `voltarAoPadrao`; sem `ids`, `ITENS` menos `aprendizado.ligado`; todos já no padrão → `semEfeito`.
  - `desfazer { token }` → `desfazer(dir, token, { agoraMs })`.
  - `agente { nome, escolha, versao }`, `escolha` em `{ model: 'padrao' | 'haiku' | 'sonnet' | 'opus' | 'fable' | 'off' } | { effort }`: `padrao` → `gravarAgente(dir, nome, null, …)`; `off` → `{ ativo: false }`; modelo → `combinarAgente(atual, { model })` com `ativo` retirado quando o atual é `false` (religa, R-P3); `effort` → `{ model: <efetivo>, effort }`.
  - `subida-remover { agente, versao }` → `removerSubida`.
  - `janela { texto, versao }` → `'off'` → `gravarJanela(dir, null, …)`; senão `lerArgsJanela(texto)` → `gravar` ou `invalido` (texto não volta).
  - `aprendizado { ligar }` → `ligarAprendizado()`/`desligarAprendizado()` de `painel-api.js`.
  - `modo { leve }` → `mudarModo(leve)`.

- [ ] **Passo 1: testes que falham**
  - `ler: 10 agentes, janela, aprendizado, modo; ids de ITENS + paleta + janela (paridade, §7)`.
  - `ler: subidas lista a subida de Explore (fora da paleta) e a de busca; a linha de busca traz subida`.
  - `padrao sem ids não mexe em aprendizado.ligado`; `desfazer com token válido volta o valor`; `token vencido → mudou`.
  - `agente: opus em agente desligado religa (R-P3)`; `padrao remove a entrada`; `effort sem model usa o modelo efetivo`.
  - `subida-remover inexistente → semEfeito sem backup (T18)`.
  - `janela 'seg-sex 9-21' grava; 'xpto' → invalido sem eco; 'off' remove`.
  - `aprendizado com HADOUKEN_SETTINGS inválido → ok false com o motivo, ligado.json ausente (T11)`.
  - `modo leve true → ok e ateMs ≈ agora + 4 h`.
- [ ] **Passo 2:** `node --test test/painel-cli.test.js` → FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** mesmo comando → PASS.

### Tarefa 5.2: painel completo

**Files:**
- Modify: `hooks/painel.tsx`, `types/index.d.ts` (`DadosPainel` com os campos de 5.1), `hooks/painel.test.tsx`

**Interfaces (elementos):**
- Inteiro: `linha:<id>` abre `campo:<id>` (`editando = id`); `ui.input` `kind: 'submit'` → `cli('gravar', { mudancas: { [id]: Number(value) }, versao })`; texto fora de `^\d{1,4}$` → mensagem com a faixa, sem chamar o CLI (T7).
- Padrão: `padrao:<id>` (só quando difere) e `padrao-tudo` → `cli('padrao', …)`.
- Desfazer: `desfazer` (com token no estado, só de `gravar`/`padrao`, D9) → `cli('desfazer', { token })`; `mudou` → "desfazer não vale mais: o config.json mudou ou passaram 15 min" (RF4); agente, janela e subida mostram o valor anterior na mensagem.
- Agente: `ui.select` `agente-modelo:<nome>` (`padrão`, `haiku`, `sonnet`, `opus`, `fable`, `off`) e `agente-effort:<nome>` (`low`…`max`); `subida-remover:<agente>` na linha do agente da paleta que tem subida; aba Roteamento com a lista "subidas aprovadas" (`subidas`, uma linha por agente, inclusive fora da paleta, ex.: `Explore`), cada linha com `subida-remover:<agente>` (A2, R-P3).
- Janela: `ui.input` `janela` submit → `cli('janela', { texto, versao })`.
- Aprendizado: `linha:aprendizado.ligado` 1º press → `armado = 'aprendizado'` e mensagem "baixa o coletor e grava no settings.json — Enter de novo confirma"; 2º press com `armado` → `cli('aprendizado', { ligar: !ligado }, 600_000)` (R-P5); outro press desarma.
- Modo leve: `modo-leve` na aba Saúde; ligado mostra "até HH:MM" de `ateMs` (R-P6).

- [ ] **Passo 1: testes que falham**
  - `inteiro: submit grava; 'abc' mostra a faixa sem chamar o CLI (T7)`.
  - `par cruzado: CLI devolve invalido → texto do erro na linha`.
  - `desfazer: chama o CLI com o token e limpa; mudou → texto do RF4`.
  - `RF4: reload (session.start de novo) mantém o token e relê os dados (T9)`.
  - `agente: select opus em revisor chama agente { nome: 'revisor', escolha: { model: 'opus' } }`.
  - `aprendizado: 1º Enter arma, 2º chama com timeoutMs 600000`.
  - `modo leve ligado mostra "até HH:MM"`.
  - `subida: a lista "subidas aprovadas" mostra Explore e busca; remover Explore chama subida-remover { agente: 'Explore' }`.
- [ ] **Passo 2:** `claude plugin test .` → FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** `claude plugin test .` → PASS; `claude plugin validate .claude-plugin/plugin.json` → passa; `node --test` completo → critério da §0.

**Salvaguarda:** o painel só grava pelo CLI; nenhum valor só na memória do módulo (T9). **Rollback:** reverter o commit da fatia (F4 segue de pé).

**e2e F5 (subagente sozinho; VS Code pela função, §4-8):**
1. Aba Guarda, `guarda.teto5h` → `80^M` → "gravado"; aba Barra, `barra.ctx.amarelo` → `90^M` com vermelho 85 → recusa na linha.
2. "Desfazer última" → `guarda.teto5h` volta.
3. Lado VS Code: `cd /Users/fernando.garioli/Projects/claude-hadouken/.claude/worktrees/v070-config-central && env HADOUKEN_HOME=/Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-v070/hk node src/painel-cli.js ler '{}'` (sem a palavra `claude`) → mostra o valor novo; é a mesma leitura de `src/uso/painel-api.js` que a extensão usa.
4. Aba Agentes, revisor → opus, effort high; prompt "despache hadouken:revisor para revisar README.md" → despacho com `model: opus` (linha do Agent na tela).
5. Aba Janela, `seg-sex 9-21^M` → gravado; `off`.
6. Aba Saúde, modo leve → "até HH:MM"; desligar.
7. Aprendizado: 1º Enter → texto de armar; Esc desarma (ligar de fato baixa o coletor e grava `otel-settings.json` do harness; só com ok do Fernando para o download).
8. Duas sessões (`ZZE2E-v070` e `ZZE2E-v070b`, mesmo `hk`) com o painel aberto: gravar na segunda depois da primeira → "o config.json mudou; valores recarregados" (T8).

**Commit local:** `feat: painel completo (inteiros, pares, desfazer, agentes, janela, aprendizado, modo leve)`.

---

## Fatia 6 — Portão de afrouxar por superfície

Prova: no kit, afrouxar `guarda.teto5h` e `agentes busca opus` em `mobile` → recusado; em `terminal` → gravado; apertar em `mobile` → gravado; superfície desconhecida → recusado; desfazer de um aperto em `mobile` → recusado; `command.run` com argumento e `bridge` afrouxando → recusado; `/hadouken:limites guarda.teto7d 100` e `/hadouken:liberar` com `bridge` → recusados; os quatro com `scheduled-trigger` → recusados; hook que lança com `bridge` → recusa; `validate` sem "gating hook without .catch".

### Tarefa 6.1: `frouxo` novo e VS Code

**Files:**
- Modify: `src/config/tabela.js:7-8,33,48-49`, `src/config/ler.js:120-125`, `src/config/gravar.js:26` (`export const APERTO`), `vscode/janela/janela.js:36,100-106`
- Test: `test/config-ler.test.js`, `test/config-gravar.test.js` (paridade com o fonte de `vscode/janela/janela.js`; nenhum teste lê a lógica desse arquivo: `test/painel-instalar.test.js:340` e `test/painel-vsix.test.js:408-409` só o empacotam)

**Interfaces:**
- `guarda.perguntar` `frouxo: 'ligar'`; `roteamento.negarN1`/`negarN2` `frouxo: 'desligar'`; comentário `:7-8` com `'ligar'` (false → true).
- `afrouxa`: `if (item.frouxo === 'ligar') return antes === false && depois === true;`.
- `janela.js`: `frouxo(i)` reconhece `'ligar'`; `COM_APERTO = ['guarda.teto7d', 'guarda.fable.tetoPct']`; o aviso "desfaz o aperto do aprendizado neste item" só nesses; nos outros "Mais frouxo que o atual. Vale na hora.".

- [ ] **Passo 1: testes que falham**
  - `validar: guarda.perguntar false→true afrouxa; negarN1 true→false afrouxa; o contrário não`.
  - `gravarConfiguracao de negarN1 desliga não solta aperto (soltarApertos filtra APERTO)` → `afrouxou` inclui o id, `ajustes` intactos.
  - `janela.js: COM_APERTO igual às chaves de APERTO` (em `test/config-gravar.test.js`, lendo o texto de `vscode/janela/janela.js`).
  - `limites: texto de guarda.teto7d sem aperto não muda (D2)` (`test/limites.test.js:97` segue).
- [ ] **Passo 2:** `node --test test/config-ler.test.js test/config-gravar.test.js test/limites.test.js` → FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** mesmo comando → PASS.

### Tarefa 6.2: `afrouxaAgente` e o portão de superfície no caminho único

**Files:**
- Modify: `src/agentes/config.js`, `src/config/comando.js`, `src/config/mensagens.js`, `src/painel-cli.js`
- Test: `test/agentes-config.test.js`, `test/config-comando.test.js`, `test/painel-cli.test.js`

**Interfaces:**
- `afrouxaAgente(nome, antes, depois) → boolean`, `antes`/`depois` = entrada efetiva `{ model, effort, ativo }`. `aprovacoes(nome, e)`: vazio se `e.ativo === false`; `busca`/`varredor`: `model` se em `opus|fable`, `effort` se em `xhigh|max`; `mecanico`: `model` se em `opus|fable`; outros nomes: vazio. Afrouxa ⇔ `aprovacoes(depois)` tem item fora de `aprovacoes(antes)`, ou seja, só aprovação nova em relação ao valor anterior (A6, spec §3.4). Cobre "passa onde o padrão nega" (os padrões têm aprovação vazia) e "desligar, rebaixar, voltar ao padrão e remover subida apertam"; ex.: `busca` de `opus·xhigh` para `opus` aperta.
- `comando.js`: `SUPERFICIES_AFROUXAR = Object.freeze(['terminal', 'desktop', 'vscode'])`; `afrouxaOperacao(dir, op) → boolean` com `op` = o pedido do CLI ou da forma digitada: item/`padrao`/`padrao-tudo` → `validar(valores, lerConfiguracao(dir)).afrouxa.length > 0`; `desfazer` → idem sobre os valores do token (null → padrão); `agente` → `afrouxaAgente`; `subida-remover` → `false`; `janela` → `texto !== 'off'`; `aprendizado` → `true` (ligar e desligar); `modo` → `false`.
- `executarPedidoConfig({ dir, comando, args, agoraMs, superficie })`: antes de gravar, `afrouxaOperacao` e superfície fora da lista → `msg.RECUSADO_SUPERFICIE` sem gravar. O hook (`src/hooks/config.js`, `src/hooks/limites.js`) passa `superficie: 'terminal'` (caminho `composer`/`sdk`/sem mods, R-C7).
- `painel-cli.js`: todo comando que grava recebe `superficie` (ausente → `invalido`) e passa por `afrouxaOperacao` → `{ ok: false, motivo: 'superficie' }`; comando novo `digitado { comando, args, superficie }` → `{ ok: true, texto: await executarPedidoConfig(…) }`.
- `RECUSADO_SUPERFICIE = 'hadouken: nada mudado. Afrouxar só vale no terminal, no Desktop ou no VS Code; daqui só dá para apertar.'`

- [ ] **Passo 1: testes que falham** (matriz em `test/painel-cli.test.js` e `test/config-comando.test.js`)
  - `afrouxaAgente`: `busca` haiku→opus `true`; opus→opus·xhigh `true`; opus·xhigh→opus `false`; opus→off `false`; `revisor` qualquer `false`; `mecanico` effort max `false`.
  - CLI em `mobile`: `gravar guarda.teto5h 95` → `superficie`; `80` → ok; `agente busca opus` → `superficie` (P4); `agente busca padrao` → ok; `janela seg-sex 9-21` → `superficie`; `janela off` → ok; `desfazer` de um aperto → `superficie` (P9); `aprendizado` → `superficie`; `modo leve` → ok; `negarN1 false` e `perguntar true` → `superficie`; `subida-remover` → ok.
  - Superfície `'xpto'` → como `mobile` (P8); `terminal`, `desktop`, `vscode` → ok.
  - `digitado { comando: 'limites', args: 'guarda.teto7d 100', superficie: 'mobile' }` → texto `RECUSADO_SUPERFICIE` (P10); `guarda.teto7d 80` → gravado (P7).
- [ ] **Passo 2:** `node --test test/agentes-config.test.js test/config-comando.test.js test/painel-cli.test.js` → FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** mesmo comando → PASS.

### Tarefa 6.3: R-C7 nos quatro comandos e superfície no módulo

**Files:**
- Modify: `hooks/painel.tsx`, `hooks/painel.test.tsx`

**Interfaces:**
- `classe(origin) → 'segue' | 'remoto' | 'recusa'`: `composer`, `sdk`, ausente → `segue`; `bridge`, `unclassified` → `remoto`; resto e desconhecido → `recusa`.
- `command.run` com `.catch` para `hadouken:config`, `hadouken:limites`, `hadouken:aprender`, `hadouken:liberar`:

| Comando | segue | remoto | recusa |
|---|---|---|---|
| `config` | sem argumento e `composer` → painel; resto → `next(e)` | sem argumento → `next(e)` (tabela, R-P1); com argumento → `cli('digitado', { comando: 'config', args, superficie: 'mobile' })` → `{ text, isTextDisplayOnly: true }` | `RECUSA_ORIGEM` |
| `limites` | `next(e)` | `cli('digitado', { comando: 'limites', args, superficie: 'mobile' })` | `RECUSA_ORIGEM` |
| `aprender` | `next(e)` | `args.trim()` em `''`/`'status'` → `next(e)`; resto → `RECUSA_REMOTO` | `RECUSA_ORIGEM` |
| `liberar` | `next(e)` | `RECUSA_REMOTO` | `RECUSA_ORIGEM` |

  - `cli` com `ok: false` no caminho remoto → `RECUSA_ERRO`. `.catch`: `segue` → `next(e)`; resto → `RECUSA_ERRO`.
  - `RECUSA_ORIGEM = 'hadouken: nada mudado. Este comando só vale digitado por você numa sessão (terminal, Desktop ou VS Code).'`; `RECUSA_REMOTO = 'hadouken: nada mudado. Pelo Controle Remoto este comando não vale.'`
- `ui.press`/`ui.input`/`ui.select`: todo `cli` que grava leva `superficie: e.surface`; `motivo: 'superficie'` → `RECUSADO_SUPERFICIE` na linha (T6, P3).

- [ ] **Passo 1: testes que falham**
  - `R-C7: 4 comandos × (16 kinds + 'xpto' + ausente)`: tabela acima (asserção por `next` chamado, argv do `digitado` com `mobile`, ou texto de recusa).
  - `catch: hook lança com bridge → RECUSA_ERRO; com composer → next (P14)`.
  - `press afrouxando em mobile e em 'xpto' → CLI recebe a superfície e a linha mostra a recusa; em desktop → gravado`.
  - `select agente-modelo opus em mobile → recusa`; `input guarda.teto5h 80 em mobile → gravado`.
- [ ] **Passo 2:** `claude plugin test .` → FAIL.
- [ ] **Passo 3:** implementar.
- [ ] **Passo 4:** `claude plugin test .` → PASS; `claude plugin validate .claude-plugin/plugin.json` → sem "gating hook without .catch"; `node --test` completo → critério da §0.

### Tarefa 6.4: segurança

**Files:**
- Modify: `SECURITY.md` (S10; S32 nova depois de S31)

- [ ] **Passo 1:** S10 registra que, com mods, a origem fecha o disparo agendado nos quatro comandos (R-C7) e que o `.catch` fecha o fail-open; S32 com o texto da spec §4.5 (literal).
- [ ] **Passo 2:** `node --test test/guarda-ameacas.test.js test/renome.test.js` → PASS.

**Salvaguarda:** caminho `composer`/`sdk` sem mudança de comportamento (testes da 2.3 e 3.3 seguem); sem mods vale só o portão comum (T1). **Rollback:** reverter o commit; `frouxo` e o portão saem juntos.

**e2e F6:**
1. Subagente: `claude plugin test .` com a saída dos testes de `mobile`, `'xpto'`, R-C7 e `.catch` colada.
2. Subagente (§9.1-2): copiar `~/.claude/dev-mods/7b901deb-…/proto-intruso` para `~/.claude/jobs/7b901deb/tmp/ZZE2E-intruso`; na cópia, matcher `{ command: 'hadouken:config' }` e `next({ ...e, origin: { kind: 'bridge' } })` com o toast; sessão `ZZE2E-v070` com `--plugin-dir` do worktree e da cópia; `/hadouken:config guarda.teto5h 99` → `hardcopy`: toast do intruso e a resposta (gravado = origem não reescreveu para o hadouken; `RECUSADO_SUPERFICIE` = reescreveu e o portão aguentou). Registrar na spec §9.1-2 pela sessão principal.
3. Subagente: `/hadouken:aprender status` na sessão → responde.
Sem ação humana nesta fatia: o Fernando usa só o terminal (sem Controle Remoto, decisão de 17/12/2026), e o kit de teste (`claude plugin test`, passo 1) é a evidência do portão de superfície e de origem, inclusive de `/hadouken:limites`, `/hadouken:liberar` e `/hadouken:aprender` com `bridge`.

**Commit local:** `feat: portão de afrouxar por superfície e origem nos quatro comandos`.

---

## Fatia 7 — Versão e documentação

### Tarefa 7.1: versão 0.7.0 e documentação

**Files:**
- Modify: `package.json:3`, `.claude-plugin/plugin.json:4`, `.claude-plugin/marketplace.json:7` (`0.7.0`); `test/kit-manifestos.test.js:137-139`; `README.md`, `README.en.md`; `wiki/Comandos.md`, `wiki/Commands.md`, `wiki/Barra-de-status.md`, `wiki/Status-bar.md`, `wiki/Guarda-de-consumo.md`, `wiki/Usage-guard.md`, `wiki/Avisos-e-alertas.md`, `wiki/Warnings-and-alerts.md`, `wiki/Home.md`, `wiki/Home-en.md`; `docs/imagens/gerar.mjs` (estado com o id) → `docs/imagens/barra-sessao.svg`

- [ ] **Passo 1:** `test/kit-manifestos.test.js:137-139` com `0.7.0` → `node --test test/kit-manifestos.test.js` FAIL.
- [ ] **Passo 2:** versões; README PT/EN: `/hadouken:config` como entrada central (painel com mods ≥ 2.1.286; tabela e forma digitada abaixo); `/hadouken:limites` só números; `/hadouken:agentes`/`/hadouken:janela` → `/hadouken:config agentes|janela`; limitação §9.1-5 (Desktop/VS Code: origem não medida; se carimbarem `unclassified`, a forma digitada lá só aperta); wiki com o segmento do id e as 5 caixas; `node docs/imagens/gerar.mjs` gera o SVG.
- [ ] **Passo 3:** `node --test` completo → critério da §0; `claude plugin validate .claude-plugin/plugin.json`; `claude plugin test .`; `git grep -n -E "/hadouken:(agentes|janela)" -- README.md README.en.md wiki` → nenhuma linha fora de nota de migração (colar a saída).

**e2e F7 (subagente):** `/hadouken:saude` na sessão do harness → `0.7.0`; barra `… │ hadouken 0.7.0`; README cita `/hadouken:config`.

**Commit local:** `docs: 0.7.0, README e wiki com o /hadouken:config`.

---

## Fatia 8 — Registro do que afrouxou e kit no CI

Base: `1a7bc4e` (frente completa, achados da auditoria do diff e as duas rodadas de mutação). Spec §3.5, §4.1, §4.2, §4.4, §4.5, casos E1–E8.

### Tarefa 8.1: `src/config/afrouxada.js` e o tipo de evento

**Files:**
- Create: `src/config/afrouxada.js`, `test/config-afrouxada.test.js`
- Modify: `src/guarda/registros.js` (`TIPOS_EVENTO`)

- [ ] **Passo 1:** testes que falham: `registrarAfrouxada` grava o evento `config-afrouxada` com o detalhe `<superficie>:<alvo>` e o item no aviso pendente; 11 registros → `itens` com os 10 mais novos e `total` 11; `avisoAfrouxadas` monta a linha da R-E3 (até 5 itens, "e mais N", `dd/mm HH:MM` no fuso local) e apaga o arquivo; segunda chamada → `null`; aviso ilegível, acima de 4 KiB, link simbólico ou fora do formato → `null` e apagado (E3); pasta sem permissão de escrita → nada lança (E5).
- [ ] **Passo 2:** implementação mínima, seguindo `src/saude/reparo.js:76-103` (leitura com `lstat`, `gravarJsonAtomico`).

### Tarefa 8.2: registro nas gravações que afrouxam

**Files:**
- Modify: `src/config/comando.js`, `src/painel-cli.js`; `test/config-comando.test.js`, `test/painel-cli.test.js`

- [ ] **Passo 1:** testes que falham: forma digitada em `terminal` afrouxando `guarda.teto5h`, `agentes busca opus`, `janela seg-sex 9-21` e `padrao` geral → um evento cada, com o alvo da R-E2; apertar, sem efeito, `mudou`, `invalido` e recusa em `mobile` → nenhum (E1, E2); CLI do painel `gravar`, `padrao`, `desfazer` (de um aperto), `agente`, `janela` e `aprendizado` afrouxando em `terminal` → evento; o mesmo CLI com `superficie: 'terminal'` chamado como o shell chamaria → evento (§4.5).
- [ ] **Passo 2:** `afrouxa` calculado em toda superfície; `registrarAfrouxada` só depois de gravação com sucesso que afrouxou.

### Tarefa 8.3: aviso no SessionStart, segurança e CI

**Files:**
- Modify: `src/hooks/session-start.js`, `SECURITY.md` (R1, S14), `.github/workflows/ci.yml`; teste do SessionStart que já existe

- [ ] **Passo 1:** teste que falha: SessionStart com aviso pendente → `systemMessage` com a linha da R-E3 e o arquivo apagado; `additionalContext` sem a linha; sem aviso → saída igual à de hoje.
- [ ] **Passo 2:** `avisoAfrouxadas` no `aoUsuario`; `SECURITY.md` R1 e S14 com o registro da §3.5 e o que fica sem rastro (E8); job `kit` (spec §4.2).
- [ ] **Passo 3:** `node --test` completo; `claude plugin validate .claude-plugin/plugin.json`; `claude plugin test .`.

**Revisão:** `hadouken:auditor` (segurança) no diff da fatia.

**e2e F8 (subagente):** spec §10-8 na sessão do harness; o job `kit` só se prova no push do PR.

**Commit local:** `feat: registro do que afrouxou a config e kit no CI (Fatia 8 da v0.7.0)`.

---

## 5. Ações humanas por fatia

| Fatia | Subagente faz sozinho | Precisa do Fernando |
|---|---|---|
| 1 | testes; sessão screen; barra com o id; `ls` do transcript; caixas pela função da aba | — |
| 2 | tudo (screen, `-p`, CronCreate pela sessão) | — |
| 3 | tudo; conflito pela trava e pelo RF1 | — (A1 decidido em 18/12/2026) |
| 4 | testes do kit; medida A3 com `npx` e `-p`; painel no screen | decisão A3 se a medida falhar; A4 (CI) |
| 5 | testes; painel no screen; lado VS Code pela função | ok para baixar o coletor do aprendizado no e2e (passo 7) |
| 6 | kit; §9.1-2 com a cópia do intruso; `aprender status`; `/hadouken:liberar`, `/hadouken:limites` e `/hadouken:aprender` com `bridge` pelo kit | — |
| 7 | versão, docs, `/hadouken:saude` | revisão do README no PR |
| 8 | testes; sessões do harness; aprendizado com o coletor (decisão 23) | ok de push e PR (o job `kit` só roda no GitHub) |

O Fernando usa só o terminal (sem Desktop, sem extensão Claude Code do VS Code, sem Controle Remoto; decisão de 17/12/2026). Não há ação humana de VS Code, de Controle Remoto nem `/hadouken:liberar` digitado por ele: o kit de teste (`claude plugin test`) é a evidência do portão. Portões do Fernando: decidir se a medida da Fatia 4 falhar (A3); `claude plugin test` no CI (A4, Fatia 4); ok para baixar o coletor do aprendizado no e2e (Fatia 5).

## 6. e2e final passo a passo (spec §10)

1. **Baseline:** §0 deste plano (2543 testes, 1 falha de tempo); `hardcopy` da barra e saída de `/hadouken:limites` na sessão do harness com o worktree em `e5c4ee2`, antes da Fatia 1.
2. **Cada fatia:** `node --test` verde (critério da §0); da Fatia 4 em diante `claude plugin validate .claude-plugin/plugin.json` e `claude plugin test .`; `git diff --stat` da fatia.
3. **Barra (F1):** e2e F1.
4. **Config digitado (F2):** e2e F2.
5. **Agentes e janela (F3):** e2e F3.
6. **Painel (F4–F5):** Tarefa 4.2; e2e F4 e F5.
7. **Portão (F6):** e2e F6.
8. **Registro (F8):** e2e F8.
9. **Mutação:** skill `hadouken-kit:mutacao` só nas linhas alteradas do branch contra `0f60e6d`; sobreviventes tratados com teste ou justificados um a um.
10. **Auditoria:** `hadouken:auditor` no diff final contra `0f60e6d`, uma rodada.
11. **Resíduo zero:** seção 7.

## 7. Resíduo zero (spec §10-11)

1. `screen -ls` → encerrar `ZZE2E-v070`, `ZZE2E-v070b`.
2. `cp /Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-config.json /Users/fernando.garioli/.claude/hadouken/config.json`; `shasum -a 256` igual ao da cópia de §4-1; leitura do `config.json` restaurado.
3. Apagar (prefixo `ZZE2E-`, criados por esta frente): `/Users/fernando.garioli/.claude/jobs/7b901deb/tmp/ZZE2E-*` (inclui `ZZE2E-v070`, `ZZE2E-real-*`, `ZZE2E-intruso`, `ZZE2E-config.json` por último), `/tmp/ZZE2E-baseline-v070.txt`, `/tmp/ZZE2E-ciclo/`.
4. Apagar `~/.claude/dev-mods/7b901deb-…/hadouken-proto` e `proto-intruso` (spec §10-11; ok do Fernando, porque são da sessão de protótipo).
5. Levar ao ok do Fernando o que não tem prefixo em `~/.claude/jobs/7b901deb/tmp/`: `npmcache` (2,7 GB), `cfg-old`, `cfg-new`, `old-copy`, `old-ctrl`, `home`, `msg-spec.txt`, `proto-*.txt`, `validate*.txt`, `test*.txt`, `changelog.md`.
6. Transcripts das sessões do harness em `~/.claude/projects/<pasta do cwd ZZE2E>/`: listar e levar ao ok (não têm prefixo no nome do arquivo).
7. Worktrees `/Users/fernando.garioli/.claude/jobs/7b901deb/tmp/wt-v070-f1`…`wt-v070-f4` removidos depois da integração; `git worktree list` colado.
8. Conferência independente: `ls` de cada pasta acima, `screen -ls`, `git status` limpo.

## 8. Testes de regressão que mudam (spec §7), por fatia

| Fatia | Teste | Mudança |
|---|---|---|
| 1 | `test/formato.test.js`, `test/statusline.test.js`, `test/config-ler.test.js` | casos novos de `partes`/`sessao`/`partesBarra`; as 29 + 2 asserções existentes de `formatarBarra` não mudam (sem `partes`, linha da 0.6.0) |
| 2 | `test/limites.test.js:73-75` | booleano → `{ acao: 'usar-config' }`; hook com booleano → `USAR_CONFIG`; `padrao` → `PADRAO_LIMITES` |
| 2 | `test/protecoes.test.js:94` | `lerPedidoLimites('protecoes.arquivos desliga')` → `usar-config`; o `gravar` vai para `lerPedidoConfig` |
| 2 | `test/renome.test.js:43-45` | + `hadouken:config` |
| 2 | `test/hooks-entrada-hostil.test.js:38-43` | + `config.js` (18) |
| 2 | `test/guarda-ameacas.test.js:84-89` | contagem de handlers de hook `50 → 51` (a spec chama de "contagem de skills") |
| 2 | `test/guarda-hooks.test.js`, `test/guarda-caminho.test.js:98-158` | vigia e `pedeLiberacao` com `hadouken:config`; `/config` solto passa |
| 3 | `test/agentes-comando.test.js`, `test/janela-comando.test.js` | migram para `src/hooks/config.js` com prefixo |
| 3 | `test/renome.test.js:43-45` | − `hadouken:agentes`, `hadouken:janela` |
| 3 | `test/hooks-entrada-hostil.test.js:38-43` | − `agentes.js`, `janela.js` (16) |
| 3 | `test/guarda-ameacas.test.js:89` | `51 → 49` |
| 3 | `test/roteamento-skill.test.js:36-37` | `/hadouken:config agentes` |
| 3 | `test/guarda-hooks.test.js:793-794` | texto da agenda cita `/hadouken:config` |
| 3 | `test/config-gravar.test.js` | sem mudança (prova que a trava movida segue igual) |
| 6 | `test/config-ler.test.js`, `test/config-gravar.test.js` | `frouxo` `'ligar'`/`'desligar'` em `perguntar`/`negarN1`/`negarN2` |
| 7 | `test/kit-manifestos.test.js:137-139` | `0.6.0 → 0.7.0` |

`test/kit-regua-comando.test.js:358` usa `command_name: 'hadouken:janela'` como comando alheio ao kit e não muda.
