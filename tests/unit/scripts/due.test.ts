import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { root } from '../../../scripts/lib/bundle.ts';
import { runDue } from '../../../scripts/lib/due-command.ts';
import { cutList, formatDue } from '../../../scripts/lib/due-report.ts';
import { findDue, type Due, type DueOptions } from '../../../scripts/lib/due.ts';
import { commandIn, readGuide } from '../../../scripts/lib/guides.ts';
import { validate, type DataFiles } from '../../../src/data/validate.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { addReleases, change, makeFiles, writeDataFiles } from '../../fixtures/data.ts';

const find = (files: DataFiles, today: string, options: Partial<DueOptions> = {}): Due =>
  findDue(validate(files), { today, keepOut: [], readGuide: () => undefined, ...options });

const event = (changes: Partial<Entity.Event>): Entity.Event => ({
  id: 'closing',
  title: 'Registration closes',
  kind: 'licensing',
  certainty: 'expected',
  deadline: 'on',
  text: 'Test event.',
  cites: [{ source: 'registry' }],
  reviewedOn: '2025-04-01',
  ...changes,
});

/** addReleases() adds the release. */
const table = (id: string, changes: Partial<Entity.Table>) => ({
  id,
  title: `Table ${id}`,
  shortTitle: `Table ${id}`,
  group: 'Test group',
  aliases: [],
  source: 'registry',
  description: 'Test table.',
  notes: [],
  columns: [
    { id: 'name', label: 'Name', type: 'text' },
    { id: 'count', label: 'Count', type: 'number' },
  ],
  rows: [['One', 1]],
  checkedOn: '2025-04-01',
  ...changes,
});

const withEvent = (changes: Partial<Entity.Event>): DataFiles => {
  const item = event(changes);
  return { ...makeFiles(), [`calendar/${item.id}.json`]: item };
};

const withTables = (...tables: ReturnType<typeof table>[]): DataFiles =>
  addReleases({
    ...makeFiles(),
    ...Object.fromEntries(tables.map((item) => [`tables/${item.id}.json`, item])),
  });

// ---------- Figures ----------

test('nothing due is one line, with the next figures', () => {
  const due = find(makeFiles(), '2025-04-05');
  assert.equal(
    formatDue(due),
    'Nothing is due on 5 April 2025. The next figures are expected by 10 April 2025: March 2025, Oil report.',
  );
});

test('a month is due from the day it is expected, and late two weeks after it', () => {
  assert.deepEqual(find(makeFiles(), '2025-04-09').figures, []);
  const stateOn = (today: string) => find(makeFiles(), today).figures[0]?.state;
  assert.equal(stateOn('2025-04-10'), 'due');
  assert.equal(stateOn('2025-04-24'), 'due');
  assert.equal(stateOn('2025-04-25'), 'late');
});

test('a publisher without a fixed day is never late, and is worth a look again and again', () => {
  const files = makeFiles();
  for (const id of ['combined', 'crude'])
    change<Entity.Series>(files, `series/${id}.json`, (series) => {
      series.cadence = { lookAfterDays: 10 };
    });
  assert.equal(
    formatDue(find(files, '2025-04-05')),
    'Nothing is due on 5 April 2025. Look for the next figures from 10 April 2025: March 2025, Oil report.',
  );
  const [file] = find(files, '2025-06-30').figures.filter(({ id }) => id === 'oil');
  assert.deepEqual([file?.state, file?.hasNoDay], ['due', true]);
  assert.match(
    formatDue(find(files, '2025-06-30')),
    /DUE {2}Oil report: March 2025, which has no fixed day; worth a look since 10 April 2025\n/,
  );
  // Somebody has looked, and two weeks later it is a task again.
  change<Entity.Source>(files, 'sources/oil.json', (source) => (source.checkedOn = '2025-06-30'));
  const waits = (today: string) => find(files, today).waiting.some(({ id }) => id === 'oil');
  assert.deepEqual([waits('2025-07-13'), waits('2025-07-14')], [true, false]);
});

