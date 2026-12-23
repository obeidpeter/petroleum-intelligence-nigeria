// Made-up licences and holders in the layout of NUPRC's concession situation report.
import assert from 'node:assert/strict';
import test from 'node:test';
import { LayoutError } from '../../../scripts/ingest/extractor.ts';
import extractor from '../../../scripts/ingest/nuprc-licences/index.ts';
import { toInputFile } from '../../../scripts/lib/input-files.ts';
import { makePdf, printTable, type PrintedText } from '../../fixtures/pdf.ts';

const types = ['PEL', 'PPL', 'PML', 'OPL', 'OML'] as const;
type Type = (typeof types)[number];

interface Entry {
  serial?: string;
  licence?: string;
  contract?: string;
  terrain?: string[];
  grant?: string;
  expiry?: string[];
  /** The block that the licence was cut from. It is not an entry of its own. */
  parent?: string;
}
type Register = Record<Type, Entry[]>;

/** The same entry several times. The licence numbers are filled in later. */
const several = (count: number, entry: Entry): Entry[] =>
  Array.from({ length: count }, () => ({ ...entry }));

const onshore = ['Niger Delta', '(Onshore)'];
const shelf = ['Niger Delta', '(Continental', 'Shelf)'];
const deep = ['Niger Delta', '( Deep Offshore)'];

/** Counts that are all three or more, on 15 May 2027. */
const makeRegister = (): Register => ({
  PEL: [
    { terrain: ['Anambra Basin'], expiry: ['24/5/2028'] },
    ...several(3, { terrain: ['Niger Delta', '( Offshore)'], expiry: ['24/5/2028'] }),
  ],
  PPL: [
    ...several(3, { terrain: onshore, contract: 'SR', expiry: ['14/05/2027'] }),
    ...several(3, { terrain: onshore, contract: 'SR', expiry: ['15/05/2027'] }),
    ...several(3, { terrain: shelf, contract: 'JVC', expiry: ['Conversion in', 'progress'] }),
    ...several(3, { terrain: deep, contract: 'PSC', expiry: ['07/07.2031'], parent: 'OML 77' }),
  ],
  PML: several(3, { terrain: onshore, contract: 'SR', expiry: ['31/12/2039'] }),
  OPL: several(3, { terrain: shelf, contract: 'PSC', expiry: ['01/01/2040'] }),
  OML: [
    ...several(40, { terrain: onshore, contract: 'JVC', expiry: ['30/06/2033'] }),
    ...several(3, { terrain: deep, contract: 'PSC', expiry: ['29/02/2028'] }),
  ],
});

const titles: Record<Type, string> = {
  PEL: 'PETROLEUM EXPLORATION LICENCE (PEL)',
  PPL: 'PETROLEUM PROSPECTING LICENCES (PPLs) WITH SUBSISTING TENURES',
  PML: 'PETROLEUM MINING LEASES (PMLs) WITH SUBSISTING TENURES',
  OPL: 'OIL PROSPECTING LICENCES (OPLs) WITH SUBSISTING TENURES',
  OML: 'OIL MINING LEASES (OMLs) WITH SUBSISTING TENURES',
};

/** A heading stands on up to four lines. */
type Heading = [x: number, ...lines: string[]];
const common = (unit: string): Heading[] => [
  [31, 'S/N'],
  [85, 'NAME OF COMPANY'],
  [181, 'CONCESSION', 'NO.'],
  [221, 'CONTRACT', 'TYPE'],
  [260, 'AREA', unit],
  [289, 'EQUITY', 'DISTRIBUTION', '(%)'],
  [330, 'GEOLOGICAL', 'LOCATION/', 'TERRAIN'],
  [378, 'DATE OF GRANT'],
  [430, 'DATE OF', 'EXPIRATION'],
];
const petroleum: Heading[] = [
  ...common('(SQ.KM)'),
  [475, 'FIELD', 'DERIVED FROM'],
  [524, 'BLOCK EXCISED', 'FROM'],
  [568, 'OPERATOR / SPV'],
];
const oil: Heading[] = [...common('(SQKM)'), [536, 'OPERATOR']];
const headings: Record<Type, Heading[]> = {
  PEL: [
    [31, 'S/N'],
    [85, 'NAME OF COMPANY'],
    [181, 'CONCESSION', 'NO.'],
    [222, 'DATA TYPE'],
    [258, '2D (KM)'],
    [287, 'AREA', '3D (SQ.KM)'],
    [327, 'EQUITY', 'DISTRIBUTION (%)'],
    [381, 'GEOLOGICAL', 'LOCATION/', 'TERRAIN'],
    [434, 'DATE OF', 'GRANT'],
    [477, 'DATE OF', 'EXPIRATION'],
    [532, '2D (KM)'],
    [566, 'DATA ACQUIRED', '3D (SQ.KM)'],
  ],
  PPL: petroleum,
  PML: petroleum,
  OPL: oil,
  OML: oil,
};

