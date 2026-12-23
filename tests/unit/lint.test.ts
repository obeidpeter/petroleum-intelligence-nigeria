// The project's own lint rules, which keep unsafe markup and wrong imports out of the site.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { ESLint } from 'eslint';
import { root } from '../../scripts/lib/bundle.ts';

const eslint = new ESLint({ cwd: root });

/** The rules that refuse the code when it is in this file. The file need not exist. */
async function refusals(file: string, code: string): Promise<(string | null)[]> {
  const [result] = await eslint.lintText(code, { filePath: join(root, file) });
  assert.ok(result, `${file} is not linted`);
  return result.messages
    .filter(({ ruleId }) => ruleId !== '@typescript-eslint/no-unused-vars')
    .map(({ ruleId, message }) => ruleId ?? message);
}

const page = 'src/web/pages/sources/sources.tsx';
const syntax = ['no-restricted-syntax'];

test('HTML strings are refused', async () => {
  for (const code of [
    'node.innerHTML = text;',
    "node['outerHTML'] = text;",
    'node.insertAdjacentHTML("beforeend", text);',
    'node.setHTMLUnsafe(text);',
    'range.createContextualFragment(text);',
    'document.write(text);',
    'document.writeln(text);',
    'export const a = <p dangerouslySetInnerHTML={text} />;',
    'export const a = <iframe srcdoc={text} />;',
    'export const a = { dangerouslySetInnerHTML: { __html: text } };',
  ])
    assert.deepEqual(await refusals(page, code), syntax, code);
});

test('every link goes through a component that checks its address', async () => {
  for (const link of [
    '<a href={source.catalogue}>Catalogue</a>',
    '<a href="/glossary">Glossary</a>',
    '<a href="#main">Main</a>',
    '<a {...link}>Report</a>',
    '<map name="m"><area href={source.url} /></map>',
  ])
    for (const file of [page, 'src/web/shell/header.tsx', 'src/web/components/facts/facts.tsx'])
      assert.deepEqual(await refusals(file, `export const a = ${link};`), syntax, link);
  for (const link of [
    '<SiteLink to="glossary/condensate">Condensate</SiteLink>',
    '<ExternalLink href={source.url}>Report</ExternalLink>',
  ])
    assert.deepEqual(await refusals(page, `export const a = ${link};`), [], link);
  const link = 'export const a = <a href={address}>Report</a>;';
  assert.deepEqual(await refusals('src/web/components/link/a.tsx', link), []);
});

test('what differs between the worker and the browser is refused where a page is written', async () => {
  const code = {
    'export const a = <p style="color: red">A</p>;': syntax,
    'export const a = <input autofocus />;': syntax,
    'export const a = <input autoFocus />;': syntax,
    'export const a = new Date();': syntax,
    'export const a = Date();': syntax,
    'export const a = useId();': syntax,
    'export const a = value.toLocaleString();': syntax,
    "export const a = new Intl.NumberFormat('en');": syntax,
    'export const a = Date.now();': ['no-restricted-properties'],
    'export const a = performance.now();': ['no-restricted-properties'],
    'export const a = Math.random();': ['no-restricted-properties'],
  };
  for (const [text, rules] of Object.entries(code))
    for (const file of [
      page,
      'src/web/components/chart/chart.tsx',
      'src/web/pages/explore/explorer.island.tsx',
      'src/web/lib/a.tsx',
      'src/web/render.tsx',
    ])
      assert.deepEqual(await refusals(file, text), rules, `${file}: ${text}`);
  assert.deepEqual(await refusals(page, 'export const a = new Date(`${today}T00:00:00Z`);'), []);
  // Shared code runs in both places as well. It formats dates and numbers for them.
  for (const text of ['export const a = new Date();', 'export const a = Date.now();'])
    assert.equal((await refusals('src/shared/a.ts', text)).length, 1, text);
  // This runs once in the browser, after the page was written.
  assert.deepEqual(await refusals('src/web/client/parts/a.ts', 'export const a = new Date();'), []);
});

test('a page formats no number and reads no address by itself', async () => {
  for (const code of [
    'export const a = value.toFixed(2);',
    "export const a = query.get('q');",
    "export const a = request.query.getAll('q');",
    "export const a = url.searchParams.has('q');",
  ]) {
    assert.deepEqual(await refusals('src/web/pages/sources/index.ts', code), syntax, code);
    assert.deepEqual(await refusals('src/web/pages/map/map.island.tsx', code), syntax, code);
    assert.deepEqual(await refusals('src/web/lib/a.ts', code), [], code);
  }
  const code = 'export const a = readQuery(query, filters); export const b = records.get(id);';
  assert.deepEqual(await refusals('src/web/pages/sources/index.ts', code), []);
});

