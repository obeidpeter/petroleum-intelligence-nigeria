// The yearly averages, with what else is official about them and how to cite them.
import { describeOpposed, opposedYears, yearsWithTwoFigures } from '../../../shared/averages.ts';
import { shownHere, siteName } from '../../../shared/citation.ts';
import { nameInText, upperFirst } from '../../../shared/words.ts';
import type { ShownMeasure } from '../../../shared/shown.ts';
import { citeAll, sourcesFor, type ChartSource } from '../../components/chart/citing.ts';
import { showMeasures, toChartMeasures } from '../../components/chart/figures.ts';
import { Citation } from '../../components/citation/citation.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import { JumpLink, SiteLink } from '../../components/link/site-link.tsx';
import { Section } from '../../components/section/section.tsx';
import { Sources } from '../../components/source/source.tsx';
import { YearlyTable } from '../../components/yearly/yearly.tsx';
import { AboutAverages } from './about.tsx';
import { yearsBetween, type AllOthers, type NotedMonth } from './view.ts';

interface Props {
  /** The names of the measures. */
  title: string;
  measures: readonly ShownMeasure[];
  from: string;
  to: string;
  today: string;
  sources: readonly ChartSource[];
  others: AllOthers;
  /** The notes on the months shown, which stand below this section. */
  notes: readonly NotedMonth[];
}

export const Averages = (props: Props) => {
  const { title, measures, from, to } = props;
  return (
    <Section id="years" title="Yearly averages" side={<AboutAverages measures={measures} />}>
      <YearlyTable
        measures={measures}
        from={from}
        to={to}
        caption={`Yearly averages: ${title}`}
        withRange
      />
      <OtherAverages {...props} />
      <Fold summary="Cite a yearly average">
        <Citation
          id="years-citation"
          text={citeYears(props)}
          copyLabel="Copy this citation"
          withAddress
        />
      </Fold>
    </Section>
  );
};

/**
 * An annual report can give a year another figure than its months do. Then both are official, and
 * the table has both. Below it stand the reports, and where the two do not even agree on the way
 * that the figures go.
 */
function OtherAverages({ measures, from, to, others, notes, sources }: Props) {
  const years = yearsBetween(from, to);
  const reports = new Set<string>();
  const items = measures.flatMap((measure) => {
    const { id, name } = measure;
    const both = yearsWithTwoFigures(measure).filter(({ year }) => years.includes(year));
    for (const { report } of both) for (const { source } of report.cites) reports.add(source);
    const other = Object.hasOwn(others, id) ? others[id] : undefined;
    if (both.length)
      return [
        <li key={id}>
          <b>{name}.</b>{' '}
          {opposedYears(measure)
            .filter((pair) => years.includes(pair.from) && years.includes(pair.to))
            .map((pair) => `${describeOpposed(pair)} `)}
          <SiteLink to={`catalogue/${id}`} place="whole-years">
            Both figures for each year
          </SiteLink>
          {other?.years.some((year) => years.includes(year)) && (
            <>
              {'. Month by month: '}
              <SiteLink to={`catalogue/${other.table.id}`}>{other.table.title}</SiteLink>
            </>
          )}
        </li>,
      ];
    if (!notes.some(({ measure: noted }) => noted === name)) return [];
    return [
      <li key={id}>
        <b>{name}.</b> The average is that of the months as they are shown. Where a later document
        gives other figures, <JumpLink to="notes">the notes on the months</JumpLink> say so.
      </li>,
    ];
  });
  const cited = sources.filter(({ id }) => reports.has(id));
  return (
    items.length > 0 && (
      <div class="explore-others note">
        {cited.length > 0 && (
          <p>
            Where a year has two figures, the second one is what the publisher gives for the whole
            year in a later report: <Sources sources={cited} />. The first one is the average of the
            months, which this site follows.
          </p>
        )}
        <ul role="list">{items}</ul>
      </div>
    )
  );
}

/** The documents of every month of these years, and who worked the averages out. */
function citeYears({ measures, from, to, today, sources }: Props): string {
  const years = yearsBetween(from, to);
  const [first = '', last = ''] = [years[0], years.at(-1)].map(String);
  const figures = showMeasures(toChartMeasures(measures), `${first}-01`, `${last}-12`, 'value');
  const names = upperFirst(measures.map(nameInText).join(', '));
  const span = first === last ? `average of ${first}` : `yearly averages, ${first} to ${last}`;
  return [
    ...citeAll(
      sourcesFor(figures, sources),
      `${names}, ${span}, calculated by ${siteName} from the published months`,
    ),
    shownHere(today),
  ].join(' ');
}
