import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { siteData } from '../../../src/data/dataset.ts';
import { loadData } from '../../../src/data/load.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { datedItem, datedItems, nextFew, timesOf } from '../../../src/web/lib/dates.ts';
import { makeSite, type RecordOf } from '../../../src/web/lib/site.ts';

const site = makeSite(siteData(await loadData(join(root, 'data'))));
const [{ cites }] = site.calendar as [RecordOf<'calendar'>];
const event = (changes: Partial<Entity.Event>): RecordOf<'calendar'> => ({
  id: 'x',
  title: 'Something is due',
  kind: 'filing',
  deadline: 'by',
  certainty: 'confirmed',
  text: 'What to do.',
  cites,
  reviewedOn: '2026-12-23',
  ...changes,
});

test('an entry says who acts, how the day is set, what kind of date it is and where that is written', () => {
  for (const item of site.calendar) {
    const day = { date: '2027-01-15', lastSafeDay: '2027-01-15' };
    const entry = datedItem(site, item, day, '2026-12-23');
    assert.equal(entry.id, item.id);
    assert.deepEqual(entry.when, day);
    assert.deepEqual([entry.who, entry.rule, entry.note], [item.appliesTo, item.rule, item.text]);
    assert.ok(entry.kind);
    assert.deepEqual(
      entry.sources.map(({ id }) => id),
      item.cites.map(({ source }) => source),
    );
  }
  // Without a day the rule stands in its place, and not a second time below it.
  const rule = 'Within 60 days after the end of the year';
  const {
    when,
    rule: again,
    certainty,
  } = datedItem(site, event({ rule }), undefined, '2026-12-23');
  assert.deepEqual([when, again], [rule, undefined]);
  // And no day means nothing to be sure of.
  assert.equal(certainty, undefined);
});

test('the next date comes first, and each entry has an id of its own', () => {
  const events = [
    event({ id: 'return', monthly: { day: 31 } }),
    event({ id: 'report', yearly: '03-31' }),
    event({ id: 'round', date: '2026-12-01', endDate: '2027-01-29' }),
    event({ id: 'over', date: '2026-12-22' }),
    event({ id: 'rule', rule: 'After each sale' }),
  ];
  const items = datedItems(site, events, { from: '2026-12-23' });
  const days = items.map(({ id, when }) => [id, typeof when === 'string' ? when : when.date]);
  assert.deepEqual(days.slice(0, 6), [
    ['round', '2026-12-01'],
    ['return', '2026-12-31'],
    ['return-2027-01-31', '2027-01-31'],
    ['return-2027-02-28', '2027-02-28'],
    ['report', '2027-03-31'],
    ['return-2027-03-31', '2027-03-31'],
  ]);
  // Twelve returns, one report and the round. The next 31 December but one is a year away.
  assert.equal(items.length, 14);
  assert.equal(new Set(items.map(({ id }) => id)).size, 14);
  assert.equal(datedItems(site, events, { from: '2026-12-23', most: 5 }).length, 5);
  assert.equal(datedItems(site, events, { from: '2026-12-23', to: '2026-12-31' }).length, 2);
});

test('each time of an event says whether an earlier one stands before it', () => {
  const events = [event({ id: 'return', monthly: { day: 14 } }), event({ yearly: '01-14' })];
  const times = timesOf(events, { from: '2026-12-23' });
  const returns = times.filter(({ event: { id } }) => id === 'return');
  assert.deepEqual(returns[0]?.id, 'return');
  assert.deepEqual(
    returns.map(({ isLater }) => isLater),
    returns.map((_, index) => index > 0),
  );
  assert.equal(times.find(({ event: { id } }) => id === 'x')?.isLater, false);
});

test('a quarterly event stands four times in a year from today', () => {
  const events = [event({ quarterly: { day: 30 } })];
  const days = timesOf(events, { from: '2026-12-23' }).map(({ when }) => when.date);
  assert.deepEqual(days, ['2027-01-30', '2027-04-30', '2027-07-30', '2027-10-30']);
});

test('a year from today has a yearly event once', () => {
  const yearly = [event({ yearly: '12-23' })];
  for (const from of ['2026-12-23', '2026-12-24', '2028-02-29', '2027-01-01', '2026-12-31'])
    assert.equal(datedItems(site, yearly, { from }).length, 1, from);
});

test('a renewal whose day is over says so until the licence ends', () => {
  const renewal = site.calendar.find(({ appliesTo }) => appliesTo?.includes('that end on'));
  assert.ok(renewal?.yearly);
  const lateOn = (today: string) => datedItem(site, renewal, undefined, today).late;
  assert.equal(lateOn(`2026-${renewal.yearly}`), undefined);
  assert.equal(lateOn('2026-06-01'), undefined);
  for (const day of ['2026-12-24', '2026-12-31'])
    assert.match(
      lateOn(day) ?? '',
      /^For a licence that ends on 31 December 2026 the day was \d+ \w+ 2026\. Apply now\.$/,
    );
  assert.equal(lateOn('2027-01-01'), undefined);
  const yearly = event({ yearly: '12-01' });
  assert.equal(datedItem(site, yearly, undefined, '2026-12-23').late, undefined);
});

test('a short list keeps the next date that comes only once', () => {
  const monthly = ['a', 'b', 'c'].map((id) => event({ id, monthly: { day: 14 } }));
  const closing = event({ id: 'closing', date: '2027-01-15' });
  const times = timesOf([...monthly, closing], { from: '2026-12-23' });
  const ids = (few: typeof times) => few.map((time) => time.event.id);
  assert.deepEqual(ids(nextFew(times, 2)), ['a', 'closing']);
  assert.deepEqual(ids(nextFew(times, 5)), ['a', 'b', 'c', 'closing', 'a']);
  assert.deepEqual(ids(nextFew(timesOf(monthly, { from: '2026-12-23' }), 2)), ['a', 'b']);
});
