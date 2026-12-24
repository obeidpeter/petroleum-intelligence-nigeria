import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import type { LinkResult } from '../../../scripts/lib/check-links.ts';
import type { FileResult, ReleaseCheck } from '../../../scripts/lib/check-releases.ts';
import type { Due, DueFile } from '../../../scripts/lib/due.ts';
import { code, link, plain } from '../../../scripts/lib/markdown.ts';
import { runWeekly } from '../../../scripts/lib/weekly-command.ts';
import { compareStates, readState, writeState } from '../../../scripts/lib/weekly-state.ts';
import {
  composeWeekly,
  longestText,
  type Results,
  type WeeklyOptions,
} from '../../../scripts/lib/weekly.ts';
import type { Entity } from '../../../src/shared/types.ts';
import { addReleases, change, makeFiles, writeDataFiles } from '../../fixtures/data.ts';
import { listenHttp } from '../../fixtures/http.ts';

const today = '2025-05-05';

// ---------- Made-up results ----------

const nothing: Due = {
  today,
  figures: [],
  waiting: [],
  dates: [],
  map: [],
  pages: [],
  sources: [],
};
const figures = (changes: Partial<DueFile> = {}): DueFile => ({
  id: 'oil',
  title: 'Oil report',
  state: 'late',
  period: '2025-03',
  on: '2025-04-10',
  measures: [{ kind: 'series', id: 'crude', name: 'Crude oil only', latest: '2025-02' }],
  page: 'https://publisher.example/oil',
  file: 'data/sources/oil.json',
  lookedOn: '2025-04-02',
  command: 'npm run ingest -- oil ~/Downloads/new-file.pdf --url "<address of the new file>"',
  ...changes,
});
const date = (id: string, state: Due['dates'][number]['state']): Due['dates'][number] => ({
  id,
  title: `Event ${id}`,
  state,
  date: '2025-05-20',
  file: `data/calendar/${id}.json`,
  url: 'https://publisher.example/registry',
});
const linkResult = (id: string, changes: Partial<LinkResult> = {}): LinkResult => ({
  url: `https://publisher.example/${id}`,
  usedBy: [`sources/${id}.json url`],
  outcome: 'ok',
  redirects: [],
  ...changes,
});
const dead = { outcome: 'dead', reason: 'there is nothing at the address (HTTP 404)' } as const;
const silent = { outcome: 'unreachable', reason: 'it did not answer in time' } as const;
const fileResult = (changes: Partial<FileResult> = {}): FileResult => ({
  release: 'test-gas',
  source: 'gas',
  url: 'https://publisher.example/gas.pdf',
  outcome: 'same',
  reason: 'the size is the same',
  redirects: [],
  ...changes,
});
const releases = (changes: Partial<ReleaseCheck> = {}): ReleaseCheck => ({
  files: [],
  pages: [],
  loadedBytes: 0,
  ...changes,
});
const calm: Required<Results> = { due: nothing, links: { results: [] }, releases: releases() };

const compose = (changes: Partial<Results> = {}, options: Partial<WeeklyOptions> = {}) =>
  composeWeekly({ ...calm, ...changes }, { today, files: addReleases(makeFiles()), ...options });
/** The text between two headings, or a heading and the first fold. */
const part = (text: string, heading: string) =>
  new RegExp(`## ${heading}[^\\n]*\\n\\n([^]*?)\\n\\n(?:##|<details>|This text)`).exec(text)?.[1] ??
  '';

// ---------- The text ----------

test('a quiet week needs no person and says so', () => {
  const { text, needsPerson } = compose({ links: { results: [linkResult('oil')] } });
  assert.equal(needsPerson, false);
  assert.match(text, /^Looked at on Monday,? 5 May 2025\./);
  assert.equal(part(text, 'What to do first'), 'Nothing needs a person this week.');
  assert.doesNotMatch(text, /<details>/);
});

