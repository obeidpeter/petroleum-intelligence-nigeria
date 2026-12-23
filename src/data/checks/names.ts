import { fileOf, type Folder, type Parsed, type Report } from './shared.ts';

/** Two records of a kind must not share a name, because the assistant looks records up by name. */
export function checkNames(data: Parsed, report: Report) {
  const check = <Item extends { id: string; aliases: string[] }>(
    items: Item[],
    placeOf: (item: Item) => [file: string, field: string],
    namesOf: (item: Item) => string[],
  ) => {
    const owners = new Map<string, Item>();
    for (const item of items) {
      const place = placeOf(item);
      const aliases = item.aliases.map((alias) => alias.toLowerCase());
      for (const alias of new Set(aliases.filter((name, at) => aliases.indexOf(name) !== at)))
        report(...place, `"${alias}" is listed twice`);
      const names = namesOf(item).map((name) => name.toLowerCase());
      for (const name of new Set([...names, ...aliases])) {
        const owner = owners.get(name);
        if (!owner) {
          owners.set(name, item);
          continue;
        }
        // Either record may be the one to change, so both are named.
        report(...place, `"${name}" is also a name of ${owner.id}`);
        report(...placeOf(owner), `"${name}" is also a name of ${item.id}`);
      }
    }
  };
  const inFolder =
    (folder: Folder) =>
    (item: { id: string }): [string, string] => [fileOf(folder, item), 'aliases'];
  check(data.series, inFolder('series'), ({ name, shortName }) => [name, shortName]);
  check(data.tables, inFolder('tables'), ({ title, shortTitle }) => [title, shortTitle]);
  check(data.assets, inFolder('assets'), ({ name }) => [name]);
  check(data.routes, inFolder('routes'), ({ name }) => [name]);
  check(data.glossary, inFolder('glossary'), ({ term }) => [term]);
  check(data.topics, inFolder('topics'), ({ label }) => [label]);
  check(
    data.states,
    ({ id }) => ['states.json', id],
    ({ name, boundaryName }) => [name, boundaryName],
  );
}
