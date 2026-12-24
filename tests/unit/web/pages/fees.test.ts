// The page with the official fees as the worker writes it. What to expect is worked out from the
// records and never with the code of the page.
import assert from 'node:assert/strict';
import test from 'node:test';
import { findFee } from '../../../../src/shared/costs.ts';
import { formatMoney } from '../../../../src/shared/format.ts';
import type { Entity } from '../../../../src/shared/types.ts';
import { matching } from '../../../../src/web/pages/fees/matching.ts';
import { openSite, type Element, type Page } from '../site.ts';

const site = await openSite();
const { fees: tables, routes, sources } = site.data;
type Table = Entity.FeeTable;
type Row = Table['rows'][number];

const all = tables.flatMap((table) => table.rows.map((row) => ({ table, row })));
const placeOf = (table: { id: string }, row: { id: string }) => `${table.id}-${row.id}`;
const shortName = ({ authority }: Table) => /\(([^()]+)\)$/.exec(authority)?.[1] ?? '';

const open = (query: Record<string, string> = {}) =>
  site.open(`/business/fees?${new URLSearchParams(query).toString()}`);
const rows = (page: Page): Element[] => page.all('#fees tbody tr[id]');
const places = (page: Page) => rows(page).map(({ attribs }) => attribs['id'] ?? '');
const count = (page: Page) => page.text('.live-form [role="status"]');

/** The rows that a route pays, now or in the place of the first ones in a later year. */
const namedBy = ({ costs }: Entity.Route) => {
  const paid = costs.flatMap(({ fee }) => fee ?? []);
  const later = paid.flatMap((fee) => {
    const next = findFee(tables, fee)?.everyYear;
    return next && next !== 'same-fee' ? next : [];
  });
  return new Set([...paid, ...later].map(({ table, row }) => `${table}-${row}`));
};

// ---------- Everything ----------

test('every fee is there once, with its amount, its words, its place and its note', async () => {
  const page = await open();
  assert.deepEqual(places(page).sort(), all.map(({ table, row }) => placeOf(table, row)).sort());
  assert.equal(count(page), `${all.length} fees`);
  for (const { table, row } of all) {
    const element = page.one(`tr[id="${placeOf(table, row)}"]`);
    const link = page.one('th a', element);
    assert.equal(page.text(link), row.item);
    assert.equal(link.attribs['href'], `#${placeOf(table, row)}`);
    const amount = page.text(page.one('td.num', element));
    if (row.amount) assert.ok(amount.startsWith(formatMoney(row.amount, row.currency)), row.id);
    // Whatever the schedule adds to the amount is there in its own words.
    if (!/^\D*[\d,.]+$/.test(row.printed)) assert.ok(amount.includes(row.printed), row.printed);
    if (row.note) assert.ok(page.text(element).includes(row.note), row.note);
  }
});

test('each schedule says who set it, whether it is in force, and where to read all of it', async () => {
  const page = await open();
  for (const table of tables) {
    const section = page.one(`section[id="${table.id}"]`);
    const text = page.text(section);
    assert.equal(page.text(page.one('h2', section)), table.title);
    assert.ok(text.includes(table.authority.replace(/ \([^()]+\)$/, '')), table.id);
    assert.equal(/In force since \d/.test(text), table.status === 'in-force', table.id);
    assert.equal(text.includes('The start date is not confirmed.'), table.status !== 'in-force');
    assert.match(text, new RegExp(`${table.rows.length} fees, not the whole schedule`));
    const { url } = sources.find(({ id }) => id === table.source) ?? {};
    assert.equal(page.all(`aside a[href="${url}"]`, section).length, 1);
    assert.equal(page.all(`#documents a[href="${url}"]`).length, 1);
    // Beside a group of rows, or in each row where they differ.
    for (const { locator } of table.rows) {
      const page_ = /page \w+$/.exec(locator)?.[0] ?? locator;
      assert.ok(text.toLowerCase().includes(page_.toLowerCase()), `${table.id}: ${locator}`);
    }
  }
});

