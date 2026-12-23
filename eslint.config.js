import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// ---------- What may be written into the page ----------

const htmlMessage =
  'Do not write HTML strings into the page. Write JSX, which escapes every value.';
const htmlNames =
  '/^(innerHTML|outerHTML|insertAdjacentHTML|setHTMLUnsafe|createContextualFragment|srcdoc|dangerouslySetInnerHTML)$/';
const htmlStrings = [
  `MemberExpression[property.name=${htmlNames}]`,
  `MemberExpression[computed=true][property.value=${htmlNames}]`,
  `JSXAttribute[name.name=${htmlNames}]`,
  `Property[key.name=${htmlNames}]`,
  'MemberExpression[object.name="document"][property.name=/^write(ln)?$/]',
].map((selector) => ({ selector, message: htmlMessage }));

const linkMessage =
  'Use ExternalLink for an address from the data. A link to a page of this site starts with "#".';
const bareLinks = [
  // Allowed are href="..." and href={`#...`}.
  'JSXOpeningElement[name.name="a"] > JSXAttribute[name.name="href"] > JSXExpressionContainer > :not(TemplateLiteral[quasis.0.value.raw=/^#/])',
  'JSXOpeningElement[name.name="a"] > JSXSpreadAttribute',
].map((selector) => ({ selector, message: linkMessage }));

const importCalls = {
  selector: 'ImportExpression',
  message: 'Import at the top of the file. The site is one script, and lint checks only those.',
};

// ---------- What each folder may import: the table in docs/architecture.md ----------

const topFolders = ['src', 'data', 'shared', 'assistant', 'worker', 'web', 'scripts', 'tests'];

/** Refuses the folders that are not allowed. No folder further down may have one of these names. */
const onlyFolders = (...allowed) => ({
  regex: `^(\\.\\./)+(${topFolders.filter((name) => !allowed.includes(name)).join('|')})/`,
  message: 'docs/architecture.md lists what this folder may import.',
});
const onlyPackages = (allowed) => ({
  regex: `^(?!\\.|(?:${allowed})(?:[/:]|$))`,
  message: 'The published site may not contain this package.',
});
const onlyTheContract = {
  regex: '^(\\.\\./)+(src/)?assistant/(?!contract\\.ts$)',
  message: 'Of the assistant, only contract.ts may be imported here.',
};
const imports = (files, ...patterns) => ({
  files,
  rules: { '@typescript-eslint/no-restricted-imports': ['error', { patterns }] },
});
const webFolders = [onlyFolders('shared', 'assistant'), onlyTheContract];
const webImports = [...webFolders, onlyPackages('preact')];
const pageMessage = 'Only src/web/app/ imports pages. Move what they share to src/web/lib/.';
const noPages = { regex: '^\\.\\.?/(\\.\\./)*pages/', message: pageMessage };

// ---------- What the oldest supported browsers do not have ----------
// src/web/tsconfig.json refuses newer functions of the language itself.

const browserMessage = 'The oldest supported browsers lack this. See docs/architecture.md.';
const newerProperties = [
  ['URL', 'canParse'],
  ['URL', 'parse'],
  ['AbortSignal', 'any'],
  ['AbortSignal', 'timeout'],
  ['crypto', 'randomUUID'],
].map(([object, property]) => ({ object, property, message: browserMessage }));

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
  { rules: { 'no-restricted-syntax': ['error', ...htmlStrings] } },
  { files: ['src/**'], rules: { 'no-restricted-syntax': ['error', importCalls, ...htmlStrings] } },
  {
    files: ['src/web/**'],
    ignores: ['src/web/components/external-link/**'],
    rules: { 'no-restricted-syntax': ['error', importCalls, ...htmlStrings, ...bareLinks] },
  },
  {
    files: ['src/web/**', 'src/shared/**'],
    rules: {
      'no-restricted-properties': ['error', ...newerProperties],
      'no-restricted-globals': ['error', { name: 'structuredClone', message: browserMessage }],
    },
  },

  imports(
    ['src/shared/**'],
    { ...onlyFolders('shared'), allowTypeImports: true },
    onlyPackages(''),
  ),
  imports(['src/data/**'], onlyFolders('shared')),
  imports(['src/assistant/**'], onlyFolders('assistant', 'shared'), onlyPackages('')),
  imports(['src/worker/**'], onlyFolders('assistant', 'shared'), onlyPackages('virtual')),
  imports(['src/web/**'], ...webImports, noPages),
  imports(['src/web/app/**'], ...webImports),
  // This file runs during the build.
  imports(['src/web/prerender.tsx'], ...webFolders, onlyPackages('preact|preact-render-to-string')),
  // Files of a page, and of folders inside it.
  ...[1, 2, 3].map((depth) =>
    imports([`src/web/pages/${'*/'.repeat(depth)}*`], ...webImports, noPages, {
      regex: `^(\\.\\./){${depth}}(?!\\.\\./)`,
      message: pageMessage,
    }),
  ),
  imports(
    ['scripts/**'],
    { regex: '^(\\.\\./)+src/web/', message: 'Scripts bundle the page and do not import it.' },
    onlyTheContract,
  ),
  imports(['tests/e2e/**'], {
    regex: '^(\\.\\./)+src/',
    message: 'Browser tests work out what to expect from data/ and not with the code they test.',
  }),
  {
    // TypeScript files get their globals from tsconfig.json instead.
    files: ['**/*.{js,mjs}'],
    languageOptions: { globals: globals.node },
  },
);
