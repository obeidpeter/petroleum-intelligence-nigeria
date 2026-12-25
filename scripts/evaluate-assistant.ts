// Run from a clean checkout. See docs/assistant-evaluation.md for the holdout format.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { ask } from '../src/worker/handlers/ask.ts';
import type { AskResponse } from '../src/assistant/contract.ts';
import { siteData } from '../src/data/dataset.ts';
import { loadData, parseJson } from '../src/data/load.ts';
import type { Series, Source, Release } from '../src/data/schema.ts';

const { values } = parseArgs({
  options: {
    seed: { type: 'string', default: String(Math.floor(Date.now() / 604_800_000)) },
    holdout: { type: 'string' },
    date: { type: 'string' },
    json: { type: 'boolean' },
  },
});
const seed = z.coerce.number().int().nonnegative().parse(values.seed);
const root = join(import.meta.dirname, '../data');
const site = siteData(await loadData(root));
const now = z.iso.date().parse(values.date ?? site.site.checkedOn);

// The oracle reads the JSON records separately. In particular it never consults
// the assistant's point index, unit conversions, normaliser or citation helpers.
function records<T extends { id: string }>(kind: string) {
  const dir = join(root, kind);
  return new Map(
    readdirSync(dir)
      .filter((name) => name.endsWith('.json'))
      .sort()
      .map((name) => {
        const item = JSON.parse(readFileSync(join(dir, name), 'utf8')) as T;
        return [item.id, item] as const;
      }),
  );
}
const sources = records<Source>('sources');

const text = z.string().trim().min(1);
const texts = z.array(text).min(1);
const testCase = z
  .strictObject({
    id: text,
    category: text,
    question: text,
    expect: z.strictObject({
      kind: z.enum(['answer', 'clarify', 'not_covered', 'denied', 'help']),
      intent: text.optional(),
      operation: text.optional(),
      entities: texts.optional(),
      measures: texts.optional(),
      periods: texts.optional(),
      sources: texts.optional(),
      contains: texts.optional(),
      excludes: texts.optional(),
      point: z
        .strictObject({ value: z.number(), unit: text, period: text, status: text })
        .optional(),
    }),
  })
  .refine(
    ({ expect: e }) => e.kind !== 'answer' || (e.sources && (e.contains || e.point)),
    'An answer needs source IDs and either a point or visible answer text to check.',
  );
type Case = z.infer<typeof testCase>;

function rolling(): Case[] {
  const releases = records<Release>('releases');
  const cases: Case[] = [];
  for (const series of records<Series>('series').values()) {
    const points = series.observations
      .filter((row) => row.value !== null)
      .sort((a, b) => a.period.localeCompare(b.period));
    if (points.length < 2) throw Error(series.id + ' needs two published points for sampling.');
    // Advance once per seed so that every older month is checked before repeating.
    const offset = [...series.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0);
    const count = points.length - 1;
    const selected = [points[count]!, points[(offset + (seed % count)) % count]!];
    for (const [index, row] of selected.entries()) {
      const release = row.release && releases.get(row.release);
      if (!release) throw Error('Missing release for ' + series.id + ' ' + row.period);
      const id = series.id + '@' + row.period;
      cases.push({
        id,
        category: (index ? 'Historical' : 'Latest') + ' / ' + series.group,
        question: 'What was the figure for ' + series.name + ' in ' + row.period + '?',
        expect: {
          kind: 'answer',
          intent: 'series',
          operation: 'point',
          measures: [series.id],
          periods: [row.period],
          point: { period: row.period, status: row.status, unit: series.unit, value: row.value! },
          sources: [...new Set([series.source, release.source])],
        },
      });
    }
  }
  return cases;
}

