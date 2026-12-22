# Best practices with Claude

[Português](Boas-praticas) · [Home](Home-en)

A summary of what Anthropic, its engineers and Fabio Akita recommend, checked against the sources in December 2026. When a source disagrees with Anthropic, Anthropic wins. Recommendations change with the models, so check the official page now and then.

## The request

- **Say what "done" means.** A test, a build or a picture to compare gives Claude a pass or fail signal. Ask for the command and its output as evidence. ([Anthropic](https://code.claude.com/docs/en/best-practices))
- **Give the goal, the reason and the limits**, and leave the steps to Claude unless their order matters. ([Lance Martin, Anthropic](https://claude.dev/blog/unhobbling-agent-harnesses/))
- **Tell it what only you know.** Context does not appear by osmosis, and the first prompt is a starting point, not the final contract. ([Akita, in Portuguese](https://www.akitaonrails.com/2026/04/15/como-falar-com-o-claude-code-efetivamente/))
- **Corrected it twice with no luck?** Run `/clear` and write a new prompt with what you learned. ([Anthropic](https://code.claude.com/docs/en/best-practices))

## The context

- **`/clear` between unrelated tasks; `/compact` with a written focus** when the work goes on. ([Anthropic](https://code.claude.com/docs/en/best-practices))
- **A short CLAUDE.md, under 200 lines**, with only what Claude cannot find by reading the project. `/doctor prompt-audit` points out what can go and changes nothing without your approval. ([Anthropic](https://code.claude.com/docs/en/costs), [Lydia Hallie, Anthropic](https://claude.dev/blog/rethinking-claude-code-best-practices/))
- **A rule for one part of the project** goes in `.claude/rules/`, with `paths:` at the top of the file: it loads only when Claude touches those files. ([Anthropic](https://code.claude.com/docs/en/memory))
- **No orders in capitals.** IMPORTANT and MUST make current models over-apply a rule. Write a normal sentence, with the reason. ([Lydia Hallie](https://claude.dev/blog/rethinking-claude-code-best-practices/))
- **Do not squeeze the limit.** In an Anthropic test with a small visible budget, Claude resolved 41% of the last items; with room to spare, 100%. ([Lance Martin](https://claude.dev/blog/unhobbling-agent-harnesses/))

## The model and the effort

- **Start on Opus at medium effort.** Sonnet for everyday, well-scoped work; Haiku for simple volume; Fable for the hardest. ([Addy Osmani, Anthropic](https://claude.dev/blog/which-claude-model-should-you-build-with/))
- **Weak result?** In this order: give Claude a way to check its own work, raise effort one level, then change model. ([Addy Osmani](https://claude.dev/blog/which-claude-model-should-you-build-with/))
- **Few agents.** Use a subagent for bulky reading where a mistake is easy to spot; edits and decisions stay on the main model. ([Addy Osmani](https://claude.dev/blog/which-claude-model-should-you-build-with/)) Akita measured one strong model ahead of the mixes he tested. ([Akita](https://www.akitaonrails.com/2026/04/25/llm-benchmarks-vale-a-pena-misturar-2-modelos/))

### The advisor

`/advisor` has a second model advise the main one on hard decisions. It is experimental, and nothing can force Claude to consult it. ([documentation](https://code.claude.com/docs/en/advisor))

| Main model | Advisor | What to expect |
|---|---|---|
| Haiku or Sonnet | Opus or Fable | The best fit: the cheaper model does the work, the stronger one advises. |
| Opus | Fable | A small gain. In an Anthropic test with Fable 5.1, 1.7 points more for about 2.1 times the cost. Keep it for high-stakes work. |

Every consultation counts toward your limit, and on some plans Fable bills usage credits. Anthropic notes that none of the four pairings it measured clearly beat the main model alone, so compare on your own work. `/advisor off` turns it off.

## Verification and safety

- **End-to-end tests first.** Small tests can pass while the feature is broken. ([Addy Osmani](https://claude.dev/blog/how-the-claude-code-team-thinks-about-verification/))
- **One check at the end**, with clear criteria, beats reviewing every step. ([Lance Martin](https://claude.dev/blog/unhobbling-agent-harnesses/))
- **The reviewer is not the author.** A new session reviews with fresh eyes. ([Lydia Hallie](https://claude.dev/blog/rethinking-claude-code-best-practices/))
- **Block only what cannot be undone**: discarding unsaved work, publishing, reading secrets. Leave the rest to the model. ([Lydia Hallie](https://claude.dev/blog/rethinking-claude-code-best-practices/))
- **Wrong turn? `/rewind`** restores the code, the conversation or both. It does not undo what only a terminal command changed, and it does not replace git. ([Anthropic](https://code.claude.com/docs/en/checkpointing))
- **Backups are on you.** No tool replaces a backup. ([Akita](https://www.akitaonrails.com/2026/05/24/dicas-e-toolkit-de-ia-do-akita-ai-jail-ai-memory-ai-usagebar/))

## The code

- **Give Claude something it can run** that comes back pass or fail: a test, a build, a screen comparison. ([Anthropic](https://code.claude.com/docs/en/best-practices))
- **Ask it to search before writing.** In a study of one Python project, agent code repeated almost twice as much as human code (0.29 against 0.15). ([arXiv 2601.21276](https://arxiv.org/abs/2601.21276))
- **Check the whole after simplifying.** AI refactoring can trade one problem for another. ([arXiv 2611.32676](https://arxiv.org/abs/2611.32676))
- **Do not fix every review finding.** You end up with extra layers and tests for cases that cannot happen. ([Anthropic](https://code.claude.com/docs/en/best-practices))
- **What must happen every time becomes a hook or a deny rule**, not a sentence in CLAUDE.md. ([Anthropic](https://code.claude.com/docs/en/best-practices))

In hadouken, `implementador` and `revisor` already carry the second and third. The third also holds in CI: a ratchet counts, per file, functions that are too complex, too long, or have too many parameters or too much nesting, plus repeated lines, and fails the PR where any count goes up (`.github/qualidade/medir.mjs`). Since v0.9.0 your project can have its own: see [Code quality](Code-quality).

## Skills

- **Few, and ones you use.** An idle skill is debt. ([Akita](https://www.akitaonrails.com/2026/09/17/falando-um-pouco-sobre-minhas-skills-de-ia/)) In hadouken-kit they are optional.
- **Smaller files** help the agent read and edit without mistakes. ([Akita](https://www.akitaonrails.com/2026/04/20/clean-code-para-agentes-de-ia/))

## The hadouken tips

At session start, hadouken may show **one** tip, to you only. It stays out of Claude's context, costs no tokens and changes nothing by itself. The same tip only returns after 14 days.

| Situation | What the tip suggests |
|---|---|
| Advisor off on Opus, Sonnet or Haiku | The right `/advisor` command for the model, with the cost |
| Project or account CLAUDE.md over 200 lines | `/doctor prompt-audit` |
| Three or more orders in capitals in those files | `/doctor prompt-audit` |
| Effort fixed at `xhigh` or `max` | `/effort` |
| Project with a `.env` Claude can open | The `Read(./.env)` rule in `permissions.deny` |
| TypeScript, Python, Rust or Go project without the types plugin | `/plugin install` for the language's official plugin |
| Project with git and no CLAUDE.md | `/init` |

To turn it off: `/hadouken:config alertas.dicas desliga`, or the "Mostrar dicas de boas práticas" item in the panel.