test('late figures come first, then changed files and dead links, then what can wait', () => {
  const { text, needsPerson } = compose({
    due: {
      ...nothing,
      figures: [figures(), figures({ id: 'gas', title: 'Gas report', state: 'due' })],
      map: [
        {
          id: 'alpha',
          name: 'Alpha terminal',
          state: 'overdue',
          reviewBy: '2025-05-01',
          file: 'data/assets/alpha.json',
        },
      ],
    },
    links: { results: [linkResult('borders', dead)] },
    releases: releases({ files: [fileResult({ outcome: 'changed' })] }),
  });
  assert.equal(needsPerson, true);
  const tasks = part(text, 'What to do first').split('\n');
  assert.deepEqual(
    tasks.map((task) => /^\d+\. \*\*(.*?)\*\*/.exec(task)?.[1]),
    [
      'Oil report is late:',
      'A publisher changed the file of `test-gas`.',
      '1 link is dead:',
      'Gas report is due:',
      '1 map record is past the review date:',
    ],
  );
  assert.match(
    tasks[0] ?? '',
    /March 2025, expected by 10 April 2025; .* looked on 2 April 2025\./,
  );
  assert.match(tasks[0] ?? '', /`npm run ingest -- oil [^`]*"<address of the new file>"`/);
  assert.match(tasks[0] ?? '', /If not: set `checkedOn` in `data\/sources\/oil\.json` to today\.$/);
});

test('a file without a fixed day is a task and not late', () => {
  const file = figures({ title: 'Rig report', state: 'due', hasNoDay: true });
  const { text, needsPerson } = compose({ due: { ...nothing, figures: [file] } });
  assert.equal(needsPerson, true);
  assert.match(
    part(text, 'What to do first'),
    /^1\. \*\*Rig report may be out:\*\* March 2025, which has no fixed day; worth a look since 10 April 2025; /,
  );
});

test('late and changed files leave room for legal dates, and ten tasks are the most', () => {
  const many = Array.from({ length: 6 }, (_, index) => figures({ title: `Report ${index}` }));
  const { text } = compose(
    {
      due: {
        ...nothing,
        figures: many,
        dates: [date('one', 'passed'), date('two', 'unconfirmed')],
      },
      links: { results: [linkResult('borders', dead)] },
      releases: releases({
        files: Array.from({ length: 6 }, (_, index) =>
          fileResult({ release: `file-${index}`, outcome: 'changed' }),
        ),
      }),
    },
    { pushedOn: '2025-03-20' },
  );
  const tasks = part(text, 'What to do first').split('\n');
  assert.deepEqual(
    tasks.map((task) => /^\d+\. \*\*(.*?):?\*\*/.exec(task)?.[1]),
    [
      'Report 0 is late',
      'Report 1 is late',
      'Report 2 is late',
      '1 date of the calendar has passed',
      '1 date within 60 days is not confirmed',
      'A publisher changed the file of `file-0`.',
      'A publisher changed the file of `file-1`.',
      'A publisher changed the file of `file-2`.',
      '1 link is dead',
      'GitHub stops this weekly look around 19 May 2025',
    ],
  );
  assert.match(tasks[2] ?? '', / \*\*3 more files are late\*\*, in the lists below\.$/);
  assert.match(tasks[7] ?? '', / \*\*3 more files have changed\*\*, in the lists below\.$/);
});

test('one kind of task gives four lines at most, and kinds that find no place are counted', () => {
  const many = Array.from({ length: 7 }, (_, index) => figures({ title: `Report ${index}` }));
  const few = compose({ due: { ...nothing, figures: many } });
  assert.equal(part(few.text, 'What to do first').split('\n').length, 4);

  const asset = { id: 'a', name: 'A', reviewBy: '2025-05-01', file: 'data/assets/a.json' };
  const page = { kind: 'route', id: 'a', title: 'A', reviewedOn: '2024-01-01', file: '' } as const;
  const { text } = compose({
    due: {
      ...nothing,
      figures: [figures(), figures({ state: 'due' })],
      dates: [date('one', 'passed'), date('two', 'unconfirmed')],
      map: [
        { ...asset, state: 'overdue' },
        { ...asset, state: 'soon' },
      ],
      pages: [page],
      sources: [{ ...page, checkedOn: '', uses: 1, url: 'https://a.example/', byHand: false }],
    },
    links: { results: [linkResult('borders', dead)] },
    releases: releases({
      files: (['changed', 'perhaps changed', 'gone'] as const).map((outcome) =>
        fileResult({ outcome }),
      ),
    }),
  });
  const [tasks = '', rest] = part(text, 'What to do first').split('\n\n');
  assert.equal(tasks.split('\n').length, 10);
  assert.equal(rest, 'And 2 more, in the lists below.');
});

test('each file has its page, its command and who may download it in the folded list', () => {
  const many = Array.from({ length: 6 }, (_, index) =>
    figures({ title: `Report ${index}`, page: `https://publisher.example/${index}` }),
  );
  many[5] = figures({
    title: 'Report 5',
    page: 'https://publisher.example/5',
    byHand: 'the site asks automated tools to stay out',
    guide: 'docs/refresh/oil.md',
  });
  const { text } = compose({ due: { ...nothing, figures: many } });
  const line = /<summary>Figures to load \(6\)<\/summary>[^]*?\n(- \*\*Report 5 .*)/.exec(
    text,
  )?.[1];
  assert.match(line ?? '', /\(<https:\/\/publisher\.example\/5>\) \(only a person may open/);
  assert.match(line ?? '', /`npm run ingest -- oil /);
  assert.match(line ?? '', /docs\/refresh\/oil\.md/);
  assert.match(line ?? '', /It brings Crude oil only\.$/);
});

test('what the publisher does not have yet is no task, and the issue can be closed', () => {
  const { text, state, needsPerson } = compose({ due: { ...nothing, waiting: [figures()] } });
  assert.equal(needsPerson, false);
  assert.match(
    text,
    /not there yet[^<]*\(1\)<\/summary>\n\n- Oil report: .* looked on 2 April 2025/,
  );
  // It is no news when it becomes a task again.
  const next = compose(
    { due: { ...nothing, figures: [figures()] } },
    { today: '2025-05-12', previous: state },
  );
  assert.equal(part(next.text, 'What has changed'), 'Nothing.');
});

test('tables that were left behind need no download', () => {
  const file = figures({ isLoaded: true, command: 'npm run ingest -- oil 2024.pdf 2025.pdf' });
  const { text } = compose({ due: { ...nothing, figures: [file] } });
  const task = part(text, 'What to do first');
  assert.match(task, /There is nothing to download\. Load the files of all years together: `npm/);
  assert.doesNotMatch(task, /its page/);
});

