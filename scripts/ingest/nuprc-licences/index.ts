// NUPRC concession situation report: the register of licences and leases on one day. The terms allow
// counts only, so the holders are not read, and nothing about a single licence is returned.
import {
  compare,
  expectHeadings,
  expectLayout,
  readEach,
  readMonth,
  type ExtractedDocument,
  type ExtractedTable,
  type Extractor,
  type InputFile,
} from '../extractor.ts';
import { columnsOf, readPdf, toGrid, type PdfPage, type PdfText } from '../../lib/pdf.ts';
import { formatDate } from '../../../src/shared/format.ts';

// ---------- What the register holds ----------

const types = ['PEL', 'PPL', 'PML', 'OPL', 'OML'] as const;
type Type = (typeof types)[number];

/** Each type has a table of its own under this title. */
const titles: Record<string, Type> = {
  'PETROLEUM EXPLORATION LICENCE (PEL)': 'PEL',
  'PETROLEUM PROSPECTING LICENCES (PPLs) WITH SUBSISTING TENURES': 'PPL',
  'PETROLEUM MINING LEASES (PMLs) WITH SUBSISTING TENURES': 'PML',
  'OIL PROSPECTING LICENCES (OPLs) WITH SUBSISTING TENURES': 'OPL',
  'OIL MINING LEASES (OMLs) WITH SUBSISTING TENURES': 'OML',
};

const shared = [
  'CONTRACT TYPE',
  'AREA (SQKM)',
  'EQUITY DISTRIBUTION (%)',
  'GEOLOGICAL LOCATION/ TERRAIN',
  'DATE OF GRANT',
  'DATE OF EXPIRATION',
];
const petroleum = [
  ...['S/N', 'NAME OF COMPANY', 'CONCESSION NO.', ...shared],
  ...['FIELD DERIVED FROM', 'BLOCK EXCISED FROM', 'OPERATOR / SPV'],
];
const oil = ['S/N', 'NAME OF COMPANY', 'CONCESSION NO.', ...shared, 'OPERATOR'];
const headings: Record<Type, string[]> = {
  PEL: [
    ...['S/N', 'NAME OF COMPANY', 'CONCESSION NO.', 'DATA TYPE', '2D (KM)', 'AREA 3D (SQKM)'],
    ...['EQUITY DISTRIBUTION (%)', 'GEOLOGICAL LOCATION/ TERRAIN', 'DATE OF GRANT'],
    ...['DATE OF EXPIRATION', '2D (KM)', 'DATA ACQUIRED 3D (SQKM)'],
  ],
  PPL: petroleum,
  PML: petroleum,
  OPL: oil,
  OML: oil,
};

/** As printed in brackets after the basin. */
const terrains = ['Onshore', 'Continental Shelf', 'Deep Offshore'] as const;
const contracts = { SR: 'Sole risk', JVC: 'Joint venture', PSC: 'Production sharing' } as const;

interface Entry {
  type: Type;
  /** Undefined when the register gives none, or says "Offshore" and no more. */
  terrain: (typeof terrains)[number] | undefined;
  /** The table of exploration licences has no contract type. */
  contract: keyof typeof contracts | undefined;
  /** Undefined when "Conversion in progress" stands in place of the date. */
  expiry: string | undefined;
}

/**
 * Totals of an edition that were counted a second time in another way, and by eye where the two
 * ways differed. docs/refresh/nuprc-licences.md says how to add an edition.
 */
const counted: Record<string, Record<string, number>> = {
  '2026-11-01': {
    ...{ PEL: 5, PPL: 95, PML: 61, OPL: 14, OML: 94 },
    ...{ Onshore: 131, 'Continental Shelf': 91, 'Deep Offshore': 42, 'other terrain': 5 },
    ...{ SR: 143, JVC: 84, PSC: 37, 'no contract type': 5 },
    ...{ 'no date': 8, 'date passed': 9 },
  },
};

