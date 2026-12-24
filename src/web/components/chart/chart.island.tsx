import { useMemo, useState } from 'preact/hooks';
import type { Query } from '../../../shared/links.ts';
import { LinkButton } from '../button/button.tsx';
import { Citation } from '../citation/citation.tsx';
import { Fold } from '../fold/fold.tsx';
import { ChartTable } from './chart-table.tsx';
import { Chart } from './chart.tsx';
import { citeChart, methodsOf, sourcesFor, type ChartSource } from './citing.ts';
import { showMeasures, type ChartMeasure, type ChartMode } from './figures.ts';
import { ChartFiles } from './files.tsx';
import { SourceNote } from './source-note.tsx';

export interface ChartIslandProps {
  /** Starts every id in it. */
  id: string;
  title: string;
  /** What the chart shows, in words. Empty when it shows nothing. */
  sentence: string;
  measures: readonly ChartMeasure[];
  from: string;
  to: string;
  mode: ChartMode;
  panels?: boolean;
  /** A month that the one that is read is compared with. */
  compared?: string;
  /** The ones behind the measures. */
  sources: readonly ChartSource[];
  /** The day on which the reader opened the page, for the citation: YYYY-MM-DD. */
  openedOn: string;
  /** The parameters of the same chart in the explorer. */
  explore?: Query;
}

/** A chart with its sentence, sources, table, files and citation. chartProps() makes the props. */
export default function ChartIsland({
  id,
  title,
  sentence,
  measures,
  from,
  to,
  mode,
  panels = false,
  compared,
  sources,
  openedOn,
  explore,
}: ChartIslandProps) {
  const [zero, setZero] = useState(false);
  const figures = useMemo(() => showMeasures(measures, from, to, mode), [measures, from, to, mode]);
  const behind = sourcesFor(figures, sources);
  const against = compared ? { compared } : {};
  return (
    <div class="chart-view">
      {sentence && <p class="prose">{sentence}</p>}
      <Chart
        figures={figures}
        label={title}
        zero={zero}
        onZero={setZero}
        panels={panels}
        {...against}
      >
        {explore && (
          <LinkButton to="explore" query={explore}>
            Open in the explorer
          </LinkButton>
        )}
      </Chart>
      <SourceNote sources={behind} methods={methodsOf(figures)} />
      {behind.length > 0 && (
        <Fold summary="Table, files and citation">
          <div class="chart-fold">
            <ChartFiles
              figures={figures}
              title={title}
              openedOn={openedOn}
              sources={sources}
              zero={zero}
              panels={panels}
              {...against}
            />
            <Citation
              id={`${id}-citation`}
              text={citeChart(figures, sources, { title, openedOn }).join(' ')}
              withAddress
            />
            <ChartTable figures={figures} title={title} />
          </div>
        </Fold>
      )}
    </div>
  );
}
