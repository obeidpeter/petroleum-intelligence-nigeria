import assert from 'node:assert/strict';
import test from 'node:test';
import { siteData } from '../../../src/data/dataset.ts';
import { validate } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { makeFiles } from '../../fixtures/data.ts';
import { makeWorker } from '../../fixtures/worker.ts';

const changes: Entity.Change[] = [
  {
    id: '2025-04-01-first-figures',
    date: '2025-04-01',
    kind: 'data',
    title: 'The first figures',
    text: 'Three months.',
  },
  {
    id: '2025-04-02-a-correction',
    date: '2025-04-02',
    kind: 'correction',
    title: 'Oil & gas: "1 < 2" ]]>',
    text: 'The figure for January was > 9 & is < 5.',
    links: ['glossary/mmscf', 'map/alpha'],
  },
];

async function feed(records: Entity.Change[], headers: Record<string, string> = {}) {
  const files = makeFiles();
  for (const change of records) files[`changes/${change.id}.json`] = change;
  const worker = makeWorker({ data: siteData(validate(files)) });
  return worker.fetch(new Request('https://site.example/feed.xml?x=1', { headers }));
}

/** The texts of an element, with the escaped signs turned back. */
const texts = (xml: string, name: string) =>
  [...xml.matchAll(new RegExp(`<${name}>([^<]*)</${name}>`, 'g'))].map(([, text = '']) =>
    text
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&quot;', '"')
      .replaceAll('&amp;', '&'),
  );

test('the feed lists the changes, the newest first, with complete addresses', async () => {
  const response = await feed(changes);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/atom+xml; charset=UTF-8');
  const xml = await response.text();
  const newest = 'https://site.example/changes#2025-04-02-a-correction';
  const oldest = 'https://site.example/changes#2025-04-01-first-figures';
  assert.deepEqual(texts(xml, 'id'), ['https://site.example/feed.xml', newest, oldest]);
  assert.deepEqual(texts(xml, 'title').slice(1), ['Oil & gas: "1 < 2" ]]>', 'The first figures']);
  assert.deepEqual(texts(xml, 'summary'), [
    'The figure for January was > 9 & is < 5.',
    'Three months.',
  ]);
  // Midnight in Lagos. The feed as a whole is as new as its newest entry.
  const [day, before] = ['2025-04-02T00:00:00+01:00', '2025-04-01T00:00:00+01:00'];
  assert.deepEqual(texts(xml, 'updated'), [day, day, before]);
  const links = [...xml.matchAll(/<link rel="(\w+)"[^>]*href="([^"]*)"/g)].map(
    ([, rel, href]) => `${rel} ${href}`,
  );
  assert.deepEqual(links, [
    'self https://site.example/feed.xml',
    'alternate https://site.example/changes',
    `alternate ${newest}`,
    'related https://site.example/glossary/mmscf',
    'related https://site.example/map?asset=alpha',
    `alternate ${oldest}`,
  ]);
  assertWellFormed(xml);
});

test('a site without changes still has a valid feed', async () => {
  const xml = await (await feed([])).text();
  assert.doesNotMatch(xml, /<entry>/);
  assert.deepEqual(texts(xml, 'updated'), ['2025-04-02T00:00:00+01:00']);
  assertWellFormed(xml);
});

test('a reader that has the current feed gets no copy', async () => {
  const tag = (await feed(changes)).headers.get('etag') ?? '';
  const response = await feed(changes, { 'if-none-match': tag });
  assert.equal(response.status, 304);
  assert.equal(await response.text(), '');
});

/** Every element is closed in order, and no sign is left that means something in XML. */
function assertWellFormed(xml: string) {
  const open: string[] = [];
  const rest = xml
    .replace(/^<\?xml version="1\.0" encoding="utf-8"\?>/, '')
    .replace(/<(\/?)([\w:]+)((?: [\w:]+="[^"<]*")*)(\/?)>/g, (_, end, name: string, _a, empty) => {
      if (end) assert.equal(open.pop(), name);
      else if (!empty) open.push(name);
      return '';
    });
  assert.deepEqual(open, []);
  assert.doesNotMatch(rest, /[<>]|&(?!(?:amp|lt|gt|quot);)/);
}
