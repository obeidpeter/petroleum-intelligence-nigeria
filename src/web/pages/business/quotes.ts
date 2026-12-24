// The prices that a reader has been quoted. They stay in the browser: the address holds them after
// the "#", which no browser sends to a server.
import { addUp, type Amount } from '../../../shared/costs.ts';
import { formatNumber } from '../../../shared/format.ts';
import { readAmount } from '../../lib/amounts.ts';

/** What stands in each field, as it was typed, by the id of the cost. */
export type Quotes = Readonly<Record<string, string>>;

const start = '#quotes=';

/** "#quotes=land:2500000,power:300000" */
export function writeQuotes(quotes: Quotes): string {
  const parts = Object.entries(quotes).flatMap(([id, text]) => {
    const amount = readAmount(text);
    return amount === undefined ? [] : `${id}:${amount}`;
  });
  return parts.length ? start + parts.join(',') : '';
}

/** Reads the same again. What it does not understand is left out: anyone can write a link. */
export function readQuotes(hash: string): Quotes {
  if (!hash.startsWith(start)) return {};
  return Object.fromEntries(
    hash
      .slice(start.length)
      .split(',')
      .flatMap((part) => {
        const [, id, text = ''] = /^([a-z\d-]+):([\d.]+)$/.exec(part) ?? [];
        const amount = readAmount(text);
        return id && amount !== undefined ? [[id, withCommas(amount)]] : [];
      }),
  );
}

const withCommas = (amount: number) => formatNumber(amount, Number.isInteger(amount) ? 0 : 2);

export interface QuoteSum {
  /** The fees and the quotes together, one for each currency. */
  totals: Amount[];
  /** How many fields hold no amount yet. */
  missing: number;
}

/** Adds the quotes of these costs to the fees. A field without a number adds nothing. */
export function withQuotes(
  ids: readonly string[],
  quotes: Quotes,
  fees: readonly Amount[],
): QuoteSum {
  const amounts = ids.flatMap((id) => readAmount(quotes[id] ?? '') ?? []);
  const lines = amounts.map((amount) => ({
    amount: { currency: 'NGN' as const, low: amount, high: amount },
  }));
  return {
    totals: addUp([...fees.map((amount) => ({ amount })), ...lines]),
    missing: ids.length - amounts.length,
  };
}