test('without a command the guide says what to do, and a table can wait in vain', () => {
  const file = figures({ guide: 'docs/refresh/oil.md' });
  delete file.command;
  const measures = [{ kind: 'table', id: 'a', name: 'A', latest: '2024-12' }] as const;
  const { text } = compose({
    due: { ...nothing, figures: [{ ...file, measures: [...measures] }] },
  });
  const task = part(text, 'What to do first');
  assert.match(task, /If it is there: do what `docs\/refresh\/oil\.md` says\./);
  assert.match(task, /or `"ended": true` when no more will come\.$/);
});

test('a file that nobody could compare may have changed', () => {
  const { text } = compose({
    releases: releases({ files: [fileResult({ outcome: 'perhaps changed' })] }),
  });
  assert.match(text, /1 file of the publishers may have changed:\*\* test-gas\./);
  assert.doesNotMatch(text, /A publisher changed/);
});

test('a cut list names the command that gives all of it', () => {
  const map = Array.from({ length: 30 }, (_, index) => ({
    id: `a${index}`,
    name: `Asset ${index}`,
    state: 'soon' as const,
    reviewBy: '2025-06-01',
    file: `data/assets/a${index}.json`,
  }));
  assert.match(
    compose({ due: { ...nothing, map } }).text,
    /and 5 more; `npm run due -- --all` lists all/,
  );
});