interface Layout {
  day?: string;
  titles?: Partial<Record<Type, string>>;
  headings?: Partial<Record<Type, Heading[]>>;
  without?: Type;
  /** Texts to add to the first page. */
  extra?: PrintedText[];
}

const size = 4.86;
/** The lines of a cell, with their middle at the middle of the row. */
const cell = (lines: readonly string[], x: number, middle: number, bold = false): PrintedText[] =>
  lines.map((text, index) => ({
    text,
    x,
    y: middle + (index - (lines.length - 1) / 2) * 3.3,
    size: bold ? size : 4.5,
    font: bold ? 'Helvetica-Bold' : 'Helvetica',
  }));

/** Each type on its own pages, and each page with the headings again. */
function makeReport(register: Register, layout: Layout = {}): Buffer {
  const { day = '15TH MAY 2027', without, extra = [] } = layout;
  const pages: PrintedText[][] = [];
  for (const type of types) {
    if (type === without) continue;
    const entries = register[type];
    for (let first = 0; first < Math.max(1, entries.length); first += 30) {
      const page: PrintedText[] = [
        { text: 'CCR-DS:0123456789abcdef', x: 12, y: 17, size: 6, font: 'Courier' },
        { text: 'NUPRC', x: 200, y: 450, size: 150, angle: 40 },
      ];
      if (!pages.length)
        page.push(
          {
            text: `NIGERIAN UPSTREAM CONCESSION SITUATION REPORT: ${day}`,
            ...{ x: 183, y: 40, size: 8.6, font: 'Helvetica-Bold' as const },
          },
          ...extra,
        );
      if (first === 0)
        page.push({
          text: layout.titles?.[type] ?? titles[type],
          ...{ x: 30, y: 60, size: 5.9, font: 'Helvetica-Bold' as const },
        });
      for (const [x, ...lines] of layout.headings?.[type] ?? headings[type])
        page.push(...cell(lines, x, 75, true));
      entries.slice(first, first + 30).forEach((entry, index) => {
        page.push(...printEntry(entry, type, first + index + 1, 95 + index * 14));
      });
      pages.push(page);
    }
  }
  return makePdf(pages, { width: 792, height: 612 });
}

function printEntry(entry: Entry, type: Type, serial: number, y: number): PrintedText[] {
  const { licence = `${type} ${200 + serial}`, contract = '', terrain = [], expiry = [] } = entry;
  const { grant = '28/06/2022' } = entry;
  const isExploration = type === 'PEL';
  return [
    ...cell([entry.serial ?? String(serial)], 34, y),
    // Two holders and their shares take a line each, above and below the middle.
    ...cell(['MADE-UP ENERGY LTD', 'EXAMPLE OIL AND GAS LTD'], 44, y),
    ...cell(isExploration ? ['100%'] : ['60', '40'], isExploration ? 340 : 299, y),
    ...cell([licence], 187, y),
    ...cell([isExploration ? 'GravMag' : contract], isExploration ? 222 : 231, y),
    ...cell(['12.784'], isExploration ? 294 : 261, y),
    ...cell(terrain, isExploration ? 383 : 333, y),
    ...cell([grant], isExploration ? 432 : 383, y),
    ...cell(expiry, isExploration ? 480 : 431, y),
    ...(entry.parent
      ? printTable([['Made-up', entry.parent]], { x: [482, 533], y, size: 4.5 })
      : []),
    // The name of an operator may start right beside the date.
    ...(type === 'OPL' || type === 'OML' ? cell(['EXAMPLE OIL LTD'], 467, y) : []),
  ];
}

const read = (register: Register, layout?: Layout) =>
  extractor.read([toInputFile('register.pdf', makeReport(register, layout))]);
/** A register with one entry changed. */
const changed = (type: Type, index: number, entry: Entry): Register => {
  const register = makeRegister();
  Object.assign(register[type][index] as Entry, entry);
  return register;
};

