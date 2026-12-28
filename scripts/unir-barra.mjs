// Gera pronto/barra.js: src/barra-da-sessao.js e tudo o que ele importa num
// arquivo só. A barra roda num processo novo a cada atualização, e no Windows
// abrir dezenas de módulos custava mais que o trabalho dela.
//
//   node scripts/unir-barra.mjs      grava de novo (depois de mudar algo em src/)
//
// Cada módulo vira uma função que devolve o que ele exporta e só roda no
// primeiro uso, como o import() que substitui. base.js fica de fora porque
// statusline.js já o carregou. Forma de import ou export não prevista e ciclo
// de imports fazem unir() lançar, nunca sair errado.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENTRADA = 'barra-da-sessao.js';
const EXTERNOS = new Set(['base.js']);
export const SAIDA = 'pronto/barra.js';

const REEXPORT = /^export \{([^}]*)\} from '([^']+)';/gm;
const IMPORT = /^import\s+([^'"]+?)\s+from\s+'([^']+)';/gm;
const FORMA_IMPORT = /^(?:([\w$]+)\s*,?\s*)?(?:\{([\s\S]*)\})?$/;
const EXPORT = /^export (?=(?:const|let|function|class|async function) ([\w$]+))/gm;
const EXPORT_LISTA = /^export \{([^}]*)\};/gm;
const DINAMICO = /\bimport\('(\.[^']+)'\)/g;
// Só a linha que é inteira comentário; menos texto para o Node ler.
const COMENTARIO = /^[ \t]*\/\/.*\n/gm;

export const semComentario = (texto) => texto.replace(COMENTARIO, '');
const nomeSeguro = (prefixo, nome) => `${prefixo}_${nome.replace(/\W/g, '_')}`;
const pares = (lista) => lista.split(',').map((x) => x.trim()).filter(Boolean).map((x) => x.split(/\s+as\s+/));
const leitura = (nome, de) => `get ${nome}() { return ${de}; }`;

export function unir() {
  const importados = new Map();
  const estados = new Map();
  const saida = [];

  function modulo(arquivo) {
    if (EXTERNOS.has(arquivo)) return externo(`../src/${arquivo}`);
    if (estados.get(arquivo) === 'aberto') throw new Error(`ciclo de imports em ${arquivo}`);
    const funcao = nomeSeguro('m', arquivo);
    if (!estados.has(arquivo)) {
      estados.set(arquivo, 'aberto');
      saida.push(escrever(arquivo, funcao));
      estados.set(arquivo, 'pronto');
    }
    return `${funcao}()`;
  }
  function externo(de) {
    importados.set(de, nomeSeguro('n', de));
    return importados.get(de);
  }
  function escrever(arquivo, funcao) {
    const alvo = (de) => (de.startsWith('.') ? modulo(path.posix.join(path.posix.dirname(arquivo), de)) : externo(de));
    const exporta = [];
    const texto = semComentario(fs.readFileSync(path.join(REPO, 'src', arquivo), 'utf8').replaceAll('\r\n', '\n'))
      .replace(REEXPORT, (_, lista, de) => {
        const origem = alvo(de);
        for (const [nome, fora = nome] of pares(lista)) exporta.push(leitura(fora, `${origem}.${nome}`));
        return '';
      })
      .replace(IMPORT, (linha, forma, de) => {
        const m = FORMA_IMPORT.exec(forma);
        if (m === null) throw new Error(`import não previsto em ${arquivo}: ${linha}`);
        const nomes = [...(m[1] ? [`default: ${m[1]}`] : []), ...pares(m[2] ?? '').map((p) => p.join(': '))];
        return `const { ${nomes.join(', ')} } = ${alvo(de)};`;
      })
      .replace(EXPORT, (_, nome) => { exporta.push(leitura(nome, nome)); return ''; })
      .replace(EXPORT_LISTA, (_, lista) => { for (const [nome, fora = nome] of pares(lista)) exporta.push(leitura(fora, nome)); return ''; })
      .replace(DINAMICO, (_, de) => `Promise.resolve().then(() => ${alvo(de)})`)
      .replaceAll('import.meta.url', `new URL('../src/${arquivo}', import.meta.url).href`);
    const sobrou = /^(?:import|export)\b.*/m.exec(texto);
    if (sobrou) throw new Error(`forma não prevista em ${arquivo}: ${sobrou[0]}`);
    const guardado = nomeSeguro('v', arquivo);
    return `// --- ${arquivo}\nlet ${guardado};\nfunction ${funcao}() {\nreturn ${guardado} ??= (() => {\n${texto.trim()}\nreturn { ${exporta.join(', ')} };\n})();\n}`;
  }

  const entrada = modulo(ENTRADA);
  const topo = [...importados].map(([de, nome]) => `import * as ${nome} from '${de}';`).join('\n');
  return `/* eslint-disable */\n// Gerado por scripts/unir-barra.mjs a partir de src/. Não edite: mude src/ e rode o script.\n${topo}\n\n${saida.join('\n\n')}\n\nexport const desenharBarra = (...a) => ${entrada}.desenharBarra(...a);\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  fs.mkdirSync(path.join(REPO, path.dirname(SAIDA)), { recursive: true });
  fs.writeFileSync(path.join(REPO, SAIDA), unir());
}
