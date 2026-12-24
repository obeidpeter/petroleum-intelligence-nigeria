// The yearly averages, with what else is official about them and how to cite them.
import { shownHere, siteName } from '../../../shared/citation.ts';
import { nameInText, upperFirst } from '../../../shared/words.ts';
import type { ShownMeasure } from '../../../shared/shown.ts';
import { citeAll, sourcesFor, type ChartSource } from '../../components/chart/citing.ts';
import { showMeasures, toChartMeasures } from '../../components/chart/figures.ts';
import { Citation } from '../../components/citation/citation.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import { JumpLink, SiteLink } from '../../components/link/site-link.tsx';
import { Section } from '../../components/section/section.tsx';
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

/** A publisher can give a year another figure than its months do. Then both are official. */
function OtherAverages({ measures, from, to, others, notes }: Props) {
  const years = yearsBetween(from, to);
  const items = measures.flatMap(({ id, name }) => {
    const other = Object.hasOwn(others, id) ? others[id] : undefined;
    const own = other?.years.filter(({ year }) => years.includes(year)) ?? [];
    if (other && own.length)
      return own.map(({ year, figure }) => (
        <li key={`${id} ${year}`}>
          <b>
            {name}, {year}.
          </b>{' '}
          After reconciliation, the {other.report} gives {figure}.{' '}
          <SiteLink to={`catalogue/${other.table.id}`}>Both sets, month by month</SiteLink>
        </li>
      ));
    if (!notes.some(({ measure }) => measure === name)) return [];
    return [
      <li key={id}>
        <b>{name}.</b> The average is that of the months as they are shown. Where a later document
        gives other figures, <JumpLink to="notes">the notes on the months</JumpLink> say so.
      </li>,
    ];
  });
  return (
    items.length > 0 && (
      <ul class="explore-others note" role="list">
        {items}
      </ul>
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
