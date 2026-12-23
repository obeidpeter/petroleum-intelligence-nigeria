// The types of the records in data/ come from the schemas and carry no code: Entity.Asset, for
// example. The types without "Entity" describe /data/public.json, which has an older shape.
export type * as Entity from '../data/schema.ts';
import type { Data, Source as SourceRecord } from '../data/schema.ts';

/**
 * Everything in data/ except the shapes of the states and the notes of whoever checks the terms of
 * a source. The pages and the new assistant read it.
 */
export type SiteData = Omit<Data, 'boundaries' | 'sources'> & { sources: SiteSource[] };

type SiteSource = Omit<SourceRecord, 'terms'> & { terms: SourceTerms };
type TermsRecord = SourceRecord['terms'];

/**
 * What a source allows. `statement` is there for readers only with the status "stated", in the
 * publisher's own words. Otherwise the file in data/ has a note there, and SiteData leaves it out.
 */
export type SourceTerms = Omit<TermsRecord, 'status' | 'statement'> &
  (
    | { status: 'stated'; statement: string }
    | { status: Exclude<TermsRecord['status'], 'stated'>; statement?: string }
  );

/** The same, with nothing in it that can be changed: no push(), no sort(), no new value. */
export type DeepReadonly<Value> = Value extends readonly (infer Item)[]
  ? readonly DeepReadonly<Item>[]
  : Value extends object
    ? { readonly [Name in keyof Value]: DeepReadonly<Value[Name]> }
    : Value;

/** The published dataset, as the worker serves it at /data/public.json. */
export interface Dataset {
  checkedOn: string;
  metrics: Record<string, Metric>;
  stateNames: string[];
  glossary: GlossaryEntry[];
  reconciliation: string;
  sources: Record<string, Source>;
  founders: Founders;
  gis: Gis;
}

export interface Metric {
  name: string;
  unit: string;
  source: string;
  description: string;
  geography: string;
  rows: Observation[];
}

export type ObservationStatus = 'reported' | 'provisional' | 'revised' | 'missing';

export interface Observation {
  period: string;
  value: number | null;
  status: ObservationStatus;
  /** Set when this row comes from another source than the rest of the series. */
  source?: string;
  revisionNote?: string;
}

/** An observation with a figure. */
export interface PublishedObservation extends Observation {
  value: number;
}

export interface GlossaryEntry {
  term: string;
  keywords: string[];
  definition: string;
  sources: string[];
}

export interface Source {
  title: string;
  publisher: string;
  url: string;
  catalogue?: string;
  published: string;
  period: string;
  geography: string;
  units: string;
  method: string;
  gaps: string;
  reuse: string;
  frequency: string;
}

export interface Founders {
  estimate_as_of: string;
  estimate_method: string;
  sources: Record<string, GuidanceSource>;
  routes: BusinessRoute[];
}

export interface GuidanceSource {
  title: string;
  url: string;
  date: string;
  coverage: string;
  caveat: string;
}

export type Range = [low: number, high: number];

export interface BusinessRoute {
  id: string;
  name: string;
  capital: string;
  promise: string;
  startup_ngn: Range;
  working_capital_ngn: Range;
  startup_items_m_ngn: [name: string, low: number, high: number][];
  working_capital_basis: string;
  target_customers: string;
  equipment_and_partners: string;
  regulation: string;
  safety: string;
  validation: string;
  launch: string;
  first_customer: string;
  intelligence_link: string;
  source_ids: string[];
  cost_basis_note: string;
  /** What the map shows for this route: an asset, a layer, "gas" for the gas layers, or "all". */
  atlas_target: string;
}

export interface Gis {
  checkedOn: string;
  boundary: BoundaryRecord;
  coverage: string;
  layers: Layer[];
  assets: Asset[];
}

export interface BoundaryRecord {
  name: string;
  publisher: string;
  vintage: string;
  release: string;
  unitCount: number;
  boundaryId: string;
  license: string;
  licenseUrl: string;
  url: string;
  sourceDownload: string;
  localFile: string;
  adaptations: string;
  credit: string;
}

export interface Layer {
  id: string;
  label: string;
  singular: string;
  /** Six hexadecimal digits after a hash sign. */
  colour: string;
}

export type Position = [longitude: number, latitude: number];

export interface Asset {
  id: string;
  name: string;
  layer: string;
  sector: string;
  geography: string;
  states: string[];
  precision: string;
  point: Position;
  route?: Position[];
  description: string;
  sourcePeriod: string;
  sourceDate: string | null;
  sourceName: string;
  url: string;
  sourceLinks?: { sourceName: string; url: string; supports: string }[];
}

/** State boundaries, as the worker serves them at /data/nigeria-adm1.geojson. */
export interface Boundaries {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    properties: { name: string };
    geometry:
      | { type: 'Polygon'; coordinates: Position[][] }
      | { type: 'MultiPolygon'; coordinates: Position[][][] };
  }[];
}

/** What the assistant returns, as the worker serves it at /api/ask. */
export interface Answer {
  title: string;
  lines: AnswerLine[];
  sources: AnswerSource[];
  /** The series the answer is about. */
  metric?: string;
  periods?: string[];
  chart?: boolean;
  /** The atlas view to offer: a layer id or "all". */
  atlas?: string;
}

export interface AnswerLine {
  type: string;
  text: string;
}

export interface AnswerSource {
  title: string;
  url: string;
  period: string;
}
