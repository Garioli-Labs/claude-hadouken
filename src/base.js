import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// O pouco que o caminho curto da barra precisa antes do gate (spec 8.2):
// leitura do stdin (lerStdin, desde a v0.2.0), diretório de dados e
// validador de id de sessão, mais o validador de
// instante que os dados em disco usam. Fica fora de estado.js para que a
// barra de uma sessão não registrada não carregue a camada de estado inteira;
// estado.js reexporta os três. Com o diretório de dados vêm o teste de
// caminho absoluto completo que ele aplica a HADOUKEN_HOME (absolutoCompleto,
// que executavel.js reexporta) e a origem da pasta (origemDados, para o
// instalador). Moram aqui também as partes da escrita atômica
// que estado.js, shim.js e configuracao.js dividem (a varredura limitada de
// temporários varrerTmpVelhos, a política de retentativa do rename e quatro
// ajudantes pequenos; nada disso é reexportado): o caminho curto nunca as
// chama, e node:fs já vem carregado por ativas.js, então elas não pesam na
// barra de uma sessão não registrada.
//
// fs é usado pelo objeto padrão de node:fs, nunca desestruturado: os testes
// trocam métodos nesse objeto (opendirSync e lstatSync para contar a
// varredura, entre outros), e uma cópia feita no import não veria a troca.
//
// os.homedir é chamado pelo objeto padrão de node:os, nunca desestruturado:
// os testes de "sem home" trocam os.homedir nesse objeto, e uma cópia feita
// no import não veria a troca (dirDados devolveria o ~/.claude/hadouken de
// verdade de quem roda os testes).

// Tolerância para relógio adiantado: um `at` até 5 min no futuro ainda vale.
const FUTURO_MAX_MS = 5 * 60_000;
// Um instante ISO tem 24 caracteres; texto maior que isto nem vai ao Date.parse.
const MAX_AT_CHARS = 64;
const ID_SESSAO = /^[A-Za-z0-9_-]{1,64}$/;

// Casa única de ajudantes que se repetiam pelo plugin (revisão final de
// qualidade; test/casa-unica.test.js barra cópia nova). base.js não importa
// nada do plugin: configuracao.js e o caminho curto da barra e dos hooks
// os usam sem carregar mais nada.
//
// Número de verdade e finito: nunca NaN, ±Infinity nem texto numérico.
export const numeroFinito = (n) => typeof n === 'number' && Number.isFinite(n);
// Objeto de verdade: nem null, nem lista. É a pergunta de toda leitura de JSON.
export const ehObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// Hora, minuto, dia e mês com dois dígitos.
export const dois = (n) => String(n).padStart(2, '0');
// Faixa em que new Date(ms) é válido (±8,64e15 ms, a do ECMAScript).
export const DATA_MAX_MS = 8.64e15;
// Código de um erro de sistema (`e.code` em texto) ou `padrao`, para os
// motivos internos de escrita e rename. O /consumo tem outro, de lista
// fechada, que nunca devolve código fora dela (consumo.js, codigoErro).
export const codigoErro = (e, padrao) => (typeof e?.code === 'string' ? e.code : padrao);
// Soma de duas contagens inteiras seguras e não negativas que para em
// Number.MAX_SAFE_INTEGER: acima disso o número deixa de ser exato, e o
// --json do /consumo sairia com um inteiro que não é seguro (revisão final
// de segurança, nota do juntarSomas). Abaixo do limite a soma é exata.
export const somaSegura = (a, b) => Math.min(a + b, Number.MAX_SAFE_INTEGER);

const WIN = process.platform === 'win32';
// Caminho completo no Windows: com letra de unidade (C:\ ou C:/) ou UNC com
// servidor e compartilhamento (\\servidor\compartilhamento, barras \ ou /).
// Revisão final de segurança, M-B: um UNC só com servidor (\\x, //x, \\x\) o
// path.win32 resolve contra a unidade do cwd (E:\x com o cwd em E:, C:\x com
// ele em C:), então o compartilhamento é obrigatório. Os caminhos de
// dispositivo (\\?\ e \\.\, também com /; servidor "?" ou "." seguido de
// barra) ficam de fora, qualquer que seja o resto: o prefixo sozinho o
// path.win32 também resolve contra o cwd, um .. depois dele tira a unidade ou
// o compartilhamento do lugar (\\?\C:\.. vira \\?\), e o Node não roda o shim
// da barra a partir deles (a leitura do caminho real do script principal
// falha com EISDIR na raiz do dispositivo, no Node 20 e no 24).
const COMPLETO_WIN = /^(?:[A-Za-z]:[\\/]|[\\/]{2}(?![?.][\\/])[^\\/]+[\\/]+[^\\/])/;

