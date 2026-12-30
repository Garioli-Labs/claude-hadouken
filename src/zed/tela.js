import { textos } from '../idioma-textos.js';

// O desenho do painel do Hadouken no terminal do Zed (v1.2.0): do estado para as
// linhas da tela, sem ler nem gravar nada. Quem lê, grava e ouve o teclado é o
// painel.js.
//
// Tudo que vem de fora (lição escrita pelo Claude, nome de arquivo, rótulo)
// passa por `limpo`: uma sequência de controle nunca chega crua ao terminal.

const T = textos('consumo');

export const ABAS = Object.freeze(['limites', 'config', 'ensina']);
const NOME_DA_ABA = { limites: () => T('Limites'), config: () => T('Configuração'), ensina: () => T('Ensina') };
const GRUPOS = Object.freeze({
  geral: () => T('Geral'), guarda: () => T('Guarda'), barra: () => T('Barra'), alertas: () => T('Alertas'), qualidade: () => T('Qualidade'),
  aprendizado: () => T('Aprendizado'), painel: () => T('Painel'), roteamento: () => T('Roteamento'), protecoes: () => T('Proteções'), saude: () => T('Saúde'),
});
const CONSEQUENCIA = Object.freeze({
  'guarda.interromper': () => T('Desligado: a cota só aparece na barra e o trabalho segue. Ligado: a guarda pergunta ou bloqueia, conforme o ajuste de baixo.'),
  'guarda.perguntar': () => T('Vale com a parada por cota ligada. Desligado: quando a guarda dispara, o despacho é negado e o turno para até você digitar /hadouken:liberar.'),
  'protecoes.sessaoFilha': () => T('Desligado: o Claude pode abrir outra sessão claude mesmo com a guarda disparada. Só vale com a parada por cota ligada.'),
  'protecoes.arquivos': () => T('Desligado: o Claude pode editar a configuração do hadouken e a do Claude Code.'),
  'protecoes.hooks': () => T('Desligado: mudança de ganchos, plugins e disableAllHooks nas configurações vale na hora.'),
  'protecoes.agenda': () => T('Desligado: tarefa agendada, loop e rotina podem pedir liberar e aprender.'),
});
const FEIXES = [['h5', () => T('Sessão (5h)')], ['d7', () => T('Semana (todos os modelos)')], ['fable', () => T('Semana (Fable)')]];
const LARGURA_MAX = 100;
const LARGURA_MIN = 24;
const ALTURA_MIN = 8;

const SGR = (codigo) => (s) => `\x1b[${codigo}m${s}\x1b[0m`;
const negrito = SGR('1');
const fraco = SGR('2');
const azul = SGR('1;38;5;33');
const ciano = SGR('38;5;39');
const amarelo = SGR('33');
const vermelho = SGR('1;31');
const naFaixa = SGR('1;38;5;231;48;5;26');
const SIMBOLO = `\x1b[38;5;25m≡\x1b[38;5;26m≡\x1b[38;5;33m≡\x1b[38;5;39m◉\x1b[0m`;

// Controles, e as marcas que invertem o sentido do texto ou não ocupam lugar.
const PERIGOSO = /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g; // eslint-disable-line no-control-regex
export const limpo = (s) => String(s ?? '').replace(PERIGOSO, ' ').replace(/ {2,}/g, ' ').trim();
const cortar = (s, max) => { const letras = [...s]; return letras.length <= max ? s : `${letras.slice(0, Math.max(0, max - 1)).join('')}…`; };

// Quebra em palavras; palavra maior que a linha (um caminho) é partida.
export function quebrar(texto, largura) {
  const linhas = [];
  let atual = '';
  for (let palavra of limpo(texto).split(' ')) {
    while ([...palavra].length > largura) {
      if (atual !== '') linhas.push(atual);
      atual = '';
      linhas.push([...palavra].slice(0, largura).join(''));
      palavra = [...palavra].slice(largura).join('');
    }
    if (atual === '') atual = palavra;
    else if ([...atual].length + 1 + [...palavra].length <= largura) atual += ` ${palavra}`;
    else { linhas.push(atual); atual = palavra; }
  }
  if (atual !== '' || linhas.length === 0) linhas.push(atual);
  return linhas;
}

function medidor(pct, largura, urgencia) {
  const cheios = Math.round((Math.min(100, Math.max(0, pct ?? 0)) / 100) * largura);
  const cor = { atencao: amarelo, urgente: vermelho }[urgencia] ?? ciano;
  return cor('█'.repeat(cheios)) + fraco('░'.repeat(largura - cheios));
}
const urgenciaDe = (pct) => (pct === null || pct < 75 ? 'calma' : pct < 90 ? 'atencao' : 'urgente');
const avisoDe = (urgencia) => ({ atencao: ` · ${T('perto do limite')}`, urgente: ` · ${T('acima do limite')}` })[urgencia] ?? '';

