// The files for calendar programs. The rules in them are worked out here once more, by the words of
// RFC 5545, and compared with the dates that the pages show.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { siteData } from '../../../../src/data/dataset.ts';
import { loadData } from '../../../../src/data/load.ts';
import publication from '../../../../src/data/publish/calendar/index.ts';
import { calendarFiles, hasDate, nextDates } from '../../../../src/shared/calendar.ts';
import type { Entity, SiteData } from '../../../../src/shared/types.ts';
import { root } from '../../../../scripts/lib/bundle.ts';

const data = siteData(await loadData(join(root, 'data')));
const files = new Map(Object.entries(publication(data)));
const fileAt = (address: string) => files.get(address.replace('/data/v1/', '')) ?? '';

type Entry = Map<string, string>;

/** The entries of a file, each with its lines by name. Folded lines are joined first. */
const read = (file: string): Entry[] =>
  file
    .replaceAll('\r\n ', '')
    .split('BEGIN:VEVENT\r\n')
    .slice(1)
    .map(
      (block) =>
        new Map(
          (block.split('END:VEVENT')[0] ?? '')
            .trimEnd()
            .split('\r\n')
            .map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1)]),
        ),
    );
const textOf = (value = '') =>
  value.replace(/\\(.)/g, (_, sign: string) => (sign === 'n' ? '\n' : sign));

const spread = (day: string) => `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}`;
const move = (date: string, days: number) => {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
};

/** Every first day of an entry until the end of a year, as a calendar program works it out. */
function daysOf(entry: Entry, lastYear: number): string[] {
  const start = spread(entry.get('DTSTART;VALUE=DATE') ?? '');
  const rule = Object.fromEntries(
    (entry.get('RRULE') ?? '').split(';').map((part) => part.split('=')),
  ) as Record<string, string | undefined>;
  const numbers = (name: string) => rule[name]?.split(',').map(Number);
  if (!rule['FREQ']) return [start];
  const years = Array.from(
    { length: lastYear - Number(start.slice(0, 4)) + 1 },
    (_, index) => Number(start.slice(0, 4)) + index,
  );
  const dayOfYear = numbers('BYYEARDAY')?.[0];
  if (dayOfYear !== undefined)
    return years
      .map((year) =>
        dayOfYear > 0 ? move(`${year}-01-01`, dayOfYear - 1) : move(`${year + 1}-01-01`, dayOfYear),
      )
      .filter((day) => day >= start);
  const months =
    numbers('BYMONTH') ??
    (rule['FREQ'] === 'YEARLY'
      ? [Number(start.slice(5, 7))]
      : Array.from({ length: 12 }, (_, index) => index + 1));
  const days: string[] = [];
  for (const year of years)
    for (const month of months) {
      const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const found = (numbers('BYMONTHDAY') ?? [Number(start.slice(8))])
        .map((day) => (day < 0 ? length + 1 + day : day))
        // A day that the month does not have is left out, not moved.
        .filter((day) => day >= 1 && day <= length)
        .sort((a, b) => a - b);
      const place = numbers('BYSETPOS')?.[0];
      const chosen = place === undefined ? found : found.slice(place).slice(0, 1);
      days.push(
        ...chosen.map(
          (day) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        ),
      );
    }
  return days.filter((day) => day >= start);
}

/** The entries of an event, once more by the rule of its record. */
function assertSameDays(event: Entity.Event, entries: readonly Entry[]) {
  const from = event.date ? '' : event.reviewedOn;
  const lastYear = Number((event.date ?? event.reviewedOn).slice(0, 4)) + 9;
  assert.deepEqual(
    entries.flatMap((entry) => daysOf(entry, lastYear)).sort(),
    nextDates(event, from, event.monthly ? 130 : event.quarterly ? 44 : 12)
      .filter(({ lastSafeDay }) => lastSafeDay <= `${lastYear}-12-31`)
      .map(({ date, endDate, lastSafeDay }) => (endDate ? date : lastSafeDay)),
    event.id,
  );
  // RFC 5545: the first day has to be one that the rule gives as well.
  for (const entry of entries)
    assert.equal(daysOf(entry, lastYear)[0], spread(entry.get('DTSTART;VALUE=DATE') ?? ''));
}

