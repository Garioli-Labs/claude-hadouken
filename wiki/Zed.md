# Zed

[English](Zed-en)

O hadouken dentro do editor [Zed](https://zed.dev): os limites, a configuração e o [Hadouken Ensina](Hadouken-Ensina) numa aba de terminal, e as lições escritas ao lado do código.

O Zed ainda não deixa uma extensão criar painel próprio, como o do VS Code. Por isso as telas são de texto e se usam pelo teclado.

## Instalar

O [instalador do hadouken](Home#um-comando) oferece o Zed quando o encontra no PC. À mão:

```bash
node ~/.claude/hadouken/bin/cli.mjs zed instalar
```

Entram três coisas no Zed: a extensão das lições, a tarefa **Hadouken** no `tasks.json` e `"code_lens": "on"` no `settings.json`, sem o que as lições não aparecem. O resto desses dois arquivos fica como estava, comentários incluídos, e há uma cópia de cada um em `~/.claude/hadouken/zed/`.

Depois disso o Zed acompanha a versão do hadouken: abrir o Claude Code atualiza o que mudou.

## Abrir

`Ctrl+Shift+P` (`Cmd+Shift+P` no Mac), digite **task spawn**, tecle Enter e escolha **Hadouken**. A aba fecha com `q`.

| Aba | O que tem | Teclas |
|---|---|---|
| Limites | A sessão de 5 horas, a semana, a semana do Fable e a saúde do PC. | `u` lê o uso agora; `l` liga ou desliga o modo leve, quando o PC precisa. |
| Configuração | Todas as configurações do hadouken. | Setas escolhem, Enter muda, `p` volta ao padrão, `z` desfaz a última mudança. |
| Ensina | As lições do projeto aberto. | Enter abre o código na linha, `s` marca "já sei essa", `t` revê essas. |

As setas para os lados, ou Tab, trocam de aba.

## As lições no código

Com a aba **Ensina** aberta, o Claude explica o porquê das mudanças que faz, e cada lição aparece também acima da linha mudada. O clique mostra a explicação inteira, com a fonte. Ao trocar de aba ou fechar, as lições param e somem do código.

## Limites do Zed

- **Dentro do agente do Zed:** o painel não abre em terminal do Claude Code, porque a configuração é sua, não do Claude. Use a tarefa.
- **Contas:** a troca de conta do hadouken é só do VS Code.
- **Projeto em outra máquina:** o Ensina só lê projetos deste PC.

## Tirar

```bash
node ~/.claude/hadouken/bin/cli.mjs zed remover
```

Saem a extensão, a tarefa e o ajuste. Se você mudou um desses trechos, ele fica como está e o comando avisa. O hadouken do Claude Code continua.

## Se não aparecer

- **A lição está na aba, mas não no código:** confira se o `settings.json` do Zed tem `"code_lens": "on"`.
- **Arquivo do Zed com erro:** o instalador não mexe num `settings.json` ou `tasks.json` que não consegue ler. Conserte no Zed e rode de novo.
- **O painel pede uma sessão do Claude Code:** abra uma uma vez e tecle `u`; é ela que prepara os dados que o painel lê.
- **Node não encontrado:** a extensão precisa do Node.js 20 ou mais novo no `PATH`.
