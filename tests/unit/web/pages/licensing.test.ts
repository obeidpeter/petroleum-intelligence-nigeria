// The page about the licensing round as the worker writes it, on days before, during and after the
// round. The days come from the calendar, and what to expect from the records.
import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDate, formatDateRange } from '../../../../src/shared/format.ts';
import { addDays } from '../../../../src/shared/freshness.ts';
import type { SiteData } from '../../../../src/shared/types.ts';
import { openSite, type Page } from '../site.ts';

const site = await openSite();
const { blocks, calendar, guide, sources } = site.data;
type Event = SiteData['calendar'][number];

const newest =
  blocks
    .map(({ round }) => round)
    .sort()
    .at(-1) ?? '';
const inRound = blocks.filter(({ round }) => round === newest);
const events = calendar
  .filter(({ round }) => round === newest)
  .sort((a, b) => (day(a) < day(b) ? -1 : 1));
const sections = guide.filter((section) => section.guide === 'licensing-round');

function day({ date }: Event): string {
  assert.ok(date, 'a date of a round has a day');
  return date;
}
const lastDay = (event: Event) => event.endDate ?? day(event);
/** The date that a task of the bidders ends on. */
const endOf = (task: Event['task']): Event => {
  const event = events.findLast((item) => item.task === task);
  assert.ok(event, `the calendar has no date to ${task} by`);
  return event;
};
/** "registration closes" */
const nameOf = ({ title }: Event) => title.slice(title.indexOf(': ') + 2);

const registration = endOf('apply');
const submission = endOf('bid');
const before = addDays(day(registration), -20);
const end = events.map(lastDay).sort().at(-1) ?? '';

const sites = new Map<string, ReturnType<typeof openSite>>();
/** Opens the page on a day. Many tests go through the same days, so each site is made once. */
async function openOn(today: string): Promise<Page> {
  const opened = sites.get(today) ?? openSite({ today });
  sites.set(today, opened);
  return (await opened).open('/licensing');
}
const status = (page: Page) => page.text('.licensing-status');

/** Every day on which something begins, ends or has just ended, and the days around the round. */
const days = [
  ...new Set([
    before,
    ...events.flatMap((event) => [day(event), lastDay(event), addDays(lastDay(event), 1)]),
    addDays(end, 365),
  ]),
].sort();

// ---------- What is open ----------

test('before the deadline the top says until when, how long that is, and what has to arrive', async () => {
  const text = status(await openOn(before));
  assert.ok(text.startsWith(`Registration closes on ${formatDate(day(registration))}, in 20 days`));
  assert.ok(text.includes(registration.text));
  assert.doesNotMatch(text, /Nothing is open|closed on/);
});

test('on the last day the deadline is today, and on the next day it is over', async () => {
  const last = status(await openOn(day(registration)));
  assert.ok(last.startsWith(`Registration closes today, ${formatDate(day(registration))}`));
  const next = status(await openOn(addDays(day(registration), 1)));
  assert.ok(next.includes(`registration closed on ${formatDate(day(registration))}`));
  assert.ok(!next.includes(registration.text));
  assert.doesNotMatch(next, /before you apply/);
});

test('on every day the top names what goes on, and nothing that is over', async () => {
  for (const today of days) {
    const text = status(await openOn(today));
    for (const event of events) {
      const goesOn = day(event) <= today && lastDay(event) >= today;
      if (goesOn) assert.ok(text.includes(event.text), `${today}: ${event.id} is missing`);
      if (lastDay(event) < today) assert.ok(!text.includes(event.text), `${today}: ${event.id}`);
    }
    const isUnderWay = events.some((event) => day(event) <= today && lastDay(event) >= today);
    const next = events.find((event) => day(event) > today);
    if (!isUnderWay && next && today > day(registration)) {
      assert.match(text, /^Nothing is open to companies today/, today);
      assert.ok(text.includes(`${formatDate(day(next))}, in `), today);
      assert.ok(text.includes(nameOf(next)), today);
    }
    if (today > end)
      assert.ok(text.startsWith(`The last date of this round was ${formatDate(end)}`));
  }
});

test('registration is open from its first day, and what else happens then does not close it', async () => {
  const [opening] = events.filter(({ task }) => task === 'apply');
  assert.ok(opening && opening !== registration);
  const closes = `Registration closes on ${formatDate(day(registration))}`;
  const early = status(await openOn(addDays(day(opening), -10)));
  assert.match(early, /^Nothing is open to companies today/);
  assert.ok(early.includes(`${formatDate(day(opening))}, in 10 days: ${nameOf(opening)}`));
  assert.ok(!early.includes(closes));
  for (const event of events)
    if (day(event) >= day(opening) && day(event) < day(registration))
      assert.ok(status(await openOn(day(event))).includes(closes), event.id);
});

test('a period under way says its last day, also on that day', async () => {
  const middle = status(await openOn(addDays(day(submission), 1)));
  assert.ok(middle.includes(`Under way until ${formatDate(lastDay(submission))}`));
  assert.match(middle, /The last day is in \d+ days/);
  assert.match(status(await openOn(lastDay(submission))), /The last day is today/);
  assert.match(status(await openOn(addDays(lastDay(submission), -1))), /The last day is tomorrow/);
});