test('a command that did not finish is the first task, and its last results stay', () => {
  const first = compose({ links: { results: [linkResult('borders', dead)] } });
  const { due, releases: files } = calm;
  const { text, state, needsPerson } = composeWeekly(
    { due, releases: files },
    {
      today: '2025-05-12',
      files: makeFiles(),
      previous: first.state,
      project: 'https://github.example/owner/project',
      run: 'https://github.example/owner/project/actions/runs/7',
    },
  );
  assert.equal(needsPerson, true);
  assert.match(
    part(text, 'What to do first'),
    /^1\. \*\*The check of the links did not finish\.\*\* \[The run\]\(<https:\/\/github\.example\/owner\/project\/actions\/runs\/7>\)/,
  );
  assert.doesNotMatch(part(text, 'What has changed'), /borders/);
  assert.ok(state.items.some(({ key, since }) => key.includes('borders') && since === today));
});

test('the changes since the last time are told', () => {
  const before = compose({
    due: { ...nothing, figures: [figures({ state: 'due' })] },
    links: { results: [linkResult('gas', dead), linkResult('oil', silent)] },
  });
  const { text } = compose(
    {
      due: { ...nothing, figures: [figures()] },
      links: { results: [linkResult('borders', dead), linkResult('registry', silent)] },
      releases: releases({ files: [fileResult({ outcome: 'gone' })] }),
    },
    { today: '2025-05-12', previous: before.state },
  );
  assert.match(text, /## What has changed since 5 May 2025/);
  assert.deepEqual(part(text, 'What has changed').split('\n'), [
    '- New: Test file of gas is gone.',
    '- New: `https://publisher.example/borders` is dead.',
    '- Oil report, March 2025 is late, until now: due.',
    '- No longer on the list: `https://publisher.example/gas` (dead).',
    '- 1 address gave no usable answer and did last time: `https://publisher.example/registry`.',
    '- 1 address answered again or left the data: `https://publisher.example/oil`.',
  ]);
  assert.match(part(before.text, 'What has changed'), /no earlier text/);
});

test('a dead link that somebody has recorded needs nobody', () => {
  const files = makeFiles();
  const results = [linkResult('oil', dead)];
  assert.equal(compose({ links: { results } }, { files }).needsPerson, true);
  change<Entity.Source>(files, 'sources/oil.json', (source) => {
    source.link = { status: 'dead', checkedOn: today };
  });
  assert.equal(compose({ links: { results } }, { files }).needsPerson, false);
  // The address of a release is looked at with the publishers' files.
  const ofRelease = [linkResult('x', { ...dead, usedBy: ['releases/x.json fileUrl'] })];
  assert.equal(compose({ links: { results: ofRelease } }).needsPerson, false);
});

test('a link without an answer needs a person after two weeks, until somebody opened it', () => {
  const links = { results: [linkResult('oil', silent)] };
  const files = makeFiles();
  const week = (day: string, previous?: WeeklyOptions['previous']) =>
    compose({ links }, { today: day, previous, files });
  const first = week('2025-05-05');
  const second = week('2025-05-12', first.state);
  const third = week('2025-05-19', second.state);
  assert.deepEqual(
    [first, second, third].map(({ needsPerson }) => needsPerson),
    [false, false, true],
  );
  assert.match(third.text, /1 link gave no usable answer for two weeks or more/);
  change<Entity.Source>(files, 'sources/oil.json', (source) => {
    source.link = { status: 'ok', checkedOn: '2025-05-20' };
  });
  assert.equal(week('2025-05-26', third.state).needsPerson, false);
});

test('a file that is gone needs a person until the record says so', () => {
  const gone = fileResult({ outcome: 'gone', reason: 'there is nothing at the address' });
  const check = (file: FileResult) => compose({ releases: releases({ files: [file] }) });
  assert.equal(check(gone).needsPerson, true);
  assert.equal(check({ ...gone, isNoted: true }).needsPerson, false);
  assert.equal(check(fileResult({ outcome: 'unclear' })).needsPerson, false);
});

test('the text warns before GitHub switches the schedule off', () => {
  const on = (pushedOn: string) => compose({}, { pushedOn }).text;
  assert.doesNotMatch(on('2025-04-01'), /GitHub stops/);
  assert.match(on('2025-03-20'), /GitHub stops this weekly look around 19 May 2025/);

  // It comes first in the last week only, and names no day that has passed.
  const tasks = (pushedOn: string) =>
    part(
      compose({ due: { ...nothing, figures: [figures()] } }, { pushedOn }).text,
      'What to do first',
    );
  assert.match(tasks('2025-03-14'), /^1\. \*\*Oil report[^]*\n2\. \*\*GitHub stops .* 13 May 2025/);
  assert.match(tasks('2025-03-13'), /^1\. \*\*GitHub stops .* 12 May 2025/);
  assert.match(tasks('2025-03-07'), /^1\. \*\*GitHub stops .* 6 May 2025/);
  assert.match(tasks('2025-03-06'), /^1\. \*\*GitHub may stop this weekly look at any time/);
  assert.doesNotMatch(tasks('2025-03-06'), /around/);
});

test('text from strangers stays text', () => {
  const evil =
    '</details> <img src=x> [click](https://evil.example) @someone #1 `code` **bold**\n## Title\n::error::x';
  const address = 'https://publisher.example/files/`](https://evil.example)-2026.pdf';
  const { text } = compose({
    due: { ...nothing, figures: [figures({ title: evil })] },
    releases: releases({
      pages: [
        {
          url: 'https://publisher.example/list',
          sources: ['gas'],
          outcome: 'looked at',
          reason: evil,
          next: [{ url: address, text: evil, period: '2026-12', after: 'test-gas' }],
        },
      ],
    }),
  });
  assert.doesNotMatch(text, /<img|\[click\]|@someone|(?<!&)#1\b|\n::|\n## Title/);
  assert.equal(text.match(/<details>/g)?.length, text.match(/<\/details>/g)?.length);
  assert.doesNotMatch(text, /`\]\(/);

  // The state of the last time comes from the text of the issue.
  const item = { part: 'links', key: 'x', label: evil, status: evil, since: today } as const;
  const next = compose({}, { previous: { on: today, items: [item] } }).text;
  assert.doesNotMatch(next, /<img|\[click\]|@someone|\n## Title/);
});

test('the helpers for Markdown leave nothing that GitHub would act on', () => {
  assert.equal(plain('a_b @c'), 'a&#95;b &#64;&#8203;c');
  assert.equal(code('a `b`\nc'), "`a 'b' c`");
  assert.equal(code('x'.repeat(400)).length, 303);
  assert.equal(link('https://a.example/(b)', 'A [b]'), '[A &#91;b&#93;](<https://a.example/(b)>)');
  assert.equal(link('https://a.example/> x', 'A'), '[A](<https://a.example/%3E%20x>)');
});

test('the text fits into an issue however much there is', () => {
  const long = 'x'.repeat(250);
  const results = Array.from({ length: 3000 }, (_, index) =>
    linkResult(`${index}-${long}`, index % 2 ? dead : silent),
  );
  const sources = Array.from({ length: 500 }, (_, index) => ({
    id: `s${index}`,
    title: `${index} ${long}`,
    checkedOn: '2024-01-01',
    uses: 1,
    url: `https://publisher.example/${long}`,
    byHand: false,
    file: `data/sources/s${index}.json`,
  }));
  const { text, state } = compose({ due: { ...nothing, sources }, links: { results } });
  assert.ok(text.length < longestText, `${text.length} characters`);
  assert.ok(text.length + writeState(state).length < 65_536);
  assert.match(text, /<summary>Dead links \(1500\)<\/summary>/);
  assert.match(text, /`npm run check:links` lists all/);
});

