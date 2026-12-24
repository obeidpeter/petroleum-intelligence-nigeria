// What each file in data/ may hold. Only the build, the scripts and the tests run this code. The
// worker and the browser use the types, through src/shared/types.ts, and never load zod.
import { z } from 'zod';
import { isId } from '../shared/ids.ts';
import { parseSiteLink } from '../shared/links.ts';
import { isPeriod } from '../shared/periods.ts';

// ---------- Building blocks ----------

const hasTag = (value: string) => /<\s*[a-z/!?]/i.test(value);

/** Plain text on one line. Every other string below allows fewer characters than this. */
const text = z
  .string()
  .min(1, 'is empty')
  .refine((value) => !hasTag(value), 'contains an HTML tag; use plain text')
  .refine((value) => value === value.trim(), 'starts or ends with a space')
  .refine((value) => !/\p{Cc}/u.test(value), 'contains a line break or control character')
  .refine((value) => !value.includes('  '), 'contains two spaces in a row')
  // These look right on the page, and then a name is not found or not seen to be the same.
  .refine(
    (value) => !/\p{Cf}|(?! )\p{Zs}/u.test(value),
    'contains an invisible character or an unusual space',
  );

export const id = z.string().refine(isId, 'is not an id (lower-case words joined by hyphens)');
export const date = z.iso.date('is not a date (YYYY-MM-DD)');
const period = z.string().refine(isPeriod, 'is not a month (YYYY-MM)');
const months = z
  .strictObject({ from: period, to: period })
  .refine(({ from, to }) => from <= to, 'ends before it starts');
/** A day that comes round every year. 29 February stands for the last day of the month. */
const dayOfYear = z
  .string()
  .refine(
    (value) => z.iso.date().safeParse(`2024-${value}`).success,
    'is not a day of the year (MM-DD)',
  );