export default {
  title: 'NUPRC concession situation report, counts of licences and leases',

  async read(files) {
    const registers = await readEach(files, readRegister);
    return {
      documents: registers.map(({ document }) => document),
      checks: registers.flatMap(({ asOf, entries, numbers }) => {
        const totals = totalsOf(entries, asOf);
        const known = counted[asOf];
        return [
          compare(
            `${formatDate(asOf)}: the last serial number of each type is how many different licences it has`,
            types.map((type) => ({
              at: type,
              found: new Set(numbers.get(type)).size,
              expected: totals[type] ?? 0,
            })),
            0,
            { unit: 'licences' },
          ),
          // Nothing else shows that the end of a table is missing or that a cell was misread. So the
          // check of a new edition has nothing to compare and fails until someone counts it again.
          compare(
            known
              ? `${formatDate(asOf)}: the totals are the ones of the second count`
              : `${formatDate(asOf)}: this edition has no second count yet; docs/refresh/nuprc-licences.md says how to make one`,
            Object.entries(known ?? {}).map(([at, expected]) => ({
              at,
              found: totals[at] ?? 0,
              expected,
            })),
            0,
            { unit: 'licences' },
          ),
        ];
      }),
    };
  },
} satisfies Extractor;

// ---------- Reading ----------

async function readRegister(file: InputFile): Promise<{
  asOf: string;
  entries: Entry[];
  /** The licence numbers of each type, to see that none is listed twice. */
  numbers: Map<Type, string[]>;
  document: ExtractedDocument;
}> {
  const pages = (await readPdf(file.bytes)).map(withoutWatermark);
  const asOf = readDay(pages.flatMap(({ texts }) => texts));
  const entries: Entry[] = [];
  const numbers = new Map<Type, string[]>(types.map((type) => [type, []]));

  let type: Type | undefined;
  for (const page of pages) {
    const marks = findMarks(page);
    expectLayout(
      marks.some(({ top }) => top !== undefined),
      `page ${page.number} has no table`,
    );
    for (const [index, { title, top }] of marks.entries()) {
      if (title) {
        type = title;
        expectLayout(!numbers.get(type)?.length, `the table of the type ${type} starts twice`);
        continue;
      }
      expectLayout(type, `page ${page.number}: a table has no title`);
      const own = numbers.get(type) ?? [];
      const end = marks[index + 1]?.y ?? Infinity;
      for (const { number, ...entry } of readTable(page, type, top, end, own.length)) {
        own.push(number);
        entries.push(entry);
      }
    }
  }
  for (const [name, own] of numbers)
    expectLayout(own.length, `there is no table of the type ${name}`);

  const month = asOf.slice(0, 7);
  return {
    asOf,
    entries,
    numbers,
    document: {
      file,
      release: {
        id: `nuprc-licences-${month}`,
        source: 'nuprc-concession-situation-report',
        title: `NUPRC concession situation report, ${formatDate(asOf)}`,
        covers: { from: month, to: month },
        notes: 'Only counts are published.',
      },
      tables: [
        { table: 'licence-counts', asOf, rows: countByTerrain(entries) },
        { table: 'licences-by-contract', asOf, rows: countByContract(entries) },
        { table: 'licences-by-expiry', asOf, rows: countByExpiry(entries, asOf) },
      ] satisfies ExtractedTable[],
    },
  };
}

/** The watermark is turned or large, and a line in Courier names the copy. */
const withoutWatermark = (page: PdfPage): PdfPage => ({
  ...page,
  texts: page.texts.filter(
    ({ angle, size, font }) => angle === 0 && size < 15 && !/courier/i.test(font),
  ),
});

function readDay(texts: readonly PdfText[]): string {
  const title = texts
    .map(({ text }) =>
      /^NIGERIAN UPSTREAM CONCESSION SITUATION REPORT: *(\d{1,2})(?:ST|ND|RD|TH) ([A-Z]+),? (20\d\d)$/i.exec(
        text,
      ),
    )
    .find(Boolean);
  const month = readMonth(title?.[2] ?? '');
  expectLayout(title && month, 'there is no title "… CONCESSION SITUATION REPORT: <day>"');
  return toDay(Number(title[3]), month, Number(title[1]), 'the title');
}

