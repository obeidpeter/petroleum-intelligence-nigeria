import { allKinds, namedKinds, recordsOf } from '../../shared/kinds.ts';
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
  checkTopics(data, report);
}

/** A topic says that the site does not cover a subject, so no figures may go by its name. */
function checkTopics(data: Parsed, report: Report) {
  const subjects = new Map(
    recordsOf(data, 'topic').flatMap(({ id, names, aliases }) =>
      [...names, ...aliases].map((name) => [name.toLowerCase(), id] as const),
    ),
  );
  for (const kind of ['measure', 'table'] as const)
    for (const { id, names, aliases } of recordsOf(data, kind))
      for (const name of new Set([...names, ...aliases].map((item) => item.toLowerCase()))) {
        const topic = subjects.get(name);
        if (topic)
          report(
            `topics/${topic}.json`,
            'aliases',
            `"${name}" is also a name in ${namedKinds[kind].from}/${id}.json, so the site covers it; correct or remove the topic`,
          );
      }
}
