import { CopyButton } from '../../components/button/button.tsx';
import { citeChart, type ChartSource } from '../../components/chart/citing.ts';
import type { ChartFigures } from '../../components/chart/figures.ts';
import { ChartFiles } from '../../components/chart/files.tsx';
import { Citation } from '../../components/citation/citation.tsx';
import { Downloads } from '../../components/downloads/downloads.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import type { Choice } from './choices.ts';

interface Props {
  figures: ChartFigures;
  /** The measures, and how they are shown when it is not as published. */
  title: string;
  sources: readonly ChartSource[];
  /** The day on which the page is read: YYYY-MM-DD. */
  today: string;
  zero: boolean;
  compared?: string | undefined;
  /** The chosen measures. */
  chosen: readonly Choice[];
  /** The size of the file of each series, by its id. */
  sizes: Readonly<Record<string, number>>;
  names: Readonly<Record<string, string>>;
}

/** What is shown as a file, as an image, as a link and as a citation, and the full files. */
export function TakeAway(props: Props) {
  const { figures, title, sources, today, zero, compared, chosen, sizes, names } = props;
  const series = [...new Set(chosen.flatMap(({ id, from }) => from ?? [id]))];
  const isWorkedOut = chosen.some(({ from }) => from);
  return (
    <div class="explore-take">
      <div class="explore-take-buttons">
        <ChartFiles
          figures={figures}
          title={title}
          openedOn={today}
          sources={sources}
          zero={zero}
          {...(compared ? { compared } : {})}
        />
        <CopyButton from="address" said="Link copied. It opens the same measures and months.">
          Copy the link
        </CopyButton>
      </div>
      <Fold summary="Cite these figures">
        <Citation
          id="explore-citation"
          text={citeChart(figures, sources, { title, openedOn: today }).join(' ')}
          withAddress
        />
      </Fold>
      <Fold summary="Full files, with every month on record">
        {isWorkedOut && (
          <p class="explore-files-note">
            What this site calculates has no file of its own. These are the published figures behind
            it.
          </p>
        )}
        <Downloads
          files={series.flatMap((id) =>
            (['csv', 'json'] as const).map((format) => ({
              name: names[id] ?? id,
              format: format.toUpperCase(),
              href: `/data/v1/series/${id}.${format}` as const,
              ...(format === 'csv' && sizes[id] !== undefined ? { bytes: sizes[id] } : {}),
            })),
          )}
        />
      </Fold>
    </div>
  );
}