test('functions that the oldest supported browsers lack are refused', async () => {
  for (const file of ['src/web/lib/a.ts', 'src/web/client/a.ts', 'src/shared/links.ts']) {
    const refused = await refusals(file, 'URL.canParse(text); structuredClone(value);');
    assert.deepEqual(refused, ['no-restricted-properties', 'no-restricted-globals'], file);
  }
});

const importRule = ['@typescript-eslint/no-restricted-imports'];

test('a folder imports only what the architecture allows', async () => {
  const refused: [file: string, from: string][] = [
    [page, '../../../worker/reviewer-fixture.ts'],
    [page, '../../../data/schema.ts'],
    [page, '../../../assistant/legacy/index.ts'],
    [page, '../overview/exports.ts'],
    [page, '../../pages/overview/exports.ts'],
    ['src/web/pages/sources/parts/a.tsx', '../../overview/exports.ts'],
    ['src/web/lib/a.ts', '../pages/overview/exports.ts'],
    ['src/web/shell/a.tsx', '../pages/overview/exports.ts'],
    ['src/web/components/a/a.tsx', '../../pages/overview/exports.ts'],
    ['src/web/lib/a.ts', '../pages/index.gen.ts'],
    ['src/web/render.tsx', './pages/overview/index.ts'],
    ['src/web/render.tsx', './client/main.ts'],
    ['src/web/render.tsx', 'zod'],
    [page, '../../client/islands.ts'],
    [page, 'preact-render-to-string'],
    ['src/web/shell/document.tsx', '../client/first-paint.ts'],
    ['src/web/client/main.ts', 'preact'],
    ['src/web/client/parts/a.ts', 'preact/hooks'],
    ['src/web/client/parts/a.ts', '../../components/link/site-link.tsx'],
    ['src/web/client/islands.ts', '../islands.gen.ts'],
    [page, 'zod'],
    [page, 'node:fs'],
    ['src/web/lib/a.ts', '../../worker/headers.ts'],
    ['src/worker/handlers/a.ts', '../../data/load.ts'],
    ['src/worker/handlers/a.ts', '../../web/lib/site.ts'],
    ['src/worker/handlers/a.ts', '../../web/render.tsx'],
    ['src/worker/index.ts', '../web/lib/site.ts'],
    ['src/worker/handlers/a.ts', 'node:crypto'],
    ['src/assistant/intents/a/index.ts', '../../../worker/reviewer-fixture.ts'],
    ['src/shared/a.ts', '../data/schema.ts'],
    ['src/shared/a.ts', 'zod'],
    ['src/data/a.ts', '../assistant/contract.ts'],
    ['scripts/lib/a.ts', '../../src/web/render.tsx'],
    ['tests/e2e/a.spec.ts', '../../src/shared/format.ts'],
  ];
  for (const [file, from] of refused) {
    assert.deepEqual(await refusals(file, `import { a } from '${from}'; a();`), importRule, from);
    assert.deepEqual(await refusals(file, `export * from '${from}';`), importRule, from);
  }

  const allowed: [file: string, from: string][] = [
    [page, '../../../shared/format.ts'],
    [page, '../../../assistant/contract.ts'],
    [page, '../../lib/records.ts'],
    [page, 'preact/hooks'],
    ['src/web/pages/sources/parts/a.tsx', '../exports.ts'],
    ['src/web/pages/sources/parts/a.tsx', '../../../lib/records.ts'],
    ['src/web/render.tsx', './pages/index.gen.ts'],
    ['src/web/render.tsx', 'preact-render-to-string'],
    ['src/web/client/draw.tsx', 'preact'],
    ['src/web/client/parts/a.ts', '../../../shared/links.ts'],
    ['src/web/client/parts/a.ts', '../islands.ts'],
    ['src/web/client/islands.ts', './islands.gen.ts'],
    ['src/worker/handlers/a.ts', '../../assistant/legacy/index.ts'],
    ['src/worker/index.ts', 'virtual:version'],
    ['src/worker/index.ts', '../web/render.tsx'],
    ['src/assistant/intents/a/index.ts', '../../contract.ts'],
    ['src/assistant/intents/a/index.ts', '../../../shared/periods.ts'],
    ['src/data/checks/a.ts', '../../shared/periods.ts'],
    ['scripts/ingest/a/index.ts', '../../../src/data/load.ts'],
  ];
  for (const [file, from] of allowed)
    assert.deepEqual(await refusals(file, `import { a } from '${from}'; a();`), [], from);
});

test('an import cannot hide in a call', async () => {
  for (const file of [page, 'src/web/components/link/a.tsx', 'src/worker/handlers/a.ts'])
    assert.deepEqual(await refusals(file, "export const a = import('./b.ts');"), syntax, file);
});

test('shared code may use the types of the schemas and nothing else of them', async () => {
  const code = "import type { Data } from '../data/schema.ts'; export type A = Data;";
  assert.deepEqual(await refusals('src/shared/a.ts', code), []);
});
