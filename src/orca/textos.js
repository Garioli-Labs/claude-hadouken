import { textos } from '../idioma-textos.js';

// O que a pessoa lê quando instala ou tira o Hadouken do Orca: no instalador e
// em `cli.mjs orca …`.

const T = textos('consumo');

export const consertoOrca = () => T('rode node ~/.claude/hadouken/bin/cli.mjs orca instalar');

const MOTIVOS = Object.freeze({
  __proto__: null,
  'sem-orca': () => T('Orca não encontrado neste PC'),
  'orca-fechado': () => T('o Orca está fechado; abra o Orca e tente de novo'),
  'plugins-desligados': () => T('os plugins estão desligados no Orca'),
  'orca-recusou': () => T('o Orca recusou o plugin; atualize o Orca e tente de novo'),
  'nao-instalado': () => T('não está instalado no Orca'),
  tempo: () => T('o Orca demorou a responder'),
  'pasta-presa': () => T('saiu do Orca, mas a pasta dele está em uso; feche o Orca e rode de novo'),
  ocupado: () => T('outra instalação está em andamento'),
});
export const motivoOrca = (m) => MOTIVOS[m]?.() ?? m;

export const textoAprovar = (comando) => [
  T('O Orca pede a sua aprovação antes de ligar o Hadouken. Ele roda código próprio neste PC, com o acesso da sua conta, lê o caminho e o nome dos seus projetos e abre arquivos deles no Orca.'),
  T('Para aprovar, rode com o Orca aberto:'),
  '',
  comando,
].join('\n');
