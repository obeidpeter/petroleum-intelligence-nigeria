import assert from 'node:assert/strict';
import test from 'node:test';
import { importWebModule } from '../../../scripts/lib/bundle.ts';
import { publicDataset } from '../../../src/data/dataset.ts';
import { validate } from '../../../src/data/validate.ts';
import type { Dataset } from '../../../src/shared/types.ts';
import { makeBoundaries, makeDataset, makeFiles } from '../../fixtures/data.ts';
import { grow } from '../../fixtures/grow.ts';

const web = await importWebModule<typeof import('./render.tsx')>('tests/unit/web/render.tsx');

/** Every page and every part that needs an action first, as HTML text. */
function renderAll(dataset: Dataset): string {
  const source = Object.values(dataset.sources)[0];
  const line = dataset.reconciliation;
  return [
    ...web.pages.map((page) => web.renderPage(page.id, dataset)),
    web.renderPage('founders', dataset, dataset.founders.routes[0]?.id),
    web.renderPage('atlas', dataset, dataset.gis.assets[0]?.id),
    web.renderMap(dataset, makeBoundaries()),
    web.renderAnswer(dataset, {
      title: `Briefing ${line}`,
      lines: [{ type: line, text: line }],
      sources: [{ title: line, url: source?.url ?? '', period: line }],
      metric: 'combined',
      periods: ['2025-01', '2025-02'],
      chart: true,
      atlas: 'all',
    }),
  ].join('\n');
}

/** A copy of the dataset with every text changed, except the ones that other records refer to. */
function changeText(dataset: Dataset, change: (key: string, text: string) => string): Dataset {
  const kept = /^(id|source|layer|period|status|checkedOn|estimate_as_of|unit)$/;
  const walk = (key: string, value: unknown): unknown => {
    if (typeof value === 'string') return kept.test(key) ? value : change(key, value);
    if (Array.isArray(value)) return value.map((item) => walk(key, item));
    if (typeof value === 'object' && value)
      return Object.fromEntries(
        Object.entries(value).map(([name, item]) => [name, walk(name, item)]),
      );
    return value;
  };
  const changed = walk('', dataset) as Dataset;
  dataset.founders.routes.forEach((route, index) => {
    const copy = changed.founders.routes[index];
    if (copy) copy.source_ids = route.source_ids;
  });
  return changed;
}

test('every page folder is one page, and the address and place of each are its own', () => {
  for (const [folder, page] of Object.entries(web.features)) assert.equal(page.id, folder);
  const unique = (values: unknown[]) => new Set(values).size === values.length;
  assert.ok(unique(web.pages.map((page) => page.path)));
  assert.ok(unique(web.pages.map((page) => `${page.group} ${page.order}`)));
  assert.equal(web.homePage.id, 'overview');
});

test('layer colours, atlas links and counts come from the data', () => {
  const files = makeFiles();
  grow(files);
  const dataset = publicDataset(validate(files));
  const map = web.renderMap(dataset, makeBoundaries());
  assert.match(map, /fill="#336699"/);
  assert.match(map, /fill="#010203"/);
  const atlas = web.renderPage('atlas', dataset);
  assert.equal(atlas.match(/--swatch:#010203/g)?.length, 2, 'in the legend and the directory');
  assert.match(atlas, /2 of 2 public records/);
  assert.match(web.renderPage('overview', dataset), /2 documented assets across two layers\./);
  assert.match(web.renderPage('founders', dataset), /Compare two routes into/);
  assert.match(web.renderPage('founders', dataset, 'shop'), /href="#atlas\/alpha"/);
});

test('text from the data is shown as text, never as markup', () => {
  const html = renderAll(
    changeText(makeDataset(), (key, text) =>
      /url|catalogue/i.test(key) ? text : `<img src=x onerror="alert(1)"> & ${text}`,
    ),
  );
  assert.match(html, /&lt;img src=x onerror=(?:"|&quot;)alert\(1\)(?:"|&quot;)> &amp; /);
  assert.doesNotMatch(html, /<img/);
});

test('an address that is not https never becomes a link', () => {
  const links = (html: string) => [...html.matchAll(/ href="([^"]*)"/g)].map(([, href]) => href);
  const external = (html: string) =>
    links(html).filter((href) => !href?.startsWith('#') && !href?.startsWith('/data/'));
  const dataset = makeDataset();
  const original = renderAll(dataset);
  assert.ok(external(original).length > 10);
  assert.ok(external(original).every((href) => href?.startsWith('https://')));
  for (const link of original.matchAll(/<a [^>]*href="https:[^>]*>/g))
    assert.match(link[0], /target="_blank" rel="noopener"/);

  for (const address of ['javascript:alert(1)', 'http://publisher.example/']) {
    const html = renderAll(
      changeText(dataset, (key, text) => (/url|catalogue/i.test(key) ? address : text)),
    );
    assert.deepEqual(external(html), []);
    assert.match(html, /Oil report/);
  }
});
