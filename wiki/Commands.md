# Commands

[Português](Comandos)

## Commands you type

All of them answer through a hook, before the model: they spend no tokens. The ones that change something accept only the typed command; Claude, a `claude -p` session or a scheduled task cannot use them.

| Command | What it does | Details |
|---|---|---|
| `/hadouken:consumo` | Usage report: 5-hour and 7-day limits with pace, tokens per project and per model·effort, cache and GitHub Actions. Claude also calls it when you ask. | [Usage report](Usage-report) |
| `/hadouken:liberar [Nh \| janela \| noite] [fable] [caro]` | Releases the guard for a while (`noite`: until 7 a.m.); `off` and `on` turn the guard off and back on. | [How to release](Usage-guard#how-to-release) |
| `/hadouken:config [<item> <value> \| <item> padrao \| padrao \| agentes … \| janela … \| projeto … \| modelos …]` | The central entry for configuration. With no argument, it opens the panel in the terminal (Claude Code 2.1.333 or newer; below that, the table of every item as text). Typed: `<item> <value>` (`liga`/`desliga` or an integer), `<item> padrao`, `padrao`; `agentes <agent> <model> [effort] \| off \| on \| padrao` and `janela seg-sex 9-21 \| off`, with the usual grammar; `projeto [praticas\|catraca] [liga\|desliga]` applies to the open project only; `modelos [manter\|avisar <family>]` silences or restores the old version notice. `aprendizado.ligado` stays on `/hadouken:aprender`. The six `barra.mostrar.*` boxes choose what the bar shows, session id included. | [Panel and typed form](#the-panel-and-the-typed-form) |
| `/hadouken:catraca-ci` | Adds to the project the check that blocks JS and TS code that got worse in a PR. Writes three files and does not commit. | [Blocking in the PR](Code-quality#blocking-in-the-pr) |
| `/hadouken:limites [item value \| item padrao \| padrao]` | Numeric items only (ceilings, bands, time limits) of the guard, the status bar, the alerts, the protections and PC health; on-off switches go to `/hadouken:config`. | [The /hadouken:limites command](Limits#the-hadoukenlimites-command) |
| `/hadouken:saude [leve \| normal]` | PC health and hadouken's own health: RAM, temperatures, battery, disk, hooks, repairs, compatibility, conflicts, data and savings; `leve` and `normal` turn light mode on (4 h) and off. | [PC health](PC-health#the-hadoukensaude-command) |
| `/hadouken:aprender [status \| ligar \| desligar \| desfazer \| aprovar \| recusar]` | Local learning. | [Learning](Learning#commands) |
| `/hadouken:instalar` | Adds the status bar to `settings.json`, showing the change and asking for confirmation. | [Home](Home-en#what-hadoukeninstalar-changes-and-how-to-undo-it) |

## The panel and the typed form

- **Panel.** `/hadouken:config` with no argument opens the panel in the terminal, on Claude Code 2.1.333 or newer (below that, the table as text). Tabs: Quota, Status bar, Alerts, Quality, Models, Protection and Health. The cursor starts in the search box: typing filters the settings of every tab. ↑↓ walk the list, ←→ switch tabs, `/` goes back to the search and Esc closes. Enter flips an on-off switch or opens the field of a number, of the work hours or of an agent's model and effort (Tab goes from model to effort), and saves at once; on an approved upgrade it opens the option to remove it, confirmed with another Enter; the row shows "gravado" or the reason for the refusal, and whatever differs from the default is in blue. The footer names the setting in focus (the same name the typed form takes), its range and default, and holds "Desfazer última" (undo last) and "Voltar tudo ao padrão" (reset all).
- **Typed form.** `/hadouken:config <item> <value>`, `<item> padrao` and `padrao` work for any item, except `aprendizado.ligado`. `/hadouken:limites` takes numeric items only.
- **The bar.** The boxes `barra.mostrar.projeto`, `modelo`, `ctx`, `cache`, `sessao` and `versao` choose what shows. The session and version ones are off by default: with the session one on, the bar shows the whole `session_id`, with no label, at the end (see the [Status bar](Status-bar#the-session-id)). None of the six loosens the guard.
- **Loosening.** Turning a protection off, raising a ceiling, widening what an agent approves and removing or changing the window only count when you type them or use the panel, in the terminal, Desktop or VS Code. Through Remote Control (phone), the typed form can only tighten, from Claude Code 2.1.333 (the panel module reads the origin); below that version the hook cannot tell the origin and treats the command as typed in the terminal. Tightening works anywhere.
- **Limitation.** The origin of a typed command in Desktop and VS Code was not measured. If those clients stamp `unclassified`, the typed form there can only tighten; to loosen, use the panel in the terminal.

## In VS Code

| Command | What it does |
|---|---|
| `Claude Hadouken: abrir a janela` | Opens the [hadouken window](VS-Code-panel-and-window#the-hadouken-window), with every setting. Clicking the logo in the status bar does the same. |
| `Claude Hadouken: atualizar uso agora` | Reads `/usage` right away. Clicking the usage item does the same. |

## In Orca

In the terminal, outside Claude Code. Details in [Orca](Orca-en).

| Command | What it does |
|---|---|
| `node ~/.claude/hadouken/bin/cli.mjs orca instalar` | Installs or updates hadouken in Orca. |
| `node ~/.claude/hadouken/bin/cli.mjs orca remover` | Removes hadouken from Orca. |

## In Zed

In the terminal, outside Claude Code. Details in [Zed](Zed-en).

| Command | What it does |
|---|---|
| `node ~/.claude/hadouken/bin/cli.mjs zed instalar` | Installs or updates hadouken in Zed. |
| `node ~/.claude/hadouken/bin/cli.mjs zed remover` | Removes hadouken from Zed. |
| `node ~/.claude/hadouken/bin/cli.mjs zed painel` | Opens the panel in this terminal. It is what Zed's **Hadouken** task runs. |

## Agents Claude uses

hadouken ships ten ready-made agents, each with the cheapest model and effort that can do the job. The `roteamento` skill tells Claude which one to pick, and [routing](Usage-guard#model-and-effort-routing) checks the dispatch. The model and effort in the table are the default from each agent's file; `/hadouken:config agentes` changes them.

| Agent | Model · effort | For |
|---|---|---|
| `hadouken:busca` | Haiku · low | Finding files and symbols, reading and summarising excerpts; read-only. |
| `hadouken:varredor` | Haiku · medium | Sweeping the repository, inventories and a number from a primary source (read-only query, API); it does not edit. |
| `hadouken:pesquisa` | Sonnet · low | Checking docs, an API or a version on the web, with the source. |
| `hadouken:mecanico` | Haiku · low | Mechanical edits with exact instructions. |
| `hadouken:implementador-mecanico` | Sonnet · medium | A mechanical slice proved by a test, with no business or architecture decision. |
| `hadouken:implementador` | Sonnet · high | One slice with a closed spec and plan, test first. |
| `hadouken:revisor` | Sonnet · high | Reviewing a slice against the spec, the plan and the conventions; read-only, returns the defect with `arquivo:linha`. |
| `hadouken:auditor` | Fable · high | Adversarial audit against the live code; read-only. |
| `hadouken:e2e` | Sonnet · high | The e2e where the user sees it, and operation tasks; it only creates artifacts with the project's test prefix and deletes them at the end. |
| `hadouken:redator` | Sonnet · medium | Text for third parties, returned without publishing. |

### Changing the palette

The `agentes` key of `config.json` holds your choice, per agent (without the `hadouken:` prefix): `{"revisor": {"model": "opus", "effort": "high"}, "auditor": {"ativo": false}}`. Model: `haiku`, `sonnet`, `opus` or `fable`; effort: `low`, `medium`, `high`, `xhigh` or `max`; `ativo`: `true` or `false`. An unknown agent, a value outside the list or the wrong type: the field is ignored and the session start warns. Only you write it, through `/hadouken:config agentes`, the panel or by hand.

- **Typed only.** `/hadouken:config agentes` only counts when you type it in a normal session or use the panel, never in a scheduled prompt: `CronCreate`, `ScheduleWakeup`, `RemoteTrigger` or an MCP scheduler with `hadouken:config` in the text is denied ([Usage guard](Usage-guard#the-work-window)). Switching to a model the guard did not approve before **loosens**: it only counts when you type it or use the panel, in the terminal, Desktop or VS Code. The bare word "agentes" is not watched.
- **Migration.** `/hadouken:agentes` left in 0.7.0; use `/hadouken:config agentes …`, with the same arguments.
- **Who wins.** An explicit parameter on the dispatch beats your config, and your config beats the agent's file. The config applies to `hadouken:<agent>` dispatches. A dispatch Claude launches without `model` or without `effort` gets the ones from the config; `fork` ignores both and gets nothing.
- **Going up is your decision.** What your config or `roteamento.subir` already approves passes [N1 and N2](Usage-guard#model-and-effort-routing): `agentes.busca.model = "opus"` and a `hadouken:busca` dispatch with `model: "opus"` pass; with `model: "fable"`, N1 warns (or denies, with `roteamento.negarN1` on). N1, N2 and A1 to A3 judge the dispatch as Claude wrote it, without what the palette injects.
- **Turned off.** With `ativo: false`, the dispatch is denied and the message names the substitute (`busca` → `varredor`, `varredor` → `busca`, `mecanico` → `implementador-mecanico`, `implementador-mecanico` → `implementador`, `implementador` → `implementador-mecanico`, `revisor` → `auditor`, `auditor` → `revisor`, `e2e` → `implementador`; `pesquisa` and `redator` have none: "do it directly"); if the substitute is also off, "do it directly". It holds even with an explicit `model` on the dispatch, and with the guard off.
- **When it applies.** The palette applies from the next dispatches; the text at session start reflects the config from when the session opened and only changes in the next one.
- **`executor` and `revisor-critico` left in 0.6.0.** A dispatch to them is denied with the substitute (`implementador` and `auditor`); this only reaches a session opened before the update, because after it the type is gone. See the [breaking changes](Home-en#breaking-changes-in-060).
- **A local agent with the same name.** An agent of yours with the same name in `~/.claude/agents` beats the plugin's on the short name (`revisor`); the palette applies to `hadouken:<name>`. Remove the local copies of the palette's names so you do not end up with two.
- **Another plugin on the dispatch.** Another plugin that also returns `updatedInput` on Agent has undocumented behaviour: the result between the two is not guaranteed.
- **Auto mode.** The palette changes the dispatch without approving it: hadouken never answers `allow`, and in auto mode Claude Code can deny the changed dispatch (the classifier reviewed what Claude wrote, not what the palette added). On Claude Code 2.1.322, a `deny` rule of yours for `Agent(...)` on a changed dispatch was enforced by the auto mode classifier; in default mode, by the rule itself (S31 in [SECURITY.md](https://github.com/Garioli-Labs/claude-hadouken/blob/main/SECURITY.md)).

---
