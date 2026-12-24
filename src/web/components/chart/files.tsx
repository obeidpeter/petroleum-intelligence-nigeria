import { useRef, useState } from 'preact/hooks';
import { toCsv } from '../../../shared/csv.ts';
import { download } from '../../lib/download.ts';
import { Button, ButtonRow } from '../button/button.tsx';
import { spanOf, type ChartFigures } from './figures.ts';
import { paintChart, type ImageOptions } from './image.ts';
import { toFileName, toRows } from './rows.ts';

/** Saves a canvas as a PNG file. */
export function saveImage(canvas: HTMLCanvasElement, name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((image) => {
      if (!image) return reject(new Error('The image could not be made'));
      download(`${name}.png`, image, 'image/png');
      resolve();
    }, 'image/png');
  });
}

interface FileButtonsProps {
  /** Saves the file and says what was saved: "CSV saved, with the status of every month." */
  onCsv: () => string;
  onImage: () => Promise<string>;
}

/** Two buttons, and a line that says what happened. */
export function FileButtons({ onCsv, onImage }: FileButtonsProps) {
  const [said, setSaid] = useState('');
  return (
    <div data-needs-script>
      <ButtonRow>
        <Button onClick={() => setSaid(onCsv())}>Download CSV</Button>
        <Button
          onClick={() => {
            onImage().then(setSaid, () => setSaid('This browser could not make the image.'));
          }}
        >
          Save the image
        </Button>
        <span class="chart-said" role="status">
          {said}
        </span>
      </ButtonRow>
    </div>
  );
}

interface Props extends ImageOptions {
  figures: ChartFigures;
}

/** Saves what the chart shows: the months as a table, and the picture with its notes and source. */
export function ChartFiles({ figures, ...options }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const { first, last } = spanOf(figures);
  const name = `${toFileName(options.title)}-${first}-to-${last}`;
  return (
    <div ref={root}>
      <FileButtons
        onCsv={() => {
          download(`${name}.csv`, toCsv(toRows(figures, options.sources)), 'text/csv');
          return 'CSV saved, with the status of every month.';
        }}
        onImage={async () => {
          await saveImage(paintChart(figures, options, root.current ?? document.body), name);
          return 'Image saved, with its source.';
        }}
      />
    </div>
  );
}
