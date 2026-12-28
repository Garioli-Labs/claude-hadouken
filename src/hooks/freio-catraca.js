import path from 'node:path';
import { rodarHook, emitirJson } from './comum.js';
import { textos } from '../idioma-textos.js';

// PreToolUse: aceitar uma piora (`medir.mjs --gravar` ou editar base.json) é
// decisão da pessoa, então pede o clique dela. É só um freio: a proteção de
// verdade é a lista "pioras aceitas" no PR.
const T = textos('saude');
const motivo = () => T('hadouken: isto muda a base da catraca, ou seja, aceita a qualidade de agora como a nova referência. Confirma?');
const GRAVAR = /\bmedir\.mjs\b[^;&|]*--gravar\b/;
// Ler, comparar ou pôr no git o base.json não muda a referência. Qualquer outro
// comando que o cite pede o clique.
const DESVIO_INOCENTE = /\d?>>?\s*(?:&\d|\/dev\/null|\$null)/g;
const LEITURA = /^\s*(?:rtk\s+(?:proxy\s+)?)?(?:(?:cat|head|tail|less|more|type|jq|e?grep|rg|diff|ls|dir|wc|stat|echo|node|Get-Content|gc|Select-String|Test-Path)\s|git\s+(?:-C\s+\S+\s+)?(?:add|commit|diff|show|log|status|blame|ls-files)\b)[^>]*$/i;

function comandoMexe(comando) {
  if (GRAVAR.test(comando)) return true;
  return comando.replace(DESVIO_INOCENTE, '').split(/[;&|\n]+/).some((p) => /\bbase\.json\b/.test(p) && !LEITURA.test(p));
}

function mexeNaBase({ tool_name: ferramenta, tool_input: pedido }) {
  if (ferramenta === 'Bash' || ferramenta === 'PowerShell') return typeof pedido?.command === 'string' && pedido.command.includes('.catraca') && comandoMexe(pedido.command);
  const alvo = pedido?.file_path;
  return typeof alvo === 'string' && /(^|\/)\.catraca\/base\.json$/i.test(path.normalize(alvo).replaceAll('\\', '/'));
}

rodarHook((entrada) => {
  if (entrada === null || !mexeNaBase(entrada)) return;
  emitirJson({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: motivo() } });
}, undefined, undefined, 'freio-catraca');
