import assert from 'node:assert/strict';
import test from 'node:test';
import {
  answerFrom,
  fromQuotes,
  quote,
  quotes,
  type Quote,
} from '../../../src/assistant/respond/quote.ts';
import { formatMoney } from '../../../src/shared/format.ts';
import { realContext as context } from '../../fixtures/assistant.ts';

const { guide, glossary, routes, sources, fees } = context.data;
const known = <Value>(value: Value | undefined): Value => {
  assert.ok(value !== undefined);
  return value;
};
const read = (address: string): Quote => known(quote(address, context));

test('a paragraph comes with its own sources and the page of its section', () => {
  const section = known(guide.find(({ id }) => id === 'about-reuse'));
  const own = read('about-reuse/1');
  assert.equal(own.label, section.title);
  assert.equal(own.text, section.paragraphs[1]?.text);
  assert.deepEqual(own.cites, section.paragraphs[1]?.cites);
  assert.deepEqual(own.entities, ['guide/about-reuse']);
  assert.equal(own.links.length, 1);

  // Without a number, the summary stands on the sources of the whole section.
  const all = read('about-reuse');
  assert.equal(all.text, section.summary);
  assert.equal(all.cites.length, section.paragraphs.flatMap(({ cites }) => cites).length);
});

test('one paragraph of the guide to the Act says who the Authority and the Commission are', () => {
  for (const { id, paragraphs } of guide.filter((section) => section.id.startsWith('pia-')))
    paragraphs.forEach((_, at) =>
      assert.doesNotMatch(
        read(`${id}/${at}`).text,
        /\bthe (Authority|Commission)\b/,
        `${id}/${at}`,
      ),
    );
});

test('a term and a permit come with the pages that show them', () => {
  const depot = known(glossary.find(({ id }) => id === 'depot'));
  assert.equal(read('term/depot').text, depot.definition);

  const route = known(routes.find(({ id }) => id === 'filling-station'));
  const permit = known(route.permits.find(({ id }) => id === 'licence-to-operate'));
  const own = read('route/filling-station/licence-to-operate');
  assert.match(own.label, new RegExp(`${permit.authority} \\(${route.name}\\)$`));
  assert.deepEqual(own.cites, permit.cites);
  assert.deepEqual(
    own.links.map(({ to }) => to),
    [permit.apply, 'business/filling-station'],
  );
});

test('a permit does not speak of fees shown next to it', () => {
  for (const { id, permits } of routes)
    for (const permit of permits)
      assert.doesNotMatch(read(`route/${id}/${permit.id}`).text, /fees? shown/i);
});

test('a document says what it covers when it is about certain years', () => {
  const dated = known(sources.find(({ period }) => /^\d{4}$/.test(period ?? '')));
  assert.match(read(`sources/${dated.id}`).text, new RegExp(`It covers ${dated.period}\\.$`));
  const months = known(sources.find(({ period }) => /^\w+ \d{4} to \w+ \d{4}$/.test(period ?? '')));
  assert.ok(read(`sources/${months.id}`).text.endsWith(` It covers ${months.period}.`));
  const round = known(sources.find(({ period }) => period === '2026 licensing round'));
  assert.equal(read(`sources/${round.id}`).text, `${round.title}.`);
});

test('a line of a table of fees has its amount and its place', () => {
  const table = known(fees.find(({ rows }) => rows[0]?.amount && rows[0].locator));
  const row = known(table.rows[0]);
  const own = read(`fees/${table.id}/0`);
  assert.ok(own.text.startsWith(`${row.item}: ${formatMoney(row.amount ?? 0, row.currency)}.`));
  assert.deepEqual(own.cites, [{ source: table.source, locator: row.locator }]);
});

test('an address without a record has no quote', () => {
  for (const address of [
    'no-such-section/0',
    'about-reuse/99',
    'term/no-such-term',
    'route/filling-station/no-such-permit',
    'route/no-such-route/licence-to-operate',
    'sources/no-such-source',
    'fees/no-such-table/0',
    'constructor',
    '',
  ])
    assert.equal(quote(address, context), undefined, address);
});

test('several addresses are read in order, and a range stands for each of its numbers', () => {
  const texts = (addresses: string) => quotes(addresses, context).map(({ text }) => text);
  assert.deepEqual(texts('about-reuse/1-3'), texts('about-reuse/1 about-reuse/2 about-reuse/3'));
  assert.deepEqual(texts('term/depot about-reuse/0'), [
    read('term/depot').text,
    read('about-reuse/0').text,
  ]);
  assert.deepEqual(texts('no-such-section/0 term/depot'), [read('term/depot').text]);
});

test('paragraphs of one section become a list, and a page can be linked without its text', () => {
  const { blocks, links, entities } = fromQuotes(
    quotes('about-reuse/0 about-reuse/1 +term/depot', context),
  );
  assert.deepEqual(
    blocks.map(({ type, label }) => [type, label]),
    [['list', read('about-reuse/0').label]],
  );
  assert.ok(entities.includes('term/depot'));
  assert.ok(links.some(({ label }) => label.includes('Depot')));
});

const frame = { title: 'A title', reading: 'A test.', query: { intent: 'meta' } } as const;

test('an answer has the quotes between the blocks of the intent', () => {
  const [before, after] = ['Before', 'After'].map(
    (label) => ({ type: 'text', label, text: 'Text.' }) as const,
  );
  const draft = answerFrom(
    'term/depot',
    {
      ...frame,
      before: before ? [before] : [],
      after: after ? [after] : [],
      cites: [{ source: 'oil' }],
    },
    context,
  );
  assert.deepEqual(
    draft?.blocks?.map(({ label }) => label),
    ['Before', 'Depot', 'After'],
  );
  assert.deepEqual(draft?.cites?.at(-1), { source: 'oil' });
  assert.deepEqual(draft?.query.entities, ['term/depot']);
  assert.equal(draft?.kind, 'answer');
});

test('an answer does not repeat its first line', () => {
  const [first = '', ...rest] = read('term/depot').text.split(/(?<=\.) /);
  const draft = answerFrom(
    'term/depot',
    { ...frame, title: `Yes. ${first.slice(0, -1)}` },
    context,
  );
  const [block] = draft?.blocks ?? [];
  assert.equal(block?.type === 'text' && block.text, rest.join(' '));
});

test('there is no answer without the texts it stands on', () => {
  assert.equal(answerFrom('term/no-such-term', frame, context), null);
  // An intent may also bring all of its blocks itself.
  assert.ok(answerFrom('', frame, context));
});
