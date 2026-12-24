// The page with the official fees as the worker writes it. What to expect is worked out from the
// records and never with the code of the page.
import assert from 'node:assert/strict';
import test from 'node:test';
import { findFee } from '../../../../src/shared/costs.ts';
import { formatMoney } from '../../../../src/shared/format.ts';
import type { Entity } from '../../../../src/shared/types.ts';
import { toWords } from '../../../../src/web/lib/fees.ts';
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

/** The fee that a processing or service charge is paid with. A row shows both. */
const feeOf = ({ rows }: Table, { id }: Row) =>
  rows.find(
    (row) =>
      `${row.id}-processing` === id ||
      (row.id.replace(/-fee$/, '-service-charge') === id && row.id !== id),
  );
const chargeOf = (table: Table, row: Row) =>
  table.rows.find((other) => feeOf(table, other) === row);
const fees = all.filter(({ table, row }) => !feeOf(table, row));
/** The place of the row on the page that has this row of a schedule. */
const shownAt = ({ table, row }: { table: Table; row: Row }) =>
  placeOf(table, feeOf(table, row) ?? row);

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
  assert.deepEqual(places(page).sort(), fees.map(({ table, row }) => placeOf(table, row)).sort());
  assert.equal(count(page), `${fees.length} fees`);
  for (const { table, row } of fees) {
    const element = page.one(`tr[id="${placeOf(table, row)}"]`);
    const link = page.one('th a', element);
    assert.equal(page.text(link), row.item);
    assert.equal(link.attribs['href'], `#${placeOf(table, row)}`);
    const amount = page.text(page.one('td.num', element));
    if (row.amount) assert.ok(amount.startsWith(formatMoney(row.amount, row.currency)), row.id);
    if (row.note) assert.ok(page.text(element).includes(row.note), row.note);
  }
});

test('whatever the schedule adds to an amount is there, and nothing is there twice', async () => {
  const page = await open();
  const wordsOf = (text: string) => new Set(toWords(text.replaceAll('liter', 'litre')));
  const small = wordsOf('for each every per a an of the p annum attract subsequently ngn usd');
  for (const { table, row } of all) {
    const place = page.one(`[id="${placeOf(table, row)}"]`);
    // The words of two cells have no space between them here.
    const shown = [place, ...page.all('*', place)].flatMap((part) => [...wordsOf(page.text(part))]);
    for (const word of wordsOf(row.printed))
      assert.ok(
        small.has(word) || shown.some((own) => own.startsWith(word)),
        `${row.printed}: ${word}`,
      );
  }
  for (const { table, row } of fees) {
    const cell = page.text(page.one(`tr[id="${placeOf(table, row)}"] td.num`));
    if (row.amount && row.per && !chargeOf(table, row))
      assert.equal(cell.split(formatMoney(row.amount, row.currency)).length, 2, cell);
  }
});

test('the schedules stand above the fees, each with the number that the filters leave', async () => {
  for (const query of [{}, { q: 'registration' }]) {
    const page = await open(query);
    const links = page.all('.fees-schedules li');
    assert.ok(links.length > 1);
    assert.deepEqual(
      links.map((item) => page.one('a', item).attribs['href']),
      page.all('#fees section').map(({ attribs }) => `#${attribs['id']}`),
    );
    for (const item of links) {
      const id = page.one('a', item).attribs['href']?.slice(1);
      const own = page.all(`section[id="${id}"] tbody tr[id]`).length;
      assert.equal(/\d+$/.exec(page.text(item))?.[0], String(own));
    }
  }
});

test('each schedule says who set it, whether it is in force, and where to read all of it', async () => {
  const page = await open();
  for (const table of tables) {
    const section = page.one(`section[id="${table.id}"]`);
    const text = page.text(section);
    const own = fees.filter((fee) => fee.table === table);
    assert.equal(page.text(page.one('h2', section)), table.title);
    assert.ok(text.includes(table.authority.replace(/ \([^()]+\)$/, '')), table.id);
    assert.equal(/In force since \d/.test(text), table.status === 'in-force', table.id);
    assert.equal(text.includes('The start date is not confirmed.'), table.status !== 'in-force');
    assert.match(text, new RegExp(`${own.length} fees, not the whole schedule`));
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
    const element = page.one(`tr[id="${shownAt({ table, row })}"]`);
    const payers = routes.filter((route) => namedBy(route).has(place));
    const links = page.all('.cost-table-source a', element).map(({ attribs }) => attribs['href']);
    if (payers.length === routes.length) assert.deepEqual(links, ['/business'], place);
    else
      for (const { id } of payers) assert.ok(links.includes(`/business/${id}`), `${place} ${id}`);
    assert.ok(links.length > 0, `nobody pays ${place}`);
  }
});

