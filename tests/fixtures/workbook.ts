// Writes small Excel workbooks, so that tests can copy the layout of a publisher with made-up
// figures.
import { crc32, deflateRawSync } from 'node:zlib';

/** A number or a text, or more about the cell. Null and undefined leave it empty. */
export type FixtureCell =
  | string
  | number
  | null
  | undefined
  | {
      /** Leave it out for a formula that was never calculated. */
      value?: string | number;
      /** "0%" or "mmm-yy", for example. */
      format?: string;
      /** Without the equals sign. The value is what the workbook calculated. */
      formula?: string;
      /** The value is an error such as "#DIV/0!". */
      error?: boolean;
    };

export interface FixtureSheet {
  name: string;
  hidden?: boolean;
  rows: readonly (readonly FixtureCell[])[];
  /** Such as "B1:F1". */
  merged?: readonly string[];
}

/** The number that stands for the first day of a month (YYYY-MM), shown as "Jan-25". */
export const monthCell = (period: string): FixtureCell => ({
  value: (Date.parse(`${period}-01T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000,
  format: 'mmm-yy',
});

export function makeWorkbook(sheets: readonly FixtureSheet[]): Buffer {
  const formats = ['General'];
  const texts: string[] = [];
  const indexIn = (list: string[], item: string) => {
    if (!list.includes(item)) list.push(item);
    return list.indexOf(item);
  };

  const cell = (content: FixtureCell, at: string): string => {
    if (content === null || content === undefined) return '';
    const { value, format, formula, error } =
      typeof content === 'object' ? content : { value: content };
    const style = format ? ` s="${indexIn(formats, format)}"` : '';
    const calculation = formula ? `<f>${escape(formula)}</f>` : '';
    if (value === undefined) return `<c r="${at}"${style}>${calculation}</c>`;
    if (error) return `<c r="${at}"${style} t="e">${calculation}<v>${value}</v></c>`;
    if (typeof value === 'number') return `<c r="${at}"${style}>${calculation}<v>${value}</v></c>`;
    if (formula) return `<c r="${at}"${style} t="str">${calculation}<v>${escape(value)}</v></c>`;
    return `<c r="${at}"${style} t="s"><v>${indexIn(texts, value)}</v></c>`;
  };
  const contents = sheets.map(({ rows, merged = [] }) => {
    const lines = rows.map(
      (row, index) =>
        `<row r="${index + 1}">${row.map((content, column) => cell(content, address(column, index))).join('')}</row>`,
    );
    const merges = merged.map((ref) => `<mergeCell ref="${ref}"/>`).join('');
    return `<worksheet ${main}><sheetData>${lines.join('')}</sheetData>${merges && `<mergeCells>${merges}</mergeCells>`}</worksheet>`;
  });

  const list = sheets.map(
    ({ name, hidden }, index) =>
      `<sheet name="${escape(name)}" sheetId="${index + 1}"${hidden ? ' state="hidden"' : ''} r:id="rId${index + 1}"/>`,
  );
  const links = sheets.map(
    (_, index) =>
      `<Relationship Id="rId${index + 1}" Type="worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
  );
  // Own formats have numbers from 164.
  const codes = formats.map(
    (code, i) => `<numFmt numFmtId="${164 + i}" formatCode="${escape(code)}"/>`,
  );
  const styles = formats.map((_, index) => `<xf numFmtId="${164 + index}"/>`);
  const files: Record<string, string> = {
    'xl/workbook.xml': `<workbook ${main} xmlns:r="relationships"><sheets>${list.join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships>${links.join('')}</Relationships>`,
    'xl/styles.xml': `<styleSheet ${main}><numFmts>${codes.join('')}</numFmts><cellXfs>${styles.join('')}</cellXfs></styleSheet>`,
    'xl/sharedStrings.xml': `<sst ${main}>${texts.map((text) => `<si><t xml:space="preserve">${escape(text)}</t></si>`).join('')}</sst>`,
  };
  contents.forEach((content, index) => (files[`xl/worksheets/sheet${index + 1}.xml`] = content));
  return makeZip(files);
}

const main = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const escape = (text: string) =>
  text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`).replace(/\n/g, '&#10;');
const address = (column: number, row: number): string => {
  const letter = String.fromCharCode(65 + (column % 26));
  return (
    (column >= 26 ? address(Math.floor(column / 26) - 1, row).replace(/\d+$/, '') : '') +
    letter +
    (row + 1)
  );
};

/** An archive with the files packed, except the first, which is stored as it is. */
export function makeZip(files: Record<string, string>): Buffer {
  const parts: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  Object.entries(files).forEach(([path, text], index) => {
    const content = Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>\n${text}`);
    const packed = index === 0 ? content : deflateRawSync(content);
    const name = Buffer.from(path);
    // The fields that the list at the end repeats: from the version to the length of the name.
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(index === 0 ? 0 : 8, 4);
    shared.writeUInt32LE(crc32(content), 10);
    shared.writeUInt32LE(packed.length, 14);
    shared.writeUInt32LE(content.length, 18);
    shared.writeUInt16LE(name.length, 22);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(at, 10);
    const local = Buffer.concat([Buffer.from('PK\x03\x04'), shared, name, packed]);
    list.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00'), shared, place, name]));
    parts.push(local);
    at += local.length;
  });
  const entries = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(list.length, 8);
  end.writeUInt16LE(list.length, 10);
  end.writeUInt32LE(entries.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, entries, end]);
}
