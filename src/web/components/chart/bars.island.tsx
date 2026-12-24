import { useRef } from 'preact/hooks';
import { shownHere } from '../../../shared/citation.ts';
import { toCsv } from '../../../shared/csv.ts';
import { download } from '../../lib/download.ts';
import { Citation } from '../citation/citation.tsx';
import { Fold } from '../fold/fold.tsx';
import { toBarRows, type BarsData } from './bars.ts';
import { Bars } from './bars.tsx';
import { citeAll, type ChartSource } from './citing.ts';
import { FileButtons, saveImage } from './files.tsx';
import { paintBars } from './image.ts';
import { toFileName } from './rows.ts';
import { SourceNote } from './source-note.tsx';

export interface BarsIslandProps {
  /** Starts every id in it. */
  id: string;
  data: BarsData;
  sources: readonly ChartSource[];
  /** The day on which the reader opened the page, for the citation: YYYY-MM-DD. */
  openedOn: string;
}

/** Bars with their sources, files and citation. partsProps() or barsProps() make the props. */
export default function BarsIsland({ id, data, sources, openedOn }: BarsIslandProps) {
  const root = useRef<HTMLDivElement>(null);
  const name = toFileName(data.title);
  const citations = [...citeAll(sources, data.title), shownHere(openedOn)];
  return (
    <div class="chart-view" ref={root}>
      <Bars data={data} />
      <SourceNote sources={sources} />
      <Fold summary="Files and citation">
        <div class="chart-fold">
          <FileButtons
            onCsv={() => {
              download(`${name}.csv`, toCsv(toBarRows(data, sources)), 'text/csv');
              return 'CSV saved, with the status of every figure.';
            }}
            onImage={async () => {
              await saveImage(paintBars(data, citations, root.current ?? document.body), name);
              return 'Image saved, with its source.';
            }}
          />
          <Citation id={`${id}-citation`} text={citations.join(' ')} withAddress />
        </div>
      </Fold>
    </div>
  );
}
