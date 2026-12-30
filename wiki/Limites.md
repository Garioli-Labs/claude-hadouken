# Limites (/hadouken:limites) e configuração

[English](Limits)

## Configuração

Nada é obrigatório. Sem configuração, o plugin funciona com os padrões abaixo.

### Repos do GitHub: `config.json`

Crie `~/.claude/hadouken/config.json`:

```json
{ "repos": ["sua-org/seu-app", "sua-org/site"] }
```

- **Formato:** cada item é `dono/repo` (letras, números e `-` no dono; letras, números, `.`, `_` e `-` no repo; sem `..`). Até 20 itens. Qualquer item fora do formato, ou o arquivo inválido, faz o plugin ignorar o arquivo inteiro, avisar no relatório e usar o `origin`:

  ```text
  Aviso: config.json ignorado: o formato aceito é {"repos": ["dono/repo"]}, com até 20 repos; usando o origin do repositório atual.
  ```

- **Sem `config.json`** (ou sem a chave `repos`): o relatório usa o `origin` do repositório git do diretório atual, se ele estiver no github.com.
- **Por chamada do relatório**, só os **3 primeiros repos distintos** são consultados; os outros aparecem como "fora do limite de repos por coleta".
- **Por repo:** até 2 páginas de 100 execuções dentro de 30 dias, um orçamento de 60 consultas de jobs por coleta (o que sobrar é lido nas próximas, e o repo aparece como "resumo parcial") e um prazo de **10 s** para toda a coleta do GitHub.
- **Cache:** execuções concluídas não mudam, então ficam guardadas; o resto é reaproveitado por 15 minutos.

### Variáveis de ambiente

