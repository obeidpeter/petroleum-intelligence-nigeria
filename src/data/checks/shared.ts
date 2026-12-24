// What every check works with: the records that could be read, their ids, and a way to report.
import type { Data, folders, lists } from '../schema.ts';

/** Names a problem by its file and field. The field is empty when the whole file is meant. */
export type Report = (file: string, field: string, message: string) => void;

export type Folder = keyof typeof folders;
export type Kind = Folder | keyof typeof lists;

/** The ids of every record, also of those that could not be read. */
export type Ids = Record<Kind, Set<string>>;

type SingleFiles = 'site' | 'boundary' | 'boundaries' | 'ground';

/** What could be read. A record with a problem is left out, but its id is still known. */
export type Parsed = Omit<Data, SingleFiles> & Partial<Pick<Data, SingleFiles>>;

export const fileOf = (folder: Folder, { id }: { id: string }) => `${folder}/${id}.json`;

/** Reports each value that comes up more than once, at every place but the first. */
export function checkUnique<Value>(
  values: readonly Value[],
  report: (index: number, value: Value) => void,
) {
  values.forEach((value, index) => {
    if (values.indexOf(value) !== index) report(index, value);
  });
}

export function groupBy<Item>(items: readonly Item[], keyOf: (item: Item) => string) {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
