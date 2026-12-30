// JSON com comentários e vírgula sobrando, como o Zed aceita no settings.json e
// no tasks.json (v1.2.0). O arquivo é da pessoa: aqui se põe e se tira um trecho,
// e o resto fica byte a byte como estava.

const ABRE = { '[': ']', '{': '}' };

// Onde acaba o comentário que começa em `i`, ou -1 se ali não começa um.
function fimDoComentario(texto, i) {
  const abre = texto.slice(i, i + 2);
  if (abre !== '//' && abre !== '/*') return -1;
  const fim = abre === '//' ? texto.indexOf('\n', i) : texto.indexOf('*/', i + 2);
  if (fim === -1) return texto.length;
  return abre === '//' ? fim : fim + 2;
}

// A aspa que fecha o texto aberto em `i`.
function fimDoTexto(texto, i) {
  let n = i + 1;
  while (n < texto.length && texto[n] !== '"') n += texto[n] === '\\' ? 2 : 1;
  return n;
}

// O mesmo texto, com cada comentário e cada vírgula sobrando trocados por
// espaços: as posições continuam valendo no original.
function soJson(texto) {
  const letras = texto.split('');
  const limpar = (de, ate) => { for (let i = de; i < ate; i += 1) if (letras[i] !== '\n' && letras[i] !== '\r') letras[i] = ' '; };
  let virgula = -1; // a última, enquanto nada veio depois dela
  if (texto.startsWith('\ufeff')) letras[0] = ' ';
  for (let i = 0; i < texto.length; i += 1) {
    const c = texto[i];
    const ate = fimDoComentario(texto, i);
    if (c === '"') {
      virgula = -1;
      i = fimDoTexto(texto, i);
    } else if (ate !== -1) {
      limpar(i, ate);
      i = ate - 1;
    } else if (c === ',') virgula = i;
    else if (c === ']' || c === '}') {
      if (virgula !== -1) letras[virgula] = ' ';
      virgula = -1;
    } else if (!/\s/.test(c)) virgula = -1;
  }
  return letras.join('');
}

// { ok, valor }: `ok` falso quando nem o Zed leria. Vazio vale undefined.
export function lerJsonc(texto) {
  const json = soJson(texto);
  if (json.trim() === '') return { ok: true, valor: undefined };
  try { return { ok: true, valor: JSON.parse(json) }; } catch { return { ok: false }; }
}

// Põe `trecho` como primeiro item da lista (ou do objeto) do arquivo. `abre`:
// '[' ou '{'. null quando o arquivo é de outra forma.
export function inserir(texto, trecho, abre) {
  const lido = lerJsonc(texto);
  if (!lido.ok) return null;
  const fim = texto.includes('\r\n') ? '\r\n' : '\n';
  const novo = trecho.split('\n').join(`${fim}  `);
  if (lido.valor === undefined) return `${texto}${texto === '' || texto.endsWith('\n') ? '' : fim}${abre}${fim}  ${novo}${fim}${ABRE[abre]}${fim}`;
  const onde = soJson(texto).search(/\S/);
  if (texto[onde] !== abre) return null;
  const vazio = Object.keys(lido.valor).length === 0;
  return `${texto.slice(0, onde + 1)}${fim}  ${novo}${vazio ? fim : ','}${texto.slice(onde + 1)}`;
}

// Tira o trecho que inserir pôs. null quando ele não está lá como foi escrito.
export function tirar(texto, trecho) {
  const fim = texto.includes('\r\n') ? '\r\n' : '\n';
  const novo = trecho.split('\n').join(`${fim}  `);
  const de = texto.indexOf(novo);
  if (de === -1 || texto.indexOf(novo, de + 1) !== -1) return null;
  const inicio = de - (/\r?\n[ \t]*$/.exec(texto.slice(0, de))?.[0].length ?? 0);
  const resto = texto.slice(de + novo.length).replace(/^[ \t]*,/, '');
  const saida = texto.slice(0, inicio) + resto;
  // Um trecho igual dentro de um comentário, por exemplo, não é o nosso.
  return lerJsonc(saida).ok && JSON.stringify(lerJsonc(saida).valor) !== JSON.stringify(lerJsonc(texto).valor) ? saida : null;
}
