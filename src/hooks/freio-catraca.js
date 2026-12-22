import path from 'node:path';
import { rodarHook, emitirJson } from './comum.js';

// PreToolUse: aceitar uma piora (`medir.mjs --gravar` ou editar base.json) é
// decisão da pessoa, então pede o clique dela. É só um freio: a proteção de
// verdade é a lista "pioras aceitas" no PR.
const MOTIVO = 'hadouken: isto muda a base da catraca, ou seja, aceita a qualidade de agora como a nova referência. Confirma?';
// Ler, comparar ou pôr no git o base.json não muda a referência; escrever nele, sim.
const COMANDO = /\.catraca[\\/]+medir\.mjs\b[^\n;&|]*--gravar\b|(?:>\s*|\btee\s[^\n;&|]*|\bsed\s+-i[^\n;&|]*)["']?[^\s;&|"']*\.catraca[\\/]+base\.json\b/;

function mexeNaBase({ tool_name: ferramenta, tool_input: pedido }) {
  if (ferramenta === 'Bash' || ferramenta === 'PowerShell') return typeof pedido?.command === 'string' && COMANDO.test(pedido.command);
  const alvo = pedido?.file_path;
  return typeof alvo === 'string' && /(^|\/)\.catraca\/base\.json$/i.test(path.normalize(alvo).replaceAll('\\', '/'));
}

rodarHook((entrada) => {
  if (entrada === null || !mexeNaBase(entrada)) return;
  emitirJson({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: MOTIVO } });
}, undefined, undefined, 'freio-catraca');
