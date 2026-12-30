# Zed

[Português](Zed)

hadouken inside the [Zed](https://zed.dev) editor: limits, settings and [Hadouken Ensina](Hadouken-Ensina-en) in a terminal tab, and the lessons written next to the code.

Zed does not let an extension create its own panel yet, as VS Code does. That is why the screens are text and work from the keyboard.

## Install

The [hadouken installer](Home-en#one-command) offers Zed when it finds it on the PC. By hand:

```bash
node ~/.claude/hadouken/bin/cli.mjs zed instalar
```

Three things go into Zed: the lessons extension, the **Hadouken** task in `tasks.json`, and `"code_lens": "on"` in `settings.json`, without which the lessons do not show. The rest of those two files stays as it was, comments included, and a copy of each is kept in `~/.claude/hadouken/zed/`.

From then on Zed follows hadouken's version: opening Claude Code updates what changed.

## Open

`Ctrl+Shift+P` (`Cmd+Shift+P` on a Mac), type **task spawn**, press Enter and pick **Hadouken**. `q` closes the tab.

| Tab | What it has | Keys |
|---|---|---|
| Limits | The 5-hour session, the week, the Fable week and PC health. | `u` reads the usage now; `l` turns light mode on or off, when the PC needs it. |
| Settings | Every hadouken setting. | Arrows select, Enter changes, `p` goes back to the default, `z` undoes the last change. |
| Ensina | The lessons of the open project. | Enter opens the code at the line, `s` marks "I know this one", `t` reviews those. |

The left and right arrows, or Tab, switch tabs.

## Lessons in the code

With the **Ensina** tab open, Claude explains the reason for the changes it makes, and each lesson also shows above the changed line. A click shows the full explanation, with its source. Switching tabs or closing stops the lessons and clears them from the code.

## Zed's limits

- **Inside Zed's agent:** the panel does not open in a Claude Code terminal, because the settings are yours, not Claude's. Use the task.
- **Accounts:** hadouken's account switcher is only in VS Code.
- **Project on another machine:** Ensina only reads projects on this PC.

## Remove

```bash
node ~/.claude/hadouken/bin/cli.mjs zed remover
```

It removes the extension, the task and the setting. If you changed one of those entries, it stays as it is and the command says so. hadouken in Claude Code stays.

## If it does not show up

- **The lesson is in the tab but not in the code:** check that Zed's `settings.json` has `"code_lens": "on"`.
- **Zed file with an error:** the installer does not touch a `settings.json` or `tasks.json` it cannot read. Fix it in Zed and run it again.
- **The panel asks for a Claude Code session:** open one once and press `u`; it prepares the data the panel reads.
- **Node not found:** the extension needs Node.js 20 or newer in the `PATH`.
