// Finds a single place, licence or company in a text. The terms of most publishers allow totals and
// shares, but no figure for one of these.
import type { Asset, Block, State } from '../schema.ts';

/** Lower-case words with single spaces, without accents and signs. */
const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** What a name may end in: "Bonny Oil and Gas Terminal" is also known as Bonny. */
const endings =
  /( (state|crude|oil|gas|and|export|onshore|offshore|deepwater|floating|production|vessel|marginal|modular|power|independent|terminal|depot|refinery|field|plant|station|pipeline|platform|project|fpso|fso|unit|blend|limited|plc))+$/;
/** Without its ending, a name may be a word that every text may have. */
const common =
  /^(nigerian?|(west )?african?|north|south|east|west|central|national|\w{1,2}|[\d ]+)$/;
/** Names of regions, basins and crude grades that hold the name of a state or a terminal. */
const regions = /\b(niger delta|\w+ (basin|trough)|bonny light)\b/g;

const licenceNumber = /\b((oml|opl|pml|ppl|pel|pdl)s? ?\d|(lease|licen[cs]e)s?( (no|number))? \d)/;
const company = /\b(ltd|plc|llc)\b|\blimited$/;

interface Places {
  states: readonly State[];
  assets: readonly Asset[];
  blocks: readonly Block[];
}

/** Returns a function that gives what a text names, such as "Rivers", or undefined. */
export function findSingles({ states, assets, blocks }: Places) {
  const singles = new Map<string, string>();
  const add = (name: string) => {
    const full = plain(name);
    const short = plain(name.replace(/\(.*?\)/g, '')).replace(endings, '');
    singles.set(full, name);
    if (short && !common.test(short) && !singles.has(short)) singles.set(short, name);
  };
  for (const { name, aliases, boundaryName } of states)
    [name, boundaryName, ...aliases].forEach(add);
  for (const { name, aliases } of assets) [name, ...aliases].forEach(add);
  for (const { name } of blocks) add(name);
  const longest = Math.max(0, ...[...singles.keys()].map((name) => name.split(' ').length));

  return (text: string): string | undefined => {
    const all = plain(text);
    if (licenceNumber.test(all) || company.test(all)) return text;
    const words = all.replace(regions, ' ').split(/ +/);
    for (let from = 0; from < words.length; from++)
      for (let to = Math.min(words.length, from + longest); to > from; to--) {
        const name = singles.get(words.slice(from, to).join(' '));
        if (name !== undefined) return name;
      }
    return undefined;
  };
}
