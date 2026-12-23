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

test('an address from the data needs ExternalLink', async () => {
  for (const link of [
    '<a href={source.catalogue}>Catalogue</a>',
    '<a href={`${source.url}#page=2`}>Report</a>',
    '<a href={`https://${host}/`}>Report</a>',
    '<a {...link}>Report</a>',
  ])
    assert.deepEqual(await refusals(page, `export const a = ${link};`), syntax, link);
  for (const link of [
    '<a href="#atlas">Atlas</a>',
    '<a href={`#atlas/${asset.id}`}>Atlas</a>',
    '<a href="/data/public.json">Download</a>',
    '<ExternalLink href={source.url}>Report</ExternalLink>',
  ])
    assert.deepEqual(await refusals(page, `export const a = ${link};`), [], link);
});

test('functions that the oldest supported browsers lack are refused', async () => {
  for (const file of ['src/web/lib/links.ts', 'src/shared/links.ts']) {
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
    ['src/web/main.tsx', './pages/overview/exports.ts'],
    [page, 'zod'],
    [page, 'node:fs'],
    ['src/web/lib/a.ts', '../../worker/headers.ts'],
    ['src/worker/handlers/a.ts', '../../data/load.ts'],
    ['src/worker/handlers/a.ts', '../../web/lib/links.ts'],
    ['src/worker/handlers/a.ts', 'node:crypto'],
    ['src/assistant/intents/a/index.ts', '../../../worker/reviewer-fixture.ts'],
    ['src/shared/a.ts', '../data/schema.ts'],
    ['src/shared/a.ts', 'zod'],
    ['src/data/a.ts', '../assistant/contract.ts'],
    ['scripts/lib/a.ts', '../../src/web/lib/links.ts'],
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
    ['src/web/app/pages.ts', '../pages/index.gen.ts'],
    ['src/worker/handlers/a.ts', '../../assistant/legacy/index.ts'],
    ['src/worker/index.ts', 'virtual:version'],
    ['src/assistant/intents/a/index.ts', '../../contract.ts'],
    ['src/assistant/intents/a/index.ts', '../../../shared/periods.ts'],
    ['src/data/checks/a.ts', '../../shared/periods.ts'],
    ['scripts/ingest/a/index.ts', '../../../src/data/load.ts'],
  ];
  for (const [file, from] of allowed)
    assert.deepEqual(await refusals(file, `import { a } from '${from}'; a();`), [], from);
});

test('an import cannot hide in a call', async () => {
  for (const file of [page, 'src/web/components/external-link/a.tsx', 'src/worker/handlers/a.ts'])
    assert.deepEqual(await refusals(file, "export const a = import('./b.ts');"), syntax, file);
});

test('shared code may use the types of the schemas and nothing else of them', async () => {
  const code = "import type { Data } from '../data/schema.ts'; export type A = Data;";
  assert.deepEqual(await refusals('src/shared/a.ts', code), []);
});
