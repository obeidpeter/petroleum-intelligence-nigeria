// What a record says beyond what a map needs to draw it. A page has this for the record that it
// opens with. For another one the browser loads its file, which src/data/publish/map/ writes.
import type { DeepReadonly, Entity } from './types.ts';

/** The address of the file with the details of one record. */
export const recordFile = (id: string): `/${string}` => `/data/v1/map/records/${id}.json`;

/** A source as a line names it. */
export interface NamedSource {
  id: string;
  name: string;
  url: string;
  /** What the last check of the address found. */
  link: Entity.Source['link']['status'];
}

export interface RecordDetails {
  description: string;
  /** The day for which a source reports the status. */
  statusAsOf?: string;
  /** How the place of the mark was chosen. */
  precisionNote: string;
  owners?: readonly string[];
  capacity?: { value: number; unit: string; basis: string; asOf: string; source: NamedSource };
  /** The first one is the main source of the record. */
  evidence: readonly (NamedSource & { supports: string; date?: string; locator?: string })[];
}

/** `sourceOf` finds a source by its id. */
export function toRecordDetails(
  {
    description,
    statusAsOf,
    precisionNote,
    owners,
    capacity,
    evidence,
  }: DeepReadonly<Entity.Asset>,
  sourceOf: (id: string) => Pick<DeepReadonly<Entity.Source>, 'id' | 'shortLabel' | 'url' | 'link'>,
): RecordDetails {
  const nameSource = (source: string): NamedSource => {
    const { id, shortLabel, url, link } = sourceOf(source);
    return { id, name: shortLabel, url, link: link.status };
  };
  return {
    description,
    ...(statusAsOf ? { statusAsOf } : {}),
    precisionNote,
    ...(owners ? { owners } : {}),
    ...(capacity ? { capacity: { ...capacity, source: nameSource(capacity.source) } } : {}),
    evidence: evidence.map(({ source, supports, date, locator }) => ({
      ...nameSource(source),
      supports,
      ...(date ? { date } : {}),
      ...(locator ? { locator } : {}),
    })),
  };
}
