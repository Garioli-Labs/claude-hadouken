'use strict';

// As telas do VS Code dentro do Orca (v1.1.0): responde ao acquireVsCodeApi que
// elas chamam, pergunta ao worker de tempos em tempos e cobre o que só existe
// no VS Code. Carrega antes do script de cada tela.

(function () {
  const TELA = document.body.dataset.tela;
  const TIQUE_MS = { limites: 5_000, ensina: 2_000 }[TELA];
  const FALHAS_ANTES_DO_AVISO = 3;
  const GUARDADO = `hadouken-${TELA}`;
  const TEXTOS = {
    pt: {
      semPlugin: 'Instale o Hadouken no Claude Code e abra uma sessão. Este painel começa sozinho.',
      antigo: 'Este painel precisa de um Hadouken mais novo. Atualize o plugin no Claude Code.',
      parado: 'O painel parou de responder. Desligue e ligue o Hadouken nos plugins do Orca.',
      ensina: 'As lições ficam no painel Hadouken Ensina, o ícone de livro na barra lateral.',
      comando: 'Rode este comando num terminal:', copiar: 'Copiar', copiado: 'Copiado',
    },
    en: {
      semPlugin: 'Install Hadouken in Claude Code and open a session. This panel starts on its own.',
      antigo: 'This panel needs a newer Hadouken. Update the plugin in Claude Code.',
      parado: 'The panel stopped responding. Turn Hadouken off and on in Orca’s plugins.',
      ensina: 'The lessons are in the Hadouken Ensina panel, the book icon in the sidebar.',
      comando: 'Run this command in a terminal:', copiar: 'Copy', copiado: 'Copied',
    },
  };
  const locale = typeof orca.locale === 'string' ? orca.locale : navigator.language;
  document.documentElement.lang = /^pt\b/i.test(locale) ? 'pt-BR' : 'en';
  const textos = () => (document.documentElement.lang === 'en' ? TEXTOS.en : TEXTOS.pt);

  // ------------------------------------------------- aviso no topo da página
  const aviso = document.createElement('div');
  aviso.className = 'aviso-orca';
  aviso.setAttribute('role', 'status');
  aviso.hidden = true;
  document.querySelector('.cabecalho').after(aviso);
  let motivoDoAviso = null;
  function avisar(motivo, ...partes) {
    motivoDoAviso = motivo;
    aviso.replaceChildren(...partes);
    aviso.hidden = false;
  }
  function limparAviso(...motivos) {
    if (!motivos.includes(motivoDoAviso)) return;
    motivoDoAviso = null;
    aviso.hidden = true;
  }
  const semDados = (sim) => document.body.classList.toggle('sem-dados', sim);

  function mostrarComando(comando) {
    const codigo = document.createElement('code');
    const botao = document.createElement('button');
    codigo.textContent = comando;
    codigo.tabIndex = 0;
    botao.type = 'button';
    botao.textContent = textos().copiar;
    botao.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(comando);
        botao.textContent = textos().copiado;
      } catch {
        getSelection().selectAllChildren(codigo); // sem acesso à área de transferência: já fica selecionado
      }
    });
    avisar('comando', textos().comando, codigo, botao);
    botao.focus();
  }

  // -------------------------------------------------------- conversa com o worker
  // O que é do adaptador fica aqui; o resto segue para a tela.
  function receber(msg) {
    if (msg.tipo === 'comando') return mostrarComando(msg.texto);
    if (TELA === 'limites' && (msg.tipo === 'sem-plugin' || msg.tipo === 'plugin-antigo')) {
      document.documentElement.lang = msg.idioma === 'en' ? 'en' : 'pt-BR';
      semDados(true);
      return avisar('sem-dados', msg.tipo === 'sem-plugin' ? textos().semPlugin : textos().antigo);
    }
    if (msg.tipo === 'estado') {
      semDados(false);
      limparAviso('sem-dados');
    }
    return window.postMessage(msg, '*');
  }

  let falhas = 0;
  async function pedir(msg) {
    try {
      const mensagens = await orca.plugin.request(TELA, { ...msg, locale });
      falhas = 0;
      limparAviso('parado');
      mensagens.forEach(receber);
    } catch {
      falhas += 1;
      if (falhas === FALHAS_ANTES_DO_AVISO) avisar('parado', textos().parado);
    }
  }

  let esperando = false;
  setInterval(async () => {
    if (esperando) return;
    esperando = true;
    await pedir({ tipo: 'tique' });
    esperando = false;
  }, TIQUE_MS);

  window.acquireVsCodeApi = () => ({
    // A página fecha quando o painel se esconde: o rascunho volta daqui.
    getState: () => { try { return JSON.parse(localStorage.getItem(GUARDADO)) ?? undefined; } catch { return undefined; } },
    setState: (estado) => { try { localStorage.setItem(GUARDADO, JSON.stringify(estado)); } catch { /* sem espaço: só não volta */ } },
    postMessage: (msg) => {
      if (msg.tipo === 'abrirEnsina') avisar('ensina', textos().ensina);
      else pedir(msg);
    },
  });
}());
