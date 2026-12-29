# Orca

[English](Orca-en)

O hadouken dentro do [Orca](https://github.com/stablyai/orca), o app que roda vários agentes lado a lado: o uso na barra de status, a janela do hadouken e o [Hadouken Ensina](Hadouken-Ensina) na lateral direita. São as mesmas telas do VS Code.

## Instalar

O [instalador do hadouken](Home#um-comando) oferece o Orca quando o encontra no PC. À mão, com o Orca aberto:

```bash
node ~/.claude/hadouken/bin/cli.mjs orca instalar
```

O plugin roda código próprio, então o Orca pede a sua aprovação na primeira vez. O comando mostra o que ele acessa e a linha para aprovar: copie, confira e rode. O hadouken nunca aprova por você.

Depois disso ele acompanha a versão do hadouken: quando você abre o Claude Code dentro do Orca, o plugin se atualiza. O Orca só volta a perguntar se uma versão pedir um acesso novo.

## O que aparece

- **Na barra de status:** a sessão de 5 horas, a semana e a semana do Fable. O clique atualiza o uso.
- **Painel hadouken** (ícone de raio): uso, saúde do PC e todas as configurações, como na [janela do VS Code](Painel-e-janela-do-VS-Code#a-janela-do-hadouken).
- **Painel Hadouken Ensina** (ícone de livro): as lições do projeto em foco. **Ver no código** abre o arquivo; o Orca não deixa um plugin escolher a linha, então ela fica escrita na lição.

No terminal do Orca, a [barra do hadouken](Barra-de-status), os avisos e as proteções funcionam como em qualquer terminal.

## O medidor de uso do Orca

O Orca tem um medidor próprio, alimentado pela barra de status do Claude Code. Como o Claude Code só aceita uma barra, a do hadouken repassa a leitura ao script do Orca, no próprio PC, e os dois funcionam. Isso só acontece dentro do Orca.

## Diferenças do VS Code

- **Contas:** o Orca tem a troca de contas dele; a do hadouken não aparece ali.
- **Projeto em outra máquina:** o Ensina só lê projetos deste PC.
- **Abrir o painel:** um plugin não abre painel no Orca. Clique no ícone na lateral direita.

## Tirar

```bash
node ~/.claude/hadouken/bin/cli.mjs orca remover
```

Sai o plugin e a pasta dele. O hadouken do Claude Code continua.

## Se não aparecer

- **"O Orca está fechado":** abra o Orca e rode de novo.
- **Aprovação recusada:** os arquivos mudaram desde o pedido. Rode `orca instalar` de novo e use a linha nova.
- **O painel pede uma sessão do Claude Code:** abra uma uma vez; é ela que prepara os dados que o painel lê.
