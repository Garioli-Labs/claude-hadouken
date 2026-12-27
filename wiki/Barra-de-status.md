# Barra de status

[English](Status-bar)

## A barra de status, segmento por segmento

A barra mostra só o que é **desta sessão**, numa linha dividida em quatro pedaços separados por `│`:

```text
loja │ Opus 5.5·high │ ctx ▰▰▰▱▱▱▱▱ 37% · 74k │ cache 92%
└┬─┘   └─────┬─────┘   └──────────┬───────────┘   └───┬───┘
 0           1                    2                   3
```

| # | Segmento | O que quer dizer | De onde vem o número | Cor | O que fazer |
|---|---|---|---|---|---|
| 0 | `loja` | O **projeto**: o nome da pasta onde a sessão foi aberta. | O Claude Code manda para a barra. | Sem cor. | Com várias janelas abertas, confira se esta é a certa. |
| 1 | `Opus 5.5·high` | Modelo e nível de effort **desta sessão**. | O Claude Code manda para a barra a cada atualização. | Sem cor. | Confira antes de uma tarefa grande: é o modelo e o effort que você queria? |
| 2 | `ctx ▰▰▰▱▱▱▱▱ 37% · 74k` | **37 %** do espaço até o resumo automático está ocupado: **74 mil** tokens, reenviados a cada resposta. | O Claude Code manda para a barra. | Verde abaixo de 70 %, amarelo de 70 % a 84 %, vermelho de 85 % em diante. | Amarelo ou vermelho e vai mudar de assunto? Uma sessão nova (ou `/compact`) começa mais leve. |
| 3 | `cache 92%` | **92 %** do que foi enviado nesta sessão veio do cache, que custa bem menos. Quando falta pouco para ele vencer, aparece também em quantos minutos. | O Claude Code manda para a barra. | Verde; amarelo quando falta pouco ou já venceu. | Vai continuar o assunto? Responda antes de vencer. Venceu e o assunto mudou? Abra uma sessão nova. |

