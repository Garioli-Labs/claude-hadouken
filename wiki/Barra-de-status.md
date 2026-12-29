# Barra de status

[English](Status-bar)

## A barra de status, segmento por segmento

A barra mostra só o que é **desta sessão**, em duas linhas: a de cima diz **onde você está**; a de baixo, **como está a sessão**. Os pedaços são separados por `│`:

```text
Model: Opus 5.5 · Effort: high │ Project: loja
Context ▰▰▰▰▰▱▱▱ · 126k to auto-compact │ Cache 92%
```

Com o sistema em português, os textos vêm em português (veja [Idioma](#idioma)):

```text
Modelo: Opus 5.5 · Esforço: alto │ Projeto: loja
Contexto ▰▰▰▰▰▱▱▱ · 126k até auto-compactar │ Cache 92%
```

Os exemplos desta página estão em inglês.

| # | Segmento | O que quer dizer | De onde vem o número | Cor | O que fazer |
|---|---|---|---|---|---|
| 0 | `Project: loja` | O **projeto**: o nome da pasta onde a sessão foi aberta. Se ela foi aberta na sua pasta de usuário, aparece o nome da sessão (o do `/rename` ou o título automático). | O Claude Code manda para a barra. | Sem cor. | Com várias janelas abertas, confira se esta é a certa. |
| 1 | `Model: Opus 5.5 · Effort: high` | Modelo e nível de effort **desta sessão**. | O Claude Code manda para a barra a cada atualização. | Sem cor. | Confira antes de uma tarefa grande: é o modelo e o effort que você queria? |
| 2 | `Context ▰▰▰▰▰▱▱▱ · 126k to auto-compact` | Contagem regressiva: faltam **126 mil** tokens para o resumo automático (auto-compact). | Conta do hadouken com o percentual e os tokens que o Claude Code manda. | Verde com mais de 30 % livre, amarelo de 30 % a 16 %, vermelho com 15 % ou menos. | Amarelo ou vermelho e vai mudar de assunto? Uma sessão nova (ou `/compact`) começa mais leve. |
| 3 | `Cache 92%` | **92 %** do que foi enviado nesta sessão veio do cache, que custa bem menos. Quando falta pouco para ele vencer, aparece também em quantos minutos. | O Claude Code manda para a barra. | Verde; amarelo quando falta pouco ou já venceu. | Vai continuar o assunto? Responda antes de vencer. Venceu e o assunto mudou? Abra uma sessão nova. |

Os limites da conta (5 horas, semana e Fable) não ficam na barra: são os mesmos em todas as sessões e aparecem uma vez só, no [painel do VS Code](Painel-e-janela-do-VS-Code#o-painel-no-vs-code). A barra continua gravando, a cada atualização, a leitura de 5 horas e 7 dias que o Claude Code manda junto: é dela que saem o painel, os avisos de consumo e o relatório.

### As barrinhas

O espaço livre do contexto vem também numa barrinha de 8 quadradinhos, que esvazia como uma bateria: `▰` é uma casa livre, `▱` uma já usada, e cada casa vale 12,5 pontos.

- A conta arredonda para a casa mais perto, com duas travas: com 1 % ou mais livre, sobra pelo menos uma casa, e a barrinha só fica cheia de todo com 100 % livre.
- A barrinha é o mesmo número em outra forma: os tokens que restam ficam escritos ao lado, e a cor sai do número, nunca da barrinha.
- Num terminal estreito, cada linha encolhe por conta própria: a de cima perde os rótulos (`Modelo:` e `Projeto:`), depois o nome do projeto, e a de baixo, a barrinha. Os números e os avisos nunca são cortados.

### 1. Modelo·effort

- O nome é o que o Claude Code mostra para o modelo (até 40 caracteres).
- O effort aparece depois do `·` só quando é um dos cinco níveis conhecidos: `low`, `medium`, `high`, `xhigh` ou `max`. Sem effort reconhecido, a barra mostra só o nome do modelo.
- Modelo, effort, contexto e cache são sempre **da sessão onde a barra aparece**. Duas sessões abertas podem mostrar modelos diferentes.

### 2. Contexto (`Context`)

O contexto é a conversa, os arquivos e os resultados de ferramentas que o modelo considera de uma vez. `Context 126k` quer dizer que cabem mais 126 mil tokens antes de o Claude Code resumir a conversa sozinho (auto-compact). Depois do resumo o número sobe de novo, mas não até o total, porque o resumo também ocupa espaço. Com o resumo automático desligado, e no Claude Code anterior ao 2.1.336, a contagem é até o fim da janela do modelo. O hadouken faz a conta com o percentual e os tokens que o Claude Code manda; como o percentual vem arredondado, o número oscila um pouco no começo da sessão e fica mais certo perto do fim. Sem os tokens, aparece só o percentual, como `63% left` ([documentação](https://code.claude.com/docs/en/statusline)). Quanto mais cheio, mais cada resposta carrega; ao mudar de assunto, uma sessão nova costuma sair mais barata.

A cor avisa quando o contexto está acabando (as faixas de contexto e cache são só visuais: não mandam aviso):

| Livre | Cor |
|---|---|
| mais de 30 % | verde |
| 30 % a 16 % | amarelo |
| 15 % ou menos | vermelho |

### 3. Cache (`cache`)

A cada resposta, o Claude Code reenvia a conversa inteira ao modelo. O **cache de prompt** guarda o começo dessa conversa por um tempo, e as respostas seguintes o reaproveitam em vez de processar tudo de novo. Ler do cache custa uma fração do preço normal de entrada.

O que custa caro é deixar o cache vencer: a mensagem seguinte grava a conversa inteira de novo. A validade recomeça a cada resposta, e a barra só fala dela quando falta pouco:

| Na barra | O que quer dizer | Cor |
|---|---|---|
| `Cache 92%` | 92 % do que foi enviado nesta sessão veio do cache. | Verde de 80 % em diante |
| `Cache 92% · expires in 8 min` | Faltam 10 minutos ou menos para vencer (no último minuto, se a validade for de 5 minutos). | Amarelo |
| `Cache expired · rewrites 74k` | Venceu. A próxima mensagem grava 74 mil tokens de novo. | Amarelo |
| `Cache 64%` | Houve perda de cache nesta sessão, e o acerto está baixo: só 64 % do que foi enviado veio dele. | Amarelo de 50 % a 79 %, vermelho abaixo de 50 % |

No começo de uma sessão o acerto é baixo sem perda nenhuma, porque o cache ainda está sendo criado: o número aparece, mas sem cor de alerta. As faixas mudam em `/hadouken:config`, aba Barra. O relatório mostra o acerto por projeto, modelo e sessão; veja [Cache de 1 h e de 5 min](Relatorio-de-consumo#cache-de-1-h-e-de-5-min-o-que-é-ttl).

### O id da sessão

Seis caixas escolhem o que a barra mostra: `barra.mostrar.projeto`, `modelo`, `ctx`, `cache`, `sessao` e `versao`, no painel (aba Barra) ou em `/hadouken:config barra.mostrar.<parte> liga|desliga`. Projeto, modelo, contexto e cache vêm ligados; a **sessão** e a **versão** do hadouken vêm desligadas. Sem a chave no `config.json`, vale o padrão. Sem a caixa do modelo, o effort some junto.

Ligada, a barra ganha o `session_id` inteiro, sem rótulo e sem cor, no fim da linha de baixo, depois da guarda, da saúde e da marca do roteamento. Com a versão ligada, a barra começa por `≡≡≡◉ HADOUKEN N.N.N` (o `≡≡≡◉`, em azul, é a bola de energia do hadouken), e o nome da pasta some se já tiver "hadouken", para não repetir. O id serve para achar a sessão pelo `claude -r` ou nos arquivos do projeto. Sem id válido no que o Claude Code manda, o segmento some. A guarda, a saúde e a marca do roteamento não têm caixa: seguem os interruptores que já têm.

![Barra com o id da sessão e a versão ligados: HADOUKEN 0.9.10; Model: Opus 5.5 · Effort: high; projeto loja; Context 126k; Cache 92%; o id inteiro da sessão](https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/docs/imagens/barra-sessao.svg)

### Idioma

Desde a v1.0.1, tudo o que o hadouken mostra na tela sai em português ou em inglês: barra, [Hadouken Ensina](Hadouken-Ensina), configuração, avisos, relatórios e respostas dos comandos. Por padrão vale o idioma do sistema: português se ele estiver em português, inglês em qualquer outro. Para escolher, use a aba Geral do painel ou da janela do VS Code, ou digite:

| Para | Digite |
|---|---|
| Português sempre | `/hadouken:config geral.idioma pt` |
| Inglês sempre | `/hadouken:config geral.idioma en` |
| Seguir o sistema | `/hadouken:config geral.idioma padrao` |

### A barra em outras situações

![Seis estados da barra: Context 48k em amarelo; Context 24k em vermelho; Cache 92% · expires in 8 min, em amarelo, perto de vencer; Cache expired, rewrites 74k, em amarelo; Cache 31% em vermelho, depois de perder o cache; e uma sessão sem dado ainda, só com o modelo e o projeto](https://raw.githubusercontent.com/Garioli-Labs/claude-hadouken/main/docs/imagens/barra-estados.svg)

### Quando aparece `—`, e quando a barra fica vazia

`Context` e `Cache` só aparecem com dado confiável. Eles somem quando o Claude Code ainda não mandou o número, como antes da primeira resposta, ou quando o valor vem fora do formato esperado. Sem o nome do modelo, aparece `—` no lugar.

**Barra vazia é outra coisa.** Numa sessão aberta **antes** da instalação do plugin, o comando da barra não imprime nada, de propósito: o plugin só age em sessões que começaram depois dele. Abra uma sessão nova. Veja [Instalação](Home#instalação).

### Regras que valem para a barra toda

- **Só a sessão.** Modelo, effort, contexto e cache são de cada sessão: duas sessões abertas mostram, cada uma, os seus. O que é da conta fica no [painel do VS Code](Painel-e-janela-do-VS-Code#o-painel-no-vs-code).
- **Percentuais arredondados para baixo.** 89,6 % aparece como `89%`, e a cor sai desse mesmo inteiro, então o número e a cor nunca discordam.
- **Cor de alerta só em `Context` e `Cache`**: verde, amarelo e vermelho. O símbolo da versão é azul, só enfeite. A cor vale para o segmento inteiro; o modelo fica sem cor. A variável [`NO_COLOR`](https://no-color.org/) (definida e não vazia) desliga as cores; a barrinha continua.
- **Largura.** Se a linha não couber no terminal, sai primeiro o projeto e depois a barrinha com o `to auto-compact` (fica `Context 126k`). Os tokens que restam, o cache e os avisos nunca são cortados.

---