test('there is a file for all dates, for each kind and for each event with a day', () => {
  const dated = data.calendar.filter(hasDate);
  assert.ok(dated.length > 0 && dated.length < data.calendar.length);
  const kinds = [...new Set(dated.map(({ kind }) => kind))];
  assert.deepEqual(
    [...files.keys()].map((path) => `/data/v1/${path}`).sort(),
    [
      calendarFiles.all,
      ...kinds.map(calendarFiles.ofKind),
      ...dated.map(({ id }) => calendarFiles.ofEvent(id)),
    ].sort(),
  );
  const uids = (file: string) => read(file).map((entry) => entry.get('UID'));
  const all = uids(fileAt(calendarFiles.all));
  assert.equal(new Set(all).size, all.length);
  // The same entry has the same name in every file, so a program does not add it twice.
  assert.deepEqual(
    kinds.flatMap((kind) => uids(fileAt(calendarFiles.ofKind(kind)))).sort(),
    [...all].sort(),
  );
  assert.deepEqual(
    dated.flatMap(({ id }) => uids(fileAt(calendarFiles.ofEvent(id)))),
    all,
  );
});

test('every file keeps to the form of RFC 5545', () => {
  for (const [path, file] of files) {
    assert.match(file, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\nPRODID:/, path);
    assert.ok(file.endsWith('END:VCALENDAR\r\n'), path);
    assert.doesNotMatch(file.replaceAll('\r\n', ''), /[\r\n]/, path);
    for (const line of file.split('\r\n')) {
      assert.ok(Buffer.byteLength(line) <= 75, `${path}: ${line}`);
      assert.doesNotMatch(line, /\uFFFD/, path);
    }
    for (const entry of read(file)) {
      for (const name of ['UID', 'DTSTAMP', 'DTSTART;VALUE=DATE', 'DTEND;VALUE=DATE', 'SUMMARY'])
        assert.ok(entry.get(name), `${path}: ${name}`);
      // A comma, a semicolon or a backslash in a text stands behind a backslash.
      for (const name of ['SUMMARY', 'DESCRIPTION'])
        assert.match(entry.get(name) ?? '', /^(?:[^\\;,]|\\[\\;,n])+$/, path);
    }
  }
});

test('each event comes on the days that the pages show', () => {
  for (const event of data.calendar.filter(hasDate)) {
    const entries = read(fileAt(calendarFiles.ofEvent(event.id)));
    assertSameDays(event, entries);
    for (const entry of entries) {
      const [from, end] = ['DTSTART', 'DTEND'].map((name) =>
        spread(entry.get(`${name};VALUE=DATE`) ?? ''),
      );
      const last = event.endDate ? nextDates(event, '')[0]?.lastSafeDay : from;
      // The end is the first day after the event.
      assert.equal(end, move(last ?? '', 1), event.id);
    }
  }
});

test('an entry says what it is about, whom it concerns and where that is written', () => {
  for (const event of data.calendar.filter(hasDate))
    for (const entry of read(fileAt(calendarFiles.ofEvent(event.id)))) {
      const confirmed = event.certainty === 'confirmed';
      assert.equal(
        textOf(entry.get('SUMMARY')),
        confirmed ? event.title : `${event.title} (expected)`,
      );
      assert.equal(entry.get('STATUS'), confirmed ? 'CONFIRMED' : 'TENTATIVE');
      // The day of the review and not of the build, so the same data makes the same file.
      assert.equal(entry.get('DTSTAMP'), `${event.reviewedOn.replaceAll('-', '')}T000000Z`);
      const text = textOf(entry.get('DESCRIPTION'));
      const sources = event.cites.map(({ source }) => data.sources.find(({ id }) => id === source));
      for (const part of [event.text, event.appliesTo, event.rule, ...sources.map((s) => s?.url)])
        assert.ok(text.includes(part ?? ''), `${event.id}: ${part}`);
      assert.equal(text.includes('on the day before it'), event.deadline === 'before', event.id);
      assert.ok(text.includes('not legal advice'));
    }
});

