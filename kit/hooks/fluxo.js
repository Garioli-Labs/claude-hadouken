// SessionStart do hadouken-kit (spec §5.2): imprime o additionalContext e, desde
// a v0.6.0, os avisos do kit (cópia em dobro de dependência, Fatia 1; régua de
// desenvolvimento, Fatia 7). Este arquivo não lê stdin, arquivo nem ambiente e
// não importa nada de forma estática: a avaliação das dependências mora em
// ./dependencias.js e a régua em ./regua.js, carregados com import() dentro de
// try, sem sintaxe que exija ESM (funciona como CommonJS). Qualquer exceção
// (módulo ausente, leitura, avaliação) → o additionalContext com a linha da
// régua padrão abaixo, sem aviso.
// Até 2 400 caracteres e 5 linhas (o teste confere): a linha de abertura, a
// régua (até 2 000 caracteres, prefixo incluído) e a linha de Web/Grafo.
// As citadas com / só o usuário aciona (disable-model-invocation no autor do
// plugin): o modelo as sugere, não as aciona (C1 da revisão final).
// v0.8.0 (decisão do Sr. Garioli, 2026-12-18): régua curta, sem ordens. O texto
// diz o que existe e onde está o mapa; a lista por etapa só entra quando o
// usuário ou o repositório montou a própria régua.
const ABERTURA = 'hadouken-kit: skills opcionais, para quando a tarefa pede; nenhuma etapa é obrigatória. O mapa completo, com o caso de uso de cada uma, está em hadouken-kit:fluxo. As citadas com / só o usuário digita.';
const FINAL = 'Web: hadouken-kit:yu-ux-web-expert. Grafo do código: hadouken-kit:graphify.';

// A régua padrão em uma linha. Inteira, por etapa (kit/regua-padrao.json), ela
// está em /hadouken-kit:regua e na skill hadouken-kit:fluxo.
const REGUA_PADRAO = 'Régua (padrão): superpowers (ideia, plano, execução, teste, revisão); mattpocock-skills (pôr um plano à prova, protótipo, desenho de módulo, domínio, pesquisa, revisão de branch, corpo de PR); poka-yoke (segurança e incidentes); hadouken-kit:mutacao (teste de mutação). Por etapa: /hadouken-kit:regua.';

// IIFE async, não await de topo: sem o package.json do kit ao lado, o Node
// lê este arquivo como CommonJS, e await de topo seria erro de sintaxe (hook
// sem saída). O import() cobre também os módulos (ESM) não carregarem.
(async () => {
  let aviso = null;
  let regua = null;
  try {
    aviso = (await import('./dependencias.js')).avisoDaSessao();
  } catch { /* sem aviso */ }
  try {
    regua = (await import('./regua.js')).reguaDaSessao();
  } catch { /* régua padrão */ }
  const texto = typeof regua?.texto === 'string' && regua.texto !== '' ? regua.texto : REGUA_PADRAO;
  const avisos = [aviso, ...(Array.isArray(regua?.avisos) ? regua.avisos : [])].filter((a) => typeof a === 'string' && a !== '');
  const saida = { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: [ABERTURA, texto, FINAL].join('\n') } };
  if (avisos.length > 0) saida.systemMessage = avisos.join('\n');
  process.stdout.write(JSON.stringify(saida));
})();
