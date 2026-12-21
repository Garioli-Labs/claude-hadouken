// Regras da catraca de qualidade: as mesmas da medição da v0.8.3
// (docs/superpowers/specs/2026-12-20-v083-codigo-melhor-design.md). Tudo é
// "warn": quem decide se piorou é o medir.mjs, comparando com base.json.
import js from '@eslint/js';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';

export default [{
  files: ['**/*.{js,mjs,cjs}'],
  languageOptions: {
    ecmaVersion: 'latest',
    globals: { ...globals.node, ...globals.browser, acquireVsCodeApi: 'readonly' },
  },
  linterOptions: { reportUnusedDisableDirectives: 'off' },
  plugins: { sonarjs },
  rules: {
    ...Object.fromEntries(Object.keys(js.configs.recommended.rules).map((r) => [r, 'warn'])),
    'no-empty': 'off',
    'no-control-regex': 'off',
    // Tirar um campo e copiar o resto (`const { x: _fora, ...resto } = o`) é de
    // propósito, e o BOM dentro de regex também.
    'no-unused-vars': ['warn', { ignoreRestSiblings: true }],
    'no-irregular-whitespace': ['warn', { skipRegExps: true }],
    complexity: ['warn', 20],
    'sonarjs/cognitive-complexity': ['warn', 20],
    'max-lines-per-function': ['warn', { max: 80, skipBlankLines: true, skipComments: true }],
    'max-params': ['warn', 5],
    'max-depth': ['warn', 4],
    'sonarjs/no-identical-functions': 'warn',
    'sonarjs/no-all-duplicated-branches': 'warn',
    'sonarjs/no-identical-expressions': 'warn',
    'sonarjs/no-ignored-return': 'warn',
    'sonarjs/slow-regex': 'warn',
    'require-atomic-updates': 'warn',
    eqeqeq: ['warn', 'always', { null: 'ignore' }],
  },
}];
