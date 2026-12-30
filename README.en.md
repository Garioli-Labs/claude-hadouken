<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/logo-escuro.svg"><img src="assets/logo-claro.svg" alt="Hadouken" width="420"></picture></p>

<h1 align="center">Hadouken</h1>

<p align="center"><b>Claude Code at the right pace: your usage on your screen, the decision in your hands, and no quota burned for nothing.</b></p>

<p align="center">
  <a href="https://github.com/Garioli-Labs/claude-hadouken/releases/latest"><img alt="Version" src="https://img.shields.io/github/v/release/Garioli-Labs/claude-hadouken?label=version&color=e8590c"></a>
  <a href="https://github.com/Garioli-Labs/claude-hadouken/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Garioli-Labs/claude-hadouken/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/github/license/Garioli-Labs/claude-hadouken"></a>
  <br>
  <b>English</b> · <a href="README.md">Português</a>
</p>

> [!IMPORTANT]
> **After updating, close open sessions with `/exit` and come back with `claude -c`.** Since v0.5.7 Hadouken keeps the plugin, the VS Code extension and the shortcuts on the same version on any PC; `/hadouken:saude` shows anything out of step (the `Instal.` line). In 0.6.0 agents were renamed and the kit's dependencies changed: see the [breaking changes](https://github.com/Garioli-Labs/claude-hadouken/wiki/Home-en#breaking-changes-in-060). In 0.7.0, `/hadouken:agentes` and `/hadouken:janela` became `/hadouken:config agentes …` and `/hadouken:config janela …` ([notes](https://github.com/Garioli-Labs/claude-hadouken/wiki/Home-en#breaking-changes-in-070)). In 0.8.0, quota warns and no longer interrupts ([notes](https://github.com/Garioli-Labs/claude-hadouken/wiki/Home-en#breaking-changes-in-080)).

## Features

