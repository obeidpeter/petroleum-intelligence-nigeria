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
    // TypeScript files get their globals from tsconfig.json instead.
    files: ['**/*.{js,mjs}'],
    languageOptions: { globals: globals.node },
  },
);
