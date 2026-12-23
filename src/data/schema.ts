// What each file in data/ may hold. Only the build, the scripts and the tests run this code. The
// worker and the browser use the types, through src/shared/types.ts, and never load zod.
import { z } from 'zod';
import { isId } from '../shared/ids.ts';
import { isPeriod } from '../shared/periods.ts';

// ---------- Building blocks ----------

const hasTag = (value: string) => /<\s*[a-z/!?]/i.test(value);

/** Plain text on one line. Every other string below allows fewer characters than this. */
const text = z
  .string()
  .min(1, 'is empty')
  .refine((value) => !hasTag(value), 'contains an HTML tag; use plain text')
  .refine((value) => value === value.trim(), 'starts or ends with a space')
  .refine((value) => !/\p{Cc}/u.test(value), 'contains a line break or control character');

export const id = z.string().refine(isId, 'is not an id (lower-case words joined by hyphens)');
export const date = z.iso.date('is not a date (YYYY-MM-DD)');
const period = z.string().refine(isPeriod, 'is not a month (YYYY-MM)');
const url = z
  .string()
  .refine(
    (value) => /^https:\/\/[^\s<>"'`\\]+$/.test(value) && URL.canParse(value),
    'is not an https address',
  );

/** Letters, spaces and hyphens. Names of states are matched against questions. */
const placeName = z
  .string()
  .regex(/^[A-Za-z]+([ -][A-Za-z]+)*$/, 'may hold letters, spaces and hyphens only');

const optional = z.exactOptional;
const count = z.int().min(0);
const position = z.tuple([z.number(), z.number()]);

const naira = z.int('is not a whole number of naira').min(0);
const lowToHigh = ({ low, high }: { low: number; high: number }) => low <= high;
const lowAboveHigh = 'the low amount is above the high amount';
const amountRange = z.strictObject({ low: naira, high: naira }).refine(lowToHigh, lowAboveHigh);

export const zones = [
  'north-central',
  'north-east',
  'north-west',
  'south-east',
  'south-south',
  'south-west',
] as const;
const zone = z.enum(zones);
const sector = z.enum(['Upstream', 'Midstream', 'Downstream']);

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
  /** The publication date in words. publishedOn is the same as a date, when there is one. */
  published: text,
  publishedOn: optional(date),
  period: optional(text),
  geography: optional(text),
  units: optional(text),
  method: optional(text),
  gaps: text,
  coverage: optional(text),
  frequency: optional(text),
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
    status: z.enum(['ok', 'dead', 'unreachable']),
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
  covers: z
    .strictObject({ from: period, to: period })
    .refine(({ from, to }) => from <= to, 'ends before it starts'),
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
  /** How many days after the end of a month its figure usually appears. */
  cadence: z.strictObject({ lagDays: count }),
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
        source: optional(id),
        name: text,
        url,
        period: text,
        date: date.nullable(),
        supports: text,
      }),
    )
    .min(1),
  lastVerified: date,
  reviewBy: date,
});

export const routeSchema = z.strictObject({
  id,
  name: text,
  aliases: z.array(text),
  tier: text,
  promise: text,
  sector,
  /** What the map shows for this route: an asset, a layer, "gas" for the gas layers, or "all". */
  atlasTarget: id,
  /** The sum of the costs, in naira. */
  startup: amountRange,
  workingCapital: amountRange,
  costs: z
    .array(
      z
        .strictObject({
          id,
          label: text,
          low: naira,
          high: naira,
          basis: z.enum(['statutory', 'published-price', 'assumption']),
          source: optional(id),
          note: optional(text),
        })
        .refine(lowToHigh, lowAboveHigh),
    )
    .min(1),
  workingCapitalBasis: text,
  costNote: text,
  steps: z.array(z.strictObject({ id, title: text, text })).min(1),
  permits: z.array(
    z.strictObject({
      id,
      title: text,
      authority: text,
      text,
      /** A row of a fee table, so that the amount is kept in one place. */
      fee: optional(z.strictObject({ table: id, row: id })),
      source: id,
    }),
  ),
  sources: z.array(id).min(1),
  reviewedOn: date,
});

export const feeTableSchema = z.strictObject({
  id,
  title: text,
  authority: text,
  source: id,
  effectiveOn: optional(date),
  retrievedOn: date,
  currency: z.literal('NGN'),
  rows: z
    .array(
      z.strictObject({
        id,
        group: text,
        item: text,
        amount: z.number().min(0).nullable(),
        per: optional(text),
        note: optional(text),
      }),
    )
    .min(1),
});

export const termSchema = z.strictObject({
  id,
  term: text,
  aliases: z.array(text),
  category: text,
  definition: text,
  related: z.array(id),
  sources: z.array(id).min(1),
});

export const guideSchema = z.strictObject({
  id,
  /** The guide this section belongs to. */
  guide: id,
  order: count,
  title: text,
  summary: text,
  paragraphs: z
    .array(z.strictObject({ text, cites: z.array(z.strictObject({ source: id, locator: text })) }))
    .min(1),
  reviewedOn: date,
});

export const eventSchema = z
  .strictObject({
    id,
    title: text,
    kind: z.enum(['publication', 'licensing', 'filing', 'levy']),
    date: optional(date),
    /** How the date is set when it recurs, in words. */
    rule: optional(text),
    certainty: z.enum(['confirmed', 'expected']),
    text,
    source: id,
    reviewedOn: date,
  })
  .refine((event) => event.date ?? event.rule, { path: ['date'], error: 'needs a date or a rule' });

export const blockSchema = z.strictObject({
  id,
  name: text,
  round: text,
  terrain: text,
  basin: text,
  areaSqKm: optional(z.number().positive()),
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
  /** The closest thing it does cover. A link is a page of this site or an https address. */
  nearest: z
    .array(
      z.strictObject({
        label: text,
        href: z.union(
          [z.string().regex(/^#[a-z0-9-]+(\/[a-z0-9-]+)*$/), url],
          'is not a page of this site or an https address',
        ),
      }),
    )
    .min(1),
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
};

/** Files of data/ that hold a list of records. */
export const lists = { states: stateSchema, layers: layerSchema };

export type Site = z.infer<typeof siteSchema>;
export type State = z.infer<typeof stateSchema>;
export type Layer = z.infer<typeof layerSchema>;
export type Boundary = z.infer<typeof boundarySchema>;
export type Boundaries = z.infer<typeof boundariesSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type Release = z.infer<typeof releaseSchema>;
export type Observation = z.infer<typeof observationSchema>;
export type Series = z.infer<typeof seriesSchema>;
export type Asset = z.infer<typeof assetSchema>;
export type Route = z.infer<typeof routeSchema>;
export type FeeTable = z.infer<typeof feeTableSchema>;
export type Term = z.infer<typeof termSchema>;
export type Guide = z.infer<typeof guideSchema>;
export type Event = z.infer<typeof eventSchema>;
export type Block = z.infer<typeof blockSchema>;
export type Topic = z.infer<typeof topicSchema>;

type Records = { [Name in keyof typeof folders]: z.infer<(typeof folders)[Name]>[] } & {
  [Name in keyof typeof lists]: z.infer<(typeof lists)[Name]>[];
};

/** Everything in data/. The records of a folder are in order of id. */
export interface Data extends Records {
  site: Site;
  boundary: Boundary;
  boundaries: Boundaries;
}
