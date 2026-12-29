# Status bar

[Português](Barra-de-status)

## The status bar, segment by segment

The bar shows only what belongs to **this session**, in two lines: the top one says **where you are**, the bottom one **how the session is doing**. The pieces are separated by `│`:

```text
Model: Opus 5.5 · Effort: high │ Project: loja
Context ▰▰▰▰▰▱▱▱ · 126k to auto-compact │ Cache 92%
```

On a system in Portuguese, the texts come in Portuguese (see [Language](#language)):

```text
Modelo: Opus 5.5 · Esforço: alto │ Projeto: loja
Contexto ▰▰▰▰▰▱▱▱ · 126k até auto-compactar │ Cache 92%
```

| # | Segment | What it means | Where the number comes from | Colour | What to do |
|---|---|---|---|---|---|
| 0 | `Project: loja` | The **project**: the name of the folder the session was opened in. If it was opened in your user folder, the session's name shows instead (the one from `/rename`, or the automatic title). | Claude Code sends it to the bar. | No colour. | With several windows open, check this is the right one. |
| 1 | `Model: Opus 5.5 · Effort: high` | Model and effort level of **this session**. | Claude Code sends it to the bar on every refresh. | No colour. | Check it before a big task: is this the model and effort you wanted? |
| 2 | `Context ▰▰▰▰▰▱▱▱ · 126k to auto-compact` | Countdown: **126 thousand** tokens left before the automatic summary (auto-compact). | Worked out by hadouken from the percentage and the tokens Claude Code sends. | Green with more than 30 % left, yellow from 30 % to 16 %, red at 15 % or less. | Yellow or red and about to change topic? A new session (or `/compact`) starts lighter. |
| 3 | `Cache 92%` | **92 %** of what was sent in this session came from the cache, which costs much less. When it is about to expire, the bar also says in how many minutes. | Claude Code sends it to the bar. | Green; yellow when time is short or it has expired. | Staying on topic? Reply before it expires. Expired and the topic changed? Open a new session. |

The account limits (5 hours, week and Fable) are not on the bar: they are the same in every session and show up once, in the [VS Code panel](VS-Code-panel-and-window#the-vs-code-panel). On every refresh the bar still saves the 5-hour and 7-day reading that Claude Code sends along: the panel, the usage notices and the report all come from it.

### The little bars

The room left in the context also comes as a bar of 8 squares that empties like a battery: `▰` is a free square, `▱` a used one, and each square is worth 12.5 points.

- The maths rounds to the nearest square, with two guards: with 1 % or more left, at least one square stays, and the bar is only completely full at 100 % left.
- The bar is the same number in another shape: the tokens left are written next to it, and the colour comes from the number, never from the bar.
- In a narrow terminal, each line shrinks on its own: the top one drops the labels (`Model:` and `Project:`), then the project name, and the bottom one the little bar. Numbers and notices are never cut.

### 1. Model·effort

- The name is what Claude Code shows for the model (up to 40 characters).
- The effort appears after the `·` only when it is one of the five known levels: `low`, `medium`, `high`, `xhigh` or `max`. With no recognised effort, the bar shows just the model name.
- Model, effort, context and cache always belong to **the session where the bar is shown**. Two open sessions can show different models.

### 2. Context (`Context`)

The context is the conversation, files and tool results the model takes into account at once. `Context 126k` means another 126 thousand tokens fit before Claude Code summarises the conversation by itself (auto-compact). After the summary the number goes up again, but not all the way, because the summary takes room too. With the automatic summary off, and in Claude Code before 2.1.336, the countdown runs to the end of the model's window. Hadouken works it out from the percentage and the tokens Claude Code sends; as the percentage comes rounded, the number wobbles a little at the start of the session and gets more exact near the end. Without the tokens, only the percentage shows, as `63% left` ("63% free") ([documentation](https://code.claude.com/docs/en/statusline)). The fuller it is, the more every response carries; when you change topic, a new session is usually cheaper.

The colour warns when the context is running out (the context and cache bands are visual only: they send no notice):

| Left | Colour |
|---|---|
| more than 30 % | green |
| 30 % to 16 % | yellow |
| 15 % or less | red |

### 3. Cache (`cache`)

On every response, Claude Code sends the whole conversation to the model again. The **prompt cache** keeps the start of that conversation for a while, and later responses reuse it instead of processing everything again. Reading from the cache costs a fraction of the normal input price.

What is expensive is letting the cache expire: the next message writes the whole conversation again. The time it lasts restarts on every response, and the bar only mentions it when it is running out:

| On the bar | What it means | Colour |
|---|---|---|
| `Cache 92%` | 92 % of what was sent in this session came from the cache. | Green from 80 % on |
| `Cache 92% · expires in 8 min` | 10 minutes or less left (the last minute, when it lasts 5 minutes). | Yellow |
| `Cache expired · rewrites 74k` | Expired. The next message writes 74 thousand tokens again. | Yellow |
| `Cache 64%` | The cache was lost at some point in this session and the hit rate is low: only 64 % of what was sent came from it. | Yellow from 50 % to 79 %, red below 50 % |

At the start of a session the hit rate is low with nothing lost, because the cache is still being built: the number shows, but with no warning colour. The bands change in `/hadouken:config`, Status bar tab. The report shows the hit rate per project, model and session; see [1 h and 5 min cache](Usage-report#1-h-and-5-min-cache-what-ttl-means).

### The session id

Six boxes choose what the bar shows: `barra.mostrar.projeto`, `modelo`, `ctx`, `cache`, `sessao` and `versao`, in the panel (Status bar tab) or through `/hadouken:config barra.mostrar.<part> liga|desliga`. Project, model, context and cache come on; the **session** and the hadouken **version** come off. With no key in `config.json`, the default applies. Without the model box, the effort goes too.

When on, the bar gets the whole `session_id`, with no label and no colour, after the guard, health and the routing mark, at the end of the bottom line. With the version on, the bar starts with `≡≡≡◉ HADOUKEN N.N.N` (the blue `≡≡≡◉` is the hadouken energy ball), and the folder name goes if it already has "hadouken" in it, so it does not repeat. The id helps you find the session through `claude -r` or in the project files. With no valid id in what Claude Code sends, the segment disappears. The guard, health and the routing mark have no box: they follow the switches they already have.

![Status bar with the session id and the version on: HADOUKEN 0.9.10; Model: Opus 5.5 · Effort: high; project loja; Context 126k; Cache 92%; the whole session id](https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/docs/imagens/barra-sessao.svg)

### Language

Since v1.0.1, everything hadouken shows on screen comes in Portuguese or English: the bar, [Hadouken Ensina](Hadouken-Ensina-en), the settings, the notices, the reports and the command replies. Command names, the words you type (`liga`, `padrao`) and the PR check on GitHub stay in Portuguese. By default they follow the system: Portuguese if it is in Portuguese, English for anything else. To choose, use the General tab of the panel or of the VS Code window, or type:

| To | Type |
|---|---|
| Always Portuguese | `/hadouken:config geral.idioma pt` |
| Always English | `/hadouken:config geral.idioma en` |
| Follow the system | `/hadouken:config geral.idioma padrao` |

### The bar in other situations

![Six states of the bar: Context 48k in yellow; Context 24k in red; Cache 92% · expires in 8 min, in yellow, about to expire; Cache expired, rewrites 74k, in yellow; Cache 31% in red, after losing the cache; and a session with no data yet, showing just the model and the project](https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/docs/imagens/barra-estados.svg)

The grey comment lines in the image are in Portuguese; in order they say: 30 % to 16 % of the context left (yellow); 15 % or less left, automatic summary close (red); cache about to expire (yellow); cache expired, the next message writes everything again (yellow); low cache hit rate after losing the cache (red); new session before the first response (no data yet).

### When `—` shows up, and when the bar is empty

`Context` and `Cache` only show with reliable data. They disappear when Claude Code has not sent the number yet, as before the first response, or when the value is not in the expected shape. With no model name, `—` takes its place.

**An empty bar is something else.** In a session opened **before** the plugin was installed, the bar command prints nothing, on purpose: the plugin only acts in sessions that started after it. Open a new session. See [Installation](Home-en#installation).

### Rules for the whole bar

- **Only the session.** Model, effort, context and cache belong to each session: two open sessions each show their own. What belongs to the account is in the [VS Code panel](VS-Code-panel-and-window#the-vs-code-panel).
- **Percentages are rounded down.** 89.6 % shows as `89%`, and the colour comes from that same whole number, so the number and the colour never disagree.
- **Warning colours only on `Context` and `Cache`**: green, yellow and red. The version symbol is blue, just decoration. The colour covers the whole segment; the model has no colour. The [`NO_COLOR`](https://no-color.org/) variable (set and non-empty) turns colours off; the little bar stays.
- **Width.** If the line does not fit the terminal, the project goes first, then the little bar with `to auto-compact` (it becomes `Context 126k`). The tokens left, the cache and the notices are never cut.

---