const isWebAddress = (value: string) =>
  /^https:\/\/[^\s<>"'`\\]+$/.test(value) && URL.canParse(value);
// "https://regulator.example@other.example/" leads to other.example.
const namesUser = (value: string) => /^https:\/*[^/?#]*@/.test(value);
const url = z
  .string()
  .refine(isWebAddress, 'is not an https address')
  .refine((value) => !namesUser(value), 'has a user name before the host');
const contactLink = z
  .string()
  .refine(
    (value) =>
      (isWebAddress(value) && !namesUser(value)) ||
      /^mailto:[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(value),
    'is not an https address or a mailto address',
  );

/** A page of this site, or a page and the record it shows. */
const siteLink = z
  .string()
  .refine((value) => parseSiteLink(value), 'is not a page of this site, such as "map/bonny"');

/** Letters, spaces and hyphens. Names of states are matched against questions. */
const placeName = z
  .string()
  .regex(/^[A-Za-z]+([ -][A-Za-z]+)*$/, 'may hold letters, spaces and hyphens only');

const optional = z.exactOptional;
const count = z.int().min(0);
const position = z.tuple([z.number(), z.number()]);

const naira = z.int('is not a whole number of naira').min(0);
const amountRange = z
  .strictObject({ low: naira, high: naira })
  .refine(({ low, high }) => low <= high, 'the low amount is above the high amount');

/** A source and the place in it: a page, a section or a table. */
const cite = z.strictObject({ source: id, locator: optional(text) });
/** A row of a fee table, so that each amount is kept in one place. */
const feeRow = z.strictObject({ table: id, row: id });

export const zones = [
  'north-central',
  'north-east',
  'north-west',
  'south-east',
  'south-south',
  'south-west',
] as const;
const zone = z.enum(zones);
const sector = z.enum(['Upstream', 'Midstream', 'Downstream', 'Power']);

// ---------- One file each ----------

export const siteSchema = z.strictObject({
  /** The day the published figures were last checked against their sources. */
  checkedOn: date,
  notes: z.strictObject({
    /** How conflicting oil figures were settled. */
    reconciliation: text,
    /** What the map covers and how exact it is. */
    mapCoverage: text,
    /** How the costs of the business routes were estimated. */
    routeEstimates: text,
  }),
  /** Sources that the Sources page lists although no record cites them. */
  listedSources: z.array(id),
  /** Where a reader reports a mistake. Left out while there is no public address. */
  contact: optional(z.strictObject({ label: text, url: contactLink })),
  /** Series with figures from before releases were recorded. Loading their files empties it. */
  awaitingRelease: optional(z.array(id)),
});

export const stateSchema = z.strictObject({
  id,
  code: z.string().regex(/^NG-[A-Z]{2}$/, 'is not an ISO 3166-2 code such as NG-RI'),
  name: placeName,
  aliases: z.array(placeName),
  capital: text,
  zone,
  /** The name of the state in the boundary file. */
  boundaryName: placeName,
});

export const layerSchema = z.strictObject({
  id,
  label: text,
  singular: text,
  /** Other names that people use for this kind of thing. The assistant knows them. */
  aliases: optional(z.array(text).min(1)),
  /** The layers of a group share a colour. Each layer has its own shape. */
  group: z.enum(['production', 'gas', 'pipelines', 'fuels', 'power']),
  colour: z.string().regex(/^#[0-9a-f]{6}$/, 'is not a colour such as #257358'),
  shape: z.enum([
    'circle',
    'square',
    'diamond',
    'triangle',
    'triangle-down',
    'pentagon',
    'hexagon',
    'star',
    'cross',
  ]),
  order: count,
});

export const boundarySchema = z.strictObject({
  source: id,
  name: text,
  publisher: text,
  vintage: text,
  release: date,
  unitCount: count,
  boundaryId: text,
  license: text,
  licenseUrl: url,
  url,
  sourceDownload: url,
  /** The GeoJSON file in data/geo/. */
  localFile: z.string().regex(/^[a-z0-9-]+\.geojson$/, 'is not the name of a .geojson file'),
  adaptations: text,
  credit: text,
});

export const boundariesSchema = z.strictObject({
  type: z.literal('FeatureCollection'),
  features: z.array(
    z.strictObject({
      type: z.literal('Feature'),
      properties: z.strictObject({ name: placeName }),
      geometry: z.discriminatedUnion('type', [
        z.strictObject({
          type: z.literal('Polygon'),
          coordinates: z.array(z.array(position).min(4)).min(1),
        }),
        z.strictObject({
          type: z.literal('MultiPolygon'),
          coordinates: z.array(z.array(z.array(position).min(4)).min(1)).min(1),
        }),
      ]),
    }),
  ),
});

// ---------- One file per record ----------

export const sourceSchema = z.strictObject({
  id,
  title: text,
  shortLabel: text,
  publisher: text,
  publisherId: id,
  kind: z.enum([
    'statistics',
    'institutional',
    'legal',
    'guidance',
    'fees',
    'news',
    'geodata',
    'reference',
  ]),
  url,
  /** The page that lists this document and its later versions. */
  catalogue: optional(url),
  /**
   * The date first, and in brackets what it is the date of: "6 July 2026 (PDF created)". A list of
   * documents shows it on one line. publishedOn is the same day.
   */
  published: text.max(90, 'is too long: give the date, and put the rest in frequency or gaps'),
  publishedOn: optional(date),
  period: optional(text),
  geography: optional(text),
  units: optional(text),
  method: optional(text),
  gaps: text,
  coverage: optional(text),
  frequency: optional(text),
  /**
   * No newer issue comes under this record: the publisher has stopped, or the next one has a record
   * of its own. The tables from it then wait for nothing.
   */
  ended: optional(z.literal(true)),
  checkedOn: date,
  terms: z.strictObject({
    /**
     * publish: rows may be shown. aggregates: national or zone figures, averages, rankings and
     * shares only. link: no figures.
     */
    policy: z.enum(['publish', 'aggregates', 'link']),
    status: z.enum(['open-licence', 'stated', 'not-found', 'restricted', 'not-applicable']),
    statement: text,
    termsUrl: optional(url),
    licence: optional(text),
    attribution: text,
    decidedOn: date,
  }),
  link: z.strictObject({
    /**
     * by-hand: the publisher asks automated tools to stay out, so only a person can say whether the
     * address works. checkedOn is then the day on which it was last opened.
     */
    status: z.enum(['ok', 'dead', 'unreachable', 'by-hand']),
    checkedOn: date,
    note: optional(text),
  }),
});

export const releaseSchema = z.strictObject({
  id,
  source: id,
  title: text,
  fileUrl: url,
  sha256: z.string().regex(/^[0-9a-f]{64}$/, 'is not a SHA-256 checksum'),
  bytes: z.int().positive(),
  mediaType: text,
  retrievedOn: date,
  publisherDate: optional(date),
  covers: months,
  /** The folder in scripts/ingest/ that reads the file. */
  extractor: id,
  notes: optional(text),
});

export const observationSchema = z
  .strictObject({
    period,
    value: z.number().min(0).nullable(),
    status: z.enum(['reported', 'provisional', 'revised', 'missing', 'not_yet_published']),
    release: optional(id),
    /** Explains an unusual figure. */
    note: optional(text),
    /** Why a figure that was already published here has changed. */
    revisionNote: optional(text),
  })
  .refine(
    ({ value, status }) =>
      (value === null) === (status === 'missing' || status === 'not_yet_published'),
    { path: ['value'], error: 'does not fit the status; only an absent figure is null' },
  );

/**
 * What the publisher prints for a whole year in a report of its own, such as its annual report. That
 * can differ from what the months give, and then the pages show both.
 */
export const annualFigureSchema = z.strictObject({
  year: z.int().min(2000).max(2100),
  /** The average of a rate, or the total of a volume, in the unit of the series. */
  value: z.number().min(0),
  source: id,
  /** Where it stands: "Page 34, Table 23". */
  locator: text,
});

export const seriesSchema = z.strictObject({
  id,
  name: text,
  shortName: text,
  group: text,
  aliases: z.array(text),
  unit: text,
  /** Rates and prices must not be added up over months. */
  quantity: z.enum(['rate', 'volume', 'price', 'count', 'share', 'days']),
  frequency: z.literal('monthly'),
  geography: z.union([z.literal('NG'), zone], 'is not NG or a geopolitical zone'),
  grain: z.enum(['national', 'zone', 'derived']),
  source: id,
  description: text,
  method: optional(text),
  /** The series that includes this one. */
  partOf: optional(id),
  /** True when another series is the main record of the same measure. */
  secondary: optional(z.boolean()),
  /**
   * A change of this size or less, in the unit of the series, needs no note. It is meant for small
   * counts and remainders, where a few more or less is a large percentage.
   */
  smallChange: optional(z.number().positive()),
  /** The headline figure: the value divided by the divisor, and by the days when perDay is set. */
  display: z.strictObject({
    unit: text,
    divisor: z.number().positive(),
    digits: z.int().min(0).max(4),
    perDay: optional(z.boolean()),
    order: count,
    kpi: optional(z.boolean()),
    icon: optional(id),
  }),
  /**
   * How long after the end of a month its figure comes. `lagDays` needs several issues that show the
   * delay. A publisher without a fixed day has `lookAfterDays`: the site then names no day, and only
   * `npm run due` counts the days, to remind whoever looks after the data.
   */
  cadence: z.union(
    [z.strictObject({ lagDays: count }), z.strictObject({ lookAfterDays: count })],
    'needs either lagDays or lookAfterDays, as a whole number of days',
  ),
  annual: optional(z.array(annualFigureSchema).min(1)),
  observations: z.array(observationSchema),
});

export const assetSchema = z.strictObject({
  id,
  name: text,
  aliases: z.array(text),
  layer: id,
  sector,
  geography: text,
  states: z.array(id),
  offshore: z.boolean(),
  precision: z.enum(['site', 'locality', 'region', 'corridor']),
  precisionNote: text,
  /** How the position was chosen. */
  location: z.strictObject({
    source: optional(id),
    method: z.enum([
      /** The source gives the position. */
      'stated',
      /** The position is a point in open geodata. */
      'open-data-point',
      'nearest-town',
      /** The middle of a local government area. */
      'lga-centre',
      'region',
      /** Drawn by hand from a description. */
      'sketch',
    ]),
  }),
  /** Longitude, then latitude. */
  point: position,
  route: optional(z.array(position).min(2)),
  operator: optional(text),
  owners: optional(z.array(text).min(1)),
  capacity: optional(
    z.strictObject({
      value: z.number().positive(),
      unit: text,
      basis: text,
      asOf: date,
      source: id,
    }),
  ),
  status: z.enum([
    'operating',
    'commissioning',
    'under-construction',
    'rehabilitation',
    'planned',
    'idle',
    'not-stated',
  ]),
  statusAsOf: optional(date),
  description: text,
  /** The first entry is the main source of the record. */
  evidence: z
    .array(
      z.strictObject({
        source: id,
        /** What the source says that the record relies on. */
        supports: text,
        /** The day the source reports on, when it is not the day of publication. */
        date: optional(date),
        locator: optional(text),
      }),
    )
    .min(1),
  /** Other records on the map that belong with this one. */
  related: optional(z.array(id).min(1)),
  lastVerified: date,
  reviewBy: date,
});

const choiceSchema = z.strictObject({
  id,
  label: text,
  /** What the choice means, for a reader who has to pick. */
  help: optional(text),
  /** "one" of the options applies, or "any" number of them, also none. */
  pick: z.enum(['one', 'any']),
  options: z.array(z.strictObject({ id, label: text })).min(1),
  /** The options to begin with: the smallest usual way to start, not a guess about the reader. */
  start: z.array(id),
});

/** Names an option of a choice. */
const optionSchema = z.strictObject({ choice: id, option: id });

export const routeSchema = z.strictObject({
  id,
  name: text,
  aliases: z.array(text),
  tier: text,
  promise: text,
  sector,
  /**
   * What the map shows for this route: an asset, a layer, "gas" for the gas layers, or "all".
   * Several of them stand in a list, the closest to the business first.
   */
  atlasTarget: z.union([id, z.array(id).min(2)], 'is not an id or a list of two or more ids'),
  /**
   * The sum of the allowances and published prices, in naira. Fees set by law are not in it. Left
   * out when the amount of such a cost is not known.
   */
  startup: optional(amountRange),
  workingCapital: optional(amountRange),
  workingCapitalBasis: optional(text),
  /** What a reader picks, because some costs are alternatives or come later. */
  choices: optional(z.array(choiceSchema).min(1)),
  costs: z
    .array(
      z.strictObject({
        id,
        label: text,
        basis: z.enum([
          /** A fee set by a regulator. The amount is in a fee table. */
          'statutory',
          'published-price',
          'assumption',
          /** The amount is not known. The note says whom to ask. */
          'quote',
        ]),
        low: optional(naira),
        high: optional(naira),
        fee: optional(feeRow.extend({ quantity: optional(z.int().positive()) })),
        source: optional(id),
        note: optional(text),
        /** The cost counts only when this option of a choice is picked. */
        when: optional(optionSchema),
        /** The regulator asks for it only in some cases. The note says when. */
        optional: optional(z.literal(true)),
        /** The permit whose text explains this fee, when the permit does not name the fee itself. */
        step: optional(id),
      }),
    )
    .min(1),
  /**
   * Payments that the law ties to the licence, while no document says whether a business of this
   * kind is charged. They are in no sum, and the page says so beside each one.
   */
  unconfirmed: optional(
    z
      .array(
        z.strictObject({
          id,
          /** What is paid, in the middle of a sentence: "environmental remediation fund". */
          name: text,
          /** Who would charge it. */
          authority: text,
          /** What a full year comes to for one licence. */
          yearly: z
            .strictObject({
              currency: z.enum(['NGN', 'USD']),
              low: z.int().positive(),
              high: z.int().positive(),
            })
            .refine(({ low, high }) => low <= high, 'the low amount is above the high amount'),
          note: text,
          /** It belongs to these options. Left out when it does not depend on a choice. */
          when: optional(z.array(optionSchema).min(1)),
          /** The page of this site that explains it. */
          link: siteLink,
          cites: z.array(cite).min(1),
        }),
      )
      .min(1),
  ),
  costNote: text,
  steps: z.array(z.strictObject({ id, title: text, text })).min(1),
  permits: z.array(
    z.strictObject({
      id,
      title: text,
      authority: text,
      text,
      /** The place of the permit in the sequence. */
      order: count,
      /** A licence, permit or certificate that the business stands on. The page names it first. */
      main: optional(z.literal(true)),
      /** The step belongs to these options. Left out when it does not depend on a choice. */
      when: optional(z.array(optionSchema).min(1)),
      /** It is asked for only in some cases. The title or the text says when. */
      optional: optional(z.literal(true)),
      validity: optional(text),
      /** Events of the calendar that come with this permit, such as its renewal. */
      dates: optional(z.array(id).min(1)),
      /** Where to apply. */
      apply: optional(url),
      fee: optional(feeRow),
      /** In place of "fee" when the class or the size decides which fee applies. */
      fees: optional(z.array(feeRow).min(2)),
      /** The page of this site that has more on the step, such as another business. */
      link: optional(siteLink),
      cites: z.array(cite).min(1),
    }),
  ),
  /** Plain reasons not to choose this route. */
  stopIf: optional(z.array(text).min(1)),
  /** Events of the calendar that apply to whoever runs this business, whatever is picked. */
  dates: optional(z.array(id).min(1)),
  sources: z.array(id).min(1),
  reviewedOn: date,
});

export const feeRowSchema = z.strictObject({
  id,
  group: text,
  item: text,
  /** Null when there is no single amount. Then the printed text says what applies. */
  amount: z.number().min(0).nullable(),
  currency: z.enum(['NGN', 'USD']),
  /** The amount as the schedule prints it. */
  printed: text,
  per: optional(text),
  /**
   * What each later year costs: this fee again, or the row that is paid in its place, such as the
   * fee for a renewal. Left out when no document says that it is paid every year.
   */
  everyYear: optional(z.union([z.literal('same-fee'), feeRow])),
  /** What the documents say about paying it again, when that is not once a year. */
  again: optional(text),
  /** The page or section of the schedule. */
  locator: text,
  note: optional(text),
});

/** Holds only the rows that another record refers to. */
export const feeTableSchema = z
  .strictObject({
    id,
    title: text,
    authority: text,
    source: id,
    status: z.enum(['in-force', 'start-date-unconfirmed']),
    effectiveOn: optional(date),
    retrievedOn: date,
    rows: z.array(feeRowSchema).min(1),
  })
  .refine(({ status, effectiveOn }) => (status === 'in-force') === (effectiveOn !== undefined), {
    path: ['effectiveOn'],
    error: 'goes with the status "in-force", and only with that status',
  });

export const termSchema = z.strictObject({
  id,
  term: text,
  aliases: z.array(text),
  category: z.enum([
    'production',
    'gas',
    'products',
    'units',
    'licensing',
    'fiscal',
    'institutions',
    'safety',
    'business',
    'data',
  ]),
  definition: text,
  example: optional(text),
  related: z.array(id),
  cites: z.array(cite).min(1),
});

export const guideSchema = z.strictObject({
  id,
  /** The guide this section belongs to. */
  guide: z.enum(['petroleum-industry-act', 'licensing-round', 'about', 'methods']),
  order: count,
  title: text,
  /** What people call its subject. The assistant finds the section by it. */
  aliases: optional(z.array(text).min(1)),
  summary: text,
  paragraphs: z.array(z.strictObject({ text, cites: z.array(cite) })).min(1),
  /** Rows of fee tables that the section speaks of. */
  fees: optional(z.array(feeRow).min(1)),
  related: optional(z.array(siteLink).min(1)),
  reviewedOn: date,
});

export const eventSchema = z
  .strictObject({
    id,
    title: text,
    /** What people call it. Two events may share a name, such as a yearly and a monthly return. */
    aliases: optional(z.array(text).min(1)),
    kind: z.enum(['publication', 'licensing', 'filing', 'levy']),
    date: optional(date),
    /** The last day of an event that takes several. */
    endDate: optional(date),
    /**
     * The day of an event that comes round every year. A rule that counts days has the number of
     * the day instead: the 90th is 31 March, and 30 March in a leap year.
     */
    yearly: optional(
      z.union(
        [dayOfYear, z.strictObject({ day: z.int().min(1).max(365) })],
        'is not a day of the year (MM-DD), or its number from 1 to 365 as { "day": 90 }',
      ),
    ),
    /**
     * The day of an event that comes round every quarter: 30 is its 30th day, and -30 is the day
     * that is 30 days before the next quarter begins.
     */
    quarterly: optional(
      z.strictObject({
        day: z
          .int()
          .min(-30)
          .max(30)
          .refine((day) => day !== 0, 'counts from 1, or back from -1'),
      }),
    ),
    /** The day of an event that comes round every month. A shorter month has it on its last day. */
    monthly: optional(z.strictObject({ day: z.int().min(1).max(31) })),
    /** With "before", the last safe day is the day before the date. */
    deadline: z.enum(['on', 'by', 'before']),
    /** How the date is set, in words, when it is not a fixed day. */
    rule: optional(text),
    /** Who has to act. */
    appliesTo: optional(text),
    /** The sections of the guide that explain the rule, the closest one first. */
    guide: optional(z.array(id).min(1)),
    /** The licensing round that the date belongs to, as its blocks name it. */
    round: optional(text),
    /**
     * What a company does on this date or by it. When several dates of a round have the same task,
     * it begins on the first of them and ends on the last. To renew has nothing to do with a round:
     * a permit, a licence or a certificate runs out.
     */
    task: optional(z.enum(['apply', 'bid', 'renew'])),
    certainty: z.enum(['confirmed', 'expected']),
    text,
    /** Rows of fee tables that the event speaks of. */
    fees: optional(z.array(feeRow).min(1)),
    cites: z.array(cite).min(1),
    reviewedOn: date,
  })
  .refine(
    ({ date, yearly, quarterly, monthly, rule }) => date ?? yearly ?? quarterly ?? monthly ?? rule,
    {
      path: ['date'],
      error: 'needs a date, a day of the year, the quarter or the month, or a rule',
    },
  )
  .refine(
    ({ date, yearly, quarterly, monthly }) =>
      [date, yearly, quarterly, monthly].filter((item) => item !== undefined).length < 2,
    {
      path: ['date'],
      error: 'takes the place of "yearly", "quarterly" and "monthly"; keep only one of them',
    },
  )
  .refine(({ date, endDate }) => endDate === undefined || (date !== undefined && date <= endDate), {
    path: ['endDate'],
    error: 'needs a date, and is not before it',
  })
  .refine(({ task, round }) => !task || (task === 'renew') === (round === undefined), {
    path: ['task'],
    error: 'needs the round that it belongs to, and "renew" belongs to none',
  });

export const blockSchema = z.strictObject({
  id,
  name: text,
  round: text,
  terrain: text,
  status: text,
  source: id,
  note: optional(text),
});

export const topicSchema = z.strictObject({
  id,
  label: text,
  aliases: z.array(text),
  /** Why the site does not cover the subject. */
  reason: text,
  /** The closest thing it does cover. */
  nearest: z
    .array(
      z.strictObject({
        label: text,
        to: z.union([siteLink, url], 'is not a page of this site or an https address'),
      }),
    )
    .min(1),
});

/** A national snapshot that is not a series of months. */
export const tableSchema = z
  .strictObject({
    id,
    title: text,
    shortTitle: text,
    group: text,
    aliases: z.array(text),
    source: id,
    release: id,
    /** The release of each row, in order, when they are not all from one file. */
    rowReleases: optional(z.array(id)),
    /** The day the figures describe, or the months they cover. */
    asOf: optional(date),
    covers: optional(months),
    description: text,
    method: optional(text),
    notes: z.array(text),
    /** The first column names the row. A share is a percentage. */
    columns: z
      .array(
        z.strictObject({
          id,
          label: text,
          type: z.enum(['text', 'number', 'share', 'year']),
          unit: optional(text),
          /** The figures repeat this series, so its source and its files count for them. */
          series: optional(id),
          /**
           * The releases that this column is from, when it is not from that of the table alone. A
           * column that the site works out from two of them names both.
           */
          releases: optional(z.array(id).min(1)),
        }),
      )
      .min(2),
    /** Null where the source gives no figure. */
    rows: z.array(z.array(z.union([text, z.number(), z.null()]))).min(1),
    /**
     * Set when the last row is the total of the rows above it, or the whole year of these months:
     * averages weighted by the days in each month, and percentages worked out from the averages.
     */
    lastRow: optional(z.enum(['total', 'year'])),
    checkedOn: date,
  })
  .refine(({ asOf, covers }) => (asOf === undefined) !== (covers === undefined), {
    path: ['asOf'],
    error: 'needs either a day (asOf) or the months it covers (covers), not both',
  });

/** Series that add up to another one in every month. */
export const balanceSchema = z.strictObject({
  id,
  title: text,
  total: id,
  parts: z.array(id).min(2),
  /** How far the sum of the parts may be from the total. A month passes when it meets either. */
  tolerance: z
    .strictObject({
      /** In the unit of the series. */
      absolute: optional(z.number().min(0)),
      /** As a fraction of the total: 0.001 is 0.1%. */
      relative: optional(z.number().min(0).max(0.1)),
    })
    .refine(({ absolute, relative }) => (absolute ?? relative) !== undefined, 'gives no limit'),
  /** Months in which the publisher's own figures do not add up. */
  exceptions: z.array(z.strictObject({ period, note: text })),
});

/** Something that changed on the site and that a reader would want to know. */
export const changeSchema = z
  .strictObject({
    /** The date and a few words: 2026-12-23-oil-history. */
    id,
    date,
    /** data: new figures. correction: a figure or text was wrong. content: guides, terms, map. */
    kind: z.enum(['data', 'correction', 'content', 'site']),
    title: text,
    text,
    links: optional(z.array(siteLink).min(1)),
  })
  .refine(({ id, date }) => id.startsWith(`${date}-`), {
    path: ['id'],
    error: 'does not start with the date of the change',
  });

/** A line in map units: the first point, then the steps to the others, "2741-6372 5-3 12 8". */
const mapLine = z.string().regex(/^-?\d+(?: \d+|-\d+)+$/, 'is not a line');
const mapPoint = z.tuple([z.int(), z.int()]);

/**
 * What lies under the marks of the map: the states, the land round the country and the distances
 * from the coast. `npm run ground` makes it; nobody edits it. A map unit is a small part of a degree
 * of latitude, x runs to the right and y down.
 */
export const groundSchema = z.strictObject({
  credit: text,
  madeFrom: z
    .array(
      z.strictObject({
        source: id,
        /** The file that the publisher or the package offers. */
        file: text,
        sha256: z.string().regex(/^[0-9a-f]{64}$/, 'is not a SHA-256 checksum'),
        /** What was taken from it, and what was changed. */
        use: text,
      }),
    )
    .min(1),
  /** The latitude at which the map is true to scale. */
  parallel: z.number(),
  unitsPerDegree: count,
  states: z.array(
    z.strictObject({
      id,
      /** In square map units. The names of large states are written first. */
      area: count,
      /** Where the name of the state has the most room. */
      at: mapPoint,
      /** The closed lines round the state, each from arcs. -1 is arc 0 from its end to its start. */
      border: z.array(z.array(z.int()).min(1)).min(1),
    }),
  ),
  arcs: z.array(mapLine),
  /** The land outside the country. It runs on under the states, which are drawn over it. */
  beyond: z.array(mapLine),
  /** Between other countries. */
  borders: z.array(mapLine),
  /** Everything up to so many kilometres from the coast, with the land behind it. */
  sea: z.array(z.strictObject({ km: count, outline: mapLine })),
  names: z.array(
    z.strictObject({
      name: text,
      kind: z.enum(['country', 'water']),
      /** Where the name may stand. The first place with room is taken. */
      at: z.array(mapPoint).min(1),
    }),
  ),
});

// ---------- Where the files are ----------

/** Folders of data/ that hold one record per file. The name of the file is the id. */
export const folders = {
  sources: sourceSchema,
  releases: releaseSchema,
  series: seriesSchema,
  assets: assetSchema,
  routes: routeSchema,
  fees: feeTableSchema,
  glossary: termSchema,
  guide: guideSchema,
  calendar: eventSchema,
  blocks: blockSchema,
  topics: topicSchema,
  tables: tableSchema,
  balances: balanceSchema,
  changes: changeSchema,
};

/** Files of data/ that hold a list of records. */
export const lists = { states: stateSchema, layers: layerSchema };

export type Site = z.infer<typeof siteSchema>;
export type State = z.infer<typeof stateSchema>;
export type Layer = z.infer<typeof layerSchema>;
export type Boundary = z.infer<typeof boundarySchema>;
export type Boundaries = z.infer<typeof boundariesSchema>;
export type Ground = z.infer<typeof groundSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type Release = z.infer<typeof releaseSchema>;
export type Observation = z.infer<typeof observationSchema>;
export type AnnualFigure = z.infer<typeof annualFigureSchema>;
export type Series = z.infer<typeof seriesSchema>;
export type Asset = z.infer<typeof assetSchema>;
export type Route = z.infer<typeof routeSchema>;
export type FeeTable = z.infer<typeof feeTableSchema>;
export type FeeRow = z.infer<typeof feeRowSchema>;
export type Term = z.infer<typeof termSchema>;
export type Guide = z.infer<typeof guideSchema>;
export type Event = z.infer<typeof eventSchema>;
export type Block = z.infer<typeof blockSchema>;
export type Topic = z.infer<typeof topicSchema>;
export type Table = z.infer<typeof tableSchema>;
export type Balance = z.infer<typeof balanceSchema>;
export type Change = z.infer<typeof changeSchema>;

type Records = { [Name in keyof typeof folders]: z.infer<(typeof folders)[Name]>[] } & {
  [Name in keyof typeof lists]: z.infer<(typeof lists)[Name]>[];
};

/** Everything in data/. The records of a folder are in order of id. */
export interface Data extends Records {
  site: Site;
  boundary: Boundary;
  boundaries: Boundaries;
  ground: Ground;
}
