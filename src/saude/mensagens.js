import { textos } from '../idioma-textos.js';
import { decimal } from '../util.js';
import { gbInteiro } from './faixas.js';

const T = textos('saude');

// Os textos fixos da saúde (spec v0.5.5 §6.B e §6.C). Ao Claude vai só o
// modo leve: medida do PC e nome de processo nunca entram no contexto dele. Ao usuário, os nomes vão saneados (processos.js) e o texto
// inteiro cabe em 300 caracteres.

export const USUARIO_MAX = 300;
const acao = () => T('/hadouken:saude leve alivia o PC por 4 h; /hadouken:saude mostra o que fechar.');

const hhmm = (ms) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const gbDecimal = (bytes) => decimal(bytes / 1024 ** 3, 1);

export function resumoUsuario(tipo, valor) {
  switch (tipo) {
    case 'ram': return T`RAM do PC em ${valor}%`;
    case 'gpu':
    case 'cpu': return T`${tipo.toUpperCase()} a ${valor} °C`;
    case 'disco': return T`disco com ${gbInteiro(valor)} GB livres`;
    case 'bateria': return T`bateria em ${valor}%, fora da tomada`;
    default: return null;
  }
}

// O resumo e, na RAM vermelha, os aplicativos que mais liberam, até caber.
export function avisoUsuario(resumo, sugestoes = []) {
  const fim = `. ${acao()}`;
  let texto = `hadouken: ${resumo}`;
  let lista = '';
  for (const s of sugestoes) {
    const item = `${s.nome} ${gbDecimal(s.rssBytes)} GB`;
    const nova = lista === '' ? T`; dá para fechar: ${item}` : `${lista}, ${item}`;
    if ((texto + nova + fim).length > USUARIO_MAX) break;
    lista = nova;
  }
  texto = texto + lista + fim;
  return texto.length <= USUARIO_MAX ? texto : texto.slice(0, USUARIO_MAX);
}

// Sessões do Claude paradas (plano v0.5.6, Task 3): só a contagem e a RAM.
export const textoParadas = ({ n, rssBytes }) => (n === 1
  ? T`hadouken: 1 sessão do Claude parada há mais de 30 min ocupa ${gbDecimal(rssBytes)} GB. Fechar libera memória para esta.`
  : T`hadouken: ${n} sessões do Claude paradas há mais de 30 min ocupam ${gbDecimal(rssBytes)} GB. Fechar libera memória para esta.`);

export const linhaModoLeve = (ateMs) =>
  `hadouken: o usuário ligou o modo leve até ${hhmm(ateMs)}, para aliviar este PC. O que mais pesa nele são subagentes em paralelo, Workflow e testes com concorrência alta.`;
export const LINHA_MODO_NORMAL = 'hadouken: o modo leve terminou.';

// Spec §6.F: o aviso único ao usuário quando o teto desliga uma parte.
export const ROTULO_PARTE = Object.freeze({
  get aprendizado() { return T('o aprendizado'); },
  get versao() { return T('a conferência de versões e conflitos'); },
  get previsao() { return T('a previsão de estouro'); },
  get coletor() { return T('o disparo do coletor de saúde'); },
  get 'roteamento-otimizacoes'() { return T('as sugestões do roteamento'); },
  get economia() { return T('o resumo semanal de economia'); },
});
// "fica fora": a frase não depende do gênero do rótulo.
export const linhaTetoDesligado = (nome) => (ROTULO_PARTE[nome]
  ? T`hadouken: lentidão nos hooks; ${ROTULO_PARTE[nome]} fica fora por 24 h, para não atrasar seus prompts. /hadouken:saude mostra os detalhes.`
  : null);
