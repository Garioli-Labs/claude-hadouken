# v1.0.0: Hadouken Ensina e idioma

Pedido do dono do produto (27/12/2026): um painel ao lado do código que explica, enquanto o Claude trabalha, por que cada prática foi usada e de que livro ela vem; e a opção de idioma (português e inglês, com o do sistema por padrão), valendo no painel e na barra. O protótipo visual foi aprovado.

## Metas

- A lição aparece poucos segundos depois da mudança, durante a tarefa, sem processo novo nem espera para o Claude.
- Nome, fonte e "quando não vale" saem sempre da lista auditada em `skills/praticas/`, nunca do modelo.
- Custo em tokens igual ou menor que o do card de hoje, medido antes de publicar.

Fora desta versão: histórico por projeto, marcas na linha do código no editor, outros idiomas e a tradução da janela de configuração, dos avisos fora da barra e das respostas dos comandos (ficam para a 1.1.0).

## 1. Como a lição chega ao painel

| Caminho | A favor | Contra |
|---|---|---|
| **A. A extensão acompanha o registro da conversa** (escolhido) | Nenhum processo novo; aparece durante a tarefa; "antes" e "depois" já estão na edição registrada | O formato do registro é interno do Claude Code e pode mudar |
| B. Gancho `Stop` com `last_assistant_message` | Campo documentado | Só chega no fim da resposta; abre um processo a cada resposta; não traz a edição |
| C. Gancho `MessageDisplay` | Documentado e ao vivo | Abre um processo a cada lote de linhas e atrasa o texto na tela |

A doc de ganchos (https://code.claude.com/docs/en/hooks) avisa que o registro é gravado com atraso em relação à conversa. Para um gancho isso perde lições; para quem acompanha o arquivo, é só esperar o próximo tique.

O hadouken já lê esse registro no relatório de consumo. Se o formato mudar, o painel fica vazio e nada mais é afetado.

### A linha que o Claude escreve

```
Ensina: <nome da prática> | <arquivo>:<linha> | <por quê neste caso>
```

- Uma linha, logo depois da mudança, só quando uma prática mudou o código.
- Dentro do VS Code ela substitui o card do fim. Fora dele, o card continua como é: ali não há painel para mostrar a fonte.
- `qualidade.cards` desligado também desliga a linha.
- A `SKILL.md` ganha a lista só com os nomes, para o Claude não abrir um tema inteiro à procura de um.

### Do registro ao cartão

1. Só conta texto do assistente na conversa principal. Resultado de ferramenta e mensagem do usuário nunca viram lição.
2. O nome é procurado no catálogo, sem diferença de caixa, acento e pontuação. Fora do catálogo, não há lição.
3. "Antes" e "depois" vêm da última edição (`Edit` ou `Write`) daquele arquivo antes da linha. Sem edição, o cartão sai sem o bloco.
4. Tetos: 400 caracteres no porquê, 12 linhas em cada lado do código, 50 lições por sessão.

## 2. Catálogo

`src/praticas/catalogo.js` lê os `.md` e devolve `{ id, nome, porque, naoVale, fonte }`. O texto em inglês (nome e "quando não vale") fica em `src/praticas/catalogo-en.json`, por `id`. A citação não é traduzida: as páginas são da edição que foi lida. Um teste exige que os dois lados tenham os mesmos `id`.

## 3. Painel

Webview própria, aberta pelo comando "Hadouken Ensina". Nunca abre sozinha nem tira o foco.

- Mostra só conversas abertas na pasta desta janela.
- Lê o registro só enquanto está visível, a partir do ponto em que parou.
- Todo campo entra com `textContent`.
- "Ver no código" só abre arquivo que, resolvido o caminho real, fica dentro da pasta aberta.
- "Já sei essa" grava o `id` em `ensina.json`, na pasta de dados; dá para desfazer e para voltar a ver todas.

## 4. Idioma

- Item `geral.idioma`: `sistema` (padrão), `pt` ou `en`. É o primeiro item de lista; a tabela ganha o tipo `opcao`.
- `sistema` vira `pt` se o idioma começa por "pt", senão `en`.
- A detecção usa `Intl`, que custa dezenas de milissegundos, então roda no início da sessão e fica gravada; a barra só lê. A variável `LANG` só serve de reserva: no Git Bash do Windows ela diz inglês com o sistema em português.

| Inglês | Português |
|---|---|
| `Effort: medium` | `Esforço: médio` |
| `Project: loja` | `Projeto: loja` |
| `Context ▰▱ · 52k to auto-compact` | `Contexto ▰▱ · 52k até auto-compactar` |
| `44% left` | `44% livre` |
| `expires in 8 min` | `vence em 8 min` |
| `expired · rewrites 74k` | `vencido · regrava 74k` |

Esforço: baixo, médio, alto, muito alto, máximo. Os avisos de proteção e de saúde do PC na barra entram na mesma tabela.

## 5. O que pode dar errado, e o teste de cada um

1. Texto de arquivo ou da web com uma linha `Ensina:`: não vira lição.
2. Caminho `../../` ou absoluto fora da pasta: "Ver no código" recusa.
3. Registro cortado no meio de uma linha: a linha fica para o tique seguinte.
4. Prática inventada: nenhuma lição.
5. Node sem `Intl`: a barra sai em inglês, sem erro.