test('series are grouped by the file that brings them, with the page and the command', () => {
  const files = makeFiles();
  const [oil, ...others] = find(files, '2025-04-12').figures;
  assert.deepEqual(others, []);
  assert.deepEqual(oil, {
    id: 'oil',
    title: 'Oil report',
    state: 'due',
    period: '2025-03',
    on: '2025-04-10',
    measures: [
      { kind: 'series', id: 'combined', name: 'Oil and condensate', latest: '2025-02' },
      { kind: 'series', id: 'crude', name: 'Crude oil only', latest: '2025-02' },
    ],
    page: 'https://publisher.example/oil',
    file: 'data/sources/oil.json',
    lookedOn: '2025-04-02',
    command: 'npm run ingest',
  });
});

test('with a release and no guide, the command names the extractor and the kind of file', () => {
  const files = addReleases(makeFiles());
  const [file] = find(files, '2025-04-12').figures;
  assert.equal(file?.id, 'test');
  // Nobody knows yet on which day the file will be downloaded.
  assert.equal(
    file?.command,
    'npm run ingest -- test ~/Downloads/new-file.pdf --url "<address of the new file>" --retrieved "<day of the download>"',
  );
  assert.equal(file?.guide, undefined);
});

const guide = `# Test

The page mentions \`npm run ingest -- test\` in a sentence.

1. Load it:

   \`\`\`sh
   npm run ingest -- other one.pdf
   npm run ingest -- test data/series/crude.json ~/Downloads/2024.pdf ~/Downloads/new.pdf \\
     --url <address of the file> --url https://publisher.example/2025.pdf --retrieved 2025-01-15
   \`\`\`

\`\`\`sh
npm run ingest -- test another.pdf
\`\`\`
`;

test('the command comes from the guide, which knows the files that belong together', () => {
  const files = addReleases(makeFiles());
  const readGuide = (extractor: string) => (extractor === 'test' ? guide : undefined);
  const [file] = find(files, '2025-04-12', { readGuide }).figures;
  const address = '--url "<address of the new file>"';
  assert.equal(
    file?.command,
    `npm run ingest -- test data/series/crude.json ~/Downloads/2024.pdf ~/Downloads/new.pdf ${address} ${address} --retrieved "<day of the download>"`,
  );
  assert.equal(file?.guide, 'docs/refresh/test.md');

  // A guide without a command is the only one to say what to do.
  const due = find(files, '2025-04-12', { readGuide: () => '# Ask first' });
  assert.equal(due.figures[0]?.command, undefined);
  assert.match(formatDue(due), /docs\/refresh\/test\.md first\. It says how to load the file/);
  assert.doesNotMatch(formatDue(due), /Command/);
});

test('every guide of the project has the command of its extractor', async () => {
  const folder = join(root, 'docs/refresh');
  const pages = existsSync(folder) ? await readdir(folder) : [];
  for (const extractor of pages.map((name) => name.replace(/\.md$/, '')))
    assert.ok(commandIn(readGuide(root, extractor) ?? '', extractor), extractor);
});

test('an address that always gives the newest file is part of the command', () => {
  const files = addReleases(makeFiles());
  change<Entity.Release>(files, 'releases/test-combined.json', (release) => {
    release.fileUrl = 'https://publisher.example/api/prices';
    release.mediaType = 'application/json';
  });
  assert.match(
    find(files, '2025-06-12')
      .figures.map(({ command }) => command)
      .join('\n'),
    /new-file\.json --url "https:\/\/publisher\.example\/api\/prices"/,
  );
});

