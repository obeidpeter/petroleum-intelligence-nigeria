// Writes small PDF files, so that tests can copy the layout of a publisher with made-up figures.

export interface PrintedText {
  text: string;
  /** Points from the left of the page. */
  x: number;
  /** Points from the top of the page to the line the text stands on. */
  y: number;
  size?: number;
  /** Degrees against the clock, for a watermark. */
  angle?: number;
  font?: Font;
}

const fonts = ['Helvetica', 'Helvetica-Bold', 'Courier'] as const;
type Font = (typeof fonts)[number];

/** Places the cells of a table: one line for each row, and each column at its own x. */
export function printTable(
  rows: readonly (readonly string[])[],
  layout: { x: readonly number[]; y: number; lineHeight?: number } & Pick<
    PrintedText,
    'size' | 'font'
  >,
): PrintedText[] {
  const { x, y, lineHeight = 14, ...look } = layout;
  return rows.flatMap((cells, row) =>
    cells.flatMap((text, column) => {
      const left = x[column];
      if (left === undefined) throw new Error(`Column ${column} has no place for "${text}"`);
      return text ? [{ text, x: left, y: y + row * lineHeight, ...look }] : [];
    }),
  );
}

/** One list of texts for each page. A page without texts looks like a scanned page. */
export function makePdf(
  pages: readonly (readonly PrintedText[])[],
  { width = 842, height = 595 } = {},
): Buffer {
  const objects: string[] = [];
  const add = (content: string) => objects.push(content);
  // Objects 1 and 2 are the catalogue and the list of pages. The fonts follow, then the pages.
  const firstPage = 3 + fonts.length;
  const kids = pages.map((_, index) => `${firstPage + index * 2} 0 R`).join(' ');
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  for (const font of fonts)
    add(`<< /Type /Font /Subtype /Type1 /BaseFont /${font} /Encoding /WinAnsiEncoding >>`);
  const fontNames = fonts.map((_, index) => `/F${index} ${3 + index} 0 R`).join(' ');
  pages.forEach((texts, index) => {
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] ` +
        `/Resources << /Font << ${fontNames} >> >> /Contents ${firstPage + index * 2 + 1} 0 R >>`,
    );
    const content = texts.map((text) => show(text, height)).join('\n');
    add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });

  let file = '%PDF-1.4\n';
  const starts = objects.map((content, index) => {
    const start = file.length;
    file += `${index + 1} 0 obj\n${content}\nendobj\n`;
    return `${String(start).padStart(10, '0')} 00000 n \n`;
  });
  const table = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.join('')}`;
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return Buffer.from(file, 'latin1');
}

function show(
  { text, x, y, size = 9, angle = 0, font = 'Helvetica' }: PrintedText,
  height: number,
) {
  if (/[^\x20-\x7e\xa1-\xff]/.test(text)) throw new Error(`"${text}" has a letter outside Latin-1`);
  const turn = (angle * Math.PI) / 180;
  const matrix = [Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), x, height - y];
  const escaped = text.replace(/[\\()]/g, '\\$&');
  const place = matrix.map((value) => value.toFixed(4)).join(' ');
  return `BT /F${fonts.indexOf(font)} ${size} Tf ${place} Tm (${escaped}) Tj ET`;
}
