import { readFile, writeFile, rename } from 'node:fs/promises';
import { comparePeriods, isPeriod } from '../src/shared/periods.ts';
import type { Dataset, Observation, Source } from '../src/shared/types.ts';

interface Update {
  checkedOn: string;
  observations: (Observation & { metric: string; source: string })[];
}

const updatePath = process.argv[2];
if (!updatePath) throw Error('Usage: node scripts/import-series.ts reviewed-observations.json');
const base = new URL('../data/series.json', import.meta.url);
const sourcesPath = new URL('../data/sources.json', import.meta.url);
const load = async <T>(path: string | URL) => JSON.parse(await readFile(path, 'utf8')) as T;
const [data, sources, update] = await Promise.all([
  load<Dataset>(base),
  load<Record<string, Source>>(sourcesPath),
  load<Update>(updatePath),
]);
const date = new Date(update.checkedOn);
const validDate =
  typeof update.checkedOn === 'string' &&
  Number.isFinite(date.valueOf()) &&
  date.toISOString().slice(0, 10) === update.checkedOn;
if (
  !validDate ||
  update.checkedOn < data.checkedOn ||
  !Array.isArray(update.observations) ||
  !update.observations.length
) {
  throw Error('Provide a fresh checkedOn date and observations.');
}
const unique = new Set();
const changes = [];
for (const record of update.observations) {
  const { metric: id, period, value, status, source } = record;
  const metric = Object.hasOwn(data.metrics, id) ? data.metrics[id] : null;
  if (!metric || !isPeriod(period) || !Object.hasOwn(sources, source) || unique.has(id + period))
    throw Error('Invalid series, period, source or duplicate record.');
  if (
    !['reported', 'provisional', 'revised', 'missing'].includes(status) ||
    (status === 'missing' ? value !== null : !Number.isFinite(value) || Number(value) < 0)
  )
    throw Error('Invalid value or status for ' + id + ' ' + period + '.');
  unique.add(id + period);
  const old = metric.rows.find((row) => row.period === period);
  const changed = old && old.value !== null && old.value !== value;
  if (changed && (typeof record.revisionNote !== 'string' || !record.revisionNote.trim()))
    throw Error('Record the reason for replacing ' + id + ' ' + period + '.');
  const next: Observation = { period, value, status, source };
  if (changed) {
    next.revisionNote = record.revisionNote as string;
    changes.push({ id, period, previous: old.value, current: value, reason: record.revisionNote });
  } else if (old?.revisionNote) next.revisionNote = old.revisionNote;
  metric.rows = [...metric.rows.filter((row) => row.period !== period), next].sort(
    (first, second) => comparePeriods(first.period, second.period),
  );
}
for (const [part, whole] of [
  ['crude', 'combined'],
  ['domestic', 'gas'],
] as const) {
  const totals = new Map(data.metrics[whole]?.rows.map((row) => [row.period, row.value]));
  for (const row of data.metrics[part]?.rows ?? []) {
    const total = totals.get(row.period);
    if (row.value !== null && total != null && row.value > total)
      throw Error(part + ' exceeds ' + whole + ' in ' + row.period + '.');
  }
}
data.checkedOn = update.checkedOn;
const temporary = new URL('../data/.series-import-tmp.json', import.meta.url);
await writeFile(temporary, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
await rename(temporary, base);
console.log(JSON.stringify({ imported: update.observations.length, changes }, null, 2));