test('the register gives three tables of counts', async () => {
  const { documents, checks } = await read(makeRegister());
  assert.deepEqual(
    checks.map(({ compared, difference, ok }) => [compared, difference, ok]),
    [
      [5, 0, true],
      // Nobody has counted this edition a second time.
      [0, 0, false],
    ],
  );
  const [document] = documents;
  assert.deepEqual(document?.release, {
    id: 'nuprc-licences-2027-05',
    source: 'nuprc-concession-situation-report',
    title: 'NUPRC concession situation report, 15 May 2027',
    covers: { from: '2027-05', to: '2027-05' },
    notes: 'Only counts are published.',
  });
  assert.deepEqual(document.tables, [
    {
      table: 'licence-counts',
      asOf: '2027-05-15',
      rows: [
        ['Petroleum exploration licences (PEL)', 0, 0, 0, 4, 4],
        ['Petroleum prospecting licences (PPL)', 6, 3, 3, 0, 12],
        ['Petroleum mining leases (PML)', 3, 0, 0, 0, 3],
        ['Oil prospecting licences (OPL)', 0, 3, 0, 0, 3],
        ['Oil mining leases (OML)', 40, 0, 3, 0, 43],
        ['All licences and leases', 49, 6, 6, 4, 65],
      ],
    },
    {
      table: 'licences-by-contract',
      asOf: '2027-05-15',
      rows: [
        ['Petroleum exploration licences (PEL)', 0, 0, 0, 4, 4],
        ['Petroleum prospecting licences (PPL)', 6, 3, 3, 0, 12],
        ['Oil prospecting licences (OPL)', 0, 0, 3, 0, 3],
        ['Mining leases (PML and OML)', 3, 40, 3, 0, 46],
        ['All licences and leases', 9, 43, 9, 4, 65],
      ],
    },
    {
      table: 'licences-by-expiry',
      asOf: '2027-05-15',
      rows: [
        ['Past the printed expiry date', 3],
        // A licence still runs on the day that is printed.
        ['Later in 2027', 3],
        ['2028', 7],
        ['2029', 0],
        ['2030 to 2034', 43],
        ['2035 to 2039', 3],
        ['2040 or later', 3],
        ['No date, conversion in progress', 3],
        ['All licences and leases', 65],
      ],
    },
  ]);
});

test('nothing in the result names a licence or a holder', async () => {
  const { documents, checks } = await read(makeRegister());
  // The file itself is not written to data/.
  const published = documents.map(({ release, tables }) => ({ release, tables }));
  assert.doesNotMatch(
    JSON.stringify([published, checks]),
    /\b(PEL|PPL|PML|OPL|OML) \d|MADE-UP|EXAMPLE/,
  );
});

test('licence numbers that differ only in their ending are different licences', async () => {
  const register = makeRegister();
  const numbers = ['*PPL 2A10', 'PPL 2A11', 'PPL 300-CS', '*PPL 300-DO', 'PPL 2003', 'PPL 2003-DO'];
  numbers.forEach((licence, index) => ((register.PPL[index] as Entry).licence = licence));
  const { checks } = await read(register);
  assert.equal(checks[0]?.ok, true);
});

test('a licence that is listed twice fails the check and names the type', async () => {
  const { checks } = await read(changed('PPL', 1, { licence: '*PPL 201' }));
  assert.deepEqual(
    checks.slice(0, 1).map(({ at, difference, ok }) => [at, difference, ok]),
    [['PPL', 1, false]],
  );
});

test('a new edition fails until somebody has counted it a second time', async () => {
  const { checks } = await read(makeRegister());
  assert.equal(checks[1]?.ok, false);
  assert.match(
    checks[1].name,
    /^15 May 2027: this edition has no second count yet; docs\/refresh\/nuprc-licences\.md /,
  );
});

/** Made-up entries with the totals that NUPRC's register of November 2026 has. */
function makeCountedRegister(): Register {
  const expiry = ['30/06/2033'];
  const fill = (
    [land, sea, far]: [number, number, number],
    contracts: Record<string, number>,
  ): Entry[] => {
    const places = [
      ...several(land, { terrain: onshore }),
      ...several(sea, { terrain: shelf }),
      ...several(far, { terrain: deep }),
    ];
    const kinds = Object.entries(contracts).flatMap(([contract, count]) =>
      several(count, { contract, expiry }),
    );
    assert.equal(places.length, kinds.length);
    return places.map((place, index) => ({ ...place, ...kinds[index] }));
  };
  const PPL = fill([35, 39, 21], { SR: 84, JVC: 7, PSC: 4 });
  for (const entry of PPL.slice(0, 9)) entry.expiry = ['31/10/2026'];
  for (const entry of PPL.slice(9, 17)) entry.expiry = ['Conversion in', 'progress'];
  return {
    PEL: several(5, { terrain: ['Anambra Basin'], expiry }),
    PPL,
    PML: fill([34, 21, 6], { SR: 56, JVC: 5 }),
    OPL: fill([5, 6, 3], { SR: 3, PSC: 11 }),
    OML: fill([57, 25, 12], { JVC: 72, PSC: 22 }),
  };
}

