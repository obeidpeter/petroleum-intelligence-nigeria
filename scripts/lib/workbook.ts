// Reads the values in an Excel workbook (.xlsx): enough to load a table of figures from it.
import { openZip } from './zip.ts';
import { childOf, childrenOf, parseXml, type XmlElement } from './xml.ts';

export interface Cell {
  /** "B7" */
  at: string;
  value: string | number | boolean;
  /** Set when the cell holds an error. The value is its text, such as "#DIV/0!". */
  error?: true;
  /** The number format, such as "General", "#,##0.00", "0%" or "mmm-yy". */
  format: string;
  /** The format shows a percentage, so 0.9 means 90%. */
  percentage?: true;
  /** The day (YYYY-MM-DD) that a number with a date format stands for. */
  date?: string;
  /** The workbook calculated the value. */
  calculated?: true;
}

export interface Sheet {
  name: string;
  /** Not shown in Excel. Read such a sheet only when that is meant. */
  hidden: boolean;
  /** rows[0][0] is the cell A1. A cell without a value is undefined. */
  rows: (Cell | undefined)[][];
  /** Merged cells, such as "B4:F4". Only the first cell holds the value. */
  merged: string[];
}

/** Figures further out than this are a mistake in the file, not a table. */
const [mostRows, mostColumns] = [100_000, 2000];

/**
 * Reads every sheet, hidden ones too, in the order of the tabs. A formula without a result is an
 * error, because the cell would look empty.
 */
export function readWorkbook(bytes: Buffer): Sheet[] {
  if (bytes.readUInt32BE(0) === 0xd0cf11e0)
    throw new Error('is an old Excel file (.xls) or has a password; save it as .xlsx without one');
  const unpack = openZip(bytes);
  const read = (path: string) => {
    const content = unpack(path);
    return content && parseXml(content.toString('utf8'));
  };

  const workbook = read('xl/workbook.xml');
  if (!workbook) throw new Error('is not an Excel workbook: it holds no xl/workbook.xml');
  const targets = new Map(
    childrenOf(read('xl/_rels/workbook.xml.rels'), 'Relationship').map((item) => [
      item.attributes.get('Id'),
      item.attributes.get('Target') ?? '',
    ]),
  );
  const strings = childrenOf(read('xl/sharedStrings.xml'), 'si').map(textOf);
  const formats = readFormats(read('xl/styles.xml'));
  const starts1904 = /^(1|true)$/.test(
    childOf(workbook, 'workbookPr')?.attributes.get('date1904') ?? '',
  );

  return childrenOf(childOf(workbook, 'sheets'), 'sheet').map(({ attributes }) => {
    const name = attributes.get('name') ?? '';
    const target = targets.get(attributes.get('id')) ?? '';
    const sheet = read(target.startsWith('/') ? target.slice(1) : `xl/${target}`);
    if (!sheet) throw new Error(`holds no content for the sheet "${name}"`);
    const rows: Sheet['rows'] = [];
    childrenOf(childOf(sheet, 'sheetData'), 'row').forEach((row) => {
      const rowNumber = Number(row.attributes.get('r') ?? rows.length + 1);
      let column = 0;
      for (const element of childrenOf(row, 'c')) {
        const at = element.attributes.get('r');
        column = at ? columnNumber(at) : column + 1;
        if (isUncalculated(element))
          throw new Error(
            `holds a formula that was never calculated, in ${columnName(column)}${rowNumber} of the sheet "${name}"; open it in Excel or LibreOffice, save a copy, and use the copy for comparison only`,
          );
        const cell = readCell(element, strings, formats, starts1904);
        if (!cell) continue;
        if (rowNumber > mostRows || column > mostColumns)
          throw new Error(`has a value far outside the table, in ${at} of the sheet "${name}"`);
        while (rows.length < rowNumber) rows.push([]);
        const cells = rows[rowNumber - 1] as (Cell | undefined)[];
        while (cells.length < column) cells.push(undefined);
        cells[column - 1] = { at: columnName(column) + rowNumber, ...cell };
      }
    });
    return {
      name,
      hidden: /hidden/i.test(attributes.get('state') ?? ''),
      rows,
      merged: childrenOf(childOf(sheet, 'mergeCells'), 'mergeCell').map(
        (item) => item.attributes.get('ref') ?? '',
      ),
    };
  });
}

/** A program other than Excel wrote the formula. A result that is an empty text is a result. */
const isUncalculated = (element: XmlElement) => {
  const result = childOf(element, 'v')?.text;
  const isText = element.attributes.get('t') === 'str';
  return childOf(element, 'f') !== undefined && (isText ? result === undefined : !result);
};

