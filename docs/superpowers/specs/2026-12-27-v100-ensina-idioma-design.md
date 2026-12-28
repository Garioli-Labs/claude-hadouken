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

### Quem liga a linha: o painel aberto

A auditoria de 27/12 derrubou "dentro do VS Code": a doc não tem campo que diga a superfície, e conversa retomada em outro lugar ficaria sem fonte. Vale isto:

- Com o painel aberto, a extensão renova `ensina/janelas/<janela>.json` na pasta de dados, com as pastas abertas.
- No pedido seguinte de uma conversa daquela pasta (e no início ou depois de um resumo), o gancho diz ao Claude que o painel está aberto e como escrever a linha. Diz uma vez, e diz de novo quando o painel fecha.
- O gancho guarda `transcript_path`, `cwd` e o tamanho do registro naquele instante. A extensão só lê essas conversas, dali em diante: nada de adivinhar o nome da pasta nem reler centenas de MB.
- Painel fechado: card do fim, como sempre. Nada se perde nem custa token.
- Conversas `sdk-*` e subagentes ficam de fora. `qualidade.cards` desligado também desliga a linha.

### A linha que o Claude escreve

```
Ensina: <código> | <arquivo:linha> | <por quê neste caso>
```

- Uma linha, logo depois da mudança, só quando uma prática mudou o código. Substitui o card do fim.
- O número só escolhe entre várias mudanças do mesmo arquivo; o que o painel mostra vem da edição. Sem número, vale a mudança mais recente.
- Cada prática tem um código fixo ao lado do título, nos `.md`. A lista (cerca de 2.500 caracteres) vai no próprio aviso, só com o painel aberto. Num arquivo do plugin, fora da pasta do projeto, a leitura pedia permissão: foi o que aconteceu no primeiro teste com um Claude de verdade. Código publicado não muda nem sai: "Já sei essa" depende dele.

### Do registro ao cartão

1. Só conta texto do assistente na conversa principal. Resultado de ferramenta e mensagem do usuário nunca viram lição. Marcação em volta da linha (lista, citação, negrito) é aceita.
2. Código fora do catálogo: não há lição.
3. O trecho e o número da linha vêm do resultado da edição (`structuredPatch`), que só existe quando ela deu certo. Vale a edição daquele arquivo na mesma mensagem da linha; senão, a última antes dela; senão, a dos agentes da mesma conversa (`subagents/`). Sem nenhuma, o cartão sai sem o bloco: mudança feita por comando no terminal não deixa esse resultado.
4. Tetos: 400 caracteres no porquê, 12 linhas em cada lado do código, 50 lições por conversa, 4 MB lidos por tique; linha do registro acima de 2 MB é pulada.

## 2. Catálogo

`src/praticas/catalogo.js` lê os `.md` e devolve `{ id, nome, naoVale, fonte }`; `naoVale` é opcional. O texto em inglês fica em `src/praticas/catalogo-en.json`, por `id`. A citação não é traduzida: as páginas são da edição que foi lida. Um teste exige que os dois lados e a lista do aviso tenham os mesmos `id`.

## 3. Painel

Webview própria, aberta pelo comando "Hadouken Ensina". Nunca abre sozinha nem tira o foco.

- Lê o registro só enquanto está visível, a partir do ponto em que parou; escondida, só avisa que continua aberta.
- Todo campo entra com `textContent`; texto nunca vira link.
- "Ver no código" recusa pela forma antes de tocar o disco (rede `\\servidor`, `\\?\`, fluxo `a.js:x`), e depois exige que o caminho real fique dentro da pasta aberta.
- "Já sei essa" grava o `id` em `ensina.json`, na pasta de dados; dá para desfazer e para voltar a ver todas.

## 4. Idioma

- Item `geral.idioma`: `sistema` (padrão), `pt` ou `en`. É o primeiro item de lista; a tabela ganha o tipo `opcao`.
- `sistema` vira `pt` se o idioma começa por "pt", senão `en`.
- Fica no grupo `geral`, novo: a janela da 0.9 não desenha grupo que não conhece, e assim não mostra a lista como interruptor.
- A detecção usa `Intl`, que custa dezenas de milissegundos, então roda no início da sessão e fica gravada; a barra só lê (e detecta uma vez, depois de escrita, se não houver nada gravado). A variável `LANG` só serve de reserva: no Git Bash do Windows ela diz inglês com o sistema em português.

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
2. Caminho `../../`, de rede, com fluxo, ou pasta irmã de mesmo começo: "Ver no código" recusa.
3. Registro cortado no meio de uma linha: a linha fica para o tique seguinte. Linha gigante: é pulada. Registro que encolheu: a leitura recomeça.
4. Código inventado: nenhuma lição.
5. Node sem `Intl`: a barra sai em inglês, sem erro.
6. VS Code fechado à força: o aviso de painel aberto vence em 3 minutos.