test('an edition that was counted before must give the totals of that count', async () => {
  const day = '1ST NOVEMBER 2026';
  const { checks } = await read(makeCountedRegister(), { day });
  assert.deepEqual(
    checks.map(({ compared, ok }) => [compared, ok]),
    [
      [5, true],
      [15, true],
    ],
  );
  assert.match(checks[1]?.name ?? '', /^1 November 2026: the totals/);

  // Nothing in the file itself shows that the end of the last table is missing.
  const cut = makeCountedRegister();
  cut.OML.pop();
  const [serials, totals] = (await read(cut, { day })).checks;
  assert.equal(serials?.ok, true);
  assert.equal(totals?.ok, false);
  assert.equal(totals.difference, 1);
});

/** The names and counts of the expiry dates of makeRegister(), with some entries changed. */
async function expiryRows(day: string, change: (register: Register) => void = () => undefined) {
  const register = makeRegister();
  change(register);
  const { documents } = await read(register, { day });
  return documents[0]?.tables?.[2]?.rows;
}

test('the last few licences of a year are counted with the next year', async () => {
  const rows = (count: number) =>
    expiryRows('10TH DECEMBER 2027', ({ OML }) => {
      for (const entry of OML.slice(0, count)) entry.expiry = ['31/12/2027'];
    });
  const later = [
    ['2035 to 2039', 3],
    ['2040 or later', 3],
    ['No date, conversion in progress', 3],
    ['All licences and leases', 65],
  ];
  for (const count of [1, 2])
    assert.deepEqual(await rows(count), [
      ['Past the printed expiry date', 6],
      ['Later in 2027 or in 2028', 7 + count],
      ['2029', 0],
      ['2030 to 2034', 43 - count],
      ...later,
    ]);
  // None at all points to no licence, and three are enough for a line of their own.
  for (const count of [0, 3])
    assert.deepEqual(await rows(count), [
      ['Past the printed expiry date', 6],
      ['Later in 2027', count],
      ['2028', 7],
      ['2029', 0],
      ['2030 to 2034', 43 - count],
      ...later,
    ]);
});

test('the last few licences of 2028 are counted with 2029', async () => {
  const rows = await expiryRows('20TH DECEMBER 2028', ({ OML }) => {
    for (const entry of OML.slice(0, 2)) entry.expiry = ['25/12/2028'];
    for (const entry of OML.slice(2, 5)) entry.expiry = ['01/02/2029'];
  });
  assert.deepEqual(rows?.slice(0, 3), [
    ['Past the printed expiry date', 13],
    ['Later in 2028 or in 2029', 5],
    ['2030 to 2034', 38],
  ]);
});

test('a lease from the last century is read', async () => {
  const { documents } = await read(changed('OML', 0, { grant: '14/06/1997' }));
  assert.equal(documents.length, 1);
});