// ---------- The state ----------

test('the state survives its way through the issue', () => {
  const { state } = compose({ links: { results: [linkResult('borders', dead)] } });
  const text = writeState(state);
  assert.match(text, /^<!-- weekly-look-state [A-Za-z0-9+/=]+ -->$/);
  assert.deepEqual(readState(`Before\n${text}\nafter`), state);
});

test('a damaged state counts as none', () => {
  const pack = (value: unknown) =>
    `<!-- weekly-look-state ${deflateRawSync(JSON.stringify(value)).toString('base64')} -->`;
  for (const text of [
    '',
    'no state',
    '<!-- weekly-look-state AAAA -->',
    pack(null),
    pack([]),
    pack({ on: 'today', items: [] }),
    pack({ on: '2027-99-99', items: [] }),
    pack({
      on: today,
      items: [{ part: 'links', key: 'a', label: '', status: '', since: '2025-02-30' }],
    }),
    pack({ on: today, items: [{ part: 'links', key: 1, label: '', status: '', since: today }] }),
    // Far more than any week can bring.
    pack({ on: today, items: 'x'.repeat(5_000_000) }),
  ])
    assert.equal(readState(text), undefined, text.slice(0, 60));
});

test('the first day of a status is kept while the status is', () => {
  const item = { part: 'links', key: 'a', label: 'A', status: 'is dead' } as const;
  const options = { missing: [] };
  const first = compareStates([item], undefined, { today: '2025-05-05', ...options });
  const second = compareStates([item], first.state, { today: '2025-05-12', ...options });
  assert.equal(second.state.items[0]?.since, '2025-05-05');
  assert.deepEqual(second.changes, { added: [], moved: [], settled: [] });
  const other = { ...item, status: 'answers' };
  const third = compareStates([other], second.state, { today: '2025-05-19', ...options });
  assert.equal(third.state.items[0]?.since, '2025-05-19');
  assert.equal(third.changes.moved[0]?.before, 'is dead');
});