// Caminho absoluto completo: no POSIX, começa por /; no Windows, casa com
// COMPLETO_WIN. Um caminho enraizado sem unidade (\dir) e um "C:dir"
// dependem da unidade e do diretório correntes e não contam. Nunca lança.
// Mora aqui, e não em executavel.js (que o reexporta para o PATH e o gh),
// porque dirDados o usa no caminho curto da barra e dos hooks, que não
// carregam executavel.js.
export const absolutoCompleto = (p) => (typeof p === 'string' && (WIN ? COMPLETO_WIN.test(p) : p.startsWith('/')));

// Caminho vindo de uma variável de ambiente do plugin (HADOUKEN_HOME e
// HADOUKEN_SETTINGS): só um caminho absoluto completo sem NUL vale, e sai
// normalizado por path.resolve. Com a unidade ou o servidor e o
// compartilhamento já no valor, o path.resolve não tem o que completar com o
// cwd; e o resultado passa de novo por absolutoCompleto, então quem chama
// nunca recebe um caminho que dependa do cwd. O valor não é aparado nem tem ~
// expandido (o shell já expandiu ao exportar). Qualquer outro valor
// (relativo, vazio, só espaços; no Windows também "\dir", "C:dir", UNC só com
// servidor e caminho de dispositivo) dá null, e quem chama nunca o troca pelo
// caminho padrão. Nunca lança.
export function caminhoDoAmbiente(valor) {
  try {
    if (!absolutoCompleto(valor) || valor.includes('\0')) return null;
    const resolvido = path.resolve(valor);
    return absolutoCompleto(resolvido) ? resolvido : null;
  } catch {
    return null;
  }
}

// Diretório de dados, sempre absoluto: HADOUKEN_HOME ou ~/.claude/hadouken.
// HADOUKEN_HOME vale sempre que está no ambiente, não só nos testes (o
// ambiente da sessão é confiável; SECURITY.md), mas só como caminho absoluto
// completo (caminhoDoAmbiente). Definida com qualquer outro valor, inclusive
// vazio, dá null e nunca cai para ~/.claude/hadouken: quem a definiu pediu
// outra pasta, e um valor relativo seria resolvido contra o cwd, o repo
// aberto, espalhando estado, índice e shims dentro dele (revisão final de
// segurança, M-1). Sem home conhecida (os.homedir() lança ou não devolve
// caminho absoluto) também dá null, nunca um diretório compartilhado. Todo
// chamador trata null como "sem leitura" e não faz I/O (contrato de T6, T7 e
// T10); o instalador recusa, com o motivo que origemDados separa. Nunca
// lança.
//
// v0.5.9 (uma conta por janela do VS Code): sem HADOUKEN_HOME, um
// CLAUDE_CONFIG_DIR que é ~/.claude-contas/<nome> é a pasta de uma conta, e os
// dados dela ficam em <CLAUDE_CONFIG_DIR>/hadouken. Qualquer outro valor:
// ~/.claude/hadouken, como antes.
export function dirDados() {
  try {
    const configurado = process.env.HADOUKEN_HOME;
    if (configurado !== undefined) return caminhoDoAmbiente(configurado);
    const home = os.homedir();
    if (typeof home !== 'string' || !path.isAbsolute(home)) return null;
    const padrao = path.join(home, '.claude');
    const conta = pastaDeConta(process.env.CLAUDE_CONFIG_DIR, padrao);
    return path.join(conta ?? padrao, 'hadouken');
  } catch {
    return null;
  }
}