/** The headings of a type with one of them changed. */
const withHeading = (type: Type, place: number, ...lines: string[]): Layout => ({
  headings: {
    [type]: headings[type].map((heading, index) =>
      index === place ? [heading[0], ...lines] : heading,
    ),
  },
});
const layouts: [name: string, register: Register, layout: Layout, message: RegExp][] = [
  [
    'the title has no day',
    makeRegister(),
    { day: 'MAY 2027' },
    /^register\.pdf: there is no title "… CONCESSION SITUATION REPORT: <day>"$/,
  ],
  [
    'the title has a day that does not exist',
    makeRegister(),
    { day: '31ST JUNE 2027' },
    /not a day/,
  ],
  [
    'a heading has another name',
    makeRegister(),
    withHeading('PPL', 8, 'DATE OF', 'RENEWAL'),
    /type PPL: column 9 is "DATE OF RENEWAL", not "DATE OF EXPIRATION"/,
  ],
  [
    'a column is missing',
    makeRegister(),
    { headings: { OML: headings.OML.filter((_, index) => index !== 3) } },
    /type OML: expected 10 columns .* and found 9/,
  ],
  ['a type has no table', makeRegister(), { without: 'OPL' }, /there is no table of the type OPL/],
  [
    'there is a table of another type',
    makeRegister(),
    { titles: { OPL: 'FRONTIER LICENCES (FLs) WITH SUBSISTING TENURES' } },
    /"FRONTIER LICENCES \(FLs\) WITH SUBSISTING TENURES" is not the title of a known table/,
  ],
  [
    'a type has two tables',
    makeRegister(),
    { titles: { PML: titles.PPL } },
    /the table of the type PPL starts twice/,
  ],
  ['a table is empty', { ...makeRegister(), PML: [] }, {}, /the table of the type PML is empty/],
  [
    'a serial number is skipped',
    changed('OML', 34, { serial: '36' }),
    {},
    /type OML: the serial number 35 should come next, not 36/,
  ],
  [
    'a row has no serial number',
    changed('PPL', 5, { serial: '-' }),
    {},
    /belongs to no serial number|the serial number 6 should come next, not 7/,
  ],
  [
    'the last row has no serial number',
    changed('PML', 2, { serial: '-' }),
    {},
    /type PML: a text under "CONCESSION NO\." belongs to no serial number/,
  ],
  [
    'a licence is in the table of another type',
    changed('PML', 0, { licence: 'OML 11' }),
    {},
    /serial number 1: the licence is of the type OML/,
  ],
  [
    'a licence number has an unknown form',
    changed('PPL', 0, { licence: 'PPL A/7' }),
    {},
    /serial number 1: the licence number has an unknown form/,
  ],
  [
    'a terrain is new',
    changed('PPL', 0, { terrain: ['Niger Delta', '(Swamp)'] }),
    {},
    /the terrain "Niger Delta \(Swamp\)" is not known/,
  ],
  [
    'a licence other than for exploration has no terrain',
    changed('PPL', 0, { terrain: ['Niger Delta'] }),
    {},
    /the terrain "Niger Delta" is not known/,
  ],
  [
    'a contract type is new',
    changed('OML', 0, { contract: 'RSC' }),
    {},
    /the contract type "RSC" is not one of SR, JVC, PSC/,
  ],
  [
    'a contract type is missing',
    changed('OML', 0, { contract: '' }),
    {},
    /the contract type "" is not one of/,
  ],
  [
    'an expiry date is missing',
    changed('OML', 0, { expiry: [] }),
    {},
    /serial number 1: "" is not an expiry date/,
  ],
  [
    'an expiry date does not exist',
    changed('OML', 0, { expiry: ['31/02/2030'] }),
    {},
    /31\/2\/2030 is not a day/,
  ],
  [
    'an expiry date comes before the date of grant',
    changed('OML', 0, { expiry: ['30/06/2021'] }),
    {},
    /type OML, serial number 1: the expiry date is not later than the date of grant/,
  ],
  [
    'an expiry date is the date of grant',
    changed('OML', 0, { expiry: ['28/06/2022'] }),
    {},
    /the expiry date is not later than the date of grant/,
  ],
  [
    'a date of grant is missing',
    changed('PPL', 7, { grant: '' }),
    {},
    /type PPL, serial number 8: "" is not a date of grant/,
  ],
  [
    'an expiry date is another text',
    changed('OML', 0, { expiry: ['Under review'] }),
    {},
    /"Under review" is not an expiry date/,
  ],
  [
    'a count would point to a single licence',
    changed('OML', 0, { expiry: ['01/01/2029'] }),
    {},
    /"2029" has a count below 3, which would point to single licences/,
  ],
];
for (const [name, register, layout, message] of layouts)
  test(`the licence extractor stops when ${name}`, () =>
    assert.rejects(read(register, layout), (error) => {
      assert.ok(error instanceof LayoutError, String(error));
      assert.match(error.message, message);
      return true;
    }));

test('a small count of a whole type is allowed, because it says no more than the total', async () => {
  const register = makeRegister();
  register.OPL = several(2, { terrain: shelf, contract: 'PSC', expiry: ['30/06/2033'] });
  register.PML = several(3, { terrain: onshore, contract: 'SR', expiry: ['01/01/2040'] });
  const { documents } = await read(register);
  assert.deepEqual(documents[0]?.tables?.[0]?.rows[3], [
    'Oil prospecting licences (OPL)',
    ...[0, 2, 0, 0, 2],
  ]);
});