// O texto depois do rótulo, nas linhas "**…:**" da dica do painel, na ordem dos
// feixes; o plano sem a janela de 5 h manda só as duas últimas. A porcentagem do
// começo já está ao lado do rótulo.
function detalhes(dica) {
  const lidas = String(dica ?? '').split('\n\n').map((l) => /^\*\*[^*]+:\*\* (?:\d+%(?: · |$))?(.*)$/.exec(l)?.[1]).filter((x) => x !== undefined);
  return Object.fromEntries(FEIXES.slice(-lidas.length || FEIXES.length).map(([chave], i) => [chave, lidas[i]]));
}

const hhmm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function limites({ estado }, largura) {
  const l = [];
  const barra = Math.min(30, largura - 2);
  const textoDe = detalhes(estado.painel.dica);
  for (const [chave, rotulo] of FEIXES) {
    // Com leitura e sem a chave h5, o plano não tem a janela de 5 h (Ultra).
    if (chave === 'h5' && estado.painel.pcts && estado.painel.pcts.h5 === undefined) continue;
    const pct = typeof estado.painel.pcts?.[chave] === 'number' ? estado.painel.pcts[chave] : null;
    const urgencia = urgenciaDe(pct);
    l.push(`${negrito(rotulo())}  ${pct === null ? '—' : `${pct}%`}${avisoDe(urgencia)}`, medidor(pct, barra, urgencia));
    const detalhe = textoDe[chave] ?? T('sem leitura');
    l.push(...(detalhe === '' ? [] : quebrar(detalhe, largura).map(fraco)), '');
  }
  const s = estado.saude;
  if (s === null) return l;
  l.push(azul(T('PC agora')));
  if (s.medidas.length === 0) l.push(...quebrar(T('A leitura do PC vem com o Claude Code aberto, que o lê a cada minuto.'), largura).map(fraco));
  for (const m of s.medidas) l.push(`${limpo(m.rotulo)}  ${limpo(m.valor)}${avisoDe(m.urgencia)}`, ...(typeof m.pct === 'number' ? [medidor(m.pct, barra, m.urgencia)] : []));
  if (s.sugestoes.length > 0) l.push('', ...quebrar(`${T('Fechar libera memória (quem fecha é você):')} ${s.sugestoes.map((a) => `${a.nome} ${(a.rssBytes / 1024 ** 3).toFixed(1)} GB`).join(' · ')}`, largura));
  l.push('', s.leve && s.ateMs !== null ? T`Modo leve até ${hhmm(s.ateMs)}: o Claude trabalha em série.` : T('Modo normal.'));
  return l;
}

const comUnidade = (v, i) => `${v}${i.unidade ? (i.unidade === '%' ? '%' : ` ${i.unidade}`) : ''}`;
export function valorDe(i, v = i.valor) {
  if (i.tipo === 'booleano') return v ? T('ligado') : T('desligado');
  return i.tipo === 'opcao' ? limpo(i.opcoes[v] ?? v) : comUnidade(v, i);
}

// Os ajustes na ordem dos grupos: é a ordem do cursor.
export const ajustes = (estado) => Object.keys(GRUPOS).flatMap((g) => (estado?.config?.itens ?? []).filter((i) => i.grupo === g && ['booleano', 'inteiro', 'opcao'].includes(i.tipo)));

function sobreOAjuste(i, largura) {
  const partes = [T`Padrão: ${valorDe(i, i.padrao)}`];
  if (i.tipo === 'inteiro') partes.push(T`de ${i.min} a ${comUnidade(i.max, i)}`);
  if (i.aperto !== null) partes.push(T`o aprendizado apertou para ${comUnidade(i.aperto, i)}`);
  return [partes.join(' · '), ...(CONSEQUENCIA[i.id] ? quebrar(CONSEQUENCIA[i.id](), largura) : [])].map((x) => fraco(cortar(x, largura)));
}

function config({ estado, ui }, largura, altura) {
  const itens = ajustes(estado);
  const escolhido = itens.find((i) => i.id === ui.ajuste) ?? itens[0];
  if (escolhido === undefined) return [T('Não deu para ler a configuração.')];
  const lista = [];
  let linhaDoCursor = 0;
  for (const [n, i] of itens.entries()) {
    if (i.grupo !== itens[n - 1]?.grupo) lista.push(...(n === 0 ? [] : ['']), azul(GRUPOS[i.grupo]()));
    const nele = i === escolhido;
    if (nele) linhaDoCursor = lista.length;
    const valor = nele && ui.editando !== null ? `${ui.editando}▏` : valorDe(i);
    const rotulo = cortar(limpo(i.rotulo), Math.max(8, largura - 4 - [...valor].length));
    const mudou = i.valor !== i.padrao;
    const espaco = ' '.repeat(Math.max(2, Math.min(46, largura - [...valor].length) - 2 - [...rotulo].length));
    lista.push(nele ? `${ciano('❯')} ${negrito(rotulo)}${espaco}${azul(valor)}` : `  ${rotulo}${espaco}${mudou ? ciano(valor) : fraco(valor)}`);
  }
  const pe = ['', ...sobreOAjuste(escolhido, largura)];
  return [...janelaDe(lista, linhaDoCursor, Math.max(3, altura - pe.length)), ...pe];
}