function compare({ expect: e }: Case, r: AskResponse) {
  const issues: string[] = [];
  function check(field: string, want: unknown, got: unknown) {
    if (want !== undefined && JSON.stringify(want) !== JSON.stringify(got))
      issues.push(field + ' expected ' + JSON.stringify(want) + ', got ' + JSON.stringify(got));
  }
  check('kind', e.kind, r.kind);
  for (const key of ['intent', 'operation', 'measures', 'periods', 'entities'] as const)
    check(key, e[key], r.query[key]);
  if (e.point) {
    const stats = r.blocks.filter((b) => b.type === 'stat');
    check('stat count', 1, stats.length);
    for (const key of ['value', 'period', 'status', 'unit'] as const)
      check(key, e.point[key], stats[0]?.[key]);
  }
  for (const id of e.sources ?? [])
    if (!r.citations.some((c) => c.id === id)) issues.push('missing citation ' + id);
  for (const citation of r.citations) {
    const source = sources.get(citation.id);
    if (!source) {
      issues.push('unknown citation ' + citation.id);
      continue;
    }
    for (const key of ['title', 'url', 'checkedOn'] as const)
      check(citation.id + '.' + key, source[key], citation[key]);
    check(citation.id + '.period', source.period ?? source.published, citation.period);
  }
  // Ignore echoed questions, citation titles, suggested prompts and links.
  const visible = [
    r.title,
    ...r.blocks.map((b) => {
      if (b.type === 'list') return b.items.map((item) => item.text).join(' ');
      if (b.type === 'table') return b.rows.flat().join(' ');
      if (b.type === 'stat') return [b.label, b.value, b.unit].join(' ');
      return b.text;
    }),
  ]
    .join('\n')
    .toLowerCase();
  for (const part of e.contains ?? [])
    if (!visible.includes(part.toLowerCase())) issues.push('missing text ' + part);
  for (const part of e.excludes ?? [])
    if (visible.includes(part.toLowerCase())) issues.push('unexpected text ' + part);
  return issues;
}

const cases =
  values.holdout !== undefined
    ? z
        .array(testCase)
        .min(1)
        .parse(parseJson(readFileSync(values.holdout, 'utf8')))
    : rolling();
if (!cases.length || new Set(cases.map((c) => c.id)).size !== cases.length)
  throw Error('Use nonempty cases with unique IDs.');
// Invoke the same JSON handler as the browser. It calls answer() in process,
// without any credentials, reviewer identity, network requests or web renderer.
function noPage(): never {
  throw Error('Unexpected page request');
}
async function evaluate(c: Case) {
  try {
    const url = new URL('https://local.invalid/api/ask');
    const response = await ask({
      data: site,
      now: () => new Date(now + 'T12:00:00Z'),
      env: null,
      version: 'local',
      url,
      request: new Request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: c.question }),
      }),
      files: {},
      client: { firstPaint: '', styles: '', pageStyles: {}, main: [], islands: {} },
      pages: {
        findPage: noPage,
        renderPage: noPage,
        renderNotFound: noPage,
        renderProblem: noPage,
        findEntries: noPage,
        listPages: noPage,
      },
    });
    if (!response.ok) throw Error('HTTP ' + response.status);
    const r = (await response.json()) as AskResponse;
    if (r.kind === 'not_covered' && !r.blocks.length && !r.query.topic)
      throw Error('Empty fallback');
    return { ...c, title: r.title, issues: compare(c, r) };
  } catch (error) {
    return { ...c, issues: ['assistant exception ' + String(error)] };
  }
}
const results: Awaited<ReturnType<typeof evaluate>>[] = [];
for (const c of cases) results.push(await evaluate(c));
function tally(rows: typeof results) {
  const passed = rows.filter((row) => !row.issues.length).length;
  return { passed, total: rows.length, percent: Number(((100 * passed) / rows.length).toFixed(2)) };
}
const total = tally(results);
const groups = [...new Set(results.map((r) => r.category))]
  .sort()
  .map((category) => ({ category, ...tally(results.filter((r) => r.category === category)) }));
const run = values.holdout === undefined ? 'Rolling seed ' + seed : 'External holdout';
if (values.json) console.log(JSON.stringify({ run, now, total, groups, results }, null, 2));
else {
  console.log(run + ' | ' + now);
  for (const row of [...groups, { category: 'Total', ...total }])
    console.log(row.category + '  ' + row.passed + '/' + row.total + '  ' + row.percent + '%');
  for (const row of results)
    if (row.issues.length)
      console.log(row.id + ' ' + row.question + '\n  ' + row.issues.join('\n  '));
}
if (total.passed !== total.total) process.exitCode = 1;