test('a file that somebody has just looked for waits for the publisher', () => {
  const files = makeFiles();
  const look = (checkedOn: string) =>
    change<Entity.Source>(files, 'sources/oil.json', (source) => (source.checkedOn = checkedOn));
  const on = (today: string) => {
    const { figures, waiting } = find(files, today);
    return [figures, waiting].map((list) => list.map(({ id }) => id));
  };
  // A look before the day on which it is expected says nothing.
  look('2025-04-09');
  assert.deepEqual(on('2025-04-10'), [['oil'], []]);
  look('2025-04-10');
  assert.deepEqual(on('2025-04-10'), [[], ['oil']]);
  assert.deepEqual(on('2025-04-23'), [[], ['oil']]);
  assert.deepEqual(on('2025-04-24'), [['oil'], []]);
  assert.match(
    formatDue(find(files, '2025-04-12')),
    /^Nothing is due on 12 April 2025\. .*Not there yet when somebody last looked: Oil report, March 2025\.$/,
  );
  assert.match(
    formatDue(find(files, '2025-05-12')),
    /Looked {4}2025-04-10\. Not there yet: set "checkedOn" in data\/sources\/oil\.json, and this waits two weeks\.\n/,
  );

  // To load a file that does not have the month yet is a look too.
  const released = addReleases(makeFiles());
  change<Entity.Site>(released, 'site.json', (item) => (item.checkedOn = '2025-04-12'));
  for (const id of ['combined', 'crude'])
    change<Entity.Release>(released, `releases/test-${id}.json`, (release) => {
      release.retrievedOn = '2025-04-12';
    });
  assert.deepEqual(find(released, '2025-04-14').figures, []);
});

test('the most overdue file comes first', () => {
  const { figures } = find(makeFiles(), '2025-05-12');
  assert.deepEqual(
    figures.map(({ id, state, period }) => `${id} ${state} ${period}`),
    ['oil late 2025-03', 'gas due 2025-04'],
  );
});

test('a file on a closed site is for a person only, and so is one whose record names the page', () => {
  const [closed] = find(makeFiles(), '2025-04-12', {
    keepOut: [{ host: 'publisher.example' }],
  }).figures;
  assert.match(closed?.byHand ?? '', /stay out/);
  assert.equal(find(makeFiles(), '2025-04-12').figures[0]?.byHand, undefined);

  // The page is open, and the folder of the files is not.
  const files = addReleases(makeFiles());
  change<Entity.Release>(files, 'releases/test-combined.json', (release) => {
    release.fileUrl = 'https://publisher.example/upload/combined.pdf';
  });
  const options = { keepOut: [{ host: 'publisher.example', paths: ['/upload/'] }] };
  assert.match(find(files, '2025-04-12', options).figures[0]?.byHand ?? '', /stay out/);

  for (const id of ['combined', 'crude'])
    change<Entity.Release>(files, `releases/test-${id}.json`, (release) => {
      release.fileUrl = 'https://publisher.example/oil';
    });
  assert.match(find(files, '2025-04-12').figures[0]?.byHand ?? '', /gives the page/);
});

test('a source that is a document names its catalogue as the page', () => {
  const files = makeFiles();
  change<Entity.Source>(files, 'sources/oil.json', (source) => {
    source.url = 'https://publisher.example/oil-2025.pdf';
  });
  assert.equal(find(files, '2025-04-12').figures[0]?.page, 'https://catalogue.example/reports');
});

test('a series that the last file left out waits for the next file', () => {
  const files = addReleases(makeFiles());
  change<Entity.Series>(files, 'series/crude.json', (series) => {
    const row = series.observations[1];
    assert.ok(row);
    row.value = null;
    row.status = 'missing';
    delete row.release;
  });
  assert.deepEqual(find(files, '2025-04-05').figures, []);
  const [file] = find(files, '2025-04-12').figures;
  assert.equal(file?.period, '2025-03');
  assert.deepEqual(
    file?.measures.map(({ id, latest }) => `${id} ${latest}`),
    ['combined 2025-02', 'crude 2025-01'],
  );
});