test('a processing fee stands with its fee, and its address leads there', async () => {
  const page = await open();
  const pairs = all.flatMap(({ table, row }) => {
    const charge = chargeOf(table, row);
    return charge ? [{ table, row, charge }] : [];
  });
  assert.ok(pairs.length > 10);
  for (const { table, row, charge } of pairs) {
    const element = page.one(`tr[id="${placeOf(table, row)}"]`);
    const own = page.text(page.one(`[id="${placeOf(table, charge)}"]`, element));
    assert.ok(own.includes(formatMoney(charge.amount ?? 0, charge.currency)), own);
    assert.match(own, /, (processing fee|application fee|service charge)/);
    const isSum = row.currency === charge.currency && row.per === charge.per;
    const sum = formatMoney((row.amount ?? 0) + (charge.amount ?? 0), row.currency);
    if (isSum) assert.ok(page.text(element).includes(`it comes to ${sum}`), sum);
    else assert.doesNotMatch(page.text(element), /it comes to/);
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
    for (const fee of expected)
      assert.ok(found[0]?.includes(shownAt(fee)), `${amount} does not find ${fee.row.id}`);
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
    page.none('[data-notices] > *', row.item);
    assert.ok(places(page).includes(shownAt({ table, row })), row.item);
  }
});

test('the name of a business finds everything that it pays', async () => {
  for (const route of routes) {
    const found = places(await open({ q: route.name.toLowerCase() }));
    for (const fee of all)
      if (namedBy(route).has(placeOf(fee.table, fee.row)))
        assert.ok(found.includes(shownAt(fee)), `${route.id}: ${fee.row.id}`);
  }
});

test('what people call a business finds everything that it pays, and says which one', async () => {
  for (const route of routes) {
    const paid = all.filter(({ table, row }) => namedBy(route).has(placeOf(table, row)));
    for (const alias of route.aliases) {
      const page = await open({ q: alias });
      for (const fee of paid)
        assert.ok(places(page).includes(shownAt(fee)), `${alias}: ${fee.row.id}`);
      if (alias.toLowerCase() !== route.name.toLowerCase())
        assert.ok(page.all(`.fees-hint a[href="/business/${route.id}"]`).length, alias);
    }
  }
});

test('everyday words find the fees of a business, and those of a company', async () => {
  const paidBy = {
    'filling-station': ['petrol station', 'fuel', 'station', 'gas station', 'stations'],
    'cng-refuelling': ['CNG station', 'station'],
    'lpg-refilling-plant': ['gas station', 'gas plant'],
    'lpg-distribution': ['cooking gas', 'cylinder'],
    'petroleum-haulage': ['tanker', 'tanker licence'],
  };
  for (const [id, list] of Object.entries(paidBy)) {
    const route = routes.find((item) => item.id === id);
    assert.ok(route);
    for (const q of list) {
      const found = places(await open({ q }));
      const paid = all.filter(({ table, row }) => namedBy(route).has(placeOf(table, row)));
      assert.ok(paid.length > 0);
      for (const fee of paid) assert.ok(found.includes(shownAt(fee)), `${q}: ${fee.row.id}`);
    }
  }
  const cac = all.filter(({ table }) => shortName(table) === 'CAC');
  for (const q of ['company registration', 'register a company'])
    for (const fee of cac) assert.ok(places(await open({ q })).includes(shownAt(fee)), q);
});

test('a word that a fee has does not bring the fees of a business with it in the name', () => {
  const calibration = {
    words: new Set(['tank', 'calibration']),
    payers: [{ name: 'Filling station', others: ['petrol station'] }],
    others: [],
  };
  const reservation = {
    words: new Set(['name', 'reservation']),
    payers: [{ name: 'Testing and calibration', others: ['calibration company'] }],
    others: ['book a name'],
  };
  const items = [calibration, reservation];
  assert.deepEqual(matching(items, 'calibration').found, [calibration]);
  assert.deepEqual(matching(items, 'testing and calibration').found, [reservation]);
  assert.deepEqual(matching(items, 'testing').found, [reservation]);
  assert.deepEqual(matching(items, 'station fees').found, [calibration]);
  assert.deepEqual(matching(items, 'petrol station').meant, ['Filling station']);
  assert.deepEqual(matching(items, 'filling station').meant, undefined);
  assert.deepEqual(matching(items, 'book a name').found, [reservation]);
});

test('a number is not the beginning of a longer one, unless nothing else fits', () => {
  const small = { words: new Set(['100000']), payers: [], others: [] };
  const large = { words: new Set(['1000000']), payers: [], others: [] };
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
  assert.equal(count(await open({ q: 'fees' })), `${fees.length} of ${fees.length} fees`);
});

test('an authority leaves only its own fees, and both filters work together', async () => {
  for (const name of new Set(tables.map(shortName))) {
    const own = fees.filter(({ table }) => shortName(table) === name);
    const page = await open({ authority: name.toLowerCase() });
    assert.deepEqual(
      places(page).sort(),
      own.map(({ table, row }) => placeOf(table, row)).sort(),
      name,
    );
    assert.equal(count(page), `${own.length} of ${fees.length} fees`);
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
  assert.equal(rows(page).length, fees.length);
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