test('after registration only those that qualified are told that they can bid, and until when', async () => {
  const range = `from ${formatDateRange(day(submission), lastDay(submission))}`;
  const early = status(await openOn(addDays(day(registration), 1)));
  assert.ok(early.includes(`Only companies that NUPRC has prequalified can bid, ${range}`));
  const open = status(await openOn(day(submission)));
  assert.ok(open.includes(`can bid, until ${formatDate(lastDay(submission))}`));
  const late = status(await openOn(addDays(lastDay(submission), 1)));
  assert.ok(late.includes(`bids were due by ${formatDate(lastDay(submission))}`));
  assert.doesNotMatch(late, /can bid/);
});

test('after the round the page says what it does not know, and where that is', async () => {
  const page = await openOn(addDays(end, 1));
  const text = status(page);
  assert.match(text, /What NUPRC has decided since then is not on this page/);
  const portal = sources.find(({ id }) => id === `nuprc-licensing-round-${newest}`);
  assert.ok(portal);
  assert.ok(page.all(`.licensing-status a[href="${portal.url}"]`).length > 0);
});

test('a part about something that is over says so before its text', async () => {
  const intro = (page: Page, id: string) => page.text(`section[id="${id}"] .sec-head`);
  for (const today of days) {
    const page = await openOn(today);
    const closed = `Registration closed on ${formatDate(day(registration))}. This is what was asked.`;
    assert.equal(intro(page, 'eligibility').includes(closed), today > day(registration), today);
    for (const id of ['fees', 'bids', 'blocks'])
      assert.equal(
        intro(page, id).includes(`Bids were due by ${formatDate(lastDay(submission))}.`),
        today > lastDay(submission),
        `${id} on ${today}`,
      );
  }
});

test('the timetable has every date once on every day, and those that passed stand apart', async () => {
  for (const today of days) {
    const page = await openOn(today);
    const inFold = page.all('#timetable details .dated-list > li').map((item) => page.text(item));
    const all = page.all('#timetable .dated-list > li').map((item) => page.text(item));
    assert.equal(all.length, events.length, today);
    for (const event of events) {
      const name = nameOf(event);
      const found = all.filter((text) => text.toLowerCase().includes(name.toLowerCase()));
      assert.equal(found.length, 1, `${today}: ${name}`);
      const isOver = lastDay(event) < today;
      assert.equal(inFold.includes(found[0] ?? ''), isOver && today <= end, `${today}: ${name}`);
    }
  }
});

// ---------- What the documents disagree about ----------

/** The paragraphs of the guide that a bidder has to meet, by what they are about. */
const paragraphAbout = (id: string, about: RegExp) => {
  const section = sections.find((item) => item.id === `licensing-round-${id}`);
  const found = section?.paragraphs.filter(({ text }) => about.test(text)) ?? [];
  assert.ok(found.length > 0, `the section ${id} says nothing about ${String(about)}`);
  return found;
};

test('while registration is open the top links to what the documents disagree about', async () => {
  const funding = paragraphAbout('eligibility', /do not agree on the committed funding/);
  const change = paragraphAbout('timetable', /can be changed after it is sent/);
  for (const today of [before, day(registration)]) {
    const page = await openOn(today);
    const links = page.all('.licensing-status .notice a');
    // The link is the first sentence of its paragraph, so that sentence has to say it.
    for (const link of links) assert.match(page.text(link), /\b(?:differ|not agree) on\b/);
    for (const { text } of [...funding, ...change]) {
      const link = links.find((item) => text.startsWith(page.text(item)));
      assert.ok(link, `${today}: no link for "${text.slice(0, 60)}"`);
      const place = (link.attribs['href'] ?? '').slice(1);
      // In full, and never behind something that a reader has to open.
      assert.ok(page.text(page.one(`[id="${place}"]`)).includes(text));
      assert.equal(page.all(`details [id="${place}"]`).length, 0);
    }
  }
});

test('both amounts and both documents stand together, on every day', async () => {
  for (const today of [before, addDays(end, 1)]) {
    const page = await openOn(today);
    for (const { text, cites } of paragraphAbout('eligibility', /committed funding/)) {
      const [box] = page
        .all('#eligibility .licensing-differs')
        .filter((item) => page.text(item).includes(text));
      assert.ok(box, today);
      for (const cite of cites) {
        const source = sources.find(({ id }) => id === cite.source);
        assert.ok(page.all(`a[href="${source?.url}"]`, box).length > 0, cite.source);
      }
    }
  }
});

// ---------- The guide ----------

test('every section of the guide is there in full, with its sources and a link', async () => {
  const page = await site.open('/licensing');
  const all = page.text('main');
  for (const { id, title, paragraphs } of sections) {
    const part = page.one(`section[id="${id.replace('licensing-round-', '')}"]`);
    assert.equal(page.text(page.one('h2', part)), title);
    assert.equal(page.all(`aside a[href="/guide/${id}"]`, part).length, 1, id);
    for (const { text, cites } of paragraphs) {
      assert.ok(all.includes(text.replace(/\s+/g, ' ')), `${id}: ${text.slice(0, 60)}`);
      for (const cite of cites) {
        const source = sources.find((item) => item.id === cite.source);
        assert.ok(page.all(`#documents a[href="${source?.url}"]`).length > 0, cite.source);
      }
    }
  }
});

