// As mãos do Ryu soltando o Hadouken, em duas linhas de texto: cada caractere
// vale dois pontos, um em cima do outro (▀ e ▄), na paleta de 256 cores. A
// barra de status só aceita texto e cor, nada de imagem.
// W quimono, R luva, S dedos, B energia, C centro da bola, '.' vazio.
const CORES = { W: 255, R: 160, S: 216, B: 39, C: 195 };
const PONTOS = [
  'WWWRSSS.BBB.',
  'WWRRS..BCCCB',
  'WWRRS..BCCCB',
  'WWWRSSS.BBB.',
];
const FIM = '\x1b[0m';

function celula(cima, baixo) {
  if (cima === '.' && baixo === '.') return ' ';
  if (baixo === '.') return `\x1b[38;5;${CORES[cima]}m▀${FIM}`;
  if (cima === '.') return `\x1b[38;5;${CORES[baixo]}m▄${FIM}`;
  if (cima === baixo) return `\x1b[38;5;${CORES[cima]}m█${FIM}`;
  return `\x1b[38;5;${CORES[cima]};48;5;${CORES[baixo]}m▀${FIM}`;
}

const linha = (y) => [...PONTOS[y]].map((ponto, x) => celula(ponto, PONTOS[y + 1][x])).join('');

export const FIGURA = Object.freeze([linha(0), linha(2)]);
