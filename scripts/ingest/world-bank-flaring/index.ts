// Gas flared in Nigeria by year, from the yearly workbooks of the World Bank's data catalogue. They
// have one row for each flare in the world. docs/refresh/world-bank-flaring.md explains the steps.
import { readWorkbook, type Sheet } from '../../lib/workbook.ts';
import {
  compare,
  expectHeadings,
  expectLayout,
  readEach,
  roundTo,
  type Check,
  type Extractor,
  type InputFile,
} from '../extractor.ts';

/** Every type of flare in the files, and whether it stands where oil or gas is produced. */
const isProduction: Record<string, boolean> = {
  'upstream oil': true,
  'upstream gas': true,
  midstream: false,
  gpp: false,
  lng: false,
  opp: false,
  refinery: false,
  'Other ex LNG': false,
};

/** The headings of a list of flares. The files of 2020 and 2021 differ. */
const flareHeadings = {
  2020: 'Country|ISO Code|Catalog ID|ID #|Latitude|Longitude|BCM #|Avg. temp., K|Ellipticity|Detection frequency #|Clear Obs.|Type',
  2021: 'Country|ISO Code|ID #|Latitude|Longitude|BCM #|Type',
};
const countryHeadings = 'Country|ISO Code|BCM #|Flare count #';

/** The sheets of a file, with the total by country that goes with a list of flares. */
const layouts: { flares: string; countries?: string; other?: string[]; headings: string }[][] = [
  ['upstream', 'midstream', 'oil downstream', 'gas downstream'].map((part) => ({
    flares: `flare ${part}`,
    countries: `countries ${part}`,
    headings: flareHeadings[2020],
  })),
  [
    {
      flares: '# Global Gas Flaring Volumes',
      other: ['ReadMe'],
      headings: flareHeadings[2021],
    },
  ],
];

/**
 * What a person added up, with a second script, from the file of each year. Another file for one of
 * these years has to give the same, or somebody has to find out why it does not.
 */
const reviewed: Record<number, { volume: number; count: number }> = {
  2020: { volume: 7.196122, count: 197 },
  2021: { volume: 6.637464, count: 181 },
};

interface Flare {
  volume: number;
  type: string;
  /** The two columns that tell the country. */
  isNamed: boolean;
  isCoded: boolean;
}
interface Year {
  file: InputFile;
  year: number;
  total: number;
  production: number;
  count: number;
  /** The file has a total for each country, which the flares were compared with. */
  hasTotals: boolean;
  checks: Check[];
}

export default {
  title: 'World Bank gas flaring volumes, one workbook for each year from 2020',

  async read(files) {
    const years = (await readEach(files, readYear)).sort((a, b) => a.year - b.year);
    years.slice(1).forEach(({ year, file }, index) => {
      const before = years[index] as Year;
      expectLayout(
        year !== before.year,
        `${before.file.name} and ${file.name} are both for ${year}`,
      );
      expectLayout(year === before.year + 1, `there is no file for ${before.year + 1}`);
    });
    const last = years.at(-1);
    return {
      documents: years.map(({ file, year }) => ({
        file,
        release: {
          id: `wb-gas-flaring-${year}`,
          source: 'wb-gas-flaring-catalog',
          title: `World Bank gas flaring volumes, ${year}`,
          covers: { from: `${year}-01`, to: `${year}-12` },
        },
        ...(year === last?.year && {
          tables: [
            {
              table: 'flaring-satellite',
              covers: { from: `${years[0]?.year}-01`, to: `${year}-12` },
              rowFiles: years.map((row) => row.file),
              rows: years.map((row) => [
                row.year,
                roundTo(row.total, 4),
                roundTo(row.production, 4),
                roundTo(row.total - row.production, 4),
                row.count,
              ]),
            },
          ],
        }),
      })),
      checks: years.flatMap((row, index) => [...row.checks, ...compareYear(row, years[index - 1])]),
    };
  },
} satisfies Extractor;

/**
 * A file that prints no totals cannot show that a flare is missing or that the unit has changed. So
 * its figures are compared with those a person added up, or else with the year before.
 */
function compareYear({ file, year, total, count, hasTotals }: Year, before?: Year): Check[] {
  const known = reviewed[year];
  if (known)
    return [
      compare(
        `${year}: the flares give the volume that was added up by hand`,
        [{ at: 'Nigeria', found: roundTo(total, 6), expected: known.volume }],
        0,
        { unit: 'billion cubic metres' },
      ),
      compare(
        `${year}: there are as many flares as were counted by hand`,
        [{ at: 'Nigeria', found: count, expected: known.count }],
        0,
        { unit: 'flares' },
      ),
    ];
  if (hasTotals) return [];
  expectLayout(
    before,
    `${file.name}: the file prints no totals, so give the file for ${year - 1} too, to compare them`,
  );
  const ofBefore = (now: number, then: number) => (then ? roundTo((100 * now) / then, 1) : 0);
  return [
    compare(
      `${year}: the volume and the number of flares are near those of ${before.year}`,
      [
        { at: 'volume', found: ofBefore(total, before.total), expected: 100 },
        { at: 'flares', found: ofBefore(count, before.count), expected: 100 },
      ],
      25,
      { unit: `% of ${before.year}` },
    ),
  ];
}

