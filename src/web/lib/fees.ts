// What every page that names a fee needs: its place on the page with the fee tables, its rate in
// words, and what the schedule prints beside the amount.
import type { FeeName } from '../../shared/costs.ts';
import type { RecordOf } from './site.ts';
import { simplify } from './words.ts';

type FeeRow = RecordOf<'fees'>['rows'][number];

/** The place of a row: <SiteLink to="fees" place={feePlace({ table, row })}>. */
export const feePlace = ({ table, row }: FeeName): string => `${table}-${row}`;

/** "for each 2,500 litres", to stand after an amount. */
export const writeRate = (per: string): string =>
  per === 'year' || per === 'annum' ? 'for one year' : `for each ${per.replace(/\bN(?=\d)/g, '₦')}`;

/** The words of a text in small letters, and each amount as one number without its currency. */
export const toWords = (text: string): string[] =>
  simplify(
    text
      .replace(/(\d)[,\s](?=\d{3}(?!\d))/g, '$1')
      .replace(/(?:₦|\bNGN|\bUSD|\bUS\$|\$|\bN)\s*(?=\d)/gi, ' '),
  ).split(' ');

/** Words that a schedule puts around an amount and a rate. "P.a" is "per annum". */
const around = new Set(
  'for each every per a an of the or it p annum attract subsequently ngn usd'.split(' '),
);
const spelled = (word: string) => word.replace(/^liter$/, 'litre');

/**
 * What the schedule prints beside the amount and its rate, when the row does not say it already:
 * "or its NGN equivalent" for "USD 1 or its NGN equivalent per 2,500 litres".
 */
export function printedBeside({ item, amount, per, printed, note }: FeeRow): string | undefined {
  if (amount === null) return printed;
  const told = new Set([String(amount), item, per ?? '', note ?? ''].flatMap(toWords).map(spelled));
  const isNew = (word: string) => !told.has(spelled(word)) && !around.has(word);
  if (!toWords(printed).some(isNew)) return undefined;
  const [start] = /^(?:NGN|USD|₦|N)\s*[\d.,]*\d\s+/.exec(printed) ?? [''];
  // Without its amount at the start, the text is a sentence of its own and stays whole.
  return start
    ? printed
        .slice(start.length)
        .replace(per ? ` per ${per}` : '', '')
        .replace(/\.$/, '')
    : printed;
}
