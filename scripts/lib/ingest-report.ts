// The text that `npm run ingest` prints: what was read, what was checked and what would change.
import type { Entity } from '../../src/shared/types.ts';
import type { Check } from '../ingest/extractor.ts';
import {
  showFigure,
  type FigureChange,
  type IngestedFile,
  type IngestResult,
  type OlderFile,
  type TableChange,
} from './ingest.ts';

/** With more new months than this, a series is summed up in one line. */
const mostMonths = 14;

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;

export function describeIngest(result: IngestResult): string {
  const { title, files, checks, changes, vanished, tables, unchanged, problems, written } = result;
  const { older } = result;
  const sections: [heading: string, lines: string[]][] = [
    ['Files', [...files.map(describeFile), ...older.map(describeOlder)]],
    ['Checks', checks.flatMap(describeCheck)],
    [
      'Figures',
      [
        ...[...new Set(changes.map(({ series }) => series))].flatMap((series) =>
          describeSeries(
            series,
            changes.filter((change) => change.series === series),
          ),
        ),
        ...vanished.map(
          ({ series, period, value }) =>
            `${series} ${period}: ${showFigure(value)} is in data/ and no longer in the file. It stays; look into it.`,
        ),
        unchanged ? `${plural(unchanged, 'month')} already there` : '',
      ],
    ],
    ['Tables', tables.flatMap(describeTable)],
    ['Problems', problems.map((problem) => `- ${problem}`)],
  ];
  const end = written.length
    ? `Wrote ${plural(written.length, 'file')}:\n${written.map((path) => `  data/${path}`).join('\n')}`
    : problems.length
      ? `Nothing was written, because of ${plural(problems.length, 'problem')}.`
      : changes.length || tables.length
        ? 'Nothing was written. Compare the figures with the document, then add --write.'
        : 'Nothing changes.';
  return [
    title,
    ...sections.flatMap(([heading, lines]) => {
      const shown = lines.filter(Boolean);
      return shown.length ? [`${heading}\n${shown.map((line) => `  ${line}`).join('\n')}`] : [];
    }),
    end,
  ].join('\n\n');
}

function describeFile({ name, sha256, state, release }: IngestedFile): string {
  const start = `${name}  ${sha256.slice(0, 12)}`;
  if (!release) return `${start}  only compared with the other files`;
  const { from, to } = release.covers;
  return `${start}  ${state === 'new' ? 'new, becomes' : 'known as'} ${release.id} (${from} to ${to})`;
}

/** Says what an older file does not change, so that nobody thinks it was loaded. */
function describeOlder({ name, newer, figures, tables }: OlderFile): string {
  const kept = [
    figures.length ? `${plural(figures.length, 'figure')} (${sumUp(figures)})` : '',
    tables.length ? `the table ${tables.join(' and ')}` : '',
  ].filter(Boolean);
  return `${name} is older than ${newer.join(' and ')}, and does not replace what is from there: ${kept.join(', ')}`;
}

const sumUp = (names: string[]) =>
  names.length > 4 ? `${names.slice(0, 3).join(', ')} and others` : names.join(', ');

function describeCheck(item: Check): string[] {
  const { name, compared, difference, at, allowed, unit, ok, exceptions } = item;
  const where = at && difference ? ` in ${at}` : '';
  return [
    `${ok ? 'ok    ' : 'FAILED'}  ${name}: ${compared} compared, at most ${showFigure(difference)} ${unit} apart${where}, ${showFigure(allowed)} allowed`,
    ...exceptions.map((exception) => `        except ${exception}`),
  ];
}

const show = (row: Entity.Observation | undefined) =>
  row?.value === undefined ? '' : row.value === null ? 'no figure' : showFigure(row.value);

function describeSeries(series: string, changes: FigureChange[]): string[] {
  const isNew = ({ before, after }: FigureChange) =>
    (before?.value ?? null) === null && after.value !== null;
  const isRevised = ({ before, after }: FigureChange) =>
    typeof before?.value === 'number' && before.value !== after.value;
  /** Only the release is recorded, and readers see no difference. */
  const isLinked = ({ before, after }: FigureChange) =>
    before?.value === after.value &&
    before.status === after.status &&
    before.note === after.note &&
    before.revisionNote === after.revisionNote;

  const news = changes.filter(isNew);
  const isLong = news.length > mostMonths;
  const linked = changes.filter(isLinked);
  const lines = changes
    .filter((change) => !isLinked(change) && !(isLong && isNew(change) && !change.isJump))
    .map((change) => {
      const { period, before, after, step, isJump } = change;
      const figure = isRevised(change) ? `${show(before)} -> ${show(after)}` : show(after);
      const kind = isNew(change) ? 'new' : isRevised(change) ? 'revised' : '';
      const status =
        before && before.status !== after.status && !isNew(change)
          ? `${before.status} -> ${after.status}`
          : after.status;
      const move =
        step === undefined
          ? ''
          : `  ${step < 0 ? '' : '+'}${(step * 100).toFixed(1)}% on the figure before`;
      const texts = [
        isJump && !after.note ? 'needs a note, because the step is large' : '',
        after.note ? `Note: ${after.note}` : '',
        after.revisionNote ? `Revision: ${after.revisionNote}` : '',
      ].filter(Boolean);
      return [
        `  ${period}  ${kind.padEnd(7)}  ${figure} (${status.replaceAll('_', ' ')})${move}`,
        ...texts.map((text) => `           ${text}`),
      ].join('\n  ');
    });
  if (isLong)
    lines.unshift(
      `  ${plural(news.length, 'new month')}, ${news[0]?.period} to ${news.at(-1)?.period}, from ${show(news[0]?.after)} to ${show(news.at(-1)?.after)}`,
    );
  if (linked.length)
    lines.push(`  ${plural(linked.length, 'month')} unchanged, now with the release`);
  return [series, ...lines];
}

const describeTable = ({ table, snapshot, before, rows, size }: TableChange): string[] => [
  `${table}  ${snapshot}${before && before !== snapshot ? `, instead of ${before}` : ''}, ${plural(size, 'row')}`,
  ...rows.map((row) => `  ${row}`),
];
