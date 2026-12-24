// The glossary as the worker writes it. This file is the example for the tests of a page: it opens
// addresses, reads what a reader would read, and works out what to expect from the records.
import assert from 'node:assert/strict';
import test from 'node:test';
import { firstSentence } from '../../../../src/web/lib/text.ts';
import { openSite, type Page } from '../site.ts';

const site = await openSite();
const terms = site.data.glossary;
const names = (page: Page) => page.all('#terms dt').map((item) => page.text(item));
const count = (page: Page) => page.text('.live-form [role="status"]');

// ---------- The list ----------

test('the list has every term once, by letter, with the first sentence of its definition', async () => {
  const page = await site.open('/glossary');
  assert.deepEqual(names(page).sort(), terms.map(({ term }) => term).sort());
  assert.equal(count(page), `${terms.length} terms`);
  for (const { id, definition } of terms) {
    const row = page.one(`#terms dt:has(> a[href="/glossary/${id}"]) + dd`);
    assert.equal(page.text(row), firstSentence(definition));
  }
  const letters = page.all('#terms section').map((section) => page.text(page.one('h3', section)));
  assert.deepEqual(letters, [...new Set(letters)].sort());
  for (const section of page.all('#terms section'))
    for (const name of page.all('dt', section))
      assert.equal(page.text(name)[0]?.toUpperCase(), page.text(page.one('h3', section)));
});

test('the letters at the top lead to the terms, and a letter without terms is not there', async () => {
  const page = await site.open('/glossary');
  const [nav] = page.all('nav[aria-label="Letters"]');
  assert.ok(nav);
  const first = new Set(terms.map(({ term }) => term[0]?.toUpperCase()));
  const linked = page.all('a', nav).map((link) => page.text(link));
  assert.deepEqual(linked, [...first].sort());
});

test('words find the terms whose name fits best', async () => {
  const best = async (words: string) =>
    names(await site.open(`/glossary?q=${encodeURIComponent(words)}`))[0];
  const nameOf = (id: string) => terms.find((term) => term.id === id)?.term;
  assert.equal(await best('barrel'), nameOf('barrel'));
  // An abbreviation, in any letters, and a spelling mistake.
  assert.equal(await best('pms'), nameOf('petrol'));
  assert.equal(await best('royalti'), nameOf('royalty'));
  const corrected = await site.open('/glossary?q=condensat%C3%A9');
  assert.equal(names(corrected)[0], nameOf('condensate'));
});

test('a corrected spelling is said', async () => {
  const page = await site.open('/glossary?q=condensete');
  assert.match(page.text('#terms'), /^No term has “condensete”\. These are for “condensate”\./);
});

test('a subject leaves only its own terms, and the filters show what is set', async () => {
  const gas = terms.filter(({ category }) => category === 'gas');
  const page = await site.open('/glossary?category=gas');
  assert.deepEqual(names(page).sort(), gas.map(({ term }) => term).sort());
  assert.equal(count(page), `${gas.length} of ${terms.length} terms`);
  assert.equal(page.one('#glossary-category option[selected]').attribs['value'], 'gas');
  assert.equal(page.text('title'), 'Gas: glossary');
  assert.equal(page.one('.live-form a').attribs['href'], '/glossary');
  const both = await site.open('/glossary?category=gas&q=flare');
  assert.equal(both.one('#glossary-words').attribs['value'], 'flare');
  assert.ok(names(both).length < gas.length);
});

test('when nothing is found, the page says so and names a way on', async () => {
  const nothing = await site.open('/glossary?q=zzzz');
  assert.equal(count(nothing), `0 of ${terms.length} terms`);
  assert.equal(nothing.text('#terms .message-title'), 'No term matches “zzzz”');
  assert.equal(nothing.one('#terms a').attribs['href'], '/search?q=zzzz');
  // There are some, but not in this subject.
  const elsewhere = await site.open('/glossary?q=flare&category=units');
  const all = names(await site.open('/glossary?q=flare')).length;
  assert.match(elsewhere.text('#terms'), new RegExp(`${all} terms in other subjects do\\.`));
  assert.equal(elsewhere.one('#terms a').attribs['href'], '/glossary?q=flare');
});

test('a link with a value that the page does not have gets the usual one, and a notice', async () => {
  const page = await site.open('/glossary?category=prices&unit=gallons&utm=1');
  assert.equal(names(page).length, terms.length);
  const notices = page.all('.notice-address p').map((notice) => page.text(notice));
  assert.equal(notices.length, 2);
  assert.match(notices[0] ?? '', /asks for the subject “prices”.*shows “All subjects” instead/);
  assert.match(notices[1] ?? '', /asks for the unit “gallons”.*shows “barrels” instead/);
});

test('a problem with the converter is named where the page opens, with a way to it', async () => {
  const written = async (amount: string) => {
    const page = await site.open(`/glossary?amount=${amount}`);
    const [notice] = page.all('.notice-address p');
    return {
      notice: notice && page.text(notice),
      jump: page.all('.notice-address a').map(({ attribs }) => attribs['href']),
      field: page.one('#converter-amount').attribs['value'],
    };
  };
  const rule = 'It has to be a number from 0 to 1 trillion, such as 1,716.74.';
  const jump = ['#converter'];
  assert.deepEqual(await written('1716,74'), {
    notice: `The link gives “1716,74” as the amount to convert. ${rule} Go to the converter`,
    jump,
    field: '1716,74',
  });
  // The start of a number that is too long is another number.
  assert.deepEqual(await written('1'.repeat(40)), {
    notice: `The link gives “${'1'.repeat(30)}…” as the amount to convert. ${rule} Go to the converter`,
    jump,
    field: '',
  });
  assert.deepEqual(await written('1,716.74'), { notice: undefined, jump: [], field: '1,716.74' });
});