// ---------- The command and the issue ----------

interface FakeIssue {
  number: number;
  title?: string;
  state: string;
  body: string;
  user: { login: string };
  labels?: string[];
  pull_request?: object;
}
const bot = { login: 'github-actions[bot]' };

/** Plays the part of GitHub's interface that the command uses. */
async function github(
  t: TestContext,
  {
    issues = [],
    hasIssues = true,
    refuse = '',
  }: {
    issues?: FakeIssue[];
    hasIssues?: boolean;
    refuse?: string;
  } = {},
) {
  const requests: string[] = [];
  const port = await listenHttp(t, (request, response) => {
    let text = '';
    request.on('data', (piece: Buffer) => (text += piece.toString()));
    request.on('end', () => {
      const address = new URL(request.url ?? '', 'http://github.example');
      const path = address.pathname.replace('/repos/owner/project', '');
      const action = `${request.method} ${path}`.trim();
      requests.push(action);
      assert.equal(request.headers.authorization, 'Bearer secret-token');
      const answer = (status: number, body: unknown) =>
        void response
          .writeHead(status, { 'content-type': 'application/json' })
          .end(JSON.stringify(body));
      if (action === refuse) return answer(403, { message: 'not allowed' });
      const content = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      if (action === 'GET')
        return answer(200, {
          has_issues: hasIssues,
          default_branch: 'main',
          pushed_at: `${today}T06:00:00Z`,
        });
      if (action === 'GET /issues') {
        const wanted = address.searchParams.get('labels');
        const state = address.searchParams.get('state');
        const found = issues.filter(
          (issue) =>
            (!wanted || issue.labels?.includes(wanted)) &&
            (state === 'all' || issue.state === state),
        );
        return answer(200, found.toReversed());
      }
      if (action === 'POST /labels') return answer(422, { message: 'already_exists' });
      if (action === 'POST /issues') {
        const issue = { number: issues.length + 1, state: 'open', user: bot, ...content };
        issues.push(issue as unknown as FakeIssue);
        return answer(201, issue);
      }
      const labelled = issues.find(({ number }) => action === `POST /issues/${number}/labels`);
      if (labelled) {
        labelled.labels = [...(labelled.labels ?? []), ...(content['labels'] as string[])];
        return answer(200, labelled.labels);
      }
      const issue = issues.find(({ number }) => path === `/issues/${number}`);
      if (request.method !== 'PATCH' || !issue) return answer(404, {});
      Object.assign(issue, content);
      return answer(200, issue);
    });
  });
  return { api: `http://127.0.0.1:${port}`, issues, requests };
}