// A pasta da conta, ou null quando o valor não vale ou é a pasta padrão.
export function pastaDeConta(config, padrao) {
  try {
    if (typeof config !== 'string' || config.trim() === '') return null;
    const p = caminhoDoAmbiente(config);
    if (p === null) return null;
    // Só ~/.claude-contas/<nome> é conta: um CLAUDE_CONFIG_DIR global de quem
    // já usava outra pasta segue com os dados em ~/.claude/hadouken.
    const r = path.resolve(p).replace(/[\\/]+$/, '');
    const raiz = path.join(path.dirname(padrao), '.claude-contas');
    const igual = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
    const nome = path.basename(r);
    return igual(path.dirname(r), raiz) && /^[a-z0-9-]{1,32}$/.test(nome) && nome !== 'principal' ? r : null;
  } catch {
    return null;
  }
}

// De onde vem a pasta de dados: 'HADOUKEN_HOME' quando a variável está
// definida (valendo ou não), senão 'padrao'. O instalador mostra a origem
// antes de gravar e, com dirDados() null, separa 'pasta-dados-invalida' (a
// variável definida sem caminho absoluto completo) de 'sem-diretorio' (sem
// home). Nunca lança.
export function origemDados() {
  try {
    return process.env.HADOUKEN_HOME === undefined ? 'padrao' : 'HADOUKEN_HOME';
  } catch {
    return 'padrao';
  }
}

// Instante gravado em texto: string de até 64 caracteres que o Date.parse
// entende e que não está mais que 5 min à frente de `agoraMs`. Devolve o
// instante em ms ou null. O passado não é recusado aqui: a idade máxima é
// decisão de quem chama (LIMITE_VELHO_MS, SESSAO_MAX_MS). Nunca lança.
export function instante(valor, agoraMs) {
  if (!numeroFinito(agoraMs)) return null;
  if (typeof valor !== 'string' || valor.length > MAX_AT_CHARS) return null;
  const t = Date.parse(valor);
  return Number.isFinite(t) && t <= agoraMs + FUTURO_MAX_MS ? t : null;
}

// Id de sessão aceitável como chave: ^[A-Za-z0-9_-]{1,64}$ e, além do padrão,
// nunca um membro de Object.prototype (__proto__, constructor, toString...),
// que casa com a regex mas, num objeto comum, faria a busca devolver o membro
// herdado. Mesmo validador para estado.json, o registro de ativação (ativas/)
// e os hooks. Nunca lança.
export const idValido = (id) => typeof id === 'string' && ID_SESSAO.test(id) && !(id in Object.prototype);

// Temporários da escrita atômica deixados por um processo morto entre a
// escrita e o rename (bin/ de shim.js, a pasta de dados de estado.js, a pasta
// do settings.json de configuracao.js): saem depois de 1 h. Roda a cada
// gravação de estado.json (o redesenho da barra registrada), a cada
// sincronização de shims (o SessionStart) e depois de cada gravação do
// settings.json pelo instalador, então o custo por chamada é limitado
// (shim.js N-2, estado.js O-1): opendir lido entrada a entrada, nunca a
// listagem inteira, e para no primeiro limite atingido (TMP_LER_MAX
// entradas, TMP_CHECAR_MAX lstat, TMP_REMOVER_MAX remoções). Uma pasta
// inundada não atrasa ninguém; o que passar do limite espera a próxima
// chamada. Só sai arquivo regular cujo nome passa em `ehTmp` e com mtime de
// mais de TMP_VELHO_MS; nada de pasta ou link, e unlink nunca segue link. O
// Dir é sempre fechado. Melhor esforço: nunca lança.
const TMP_VELHO_MS = 3_600_000;
const TMP_LER_MAX = 256;
const TMP_CHECAR_MAX = 64;
const TMP_REMOVER_MAX = 20;

export function varrerTmpVelhos(pasta, ehTmp) {
  let d;
  try {
    d = fs.opendirSync(pasta);
    const corte = Date.now() - TMP_VELHO_MS;
    let checados = 0;
    let removidos = 0;
    for (let lidos = 0; lidos < TMP_LER_MAX && checados < TMP_CHECAR_MAX && removidos < TMP_REMOVER_MAX; lidos++) {
      const entrada = d.readSync();
      if (entrada === null) break;
      if (!ehTmp(entrada.name)) continue;
      checados++;
      const caminho = path.join(pasta, entrada.name);
      try {
        const info = fs.lstatSync(caminho);
        // Hard link: o unlink no Windows (libuv 1.46) mexe no outro nome; nunca remove.
        if (!info.isFile() || info.nlink !== 1 || info.mtimeMs >= corte) continue;
        fs.unlinkSync(caminho);
        removidos++;
      } catch { /* sumiu ou sem permissão: segue */ }
    }
  } catch {
    /* pasta ilegível: fica para a próxima chamada */
  } finally {
    if (d !== undefined) {
      try { d.closeSync(); } catch { /* já fechada */ }
    }
  }
}

