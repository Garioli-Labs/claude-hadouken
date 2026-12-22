import { ehObjeto } from '../base.js';
import { gravarConfigTravado } from '../config/trava.js';
import { mesmoProjeto, raizDoProjeto } from './projeto.js';

// As recomendações que a pessoa desliga por projeto (práticas herdadas e
// catraca), numa lista de pastas no config.json. O interruptor geral de cada
// uma é item da tabela (config/tabela.js).
export const RECURSOS = Object.freeze({ praticas: 'praticasDesligadas', catraca: 'catracaDesligada' });
const PROJETOS_MAX = 500;
const CAMINHO_MAX = 4_096;

export function projetosDesligados(json, recurso) {
  if (!Object.hasOwn(RECURSOS, recurso) || !ehObjeto(json)) return [];
  const lista = Object.hasOwn(json, RECURSOS[recurso]) ? json[RECURSOS[recurso]] : null;
  if (!Array.isArray(lista)) return [];
  return lista.slice(0, PROJETOS_MAX).filter((p) => typeof p === 'string' && p.length > 0 && p.length <= CAMINHO_MAX);
}

export function desligadoNoProjeto(json, recurso, cwd) {
  const raiz = raizDoProjeto(cwd);
  return raiz !== null && projetosDesligados(json, recurso).some((p) => mesmoProjeto(p, raiz));
}

// Liga ou desliga um recurso no projeto de `cwd`. Devolve o resultado de
// gravarConfigTravado, ou { ok: false, motivo: 'sem-projeto' }.
export function gravarNoProjeto(dir, { recurso, ligar, cwd }, { versao, agoraMs }) {
  const raiz = raizDoProjeto(cwd);
  if (raiz === null || !Object.hasOwn(RECURSOS, recurso)) return { ok: false, motivo: 'sem-projeto' };
  return gravarConfigTravado(dir, { versao, agoraMs }, (json) => {
    const outros = projetosDesligados(json, recurso).filter((p) => !mesmoProjeto(p, raiz));
    const lista = ligar ? outros : [...outros, raiz].slice(-PROJETOS_MAX);
    const { [RECURSOS[recurso]]: _antes, ...resto } = json;
    return lista.length === 0 ? resto : { ...resto, [RECURSOS[recurso]]: lista };
  });
}
