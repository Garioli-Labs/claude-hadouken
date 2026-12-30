import { textos } from '../idioma-textos.js';

// O que a pessoa lê quando instala ou tira o Hadouken do Zed: no instalador e em
// `cli.mjs zed …`.

const T = textos('consumo');

export const consertoZed = () => T('rode node ~/.claude/hadouken/bin/cli.mjs zed instalar');

const MOTIVOS = Object.freeze({
  __proto__: null,
  'sem-zed': () => T('Zed não encontrado neste PC'),
  'nao-instalado': () => T('não está instalado no Zed'),
  'arquivo-ilegivel': () => T('o settings.json ou o tasks.json do Zed está com erro; conserte o arquivo no Zed e tente de novo. Nada foi mudado'),
  'sem-permissao': () => T('não deu para gravar nos arquivos do Zed; feche o Zed e tente de novo'),
  mudou: () => T('o Zed gravou no arquivo ao mesmo tempo; tente de novo'),
  ocupado: () => T('outra instalação está em andamento'),
});
export const motivoZed = (m) => MOTIVOS[m]?.() ?? m;

// Pela paleta de comandos: o Alt+Shift+T do Zed digita uma letra em alguns teclados.
export const comoAbrir = (plataforma = process.platform) => T`Para abrir no Zed: ${plataforma === 'darwin' ? 'Cmd' : 'Ctrl'}+Shift+P, digite task spawn, tecle Enter e escolha Hadouken.`;
export const lenteDesligada = () => T('As lições ao lado do código estão desligadas na sua configuração do Zed ("code_lens": "off"). Para vê-las, troque para "on".');
export const oQueFicou = (arquivos) => T`Você mudou o trecho do Hadouken em ${arquivos.join(', ')}, então ele ficou como está.`;
