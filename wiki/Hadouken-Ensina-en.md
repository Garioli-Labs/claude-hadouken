# Hadouken Ensina

[Português](Hadouken-Ensina)

A VS Code panel, next to the code, that explains the reason for each change while Claude works: the practice used, why it fits there, the code before and after, and the book or author it comes from. *Ensina* is Portuguese for "teaches".

![The Hadouken Ensina panel: the name of the practice, the reason in that code, the code before and after, the source and the earlier lessons](https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/docs/imagens/ensina-en.png)

## Opening it

Run the **Hadouken Ensina** command from the command palette (`Ctrl+Shift+P`, or `Cmd+Shift+P` on a Mac), or click **Abrir o Hadouken Ensina** in the [hadouken window](VS-Code-panel-and-window#the-hadouken-window). It never opens by itself or takes the cursor from where you are typing. If it was open when VS Code closed, it comes back open.

Claude learns about the panel on your next request. Lessons start from there.

## What each lesson shows

- **The practice**, by name, and **why it fits that code**, in two sentences at most.
- **Before and after**, taken from the edit Claude made, not from what it said it did.
- **When it does not apply**: every practice has a limit.
- **The source**, with author and page, from the same catalogue as the [best practices](Best-practices).

**Show in code** opens the file with the snippet selected, and the hadouken energy ball marks the line in the editor margin. **I know this one** hides the practice from then on; you can undo right away or bring them all back later.

There are at most three lessons per reply. A change that teaches nothing does not become a lesson.

## What it costs

Closed, nothing. Open, Claude gets a notice of about 3 thousand characters once per conversation (and again after an automatic summary) and writes one short line per lesson, instead of the card at the end of the delivery. The panel itself only reads files on this machine: it calls no model and uses no network.

That line also shows in the conversation, like this:

```text
Ensina: guarda | src/payment.js:15 | The cases worth zero leave first, so the price is in plain sight.
```

## Limits

- Only changes made with Claude's editing tools appear. A file changed by a terminal command gives a lesson, but without before and after.
- Claude decides what to teach: it can miss a practice.
- It covers conversations opened in a folder of this VS Code. Agent SDK conversations, with nobody watching, are left out.
- **Show in code** does not open files in a network folder (`\\server\folder`), for safety. The lesson still appears.
- With an [account for this window](VS-Code-panel-and-window#this-windows-account), the panel shows that account's conversations.
- The language follows the [bar](Status-bar#language); the reason comes in the language Claude is writing in. The source line stays in Portuguese, because the page numbers are those of the editions that were read.
