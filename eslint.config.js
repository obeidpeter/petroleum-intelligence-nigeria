import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const htmlMessage =
  'Do not write HTML strings into the page. Build elements so that values are escaped by default.';

export default defineConfig(
  globalIgnores(['dist/', '.cache/', 'test-results/', 'playwright-report/', '**/*.gen.ts']),
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
  },
  js.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    extends: [tseslint.configs.recommended],
  },
  {
    rules: {
      // A warning for now, because the current pages still write HTML strings.
      // The safe-rendering step removes them and turns this into an error.
      'no-restricted-syntax': [
        'warn',
        {
          selector: 'MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]',
          message: htmlMessage,
        },
        {
          selector:
            'MemberExpression[computed=true][property.value=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]',
          message: htmlMessage,
        },
        {
          selector: 'JSXAttribute[name.name="dangerouslySetInnerHTML"]',
          message: htmlMessage,
        },
        {
          selector:
            'Property[key.name=/^(innerHTML|outerHTML|insertAdjacentHTML|dangerouslySetInnerHTML)$/]',
          message: htmlMessage,
        },
      ],
    },
  },
  {
    files: ['public/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['scripts/**', 'tests/**', '*.config.*'],
    languageOptions: { globals: globals.node },
  },
  {
    // The build joins these two files into one script, so each uses names the other declares.
    // Real imports replace this when the worker is bundled.
    files: ['worker/server.mjs'],
    languageOptions: {
      globals: {
        ...globals.serviceworker,
        DATA: 'readonly',
        STATIC: 'readonly',
        answerQuestion: 'readonly',
        restrictedFixture: 'readonly',
      },
    },
  },
  {
    files: ['worker/logic.mjs'],
    rules: { 'no-unused-vars': ['error', { varsIgnorePattern: '^answerQuestion$' }] },
  },
);