// A parte da lista que cabe, com o cursor perto do meio.
function janelaDe(linhas, cursor, altura) {
  if (linhas.length <= altura) return linhas;
  const de = Math.min(Math.max(0, cursor - Math.floor(altura / 2)), linhas.length - altura);
  return linhas.slice(de, de + altura);
}

const trecho = (rotulo, texto, marca, cor, largura) => (texto === null || texto === '' ? [] : [
  '', negrito(rotulo), ...String(texto).split('\n').slice(0, 6).map((l) => cor(cortar(`${marca} ${l.replace(/\t/g, '  ').replace(PERIGOSO, ' ')}`, largura))),
]);

function ensina({ licoes, ui }, largura, altura) {
  if (licoes === null) return quebrar(T('Abra este painel pela pasta de um projeto para as lições aparecerem.'), largura);
  if (licoes.length === 0) return quebrar(T('Nada novo para ensinar agora. Quando uma prática mudar o seu código, ela aparece aqui e ao lado dele.'), largura);
  const escolhida = licoes.find((l) => l.chave === ui.licao) ?? licoes[0];
  const n = licoes.indexOf(escolhida);
  const lista = licoes.map((l, k) => (k === n ? `${ciano('❯')} ${negrito(cortar(limpo(l.nome), largura - 2))}` : `  ${cortar(limpo(l.nome), largura - 2)}`));
  const corpo = [
    '', fraco(cortar(limpo(ondeFica(escolhida)), largura)), ...quebrar(escolhida.porque, largura),
    ...trecho(T('Antes'), escolhida.antes, '-', fraco, largura), ...trecho(T('Depois'), escolhida.depois, '+', ciano, largura),
    ...(escolhida.naoVale ? ['', negrito(T('Quando não vale')), ...quebrar(escolhida.naoVale, largura)] : []),
    '', negrito(T('De onde vem')), ...quebrar(escolhida.fonte, largura),
  ];
  return [...janelaDe(lista, n, Math.max(1, Math.min(5, altura - corpo.length))), ...corpo];
}
const ondeFica = (l) => (l.linha === null ? l.arquivo : `${l.arquivo}:${l.linha}`);

function atalhos({ ui, estado }) {
  if (estado === null) return [T('u tenta de novo'), T('q fecha')];
  if (ui.editando !== null) return [T('Enter grava'), T('Esc cancela')];
  const daAba = {
    limites: () => [T('u lê o uso agora'), ...({ ligar: [T('l liga o modo leve por 4 h')], desligar: [T('l volta ao normal')] }[estado?.saude?.acaoLeve] ?? [])],
    config: () => [T('↑↓ escolhe'), T('PgUp/PgDn pula de grupo'), T('Enter muda'), T('p volta ao padrão'), T('z desfaz')],
    ensina: () => [T('↑↓ escolhe'), T('Enter abre no código'), T('s já sei essa'), T('z desfaz'), T('t revê as que já sei')],
  }[ui.aba]();
  return [T('←→ troca de aba'), ...daAba, T('q fecha')];
}

// Junta os atalhos em linhas, sem partir nenhum no meio.
function emLinhas(partes, largura) {
  const linhas = [];
  for (const p of partes) {
    const junto = linhas.length === 0 ? null : `${linhas.at(-1)} · ${p}`;
    if (junto !== null && [...junto].length <= largura) linhas[linhas.length - 1] = junto;
    else linhas.push(cortar(p, largura));
  }
  return linhas;
}

function corpoDe(tela, largura, altura) {
  if (tela.estado === null) return quebrar(T('Abra uma sessão do Claude Code neste PC para o painel começar.'), largura);
  return { limites, config, ensina }[tela.ui.aba](tela, largura, altura);
}

// `tela`: { estado, licoes, versao, ui }. Devolve no máximo `linhas` linhas.
export function desenhar(tela, { colunas, linhas }) {
  const largura = Math.max(LARGURA_MIN, Math.min(LARGURA_MAX, colunas - 2));
  const abas = ABAS.map((a) => (a === tela.ui.aba ? naFaixa(` ${NOME_DA_ABA[a]()} `) : ` ${NOME_DA_ABA[a]()} `)).join(' ');
  const topo = [`${SIMBOLO} ${negrito('HADOUKEN')}${tela.versao === null ? '' : ` ${tela.versao}`}`, abas, ''];
  const aviso = tela.ui.aviso === null ? [] : quebrar(tela.ui.aviso.texto, largura).map(tela.ui.aviso.erro ? vermelho : amarelo);
  const pe = ['', ...aviso, ...emLinhas(atalhos(tela), largura).map(fraco)];
  const altura = Math.max(ALTURA_MIN, linhas) - topo.length - pe.length;
  const corpo = corpoDe(tela, largura, altura).slice(0, Math.max(1, altura));
  return [...topo, ...corpo, ...pe].slice(0, linhas).map((l) => ` ${l}`);
}