test('the authority with the most fees comes first, and each one keeps together', async () => {
  const page = await open();
  const shown = page.all('#fees section').map(({ attribs }) => {
    const table = tables.find(({ id }) => id === attribs['id']);
    assert.ok(table);
    return table.authority;
  });
  const sizes = new Map<string, number>();
  for (const { table } of all) sizes.set(table.authority, (sizes.get(table.authority) ?? 0) + 1);
  const order = [...new Set(shown)];
  assert.equal(shown.filter((name, index) => name !== shown[index - 1]).length, order.length);
  for (const [index, name] of order.entries())
    assert.ok((sizes.get(name) ?? 0) >= (sizes.get(order[index + 1] ?? '') ?? 0));
});

test('every business that names a fee is beside it, with a link', async () => {
  const page = await open();
  for (const { table, row } of all) {
    const place = placeOf(table, row);
    const element = page.one(`tr[id="${place}"]`);
    const payers = routes.filter((route) => namedBy(route).has(place));
    const links = page.all('td:last-child a', element).map(({ attribs }) => attribs['href']);
    if (payers.length === routes.length) assert.deepEqual(links, ['/business'], place);
    else
      for (const { id } of payers) assert.ok(links.includes(`/business/${id}`), `${place} ${id}`);
    assert.ok(links.length > 0, `nobody pays ${place}`);
  }
});

test('a fee with a processing fee says what both come to', async () => {
  const page = await open();
  const pairs = all.filter(({ row }) => row.id.endsWith('-processing'));
  assert.ok(pairs.length > 0);
  for (const { table, row: charge } of pairs) {
    const row = table.rows.find(({ id }) => `${id}-processing` === charge.id);
    if (!row) continue;
    const text = page.text(page.one(`tr[id="${placeOf(table, row)}"] th`));
    const isSum = row.currency === charge.currency && !row.per && !charge.per;
    const sum = formatMoney((row.amount ?? 0) + (charge.amount ?? 0), row.currency);
    assert.ok(
      text.includes(isSum ? `it comes to ${sum}.` : 'A processing fee is paid with it.'),
      text,
    );
  }
});

// ---------- Finding one ----------

const grouped = (amount: number, sign: string) =>
  String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, sign);

test('an amount finds the fees with it, however it is written', async () => {
  const amounts = new Set(
    all.flatMap(({ row }) => (row.amount && row.amount >= 1000 ? row.amount : [])),
  );
  assert.ok(amounts.size > 5);
  for (const amount of amounts) {
    const expected = all.filter(({ row }) => row.amount === amount);
    const found = await Promise.all(
      [
        String(amount),
        grouped(amount, ','),
        `₦${grouped(amount, ',')}`,
        `N ${grouped(amount, ',')}`,
        `NGN ${grouped(amount, ' ')}`,
        `$${amount}`,
      ].map(async (words) => places(await open({ q: words }))),
    );
    for (const list of found) assert.deepEqual(list, found[0], String(amount));
    for (const { table, row } of expected)
      assert.ok(found[0]?.includes(placeOf(table, row)), `${amount} does not find ${row.id}`);
    // A row with another amount is there only because it names this one, as a sum or in its words.
    const page = await open({ q: String(amount) });
    for (const row of rows(page))
      assert.ok(
        page.text(row).replace(/[,\s]/g, '').includes(String(amount)),
        `${amount}: ${page.text(row)}`,
      );
  }
});

test('the name of every fee finds it', async () => {
  for (const { table, row } of all) {
    const page = await open({ q: row.item });
    assert.deepEqual(page.all('[data-notices] > *'), [], row.item);
    assert.ok(places(page).includes(placeOf(table, row)), row.item);
  }
});

test('the name of a business finds everything that it pays', async () => {
  for (const route of routes) {
    const found = places(await open({ q: route.name.toLowerCase() }));
    for (const place of namedBy(route)) assert.ok(found.includes(place), `${route.id}: ${place}`);
  }
});