// Política de retentativa do rename que os três gravadores atômicos dividem.
// Só a política e os ajudantes abaixo são comuns: cada módulo mantém o
// próprio temporário e o próprio laço de rename, porque as garantias diferem
// (estado.json: nome previsível criado com 'wx' na pasta de dados; shims:
// nome sorteado, lstat antes do 'wx' e liberação do shim somente leitura
// entre as tentativas; settings.json: nome sorteado, modo do original, fsync,
// backup e nova conferência pelo lstat antes de cada tentativa).
//
// No Windows um antivírus, um indexador, um leitor concorrente ou o próprio
// Claude Code pode segurar o destino (ou um .mjs recém-escrito) por
// instantes, e o rename falha com EPERM, EACCES ou EBUSY: até
// RENOMEAR_TENTATIVAS tentativas, com RENOMEAR_ESPERA_MS entre elas. Outros
// erros não melhoram tentando de novo. O conjunto de códigos fica privado:
// quem chama pergunta a renomearDeNovo, e nenhum módulo consegue alargá-lo
// para os outros.
export const RENOMEAR_TENTATIVAS = 3;
export const RENOMEAR_ESPERA_MS = 20;
export const RENOMEAR_TRANSITORIOS = new Set(['EPERM', 'EACCES', 'EBUSY']);

// O rename que falhou com `e` na tentativa `tentativa` (contada a partir de 1)
// merece outra: erro passageiro e tentativas ainda abaixo de
// RENOMEAR_TENTATIVAS. Valor lançado sem `code` (até null) não é passageiro.
export const renomearDeNovo = (e, tentativa) => tentativa < RENOMEAR_TENTATIVAS && RENOMEAR_TRANSITORIOS.has(e?.code);

// Espera síncrona entre duas tentativas (os gravadores são síncronos). Se a
// espera falhar, segue sem esperar. Nunca lança.
export const esperar = (ms) => {
  try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch { /* segue sem esperar */ }
};

// Apaga a entrada (unlink nunca segue link) e ignora a que já sumiu. Nunca lança.
export const apagar = (arquivo) => { try { fs.unlinkSync(arquivo); } catch { /* já não existe */ } };

// Fecha o descritor e ignora o que já estava fechado. Nunca lança.
export const fechar = (fd) => { try { fs.closeSync(fd); } catch { /* já fechado */ } };

// Erro com `code`, para uma recusa própria (EEXIST, 'tmp_invalido',
// 'shim_invalido') seguir o mesmo caminho dos erros de sistema.
export const erroComCodigo = (code) => Object.assign(new Error(code), { code });

// ------------------------------------------------------------------ stdin
// Leitura do stdin da barra e dos hooks (antes em util.js; util.js a
// reexporta). Fica aqui porque roda antes do gate de ativação em toda sessão
// aberta, registrada ou não.

const STDIN_MAX_BYTES = 1_048_576;
// Fica no stdin depois da leitura: um erro tardio (pipe quebrado depois do
// 'end' ou do prazo) sem ouvinte viraria exceção e mataria o processo, que
// precisa sair com código 0. Uma única instância, então nunca se acumula.
const ignorarErroTardio = () => {};

// Lê todo o stdin como UTF-8. Nunca bloqueia: com TTY devolve '' na hora; se o
// 'end' não chegar em prazoMs, devolve o que já leu e solta o stdin. Acima de
// maxBytes (1 MiB por padrão; spec 8.1, S9) para de acumular na hora e devolve
// '', que quem chama trata como entrada inválida. Nunca rejeita.
export function lerStdin(prazoMs = 1000, maxBytes = STDIN_MAX_BYTES) {
  return lerStdinVigiando(prazoMs, maxBytes, null).then((r) => r.texto);
}

// Sobra do pedaço anterior juntada ao seguinte, para a vigia casar uma palavra
// partida entre dois pedaços do pipe. A vigia procura palavras curtas.
const VIGIA_SOBRA = 64;

