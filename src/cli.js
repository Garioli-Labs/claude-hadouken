import { dirDados } from './base.js';
import { rodarCli } from './comandos.js';
import { descobrirIdioma } from './idioma.js';

// CLI do plugin: `consumo [--json]`, `instalar [--aplicar] [--substituir]
// [--remover]` e `painel instalar`. O shim estável <dirDados>/bin/cli.mjs
// importa este arquivo, então ele roda ao ser carregado; a lógica mora em
// comandos.js, testada em processo. rodarCli escreve, espera a escrita e
// chama process.exit.
descobrirIdioma(dirDados());
await rodarCli(process.argv.slice(2));
