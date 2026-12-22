import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Junta o medidor num arquivo só, para o repositório da pessoa não depender
// do Hadouken. Cada módulo vira uma função que devolve o que exporta, então
// nomes iguais em módulos diferentes não brigam. Os módulos daqui só usam
// `import { … } from './x.js'`, `import … from 'node:…'` e `export` na frente
// da declaração ou `export { … } from`; outra forma faz embutir() lançar.
const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const MARCA_CI = 'Gerado por /hadouken:catraca-ci';
const IMPORT = /^import (.+?) from '(.+?)';\r?\n/gm;
const REEXPORT = /^export \{ (.+?) \} from '(.+?)';\r?\n/gm;
const EXPORT = /^export (?=(?:const|let|function|class|async function) ([\w$]+))/gm;

const apelido = (arquivo) => `m_${path.basename(arquivo, '.js').replace(/\W/g, '_')}`;
const nomes = (chaves) => chaves.split(',').map((n) => n.trim()).filter(Boolean).map((n) => n.replace(/\s+as\s+/, ': ')).join(', ');

function modulo(arquivo, doNode, prontos, saida) {
  if (prontos.has(arquivo)) {
    if (prontos.get(arquivo) === false) throw new Error(`ciclo em ${arquivo}`);
    return;
  }
  prontos.set(arquivo, false);
  const exporta = [];
  let texto = fs.readFileSync(path.join(AQUI, arquivo), 'utf8').replaceAll('\r\n', '\n');
  const local = (de) => {
    if (!/^\.\/[\w-]+\.js$/.test(de)) throw new Error(`import fora da catraca em ${arquivo}: ${de}`);
    modulo(de.slice(2), doNode, prontos, saida);
    return apelido(de);
  };
  texto = texto.replace(REEXPORT, (_, chaves, de) => {
    const m = local(de);
    for (const n of chaves.split(',').map((c) => c.trim())) exporta.push(`${n}: ${m}.${n}`);
    return '';
  });
  texto = texto.replace(IMPORT, (linha, chaves, de) => {
    if (de.startsWith('node:')) {
      doNode.add(linha.trim());
      return '';
    }
    return `const { ${nomes(chaves.replace(/^\{|\}$/g, ''))} } = ${local(de)};\n`;
  });
  texto = texto.replace(EXPORT, (_, nome) => { exporta.push(nome); return ''; });
  if (/^(?:import|export)\b/m.test(texto)) throw new Error(`forma de import ou export não prevista em ${arquivo}`);
  saida.push(`// --- ${arquivo}\nconst ${apelido(arquivo)} = (() => {\n${texto.trimEnd()}\nreturn { ${exporta.join(', ')} };\n})();`);
  prontos.set(arquivo, true);
}

export function embutir() {
  const doNode = new Set(["import path from 'node:path';", "import { fileURLToPath } from 'node:url';"]);
  const saida = [];
  modulo('ci.js', doNode, new Map(), saida);
  return `/* eslint-disable */
// ${MARCA_CI}. Não edite: rode o comando de novo para atualizar.
// Mede JS e TS sem dependências e compara com base.json. Uso:
//   node .catraca/medir.mjs            confere
//   node .catraca/medir.mjs --gravar   aceita a medida de agora como base
${[...doNode].sort().join('\n')}

${saida.join('\n\n')}

process.exitCode = m_ci.principal(path.dirname(path.dirname(fileURLToPath(import.meta.url))), process.argv.slice(2));
`;
}

export const WORKFLOW = `# ${MARCA_CI}. Enquanto esta linha existir, o comando atualiza este arquivo.
name: Catraca de qualidade
on:
  pull_request:
  merge_group:
permissions:
  contents: read
jobs:
  catraca:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 2
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 24
      - run: node .catraca/medir.mjs
`;