test('a table with a schedule is due like a series, and one without is worth a look', () => {
  const files = withTables(
    table('spills', { covers: { from: '2024-01', to: '2024-12' }, source: 'registry' }),
    table('licences', { asOf: '2025-01-31', source: 'operator' }),
  );
  for (const id of ['registry', 'operator'])
    change<Entity.Source>(files, `sources/${id}.json`, (source) => {
      source.terms.policy = 'aggregates';
    });
  change<Entity.Source>(files, 'sources/registry.json', (source) => {
    source.frequency = 'Yearly';
    Object.assign(source, { published: '1 March 2025', publishedOn: '2025-03-01' });
  });
  change<Entity.Source>(files, 'sources/operator.json', (source) => {
    source.frequency = 'No schedule stated';
  });
  for (const id of ['spills', 'licences'])
    change<Entity.Release>(files, `releases/test-${id}.json`, (release) => {
      release.extractor = id;
    });
  const on = (today: string) =>
    find(files, today).figures.filter(({ id }) => ['spills', 'licences'].includes(id));

  assert.deepEqual(on('2025-10-01'), []);
  // Half a year after the last look on 2 April.
  const [licences] = on('2025-10-02');
  assert.equal(licences?.id, 'licences');
  assert.equal(licences?.period, undefined);
  assert.equal(licences?.on, '2025-10-02');
  // The file of 2024 came 60 days after the end of the year.
  assert.equal(on('2026-02-28').length, 1);
  const [spills] = on('2026-03-01').filter(({ id }) => id === 'spills');
  assert.equal(spills?.state, 'due');
  assert.equal(spills?.period, '2025-12');
  assert.match(formatDue(find(files, '2025-10-02')), /gives no schedule; look for a newer file/);
});

test('a table waits for nothing when its source has ended', () => {
  const files = withTables(
    table('flares', { covers: { from: '2021-01', to: '2021-12' }, source: 'registry' }),
  );
  change<Entity.Source>(files, 'sources/registry.json', (source) => {
    source.terms.policy = 'aggregates';
    source.frequency = 'Yearly until 2021';
  });
  change<Entity.Release>(files, 'releases/test-flares.json', (release) => {
    release.extractor = 'flares';
  });
  assert.equal(find(files, '2027-01-01').figures.filter(({ id }) => id === 'flares').length, 1);
  assert.match(formatDue(find(files, '2027-01-01')), /No more to come: add "ended": true there/);
  change<Entity.Source>(files, 'sources/registry.json', (source) => (source.ended = true));
  assert.deepEqual(
    find(files, '2027-01-01').figures.filter(({ id }) => id === 'flares'),
    [],
  );
});

test('a table that was not made from a file that is loaded already says so', () => {
  const files = withTables(
    table('terminals', { covers: { from: '2025-01', to: '2025-01' }, source: 'oil' }),
  );
  const [file] = find(files, '2025-04-05', { readGuide: () => guide }).figures;
  assert.equal(file?.isLoaded, true);
  // All the files are known, so they need no address.
  assert.equal(
    file?.command,
    'npm run ingest -- test data/series/crude.json ~/Downloads/2024.pdf ~/Downloads/new.pdf',
  );
  assert.deepEqual(
    file?.measures.map(({ id }) => id),
    ['terminals'],
  );
  assert.match(
    formatDue(find(files, '2025-04-05')),
    /February 2025 is loaded, but not for these tables\n.*\n {4}Download {2}nothing; load the files again/,
  );
});

// ---------- Dates ----------

test('a date that has passed is listed, and a day that comes round is not', () => {
  const [passed, ...others] = find(withEvent({ date: '2025-04-04' }), '2025-04-05').dates;
  assert.deepEqual(others, []);
  assert.deepEqual(passed, {
    id: 'closing',
    title: 'Registration closes',
    state: 'passed',
    date: '2025-04-04',
    file: 'data/calendar/closing.json',
    url: 'https://publisher.example/registry',
  });
  assert.deepEqual(
    find(withEvent({ date: '2025-04-05' }), '2025-04-05').dates[0]?.state,
    'unconfirmed',
  );
  const yearly = withEvent({ yearly: '04-04', certainty: 'confirmed', kind: 'filing' });
  assert.deepEqual(find(yearly, '2025-04-05').dates, []);
});

