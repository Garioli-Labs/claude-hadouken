// A linha `Ensina:` que o Claude escreve e o trecho de código de uma edição
// (v1.0.0). Só funções puras.

export const PORQUE_MAX = 400;
const TRECHO_LINHAS = 12;
const COLUNAS_MAX = 200;
const ANTES_DA_MUDANCA = 2;
const ARQUIVO_MAX = 300;
const TEXTO_MAX = 2_000; // do que o Claude escreveu num campo, antes de limpar
const JUNTAR = 3;

// Lista, citação, negrito ou crase em volta da linha não atrapalham.
const LINHA = /^[\s>*_`-]*Ensina:[\s*_`]*([a-z0-9-]{2,60})[\s`*]*\|([^|]+)\|(.+)$/;
const COM_NUMERO = /^(.*?)(?::(\d{1,7})(?:-\d+)?)?$/;
// Sem expressão regular no fim do texto: num campo de muitos espaços, ela custaria
// o quadrado do tamanho.
const MARCACAO = /[\s`*_]/;
function semMarcacao(texto) {
  const t = texto.trim().slice(0, TEXTO_MAX);
  let de = 0;
  let ate = t.length;
  while (de < ate && MARCACAO.test(t[de])) de += 1;
  while (ate > de && MARCACAO.test(t[ate - 1])) ate -= 1;
  return t.slice(de, ate);
}

export function linhasEnsina(texto) {
  return texto.split(/\r?\n/).flatMap((l) => {
    const m = LINHA.exec(l);
    if (m === null) return [];
    const [, arquivo, numero] = COM_NUMERO.exec(semMarcacao(m[2]));
    const porque = semMarcacao(m[3]).slice(0, PORQUE_MAX);
    return arquivo === '' || arquivo.length > ARQUIVO_MAX || porque === '' ? [] : [{ id: m[1], arquivo, perto: numero === undefined ? null : Number(numero), porque }];
  });
}

const cortar = (linhas, de = 0) => linhas.slice(de, de + TRECHO_LINHAS).map((l) => l.slice(0, COLUNAS_MAX)).join('\n');

// Um bloco do diff em mudanças: linhas trocadas com até JUNTAR iguais no meio
// contam como uma só. Cada uma leva as linhas do lado velho e do novo, com duas
// iguais antes para situar.
function mudancasDoBloco(arquivo, bloco) {
  if (!Array.isArray(bloco?.lines) || !Number.isSafeInteger(bloco.newStart)) return [];
  const linhas = bloco.lines.filter((l) => typeof l === 'string' && !l.startsWith('\\'));
  const trocadas = linhas.flatMap((l, i) => (/^[+-]/.test(l) ? [i] : []));
  const grupos = [];
  for (const i of trocadas) {
    const g = grupos.at(-1);
    if (g !== undefined && i - g.ate <= JUNTAR + 1) g.ate = i;
    else grupos.push({ de: i, ate: i });
  }
  const semAntesDe = (i, tirar) => linhas.slice(0, i).filter((l) => !l.startsWith(tirar)).length;
  const novasAntesDe = (i) => semAntesDe(i, '-');
  return grupos.map(({ de, ate }) => {
    const comeco = Math.max(0, de - ANTES_DA_MUDANCA);
    const lado = (tirar) => linhas.slice(comeco, ate + 1).filter((l) => !l.startsWith(tirar)).map((l) => l.slice(1));
    const velhas = lado('+');
    const novas = lado('-');
    return {
      arquivo, linha: bloco.newStart + novasAntesDe(de), inicio: bloco.newStart + novasAntesDe(comeco), velhas, novas,
      velhaFim: bloco.oldStart + semAntesDe(ate + 1, '+'), saldo: novas.length - velhas.length,
    };
  });
}

// O resultado de Edit ou Write (toolUseResult) em mudanças { arquivo, linha,
// inicio, velhas, novas, velhaFim, saldo }. `linha` é a primeira trocada;
// `inicio`, a primeira mostrada; `velhaFim`, a linha seguinte à mudança no
// arquivo de antes, e `saldo`, quantas linhas ela somou. Arquivo criado tem
// velhas null.
export function mudancasDaEdicao(resultado) {
  if (typeof resultado?.filePath !== 'string') return [];
  const arquivo = resultado.filePath;
  if (resultado.type === 'create' && typeof resultado.content === 'string') {
    return [{ arquivo, linha: 1, inicio: 1, velhas: null, novas: resultado.content.split(/\r?\n/) }];
  }
  const blocos = Array.isArray(resultado.structuredPatch) ? resultado.structuredPatch : [];
  return blocos.flatMap((b) => mudancasDoBloco(arquivo, b));
}

// Uma mudança anterior do mesmo arquivo, onde ela está depois das novas: o que
// entrou ou saiu acima dela a empurra.
export function deslocar(mudanca, novas) {
  const anda = novas.filter((n) => mudanca.linha >= n.velhaFim).reduce((soma, n) => soma + n.saldo, 0);
  return anda === 0 || Number.isNaN(anda) ? mudanca : { ...mudanca, linha: mudanca.linha + anda, inicio: mudanca.inicio + anda };
}

const distancia = (m, linha) => Math.max(m.inicio - linha, linha - (m.inicio + m.novas.length - 1), 0);

// O trecho de que a lição fala, ou null: a mudança mais perto do número que ela
// cita, e a mais recente no empate ou sem número. Numa mudança maior que o teto,
// o recorte dos dois lados acompanha a linha citada.
export function trechoCitado(mudancas, perto) {
  const m = mudancas.reduce((melhor, x) => (melhor !== null && perto !== null && distancia(x, perto) > distancia(melhor, perto) ? melhor : x), null);
  if (m === null) return null;
  const alvo = perto === null ? m.linha : perto;
  const recuo = (linhas) => Math.max(0, Math.min(alvo - m.inicio - ANTES_DA_MUDANCA, linhas.length - TRECHO_LINHAS));
  const de = recuo(m.novas);
  return { arquivo: m.arquivo, linha: de === 0 ? m.linha : m.inicio + de + ANTES_DA_MUDANCA, inicio: m.inicio + de, antes: m.velhas === null ? null : cortar(m.velhas, recuo(m.velhas)), depois: cortar(m.novas, de) };
}