const isBold = ({ font }: PdfText) => /bold/i.test(font);
/** The headings stand on several lines, this far above and below "S/N". */
const headingHeight = 11.5;
/** How far a line of a cell may be from the serial number, which is in the middle of the row. */
const rowReach = 7;

interface Mark {
  y: number;
  /** The title of a table. */
  title?: Type;
  /** The line of the headings of a table, or of its next part on another page. */
  top?: PdfText;
}

/** The titles and headings of a page, from the top. */
function findMarks({ number, texts }: PdfPage): Mark[] {
  return texts
    .filter(isBold)
    .flatMap((text): Mark[] => {
      if (text.text === 'S/N') return [{ y: text.y - headingHeight, top: text }];
      const title = text.text.replace(/\s+/g, ' ');
      if (Object.hasOwn(titles, title)) return [{ y: text.y, title: titles[title] as Type }];
      // A table of another type would otherwise be counted with the one above it.
      expectLayout(
        !/(LICEN[CS]E|LEASE)S?\b.*\(/i.test(title),
        `page ${number}: "${title}" is not the title of a known table`,
      );
      return [];
    })
    .toSorted((a, b) => a.y - b.y);
}

function readTable(
  { number: page, texts }: PdfPage,
  type: Type,
  top: PdfText | undefined,
  end: number,
  before: number,
): (Entry & { number: string })[] {
  expectLayout(top, `page ${page}: the table of the type ${type} has no headings`);
  const head = texts.filter((text) => isBold(text) && Math.abs(text.y - top.y) < headingHeight);
  const columns = columnsOf(head);
  const lines = toGrid(head, columns);
  const found = columns.map((_, column) =>
    lines
      .map((line) => line[column])
      .filter(Boolean)
      .join(' ')
      // Some tables have "(SQ.KM)" and others "(SQKM)".
      .replace('SQ.KM', 'SQKM'),
  );
  expectHeadings(found, headings[type], `page ${page}, type ${type}`);

  // The headings are bold and the rows are not.
  const body = texts.filter((text) => !isBold(text) && text.y > top.y && text.y < end);
  /** The texts whose middle is under a heading. Those of the columns beside it are not. */
  const under = (heading: string) => {
    const span = columns[headings[type].indexOf(heading)];
    return body.filter(({ x, width }) => {
      const middle = x + width / 2;
      return span !== undefined && middle > span.from - 1 && middle < span.to + 1;
    });
  };

  const serials = under('S/N')
    .filter(({ text }) => /^\d+$/.test(text))
    .toSorted((a, b) => a.y - b.y);
  expectLayout(serials.length, `page ${page}: the table of the type ${type} is empty`);
  serials.forEach(({ text }, index) =>
    expectLayout(
      Number(text) === before + index + 1,
      `page ${page}, type ${type}: the serial number ${before + index + 1} should come next, not ${text}`,
    ),
  );
  /** One text for each row. */
  const cellsOf = (heading: string): string[] => {
    const cells = serials.map((): string[] => []);
    for (const { text, y } of under(heading).toSorted((a, b) => a.y - b.y || a.x - b.x)) {
      const distances = serials.map((serial) => Math.abs(serial.y - y));
      const nearest = Math.min(...distances);
      expectLayout(
        nearest <= rowReach,
        `page ${page}, type ${type}: a text under "${heading}" belongs to no serial number`,
      );
      cells[distances.indexOf(nearest)]?.push(text);
    }
    return cells.map((cell) => cell.join(' ').replace(/\s+/g, ' ').trim());
  };

  const numbers = cellsOf('CONCESSION NO.');
  const locations = cellsOf('GEOLOGICAL LOCATION/ TERRAIN');
  const grants = cellsOf('DATE OF GRANT');
  const dates = cellsOf('DATE OF EXPIRATION');
  const kinds = type === 'PEL' ? undefined : cellsOf('CONTRACT TYPE');
  return serials.map(({ text }, index) => {
    // The serial number is enough to find the row, and says nothing about the licence.
    const where = `page ${page}, type ${type}, serial number ${text}`;
    const granted = readDate(grants[index] ?? '', 'a date of grant', where);
    const expiry = readExpiry(dates[index] ?? '', where);
    expectLayout(
      expiry === undefined || expiry > granted,
      `${where}: the expiry date is not later than the date of grant`,
    );
    return {
      type,
      number: readLicence(numbers[index] ?? '', type, where),
      terrain: readTerrain(locations[index] ?? '', type, where),
      contract: kinds && readContract(kinds[index] ?? '', where),
      expiry,
    };
  });
}

/** "PPL 201", "*PPL 205", "PPL 2A10", "PPL 300-CS" and "PPL 2003-DO" are all different. */
function readLicence(printed: string, type: Type, where: string): string {
  const [, prefix, number, area = ''] =
    /^\*? ?([A-Z]{3}) ?(\d+(?:A\d+)?)(?: ?- ?([A-Z]{2,3}))?$/.exec(printed) ?? [];
  expectLayout(prefix && number, `${where}: the licence number has an unknown form`);
  expectLayout(prefix === type, `${where}: the licence is of the type ${prefix}`);
  return `${prefix} ${number}${area && `-${area}`}`;
}

function readTerrain(printed: string, type: Type, where: string): Entry['terrain'] {
  const [, inBrackets] = /\( ?([^()]+?) ?\)$/.exec(printed) ?? [];
  const terrain = terrains.find((name) => name.toLowerCase() === inBrackets?.toLowerCase());
  // Exploration licences cover large areas. Some have no terrain, and others "Offshore" only.
  const isOpen = type === 'PEL' && (inBrackets === undefined || inBrackets === 'Offshore');
  expectLayout(printed && (terrain ?? isOpen), `${where}: the terrain "${printed}" is not known`);
  return terrain;
}

function readContract(printed: string, where: string): keyof typeof contracts {
  expectLayout(
    Object.hasOwn(contracts, printed),
    `${where}: the contract type "${printed}" is not one of ${Object.keys(contracts).join(', ')}`,
  );
  return printed as keyof typeof contracts;
}

/** Undefined for "Conversion in progress". */
function readExpiry(printed: string, where: string): string | undefined {
  if (/^conversion in progress$/i.test(printed)) return undefined;
  return readDate(printed, 'an expiry date', where);
}

function readDate(printed: string, kind: string, where: string): string {
  // One date is typed with a full stop: "07/07.2031".
  const [, day, month, year] = /^(\d{1,2})[/.](\d{1,2})[/.]((?:19|20)\d\d)$/.exec(printed) ?? [];
  expectLayout(year, `${where}: "${printed}" is not ${kind}`);
  return toDay(Number(year), Number(month), Number(day), where);
}

function toDay(year: number, month: number, day: number, where: string): string {
  const date = new Date(Date.UTC(year, month - 1, day));
  expectLayout(
    date.getUTCMonth() === month - 1 && date.getUTCDate() === day,
    `${where}: ${day}/${month}/${year} is not a day`,
  );
  return date.toISOString().slice(0, 10);
}

// ---------- Counting ----------

type Row = [name: string, ...counts: number[]];
const countOf = <Item>(items: readonly Item[], is: (item: Item) => boolean) =>
  items.filter(is).length;

/** The totals to compare with a second count. */
function totalsOf(entries: readonly Entry[], asOf: string): Record<string, number> {
  const by = (keyOf: (entry: Entry) => string) =>
    entries.reduce<Record<string, number>>((totals, entry) => {
      const key = keyOf(entry);
      return { ...totals, [key]: (totals[key] ?? 0) + 1 };
    }, {});
  return {
    ...by(({ type }) => type),
    ...by(({ terrain }) => terrain ?? 'other terrain'),
    ...by(({ contract }) => contract ?? 'no contract type'),
    'no date': countOf(entries, ({ expiry }) => expiry === undefined),
    'date passed': countOf(entries, ({ expiry = asOf }) => expiry < asOf),
  };
}

const typeNames: Record<Type, string> = {
  PEL: 'Petroleum exploration licences (PEL)',
  PPL: 'Petroleum prospecting licences (PPL)',
  PML: 'Petroleum mining leases (PML)',
  OPL: 'Oil prospecting licences (OPL)',
  OML: 'Oil mining leases (OML)',
};

/** Onshore, continental shelf, deep offshore, not given in full, all. */
function countByTerrain(entries: readonly Entry[]): Row[] {
  const count = (name: string, own: readonly Entry[]): Row => [
    name,
    ...[...terrains, undefined].map((terrain) =>
      countOf(own, (entry) => entry.terrain === terrain),
    ),
    own.length,
  ];
  return protect([
    ...types.map((type) =>
      count(
        typeNames[type],
        entries.filter((entry) => entry.type === type),
      ),
    ),
    count('All licences and leases', entries),
  ]);
}

/** Sole risk, joint venture, production sharing, not stated, all. */
function countByContract(entries: readonly Entry[]): Row[] {
  const count = (name: string, own: readonly Entry[]): Row => [
    name,
    ...[...Object.keys(contracts), undefined].map((contract) =>
      countOf(own, (entry) => entry.contract === contract),
    ),
    own.length,
  ];
  // Mining leases of both kinds go together. Very few of the newer ones share production.
  const groups: [string, Type[]][] = [
    [typeNames.PEL, ['PEL']],
    [typeNames.PPL, ['PPL']],
    [typeNames.OPL, ['OPL']],
    ['Mining leases (PML and OML)', ['PML', 'OML']],
  ];
  return protect([
    ...groups.map(([name, own]) =>
      count(
        name,
        entries.filter(({ type }) => own.includes(type)),
      ),
    ),
    count('All licences and leases', entries),
  ]);
}

/** Bands of the printed expiry date, seen from the day of the register. */
function countByExpiry(entries: readonly Entry[], asOf: string): Row[] {
  const year = Number(asOf.slice(0, 4));
  expectLayout(year < 2029, 'the bands of expiry dates start too early; choose new ones');
  // On the day itself a licence still runs.
  const isPast = ({ expiry }: Entry) => expiry !== undefined && expiry < asOf;
  const countIn = (from: number, to: number) =>
    countOf(entries, (entry) => {
      const expires = Number(entry.expiry?.slice(0, 4));
      return !isPast(entry) && expires >= from && expires <= to;
    });
  // Late in a year very few licences may be left for it. They then go together with the next year.
  const rest = countIn(year, year);
  const isJoined = rest > 0 && rest < smallest;
  const start: [name: string, from: number, to: number] = isJoined
    ? [`Later in ${year} or in ${year + 1}`, year, year + 1]
    : [`Later in ${year}`, year, year];
  const bands: (typeof start)[] = [
    start,
    ...Array.from({ length: 2029 - start[2] }, (_, index): typeof start => {
      const next = start[2] + 1 + index;
      return [String(next), next, next];
    }),
    ['2030 to 2034', 2030, 2034],
    ['2035 to 2039', 2035, 2039],
    ['2040 or later', 2040, Infinity],
  ];
  const rows: Row[] = [
    ['Past the printed expiry date', countOf(entries, isPast)],
    ...bands.map(([name, from, to]): Row => [name, countIn(from, to)]),
    ['No date, conversion in progress', countOf(entries, ({ expiry }) => expiry === undefined)],
  ];
  expectLayout(
    rows.reduce((sum, [, count = 0]) => sum + count, 0) === entries.length,
    'the bands of expiry dates do not hold every licence',
  );
  return protect([...rows, ['All licences and leases', entries.length]]);
}

/** A smaller count would point to a licence, and the terms do not allow that. */
const smallest = 3;

/**
 * Stops when a count is so small that it needs a larger group. With several counts in a row, the
 * last one is their sum. A small count that is the whole sum says no more than the sum does.
 */
function protect(rows: Row[]): Row[] {
  for (const [name, ...counts] of rows) {
    const sum = counts.length > 1 ? counts.at(-1) : undefined;
    for (const count of counts)
      expectLayout(
        count === 0 || count >= smallest || count === sum,
        `"${name}" has a count below ${smallest}, which would point to single licences; use larger groups`,
      );
  }
  return rows;
}