// O mesmo que lerStdin, devolvendo { texto, excedeu, casou, cortado }. Sem vigia,
// acima de maxBytes fecha o stdin na hora (texto '', excedeu true). Com vigia
// (uma RegExp), acima de maxBytes nada é devolvido nem acumulado: o resto do
// stdin é lido até o fim ou o prazo, e só se procura a vigia no texto cru (o
// já lido e cada pedaço seguinte, em latin1: uma palavra ASCII nunca sai de
// um byte de UTF-8 multibyte). casou é true na primeira vez que ela casa, e
// aí o stdin fecha sem esperar o fim. Só a P4 usa a vigia (spec v0.4.0 §4.2,
// decisão do controlador na Task 18: acima de 4 MiB nega sem ler o comando
// se o texto tiver 'claude' ou 'liberar'). cortado é true quando o prazo (ou
// um erro do pipe) chega com bytes já lidos, abaixo do teto e sem o fim: o
// texto devolvido é o pedaço lido, e o hook registra o evento 'erro' (M5 da
// revisão final da parte 1, spec v0.4.0 §4.5; rodarHook em hooks/comum.js).
// Nunca rejeita.
export function lerStdinVigiando(prazoMs = 1000, maxBytes = STDIN_MAX_BYTES, vigia = null) {
  return new Promise((resolve) => {
    const entrada = process.stdin;
    if (entrada.isTTY) {
      resolve({ texto: '', excedeu: false, casou: false, cortado: false });
      return;
    }
    const teto = Number.isFinite(maxBytes) && maxBytes >= 0 ? maxBytes : STDIN_MAX_BYTES;
    // Sem g nem y: test() não guarda lastIndex entre pedaços.
    const re = vigia instanceof RegExp ? new RegExp(vigia.source, vigia.flags.replace(/[gy]/g, '')) : null;
    const partes = [];
    let total = 0;
    let terminado = false;
    let vigiando = false;
    let sobra = '';
    const terminar = (excedeu = false, casou = false, cortado = false) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(prazo);
      entrada.off('data', aoLer);
      entrada.off('end', aoTerminar);
      entrada.off('error', aoCortar);
      entrada.off('error', ignorarErroTardio);
      entrada.on('error', ignorarErroTardio);
      entrada.pause();
      let texto = '';
      if (excedeu) {
        // Parado de dentro do 'data', o pipe volta a ler um tick depois do
        // pause (o stream repõe o buffer) e segura o processo aberto enquanto
        // o outro lado escrever: acima do teto o stdin é fechado de vez.
        try { entrada.destroy(); } catch { /* já fechado */ }
      } else {
        try { texto = Buffer.concat(partes, total).toString('utf8'); } catch { texto = ''; }
      }
      partes.length = 0;
      resolve({ texto, excedeu, casou, cortado });
    };
    // Fim, erro ou prazo: depois do teto, a vigia não casou no que chegou.
    // Erro ou prazo abaixo do teto com algum byte lido: leitura cortada.
    const aoTerminar = () => terminar(vigiando, false);
    const aoCortar = () => terminar(vigiando, false, !vigiando && total > 0);
    const procurar = (texto) => {
      const s = sobra + texto;
      if (re.test(s)) return true;
      sobra = s.slice(-VIGIA_SOBRA);
      return false;
    };
    // Bytes, não caracteres: o teto vale para o que chega pelo pipe.
    const aoLer = (c) => {
      const pedaco = typeof c === 'string' ? Buffer.from(c, 'utf8') : c;
      if (vigiando) {
        if (procurar(pedaco.toString('latin1'))) terminar(true, true);
        return;
      }
      total += pedaco.length;
      if (total > teto) {
        if (re === null) {
          terminar(true);
          return;
        }
        vigiando = true;
        partes.push(pedaco);
        const lido = Buffer.concat(partes).toString('latin1');
        partes.length = 0;
        if (procurar(lido)) terminar(true, true);
        return;
      }
      partes.push(pedaco);
    };
    const prazo = setTimeout(aoCortar, prazoMs);
    entrada.on('data', aoLer);
    entrada.on('end', aoTerminar);
    entrada.on('error', aoCortar);
  });
}