| | |
|---|---|
| 📊 **Limits on screen** | 5-hour session, week and Fable week in a VS Code status bar item, with the animated logo, spending no tokens. |
| 🧠 **Context and cache** | How much context each session uses and how much came from cache, in the Claude Code status line. |
| 🛡️ **Usage guard** | Warns you when the pace will run out the window. Quota never interrupts the work; with `guarda.interromper` on, it holds expensive dispatches until you release them (`/hadouken:liberar`, including `noite`). |
| 🧭 **Routing** | Suggests model, effort and when to launch an agent, so Fable or high effort is not burned for nothing; ten ready-made agents, and `/hadouken:config agentes` changes each one's model, effort and whether it is on. [Details](https://github.com/Garioli-Labs/claude-hadouken/wiki/Commands#agents-claude-uses) |
| 🕘 **Work window** | `/hadouken:config janela seg-sex 9-21`: the week's pace and forecast count only your hours, not the 168. [Details](https://github.com/Garioli-Labs/claude-hadouken/wiki/Usage-guard#the-work-window) |
| ⚙️ **Central configuration** | `/hadouken:config`: with no argument, opens the panel in the terminal (Claude Code 2.1.333 or newer; below that, the table as text). Typed: `/hadouken:config <item> <value>`, `<item> padrao`, `padrao`, `agentes …`, `janela …`; it only counts when you type it. `/hadouken:limites` is numeric items only; `/hadouken:agentes` and `/hadouken:janela` are gone (use `/hadouken:config agentes\|janela`). The bar has six `barra.mostrar.*` boxes; the session id and version ones are off by default ([image](docs/imagens/barra-sessao.svg)). Loosening only counts typed by you or in the panel, in the terminal, Desktop or VS Code; through Remote Control (phone), the typed form can only tighten, from Claude Code 2.1.333 (below that the hook cannot tell the origin and treats it as terminal). Limitation: on Desktop and VS Code the origin was not measured; if it comes as `unclassified`, it can only tighten. [Details](https://github.com/Garioli-Labs/claude-hadouken/wiki/Commands#the-panel-and-the-typed-form) |
| 🎓 **Code quality** | Claude and its agents start with the practices of well-known authors (Martin, Fowler, Beck, Evans and others), and a card explains the one that changed the work. [Hadouken Ensina](https://github.com/Garioli-Labs/claude-hadouken/wiki/Hadouken-Ensina-en), a VS Code panel, explains each change next to the code, with the book or author it comes from. After a commit, the ratchet tells you if the JS or TS code got worse; `/hadouken:catraca-ci` blocks it in the PR. And hadouken tells you when an agent does not run on the newest model. [Details](https://github.com/Garioli-Labs/claude-hadouken/wiki/Code-quality) |
| 📈 **Report** | `/hadouken:consumo`: tokens per project and per model·effort, account plan (Pro, Max, Ultra) and GitHub Actions minutes. |
| 🖥️ **PC health** | `/hadouken:saude`: RAM, temperatures, battery, disk, idle sessions, light mode and the install check. |
| ⚙️ **VS Code, Orca and Zed** | Every setting one click away on the status bar: caps, bands, alerts, routing and protections. [Orca](https://github.com/Garioli-Labs/claude-hadouken/wiki/Orca-en) also gets the usage in its bar and Hadouken Ensina; [Zed](https://github.com/Garioli-Labs/claude-hadouken/wiki/Zed-en) has it all in a terminal tab, with the lessons next to the code. |
| 🧰 **Kit and REA** | `hadouken-kit`, Garioli's skills (yu-ux-web-expert, mutation testing) with a map of which to use; third-party ones are suggested, and the duplicate copy the kit installed is turned off ([dedup](https://github.com/Garioli-Labs/claude-hadouken/wiki/Kit-en#dependencies-and-duplicate-copies)); `hadouken-rea`, reverse engineering (off by default). Claude uses the kit ones on its own when the situation calls for them. [Details](https://github.com/Garioli-Labs/claude-hadouken/wiki/Kit-en#audit-and-mutation) |

## Install

In a terminal, outside Claude Code:

```bash
curl -fsSL https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/install.sh | bash
```

On Windows, in PowerShell:

```powershell
irm https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/install.ps1 | iex
```

Requirements: **Node 20** or newer and **Claude Code 2.1.251** or newer, on Windows, Linux or macOS. The installer checks both and installs the plugin, the status line and the VS Code item. Details in the [wiki](https://github.com/Garioli-Labs/claude-hadouken/wiki/Home-en#one-command). Already inside Claude Code (2.1.275 or newer): `/plugin install hadouken --marketplace Garioli-Labs/claude-hadouken`.

## Update

VS Code announces a new version with an **Update** button. Without VS Code, run the same install command.

## Documentation

[Code quality](https://github.com/Garioli-Labs/claude-hadouken/wiki/Code-quality) · [Best practices](https://github.com/Garioli-Labs/claude-hadouken/wiki/Best-practices) · [Status bar](https://github.com/Garioli-Labs/claude-hadouken/wiki/Status-bar) · [VS Code panel and window](https://github.com/Garioli-Labs/claude-hadouken/wiki/VS-Code-panel-and-window) · [Warnings and alerts](https://github.com/Garioli-Labs/claude-hadouken/wiki/Warnings-and-alerts) · [Usage guard](https://github.com/Garioli-Labs/claude-hadouken/wiki/Usage-guard) · [Limits](https://github.com/Garioli-Labs/claude-hadouken/wiki/Limits) · [Commands](https://github.com/Garioli-Labs/claude-hadouken/wiki/Commands) · [Usage report](https://github.com/Garioli-Labs/claude-hadouken/wiki/Usage-report) · [Learning](https://github.com/Garioli-Labs/claude-hadouken/wiki/Learning) · [PC health](https://github.com/Garioli-Labs/claude-hadouken/wiki/PC-health) · [Kit](https://github.com/Garioli-Labs/claude-hadouken/wiki/Kit-en) · [REA](https://github.com/Garioli-Labs/claude-hadouken/wiki/REA-en) · [Troubleshooting](https://github.com/Garioli-Labs/claude-hadouken/wiki/Troubleshooting) · [Releases](https://github.com/Garioli-Labs/claude-hadouken/releases) · [Security](SECURITY.md)

## License

[MIT](LICENSE) © 2026 Lucas Garioli.