// ---------- Days that are not in the records now ----------

const [sample] = data.calendar.filter(({ yearly }) => yearly);
assert.ok(sample);
const timings = ['date', 'endDate', 'yearly', 'quarterly', 'monthly'];
const undated = Object.fromEntries(
  Object.entries(sample).filter(([key]) => !timings.includes(key)),
);
const makeEntries = (timing: Partial<Entity.Event>) => {
  const event = { ...undated, ...timing } as Entity.Event;
  const made = publication({ ...data, calendar: [event] } as SiteData);
  return { event, entries: read(made[`calendar/${event.id}.ics`] ?? '') };
};
const deadlines = ['on', 'by', 'before'] as const;

test('every day of a month and every edge of a quarter and a year comes round on the right day', () => {
  // Reviewed at the turn of a year, in a leap year, and on the last days of February.
  for (const reviewedOn of ['2026-12-31', '2027-01-01', '2028-02-28', '2028-02-29', '2027-03-30'])
    for (const deadline of deadlines) {
      for (let day = 1; day <= 31; day++) {
        const { event, entries } = makeEntries({ reviewedOn, deadline, monthly: { day } });
        assertSameDays({ ...event, id: `${deadline} ${day}, from ${reviewedOn}` }, entries);
      }
      for (const yearly of [
        '01-01',
        '01-31',
        '02-01',
        '02-28',
        '02-29',
        '03-01',
        '12-01',
        '12-31',
      ]) {
        const { event, entries } = makeEntries({ reviewedOn, deadline, yearly });
        assertSameDays({ ...event, id: `${deadline} ${yearly}, from ${reviewedOn}` }, entries);
      }
      for (const day of [1, 2, 59, 60, 61, 90, 364, 365]) {
        const { event, entries } = makeEntries({ reviewedOn, deadline, yearly: { day } });
        assertSameDays({ ...event, id: `${deadline} day ${day}, from ${reviewedOn}` }, entries);
      }
      for (const day of [-30, -29, -1, 1, 2, 29, 30]) {
        const { event, entries } = makeEntries({ reviewedOn, deadline, quarterly: { day } });
        assert.equal(entries.length, 4);
        assertSameDays({ ...event, id: `${deadline} ${day} of ${reviewedOn}` }, entries);
      }
    }
});

test('an event of several days ends on its last day in time', () => {
  const days = { date: '2027-12-30', endDate: '2028-01-02' };
  for (const [deadline, end] of [
    ['by', '20280103'],
    ['before', '20280102'],
  ] as const) {
    const [entry] = makeEntries({ ...days, deadline }).entries;
    assert.deepEqual(
      [entry?.get('DTSTART;VALUE=DATE'), entry?.get('DTEND;VALUE=DATE'), entry?.get('RRULE')],
      ['20271230', end, undefined],
    );
  }
});

test('a long text with every kind of sign is the same after it was read', () => {
  const text =
    `One; two, three \\ four.\nThe price is ₦5,000 and “more”. ${'Ẹ̀kọ́ 🛢 '.repeat(60)}`.trim();
  const { entries } = makeEntries({ yearly: '06-30', text, title: 'Pay; then file, by \\ post' });
  assert.equal(
    textOf(entries[0]?.get('SUMMARY')).replace(' (expected)', ''),
    'Pay; then file, by \\ post',
  );
  assert.ok(textOf(entries[0]?.get('DESCRIPTION')).startsWith(`${text}\n\n`));
});