test('the rules that belong to no round keep their dates until they have passed', async () => {
  const others = calendar.filter(
    ({ kind, date, round }) => kind === 'licensing' && date && round !== newest,
  );
  for (const event of others) {
    const shown = (page: Page) => page.text('#changes').includes(event.title);
    assert.ok(shown(await openOn(before)), event.id);
    assert.ok(!shown(await openOn(addDays(lastDay(event), 1))), event.id);
  }
});

// ---------- Blocks ----------

const names = (page: Page) =>
  page
    .all('#block-list li[id]')
    .map(({ attribs }) => attribs['id'] ?? '')
    .sort();
const idsOf = (list: readonly { id: string }[]) => list.map(({ id }) => id).sort();
const count = (page: Page) => page.text('.live-form [role="status"]');

test('every block of the round is there once, in the row of its terrain', async () => {
  const page = await site.open('/licensing');
  assert.deepEqual(names(page), idsOf(inRound));
  assert.equal(count(page), `${inRound.length} blocks`);
  for (const row of page.all('#block-list tbody tr')) {
    const own = inRound.filter(({ terrain }) => terrain === page.text(page.one('th', row)));
    assert.deepEqual(
      page
        .all('li', row)
        .map((item) => page.text(item))
        .sort(),
      own.map(({ name }) => name).sort(),
    );
    assert.equal(page.text(page.one('td.num', row)), String(own.length));
  }
});

test('a terrain leaves only its own blocks', async () => {
  for (const terrain of new Set(inRound.map((block) => block.terrain))) {
    const own = inRound.filter((block) => block.terrain === terrain);
    const value = terrain.toLowerCase().replaceAll(' ', '-');
    const page = await site.open(`/licensing?terrain=${value}`);
    assert.deepEqual(names(page), idsOf(own));
    assert.equal(count(page), `${own.length} of ${inRound.length} blocks`);
    assert.equal(page.text('#licensing-terrain option[selected]'), terrain);
  }
});

test('the name of a block finds it, with or without its spaces', async () => {
  for (const block of inRound)
    for (const typed of [block.name, block.name.replace(/\W/g, '').toLowerCase()]) {
      const found = names(await site.open(`/licensing?q=${encodeURIComponent(typed)}`));
      assert.ok(found.includes(block.id), typed);
    }
});

test('a block that is not on offer leads to the counts of licences', async () => {
  const page = await site.open('/licensing?q=opl+9999');
  assert.match(page.text('#block-list'), /^No block matches “opl 9999”/);
  assert.equal(page.all('#block-list a[href="/guide/methods-licences"]').length, 1);
  assert.equal(page.all('#block-list a[href="/search?q=opl%209999"]').length, 1);
});

test('a block of another terrain is said, with a link that finds it', async () => {
  const [block] = inRound;
  const other = inRound.find(({ terrain }) => terrain !== block?.terrain);
  assert.ok(block && other);
  const terrain = other.terrain.toLowerCase().replaceAll(' ', '-');
  const page = await site.open(
    `/licensing?${new URLSearchParams({ q: block.name, terrain }).toString()}`,
  );
  assert.deepEqual(names(page), []);
  assert.match(page.text('#block-list'), /in another terrain/);
  const [link] = page.all('#block-list a.button');
  assert.ok(names(await site.open(link?.attribs['href'] ?? '')).includes(block.id));
});

test('with an older round the reader can choose, and the newest one comes first', async () => {
  const [first] = inRound;
  assert.ok(first);
  const earlier = String(Number(newest) - 1);
  const old = { ...first, id: 'old-block', name: 'PPL 1', round: earlier, status: 'Awarded' };
  const data = { ...site.data, blocks: [old, ...blocks] };
  assert.equal((await site.open('/licensing')).all('#licensing-round').length, 0);

  const { open } = await openSite({ today: before, data });
  const page = await open('/licensing');
  assert.equal(page.text('h1'), `${newest} licensing round`);
  assert.equal(page.text('#licensing-round option[selected]'), `${newest} round`);
  assert.deepEqual(names(page), idsOf(inRound));
  assert.deepEqual(names(await open(`/licensing?round=${earlier}`)), ['old-block']);

  const both = await open('/licensing?round=all');
  assert.equal(names(both).length, inRound.length + 1);
  const rows = both.all('#block-list tbody tr').map((row) => both.text(row));
  assert.ok(rows.at(-1)?.includes(earlier) && rows.at(-1)?.includes('Awarded'));
});

test('a wrong terrain or round gets a notice, and all blocks', async () => {
  const page = await site.open('/licensing?terrain=desert&round=1999');
  assert.match(page.text('[data-notice-about="terrain"]'), /“desert”/);
  assert.match(page.text('[data-notice-about="round"]'), /“1999”/);
  assert.deepEqual(names(page), idsOf(inRound));
});
