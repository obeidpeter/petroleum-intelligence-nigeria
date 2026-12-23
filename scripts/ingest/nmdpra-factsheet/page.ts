// The texts of a page of the fact sheet, cleaned, and what every part of the extractor asks of them.
import { daysInMonth, formatPeriod, toPeriod } from '../../../src/shared/periods.ts';
import { rowsOf, type PdfPage, type PdfText } from '../../lib/pdf.ts';
import { expectLayout, readMonth } from '../extractor.ts';

export const centreOf = ({ x, width }: PdfText): number => x + width / 2;

export const isFigure = ({ text }: PdfText): boolean => /^\d+(\.\d+)?$/.test(text);

/**
 * The printed change against the month before, in percent: "▼" and "4%" give -4. "<1%" stands for
 * less than one, so half a percent is the closest.
 */
export function readChange(arrow: string, printed: string, where: string): number {
  const [, less, size] = /^(<?)(\d+)%$/.exec(printed) ?? [];
  expectLayout(size !== undefined, `${where}: "${printed}" is not a change in percent`);
  return (less ? 0.5 : Number(size)) * (arrow === '▼' ? -1 : 1);
}

/** One line for each row, with the texts of a row joined. */
export const linesOf = (texts: readonly PdfText[]): string[] =>
  rowsOf(texts).map((row) => row.map(({ text }) => text).join(' '));

/**
 * The upright texts of a page. Some issues print a label twice at the same place, and some keep the
 * letters "fi" of a word as a text of their own.
 */
export function cleanTexts({ texts }: PdfPage): PdfText[] {
  const seen = new Set<string>();
  const upright = texts.filter(({ angle, x, y, text }) => {
    const key = `${x} ${y} ${text}`;
    const isNew = angle === 0 && !seen.has(key);
    seen.add(key);
    return isNew;
  });
  return rowsOf(upright).flatMap((row) =>
    row.reduce<PdfText[]>((joined, text) => {
      const last = joined.at(-1);
      const gap = last && text.x - (last.x + last.width);
      if (last && gap !== undefined && Math.abs(gap) < 0.6 && last.y === text.y)
        joined[joined.length - 1] = {
          ...last,
          text: last.text + text.text,
          width: text.x + text.width - last.x,
        };
      else joined.push(text);
      return joined;
    }, []),
  );
}

/** The month of the issue, which stands at the top of every page between the two covers. */
export function readIssueMonth(pages: readonly PdfText[][]): string {
  const [cover, ...others] = pages.slice(0, -1);
  expectLayout(cover && others.length, 'the fact sheet should have several pages');
  const months = others.map((texts, index) => {
    const where = `page ${index + 2}`;
    const line = linesOf(texts.filter(({ y }) => y < 60)).find((text) =>
      text.startsWith('Midstream and Downstream Statistics:'),
    );
    expectLayout(
      line !== undefined,
      `${where} does not start with "Midstream and Downstream Statistics:", as every page since September 2026 does`,
    );
    const [, name = '', year = ''] = /: ([A-Z][a-z]+) (20\d\d)$/.exec(line) ?? [];
    const month = readMonth(name);
    expectLayout(month, `${where}: "${line}" does not end with a month`);
    return toPeriod(Number(year), month);
  });
  const [month = ''] = months;
  const other = months.find((item) => item !== month);
  expectLayout(
    other === undefined,
    `page 2 is of ${formatPeriod(month)} and another page of ${formatPeriod(other ?? month)}`,
  );
  // The first page names the days that the issue covers.
  const days = /for 1.(\d\d) ([A-Z][a-z]+ 20\d\d)\.$/m.exec(linesOf(cover).join('\n'));
  const last = daysInMonth(month);
  expectLayout(
    days?.[1] === String(last) && days[2] === formatPeriod(month),
    `the first page should say that the issue is for 1–${last} ${formatPeriod(month)}`,
  );
  return month;
}

/** The one text on all pages that matches, with the page it is on. */
export function findText(
  pages: readonly PdfText[][],
  pattern: RegExp,
  name: string,
): { texts: PdfText[]; title: PdfText } {
  const found = pages.flatMap((texts) =>
    texts.filter(({ text }) => pattern.test(text)).map((title) => ({ texts, title })),
  );
  const [first, ...others] = found;
  expectLayout(first, `there is no ${name}`);
  expectLayout(!others.length, `there is more than one ${name}`);
  return first;
}
