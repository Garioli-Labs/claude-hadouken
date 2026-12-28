# Code quality

[Português](Qualidade-do-codigo)

Since v0.9.0, hadouken helps Claude write better code and shows you why it did things one way and not another. There are three parts, on by default, and each can be turned off. The practices and the ratchet can also be turned off for one project only. The notices follow your [language](Status-bar#language); the text only Claude reads and the PR check on GitHub are in Portuguese.

## Inherited practices

Every conversation starts with a short index of engineering practices: scope, tests, repetition, design, failure, security and reporting. Agents that change or review code get an even shorter version. You do not need to call anything.

The index is about 2,000 characters in the conversation and 600 in each agent. Search and research agents do not get it, to save tokens.

**The "Done" line (v0.9.4)** says that, if you gave a source to follow (drawing, spreadsheet, screen), done means matching it, and that each agent gets that comparison. It was measured on a test project: 4 areas that differed from the drawing, a check that only looked at the format, and one agent per area, with Sonnet in charge. Without the line, 1 of the 4 areas was right in all 4 runs. With it, all 4 were right in all 4 runs, at about twice the cost, because the missing work was now done. Opus already got it right without the line. A narrow edit stayed narrow in 6 of 6 runs. It is a single scenario and few runs: it reduces the error, it does not remove it.

The detail lives in the `hadouken:praticas` skill, which Claude opens only when a decision calls for it. It has five topics: tests, code, design, delivery and AI agents. Each practice gives the reason, when not to use it and the source, with page or chapter. When two authors disagree, the catalogue says which one applies in each case.

Your request and your CLAUDE.md outrank the catalogue.

**What it changes, measured in 0.9.2:** in six small JavaScript tasks, three times with the index and three without, Claude started delivering tests where it almost never did (6 of 6 against 1 of 6, in the two tasks on untested code). In the other measures (request met, scope, repeated rule, network failure, hostile text) there was no difference: both sides got it right. Each task cost 19% more. Large tasks, design and cards were not measured.

### The cards

When a practice changes the work, or there is a design decision, Claude closes the delivery with a card: the practice and its source, what was done, how, and why. There are at most two per delivery. If an agent did the work, the card says which one. With [Hadouken Ensina](Hadouken-Ensina-en) open, the explanation goes to the panel instead of a card.

## The ratchet

After a commit, hadouken measures what changed and **tells only you** if the code got worse. It uses its own meter, on your machine, installing nothing and spending no tokens. It measures JavaScript and TypeScript, JSX and TSX included.

| What it measures | Limit |
|---|---|
| Function complexity (possible paths) | 20 |
| Effort to read the function | 20 |
| Function lines | 80 |
| Parameters | 5 |
| Nesting | 4 |
| File lines (except files holding only text or data) | 400 |
| Repeated lines in the project | more than 10 new ones |
| Circular dependency between folders | any new one |
| Test turned off or without a check | any new one |

The numbers are hadouken's choice; no book gives a number to block on. What was already bad raises no notice: only what got worse. The notice names the fix and, if you have a skill that helps (Matt Pocock's, for example), its command.

In a very large project (over 1,500 code files or 8 MB), the session looks for repetition and cycles only among the files that changed.

Nothing is blocked in the session. Hadouken also tells you when a change goes over 1,000 new lines of code, because reviewing it all at once lets mistakes through.

### Blocking in the PR

To have GitHub refuse a PR that makes the code worse, type `/hadouken:catraca-ci`. The command writes three files to the project and does not commit:

| File | What it is for |
|---|---|
| `.catraca/medir.mjs` | The meter, in a single file. People without hadouken can run it too. |
| `.catraca/base.json` | Today's measurement, the limits and the tolerance. |
| `.github/workflows/catraca.yml` | The PR check. It only reads the code and installs no packages. |

Commit them and, to make the check required, select `catraca` in the branch rules on GitHub.

- **What turns it red:** only what this PR made worse. The count covers the whole project, so improving one file offsets making another worse. If the target branch was already worse than the baseline, the PR says so and does not pay for it.
- **Files outside the measurement:** generated or minified code, or code the meter does not understand, does not count. The PR lists the ones left out.
- **Accept a worsening:** `node .catraca/medir.mjs --gravar`. If Claude runs it, Claude Code asks for your click first. The PR lists the accepted worsening for the reviewer.
- **Change the limits:** edit `limiares` and `tolerancia` in `.catraca/base.json`. The PR shows that the limits changed.
- **Update the meter:** type the command again. The baseline and a workflow you edited stay as they are.
- **Remove it:** delete the three files.

## Agents on the newest model

Asking for an agent as `opus` or `sonnet` does not guarantee the newest version: in a conversation on an old version, for example, an agent of the same family follows it ([Anthropic](https://code.claude.com/docs/en/model-config)). Hadouken checks which version each agent ran on. If it was not the newest one it knows, it tells you, with the cause and the fix when it can find them.

It does not block the agent or change the model by itself. `/hadouken:saude` shows the version used in each family, on the `Agentes` line.

## Choosing what applies

| I want to | Type |
|---|---|
| Turn the ratchet off in this project only | `/hadouken:config projeto catraca desliga` |
| Turn the practices off in this project only | `/hadouken:config projeto praticas desliga` |
| Turn the practices off everywhere | `/hadouken:config qualidade.praticas desliga` |
| Have no cards | `/hadouken:config qualidade.cards desliga` |
| One-line cards | `/hadouken:config qualidade.cardsCurtos liga` |
| Turn the ratchet off everywhere | `/hadouken:config qualidade.catraca desliga` |
| Keep an old version on purpose | `/hadouken:config modelos manter opus` |
| Turn the old model notice off | `/hadouken:config qualidade.modelos desliga` |

What applies everywhere is also on the Quality tab of the panel and of the VS Code window. What applies to one project, and `modelos manter`, are typed.

## Sources

- **Books:** Clean Code, The Clean Coder, Clean Architecture and Clean Agile (Robert C. Martin); The Pragmatic Programmer (Hunt and Thomas); Refactoring and Patterns of Enterprise Application Architecture (Martin Fowler); Domain-Driven Design (Eric Evans); Working Effectively with Legacy Code (Michael Feathers); Fundamentals of Software Architecture (Richards and Ford); Software Engineering at Google; Mauricio Aniche's books; and Desbravando SOLID (Alexandre Aquiles).
- **Public material by the authors:** Kent Beck, Vaughn Vernon, John Ousterhout, Birgitta Böckeler, Matt Pocock, Fabio Akita, Simon Willison, Andrej Karpathy, Chip Huyen, Lilian Weng, Hamel Husain, Shreya Shankar, Mitchell Hashimoto, Dave Farley, Michael Nygard, and the DORA reports.
- **Documentation:** Anthropic, OpenAI and OWASP.

The catalogue is a synthesis in our own words. No book ships with the plugin.
