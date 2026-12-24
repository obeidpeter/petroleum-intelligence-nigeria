import { Fragment, type ComponentChildren } from 'preact';
import { averageWords } from '../../../shared/averages.ts';
import { describeCoverage } from '../../../shared/coverage.ts';
import { describeFreshness, freshnessOf, longestAgo } from '../../../shared/freshness.ts';
import { formatList } from '../../../shared/format.ts';
import { periodRange } from '../../../shared/periods.ts';
import { hasFigure, type ShownMeasure } from '../../../shared/shown.ts';
import { explainPrinted, nameInText, upperFirst } from '../../../shared/words.ts';
import type { ChartSource } from '../../components/chart/citing.ts';
import { Facts } from '../../components/facts/facts.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import { LineKey } from '../../components/line-key/line-key.tsx';
import type { LineNumber } from '../../components/line-key/lines.ts';
import { SiteLink } from '../../components/link/site-link.tsx';
import { Sources } from '../../components/source/source.tsx';
import type { Choice } from './choices.ts';
import type { Range } from './view.ts';

interface Props {
  measures: readonly ShownMeasure[];
  lines: readonly LineNumber[];
  range: Range;
  today: string;
  sources: readonly ChartSource[];
  /** The entries of the glossary about these measures and their units. */
  terms: Choice['terms'];
}

/** For the margin: what each measure means, which months it has, and where it comes from. */
export const AboutMeasures = ({ measures, lines, range, today, sources, terms }: Props) => (
  <div class="explore-about">
    {measures.map((measure, index) => {
      const { id, name, description, method, months, formula } = measure;
      const shown = months.filter(
        (month) => hasFigure(month) && month.period >= range.from && month.period <= range.to,
      );
      // The documents of these months, and not of others. A year of a table is one of them.
      const used = shown.length ? shown.flatMap((month) => month.sources) : measure.sources;
      const behind = sources.filter(({ id: source }) => used.includes(source));
      const printed = explainPrinted(measure);
      return (
        <div key={id}>
          <h3>
            <LineKey line={lines[index] ?? 1} />
            <SiteLink to={`catalogue/${id}`} class="plain">
              {name}
            </SiteLink>
          </h3>
          <p>{description}</p>
          {printed && <p>{printed}</p>}
          <p>{describeCoverage(months, today, periodRange(range.from, range.to))}</p>
          <NewestMonth measure={measure} today={today} sources={sources} />
          <p>
            {formula ? 'Calculated by this site from ' : 'Source: '}
            <Sources sources={behind} />
          </p>
          {method && (
            <Fold summary="Method and limits">
              <p>{method}</p>
            </Fold>
          )}
        </div>
      );
    })}
    {terms.length > 0 && (
      <p>
        In the glossary:{' '}
        {terms.map(({ id, term }, index) => (
          <Fragment key={id}>
            {index > 0 && ', '}
            <SiteLink to={`glossary/${id}`}>{term}</SiteLink>
          </Fragment>
        ))}
      </p>
    )}
  </div>
);

/** The newest month on record and when the next one comes, whatever the months shown. */
function NewestMonth({
  measure,
  today,
  sources,
}: Pick<Props, 'today' | 'sources'> & { measure: ShownMeasure }) {
  const { months, cadence } = measure;
  const newest = months.filter(hasFigure).at(-1);
  // A month that was left out has come out all the same, so the next one is expected.
  const latest = months.filter(({ status }) => status !== 'not_yet_published').at(-1);
  if (!newest || !latest) return null;
  const freshness = freshnessOf(latest.period, cadence, today);
  const behind = sources.filter(({ id }) => newest.sources.includes(id));
  const readOn = longestAgo(behind.map((source) => source.readOn)) ?? today;
  return <p>{describeFreshness(newest.period, freshness, readOn)}</p>;
}

/** For the margin of the yearly averages. */
export function AboutAverages({ measures }: { measures: readonly ShownMeasure[] }) {
  const kinds = [...new Set(measures.map(({ averageKind }) => averageKind))];
  const methods = kinds.map((kind): ComponentChildren => {
    const own = measures.filter(({ averageKind }) => averageKind === kind);
    return (
      <p key={kind}>
        {kinds.length > 1 && `${upperFirst(formatList(own.map(nameInText)))}: `}
        {averageWords(kind)}.
      </p>
    );
  });
  return (
    <Facts
      facts={[
        {
          term: 'Method',
          value: (
            <>
              {methods}
              <SiteLink to="guide/methods-averages">How averages are worked out</SiteLink>
            </>
          ),
        },
        {
          term: 'Months and status',
          value:
            'Each figure names its own months. A year counts with all of its months on record, also those outside the range above.',
        },
        { term: 'Limits', value: 'A year with provisional months can still change.' },
      ]}
    />
  );
}
