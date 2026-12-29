// Os textos da barra em cada idioma (v1.0.0), num lugar só: a barra, e os avisos
// da guarda e da saúde que chegam a ela. Folha sem import, porque a barra e os
// ganchos a carregam a cada chamada.

const doisDigitos = (n) => String(n).padStart(2, '0');
const DIAS = Object.freeze(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']);

export const QUANDO_PT = Object.freeze({
  hoje: 'hoje', amanha: 'amanhã', ontem: 'ontem',
  dia: (d) => DIAS[d.getDay()],
  data: (d) => `${DIAS[d.getDay()]} ${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}`,
});

const PT = Object.freeze({
  modelo: 'Modelo',
  esforco: 'Esforço',
  esforcos: Object.freeze({ low: 'baixo', medium: 'médio', high: 'alto', xhigh: 'muito alto', max: 'máximo' }),
  projeto: 'Projeto',
  contexto: 'Contexto',
  ateCompactar: 'até auto-compactar',
  livre: 'livre',
  cache: 'Cache',
  vencido: 'vencido',
  regrava: 'regrava',
  venceEm: (min) => `vence em ${min} min`,
  marcas: Object.freeze({ '↑ effort high': '↑ esforço alto' }),
  guarda: Object.freeze({
    semGuarda: 'sem guarda nesta sessão',
    desligada: 'guarda desligada',
    erro: 'guarda com erro',
    semLeitura: 'guarda sem leitura',
    guarda: 'guarda',
    ilegivel: 'ilegível',
    liberadaAte: 'liberada até',
    semOrigem: 'liberação sem origem',
    despachos: (n, max, horas) => `Fable ${n}/${max} em ${horas}h`,
    semLeituraFable: 'sem leitura oficial',
    semanaFable: 'semana Fable',
    leituraDe: (idade) => `(leitura de ${idade})`,
  }),
  saude: Object.freeze({ disco: 'disco', bateria: 'bateria', leve: 'leve' }),
  quando: QUANDO_PT,
});

const MESES_EN = Object.freeze(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

const DIAS_EN = Object.freeze(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);

const EN = Object.freeze({
  modelo: 'Model',
  esforco: 'Effort',
  esforcos: Object.freeze({ low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' }),
  projeto: 'Project',
  contexto: 'Context',
  ateCompactar: 'to auto-compact',
  livre: 'left',
  cache: 'Cache',
  vencido: 'expired',
  regrava: 'rewrites',
  venceEm: (min) => `expires in ${min} min`,
  marcas: Object.freeze({ '↑ effort high': '↑ effort high' }),
  guarda: Object.freeze({
    semGuarda: 'no guard in this session',
    desligada: 'guard off',
    erro: 'guard error',
    semLeitura: 'guard has no reading',
    guarda: 'guard',
    ilegivel: 'unreadable',
    liberadaAte: 'released until',
    semOrigem: 'release of unknown origin',
    despachos: (n, max, horas) => `Fable ${n}/${max} in ${horas}h`,
    semLeituraFable: 'no official reading',
    semanaFable: 'Fable week',
    leituraDe: (idade) => `(read ${idade} ago)`,
  }),
  saude: Object.freeze({ disco: 'disk', bateria: 'battery', leve: 'light' }),
  quando: Object.freeze({
    hoje: 'today', amanha: 'tomorrow', ontem: 'yesterday',
    dia: (d) => DIAS_EN[d.getDay()],
    data: (d) => `${DIAS_EN[d.getDay()]} ${MESES_EN[d.getMonth()]} ${d.getDate()}`,
  }),
});

export const textosDaBarra = (idioma) => (idioma === 'pt' ? PT : EN);
