<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/logo-escuro.svg"><img src="assets/logo-claro.svg" alt="Hadouken" width="420"></picture></p>

<h1 align="center">Hadouken</h1>

<p align="center"><b>O Claude Code no ritmo certo: o consumo na sua tela, a decisão na sua mão e nada de gastar a cota à toa.</b></p>

<p align="center">
  <a href="https://github.com/Garioli-Labs/claude-hadouken/releases/latest"><img alt="Versão" src="https://img.shields.io/github/v/release/Garioli-Labs/claude-hadouken?label=vers%C3%A3o&color=e8590c"></a>
  <a href="https://github.com/Garioli-Labs/claude-hadouken/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Garioli-Labs/claude-hadouken/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="Licença: MIT" src="https://img.shields.io/github/license/Garioli-Labs/claude-hadouken"></a>
  <br>
  <a href="README.en.md">English</a> · <b>Português</b>
</p>

> [!IMPORTANT]
> **Depois de atualizar, feche as sessões abertas com `/exit` e volte com `claude -c`.** Desde a v0.5.7 o Hadouken mantém o plugin, a extensão do VS Code e os atalhos na mesma versão em qualquer PC; o `/hadouken:saude` mostra o que estiver fora (linha `Instal.`). Na 0.6.0 agentes mudaram de nome e o kit mudou de dependências: veja as [notas de quebra](https://github.com/Garioli-Labs/claude-hadouken/wiki/Home#notas-de-quebra-da-060). Na 0.7.0, `/hadouken:agentes` e `/hadouken:janela` viraram `/hadouken:config agentes …` e `/hadouken:config janela …` ([notas](https://github.com/Garioli-Labs/claude-hadouken/wiki/Home#notas-de-quebra-da-070)). Na 0.8.0, a cota avisa e não interrompe mais ([notas](https://github.com/Garioli-Labs/claude-hadouken/wiki/Home#notas-de-quebra-da-080)).

## Recursos

| | |
|---|---|
| 📊 **Limites na tela** | Sessão de 5 horas, semana e semana do Fable num item da barra do VS Code, com a logo animada, sem gastar tokens. |
| 🧠 **Contexto e cache** | Quanto do contexto cada sessão usa e quanto veio do cache, na barra do Claude Code. |
| 🛡️ **Guarda de consumo** | Avisa você quando o ritmo vai esgotar a janela. A cota não interrompe o trabalho; com `guarda.interromper` ligado, segura o despacho caro até você liberar (`/hadouken:liberar`, inclusive `noite`). |
| 🧭 **Roteamento** | Sugere modelo, effort e quando lançar agente, para não queimar Fable ou effort alto à toa; dez agentes prontos, e `/hadouken:config agentes` muda o modelo, o effort e se cada um está ligado. [Detalhes](https://github.com/Garioli-Labs/claude-hadouken/wiki/Comandos#agentes-que-o-claude-usa) |
| 🕘 **Janela de trabalho** | `/hadouken:config janela seg-sex 9-21`: o ritmo e a previsão da semana contam só o seu horário, não as 168 horas. [Detalhes](https://github.com/Garioli-Labs/claude-hadouken/wiki/Guarda-de-consumo#a-janela-de-trabalho) |
| ⚙️ **Configuração central** | `/hadouken:config`: sem argumento, abre o painel no terminal (Claude Code 2.1.333 ou mais novo; abaixo disso, a tabela em texto). Digitado: `/hadouken:config <item> <valor>`, `<item> padrao`, `padrao`, `agentes …`, `janela …`; só vale digitado por você. `/hadouken:limites` ficou só com os itens numéricos; `/hadouken:agentes` e `/hadouken:janela` saíram (use `/hadouken:config agentes\|janela`). A barra tem seis caixas `barra.mostrar.*`; a do id da sessão e a da versão vêm desligadas ([imagem](docs/imagens/barra-sessao.svg)). Afrouxar só digitado por você ou no painel, em terminal, Desktop ou VS Code; pelo Controle Remoto (celular), a forma digitada só aperta, a partir do Claude Code 2.1.333 (abaixo disso o hook não distingue a origem e trata como terminal). Limitação: no Desktop e no VS Code a origem não foi medida; se vier `unclassified`, só aperta. [Detalhes](https://github.com/Garioli-Labs/claude-hadouken/wiki/Comandos#o-painel-e-a-forma-digitada) |
| 🎓 **Qualidade do código** | O Claude e os agentes dele começam com as práticas de grandes autores (Martin, Fowler, Beck, Evans e outros), e um card explica a que mudou o trabalho. O [Hadouken Ensina](https://github.com/Garioli-Labs/claude-hadouken/wiki/Hadouken-Ensina), um painel no VS Code, explica cada mudança ao lado do código, com o livro ou autor de onde ela vem. Depois do commit, a catraca avisa você se o código JS ou TS piorou; `/hadouken:catraca-ci` barra a piora no PR. E o hadouken avisa quando um agente não roda no modelo mais novo. [Detalhes](https://github.com/Garioli-Labs/claude-hadouken/wiki/Qualidade-do-codigo) |
| 📈 **Relatório** | `/hadouken:consumo`: tokens por projeto e por modelo·effort, plano da conta (Pro, Max, Ultra) e minutos do GitHub Actions. |
| 🖥️ **Saúde do PC** | `/hadouken:saude`: RAM, temperaturas, bateria, disco, sessões paradas, modo leve e a instalação conferida. |
| ⚙️ **VS Code, Orca e Zed** | Todas as configurações num clique na barra: tetos, faixas, alertas, roteamento e proteções. No [Orca](https://github.com/Garioli-Labs/claude-hadouken/wiki/Orca), vêm também o uso na barra e o Hadouken Ensina; no [Zed](https://github.com/Garioli-Labs/claude-hadouken/wiki/Zed), tudo numa aba de terminal, com as lições ao lado do código. |
| 🧰 **Kit e REA** | `hadouken-kit`, as skills do Garioli (yu-ux-web-expert, mutação) com o mapa de qual usar; as de terceiros são sugeridas (as do Matt Pocock, instaladas se você aceitar, e o Claude usa as cinco melhores), e a cópia em dobro que o kit instalou é desligada ([dedup](https://github.com/Garioli-Labs/claude-hadouken/wiki/Kit#dependências-e-cópias-em-dobro)); `hadouken-rea`, engenharia reversa (desligado por padrão). O Claude usa as do kit sozinho quando a situação pede. [Detalhes](https://github.com/Garioli-Labs/claude-hadouken/wiki/Kit#auditoria-e-mutação) |

## Instalar

No terminal, fora do Claude Code:

```bash
curl -fsSL https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/install.sh | bash
```

No Windows, no PowerShell:

```powershell
irm https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/install.ps1 | iex
```

Requisitos: **Node 20** ou mais novo e **Claude Code 2.1.251** ou mais novo, em Windows, Linux ou macOS. O instalador confere os dois e instala o plugin, a barra e o item do VS Code. Detalhes na [wiki](https://github.com/Garioli-Labs/claude-hadouken/wiki/Home#um-comando). Já dentro do Claude Code (2.1.275 ou mais novo): `/plugin install hadouken --marketplace Garioli-Labs/claude-hadouken`.

## Atualizar

O VS Code avisa a versão nova com o botão **Atualizar**. Sem o VS Code, rode o mesmo comando de instalação.

## Documentação

[Qualidade do código](https://github.com/Garioli-Labs/claude-hadouken/wiki/Qualidade-do-codigo) · [Boas práticas](https://github.com/Garioli-Labs/claude-hadouken/wiki/Boas-praticas) · [Barra de status](https://github.com/Garioli-Labs/claude-hadouken/wiki/Barra-de-status) · [Painel e janela do VS Code](https://github.com/Garioli-Labs/claude-hadouken/wiki/Painel-e-janela-do-VS-Code) · [Avisos e alertas](https://github.com/Garioli-Labs/claude-hadouken/wiki/Avisos-e-alertas) · [Guarda de consumo](https://github.com/Garioli-Labs/claude-hadouken/wiki/Guarda-de-consumo) · [Limites](https://github.com/Garioli-Labs/claude-hadouken/wiki/Limites) · [Comandos](https://github.com/Garioli-Labs/claude-hadouken/wiki/Comandos) · [Relatório de consumo](https://github.com/Garioli-Labs/claude-hadouken/wiki/Relatorio-de-consumo) · [Aprendizado](https://github.com/Garioli-Labs/claude-hadouken/wiki/Aprendizado) · [Saúde do PC](https://github.com/Garioli-Labs/claude-hadouken/wiki/Saude-do-PC) · [Kit](https://github.com/Garioli-Labs/claude-hadouken/wiki/Kit) · [REA](https://github.com/Garioli-Labs/claude-hadouken/wiki/REA) · [Problemas comuns](https://github.com/Garioli-Labs/claude-hadouken/wiki/Problemas-comuns) · [Versões](https://github.com/Garioli-Labs/claude-hadouken/releases) · [Segurança](SECURITY.md)

## Licença

[MIT](LICENSE) © 2026 Lucas Garioli.
