// Regras de nome em JS. `\p{…}` numa regex literal impede um Node sem ICU de
// carregar o módulo; montada aqui, ela tem reserva por faixa de caracteres.
const RESERVA = '\\u00aa-\\u1fff\\u2071-\\u2fff\\u3001-\\ufefe';

function montar(fonte, marcas) {
  try {
    return new RegExp(fonte(String.raw`\p{ID_Start}`, String.raw`\p{ID_Continue}\u200c\u200d`), `${marcas}u`);
  } catch {
    return new RegExp(fonte(`A-Za-z${RESERVA}`, `\\w\\u200c\\u200d${RESERVA}`), marcas);
  }
}

const ESCAPE = '\\\\u(?:[\\da-fA-F]{4}|\\{[\\da-fA-F]+\\})';

export const NOME = montar((comeco, resto) => `(?:[${comeco}$_]|${ESCAPE})(?:[${resto}$]|${ESCAPE})*`, 'y');
export const NOME_JSX = montar((comeco, resto) => `[${comeco}$_][${resto}$\\-]*`, 'y');
export const COMECA_NOME = montar((comeco) => `^[${comeco}$_]`, '');
