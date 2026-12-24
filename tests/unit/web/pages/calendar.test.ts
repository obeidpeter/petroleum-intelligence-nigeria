// The calendar as the worker writes it, also on the days on which dates are easily missed. What to
// expect comes from the records.
import assert from 'node:assert/strict';
import test from 'node:test';
import { calendarFiles, hasDate, nextDates } from '../../../../src/shared/calendar.ts';
import { daysBetween, formatDate, formatFileSize } from '../../../../src/shared/format.ts';
import type { SiteData } from '../../../../src/shared/types.ts';
import { dateKinds, renewal } from '../../../../src/web/lib/labels.ts';
import { openSite, type Page } from '../site.ts';

type Event = SiteData['calendar'][number];
const site = await openSite();
const { today, data } = site;
const { calendar: events } = data;
const page = await site.open('/calendar');
const kinds = Object.keys(dateKinds) as Event['kind'][];

const on = async (day: string, query = '', calendar?: Event[]) =>
  (await openSite({ today: day, ...(calendar ? { data: { ...data, calendar } } : {}) })).open(
    `/calendar${query}`,
  );
const count = (from: Page) => from.text('.live-form [role="status"]');
const entry = (from: Page, id: string) => from.one(`#dates [id="${id}"]`);
const idsIn = (from: Page, place: string) =>
  from.all(`${place} .dated-list > li`).flatMap(({ attribs }) => attribs['id'] ?? []);
const dayAfter = (day: string, days = 1) =>
  new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);
const [monthly, quarterly, yearly, fixed, ruleOnly] = [
  events.filter((event) => event.monthly),
  events.filter((event) => event.quarterly),
  events.filter((event) => event.yearly),
  events.filter((event) => event.date),
  events.filter((event) => !hasDate(event)),
];

test('there are dates of every form, so that the tests below test something', () => {
  for (const own of [monthly, quarterly, yearly, fixed, ruleOnly]) assert.ok(own.length > 0);
});

// ---------- What is next ----------

test('the first dates of the page are the next ones, with the days that are left', () => {
  const ahead = events
    .flatMap((event) => nextDates(event, today).map((when) => ({ event, when })))
    .sort((a, b) => (a.when.lastSafeDay < b.when.lastSafeDay ? -1 : 1));
  const next = page.all('#next .dated-list > li');
  assert.ok(next.length > 3);
  // An event of several days stands at its first one, so only the others are compared here.
  const soonest = ahead.find(({ when }) => !when.endDate);
  assert.ok(soonest);
  const { lastSafeDay } = soonest.when;
  const days = daysBetween(today, lastSafeDay);
  const words = days > 1 ? `in ${days} days` : days === 1 ? 'tomorrow' : 'today';
  assert.match(page.text(next[0] as (typeof next)[number]), new RegExp(words, 'i'));
  for (const item of next) {
    const [link] = page.all('a', item);
    const target = entry(page, (link?.attribs['href'] ?? '').slice(1));
    assert.ok(page.text(target).includes(page.text(link as (typeof next)[number])));
  }
});

// ---------- Every event, on any day ----------

test('every event has its entry on any day, so that no link to it breaks', async () => {
  const lastFixed =
    fixed
      .map(({ date = '' }) => date)
      .sort()
      .at(-1) ?? '';
  for (const day of [today, dayAfter(today, 40), dayAfter(lastFixed), dayAfter(lastFixed, 2000)]) {
    const from = await on(day);
    for (const { id, title, text } of events) {
      const words = from.text(entry(from, id));
      assert.ok(words.includes(title) && words.includes(text), `${id} on ${day}`);
    }
    const ids = from.all('[id]').map(({ attribs }) => attribs['id']);
    assert.equal(new Set(ids).size, ids.length, day);
  }
});

test('an entry says whom it concerns, how the day is set, how sure it is, and its sources', () => {
  for (const event of events) {
    const item = entry(page, event.id);
    const words = page.text(item);
    const kind = event.task === 'renew' ? renewal : dateKinds[event.kind].one;
    assert.ok(words.includes(kind), event.id);
    if (event.appliesTo) assert.ok(words.includes(`For: ${event.appliesTo}`), event.id);
    if (event.rule) assert.ok(words.includes(event.rule), event.id);
    if (hasDate(event))
      assert.ok(words.includes(event.certainty === 'confirmed' ? 'fixed' : 'expected'), event.id);
    assert.ok(page.all('a[href^="https://"]', item).length >= 1, event.id);
  }
});

