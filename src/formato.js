import { barrinha } from './barrinha.js';
import { ehObjeto, idValido } from './base.js';
import { FIGURA } from './figura.js';
import { effortValido, GLIFOS_BARRA, numeroFinito, regexOu, sanear } from './util.js';

// Barra de status em duas linhas (v0.9.10): em cima, onde você está (versão,
// modelo·effort e projeto); embaixo, como está a sessão. Desde a E6 (emenda 2026-09-29 da spec do
// guardião) ela fica só com o que é desta sessão: modelo·effort, ctx e cache.
// 5h, 7d, a previsão e "N sessões" foram para o painel do VS Code; o 5h e o
// 7d continuam gravados em estado.json pela statusline (atualizarEstado).
// Todo dado externo passa por aqui antes do terminal (spec 8.1, S2/S3): o nome
// do modelo passa por `sanear`; o effort vem de lista fixa; o resto são
// números validados, barrinhas (barrinha.js) e rótulos do código. As únicas
// sequências ANSI da saída são as cores abaixo, e só com `cor === true`.

const COR = { verde: '\x1b[32m', amarelo: '\x1b[33m', vermelho: '\x1b[31m', fim: '\x1b[0m' };
// A bola de energia com o rastro: fica no lugar da figura (figura.js) quando não
// há cor ou as duas linhas não cabem com ela.
const SIMBOLO = '≡◉';
const SIMBOLO_COR = `\x1b[38;5;27m≡\x1b[38;5;39m◉${COR.fim}`;
// Faixas só visuais de ctx e cache (spec v0.2.0 §5): não geram aviso nem
// mudam alerta.js. Comparam o inteiro exibido (piso), para a cor nunca
// contradizer o número. Casa única (test/casa-unica.test.js).
const FAIXAS_CTX = Object.freeze({ amarelo: 70, vermelho: 85 });
const FAIXAS_CACHE = Object.freeze({ amarelo: 50, verde: 80 });
// Falta pouco para o cache vencer: 10 min na validade de 1 h, 1 min na de 5 min.
const VENCENDO_S = 600;
const VENCENDO_CURTO_S = 60;
// O Claude Code pede ao menos 4 colunas de folga na linha (doc da statusline).
const FOLGA_COLUNAS = 4;
const corCtx = (n, f = FAIXAS_CTX) => (n >= f.vermelho ? 'vermelho' : n >= f.amarelo ? 'amarelo' : 'verde');
const corCache = (n, f = FAIXAS_CACHE) => (n >= f.verde ? 'verde' : n >= f.amarelo ? 'amarelo' : 'vermelho');
// v0.5.4: faixas do config.json (faixasBarra, src/config/ler.js), que já as
// valida; aqui só a forma, e o par fora de ordem fica com as de sempre.
const parValido = (o, a, b) => ehObjeto(o) && noIntervalo(o[a], 0, 100) && noIntervalo(o[b], 0, 100) && o[a] < o[b];
const faixasCtx = (f) => (ehObjeto(f) && parValido(f.ctx, 'amarelo', 'vermelho') ? f.ctx : FAIXAS_CTX);
const faixasCache = (f) => (ehObjeto(f) && parValido(f.cache, 'amarelo', 'verde') ? f.cache : FAIXAS_CACHE);
const MAX_MODELO = 40;
const MAX_PROJETO = 24;
const MAX_SESSAO = 40;
const SEM_VALOR = '—';
const SEPARADOR = ' │ ';
const GUARDA_MAX = 120;
const SAUDE_MAX = 24;
const VERSAO = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const noIntervalo = (n, min, max) => numeroFinito(n) && n >= min && n <= max;
// Colunas na tela: as cores não ocupam nenhuma, e um emoji ocupa duas (doc da
// statusline). Sem ICU, `sanear` já tirou todo emoji: a reserva nunca casa.
const EMOJI = regexOu(String.raw`\p{Emoji_Presentation}`, 'gu', /(?!)/gu);
const colunas = (texto) => [...texto.replace(/\x1b\[[\d;]+m/g, '').replace(EMOJI, '  ')].length;
const pinta = (texto, cor, ligado) => (ligado ? `${COR[cor]}${texto}${COR.fim}` : texto);

// Razão de acerto 0–1 em pontos (0–100). O arredondamento em 6 casas tira o
// ruído do double (0.57 * 100 = 56.99999999999999), que de outro modo
// mostraria 56% depois do piso; a barrinha usa o mesmo valor.
const emPontos = (r) => Math.round(r * 1e6) / 1e4;

// As partes da linha com caixa de marcar, na ordem (E6, v0.7.0 §3.1).
export const PARTES_BARRA = Object.freeze(['versao', 'modelo', 'projeto', 'ctx', 'cache', 'sessao']);

// Padrão de cada caixa (barra.mostrar.* em config/tabela.js; o teste confere
// que são os mesmos). Aqui, porque a barra não importa a tabela (caminho quente).
export const PARTES_PADRAO = Object.freeze({ versao: false, modelo: true, projeto: true, ctx: true, cache: true, sessao: false });

// Caixa ausente ou que não é booleano vale o padrão.
const marcada = (partes, nome) => (ehObjeto(partes) && typeof partes[nome] === 'boolean' ? partes[nome] : PARTES_PADRAO[nome]);

// Tokens em milhares, em piso como os percentuais; abaixo de mil não diz nada.
const emMil = (n) => (noIntervalo(n, 1000, Number.MAX_SAFE_INTEGER) ? `${Math.floor(n / 1000)}k` : null);

// Nome externo sem os glifos da barra (GLIFOS_BARRA), para nunca forjar um
// segmento, uma barrinha ou o effort.
const nomeLimpo = (texto, max) => (sanear(texto, max) ?? '').replace(GLIFOS_BARRA, ' ').replace(/ {2,}/g, ' ').trim();

// A pasta onde a sessão abriu; numa versão que não a mande, a pasta atual.
// Na pasta do usuário (`casa`) o nome dela não diz nada: vale o da sessão, dado
// com /rename ou o título automático.
const mesmaPasta = (a, b) => [a, b].map((p) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()).reduce((x, y) => x === y);
function nomeDoProjeto({ workspace, session_name: nomeDaSessao }, casa) {
  const w = ehObjeto(workspace) ? workspace : {};
  const pasta = [w.project_dir, w.current_dir].find((p) => typeof p === 'string');
  if (pasta !== undefined && typeof casa === 'string' && mesmaPasta(pasta, casa)) return { nome: nomeLimpo(nomeDaSessao, MAX_SESSAO), daPasta: false };
  return { nome: nomeLimpo(pasta?.split(/[\\/]/).findLast((p) => p !== ''), MAX_PROJETO), daPasta: true };
}

// Tokens que faltam até o resumo automático. O Claude Code não manda o limite,
// mas `used_percentage` é `total_input_tokens` sobre ele (doc da statusline).
// A porcentagem vem inteira: no começo a conta erra mais, e a janela do modelo
// é o teto. Sem dado para a conta, null.
function tokensRestantes(janela, usado) {
  const total = janela.total_input_tokens;
  if (usado < 1 || !noIntervalo(total, 1, Number.MAX_SAFE_INTEGER)) return null;
  const limite = (total * 100) / usado;
  const teto = janela.context_window_size;
  const cabe = noIntervalo(teto, total, Number.MAX_SAFE_INTEGER) ? Math.min(limite, teto) : limite;
  return `${Math.floor(Math.round(cabe - total) / 1000)}k`;
}

// Contagem regressiva: a barrinha esvazia e o número desce até o resumo. A cor
// segue o uso, nas faixas do config.json. Sem espaço (`completo` false), só o número.
function segmentoCtx(janela, faixas, completo) {
  const usado = ehObjeto(janela) ? janela.used_percentage : undefined;
  if (!noIntervalo(usado, 0, 100)) return null;
  const restam = tokensRestantes(janela, usado);
  const texto = restam === null ? `${100 - Math.floor(usado)}% left` : `${restam}${completo ? ' to auto-compact' : ''}`;
  return { texto: `Context ${completo ? `${barrinha(100 - usado)} · ` : ''}${texto}`, cor: corCtx(Math.floor(usado), faixas) };
}

// O acerto passa de 90% em quase toda resposta, então sozinho não orienta: o
// que custa caro é deixar o cache vencer. Mostra até quando ele vale; vencido,
// quanto a próxima mensagem regrava; e o acerto só abaixo da faixa verde ou
// quando o Claude Code não manda a validade.
function segmentoCache(c, faixas, agoraMs) {
  if (!ehObjeto(c)) return null;
  const restaS = numeroFinito(agoraMs) && numeroFinito(c.expires_at) && c.expires_at > 0 ? c.expires_at - agoraMs / 1000 : Infinity;
  if (restaS <= 0) {
    const regrava = emMil(c.recache_tokens_if_cold);
    return { texto: `Cache expired${regrava ? ` · rewrites ${regrava}` : ''}`, cor: 'amarelo' };
  }
  const acerto = noIntervalo(c.hit_ratio, 0, 1) ? Math.floor(emPontos(c.hit_ratio)) : null;
  // O vencimento só aparece quando falta pouco: no resto do tempo é ruído.
  const vence = restaS <= (c.ttl === '5m' ? VENCENDO_CURTO_S : VENCENDO_S) ? `expires in ${Math.ceil(restaS / 60)} min` : null;
  const texto = [acerto === null ? null : `${acerto}%`, vence].filter(Boolean).join(' · ');
  if (texto === '') return null;
  // `misses` 0: acerto baixo é só o começo da sessão, sem cor de alerta.
  const cor = acerto === null || c.misses === 0 ? 'verde' : corCache(acerto, faixas);
  return { texto: `Cache ${texto}`, cor: cor === 'verde' && vence ? 'amarelo' : cor };
}

// As marcas que roteamento/fila.js põe na barra (test/roteamento-fila.test.js
// confere que são as mesmas da tabela de lá).
export const MARCAS_VALIDAS = Object.freeze(['↑ effort high']);

// O fim da linha: guarda, saúde, marca do roteamento e id da sessão, só quando
// há o que dizer.
function avisos({ guarda, saude, marca, sessao, partes: caixas }) {
  const partes = [];
  // Spec v0.4.0 §8.3: o segmento da guarda (mensagens.segmentoBarra), no
  // fim e só quando há algo a dizer. Texto do código, saneado mesmo assim (S3).
  const g = typeof guarda === 'string' && guarda.length > 0 ? sanear(guarda, GUARDA_MAX) : null;
  if (g) partes.push(g);

  // Spec v0.5.5 §6.B e §6.C: a saúde do PC (`barra` de saude/avisos.js,
  // como "PC: RAM 94%" ou "leve"), antes da marca do roteamento. Rótulos e
  // números do código, saneados mesmo assim, sem os glifos da barra.
  const s = typeof saude === 'string' && saude.length > 0 ? sanear(saude, SAUDE_MAX)?.replace(GLIFOS_BARRA, ' ').trim() : null;
  if (s) partes.push(s);

  // Spec roteamento §7: a marca da sugestão em curso (roteamento/fila.js),
  // sem cor e só da lista fixa.
  if (MARCAS_VALIDAS.includes(marca)) partes.push(marca);

  // v0.7.0 R-B3: o id da sessão (só com a caixa marcada e no formato de
  // idValido), sem rótulo, sem cor e inteiro, no fim.
  if (marcada(caixas, 'sessao') && idValido(sessao)) partes.push(sessao);
  return partes;
}

// A linha de cima: a versão do hadouken e o projeto.
function abertura({ versao, casa, partes: caixas }, entrada) {
  // Só no formato N.N.N; qualquer outra coisa some.
  const comVersao = marcada(caixas, 'versao') && typeof versao === 'string' && VERSAO.test(versao);
  const marcaVersao = comVersao ? `HADOUKEN ${versao}` : null;
  const { nome, daPasta } = marcada(caixas, 'projeto') ? nomeDoProjeto(entrada, casa) : { nome: '' };
  // Na pasta do próprio hadouken, o nome já está no começo da barra.
  const projeto = comVersao && daPasta && /hadouken/i.test(nome) ? null : nome;
  return { marcaVersao, projeto };
}

// Junta as duas linhas com a figura à esquerda; sem cor ou sem espaço, o símbolo
// de uma linha só.
function comMarca(onde, como, ligado, cabe) {
  const comFigura = [`${FIGURA[0]} ${onde}`, `${FIGURA[1]} ${como}`.trimEnd()];
  if (ligado && comFigura.every(cabe)) return comFigura;
  return [`${ligado ? SIMBOLO_COR : SIMBOLO} ${onde}`, como];
}

// Monta as duas linhas. `cor` liga as cores só se for exatamente true. Campo
// ausente ou fora do schema tira o segmento (o modelo vira "—"). `largura` são as
// colunas do terminal: se não couber, saem a figura, o projeto (linha de cima) e a
// barrinha (linha de baixo); número e aviso nunca são cortados. `casa` é a pasta
// do usuário. As
// opções antigas `limites`, `previsao` e `sessoesAtivas` seguem aceitas, sem
// uso. Nunca lança: uma falha interna devolve '' (spec 6.4). Spec §8.3:
// `guarda` (texto de segmentoBarra) vai no fim, saneado; vazio não muda nada.
export function formatarBarra(opcoes) {
  try {
    const dados = opcoes ?? {};
    const { entrada, cor, faixas, partes: caixas, agoraMs, largura } = dados;
    const e = ehObjeto(entrada) ? entrada : {};
    const ligado = cor === true;

    const nome = nomeLimpo(ehObjeto(e.model) ? e.model.display_name : undefined, MAX_MODELO) || SEM_VALOR;
    // A mesma lista que estado.js usa ao gravar a sessão (util.EFFORTS_VALIDOS).
    const effort = effortValido(e.effort);
    const { marcaVersao, projeto } = abertura(dados, e);
    const cache = marcada(caixas, 'cache') ? segmentoCache(e.prompt_cache, faixasCache(faixas), agoraMs) : null;
    const fim = [cache && pinta(cache.texto, cache.cor, ligado), ...avisos(dados)];
    // v0.7.0 B4: sem a caixa do modelo, o effort vai junto.
    const modelo = marcada(caixas, 'modelo') ? [nome, effort && `Effort: ${effort}`].filter(Boolean).join(' · ') : null;

    const cabe = (texto) => !(numeroFinito(largura) && largura > 0) || colunas(texto) <= largura - FOLGA_COLUNAS;
    const junta = (segmentos) => segmentos.filter(Boolean).join(SEPARADOR);
    // Num terminal estreito, a linha que não couber perde o projeto (a de cima)
    // ou a barrinha e o "to auto-compact" (a de baixo).
    const cheiaOuCurta = (monta) => (cabe(monta(true)) ? monta(true) : monta(false));
    // 3 colunas do símbolo com o espaço, que entram depois.
    const recuo = marcaVersao ? '   ' : '';
    const onde = cheiaOuCurta((tudo) => recuo + junta([marcaVersao, modelo, tudo && projeto])).slice(recuo.length);
    const como = cheiaOuCurta((tudo) => {
      const ctx = marcada(caixas, 'ctx') ? segmentoCtx(e.context_window, faixasCtx(faixas), tudo) : null;
      return junta([ctx && pinta(ctx.texto, ctx.cor, ligado), ...fim]);
    });
    return (marcaVersao ? comMarca(onde, como, ligado, cabe) : [onde, como]).filter(Boolean).join('\n');
  } catch {
    return '';
  }
}