| Variável | Efeito |
|---|---|
| `CLAUDE_CONFIG_DIR` | Quando é um caminho absoluto, o plugin lê os transcripts em `<CLAUDE_CONFIG_DIR>/projects` e o instalador edita `<CLAUDE_CONFIG_DIR>/settings.json`, como o Claude Code. |
| `HADOUKEN_HOME` | Troca a pasta de dados (padrão `~/.claude/hadouken`). Só vale um caminho absoluto completo (no Windows, com letra de unidade ou UNC). Com qualquer outro valor, o plugin fica **sem** pasta de dados: não grava nada, o instalador recusa, e a pasta padrão nunca é usada no lugar. O painel do VS Code só a enxerga se ela estiver no ambiente do próprio VS Code. |
| `HADOUKEN_SETTINGS` | Troca o `settings.json` que o instalador edita. Mesma regra: só caminho absoluto completo; qualquer outro valor faz o instalador recusar. |
| `HADOUKEN_SEM_PAINEL` | Com o valor exato `1`, o início de sessão não instala nem atualiza a extensão do painel no VS Code. Para uma extensão já instalada parar de ler o `/usage`, a variável precisa estar no ambiente do próprio VS Code (veja [Instalar, desligar e remover](Painel-e-janela-do-VS-Code#instalar-desligar-e-remover)). |
| `NO_COLOR` | Definida e não vazia, tira as cores da barra. |

O instalador mostra para qual pasta de dados a barra vai apontar e de onde veio essa escolha; quando ela vem de `HADOUKEN_HOME`, avisa que isso fica gravado no `settings.json` e vale para todos os projetos.

## O comando /hadouken:limites

Os itens numéricos da janela do VS Code (tetos, faixas, alertas), pelo terminal; os liga-desliga ficam no `/hadouken:config`. Só o senhor usa, digitando; o Claude não o chama, e uma sessão `claude -p` ou do SDK é recusada. Como o `/hadouken:liberar`, é um hook que responde antes do modelo: não gasta tokens.

| Comando | O que faz |
|---|---|
| `/hadouken:limites` | Mostra a tabela: cada item, o valor em vigor, o padrão e a faixa aceita. |
| `/hadouken:limites <item> <valor>` | Grava um valor. Fora da faixa, nada muda e a resposta diz a faixa. |
| `/hadouken:limites <item> padrao` | Volta um item ao padrão. |
| `/hadouken:limites padrao` | Volta todos os itens da tabela ao padrão. |

O `/hadouken:limites` aceita só os itens numéricos da tabela (por exemplo `barra.ctx.amarelo 75`); um liga-desliga é recusado com a resposta apontando o `/hadouken:config` (por exemplo `/hadouken:config protecoes.hooks desliga`). Se a configuração mudou entre a leitura e a gravação, nada é gravado e a resposta pede para tentar de novo. Tudo fica em `~/.claude/hadouken/config.json`, com cópia de segurança.

## Plano da conta

Desde a v0.5.6, o coletor da saúde lê uma vez por dia o plano da conta (Pro, Max ou Ultra) do `.claude.json` do Claude Code, só o campo `organizationRateLimitTier` da conta, e guarda apenas o rótulo em `conta-plano.json`. O arquivo de credenciais nunca é lido. O plano aparece no `/hadouken:consumo`, abaixo dos limites, no `/hadouken:saude` e na janela do VS Code. Sem plano identificado, a linha diz "não identificado (os relatórios mostram só tokens)". Os relatórios continuam em tokens: a medição mostrou que a conversão para porcentagem da cota varia demais para ser confiável.

**Planos (v0.5.9).** Os planos são Pro, Max e Ultra. O Max (antigo Max 5x) tem limite de 5 h e semanal. O Ultra (antigo Max 20x) não tem limite de 5 h nas contas verificadas, mas mantém o limite semanal (10× o do Pro). No `conta-plano.json` e na saída do `/hadouken:consumo --json`, o campo `plano` vale `pro`, `max` ou `ultra`; os valores antigos `max5` e `max20` são lidos como `max` e `ultra`. No Ultra sem leitura de 5 h, a barra do VS Code, a janela, o Orca, o Zed, a statusline e a dica não mostram a parte "5h".

## Proteções

Desde a v0.5.4, os quatro bloqueios abaixo podem ser desligados, na aba Proteções da janela ou com `/hadouken:config protecoes.<item> desliga`. Todos vêm ligados. Desligar não pede confirmação, mas a janela mostra o que passa a valer, e a mudança pode ser desfeita.

| Item | Ligado (padrão) | Desligado: o risco |
|---|---|---|
| `protecoes.sessaoFilha` | Bloqueia o Claude de abrir outra sessão `claude` (`claude -p`, `claude plugin install`) quando a guarda disparou. Desde a v0.8.0, só com `guarda.interromper` ligado. | O Claude pode contornar a guarda abrindo uma sessão nova. |
| `protecoes.arquivos` | Bloqueia o Claude de editar a configuração do hadouken e os `settings.json` do Claude Code. | O Claude pode afrouxar a guarda ou mudar os seus settings sozinho. |
| `protecoes.hooks` | Segura, na sessão em curso, mudanças em hooks, plugins e `disableAllHooks` feitas nos settings por fora (pelo shell, por exemplo); a próxima sessão lê o arquivo novo. | Uma mudança desse tipo vale na hora, inclusive a que desliga o próprio hadouken. |
| `protecoes.agenda` | Nega tarefa agendada, `/loop` ou rotina que peça o liberar, o aprender, os limites, a janela ou os agentes. | Uma tarefa sem o senhor presente pode pedi-los (o liberar ainda recusa o que não foi digitado). |

Nenhuma proteção bloqueia comandos só por citarem a pasta do projeto: um comando com o caminho do repositório (por exemplo `node` ou `grep` dentro de `claude-hadouken`) passa, e um caminho absoluto entre aspas com uma pasta `Claude …` no meio (`"C:/Meus Projetos/Claude Hadouken/x"`) também passa, mesmo fora da pasta da sessão. Antes da v0.5.4, isso era bloqueado por engano.

## Saúde do PC

Desde a v0.5.5, a tabela tem também os itens `saude.*`: as faixas de RAM, GPU, CPU, bateria e disco, e o liga-desliga de cada peça da saúde. Eles também ficam na aba Saúde da janela. Os padrões e o que cada um faz estão em [Saúde do PC](Saude-do-PC#faixas).

---
