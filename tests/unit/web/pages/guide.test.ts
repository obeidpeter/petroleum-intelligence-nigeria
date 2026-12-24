// The guide as the worker writes it. What to expect comes from the records.
import assert from 'node:assert/strict';
import test from 'node:test';
import { hasDate, nextDates } from '../../../../src/shared/calendar.ts';
import { formatDate, formatLocator, formatMoney } from '../../../../src/shared/format.ts';
import { linkAddress } from '../../../../src/shared/links.ts';
import { makeSite } from '../../../../src/web/lib/site.ts';
import { firstSentence } from '../../../../src/web/lib/text.ts';
import { topicDates } from '../../../../src/web/lib/topic-dates.ts';
import { openSite, type Page } from '../site.ts';

const site = await openSite();
const topics = site.data.guide.filter(({ guide }) => guide !== 'about');
const guides = new Map(
  topics.map(({ guide }) => [guide, topics.filter((topic) => topic.guide === guide)]),
);
const index = await site.open('/guide');
const pages = new Map<string, Page>();
for (const { id } of topics) pages.set(id, await site.open(`/guide/${id}`));
const pageOf = (id: string) => pages.get(id) as Page;

/** The ids of the topics that these links lead to, in order. */
const topicIds = (page: Page, selector: string) =>
  page
    .all(selector)
    .flatMap(({ attribs }) => /^\/guide\/([^#?]+)$/.exec(attribs['href'] ?? '')?.[1] ?? []);

// ---------- The index ----------

test('every topic stands in one named group of the index, with the start of its summary', () => {
  assert.deepEqual(topicIds(index, '.grouped-list a').sort(), topics.map(({ id }) => id).sort());
  for (const { id, title, summary } of topics) {
    const item = index.one(`.grouped-list li:has(> a[href="/guide/${id}"])`);
    assert.equal(index.text(item), title + firstSentence(summary));
  }
  // A new topic needs a place in src/web/pages/guide/topics.ts. Until then it stands at the end.
  assert.deepEqual(
    index.all('.grouped-list h3').filter((group) => index.text(group) === 'More topics'),
    [],
  );
});

test('the contents at the top lead to every part of the page', () => {
  const links = index.all('nav[aria-label="On this page"] a');
  assert.ok(links.length > guides.size);
  for (const link of links) {
    const place = index.one(link.attribs['href'] ?? '');
    assert.equal(index.text(index.all('h2, h3, summary', place)[0] ?? place), index.text(link));
  }
});

test('a section of the Act leads to the topics that explain it', () => {
  const rows = new Map(
    index.all('.guide-sections > div').flatMap((row) => {
      const links = index.all('a', row).map(({ attribs }) => attribs['href']);
      return index
        .text(index.one('dt', row))
        .split(/, | and /)
        .map((number) => [number, links] as const);
    }),
  );
  assert.ok(rows.size > 100);
  for (const { id, guide, paragraphs } of topics) {
    if (guide !== 'petroleum-industry-act') continue;
    for (const { source, locator = '' } of paragraphs.flatMap(({ cites }) => cites)) {
      const number = /^Sections? (\d+)/.exec(locator)?.[1];
      if (source === 'pia-2021' && number)
        assert.ok(rows.get(number)?.includes(`/guide/${id}`), `section ${number} in ${id}`);
    }
  }
  const numbers = [...rows.keys()].map(Number);
  assert.deepEqual(
    numbers,
    numbers.toSorted((a, b) => a - b),
  );
});

// ---------- A topic ----------

test('a topic has its summary, and beside each paragraph every place it relies on', () => {
  for (const { id, title, summary, paragraphs } of topics) {
    const page = pageOf(id);
    assert.equal(page.text('h1'), title);
    assert.equal(page.text('.lede'), summary);
    const shown = page.all('.guide-text > .cited-text');
    assert.equal(shown.length, paragraphs.length, id);
    for (const [at, { text, cites }] of paragraphs.entries()) {
      const words = page.text(shown[at] as (typeof shown)[number]);
      assert.ok(words.startsWith(text), `${id}, paragraph ${at + 1}`);
      for (const { locator } of cites)
        if (locator) assert.ok(words.includes(formatLocator(locator)), `${id}: ${locator}`);
    }
  }
});

test('the browser tab names the Act only for a topic about the Act', () => {
  for (const { id, title, guide } of topics) {
    const tab = pageOf(id).text('title');
    assert.ok(tab.startsWith(title), tab);
    const ending = tab.slice(title.length);
    if (guide !== 'petroleum-industry-act') assert.doesNotMatch(ending, /Act/, tab);
    else if (title.length < 30) assert.match(ending, /: the Petroleum Industry Act/, tab);
  }
});

test('a topic that explains the law says that it is no advice, who decides and when it was read', () => {
  for (const { id, guide, reviewedOn } of topics) {
    const page = pageOf(id);
    const [note] = page.all('.legal-note');
    if (guide === 'methods') assert.equal(note, undefined, id);
    else {
      const text = note ? page.text(note) : '';
      assert.match(text, /^General information, not legal advice\./, id);
      assert.match(text, /Who decides: /, id);
      // Nobody is sent to the page that is open.
      assert.deepEqual(page.all(`.legal-note a[href="/guide/${id}"]`), [], id);
    }
    assert.ok(page.text('.top').includes(`Reviewed ${formatDate(reviewedOn)}`), id);
  }
});

test('each guide can be read from its first topic to its last, and the last one leads on', () => {
  for (const [guide, own] of guides) {
    const inOrder = topicIds(pageOf(own[0]?.id ?? ''), '.grouped-list a');
    assert.deepEqual(inOrder.toSorted(), own.map(({ id }) => id).sort(), guide);
    for (const [at, id] of inOrder.entries()) {
      const page = pageOf(id);
      assert.ok(page.text('.top').includes(`${at + 1} of ${own.length}`), id);
      assert.deepEqual(topicIds(page, '.grouped-list a[aria-current="page"]'), [id]);
      const steps = page.all('nav.pager a').map(({ attribs }) => attribs['href']);
      const before = inOrder[at - 1];
      const next = inOrder[at + 1];
      assert.deepEqual(steps, [
        ...(before ? [`/guide/${before}`] : []),
        next ? `/guide/${next}` : '/guide',
      ]);
    }
  }
});

test('a topic with fees has the amount of each, when they began, and a link to the table', () => {
  const withFees = topics.filter(({ fees }) => fees?.length);
  assert.ok(withFees.length > 0);
  for (const { id, fees = [] } of withFees) {
    const page = pageOf(id);
    assert.equal(page.all('#fees tbody tr').length, fees.length);
    for (const { table, row } of fees) {
      const schedule = site.data.fees.find((item) => item.id === table);
      const fee = schedule?.rows.find((item) => item.id === row);
      assert.ok(schedule && fee);
      const rows = page.all('#fees tbody tr').map((item) => page.text(item));
      const amount = fee.amount && !fee.per ? formatMoney(fee.amount, fee.currency) : fee.printed;
      assert.ok(
        rows.some((text) => text.includes(fee.item) && text.endsWith(amount)),
        `${table} ${row}`,
      );
      assert.ok(page.html.includes(`href="${linkAddress(`fees/${table}`) ?? ''}"`));
      const start = schedule.effectiveOn
        ? `In force since ${formatDate(schedule.effectiveOn)}`
        : 'is not confirmed';
      assert.ok(page.text('#fees').includes(start));
    }
  }
  assert.deepEqual(pageOf('pia-overview').all('#fees'), []);
});

test('a topic has the next day of each date under its rules, and those without a day at the end', () => {
  const { events } = topicDates(makeSite(site.data));
  assert.ok(events.size > 5);
  for (const { id } of topics) {
    const page = pageOf(id);
    const expected = (events.get(id) ?? []).filter(
      (event) => !hasDate(event) || nextDates(event, site.today).length,
    );
    const shown = page.all('#dates .dated-list > li');
    assert.deepEqual(
      shown.map(({ attribs }) => attribs['id']).sort(),
      expected.map((event) => event.id).sort(),
      id,
    );
    const isRule = shown.map(({ attribs }) => {
      const event = expected.find((item) => item.id === attribs['id']);
      return event !== undefined && !hasDate(event);
    });
    assert.deepEqual(isRule, isRule.toSorted(), id);
  }
});

test('a date that is over leaves the topic', async () => {
  const { topics: byEvent } = topicDates(makeSite(site.data));
  const event = site.data.calendar.find(({ id, date }) => date && byEvent.get(id)?.length);
  const topic = event && byEvent.get(event.id)?.[0];
  assert.ok(event?.date && topic);
  const day = nextDates(event, '')[0]?.lastSafeDay ?? '';
  const onTheDay = await openSite({ today: day });
  assert.match(
    (await onTheDay.open(`/guide/${topic.id}`)).text(`#dates #${event.id}`),
    / ?[Tt]oday/,
  );
  const later = await openSite({ today: `${Number(day.slice(0, 4)) + 1}${day.slice(4)}` });
  assert.deepEqual((await later.open(`/guide/${topic.id}`)).all(`#${event.id}`), []);
});

test('a figure beside a topic has its month, its status and its source', () => {
  const figures = [...pages.values()].flatMap((page) =>
    page.all('.guide-figures > *').map((figure) => ({ page, figure })),
  );
  assert.ok(figures.length > 0);
  for (const { page, figure } of figures) {
    assert.match(
      page.text(figure),
      /[A-Z][a-z]+ \d{4}, .*(reported|provisional|revised|calculated)/,
    );
    assert.ok(page.all('a[href^="https://"]', figure).length > 0);
  }
});

// ---------- Addresses ----------

test('a text about this site leads to its place on the page about the site', async () => {
  const about = site.data.guide.filter(({ guide }) => guide === 'about');
  assert.ok(about.length > 0);
  for (const { id } of about) {
    const { status, headers } = await site.fetch(`/guide/${id}`);
    assert.ok(status >= 300 && status < 400, String(status));
    assert.match(headers.get('location') ?? '', new RegExp(`/about#${id}$`));
  }
});

test('a topic that does not exist gives the page for a missing address', async () => {
  assert.equal((await site.fetch('/guide/no-such-topic')).status, 404);
});
