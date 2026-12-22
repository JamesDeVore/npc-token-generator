import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js', 'test/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        foundry: 'readonly', game: 'readonly', ui: 'readonly', Hooks: 'readonly',
        CONFIG: 'readonly', Actor: 'readonly', canvas: 'readonly', CONST: 'readonly',
      },
    },
    rules: {
      'no-else-return': ['error', { allowElseIf: false }],
      'no-lonely-if': 'error',
      'max-depth': ['error', 2],
      'prefer-const': 'error',
      'no-var': 'error',
      'eqeqeq': 'error',
      'no-restricted-syntax': ['error', { selector: 'ExportDefaultDeclaration', message: 'Use named exports.' }],
    },
  },
  {
    files: ['*.config.js', 'scripts/**/*.mjs', 'test/**/*.js'],
    languageOptions: { globals: globals.node },
  },
];