test('an expected date is listed for 60 days before it, until somebody confirms it', () => {
  const states = (today: string, changes: Partial<Entity.Event>) =>
    find(withEvent(changes), today).dates.map(({ state, date }) => `${state} ${date}`);
  const fixed = { date: '2025-07-01' };
  assert.deepEqual(states('2025-05-01', fixed), []);
  assert.deepEqual(states('2025-05-02', fixed), ['unconfirmed 2025-07-01']);
  assert.deepEqual(states('2025-05-02', { ...fixed, certainty: 'confirmed' }), []);

  // One that comes round is settled by a review within those 60 days.
  const yearly = { yearly: '07-01', kind: 'publication' as const };
  assert.deepEqual(states('2025-05-02', yearly), ['unconfirmed 2025-07-01']);
  assert.deepEqual(states('2025-05-10', { ...yearly, reviewedOn: '2025-05-02' }), []);
  // One that comes more often would be on the list all the time.
  assert.deepEqual(states('2025-05-10', { quarterly: { day: 30 }, kind: 'filing' }), []);
  assert.deepEqual(states('2025-05-10', { monthly: { day: 21 }, kind: 'filing' }), []);
});

test('a date of a licensing round stays until the whole round is over', () => {
  const file = (id: string, date: string) => ({
    [`calendar/${id}.json`]: event({ id, date, round: '2025', certainty: 'confirmed' }),
  });
  const files = { ...makeFiles(), ...file('opens', '2025-04-01'), ...file('closes', '2025-05-01') };
  change<Entity.Source>(files, 'sources/oil.json', ({ terms }) => {
    Object.assign(terms, { policy: 'publish', status: 'stated' });
  });
  files['blocks/one.json'] = {
    ...{ id: 'one', name: 'Block 1', round: '2025', terrain: 'Onshore' },
    ...{ status: 'On offer', source: 'oil' },
  };
  assert.deepEqual(find(files, '2025-05-01').dates, []);
  assert.deepEqual(
    find(files, '2025-05-02').dates.map(({ id }) => id),
    ['opens', 'closes'],
  );
});

test('the last day counts for an event of several days that has begun', () => {
  const files = withEvent({ date: '2025-04-01', endDate: '2025-04-20' });
  assert.equal(find(files, '2025-04-05').dates[0]?.date, '2025-04-20');
  assert.equal(find(files, '2025-04-21').dates[0]?.state, 'passed');
});

// ---------- Reviews ----------

test('map records are listed a month before their review date', () => {
  const on = (today: string) => find(makeFiles(), today).map.map(({ state }) => state);
  assert.deepEqual(on('2025-06-01'), []);
  assert.deepEqual(on('2025-06-02'), ['soon']);
  assert.deepEqual(on('2025-07-02'), ['soon']);
  assert.deepEqual(on('2025-07-03'), ['overdue']);
});

test('texts are listed after six months, with the oldest first', () => {
  const files = withEvent({ yearly: '01-31', certainty: 'confirmed', reviewedOn: '2025-03-01' });
  assert.deepEqual(find(files, '2025-09-01').pages, []);
  assert.deepEqual(
    find(files, '2025-10-02').pages.map(({ kind, id, file }) => `${kind} ${id} ${file}`),
    ['event closing data/calendar/closing.json', 'route shop data/routes/shop.json'],
  );
});

