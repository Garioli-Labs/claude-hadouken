// SessionStart do hadouken-kit (spec §5.2): imprime o additionalContext e, desde
// a v0.6.0, o aviso de cópia em dobro de dependência. Este arquivo não lê
// stdin, arquivo nem ambiente e não importa nada de forma estática: a
// avaliação das dependências mora em ./dependencias.js, carregado com import()
// dentro de try, sem sintaxe que exija ESM (funciona como CommonJS). Qualquer
// exceção (módulo ausente, leitura, avaliação) → só o additionalContext.
// Kit 2.0.0 (mantenedor, 2026-12-22): as duas skills do kit entram pela
// situação, sem o usuário pedir; as de terceiros seguem opcionais. Situação e
// nome da skill, sem lista de etapas: o mapa está em hadouken-kit:fluxo.
const TEXTO = [
  'hadouken-kit: estas entram pela situação, sem o usuário pedir pelo nome:',
  '- criar, mudar, revisar ou opinar sobre página, tela ou componente web: hadouken-kit:yu-ux-web-expert;',
  '- mudança de lógica pronta e com testes, antes do PR: hadouken-kit:mutacao.',
  'Tarefa pequena ou já clara vai direto. Opcionais, se instaladas: superpowers (ideia, plano, execução, teste, revisão); mattpocock-skills (plano à prova, protótipo, desenho de módulo, domínio, pesquisa, revisão de branch, PR); poka-yoke (segurança e incidentes). Qual serve a cada momento: hadouken-kit:fluxo.',
].join('\n');

// IIFE async, não await de topo: sem o package.json do kit ao lado, o Node
// lê este arquivo como CommonJS, e await de topo seria erro de sintaxe (hook
// sem saída). O import() cobre também o módulo (ESM) não carregar.
(async () => {
  let aviso = null;
  try {
    aviso = (await import('./dependencias.js')).avisoDaSessao();
  } catch { /* sem aviso */ }
  const saida = { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: TEXTO } };
  if (typeof aviso === 'string' && aviso !== '') saida.systemMessage = aviso;
  process.stdout.write(JSON.stringify(saida));
})();