test('a word that a fee has does not bring the fees of a business with it in the name', () => {
  const calibration = { words: new Set(['tank', 'calibration']), payers: ['Filling station'] };
  const reservation = {
    words: new Set(['name', 'reservation']),
    payers: ['Testing and calibration'],
  };
  const items = [calibration, reservation];
  assert.deepEqual(matching(items, 'calibration').found, [calibration]);
  assert.deepEqual(matching(items, 'testing and calibration').found, [reservation]);
  assert.deepEqual(matching(items, 'testing').found, [reservation]);
  assert.deepEqual(matching(items, 'station fees').found, [calibration]);
});

test('a number is not the beginning of a longer one, unless nothing else fits', () => {
  const small = { words: new Set(['100000']), payers: [] };
  const large = { words: new Set(['1000000']), payers: [] };
  assert.deepEqual(matching([small, large], '100,000').found, [small]);
  assert.deepEqual(matching([small, large], '10000').found, [small, large]);
  assert.deepEqual(matching([small, large], '99').found, []);
});

test('a corrected spelling is said', async () => {
  const page = await open({ q: 'calibraton' });
  assert.match(page.text('#fees'), /^No fee has “calibraton”\. These are for “calibration”\./);
  assert.ok(rows(page).length > 0);
});

test('words that every fee has leave all of them', async () => {
  assert.equal(count(await open({ q: 'fees' })), `${all.length} of ${all.length} fees`);
});

test('an authority leaves only its own fees, and both filters work together', async () => {
  for (const name of new Set(tables.map(shortName))) {
    const own = all.filter(({ table }) => shortName(table) === name);
    const page = await open({ authority: name.toLowerCase() });
    assert.deepEqual(
      places(page).sort(),
      own.map(({ table, row }) => placeOf(table, row)).sort(),
      name,
    );
    assert.equal(count(page), `${own.length} of ${all.length} fees`);
    assert.ok(page.text('option[selected]').startsWith(name));

    const [first] = own;
    assert.ok(first);
    const both = await open({ authority: name.toLowerCase(), q: first.row.item });
    assert.ok(places(both).includes(placeOf(first.table, first.row)));
    assert.ok(
      places(both).every((place) => own.some((item) => placeOf(item.table, item.row) === place)),
    );
  }
});

test('nothing found says that the schedule can have more, and leads on', async () => {
  const page = await open({ q: 'no-such-fee' });
  const text = page.text('#fees');
  assert.match(text, /^No fee matches “no-such-fee”/);
  assert.match(text, /does not mean that there is no such fee/);
  assert.equal(page.all('#fees a[href="#documents"]').length, 1);
  assert.equal(page.all('#fees a[href="/licensing"]').length, 1);
  assert.equal(page.all('#fees a[href="/search?q=no-such-fee"]').length, 1);
});

test('words that only another authority has lead to it', async () => {
  const names = [...new Set(tables.map(shortName))];
  const [here = '', other = ''] = names;
  const row = all.find(({ table }) => shortName(table) === other)?.row as Row;
  const page = await open({ authority: here.toLowerCase(), q: row.item });
  assert.ok(page.text('#fees').startsWith(`No ${here} fee matches`));
  const [link] = page.all('#fees a.button');
  assert.ok(link && page.text(link) === 'Look at all authorities');
  assert.ok(rows(await site.open(link.attribs['href'] ?? '')).length > 0);
});

test('an authority without fees here gets a notice, and all fees', async () => {
  const page = await open({ authority: 'opec' });
  assert.match(page.text('[data-notice-about="authority"]'), /“opec”.*“All authorities”/);
  assert.equal(rows(page).length, all.length);
});

test('a fee without a single amount shows the words of the schedule', async () => {
  const [table] = tables;
  assert.ok(table);
  const row: Row = {
    id: 'odd',
    group: 'Others',
    item: 'An odd permit',
    amount: null,
    currency: 'NGN',
    printed: '2% of the contract',
    locator: 'Page 9',
  };
  const { open: openOther } = await openSite({
    data: { ...site.data, fees: [{ ...table, rows: [row] }], routes: [], guide: [], calendar: [] },
  });
  const page = await openOther('/business/fees');
  const text = page.text(`tr[id="${table.id}-odd"]`);
  assert.match(text, /It depends/);
  assert.match(text, /2% of the contract/);
});