test('an entry leads to the topics of the guide that explain its rule', () => {
  assert.ok(events.some(({ guide = [] }) => guide.length > 1));
  for (const { id, guide = [] } of events)
    assert.deepEqual(
      page.all('a[href^="/guide/"]', entry(page, id)).map(({ attribs }) => attribs['href']),
      guide.map((topic) => `/guide/${topic}`),
      id,
    );
});

test('a rule that says "before" names the last day in time', () => {
  const before = events.filter((event) => event.deadline === 'before' && hasDate(event));
  assert.ok(before.length > 0);
  for (const event of before) {
    const [when] = nextDates(event, today);
    if (when)
      assert.ok(
        page.text(entry(page, event.id)).includes(`Last day: ${formatDate(when.lastSafeDay)}`),
        event.id,
      );
  }
});

test('the events that only a rule sets stand in a list of their own', () => {
  assert.deepEqual(idsIn(page, '#rules').sort(), ruleOnly.map(({ id }) => id).sort());
});

// ---------- Month by month ----------

/** The days on which the page shows an event, whether in full or in the short lines. */
function daysOf(from: Page, { id, title }: Event): string[] {
  const inFull = from.all(`.calendar-month [id="${id}"]`).map((item) => from.text(item));
  const again = from
    .all('.calendar-again > div')
    .filter((line) => from.all('dd', line).some((words) => from.text(words) === title))
    .map((line) => from.text(from.one('dt', line)));
  assert.equal(inFull.length, 1, title);
  return again;
}

test('what comes every month or quarter stands on each of its days in the year ahead', async () => {
  // A year with 29 February in it, from the turn of a year, and from the last day of a month.
  for (const day of [today, '2027-12-31', '2028-01-31', '2028-02-29', '2027-03-01']) {
    const from = await on(day);
    for (const event of [...monthly, ...quarterly]) {
      const [, ...later] = nextDates(event, day, event.monthly ? 12 : 4);
      const shown = daysOf(from, event);
      assert.deepEqual(
        shown.slice(0, later.length),
        later.slice(0, shown.length).map(({ lastSafeDay }) => formatDate(lastSafeDay)),
        `${event.id} on ${day}`,
      );
      assert.ok(shown.length >= (event.monthly ? 10 : 3), `${event.id} on ${day}`);
    }
  }
});

test('the months follow each other over the turn of a year, and the links at the top lead to them', async () => {
  const from = await on('2026-12-31');
  const months = from.all('.calendar-month').map(({ attribs }) => attribs['id'] ?? '');
  assert.deepEqual(months.slice(0, 2), ['month-2026-12', 'month-2027-01']);
  assert.deepEqual(months, months.toSorted());
  const links = from.all('nav[aria-label="Months"] a').map(({ attribs }) => attribs['href']);
  assert.deepEqual(
    links,
    months.map((id) => `#${id}`),
  );
  // An entry stands in the month of the last day on which it is in time.
  for (const event of events) {
    const [when] = nextDates(event, '2026-12-31');
    if (!when || when.endDate) continue;
    const month = from.all(`.calendar-month:has([id="${event.id}"])`)[0]?.attribs['id'];
    assert.equal(month, `month-${when.lastSafeDay.slice(0, 7)}`, event.id);
  }
});

test('the margin leads to the entry of everything that comes every month or quarter', () => {
  const links = page.all('.calendar-often a').map(({ attribs }) => attribs['href']);
  assert.deepEqual(links.sort(), [...monthly, ...quarterly].map(({ id }) => `#${id}`).sort());
});

// ---------- The day itself ----------