/** Folders with data and results, and what GitHub sets for a job on the main branch. */
async function job(t: TestContext, api: string, results: Partial<Results> = calm) {
  const folder = await mkdtemp(join(tmpdir(), 'weekly-'));
  t.after(() => rm(folder, { recursive: true }));
  await writeDataFiles(join(folder, 'data'), makeFiles());
  const write = async (next: Partial<Results>) => {
    for (const [name, result] of Object.entries(next))
      await writeFile(join(folder, `${name}.json`), JSON.stringify(result));
  };
  await write(results);
  const summary = join(folder, 'summary.md');
  const env = {
    GITHUB_API_URL: api,
    GITHUB_SERVER_URL: 'https://github.example',
    GITHUB_REPOSITORY: 'owner/project',
    GITHUB_REF: 'refs/heads/main',
    GITHUB_RUN_ID: '7',
    GITHUB_TOKEN: 'secret-token',
    GITHUB_STEP_SUMMARY: summary,
  };
  const run = (day = today, changes: NodeJS.ProcessEnv = {}) =>
    runWeekly([folder, '--today', day], join(folder, 'data'), { ...env, ...changes });
  return { run, write, folder, readSummary: () => readFile(summary, 'utf8') };
}

const busy: Results = { ...calm, due: { ...nothing, figures: [figures()] } };

test('one issue is opened, rewritten, closed and opened anew', async (t) => {
  const { api, issues, requests } = await github(t);
  const { run, write, readSummary } = await job(t, api, busy);

  const first = await run();
  assert.equal(first.exitCode, 0);
  assert.equal(first.output, 'Wrote the summary. Opened issue 1.');
  assert.deepEqual(issues[0]?.labels, ['weekly-look']);
  assert.match(issues[0]?.body ?? '', /Oil report is late/);
  assert.match(await readSummary(), /Oil report is late/);
  assert.doesNotMatch(await readSummary(), /weekly-look-state/);
  assert.deepEqual(requests, ['GET', 'GET /issues', 'GET /issues', 'POST /labels', 'POST /issues']);

  assert.match((await run('2025-05-12')).output ?? '', /Issue 1 has the new text/);
  assert.match(issues[0]?.body ?? '', /What has changed since 5 May 2025\n\nNothing\./);

  await write({ due: { ...nothing, today: '2025-05-19' } });
  assert.match((await run('2025-05-19')).output ?? '', /Nothing needs a person. Issue 1 is closed/);
  assert.equal(issues[0]?.state, 'closed');
  assert.match(issues[0]?.body ?? '', /No longer on the list: Oil report, March 2025 \(late\)/);

  // The closed issue goes on holding the last state.
  await run('2025-05-26');
  assert.match(issues[0]?.body ?? '', /What has changed since 19 May 2025/);
  await write(busy);
  assert.match((await run('2025-06-02')).output ?? '', /Opened issue 2/);
  assert.match(issues[1]?.body ?? '', /since 26 May 2025\n\n- New: Oil report, March 2025 is late/);
  assert.equal(issues.length, 2);
});

test('issues of others and pull requests are left alone, and a second own one is closed', async (t) => {
  const labels = ['weekly-look'];
  const { api, issues } = await github(t, {
    issues: [
      { number: 1, state: 'open', body: 'old', user: bot, labels },
      { number: 2, state: 'open', body: 'own', user: bot, labels },
      { number: 3, state: 'open', body: 'by hand', user: { login: 'someone' }, labels },
      { number: 4, state: 'open', body: 'a change', user: bot, labels, pull_request: {} },
      { number: 5, state: 'open', body: 'another workflow', title: 'Nightly', user: bot },
    ],
  });
  const { run } = await job(t, api, busy);
  assert.match((await run()).output ?? '', /Issue 2 has the new text/);
  assert.deepEqual(
    issues.map(({ state }) => state),
    ['closed', 'open', 'open', 'open', 'open'],
  );
  assert.equal(issues[4]?.body, 'another workflow');
  assert.equal(issues[0]?.body, 'old');
  assert.equal(issues[2]?.body, 'by hand');
  assert.equal(issues[3]?.body, 'a change');
});

test('an issue that lost its label or its title is found and gets the label back', async (t) => {
  const { api, issues } = await github(t);
  const { run } = await job(t, api, busy);
  await run();
  const [issue] = issues;
  assert.ok(issue);
  issue.labels = ['data'];
  assert.match((await run('2025-05-12')).output ?? '', /Issue 1 has the new text/);
  assert.deepEqual(issue.labels, ['data', 'weekly-look']);
  assert.match(issue.body, /since 5 May 2025/);

  Object.assign(issue, { labels: [], title: 'Something else' });
  assert.match((await run('2025-05-19')).output ?? '', /Issue 1 has the new text/);
  assert.equal(issues.length, 1);
});

