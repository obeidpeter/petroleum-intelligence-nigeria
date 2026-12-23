import { allKinds, recordsOf } from '../../shared/kinds.ts';
import { folders } from '../schema.ts';
import type { Parsed, Report } from './shared.ts';

/** Two records of a kind must not share a name, because the assistant looks records up by name. */
export function checkNames(data: Parsed, report: Report) {
  for (const [kind, { from, mayRepeat }] of allKinds) {
    if (mayRepeat) continue;
    const placeOf = (id: string): [file: string, field: string] =>
      from in folders ? [`${from}/${id}.json`, 'aliases'] : [`${from}.json`, id];
    const owners = new Map<string, string>();
    for (const { id, names, aliases } of recordsOf(data, kind)) {
      const lower = aliases.map((alias) => alias.toLowerCase());
      for (const alias of new Set(lower.filter((name, at) => lower.indexOf(name) !== at)))
        report(...placeOf(id), `"${alias}" is listed twice`);
      for (const name of new Set([...names.map((item) => item.toLowerCase()), ...lower])) {
        const owner = owners.get(name);
        if (!owner) {
          owners.set(name, id);
          continue;
        }
        // Either record may be the one to change, so both are named.
        report(...placeOf(id), `"${name}" is also a name of ${owner}`);
        report(...placeOf(owner), `"${name}" is also a name of ${id}`);
      }
    }
  }
}
