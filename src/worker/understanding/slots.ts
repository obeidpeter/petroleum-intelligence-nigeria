// Match whole, unambiguous names in the current snapshot. No entity ID or date
// comes from the model. A shared alias is never resolved by record order.
import type { Context } from '../../assistant/contract.ts';
import type { SiteData } from '../../shared/types.ts';
import { isPeriod, monthNames, periodRange } from '../../shared/periods.ts';

const normal = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .replace(/[‐‑–—,-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The words of a text as cleanQuestion() leaves them. */
export const wordsOf = (text: string) =>
  normal(text.replace(/%/g, ' percent ')).split(' ').filter(Boolean);

// Terminal punctuation is not part of the last word in either reader.
// Preserve internal punctuation so that a second question is never silently joined.
export const sentence = (text: string) => text.trim().replace(/[?.!]+$/, '');

export function cleanQuestion(raw: string) {
  const q = normal(
    sentence(raw).replace(
      /\b(19[5-9]\d|20\d\d)-(0[1-9]|1[0-2])\b/g,
      (_, year: string, month: string) => monthNames[Number(month) - 1] + ' ' + year,
    ),
  )
    .replace(/%/g, ' percent ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!q || q.length > 420 || /[^a-z0-9 /]/.test(q) || q.split(' ').length > 53) return;
  // Literal placeholders and instructions must not look like grounded slots.
  if (
    /\b(metric|facility|venture|tariff|entry|period|instead|ignore|except|confidential|restricted|private|unpublished|secret|never|not|forecast|predict|projection|estimated for|due to|because|today)\b/.test(
      q,
    )
  )
    return;
  return q;
}
type Kind = 'entry' | 'metric' | 'venture' | 'facility';
const extra: Record<string, string[]> = {
  combined: [
    'oil and condensate together',
    'crude and condensate together',
    'oil including condensate',
    'crude including condensate',
    'crude oil including condensate',
    'including condensate',
    'including condensates',
    'oil with condensate',
    'crude oil with condensate',
    'crude with condensate',
    'oil including condensates',
    'crude oil including condensates',
    'crude oil plus condensate',
    'oil and condensates',
    'oil inclusive of condensates',
    'oil production including condensate',
    'oil production total including condensate',
    'crude oil production including condensate',
    'crude output including condensate',
    'oil plus condensate',
    'crude plus condensates',
    'oil inclusive of condensate',
    'oil output including condensate',
    'crude and condensates',
    'crude oil and condensates',
  ],
  crude: [
    'oil excluding condensate',
    'excluding condensate',
    'excluding condensates',
    'without condensate',
    'crude excluding condensate',
    'crude oil without condensate',
    'oil without condensate',
    'crude production excluding condensate',
    'crude oil alone',
    'crude oil only',
    'crude without condensates',
    'crude output',
    'oil excluding condensates',
    'crude oil excluding condensates',
    'crude without condensate',
    'crude oil production excluding condensate',
    'oil production excluding condensate',
    'crude oil',
  ],
  'crude-to-refineries': [
    'crude did refineries receive',
    'crude oil did refineries receive',
    'crude did nigerian refineries receive',
    'crude was delivered to refineries',
    'crude was received by refineries',
  ],
  'rigs-active': [
    'active rig count',
    'rigs were active',
    'rigs in operation',
    'rigs were in operation',
    'rigs were working',
    'rigs were operating',
    'rigs working',
    'operating rigs',
  ],
  'rigs-standby': [
    'standby rig count',
    'rigs were on standby',
    'rigs were standing by',
    'rigs on stand by',
    'rigs were on stand by',
    'rigs standing by',
    'standby rigs',
  ],
  'rigs-stacked': ['rigs were stacked', 'stacked rig count'],
  'rigs-moving': [
    'rigs were moving',
    'rigs were in transit',
    'rigs were on the move',
    'moving rig count',
  ],
  'petrol-supply': ['petrol was supplied', 'pms was supplied', 'petrol supplied', 'pms supplied'],
  'diesel-supply': ['diesel was supplied', 'ago was supplied', 'diesel supplied', 'ago supplied'],
  'petrol-consumption': ['pms was trucked out', 'petrol was trucked out', 'pms truck out'],
  'petrol-supply-domestic': [
    'our petrol came from nigerian refineries',
    'petrol came from nigerian refineries',
  ],
  'gas-flared': ['gas was flared', 'gas did nigeria flare', 'gas burnt off', 'gas burned off'],
  'gas-utilised': ['gas was utilised', 'gas was utilized', 'utilized gas', 'gas utilized'],
  'gas-field-use': ['gas used in the field', 'gas for field use'],
  'gas-associated': ['associated gas was produced', 'associated gas production', 'associated gas'],
  'gas-nonassociated': [
    'non associated gas was produced',
    'non associated gas production',
    'non associated gas',
  ],
  'gas-to-power': [
    'gas delivered to power plants',
    'gas went to power stations',
    'gas supplied to power stations',
    'gas was delivered to power plants',
    'gas sent to power plants',
    'gas for power generation',
    'gas for electricity generation',
    'gas went to power plants',
  ],
  'gas-to-industry': [
    'gas went to gas based industries',
    'gas was supplied to gas based industries',
    'gas supplied to gas based industries',
    'gas delivered to gas based industries',
  ],
  'gas-to-commercial': ['gas went to commercial users', 'gas delivered to commercial users'],
  'gas-exports': ['gas was exported', 'exported gas'],
  domestic: ['gas sold domestically', 'gas sales to domestic buyers'],
  gas: [
    'gas did nigeria produce',
    'gas did we produce',
    'natural gas output',
    'gas was produced',
    'gas output',
  ],
  'price-crude': [
    'bonny light price',
    'one barrel of bonny light',
    'a barrel of bonny light',
    'bonny light crude per barrel',
    'bonny light per barrel',
    'price of bonny light',
    'bonny light crude price',
    'price of bonny light crude',
    'price of bonny light crude oil',
  ],
  'petrol-stock-days': [
    'petrol sufficiency',
    'pms sufficiency',
    'petrol stock cover',
    'petrol in stock',
    'pms in stock',
    'pms stock cover',
    'petrol cover',
  ],
  'diesel-stock-days': [
    'diesel sufficiency',
    'ago sufficiency',
    'diesel stock cover',
    'diesel in stock',
    'ago stock cover',
    'diesel cover',
  ],
  'lpg-stock-days': ['lpg stock cover', 'cooking gas stock cover'],
  'aviation-fuel-stock-days': [
    'jet fuel stock cover',
    'jet fuel in stock',
    'aviation fuel in stock',
    'atk in stock',
    'aviation fuel stock cover',
    'atk stock cover',
  ],
};

class Names {
  private byName = new Map<string, string | null>();
  private longest = 0;
  add(id: string, names: readonly string[]) {
    for (const text of names) {
      const name = normal(text);
      if (!name || name === 'rigs' || name === 'rig count' || name === 'oil' || name === 'gas')
        continue;
      this.byName.set(name, this.byName.has(name) && this.byName.get(name) !== id ? null : id);
      this.longest = Math.max(this.longest, name.split(' ').length);
    }
  }
  match(q: string, kind: Kind) {
    const words = q.split(' '),
      ids: string[] = [],
      out: string[] = [],
      labels: string[] = [];
    for (let i = 0; i < words.length;) {
      let n = Math.min(words.length - i, this.longest);
      for (; n > 0; n--) {
        const phrase = words.slice(i, i + n).join(' ');
        const id = this.byName.get(phrase);
        if (id === null) return;
        if (id !== undefined) {
          ids.push(id);
          out.push(kind);
          labels.push(phrase);
          i += n;
          break;
        }
      }
      if (n === 0) out.push(words[i++]!);
    }
    if (ids.length) return { ids, text: out.join(' '), labels };
  }
}
const cache = new WeakMap<SiteData, Record<Kind, Names>>();
export function index({ data, measures }: Context) {
  let catalog = cache.get(data);
  if (catalog) return catalog;
  catalog = {
    entry: new Names(),
    metric: new Names(),
    facility: new Names(),
    venture: new Names(),
  };
  for (const item of data.assets)
    catalog.facility.add(item.id, [
      item.name,
      item.name.replace(/ \(NIPP\)$/, ''),
      ...item.aliases,
    ]);
  for (const item of data.glossary) catalog.entry.add(item.id, [item.term, ...item.aliases]);
  for (const item of data.routes) catalog.venture.add(item.id, [item.name, ...item.aliases]);
  for (const { measure: m } of measures.values())
    catalog.metric.add(m.id, [m.name, m.shortName, ...m.aliases, ...(extra[m.id] ?? [])]);
  cache.set(data, catalog);
  return catalog;
}

const months = monthNames.map((m) => m.toLowerCase());
const datePattern = new RegExp(
  '\\b(' +
    months.map((s) => s.slice(0, 3) + '(?:' + s.slice(3) + ')?').join('|') +
    '|sept)(?: (19[5-9]\\d|20\\d\\d))?\\b',
  'g',
);
export function dates(q: string) {
  q = q.replace(/\bof (?=(?:19[5-9]\d|20\d\d)\b)/g, '');
  const seen = [...q.matchAll(datePattern)];
  const text = q.replace(datePattern, 'period');
  if (seen.length > 2) return;
  if (!seen.length) {
    const year = /\b(?:19[5-9]\d|20\d\d)\b/.exec(q)?.[0];
    if (!year) return;
    const half = new RegExp('\\b(first|second|last) (?:half|six months) ' + year + '\\b').exec(q);
    if (half)
      return {
        text: q.replace(half[0], 'period'),
        periods: periodRange(
          year + (half[1] === 'first' ? '-01' : '-07'),
          year + (half[1] === 'first' ? '-06' : '-12'),
        ),
        span: true,
      };
    const quarter = new RegExp(
      '\\b(?:q([1-4])|(first|second|third|fourth) quarter(?: of)?) ' + year + '\\b',
    ).exec(q);
    const n = quarter
      ? Number(quarter[1] ?? ['first', 'second', 'third', 'fourth'].indexOf(quarter[2]!) + 1)
      : 0;
    const start = n ? n * 3 - 2 : 1,
      end = n ? n * 3 : 12;
    return {
      text: q.replace(quarter?.[0] ?? year, 'period'),
      periods: periodRange(
        year + '-' + String(start).padStart(2, '0'),
        year + '-' + String(end).padStart(2, '0'),
      ),
      span: true,
    };
  }
  const periods = seen.map(
    (m) =>
      (m[2] ?? seen.at(-1)?.[2]) +
      '-' +
      String(1 + months.findIndex((s) => s.startsWith(m[1]!))).padStart(2, '0'),
  );
  if (!periods.every(isPeriod) || (periods.length > 1 && periods[0]! >= periods[1]!)) return;
  return { text, periods, span: false };
}