test('the name of a unit that is no term leads to the converter', async () => {
  for (const [words, unit] of [
    ['tonne', 'tonnes of crude oil'],
    ['Litres', 'litres'],
    ['kb', 'thousand barrels \\(kb\\)'],
  ]) {
    const page = await site.open(`/glossary?q=${words}`);
    assert.match(page.text('#terms'), new RegExp(`The converter on this page has ${unit}\\.`));
    assert.ok(page.one('#terms a[href="#converter"]'), words);
  }
  for (const words of ['zzzz', 'gas', 'lit', 'oil', 'ton'])
    assert.doesNotMatch(
      (await site.open(`/glossary?q=${words}`)).text('#terms'),
      /The converter/,
      words,
    );
});

test('letters stand above a long list only, and each leads to terms', async () => {
  const letters = async (query: string) =>
    (await site.open(`/glossary${query}`)).all('.glossary-letters a').length;
  assert.equal(await letters(''), new Set(terms.map(({ term }) => term[0]?.toUpperCase())).size);
  assert.equal(await letters('?category=units'), 0);
});

// ---------- The page of a term ----------

test('a term has its whole definition, its example, its related terms and its sources', async () => {
  for (const { id, term, definition, example, related, cites } of terms) {
    const page = await site.open(`/glossary/${id}`);
    assert.equal(page.text('h1'), term);
    assert.equal(
      [page.text('.lede'), ...page.all('.lede ~ .prose').map((p) => page.text(p))].join(' '),
      [definition, ...(example ? [`Example. ${example}`] : [])].join(' ').replace(/\s+/g, ' '),
    );
    for (const other of related) assert.ok(page.all(`aside a[href="/glossary/${other}"]`).length);
    const sources = page.all('#sources li').map((item) => page.text(item));
    assert.equal(sources.length, cites.length, id);
    for (const [index, { source, locator = '' }] of cites.entries()) {
      const { title } = site.data.sources.find((item) => item.id === source) ?? {};
      assert.ok(sources[index]?.startsWith(title ?? '?'), id);
      // Only the first letter of a locator can change.
      assert.ok(sources[index]?.includes(locator.slice(1)), id);
      // The page about the source says on what terms it is used and what else relies on it.
      assert.ok(page.all(`#sources a[href="/sources/${source}"]`).length, id);
    }
  }
});

test('a term that does not exist gives the page for that', async () => {
  assert.equal((await site.fetch('/glossary/no-such-term')).status, 404);
});

/** The site with one more term, and with a sentence that uses it. */
async function openWithTerm(sentence: string) {
  const [first, ...others] = structuredClone(site.data.guide);
  const [term, ...rest] = structuredClone(terms);
  assert.ok(first?.paragraphs[0] && term);
  first.paragraphs[0].text = sentence;
  const changed = await openSite({
    data: {
      ...site.data,
      guide: [first, ...others],
      glossary: [
        { ...term, id: 'zebra-lease', term: 'Zebra lease (ZXL)', related: [] },
        { ...term, id: 'zebra-lease-fee', term: 'Zebra lease fee', related: [] },
        term,
        ...rest,
      ],
    },
  });
  const page = await changed.open('/glossary/zebra-lease');
  return page.all('#uses a').map((link) => page.text(link));
}

test('a term names the pages that use it', async () => {
  const title = site.data.guide[0]?.title;
  assert.deepEqual(await openWithTerm('A company with a zebra lease pays.'), [title]);
  assert.deepEqual(await openWithTerm('Zebra leases are rare.'), [title]);
  assert.deepEqual(await openWithTerm('A company with a ZXL pays.'), [title]);
});

test('a part of a word, small letters for an abbreviation or a longer term are no use of it', async () => {
  for (const sentence of [
    'A zebra leasehold is something else.',
    'The code zxl means nothing.',
    'There is a zebra lease fee.',
  ])
    assert.deepEqual(await openWithTerm(sentence), [], sentence);
});

test('a long list of pages is folded, and none is left out', async () => {
  const page = await site.open('/glossary/downstream');
  const folds = page.all('#uses details');
  assert.ok(folds.length);
  for (const fold of folds) {
    const hidden = page.all('a', fold).length;
    assert.equal(page.text(page.one('summary', fold)), `${hidden} more`);
  }
});

// ---------- The converter without scripts ----------

test('the converter works as a form', async () => {
  const page = await site.open('/glossary?q=gas&amount=1%2C716.74&unit=thousand-barrels');
  const [form] = page.all('form[aria-label="Convert units"]');
  assert.ok(form);
  assert.equal(form.attribs['action'], '/glossary#converter');
  assert.equal(page.one('#converter-amount', form).attribs['value'], '1,716.74');
  assert.equal(page.one('option[selected]', form).attribs['value'], 'thousand-barrels');
  // The filters of the list stay.
  assert.equal(page.one('input[type="hidden"][name="q"]', form).attribs['value'], 'gas');
  assert.match(page.text(page.one('dl', form)), /litres ?about 273 million/);
});

test('an amount that is no number gets a sentence beside the field and no result', async () => {
  const page = await site.open('/glossary?amount=many');
  const field = page.one('#converter-amount');
  assert.equal(field.attribs['aria-invalid'], 'true');
  assert.equal(
    page.text(`#${field.attribs['aria-describedby']}`),
    'It has to be a number from 0 to 1 trillion, such as 1,716.74.',
  );
  assert.equal(page.all('#converter dl').length, 0);
});