Os limites da conta (5 horas, semana e Fable) não ficam na barra: são os mesmos em todas as sessões e aparecem uma vez só, no [painel do VS Code](Painel-e-janela-do-VS-Code#o-painel-no-vs-code). A barra continua gravando, a cada atualização, a leitura de 5 horas e 7 dias que o Claude Code manda junto: é dela que saem o painel, os avisos de consumo e o relatório.

### As barrinhas

O percentual do contexto vem também numa barrinha de 8 quadradinhos: `▰` é uma casa cheia, `▱` uma vazia, e cada casa vale 12,5 pontos.

- A conta arredonda para a casa mais perto, com duas travas: uso de 1 % ou mais nunca aparece vazio (fica pelo menos uma casa), e a barrinha só enche de todo com 100 %.
- A barrinha é o mesmo número em outra forma: o percentual continua escrito ao lado, e a cor sai do número, nunca da barrinha.
- Num terminal estreito, a barrinha sai logo depois do nome do projeto.

### 1. Modelo·effort

- O nome é o que o Claude Code mostra para o modelo (até 40 caracteres).
- O effort aparece depois do `·` só quando é um dos cinco níveis conhecidos: `low`, `medium`, `high`, `xhigh` ou `max`. Sem effort reconhecido, a barra mostra só o nome do modelo.
- Modelo, effort, contexto e cache são sempre **da sessão onde a barra aparece**. Duas sessões abertas podem mostrar modelos diferentes.

### 2. Contexto (`ctx`)

O contexto é a conversa, os arquivos e os resultados de ferramentas que o modelo considera de uma vez. `ctx 37% · 74k` quer dizer que 74 mil tokens estão ocupados, 37 % do ponto em que o Claude Code resume a conversa sozinho: em 100 %, o resumo automático acontece. Com o resumo automático desligado, e no Claude Code anterior ao 2.1.336, o percentual é da janela inteira do modelo. Os números vêm do próprio Claude Code ([documentação](https://code.claude.com/docs/en/statusline)). Quanto mais cheio, mais cada resposta carrega; ao mudar de assunto, uma sessão nova costuma sair mais barata.

A cor avisa quando o contexto enche (as faixas de ctx e cache são só visuais: não mandam aviso):

| Uso | Cor |
|---|---|
| abaixo de 70 % | verde |
| 70 % a 84 % | amarelo |
| 85 % ou mais | vermelho |

### 3. Cache (`cache`)

A cada resposta, o Claude Code reenvia a conversa inteira ao modelo. O **cache de prompt** guarda o começo dessa conversa por um tempo, e as respostas seguintes o reaproveitam em vez de processar tudo de novo. Ler do cache custa uma fração do preço normal de entrada.

O que custa caro é deixar o cache vencer: a mensagem seguinte grava a conversa inteira de novo. A validade recomeça a cada resposta, e a barra só fala dela quando falta pouco:

| Na barra | O que quer dizer | Cor |
|---|---|---|
| `cache 92%` | 92 % do que foi enviado nesta sessão veio do cache. | Verde de 80 % em diante |
| `cache 92% · vence em 8 min` | Faltam 10 minutos ou menos para vencer (no último minuto, se a validade for de 5 minutos). | Amarelo |
| `cache vencido · regrava 74k` | Venceu. A próxima mensagem grava 74 mil tokens de novo. | Amarelo |
| `cache 64%` | Houve perda de cache nesta sessão, e o acerto está baixo: só 64 % do que foi enviado veio dele. | Amarelo de 50 % a 79 %, vermelho abaixo de 50 % |

No começo de uma sessão o acerto é baixo sem perda nenhuma, porque o cache ainda está sendo criado: o número aparece, mas sem cor de alerta. As faixas mudam em `/hadouken:config`, aba Barra. O relatório mostra o acerto por projeto, modelo e sessão; veja [Cache de 1 h e de 5 min](Relatorio-de-consumo#cache-de-1-h-e-de-5-min-o-que-é-ttl).

### O id da sessão

Seis caixas escolhem o que a barra mostra: `barra.mostrar.projeto`, `modelo`, `ctx`, `cache`, `sessao` e `versao`, no painel (aba Barra) ou em `/hadouken:config barra.mostrar.<parte> liga|desliga`. Projeto, modelo, contexto e cache vêm ligados; a **sessão** e a **versão** do hadouken vêm desligadas. Sem a chave no `config.json`, vale o padrão. Sem a caixa do modelo, o effort some junto.

Ligada, a barra ganha o `session_id` inteiro, sem rótulo e sem cor, depois da guarda, da saúde e da marca do roteamento, e antes de `≡◉ hadouken N.N.N`, se a versão estiver ligada (o `≡◉`, em azul, é a bola de energia do hadouken). Ele serve para achar a sessão pelo `claude -r` ou nos arquivos do projeto. Sem id válido no que o Claude Code manda, o segmento some. A guarda, a saúde e a marca do roteamento não têm caixa: seguem os interruptores que já têm.

![Barra com o id da sessão e a versão ligados: projeto loja; Opus 5.5·high; ctx 37% · 74k; cache 92%; o id inteiro da sessão; hadouken 0.9.9](https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/docs/imagens/barra-sessao.svg)

### A barra em outras situações

![Seis estados da barra: ctx 76% em amarelo; ctx 88% em vermelho; cache 92% · vence em 8 min, em amarelo, perto de vencer; cache vencido, regrava 74k, em amarelo; cache 31% em vermelho, depois de perder o cache; e uma sessão sem dado ainda, só com o modelo](https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/docs/imagens/barra-estados.svg)

### Quando aparece `—`, e quando a barra fica vazia

`ctx` e `cache` só aparecem com dado confiável. Eles somem quando o Claude Code ainda não mandou o número, como antes da primeira resposta, ou quando o valor vem fora do formato esperado. Sem o nome do modelo, aparece `—` no lugar.

**Barra vazia é outra coisa.** Numa sessão aberta **antes** da instalação do plugin, o comando da barra não imprime nada, de propósito: o plugin só age em sessões que começaram depois dele. Abra uma sessão nova. Veja [Instalação](Home#instalação).

### Regras que valem para a barra toda

- **Só a sessão.** Modelo, effort, contexto e cache são de cada sessão: duas sessões abertas mostram, cada uma, os seus. O que é da conta fica no [painel do VS Code](Painel-e-janela-do-VS-Code#o-painel-no-vs-code).
- **Percentuais arredondados para baixo.** 89,6 % aparece como `89%`, e a cor sai desse mesmo inteiro, então o número e a cor nunca discordam.
- **Cor de alerta só em `ctx` e `cache`**: verde, amarelo e vermelho. O símbolo da versão é azul, só enfeite. A cor vale para o segmento inteiro; o modelo fica sem cor. A variável [`NO_COLOR`](https://no-color.org/) (definida e não vazia) desliga as cores; a barrinha continua.
- **Largura.** Se a linha não couber no terminal, sai primeiro o projeto, depois a barrinha e por último a quantidade de tokens. O percentual, o cache e os avisos nunca são cortados.

---