function readCell(
  element: XmlElement,
  strings: string[],
  formats: string[],
  starts1904: boolean,
): Omit<Cell, 'at'> | undefined {
  const format = formats[Number(element.attributes.get('s') ?? 0)] ?? 'General';
  const calculated = childOf(element, 'f') ? ({ calculated: true } as const) : {};
  const raw = childOf(element, 'v')?.text;
  const type = element.attributes.get('t') ?? 'n';
  /** A cell with nothing but spaces looks empty, and counts as empty. */
  const text = (value: string) => (value.trim() ? { value, format, ...calculated } : undefined);
  if (type === 'inlineStr') return text(textOf(childOf(element, 'is')));
  if (raw === undefined || raw === '') return undefined;
  switch (type) {
    case 's': {
      const value = strings[Number(raw)];
      if (value === undefined) throw new Error(`names a text that it does not hold (${raw})`);
      return text(value);
    }
    case 'str':
      return text(unescape(raw));
    case 'b':
      return { value: raw === '1', format, ...calculated };
    case 'e':
      return { value: raw, error: true, format, ...calculated };
    case 'd':
      return { value: raw, date: raw.slice(0, 10), format, ...calculated };
    case 'n': {
      const value = Number(raw);
      if (!Number.isFinite(value)) throw new Error(`holds "${raw}" where a number belongs`);
      return {
        value,
        format,
        ...(isPercentage(format) ? { percentage: true } : {}),
        ...(isDate(format) ? { date: toDate(value, starts1904) } : {}),
        ...calculated,
      };
    }
    default:
      throw new Error(`holds a cell of an unknown type (${type})`);
  }
}

/** The text of a string that may consist of parts with their own look. */
const textOf = (element: XmlElement | undefined): string =>
  unescape(
    [childOf(element, 't'), ...childrenOf(element, 'r').map((part) => childOf(part, 't'))]
      .map((part) => part?.text ?? '')
      .join(''),
  );

/** Excel writes a control character as _x000D_. */
const unescape = (text: string) =>
  text.replace(/_x([0-9A-F]{4})_/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));

/** "A" is 1 and "AA" is 27. Takes a whole address such as "AA12". */
const columnNumber = (address: string) =>
  [...address.replace(/\d+$/, '')].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0);

function columnName(number: number): string {
  const letter = String.fromCharCode(65 + ((number - 1) % 26));
  return number > 26 ? columnName(Math.floor((number - 1) / 26)) + letter : letter;
}

// ---------- Number formats ----------

/** The formats that a workbook names by number only. Others are listed in the file. */
const builtIn: Record<number, string> = {
  0: 'General',
  1: '0',
  2: '0.00',
  3: '#,##0',
  4: '#,##0.00',
  9: '0%',
  10: '0.00%',
  11: '0.00E+00',
  14: 'mm-dd-yy',
  15: 'd-mmm-yy',
  16: 'd-mmm',
  17: 'mmm-yy',
  18: 'h:mm AM/PM',
  19: 'h:mm:ss AM/PM',
  20: 'h:mm',
  21: 'h:mm:ss',
  22: 'm/d/yy h:mm',
  37: '#,##0;(#,##0)',
  38: '#,##0;[Red](#,##0)',
  39: '#,##0.00;(#,##0.00)',
  40: '#,##0.00;[Red](#,##0.00)',
  49: '@',
};

/** The format code of each cell style, in the order in which cells name them. */
function readFormats(styles: XmlElement | undefined): string[] {
  const own = new Map(
    childrenOf(childOf(styles, 'numFmts'), 'numFmt').map(({ attributes }) => [
      Number(attributes.get('numFmtId')),
      attributes.get('formatCode') ?? '',
    ]),
  );
  return childrenOf(childOf(styles, 'cellXfs'), 'xf').map(({ attributes }) => {
    const number = Number(attributes.get('numFmtId') ?? 0);
    return own.get(number) ?? builtIn[number] ?? `format ${number}`;
  });
}

/** The code without quoted text, colours, currencies and escaped characters. */
const bare = (format: string) => format.replace(/"[^"]*"|\[[^\]]*\]|[\\_*]./g, '');
const isPercentage = (format: string) => bare(format).includes('%');
const isDate = (format: string) => format !== 'General' && /[ymd]/i.test(bare(format));

const day = 24 * 60 * 60 * 1000;

/** Excel counts days from the end of 1899, or from 1904, and believes 1900 had a 29 February. */
function toDate(serial: number, starts1904: boolean): string {
  const start = starts1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, serial < 60 ? 31 : 30);
  return new Date(start + Math.floor(serial) * day).toISOString().slice(0, 10);
}
