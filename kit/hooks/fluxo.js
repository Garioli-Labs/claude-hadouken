// SessionStart do hadouken-kit (spec §5.2): imprime o additionalContext e, desde
// a v0.6.0, o aviso de cópia em dobro de dependência. Este arquivo não lê
// stdin, arquivo nem ambiente e não importa nada de forma estática: a
// avaliação das dependências mora em ./dependencias.js, carregado com import()
// dentro de try, sem sintaxe que exija ESM (funciona como CommonJS). Qualquer
// exceção (módulo ausente, leitura, avaliação) → só o additionalContext.
// Kit 2.0.0 (mantenedor, 2026-12-22): as duas skills do kit entram pela
// situação, sem o usuário pedir; as de terceiros seguem opcionais. Situação e
// nome da skill, sem lista de etapas: o mapa está em hadouken-kit:fluxo.
// Do Matt Pocock (mesmo dia): instalado, as cinco melhores também entram pela
// situação; faltando, o Claude recomenda uma vez e instala se o usuário quiser.
// Esse pedido é a única parte imperativa do texto: sem ordem, o Claude não pergunta.
const MATT_OPCIONAL = ' mattpocock-skills (plano à prova, protótipo, desenho de módulo, domínio, pesquisa, revisão de branch, PR);';
const MATT_LIGADO = '- desenhar a interface de um módulo: mattpocock-skills:codebase-design; lentidão ou regressão de desempenho: mattpocock-skills:diagnosing-bugs; dúvida de forma que conversa não resolve: mattpocock-skills:prototype; ramo inteiro pronto, antes do merge: mattpocock-skills:code-review; corpo de PR: mattpocock-skills:pr.';
const recomendar = (recusa) => `O mattpocock-skills não está instalado. Na primeira tarefa de desenho de módulo, desempenho, protótipo, revisão de ramo ou PR, recomende-o e pergunte uma vez se o usuário quer instalar. Sim: rode \`claude plugin install mattpocock-skills@claude-hadouken --scope user\`; vale na próxima sessão, e o aviso de mudança bloqueada que o hadouken mostra nessa hora é esperado (comando negado: o usuário roda no terminal). Não: rode \`node "${recusa}"\`. Com um não, ou sem como perguntar, o trabalho segue sem ele.`;
const texto = (matt, recusa) => {
  if (matt === 'ligado') return TEXTO.replace(MATT_OPCIONAL, '').replace(/\.\nTarefa/, `;\n${MATT_LIGADO}\nTarefa`);
  if (matt === 'falta') return `${TEXTO.replace(MATT_OPCIONAL, '')}\n${recomendar(recusa)}`;
  return matt === 'sem' ? TEXTO.replace(MATT_OPCIONAL, '') : TEXTO;
};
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
  let contexto = TEXTO;
  try {
    const d = await import('./dependencias.js');
    aviso = d.avisoDaSessao();
    contexto = texto(d.estadoDoMatt(), d.CAMINHO_RECUSAR);
  } catch { /* sem aviso */ }
  const saida = { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: contexto } };
  if (typeof aviso === 'string' && aviso !== '') saida.systemMessage = aviso;
  process.stdout.write(JSON.stringify(saida));
})();