function readYear(file: InputFile): Year {
  const sheets = readWorkbook(file.bytes).filter(({ hidden }) => !hidden);
  const year = findYear(sheets);
  const named = (text: string) => text.replaceAll('#', String(year));
  const layout = layouts.find((parts) => {
    const names = parts.flatMap(({ flares, countries = [], other = [] }) =>
      [flares].concat(countries, other),
    );
    return (
      names.length === sheets.length &&
      names.every((name) => sheets.some((sheet) => sheet.name === named(name)))
    );
  });
  expectLayout(
    layout,
    `these sheets are not those of 2020 or 2021: ${sheets.map(({ name }) => name).join(', ')}`,
  );
  const rowsOf = (name: string, headings: string) => {
    const sheet = sheets.find((item) => item.name === named(name)) as Sheet;
    const [head = [], ...rows] = sheet.rows;
    const where = `the sheet "${sheet.name}"`;
    expectHeadings(
      head.map((cell) => String(cell?.value ?? '')),
      named(headings).split('|'),
      where,
    );
    return { rows, where };
  };

  const seen = new Set<unknown>();
  const parts = layout.map(({ flares, countries, headings }) => {
    const { rows, where } = rowsOf(flares, headings);
    const at = (heading: string) => headings.split('|').indexOf(heading);
    const own = rows.flatMap((row, index): Flare[] => {
      const cell = (heading: string) => row[at(heading)]?.value;
      const place = `${where}, row ${index + 2}`;
      const [country, code, type] = [cell('Country'), cell('ISO Code'), cell('Type')];
      expectLayout(country && code, `${place}: there is no country`);
      expectLayout(
        typeof type === 'string' && Object.hasOwn(isProduction, type),
        `${place}: "${type ?? ''}" is not a known type of flare`,
      );
      const [isNamed, isCoded] = [country === 'Nigeria', code === 'NGA'];
      if (!isNamed && !isCoded) return [];
      const volume = cell('BCM #');
      expectLayout(typeof volume === 'number' && volume >= 0, `${place}: there is no volume`);
      const [lat, lon] = [Number(cell('Latitude')), Number(cell('Longitude'))];
      expectLayout(
        lon >= 2 && lon <= 15 && lat >= 2.5 && lat <= 14.2,
        `${place}: the flare is not in Nigeria or its waters`,
      );
      const id = cell('ID #');
      expectLayout(id !== undefined && !seen.has(id), `${place}: the flare is listed twice`);
      seen.add(id);
      return [{ volume, type, isNamed, isCoded }];
    });
    return { own, flares, countries };
  });

  const all = parts.flatMap(({ own }) => own);
  expectLayout(all.length, 'there are no flares in Nigeria');
  const total = sumOf(all);
  const checks = [
    compare(
      `${year}: the name and the code of the country give the same volume`,
      [
        {
          at: 'Nigeria',
          found: sumOf(all.filter(({ isNamed }) => isNamed)),
          expected: sumOf(all.filter(({ isCoded }) => isCoded)),
        },
      ],
      0,
      { unit: 'billion cubic metres' },
    ),
  ];
  const printed = parts.flatMap(({ own, flares, countries }) => {
    if (!countries) return [];
    const { rows, where } = rowsOf(countries, countryHeadings);
    const row = rows.find((cells) => cells[1]?.value === 'NGA');
    const [, , volume, count] = (row ?? []).map((cell) => cell?.value);
    expectLayout(
      !row || (typeof volume === 'number' && typeof count === 'number'),
      `${where}: there is no figure for Nigeria`,
    );
    // A country without such flares has no row.
    return [{ at: flares, own, volume: Number(volume ?? 0), count: Number(count ?? 0) }];
  });
  if (printed.length)
    checks.push(
      compare(
        `${year}: the flares add up to the volume that the file prints for Nigeria`,
        printed.map(({ at, own, volume }) => ({ at, found: sumOf(own), expected: volume })),
        0.000001,
        { unit: 'billion cubic metres' },
      ),
      compare(
        `${year}: there are as many flares as the file prints for Nigeria`,
        printed.map(({ at, own, count }) => ({ at, found: own.length, expected: count })),
        0,
        { unit: 'flares' },
      ),
    );
  return {
    file,
    year,
    total,
    production: sumOf(all.filter(({ type }) => isProduction[type])),
    count: all.length,
    hasTotals: printed.length > 0,
    checks,
  };
}

/** The year is in the headings, such as "BCM 2021". It is the same in every sheet. */
function findYear(sheets: readonly Sheet[]): number {
  const years = new Set(
    sheets.flatMap(({ rows }) =>
      (rows[0] ?? []).flatMap((cell) => /^BCM (20\d\d)$/.exec(String(cell?.value))?.[1] ?? []),
    ),
  );
  expectLayout(
    years.size,
    'no sheet has a heading "BCM <year>", so the year and the unit are not certain',
  );
  expectLayout(years.size === 1, `the headings give several years: ${[...years].join(', ')}`);
  return Number([...years][0]);
}

const sumOf = (flares: readonly Flare[]): number =>
  roundTo(
    flares.reduce((sum, { volume }) => sum + volume, 0),
    12,
  );