test('sources are listed after six months, with the most used first', () => {
  const files = makeFiles();
  change<Entity.Source>(files, 'sources/borders.json', (source) => {
    source.checkedOn = '2024-01-01';
  });
  assert.deepEqual(
    find(files, '2025-10-02').sources.map(({ id }) => id),
    ['borders'],
  );
  const { sources } = find(files, '2025-10-03', { keepOut: [{ host: 'operator.example' }] });
  const uses = sources.map((source) => source.uses);
  assert.equal(sources.length, 5);
  assert.deepEqual(
    uses,
    uses.toSorted((a, b) => b - a),
  );
  assert.deepEqual(
    sources.filter(({ byHand }) => byHand).map(({ id }) => id),
    ['operator'],
  );
});

// ---------- The output ----------

test('a long list is cut after ten, with the number of the rest', () => {
  const lines = cutList(
    Array.from({ length: 13 }, (_, index) => index + 1),
    String,
  );
  assert.equal(lines.length, 11);
  assert.equal(lines.at(-1), 'and 3 more');
  assert.equal(cutList([1, 2], String).length, 2);
  assert.equal(cutList(Array(10).fill(1), String).length, 10);
  const command = 'npm run due -- --all';
  assert.equal(
    cutList(Array(12).fill(1), String, { command }).at(-1),
    'and 2 more; npm run due -- --all lists them',
  );
});

/** A project folder with the made-up data. */
async function project(t: TestContext, files: DataFiles): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), 'due-'));
  t.after(() => rm(folder, { recursive: true }));
  await writeDataFiles(join(folder, 'data'), files);
  return folder;
}

test('the command reads the folder, cuts the text, and leaves the JSON whole', async (t) => {
  const files = addReleases(makeFiles());
  for (let index = 1; index <= 12; index++) {
    const item = event({ id: `event-${index}`, title: `Event ${index}`, date: '2025-04-01' });
    files[`calendar/${item.id}.json`] = item;
  }
  const folder = await project(t, files);
  await mkdir(join(folder, 'docs/refresh'), { recursive: true });
  await writeFile(join(folder, 'docs/refresh/test.md'), guide);

  const text = await runDue(['--today', '2025-04-12'], folder, []);
  assert.equal(text.exitCode, 0);
  assert.match(text.output ?? '', /^What is due on 12 April 2025\n\nFIGURES \(1\)\n {2}DUE {2}Oil/);
  assert.match(text.output ?? '', /docs\/refresh\/test\.md first/);
  assert.match(text.output ?? '', /DATES THAT HAVE PASSED \(12\)/);
  assert.match(text.output ?? '', /\n {2}and 2 more; npm run due -- --all lists them$/);

  const whole = await runDue(['--today', '2025-04-12', '--all'], folder, []);
  assert.equal(whole.output?.match(/data\/calendar\/event-/g)?.length, 12);
  assert.doesNotMatch(whole.output ?? '', /more; npm run due/);

  const json = await runDue(['--json', '--today', '2025-04-12'], folder, []);
  const due = JSON.parse(json.output ?? '') as Due;
  assert.equal(due.today, '2025-04-12');
  assert.equal(due.dates.length, 12);
});

test('the command makes no requests', async (t) => {
  const folder = await project(t, makeFiles());
  t.mock.method(globalThis, 'fetch', () => assert.fail('it made a request'));
  assert.equal((await runDue(['--today', '2026-01-01'], folder, [])).exitCode, 0);
});

test('a wrong day, an unknown option and broken data stop the command', async (t) => {
  const folder = await project(t, makeFiles());
  for (const args of [['--today', '2025-02-30'], ['--today', 'soon'], ['--fast'], ['extra']]) {
    const { exitCode, output, error } = await runDue(args, folder, []);
    assert.equal(exitCode, 2, args.join(' '));
    assert.equal(output, undefined);
    assert.match(error ?? '', /Usage: npm run due/);
  }
  await writeFile(join(folder, 'data/series/gas.json'), '{');
  assert.equal((await runDue([], folder, [])).exitCode, 2);
});
