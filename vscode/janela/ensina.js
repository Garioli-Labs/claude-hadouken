'use strict';

// A página do painel Hadouken Ensina (v1.0.0). Tudo que vem de fora entra com
// textContent. A lição mostrada é a mais nova, até a pessoa escolher outra.

(function () {
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);
  const TEXTOS = {
    pt: {
      lang: 'pt-BR', 'r-antes': 'Antes', 'r-depois': 'Depois', 'r-nao': 'Quando não vale', 'r-fonte': 'De onde vem', 'r-lista': 'Nesta sessão',
      ver: 'Ver no código', sei: 'Já sei essa', desfazer: 'Desfazer',
      vazio: 'Nada novo para ensinar agora. Quando uma prática mudar o seu código, ela aparece aqui.',
      semPlugin: 'Abra uma sessão do Claude Code nesta pasta para o painel começar.',
      pluginAntigo: 'O painel precisa do Hadouken 1.0.0. Atualize o plugin e recarregue a janela.',
      sabida: 'Certo, não explico mais essa.', semArquivo: 'Não achei esse arquivo na pasta aberta.',
      agora: 'agora há pouco', nova: (nome) => `Nova lição: ${nome}`, todas: (n) => `Rever as que já sei (${n})`,
    },
    en: {
      lang: 'en', 'r-antes': 'Before', 'r-depois': 'After', 'r-nao': 'When it does not apply', 'r-fonte': 'Where it comes from', 'r-lista': 'This session',
      ver: 'Show in code', sei: 'I know this one', desfazer: 'Undo',
      vazio: 'Nothing new to teach right now. When a practice changes your code, it shows up here.',
      semPlugin: 'Open a Claude Code session in this folder to get started.',
      pluginAntigo: 'This panel needs Hadouken 1.0.0. Update the plugin and reload the window.',
      sabida: 'Got it, I won’t explain that one again.', semArquivo: 'I couldn’t find that file in the open folder.',
      agora: 'just now', nova: (nome) => `New lesson: ${nome}`, todas: (n) => `Review the ones I know (${n})`,
    },
  };
  const ROTULOS = ['r-antes', 'r-depois', 'r-nao', 'r-fonte', 'r-lista', 'ver', 'sei', 'desfazer'];
  const AVISO_MS = 15_000;

  // Até a primeira lição, o idioma com que a extensão montou a página.
  let textos = document.documentElement.lang === 'en' ? TEXTOS.en : TEXTOS.pt;
  let licoes = [];
  let escolhida = null; // chave da lição que a pessoa abriu; null segue a mais nova
  let sabida = null; // a última lição do "Já sei essa", para desfazer
  let relogioAviso = 0;
  let primeira = true;

  const escrever = (id, texto) => { if ($(id).textContent !== texto) $(id).textContent = texto; };
  const atual = () => licoes.find((l) => l.chave === escolhida) ?? licoes[0];

  function haQuanto(em) {
    if (typeof em !== 'number') return '';
    const min = Math.max(0, Math.round((Date.now() - em) / 60_000));
    if (min === 0) return textos.agora;
    const f = new Intl.RelativeTimeFormat(textos.lang, { numeric: 'auto' });
    if (min < 60) return f.format(-min, 'minute');
    return min < 1440 ? f.format(-Math.round(min / 60), 'hour') : f.format(-Math.round(min / 1440), 'day');
  }

  function avisar(texto, desfaz) {
    clearTimeout(relogioAviso);
    $('aviso').hidden = false;
    escrever('aviso-texto', texto);
    $('desfazer').hidden = !desfaz;
    relogioAviso = setTimeout(() => { if (!$('aviso').contains(document.activeElement)) $('aviso').hidden = true; }, AVISO_MS);
  }

  function desenharLista(mostrada) {
    const focada = document.activeElement?.dataset?.chave;
    $('lista').replaceChildren(...licoes.map((l) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      const nome = document.createElement('span');
      const onde = document.createElement('span');
      b.type = 'button';
      b.dataset.chave = l.chave;
      b.setAttribute('aria-current', String(l === mostrada));
      nome.textContent = l.nome;
      onde.textContent = l.linha === null ? l.arquivo : `${l.arquivo}:${l.linha}`;
      b.append(nome, onde);
      li.append(b);
      return li;
    }));
    if (focada !== undefined) [...$('lista').querySelectorAll('button')].find((b) => b.dataset.chave === focada)?.focus();
  }

  function desenhar() {
    const l = atual();
    $('licao').hidden = l === undefined;
    $('vazio').hidden = l !== undefined;
    $('anteriores').hidden = licoes.length < 2;
    if (l === undefined) return;
    escrever('arquivo', l.linha === null ? l.arquivo : `${l.arquivo}:${l.linha}`);
    escrever('quando', haQuanto(l.em));
    for (const [id, valor] of [['titulo', l.nome], ['porque', l.porque], ['antes', l.antes ?? ''], ['depois', l.depois ?? ''], ['nao', l.naoVale ?? ''], ['fonte', l.fonte]]) escrever(id, valor);
    $('troca').hidden = l.depois === null;
    $('lado-antes').hidden = l.antes === null || l.antes === '';
    $('nao').hidden = $('r-nao').hidden = l.naoVale === null;
    desenharLista(l);
  }

  function receberLicoes(msg) {
    const antes = licoes[0]?.chave;
    textos = TEXTOS[msg.idioma] ?? TEXTOS.en;
    document.documentElement.lang = textos.lang;
    for (const id of ROTULOS) escrever(id, textos[id]);
    escrever('vazio', textos.vazio);
    licoes = msg.licoes;
    $('todas').hidden = msg.escondidas === 0;
    escrever('todas', textos.todas(msg.escondidas));
    if (!licoes.some((l) => l.chave === escolhida)) escolhida = null;
    desenhar();
    const nova = licoes[0];
    if (!primeira && nova !== undefined && nova.chave !== antes && nova.id !== sabida?.id) {
      escrever('anuncio', textos.nova(nova.nome));
      $('bola').classList.remove('disparo');
      void $('bola').offsetWidth;
      $('bola').classList.add('disparo');
    }
    primeira = false;
  }

  window.addEventListener('message', (e) => {
    const msg = e.data;
    if (msg?.tipo === 'licoes') receberLicoes(msg);
    else if (msg?.tipo === 'sem-arquivo') avisar(textos.semArquivo, false);
    else if (msg?.tipo === 'sem-plugin' || msg?.tipo === 'plugin-antigo') {
      licoes = [];
      desenhar();
      escrever('vazio', msg.tipo === 'sem-plugin' ? textos.semPlugin : textos.pluginAntigo);
    }
  });

  $('lista').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b === null) return;
    escolhida = b.dataset.chave === licoes[0].chave ? null : b.dataset.chave;
    desenhar();
    $('titulo').scrollIntoView({ block: 'nearest' });
  });
  $('ver').addEventListener('click', () => vscode.postMessage({ tipo: 'ver', chave: atual().chave }));
  $('sei').addEventListener('click', () => {
    sabida = atual();
    vscode.postMessage({ tipo: 'saber', id: sabida.id, saber: true });
    avisar(textos.sabida, true);
    $('desfazer').focus();
  });
  $('desfazer').addEventListener('click', () => {
    escolhida = sabida.chave;
    vscode.postMessage({ tipo: 'saber', id: sabida.id, saber: false });
    $('aviso').hidden = true;
    $('sei').focus();
  });
  $('todas').addEventListener('click', () => vscode.postMessage({ tipo: 'todas' }));
  setInterval(() => { if (atual() !== undefined) escrever('quando', haQuanto(atual().em)); }, 30_000);

  vscode.postMessage({ tipo: 'pronto' });
}());
