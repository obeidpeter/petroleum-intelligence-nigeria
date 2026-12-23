// Reads the text of a PDF with its position, size and font, and puts it back into rows and columns.
import { getDocument, Util, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { isWholePdf } from './input-files.ts';

export interface PdfText {
  text: string;
  /** Where the text starts and how wide it is, in points from the left of the page. */
  x: number;
  width: number;
  /** The line the text stands on, in points from the top of the page. */
  y: number;
  /** The height of the letters in points. */
  size: number;
  /** Degrees against the clock. Text of a table has 0. A watermark often has 45. */
  angle: number;
  /** The font as the file names it, such as "BCDEEE+CenturyGothic-Bold". */
  font: string;
}

export interface PdfPage {
  /** The first page is 1. */
  number: number;
  width: number;
  height: number;
  /** In the order of the file, which need not be the order on the page. */
  texts: PdfText[];
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Reads every page. A page that is a picture has no texts. */
export async function readPdf(bytes: Uint8Array): Promise<PdfPage[]> {
  const file = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (!file.subarray(0, 1024).includes('%PDF-')) throw new Error('is not a PDF');
  // The reader repairs a file that is cut off, and leaves out the text that is gone.
  if (!isWholePdf(file)) throw new Error('is cut off; download it again');
  // The reader keeps what it is given, so it gets a copy.
  const task = getDocument({
    data: new Uint8Array(bytes),
    verbosity: VerbosityLevel.ERRORS,
    disableFontFace: true,
    fontExtraProperties: true,
    useSystemFonts: false,
  });
  try {
    const document = await task.promise;
    const pages: PdfPage[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      const page = await document.getPage(number);
      const view = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      // The names of the fonts are known only after this.
      await page.getOperatorList();
      const texts = items.flatMap((item): PdfText[] => {
        if (!('str' in item) || !item.str.trim()) return [];
        const [a, b, c, d, x, y] = Util.transform(view.transform, item.transform) as number[];
        const font = page.commonObjs.get(item.fontName) as { name?: string } | undefined;
        return [
          {
            text: item.str.trim(),
            x: round(x as number),
            width: round(item.width),
            y: round(y as number),
            size: round(Math.hypot(c as number, d as number)),
            // The page is measured from the top here, so the sign is turned round.
            angle: Math.round((-Math.atan2(b as number, a as number) * 180) / Math.PI) || 0,
            font: font?.name ?? '',
          },
        ];
      });
      pages.push({ number, width: round(view.width), height: round(view.height), texts });
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

// ---------- Rows and columns ----------
// Leave out watermarks, titles and remarks before using these. filter() by size, angle, font or y.

/**
 * The texts of each line, from the top, and from the left within a line. Texts belong to one line
 * when they stand less than half a letter apart.
 */
export function rowsOf(texts: readonly PdfText[]): PdfText[][] {
  const rows: PdfText[][] = [];
  for (const text of texts.toSorted((a, b) => a.y - b.y)) {
    const row = rows.at(-1);
    const first = row?.[0];
    if (row && first && text.y - first.y < Math.min(first.size, text.size) / 2) row.push(text);
    else rows.push([text]);
  }
  for (const row of rows) row.sort((a, b) => a.x - b.x);
  return rows;
}

export interface Span {
  from: number;
  to: number;
}

/** Where the columns are: the stretches between the strips of the page that no text touches. */
export function columnsOf(texts: readonly PdfText[], smallestGap = 1): Span[] {
  const spans: Span[] = [];
  for (const { x, width } of texts.toSorted((a, b) => a.x - b.x)) {
    const last = spans.at(-1);
    if (last && x - last.to < smallestGap) last.to = Math.max(last.to, x + width);
    else spans.push({ from: x, to: x + width });
  }
  return spans;
}

/**
 * The table as text, row by row, with one cell for each column. A cell without text is empty. A
 * text goes to the column it shares the most width with, and one outside all columns is an error.
 */
export function toGrid(texts: readonly PdfText[], columns: Span[] = columnsOf(texts)): string[][] {
  return rowsOf(texts).map((row) => {
    const cells = columns.map((): string[] => []);
    for (const { text, x, width, y } of row) {
      const shared = columns.map(({ from, to }) => Math.min(to, x + width) - Math.max(from, x));
      const most = Math.max(...shared);
      if (most < 0) throw new Error(`"${text}" at ${x}, ${y} is outside the columns of the table`);
      cells[shared.indexOf(most)]?.push(text);
    }
    return cells.map((cell) => cell.join(' '));
  });
}
