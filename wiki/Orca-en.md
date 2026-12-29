# Orca

[Português](Orca)

hadouken inside [Orca](https://github.com/stablyai/orca), the app that runs several agents side by side: usage in the status bar, the hadouken window and [Hadouken Ensina](Hadouken-Ensina-en) in the right sidebar. They are the same screens as in VS Code.

## Install

The [hadouken installer](Home-en#one-command) offers Orca when it finds it on the PC. By hand, with Orca open:

```bash
node ~/.claude/hadouken/bin/cli.mjs orca instalar
```

The plugin runs its own code, so Orca asks for your approval the first time. The command shows what it accesses and the line that approves it: copy it, check it and run it. hadouken never approves on your behalf.

From then on it follows hadouken's version: when you open Claude Code inside Orca, the plugin updates itself. Orca only asks again if a version needs new access.

## What you see

- **In the status bar:** the 5-hour session, the week and the Fable week. A click refreshes the usage.
- **hadouken panel** (lightning icon): usage, PC health and every setting, as in the [VS Code window](VS-Code-panel-and-window#the-hadouken-window).
- **Hadouken Ensina panel** (book icon): the lessons of the project in focus. **Show in code** opens the file; Orca does not let a plugin choose the line, so the lesson shows it.

In Orca's terminal, the [hadouken status line](Status-bar), the warnings and the protections work as in any terminal.

## Orca's usage meter

Orca has a meter of its own, fed by Claude Code's status line. Claude Code accepts a single status line, so hadouken's passes the reading on to Orca's script, on the same PC, and both work. This only happens inside Orca.

## Differences from VS Code

- **Accounts:** Orca has its own account switcher; hadouken's is not shown there.
- **Project on another machine:** Ensina only reads projects on this PC.
- **Opening the panel:** a plugin cannot open a panel in Orca. Click the icon in the right sidebar.

## Remove

```bash
node ~/.claude/hadouken/bin/cli.mjs orca remover
```

It removes the plugin and its folder. hadouken in Claude Code stays.

## If it does not show up

- **"Orca is closed":** open Orca and run it again.
- **Approval refused:** the files changed since the request. Run `orca instalar` again and use the new line.
- **The panel asks for a Claude Code session:** open one once; it prepares the data the panel reads.
