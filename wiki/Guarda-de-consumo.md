# Guarda de consumo

[English](Usage-guard)

## A guarda de consumo

**Desde a v0.8.0, a cota não interrompe o trabalho.** Com a trava dos G1 a G7 ativa, o despacho de agente, o prompt e a troca de modelo passam, sem pergunta; a barra e os avisos mostram a trava só a você. A P4 (sessão `claude` filha) também só age com essa parada ligada: antes ela negava comandos comuns, como um commit que citasse o hadouken. Continuam valendo a P5 (arquivos do hadouken) e a recusa de liberação pedida por sessão automática ou tarefa agendada. Para a guarda voltar a segurar, ligue **Parar o trabalho por cota** na aba Guarda da janela, ou `/hadouken:config guarda.interromper liga`. Quem já tinha desligado "Perguntar em vez de bloquear" continua no bloqueio, a não ser que desligue `guarda.interromper`. O que segue sobre os G1 a G7 vale com essa opção ligada.

Desde a v0.4.0, o hadouken trava o gasto onde ele começa: no despacho de subagente, no uso do Fable e no despacho caro. A trava fica até **você** liberar com `/hadouken:liberar` ou até o reset da janela que a disparou; desde a v0.5.4, com ela ativa, o hadouken pergunta antes de negar o que é decisão sua (veja [Perguntar em vez de bloquear](#perguntar-em-vez-de-bloquear-padrão-desde-a-v054)). A liberação só vale digitada por você na conversa: uma sessão `claude` filha, uma tarefa agendada, um `/loop` ou uma rotina não liberam. O Claude não se libera sozinho sem forjar os arquivos do hadouken ou mexer no próprio plugin; a guarda é um freio contra o descuido, não uma barreira contra um modelo decidido a contorná-la (veja R1 no [modelo de ameaças](https://github.com/Garioli-Labs/claude-hadouken/blob/main/docs/seguranca/modelo-de-ameacas.md)).

### O que trava

| Gatilho ou proteção | Quando | O que bloqueia |
|---|---|---|
| G1 | a janela de 5h projeta 100% em até 90 min, com o reset a pelo menos 15 min | todo despacho de subagente, a troca para o Fable e, numa sessão Fable, o prompt |
| G2 | a semana projeta 100% em até 24 h, com pelo menos 2 h de leituras | o mesmo |
| G3 | a janela de 5h em 90% ou mais, com o reset a pelo menos 15 min | o mesmo |
| G4 | a semana em 85% ou mais | o mesmo |
| G5 | despacho caro: effort `max` em qualquer modelo, ou Fable em `xhigh` ou `max` | aquele despacho |
| G6 | o limite do Fable foi atingido (aviso de limite do Claude Code, ou a leitura oficial da semana do Fable em 100%, com até 15 min) | despacho Fable, a troca para o Fable e o prompt numa sessão Fable |
| G7 | o quinto despacho Fable em 5 h, ou qualquer despacho Fable com a semana do Fable em 90% ou mais (leitura oficial com até 15 min) | o mesmo |
| P4 | qualquer trava ativa, com `guarda.interromper` ligado | abrir uma sessão `claude` filha pelo Bash ou pelo PowerShell (direto ou por `npx`, `node`, `bash`, `sh`, `cmd`, `pwsh`, `powershell` e, no PowerShell, `Start-Process`) |
| P5 | sempre, mesmo com a guarda desligada | editar a pasta de dados do hadouken (`~/.claude/hadouken`) com Write, Edit, MultiEdit ou NotebookEdit |
| P5 (settings e plugin) | sempre, mesmo com a guarda desligada | editar com essas ferramentas os `settings.json` e `settings.local.json` do usuário (em `~/.claude` e no `CLAUDE_CONFIG_DIR`) e o próprio plugin (a raiz e o `claude-hadouken` em `plugins/`); nos settings de projeto, só a edição que muda o valor de `disableAllHooks`, `enabledPlugins` ou `hooks` (a P5 a aplica ao arquivo atual e compara) ou que traz ou apaga uma dessas palavras ou `claude-hadouken` e, num arquivo que já tem uma delas, o Write e a troca de um trecho curto (menos de 40 caracteres). Acima de 1 MiB, a edição que cita `settings` ou `hadouken` é negada sem ser lida; a que não cita passa (SECURITY.md, R2). A mudança, se for preciso, você aplica à mão |
| P5 (config) | sempre, numa sessão registrada, mesmo com a guarda desligada | uma mudança em `disableAllHooks`, `enabledPlugins` ou `hooks` no `settings.json` do usuário ou nos `.claude/settings.json` e `.claude/settings.local.json` do projeto, venha de onde vier (a P5 comum cobre as ferramentas de edição antes; o Bash, o PowerShell, você ou outro programa caem aqui). Ela é segurada só na sessão em curso: o arquivo no disco fica mudado, e a próxima sessão o lê. Medido ao vivo só nos settings de projeto; os do usuário e o local são cobertos pelo código, sem medição ao vivo |
| liberação | sempre, mesmo com a guarda desligada | uma sessão `claude` filha com `/hadouken:liberar` no texto (só com `guarda.interromper` ligado); uma tarefa agendada, um `/loop` ou uma rotina (CronCreate, ScheduleWakeup, RemoteTrigger e os schedulers MCP com `cron`, `schedule`, `trigger` ou `task` no nome) com `/hadouken:liberar`, `/hadouken:aprender` (desde o aprendizado local), `/hadouken:limites` ou `/hadouken:config` (desde a v0.7.0; a vigia mantém também os nomes antigos `/hadouken:janela` e `/hadouken:agentes`) no texto |

Os números são ajustáveis na chave `guarda` do `config.json` (o 90% do Fable é `guarda.fable.tetoPct`). Afrouxar a configuração não solta na hora um teto (G3, G4) que já disparou; uma trava de projeção (G1, G2) cai sozinha quando a projeção deixa de valer (veja abaixo).

Desde a v0.5.4, a trava de projeção (G1, G2) cai sozinha quando a projeção deixa de valer: com uma leitura fresca, sem previsão de chegar a 100% ou com ela além de 1,5 vez o horizonte (135 min no G1, 36 h no G2). Antes, um G2 disparado com a semana em 37% ficava até o reset semanal. Os tetos (G3, G4) continuam até o reset, porque o uso não desce dentro da janela. Cada queda vira o evento `projecao-solta`.

Quando o reset oficial do Fable não se lê, a trava do G7 não tem fim marcado: fica até `/hadouken:liberar fable`.

**Ganchos novos no settings de projeto (v0.5.4).** Quando a edição só acrescenta ganchos (um gancho novo, um evento novo, ou um matcher mais largo como `compact` → `startup|resume|clear|compact`), sem remover, desligar, estreitar nem trocar nenhum e sem citar o hadouken, a P5 pergunta em vez de negar: o senhor confere o diff e aprova. O gancho vale a partir da próxima sessão. Com "Perguntar em vez de bloquear" desligado, nega como antes.

**A P5 de config (hook `ConfigChange`).** No primeiro início de cada sessão, o hadouken tira uma foto dos três campos (`disableAllHooks`, `enabledPlugins` e `hooks`) daqueles três arquivos: só hashes, em `config-base.json`. Quando o Claude Code avisa que um deles mudou, o hook compara o arquivo com a foto da própria sessão e, se um dos três campos mudou, segura a mudança nesta sessão; os outros campos (`model`, `permissions` e o resto) passam. O Claude recebe:

```text
hadouken: bloqueado: uma mudança em disableAllHooks, enabledPlugins ou hooks nos settings não vale nesta sessão. Se foi o usuário, ela passa a valer na próxima sessão; o Claude não deve repetir a mudança.
```

- É uma trava da sessão, não uma proteção do arquivo: nada é desfeito no disco. Quem muda esses campos de propósito abre uma sessão nova. A guarda fica desligada a partir da próxima sessão se a mudança desligou os hooks ou o plugin.
- Um compact mantém a foto do início, porque mantém o id da sessão. Não medido: se o `/clear` e o `resume` num processo novo mantêm o id. Se o `/clear` trocar o id, uma mudança segurada antes dele passa na gravação seguinte. Uma sessão aberta depois da mudança tira a foto do arquivo novo e a aceita.
- Um settings ilegível (JSON inválido, inclusive com comentários ou vírgula sobrando, acima de 1 MiB, ou que não é arquivo comum) tem toda mudança segurada até a próxima sessão. Escrever o arquivo como JSON comum acaba com isso.
- Não medido: se o Claude Code dispara o mesmo aviso nas gravações dele mesmo. Se disparar, ligar ou desligar um plugin pelo `/plugin`, editar um hook pelo `/hooks` ou mudar um desses campos pelo `/config` no meio da sessão também fica segurado até a próxima sessão.
- Ficam de fora a política gerenciada (`policy_settings`) e as mudanças em skills. Os limites estão no R1 do [modelo de ameaças](https://github.com/Garioli-Labs/claude-hadouken/blob/main/docs/seguranca/modelo-de-ameacas.md).
- Os eventos vão para `guarda-eventos.json`, com o tipo `config-bloqueada` e o primeiro campo que mudou (`disableAllHooks`, `enabledPlugins` ou `hooks`), ou `ilegivel`, `sem-caminho` (settings de projeto sem caminho) ou `sem-sessao` (settings de projeto sem id de sessão válido). As falhas do próprio hook ficam no evento `erro`, com `config-foto`, `P5:config` ou `P5:config-sessao`.

**Contagem dobrada da P5 nos settings do usuário.** Duas regras do filtro `if` casam o `settings.json` do usuário, então o hook roda duas vezes na mesma edição e grava dois eventos `arquivo-negado`. A negação é a mesma; só a contagem em "Guarda (7 dias)" dobra.

### Perguntar em vez de bloquear (padrão desde a v0.5.4)

Com `guarda.interromper` ligado (v0.8.0) e a trava dos G1 a G7 ativa, o hadouken **pergunta** em vez de parar o turno, porque gastar mais é uma decisão sua:

- Despacho de subagente pela conversa principal (G1 a G4, G6, G7) e despacho caro (G5): o Claude Code mostra o pedido de aprovação com o motivo. Aprovado, aquele despacho segue; recusado, a trava continua. O turno não para.
- Troca para o Fable com `/model`: o seletor pede a confirmação.
- Prompt numa sessão Fable: passa, e o Claude fica sabendo da trava e de que `/model sonnet` gasta menos.
- Dentro de um subagente não há a quem perguntar: o despacho novo segue negado, sem parar o turno.
- Nos modos de permissão que aprovam sozinhos (por exemplo `bypassPermissions`), o Claude Code pode aceitar o pedido sem mostrar. Não medido.

A P4, a P5 e as regras da liberação não mudam: elas não perguntam. Cada pergunta vira o evento `perguntado` (`P1:…`, `G5`, `P2:…`, `P3:…`). Para voltar ao bloqueio de antes, desligue **Perguntar em vez de bloquear** na aba Guarda da janela, ou `/hadouken:config guarda.perguntar desliga`.

### Como liberar

Aprovar uma pergunta solta só aquele pedido. Para soltar a trava inteira:

- `/hadouken:liberar`: libera por 2 h.
- `/hadouken:liberar 8h`: de 1 a 24 h.
- `/hadouken:liberar janela`: até o reset da janela que travou, no máximo 24 h.
- `/hadouken:liberar noite`: até as 7h seguintes, no mínimo 15 min (desde a v0.5.6). Serve para deixar um trabalho longo rodando de madrugada.
- Acrescente `fable` para soltar também o limite do Fable. Depois do limite, o Fable pode consumir créditos de uso.
- Acrescente `caro` para soltar o despacho caro, por exemplo antes da revisão final de um bloco.

Toda liberação acaba antes do prazo se a semana subir 10 pontos. Ela vale para todas as sessões, porque o limite é da conta. A barra mostra "liberada até …" enquanto ela vale, também ao lado de uma trava que ela não cobre.

### Loop e tarefa agendada com a guarda travada

Desde a v0.5.6, quando o Claude agenda a próxima volta de um loop (`ScheduleWakeup`) ou cria uma tarefa agendada (`CronCreate`) com a guarda travada na janela de 5 h ou de 7 dias, ele recebe uma linha com o horário do reset: acordar antes disso só gasta cota. Um `ScheduleWakeup` espera no máximo 1 h, então a orientação é repetir a espera até o reset. Numa tarefa com intervalo fixo, a orientação é trocar por um `ScheduleWakeup` depois do reset. Nada é negado por isso; com uma liberação ativa, a linha não aparece.

### A janela de trabalho

Por padrão, o ritmo da semana conta as 168 horas de 7 dias, e a previsão de estouro presume uso o tempo todo. Quem trabalha em horário fixo diz qual é, e o ritmo passa a contar só esse horário. O comando só vale digitado (`/hadouken:janela` saiu na 0.7.0; agora é `/hadouken:config janela …`, e o painel também grava a janela):

- `/hadouken:config janela`: mostra a janela atual (`hadouken: janela seg–sex 09:00–21:00.`) ou "sem janela: ritmo em 168 h".
- `/hadouken:config janela seg-sex 9-21` ou `/hadouken:config janela seg,qua,sex 08:30-18:00`: grava. Os dias aceitam lista (`seg,qua,sex`), intervalo (`seg-sex`) e mistura (`seg-qua,sex`); o intervalo vai na ordem da semana (`sex-seg` não dá a volta). Dias: `dom seg ter qua qui sex sab` (também `sáb`). A hora vai de `9` a `09:30`, de minuto em minuto, no horário do computador.
- `/hadouken:config janela off`: remove a janela.

A janela fica na chave `janela` do `config.json` (`{"dias": ["seg","ter","qua","qui","sex"], "inicio": "09:00", "fim": "21:00"}`); gravar preserva as outras chaves. O início tem de ser antes do fim no mesmo dia (igual não vale), e o fim vai até `23:59` (`24:00` é inválido). Janela inválida (sem dias, dia desconhecido, `inicio` igual ou depois de `fim`, formato errado) vira o aviso "janela inválida; usando 168 h" e o cálculo de 168 horas.

O que muda, só na janela de 7 dias:

- **O esperado.** O percentual esperado é o dos minutos úteis já passados sobre os minutos úteis da semana, e não mais o das horas corridas. Fora da janela, o esperado fica parado.
- **A previsão.** A taxa é consumo por minuto útil, o tempo que falta anda só em minutos úteis, e fora da janela o consumo projetado é zero. A previsão da semana pede 2 h úteis de amostra, e a frase "esgota" pede 2 h úteis decorridas. Se o instante previsto passa do reset, a frase diz que não esgota antes do reset. A trava G2 usa essa previsão. **Exceção:** se agora está fora da janela e o uso de 7 dias subiu nas últimas 2 h (ao menos 2 leituras, a última maior que a primeira), quem usa fora do expediente está gastando a semana agora, e a previsão daquele momento (a frase "esgota", o ritmo da linha econômica e a trava G2) segue o relógio de parede, como sem janela. O esperado e o modo continuam com a janela.
- **O modo só leitura.** Além dos 90 % de uso e do reset a mais de 24 h de relógio, pede 2 h úteis ou mais até o reset; com menos, o modo é o do ritmo. Sem janela, só a regra das 24 h.
- **A janela de 5 h** não muda.

Um prompt agendado (`CronCreate`, `ScheduleWakeup`, `RemoteTrigger` ou agendador MCP) que contenha `hadouken:janela`, `/janela`, `hadouken:agentes`, `/agentes`, `hadouken:limites`, `/limites` ou `hadouken:config` como palavra é negado (o `/hadouken:liberar` e o `/hadouken:aprender` entram na mesma regra; desde a 0.7.0 os nomes antigos `janela` e `agentes` seguem vigiados, mas o comando que existe é o `/hadouken:config`), e a mensagem pede para tirar o comando do texto: ele só vale digitado. A palavra solta "janela" ("janela de 5 h"), a palavra solta "agentes" e a palavra solta "limites" ("os limites de 5 h") não são vigiadas. A janela usa o fuso do sistema; um contêiner ou uma sessão SSH em outro fuso desloca o horário.

### O que a barra diz

- `guarda: 7d`: disparada, com a janela ou `Fable`.
- `liberada até hoje 16:40`: liberação ativa. Com uma trava que ela não cobre, aparecem as duas: `guarda: Fable · liberada até hoje 16:40`.
- `liberação sem origem`: há uma liberação ativa sem o registro de quem a deu, sinal de arquivo gravado à mão (veja R1 no [modelo de ameaças](https://github.com/Garioli-Labs/claude-hadouken/blob/main/docs/seguranca/modelo-de-ameacas.md)).
- `guarda com erro`: a avaliação da guarda falhou, ou um hook da guarda registrou um erro nos últimos 15 min. A chamada passou (a guarda falha aberta, mas à vista).
- `guarda desligada`: `"ligada": false` no `config.json`.
- `guarda sem leitura`: sem leitura de limite; só G5, G6 e G7 valem.
- `sem guarda nesta sessão`: a sessão foi aberta antes da atualização.
- `Fable 3/4 em 5h · semana Fable 57%`: numa sessão Fable, a contagem de despachos e a semana do Fable pela leitura oficial (o mesmo `/usage` do painel no VS Code), com até 15 min.
- `semana Fable ≥ 57% (leitura de 40 min)`: a leitura oficial está mais velha que 15 min; o número é um piso, e a guarda não o usa.
- `sem leitura oficial`: não há leitura válida do Fable (o painel ainda não leu, pausou por pouca RAM ou o arquivo está fora do schema), ou ela é de antes do reset do Fable.

**Sessões abertas só ganham a guarda depois de `/reload-plugins` ou de reiniciar.**

### Proteções que o senhor liga e desliga

Além da guarda, o hadouken tem quatro bloqueios: sessão `claude` filha (desde a v0.8.0, só com `guarda.interromper` ligado), arquivos do hadouken, mudança de hooks e comando do hadouken (liberar, aprender, janela ou agentes) pedido por tarefa agendada. Desde a v0.5.4, cada um pode ser desligado na aba Proteções da janela do VS Code ou pelo `/hadouken:limites`. A tabela com o risco de cada um está em [Proteções](Limites#proteções).

## Roteamento de modelo e effort

O hadouken confere cada agente lançado pelo Claude e a sessão principal, sem chamar modelo nenhum:

- **Avisa (N1):** agente de busca (`Explore`, `hadouken:busca`, `hadouken:varredor`) em Opus ou Fable, ou com effort `xhigh` ou `max`.
- **Avisa (N2):** `hadouken:busca`, `hadouken:varredor` ou `hadouken:mecanico` com o modelo trocado para Opus ou Fable no despacho.
- **Avisa (A1 a A3):** agente em Fable ou effort `max` sem o arquivo do agente pedir isso (uma vez a cada 12 h, na conversa e em cada agente); agente caro com descrição de busca; mais de 5 despachos curtos em 10 minutos.
- **Sugere para a sessão:** `/effort high` quando há sinais de dificuldade; no máximo uma vez a cada 30 minutos. Desde a v0.8.0, nunca sugere baixar modelo nem effort.
- **Otimizações:** arquivo lido inteiro várias vezes, comando com saída enorme, servidores MCP parados e contexto fixo caro. A sugestão de `/compact` saiu na v0.8.0.

Desde a v0.8.0, N1 e N2 só avisam: o Claude escolhe o modelo pela dificuldade da tarefa, e o despacho segue. Para voltar a bloquear, ligue `roteamento.negarN1` e `roteamento.negarN2`.

Cada regra tem o seu liga-desliga na aba Roteamento da janela (`roteamento.negarN1`, `roteamento.negarN2`, `roteamento.avisos`, `roteamento.sugerirSessao` e `roteamento.otimizacoes.*` no `config.json`). Uma liberação pelo `/hadouken:liberar` também solta N1 e N2 enquanto durar. O modelo e o effort que você aprovou para um agente, pelo `/hadouken:config agentes` ou por `roteamento.subir`, não geram aviso nem bloqueio de N1 e N2.

---
