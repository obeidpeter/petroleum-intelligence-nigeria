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
  'Use SiteLink, FileLink or JumpLink for this site and ExternalLink for another one (src/web/components/link/).';
const bareLinks = [{ selector: 'JSXOpeningElement[name.name=/^(a|area)$/]', message: linkMessage }];

const importCalls = {
  selector: 'ImportExpression',
  message:
    'Import at the top of the file, where lint sees it. A part that loads later is an island.',
};

// ---------- What a page may do while it is written ----------
// The worker writes every page, and an island is drawn again in the browser with the same result.

const styleMessage =
  'The security policy blocks a style in the HTML. Write a class, or an attribute of an SVG element.';
const clockMessage =
  'The browser would draw something else than the worker. Pages get the day as "today"; an effect that needs the clock says so with eslint-disable.';
const formatMessage =
  'The result depends on the browser and its settings. Use src/shared/format.ts or periods.ts.';
const focusMessage = 'A page never takes the focus while it loads.';
const idMessage =
  'useId() gives other ids in the browser, and the same ones to two islands. Pass an id as a prop.';
const refuse = (list) => list.map(([selector, message]) => ({ selector, message }));
const noClock = refuse([
  ['NewExpression[callee.name="Date"][arguments.length=0]', clockMessage],
  ['CallExpression[callee.name="Date"]', clockMessage],
]);
const samePages = [
  ...noClock,
  ...refuse([
    ['JSXAttribute[name.name="style"]', styleMessage],
    ['JSXAttribute[name.name=/^autofocus$/i]', focusMessage],
    ['CallExpression[callee.name="useId"]', idMessage],
    ['MemberExpression[property.name=/^toLocale(Date|Time)?String$/]', formatMessage],
    ['MemberExpression[object.name="Intl"]', formatMessage],
  ]),
];
/** For the pages alone. Components and lib/ hold the few places that do this for all of them. */
const pageRules = refuse([
  [
    'MemberExpression[property.name="toFixed"]',
    'Numbers for readers come from src/shared/format.ts. Round the place of a shape with Math.round().',
  ],
  [
    ':matches(MemberExpression[object.name=/^(query|searchParams)$/], MemberExpression[object.property.name=/^(query|searchParams)$/])[property.name=/^(get|getAll|has)$/]',
    'Read the address with readQuery() from src/web/lib/query.ts. It gives a notice for a wrong value.',
  ],
]);
const clocks = [
  ['Date', 'now'],
  ['performance', 'now'],
  ['performance', 'timeOrigin'],
  ['Math', 'random'],
  ['crypto', 'getRandomValues'],
].map(([object, property]) => ({ object, property, message: clockMessage }));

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
const pageMessage =
  'Nothing imports a page. Move what is shared to src/web/components/ or src/web/lib/.';
// The list of pages is for render.tsx alone, which has its own rule.
const noPages = { regex: '^\\.\\.?/(\\.\\./)*pages/', message: pageMessage };
const clientMessage = 'This runs only in the browser. The worker writes the page without it.';
const noClient = { regex: '^\\.\\.?/(\\.\\./)*client/', message: clientMessage };
// They would put Preact, or the code of every island, into the script of every page.
const smallScript = {
  regex: '^(preact(/|$)|\\.\\./(\\.\\./)*(components|shell|pages)/|\\.\\./(\\.\\./)*islands\\.gen)',
  message: 'The script of every page stays small. Only draw.tsx uses Preact.',
  allowTypeImports: true,
};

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
    files: ['src/shared/**'],
    rules: { 'no-restricted-syntax': ['error', importCalls, ...htmlStrings, ...noClock] },
  },
  {
    files: ['src/web/**'],
    rules: {
      'no-restricted-syntax': ['error', importCalls, ...htmlStrings, ...bareLinks, ...samePages],
    },
  },
  {
    files: ['src/web/pages/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        importCalls,
        ...htmlStrings,
        ...bareLinks,
        ...samePages,
        ...pageRules,
      ],
    },
  },
  {
    files: ['src/web/components/link/**'],
    rules: { 'no-restricted-syntax': ['error', importCalls, ...htmlStrings, ...samePages] },
  },
  {
    // Runs only in the browser and after the page was written, so it may read the clock.
    files: ['src/web/client/**'],
    rules: { 'no-restricted-syntax': ['error', importCalls, ...htmlStrings, ...bareLinks] },
  },
  {
    files: ['src/web/**', 'src/shared/**'],
    rules: {
      'no-restricted-properties': ['error', ...newerProperties, ...clocks],
      'no-restricted-globals': ['error', { name: 'structuredClone', message: browserMessage }],
    },
  },
  {
    files: ['src/web/client/**'],
    rules: { 'no-restricted-properties': ['error', ...newerProperties] },
  },

  imports(
    ['src/shared/**'],
    { ...onlyFolders('shared'), allowTypeImports: true },
    onlyPackages(''),
  ),
  imports(['src/data/**'], onlyFolders('shared')),
  imports(['src/assistant/**'], onlyFolders('assistant', 'shared'), onlyPackages('')),
  imports(['src/worker/**'], onlyFolders('assistant', 'shared'), onlyPackages('virtual')),
  imports(['src/worker/index.ts'], onlyPackages('virtual'), {
    regex: '^(\\.\\./)+web/(?!render\\.tsx$)',
    message: 'The worker imports src/web/render.tsx and no other file of the pages.',
  }),
  imports(['src/web/**'], ...webImports, noPages, noClient),
  imports(
    ['src/web/render.tsx'],
    ...webFolders,
    onlyPackages('preact|preact-render-to-string'),
    noClient,
    {
      regex: '^\\./pages/(?!index\\.gen\\.ts$)',
      message: pageMessage,
    },
  ),
  imports(['src/web/client/**'], ...webImports, noPages, smallScript),
  imports(['src/web/client/draw.tsx'], ...webImports, noPages),
  // Files of a page, and of folders inside it.
  ...[1, 2, 3].map((depth) =>
    imports([`src/web/pages/${'*/'.repeat(depth)}*`], ...webImports, noPages, noClient, {
      regex: `^(\\.\\./){${depth}}(?!\\.\\./)`,
      message: pageMessage,
    }),
  ),
  imports(
    ['scripts/**'],
    { regex: '^(\\.\\./)+src/web/', message: 'Scripts bundle the pages and do not import them.' },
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