test('on the last day in time an event is due today, and on the day after it is not', async () => {
  // The last day of a year, of a short month and of 29 February are among them when a record has one.
  const picked = [...monthly, ...quarterly, ...yearly, ...fixed].map((event) => ({
    event,
    last: nextDates(event, '2028-01-01')[0] ?? nextDates(event, '')[0],
  }));
  const days = new Set(picked.map(({ last }) => last?.lastSafeDay ?? ''));
  assert.ok(days.has('2028-02-29') || days.has('2028-12-31'));
  for (const day of days) {
    const [onTheDay, after] = [await on(day), await on(dayAfter(day))];
    for (const { event, last } of picked) {
      if (last?.lastSafeDay !== day) continue;
      const away = (from: Page) =>
        from.all('.dated-list-away', entry(from, event.id)).map((words) => from.text(words));
      assert.match(away(onTheDay)[0] ?? '', /today$/i, `${event.id} on ${day}`);
      assert.doesNotMatch(away(after)[0] ?? '', /today/i, `${event.id} after ${day}`);
      const isOver = idsIn(after, '#passed').includes(event.id);
      assert.equal(isOver, event.date !== undefined, `${event.id} after ${day}`);
    }
  }
});

test('a monthly date on the 30th stands on the last day of February', async () => {
  const [event] = monthly.filter((item) => (item.monthly?.day ?? 0) > 29);
  assert.ok(event);
  for (const [day, last] of [
    ['2027-02-01', '2027-02-28'],
    ['2028-02-01', '2028-02-29'],
  ] as const) {
    const [when] = nextDates(event, day);
    assert.equal(when?.date, last);
    const from = await on(day);
    assert.ok(from.text(entry(from, event.id)).startsWith(formatDate(last)));
  }
});

// ---------- The filter ----------

test('a kind leaves only its own dates, and the page says so', async () => {
  assert.equal(count(page), `${events.length} dates`);
  for (const kind of kinds) {
    const own = events.filter((event) => event.kind === kind);
    const from = await site.open(`/calendar?kind=${kind}`);
    assert.equal(count(from), `${own.length} of ${events.length} dates`);
    const shown = events.filter(({ id }) => from.all(`#dates [id="${id}"]`).length);
    assert.deepEqual(shown, own);
    assert.equal(from.one('#calendar-kind option[selected]').attribs['value'], kind);
    assert.ok(from.text('title').includes(dateKinds[kind].all.toLowerCase()));
    assert.equal(from.one('.live-form a').attribs['href'], '/calendar');
  }
});

test('a kind that does not exist is said, and all dates are there', async () => {
  const from = await site.open('/calendar?kind=holiday');
  assert.equal(count(from), `${events.length} dates`);
  assert.match(from.text('.top'), /holiday/);
});

test('when nothing of a kind lies ahead, the page says so and shows a way on', async () => {
  const [rule, passed] = [ruleOnly[0], fixed[0]];
  assert.ok(rule && passed);
  const nothing = await on('2090-01-01', `?kind=${passed.kind}`, [passed]);
  assert.match(nothing.text('#next'), /No date of this kind lies ahead/);
  assert.equal(nothing.one('#next .message-empty a').attribs['href'], '/calendar');
  assert.deepEqual(nothing.all('#year'), []);
  assert.deepEqual(idsIn(nothing, '#passed'), [passed.id]);
  const onlyRules = await on(today, `?kind=${rule.kind}`, [rule]);
  assert.match(onlyRules.text('#next'), /set by a rule alone/);
});

// ---------- Files ----------

test('the files for calendar programs are there, with their size', async () => {
  const links = page.all('.downloads a').map(({ attribs }) => attribs['href']);
  const withDays = kinds.filter((kind) =>
    events.some((event) => event.kind === kind && hasDate(event)),
  );
  assert.deepEqual(links, [calendarFiles.all, ...withDays.map(calendarFiles.ofKind)]);
  for (const path of links) {
    const answer = await site.fetch(path ?? '');
    assert.equal(answer.status, 200);
    assert.match(answer.headers.get('content-type') ?? '', /^text\/calendar/);
    const size = Buffer.byteLength(await answer.text());
    assert.ok(page.text('.downloads').includes(formatFileSize(size)), path);
  }
});

test('each event with a day ahead has a file of its own, and no other', async () => {
  for (const event of events) {
    const file = page
      .all('.dated-list-file a', entry(page, event.id))
      .map(({ attribs }) => attribs['href']);
    const isAhead = hasDate(event) && nextDates(event, today).length > 0;
    assert.deepEqual(file, isAhead ? [calendarFiles.ofEvent(event.id)] : [], event.id);
    if (file[0]) assert.equal((await site.fetch(file[0])).status, 200);
  }
});
