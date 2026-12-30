# Comandos

[English](Commands)

## Comandos que o senhor digita

Todos respondem por um hook, antes do modelo: não gastam tokens. Os que mudam alguma coisa só aceitam o comando digitado; o Claude, uma sessão `claude -p` ou uma tarefa agendada não os usam.

| Comando | O que faz | Detalhes |
|---|---|---|
| `/hadouken:consumo` | Relatório de consumo: limites de 5 h e 7 dias com ritmo, tokens por projeto e por modelo·effort, cache e o GitHub Actions. O Claude também o chama quando o senhor pede. | [Relatório de consumo](Relatorio-de-consumo) |
| `/hadouken:liberar [Nh \| janela \| noite] [fable] [caro]` | Libera a guarda por um tempo (`noite`: até as 7h); `off` e `on` desligam e religam a guarda. | [Como liberar](Guarda-de-consumo#como-liberar) |
| `/hadouken:config [<item> <valor> \| <item> padrao \| padrao \| agentes … \| janela … \| projeto … \| modelos …]` | A entrada central da configuração. Sem argumento, abre o painel no terminal (Claude Code 2.1.333 ou mais novo; abaixo disso, a tabela de todos os itens em texto). Digitado: `<item> <valor>` (`liga`/`desliga` ou inteiro), `<item> padrao`, `padrao`; `agentes <agente> <modelo> [effort] \| off \| on \| padrao` e `janela seg-sex 9-21 \| off`, com a gramática de sempre; `projeto [praticas\|catraca] [liga\|desliga]` vale só no projeto aberto; `modelos [manter\|avisar <família>]` cala ou religa o aviso de versão antiga. `aprendizado.ligado` fica no `/hadouken:aprender`. As seis caixas `barra.mostrar.*` escolhem o que a barra mostra, inclusive o id da sessão. | [Painel e forma digitada](#o-painel-e-a-forma-digitada) |
| `/hadouken:catraca-ci` | Põe no projeto a checagem que barra no PR o código JS e TS que piorou. Grava três arquivos e não faz commit. | [Barrar no PR](Qualidade-do-codigo#barrar-no-pr) |
| `/hadouken:limites [item valor \| item padrao \| padrao]` | Só os itens numéricos (tetos, faixas, prazos) da guarda, da barra, dos alertas, das proteções e da saúde do PC; liga-desliga vai para o `/hadouken:config`. | [O comando /hadouken:limites](Limites#o-comando-hadoukenlimites) |
| `/hadouken:saude [leve \| normal]` | A saúde do PC e a do próprio hadouken: RAM, temperaturas, bateria, disco, hooks, reparos, compatibilidade, conflitos, dados e economia. `leve` e `normal` ligam (por 4 h) e desligam o modo leve. | [Saúde do PC](Saude-do-PC#o-comando-hadoukensaude) |
| `/hadouken:aprender [status \| ligar \| desligar \| desfazer \| aprovar \| recusar]` | O aprendizado local. | [Aprendizado](Aprendizado#comandos) |
| `/hadouken:instalar` | Põe a barra de status no `settings.json`, mostrando a mudança e pedindo confirmação. | [Home](Home#o-que-o-hadoukeninstalar-muda-e-como-desfazer) |

## O painel e a forma digitada

- **Painel.** `/hadouken:config` sem argumento abre o painel no terminal, com Claude Code 2.1.333 ou mais novo (abaixo disso, a tabela em texto). Abas: Cota, Barra, Avisos, Qualidade, Modelos, Proteção e Saúde. O cursor abre na busca: digitar filtra os ajustes de todas as abas. ↑↓ andam pela lista, ←→ trocam a aba, `/` volta à busca e Esc fecha. Enter alterna um liga-desliga ou abre o campo de um número, do horário de trabalho ou do modelo e effort de um agente (Tab passa do modelo ao effort), e grava na hora; numa subida aprovada, abre a opção de remover, confirmada com outro Enter; a linha mostra "gravado" ou o motivo da recusa, e o que está fora do padrão fica em azul. O rodapé diz o nome do ajuste em foco (o mesmo da forma digitada), a faixa e o padrão, e tem "Desfazer última" e "Voltar tudo ao padrão".
- **Forma digitada.** `/hadouken:config <item> <valor>`, `<item> padrao` e `padrao` valem para qualquer item, menos `aprendizado.ligado`. O `/hadouken:limites` aceita só os itens numéricos.
- **A barra.** As caixas `barra.mostrar.projeto`, `modelo`, `ctx`, `cache`, `sessao` e `versao` escolhem o que aparece. As da sessão e da versão vêm desligadas: com a da sessão ligada, a barra mostra o `session_id` inteiro, sem rótulo, no fim (veja a [Barra de status](Barra-de-status#o-id-da-sessão)). Nenhuma das seis afrouxa a guarda.
- **Afrouxar.** Desligar uma proteção, subir um teto, ampliar o que um agente aprova e tirar ou trocar a janela só valem digitados por você ou no painel, em terminal, Desktop ou VS Code. Pelo Controle Remoto (celular), a forma digitada só aperta, a partir do Claude Code 2.1.333 (o módulo do painel lê a origem); abaixo dessa versão o hook não distingue a origem e trata o comando como digitado no terminal. Apertar vale em qualquer lugar.
- **Limitação.** A origem do comando digitado no Desktop e no VS Code não foi medida. Se esses clientes carimbarem `unclassified`, a forma digitada lá só aperta; para afrouxar, use o painel no terminal.

## No VS Code

| Comando | O que faz |
|---|---|
| `Claude Hadouken: abrir a janela` | Abre a [janela do hadouken](Painel-e-janela-do-VS-Code#a-janela-do-hadouken), com todas as configurações. O clique no logo da barra de status faz o mesmo. |
| `Claude Hadouken: atualizar uso agora` | Lê o `/usage` na hora. O clique no item de uso faz o mesmo. |

## No Orca

No terminal, fora do Claude Code. Detalhes em [Orca](Orca).

| Comando | O que faz |
|---|---|
| `node ~/.claude/hadouken/bin/cli.mjs orca instalar` | Instala ou atualiza o hadouken no Orca. |
| `node ~/.claude/hadouken/bin/cli.mjs orca remover` | Tira o hadouken do Orca. |

## No Zed

No terminal, fora do Claude Code. Detalhes em [Zed](Zed).

| Comando | O que faz |
|---|---|
| `node ~/.claude/hadouken/bin/cli.mjs zed instalar` | Instala ou atualiza o hadouken no Zed. |
| `node ~/.claude/hadouken/bin/cli.mjs zed remover` | Tira o hadouken do Zed. |
| `node ~/.claude/hadouken/bin/cli.mjs zed painel` | Abre o painel neste terminal. É o que a tarefa **Hadouken** do Zed roda. |

## Agentes que o Claude usa

O hadouken traz dez agentes prontos, cada um com o modelo e o effort mais baratos que dão conta do serviço. A skill `roteamento` diz ao Claude qual escolher, e o [roteamento](Guarda-de-consumo#roteamento-de-modelo-e-effort) confere o despacho. O modelo e o effort da tabela são o padrão do arquivo de cada agente; o `/hadouken:config agentes` muda.

| Agente | Modelo · effort | Para quê |
|---|---|---|
| `hadouken:busca` | Haiku · low | Achar arquivos e símbolos, ler e resumir trechos; só leitura. |
| `hadouken:varredor` | Haiku · medium | Varredura do repositório, inventário e número de fonte primária (consulta só de leitura, API); não edita. |
| `hadouken:pesquisa` | Sonnet · low | Conferir doc, API ou versão na web, com a fonte. |
| `hadouken:mecanico` | Haiku · low | Edição mecânica com instrução exata. |
| `hadouken:implementador-mecanico` | Sonnet · medium | Fatia mecânica provada por teste, sem decisão de negócio ou de arquitetura. |
| `hadouken:implementador` | Sonnet · high | Uma fatia com spec e plano fechados, com o teste primeiro. |
| `hadouken:revisor` | Sonnet · high | Revisar uma fatia contra a spec, o plano e as convenções; só leitura, devolve o defeito com `arquivo:linha`. |
| `hadouken:auditor` | Fable · high | Auditoria adversarial contra o código vivo; só leitura. |
| `hadouken:e2e` | Sonnet · high | O e2e onde o usuário vê e tarefas de operação; só cria artefato com o prefixo de teste do projeto e apaga ao final. |
| `hadouken:redator` | Sonnet · medium | Texto para terceiros, devolvido sem publicar. |

### Mudar a paleta

A chave `agentes` do `config.json` guarda a sua escolha, por agente (sem o prefixo `hadouken:`): `{"revisor": {"model": "opus", "effort": "high"}, "auditor": {"ativo": false}}`. Modelo: `haiku`, `sonnet`, `opus` ou `fable`; effort: `low`, `medium`, `high`, `xhigh` ou `max`; `ativo`: `true` ou `false`. Agente desconhecido, valor fora da lista ou tipo errado: o campo é ignorado e o início da sessão avisa. Só o senhor grava, pelo `/hadouken:config agentes`, pelo painel ou à mão.

- **Só digitado.** O `/hadouken:config agentes` só vale digitado por você numa sessão normal ou no painel, nunca em prompt agendado: `CronCreate`, `ScheduleWakeup`, `RemoteTrigger` ou agendador MCP com `hadouken:config` no texto é negado ([Guarda de consumo](Guarda-de-consumo#a-janela-de-trabalho)). Trocar para um modelo que a guarda não aprovava antes **afrouxa**: só vale digitado por você ou no painel, em terminal, Desktop ou VS Code. A palavra solta "agentes" não é vigiada.
- **Migração.** `/hadouken:agentes` saiu na 0.7.0; use `/hadouken:config agentes …`, com os mesmos argumentos.
- **Quem vale.** O parâmetro explícito do despacho vence a sua config, e a sua config vence o arquivo do agente. A config vale para despachos `hadouken:<agente>`. Um despacho que o Claude lança sem `model` ou sem `effort` recebe os da config; o `fork` ignora os dois e não recebe nada.
- **Subir é decisão sua.** O que a sua config ou o `roteamento.subir` já aprovam passa em [N1 e N2](Guarda-de-consumo#roteamento-de-modelo-e-effort): `agentes.busca.model = "opus"` e um despacho `hadouken:busca` com `model: "opus"` passam; com `model: "fable"`, N1 avisa (ou nega, com `roteamento.negarN1` ligado). N1, N2 e A1 a A3 avaliam o despacho como o Claude o escreveu, sem o que a paleta injeta.
- **Desligado.** Com `ativo: false`, o despacho é negado e a mensagem aponta o substituto (`busca` → `varredor`, `varredor` → `busca`, `mecanico` → `implementador-mecanico`, `implementador-mecanico` → `implementador`, `implementador` → `implementador-mecanico`, `revisor` → `auditor`, `auditor` → `revisor`, `e2e` → `implementador`; `pesquisa` e `redator` não têm: "faça direto"); se o substituto também está desligado, "faça direto". Vale também com um `model` explícito no despacho, e com a guarda desligada.
- **Quando vale.** A paleta vale nos próximos despachos; o texto do início da sessão reflete a config de quando ela abriu e só muda na próxima.
- **`executor` e `revisor-critico` saíram na 0.6.0.** Um despacho para eles é negado com o substituto (`implementador` e `auditor`); isso só alcança a sessão aberta antes da atualização, porque depois dela o tipo some. Veja as [notas de quebra](Home#notas-de-quebra-da-060).
- **Agente local de mesmo nome.** Um agente seu com o mesmo nome em `~/.claude/agents` vence o do plugin no nome curto (`revisor`); a paleta vale para `hadouken:<nome>`. Remova as cópias locais dos nomes da paleta para não ficar com dois.
- **Outro plugin no despacho.** Outro plugin que também devolve `updatedInput` no Agent tem comportamento não documentado: o resultado entre os dois não é garantido.
- **Auto mode.** A paleta muda o despacho sem aprová-lo: o hadouken nunca responde `allow`, e no auto mode o Claude Code pode negar o despacho alterado (o classificador revisou o que o Claude escreveu, não o que a paleta acrescentou). No Claude Code 2.1.322, uma regra `deny` sua de `Agent(...)` sobre um despacho alterado foi aplicada pelo classificador do auto mode; no modo default, pela própria regra (S31 do [SECURITY.md](https://github.com/Garioli-Labs/claude-hadouken/blob/main/SECURITY.md)).

---