test('a file in data/ that cannot be read is the first task, and the text is written', async (t) => {
  const { api, issues } = await github(t);
  const { run, folder, readSummary } = await job(t, api, busy);
  await writeFile(join(folder, 'data/sources/oil.json'), '{ "id": "::error::oil');
  const { exitCode, error } = await run();
  assert.equal(exitCode, 1);
  assert.equal(error, 'data/sources/oil.json is not valid JSON.');
  const first = /^1\. \*\*`data\/sources\/oil\.json` cannot be read\.\*\*/;
  assert.match(part(await readSummary(), 'What to do first'), first);
  assert.match(part(issues[0]?.body ?? '', 'What to do first'), first);
});

test('a quiet week without an issue opens none', async (t) => {
  const { api, issues } = await github(t);
  const { run } = await job(t, api);
  assert.match((await run()).output ?? '', /so there is no issue/);
  assert.equal(issues.length, 0);
});

test('with issues switched off, or on another branch, the summary is enough', async (t) => {
  const off = await github(t, { hasIssues: false });
  const first = await job(t, off.api, busy);
  const result = await first.run();
  assert.equal(result.exitCode, 0);
  assert.match(result.output ?? '', /Issues are switched off/);
  assert.match(await first.readSummary(), /Oil report is late/);
  assert.deepEqual(off.requests, ['GET']);

  const on = await github(t);
  const second = await job(t, on.api, busy);
  assert.equal((await second.run(today, { GITHUB_REF: 'refs/heads/other' })).exitCode, 0);
  assert.deepEqual(on.requests, ['GET']);
});

test('when GitHub refuses the issue, the summary is written and the command fails', async (t) => {
  const { api } = await github(t, { refuse: 'POST /issues' });
  const { run, readSummary } = await job(t, api, busy);
  const { exitCode, error } = await run();
  assert.equal(exitCode, 1);
  assert.equal(error, 'GitHub answered HTTP 403 to "POST /issues"');
  assert.match(await readSummary(), /Oil report is late/);
});

test('a missing, broken or empty result fails the command after the issue is written', async (t) => {
  const { api, issues } = await github(t);
  const { run, folder } = await job(t, api, { due: nothing });
  await writeFile(join(folder, 'links.json'), '');
  await writeFile(
    join(folder, 'releases.json'),
    JSON.stringify({ connected: false, files: [], pages: [] }),
  );
  const { exitCode, error } = await run();
  assert.equal(exitCode, 1);
  assert.match(error ?? '', /no usable links\.json[^]*no usable releases\.json/);
  assert.match(
    issues[0]?.body ?? '',
    /check of the links and the check of the publishers’ files did not finish/,
  );
});

test('on GitHub nothing from the data or the web is printed', async (t) => {
  const { api } = await github(t);
  const evil = '::add-mask::x';
  const { run } = await job(t, api, {
    ...calm,
    due: { ...nothing, figures: [figures({ title: evil })] },
    links: { results: [linkResult('oil', { ...dead, reason: evil })] },
  });
  const { output, error } = await run();
  assert.equal(output, 'Wrote the summary. Opened issue 1.');
  assert.equal(error, undefined);
});

test('without GitHub the text is printed, and wrong options are refused', async (t) => {
  const { run, folder } = await job(t, 'http://127.0.0.1:9', busy);
  t.mock.method(globalThis, 'fetch', () => assert.fail('it made a request'));
  const alone = { GITHUB_TOKEN: undefined, GITHUB_STEP_SUMMARY: undefined };
  assert.match((await run(today, alone)).output ?? '', /^Looked at on[^]*Oil report is late/);
  for (const args of [[], [folder, folder], [folder, '--today', 'soon'], [folder, '--fast']]) {
    const { exitCode, error } = await runWeekly(args, join(folder, 'data'), {});
    assert.equal(exitCode, 2);
    assert.match(error ?? '', /Usage: npm run weekly/);
  }
});
