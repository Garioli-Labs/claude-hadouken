import { test } from 'node:test';

// Testes que comparam relógio com um teto: com a suíte inteira em paralelo eles
// mediam a carga da máquina e falhavam sem defeito nenhum. Aqui ficam de fora da
// rodada em paralelo e rodam sozinhos, um arquivo por vez, por
// scripts/testes-de-tempo.mjs (npm test e a CI chamam os dois).
export const MARCA = '[tempo]';
export const testeDeTempo = (nome, fn) => test(`${MARCA} ${nome}`, {
  skip: process.env.HADOUKEN_TEMPO === '1' ? false : 'roda sozinho: node scripts/testes-de-tempo.mjs',
}, fn);
