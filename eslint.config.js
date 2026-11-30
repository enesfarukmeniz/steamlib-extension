// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.webextensions,
        ...globals.node
      }
    },
    rules: {
      curly: ['error', 'all'],
      'brace-style': ['error', '1tbs', { allowSingleLine: false }],
      'nonblock-statement-body-position': ['error', 'below'],
      'object-shorthand': ['error', 'never'],
      'object-curly-newline': [
        'error',
        {
          ObjectExpression: {
            minProperties: 2,
            multiline: true,
            consistent: true
          },
          ObjectPattern: {
            multiline: true,
            consistent: true
          }
        }
      ],
      'object-property-newline': ['error', { allowAllPropertiesOnSameLine: false }],
      'no-ternary': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector: "LogicalExpression[operator='??']",
          message: 'Write the default with an explicit if instead of ??.'
        },
        {
          selector: "AssignmentExpression[operator='??=']",
          message: 'Write the default with an explicit if instead of ??=.'
        },
        {
          selector: 'FunctionDeclaration',
          message: 'Use an arrow function: const name = (...) => { ... }.'
        },
        {
          selector: ':not(MethodDefinition) > FunctionExpression',
          message: 'Use an arrow function instead of function () { ... }.'
        },
        {
          selector: 'ChainExpression',
          message: 'Check for undefined or null with an explicit if instead of ?.'
        }
      ],
      '@typescript-eslint/no-non-null-assertion': 'error'
    }
  }
);
