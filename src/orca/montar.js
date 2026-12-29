import fs from 'node:fs';
import path from 'node:path';

// A pasta do plugin do Orca (v1.1.0), montada na hora de instalar: o que é só
// dele mora em orca/, e as telas e o núcleo são os do VS Code.

const TELAS = ['bola.svg', 'pixel.woff2', 'OFL.txt', 'janela.css', 'janela.js', 'ensina.css', 'ensina.js'];
const PAGINAS = [
  { arquivo: 'index.html', tela: 'limites', css: 'janela.css', js: 'janela.js' },
  { arquivo: 'ensina.html', tela: 'ensina', css: 'ensina.css', js: 'ensina.js' },
];

function trocarUma(texto, de, para) {
  const partes = texto.split(de);
  if (partes.length !== 2) throw new Error(`tela sem o trecho esperado: ${de}`);
  return partes.join(para);
}

// A página do VS Code sem o que só ele entende (CSP com nonce e endereços do
// webview), mais o adaptador. O Orca já fecha a rede da página.
export function paginaDoOrca(html, { tela, css, js }) {
  let t = trocarUma(html, '<meta http-equiv="Content-Security-Policy" content="{{csp}}">\n', '');
  t = trocarUma(t, '{{lang}}', 'en');
  t = trocarUma(t, '<link rel="stylesheet" href="{{css}}">', `<link rel="stylesheet" href="${css}">\n<link rel="stylesheet" href="orca.css">`);
  t = trocarUma(t, '{{bola}}', 'bola.svg');
  t = trocarUma(t, '<body>', `<body data-tela="${tela}">`);
  t = trocarUma(t, '<script nonce="{{nonce}}" src="{{js}}"></script>', `<script src="adaptador.js"></script>\n<script src="${js}"></script>`);
  if (t.includes('{{')) throw new Error('tela com marcador sem valor');
  return t;
}

// Monta em `destino`, que é trocado inteiro. `raiz`: a pasta do plugin.
export function montarPluginOrca({ raiz, destino, versao }) {
  const de = (...p) => path.join(raiz, ...p);
  const telas = path.join(destino, 'telas');
  fs.rmSync(destino, { recursive: true, force: true });
  fs.mkdirSync(telas, { recursive: true });
  const manifesto = JSON.parse(fs.readFileSync(de('orca', 'orca-plugin.json'), 'utf8'));
  fs.writeFileSync(path.join(destino, 'orca-plugin.json'), `${JSON.stringify({ ...manifesto, version: versao }, null, 2)}\n`);
  fs.copyFileSync(de('orca', 'worker.mjs'), path.join(destino, 'worker.mjs'));
  fs.copyFileSync(de('vscode', 'nucleo.cjs'), path.join(destino, 'nucleo.cjs'));
  for (const nome of ['adaptador.js', 'orca.css']) fs.copyFileSync(de('orca', nome), path.join(telas, nome));
  for (const nome of TELAS) fs.copyFileSync(de('vscode', 'janela', nome), path.join(telas, nome));
  for (const p of PAGINAS) fs.writeFileSync(path.join(telas, p.arquivo), paginaDoOrca(fs.readFileSync(de('vscode', 'janela', p.arquivo), 'utf8'), p));
}
