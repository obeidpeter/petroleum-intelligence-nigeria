// Fees that follow from a size or a sum in the question, where the site has a rate and no ready
// amount: "renewal for a station with 100,000 litres". Every figure of a rate is read from the fee
// tables, or from the sentence of the site that states it.
import { byId } from '../../../shared/by-id.ts';
import { findFee } from '../../../shared/costs.ts';
import { formatMoney } from '../../../shared/format.ts';
import type { Entity, SiteData } from '../../../shared/types.ts';
import { sentencesIn, textCites } from '../business.ts';
import type { Cite } from '../texts.ts';

export interface Rate {
  /** Each of these has to be in the question, in any order. They are written as for `has`. */
  ask: readonly string[];
  not?: string;
  /** What has to be counted in the question, as a unit or as the word after the number. */
  size: string;
  /** Undefined when the rate does not reach this size. */
  work(size: Size, data: SiteData): Worked | undefined;
}

export interface Size {
  value: number;
  /** "litres", "naira", "US$", or the word that was counted. */
  unit: string;
  /** "Over two years". */
  years: number | undefined;
}

export interface Worked {
  /** What is paid for: "Bid guarantee for a signature bonus of US$5 million". */
  label: string;
  /** What comes after the amount in the first line. */
  more?: string;
  amount: number | undefined;
  currency: 'NGN' | 'USD';
  /** How the amount is reached. */
  text: string;
  /** What limits it, in the words of the site. */
  notes: string;
  cites: readonly Cite[];
  /** The page that has it, as "route/<id>" or "guide/<id>". */
  at: string;
  table?: string;
}

const station = '(filling |petrol |fuel |diesel |service )?(stations?|outlets?)';
const money =
  'how (much|large|big|high)|what|costs?|fees?|pay(ing)?|price|amount|charges?|naira|rate';
const people = 'customers?|people|persons?|clients?|records?|users?|households?|subscribers?|staff';

const numberIn = (text = '') => Number(text.replaceAll(',', ''));
const inNumbers = (value: number) => value.toLocaleString('en-NG');

const inYears = (years: number) => (years === 1 ? 'one year' : `${years} years`);
const sentenceWith = (text: string, piece: string) =>
  sentencesIn(text).find((it) => it.includes(piece)) ?? '';

const routeOf = (data: SiteData, id: string) => byId(data.routes, id);
const permitOf = (route: Entity.Route | undefined, id: string) =>
  route?.permits.find((permit) => permit.id === id);

/** A row of a fee table with its source. */
function rowOf(data: SiteData, table: string, row: string) {
  const fee = findFee(data.fees, { table, row });
  const source = byId(data.fees, table)?.source;
  return fee && source
    ? { ...fee, amount: fee.amount ?? 0, cite: { source, locator: fee.locator } }
    : undefined;
}
const nmdpra = 'nmdpra-fees-2024';

export const rates: readonly Rate[] = [
  {
    // The licence to operate a station, for another year.
    ask: ['renew\\w*', station],
    not: 'when|how long|documents?|deadline|date|late|penalt\\w*|lpg|cooking|cng|gas|new outlet',
    size: 'litres',
    work({ value }, data) {
      const id = 'filling-station';
      const permit = permitOf(routeOf(data, id), 'licence-to-operate');
      const first = rowOf(data, nmdpra, 'second-13-3a-t1');
      const step = numberIn(/first ([\d,]+) litres/.exec(first?.item ?? '')?.[1]);
      const more = numberIn(
        /On renewal the further steps cost ₦([\d,]+) each/.exec(permit?.text ?? '')?.[1],
      );
      if (!first || !permit || !step || !more) return undefined;
      const steps = Math.max(0, Math.ceil(value / step) - 1);
      return {
        label: `Renewal of the licence to operate with ${inNumbers(value)} litres of storage`,
        amount: first.amount + steps * more,
        currency: 'NGN',
        text: `${formatMoney(first.amount, 'NGN')} for the first ${inNumbers(step)} litres${steps ? ` and ${steps} × ${formatMoney(more, 'NGN')} for the further steps` : ''}`,
        notes: `${sentenceWith(permit.text, 'On renewal')} ${permit.validity ?? ''}`.trim(),
        cites: [first.cite, ...(permit.cites ?? [])],
        at: `route/${id}`,
        table: nmdpra,
      };
    },
  },
  {
    ask: [
      'distribution licen[cs]es?|licen[cs]e (to distribute|for (the )?distribut\\w+)',
      `${money}|for \\d+`,
    ],
    size: 'litres|kilograms|tonnes',
    work({ value, unit }, data) {
      const isGas = unit !== 'litres';
      const id = isGas ? 'lpg-refilling-plant' : 'petroleum-haulage';
      const row = rowOf(data, nmdpra, isGas ? 'second-21-1-t2' : 'second-21-1-t1');
      const permit = permitOf(routeOf(data, id), 'distribution-licence');
      if (!row || !permit) return undefined;
      const size = unit === 'tonnes' ? value * 1000 : value;
      const name = isGas ? 'kilograms of gas' : 'litres';
      return {
        label: `Petroleum product distribution licence for ${inNumbers(size)} ${name}`,
        amount: size * row.amount,
        currency: 'NGN',
        text: `${inNumbers(size)} × ₦${row.amount} for each ${isGas ? 'kilogram' : 'litre'}`,
        notes: `${permit.text}${isGas ? ' A small shop pays a fixed fee for Category D instead.' : ''}`,
        cites: [row.cite, ...(permit.cites ?? [])],
        at: `route/${id}`,
        table: nmdpra,
      };
    },
  },
  {
    // The levels of the Commission, whose bounds are in the notes of the table.
    ask: ['data protection|ndpc|personal data|data commission', money],
    not: 'return|audit|penalt\\w*|late',
    size: people,
    work({ value, unit }, data) {
      const table = byId(data.fees, 'ndpc-registration-2024');
      const levels = (table?.rows ?? [])
        .map((row) => ({
          ...row,
          from: numberIn(/more than ([\d,]+)/.exec(row.note ?? '')?.[1]),
        }))
        .sort((a, b) => b.from - a.from);
      const [top] = levels;
      const level = levels.find(({ from }) => value > from);
      if (!table || !top?.amount) return undefined;
      const all = `${formatMoney(top.amount, 'NGN')} for any oil and gas company`;
      return {
        label: `Registration with the Data Protection Commission for ${inNumbers(value)} ${unit}`,
        amount: level?.amount ?? undefined,
        currency: 'NGN',
        more: level === top ? '' : `, but ${all}`,
        text: level
          ? `The ${level.item} is for more than ${inNumbers(level.from)} people in six months, and its fee`
          : `The notice has no level for ${inNumbers(levels.at(-1)?.from ?? 0)} people or fewer`,
        notes: levels.map(({ item, note = '' }) => `${item}: ${note}`).join(' '),
        cites: levels.map(({ locator }) => ({ source: table.source, locator })),
        at: 'route/gas-logistics-software',
        table: table.id,
      };
    },
  },
  {
    ask: ['transfer\\w*|change of owner(ship)?|chang(e|ing) owner(ship)?', `${station}|licen[cs]e`],
    not: 'custody|blocks?|leases?|depots?|refiner(y|ies)|pipelines?|truck\\w*|lpg|cng|(oil )?fields?',
    size: 'naira',
    work({ value }, data) {
      const id = 'filling-station';
      const route = routeOf(data, id);
      const text = (route?.stopIf ?? []).find((it) => /whichever is higher/.test(it)) ?? '';
      const [, least, percent] = /₦([\d,]+) or (\d+)% of the value of the deal/.exec(text) ?? [];
      if (!route || !least || !percent) return undefined;
      const share = (value * Number(percent)) / 100;
      const isShare = share > numberIn(least);
      return {
        label: `Fee to transfer the licence of a station sold for ${formatMoney(value, 'NGN')}`,
        amount: Math.max(share, numberIn(least)),
        currency: 'NGN',
        text: isShare
          ? `${percent}% of ${formatMoney(value, 'NGN')}`
          : `${percent}% of ${formatMoney(value, 'NGN')} would be ${formatMoney(share, 'NGN')}, less than the lowest fee, which`,
        notes: sentenceWith(text, 'whichever'),
        cites: textCites(route, text),
        at: `route/${id}`,
      };
    },
  },
  {
    ask: ['bid (guarantee|bond|security)', 'bonus'],
    not: 'guarantee (is|was|of|equals) (us )?dollars',
    size: 'US\\$',
    work({ value }, data) {
      const id = 'licensing-round-bids';
      const guide = byId(data.guide, id);
      const part = guide?.paragraphs.find(({ text }) => /bid guarantee equals/.test(text));
      const percent = Number(/bid guarantee equals (\d+)%/.exec(part?.text ?? '')?.[1]);
      const fees = byId(data.guide, 'licensing-round-fees');
      const bounds = fees?.paragraphs.find(({ text }) => /bonus offered must be/.test(text));
      if (!part || !percent) return undefined;
      return {
        label: `Bid guarantee for a signature bonus of ${formatMoney(value, 'USD')}`,
        amount: (value * percent) / 100,
        currency: 'USD',
        text: `${percent}% of ${formatMoney(value, 'USD')}`,
        notes: `${sentenceWith(part.text, 'bid guarantee equals')} ${sentenceWith(bounds?.text ?? '', 'bonus offered must be')}`,
        cites: [...part.cites, ...(bounds?.cites ?? [])],
        at: `guide/${id}`,
      };
    },
  },
  {
    // Registration is paid once, and the application for each bid. A company may bid for two blocks.
    ask: ['bid(s|ding)?', money, '\\w+ (more )?(oil )?(bids|blocks)'],
    not: 'guarantee|bonus|data|rent|report|sign|won|winners?|2025|account|own\\w*|share\\w*|nigerian|foreign|how many|available|offer',
    size: 'bids|blocks|oil',
    work({ value, unit }, data) {
      const id = 'licensing-round-fees';
      const part = byId(data.guide, id)?.paragraphs.find(({ text }) =>
        /bid application fee is/.test(text),
      );
      const each = numberIn(
        /bid application fee is US\$([\d,]+) for each bid/.exec(part?.text ?? '')?.[1],
      );
      const rule = byId(data.guide, 'licensing-round-eligibility')?.paragraphs.find(({ text }) =>
        /may bid for no more than/.test(text),
      );
      const limit = sentenceWith(rule?.text ?? '', 'may bid for no more than');
      if (!part || !each || !rule || !limit || value < 2) return undefined;
      const most = ['one', 'two', 'three'].indexOf(/no more than (\w+)/.exec(limit)?.[1] ?? '') + 1;
      return {
        label: `Bid application fees for ${inNumbers(value)} ${unit === 'bids' ? 'bids' : 'blocks'}`,
        amount: value * each,
        currency: 'USD',
        more: most && value > most ? `. ${limit.replace(/\.$/, '')}` : '',
        text: `${inNumbers(value)} × ${formatMoney(each, 'USD')} for each bid`,
        notes: `${sentenceWith(part.text, 'bid application fee is')} ${limit}`,
        cites: [...part.cites, ...rule.cites],
        at: `guide/${id}`,
      };
    },
  },
  {
    // The licence of an LPG plant is charged by the year.
    ask: [
      'operat\\w*|run(ning)?|lto|licen[cs]e',
      '(lpg |cooking gas |gas )?((re)?fill(ing)? )?plants?',
      money,
      '(\\w+ ){1,2}years?',
    ],
    not: 'cng|blend\\w*|lub\\w*|refin\\w*|construct\\w*|build\\w*|establish',
    size: 'tonnes',
    work({ value, years }, data) {
      const id = 'lpg-refilling-plant';
      const bands = [5, 10, 60, 300];
      const at = bands.findIndex((most) => value <= most) + 1;
      const row = rowOf(data, nmdpra, `second-16-4-t${at}`);
      const extra = rowOf(data, nmdpra, `second-16-4-t${at}-processing`);
      if (!row || !years) return undefined;
      const [, upTo, more, each] = (
        /up to (\d+)MT\. Above that, add NGN ([\d,]+) .*further (\d+)MT/.exec(extra?.note ?? '') ??
        []
      ).map(numberIn);
      const steps = upTo && each ? Math.max(0, Math.ceil((value - upTo) / each)) : 0;
      const processing = (extra?.amount ?? 0) + steps * (more ?? 0);
      const yearly = row.amount + processing;
      return {
        label: `Licence to operate an LPG plant of ${inNumbers(value)} tonnes for ${inYears(years)}`,
        amount: years * yearly,
        currency: 'NGN',
        text: `${inYears(years)} × ${formatMoney(yearly, 'NGN')} (${formatMoney(row.amount, 'NGN')} for the licence${processing ? ` and ${formatMoney(processing, 'NGN')} for processing` : ''})`,
        notes:
          'The fee is charged for each year, and the licence is renewed every two years. What the plant itself costs to run is not in it.',
        cites: [row.cite, ...(extra ? [extra.cite] : [])],
        at: `route/${id}`,
        table: nmdpra,
      };
    },
  },
  {
    // The size of a station decides which study it needs.
    ask: ['environment\\w* (site )?(management|assessment|study|plan)( plan)?|mesa|emp', station],
    not: 'lpg|cooking|cng|gas|penalt\\w*|without',
    size: 'litres',
    work({ value }, data) {
      const id = 'filling-station';
      const permit = permitOf(routeOf(data, id), 'environmental-assessment');
      const limit = numberIn(/outlet with ([\d,]+) litres or more/.exec(permit?.text ?? '')?.[1]);
      const isLarge = value >= limit;
      const row = rowOf(data, nmdpra, isLarge ? 'fourth-2-8' : 'fourth-2-6');
      if (!row || !permit || !limit) return undefined;
      return {
        label: `Environmental ${isLarge ? 'management plan' : 'site assessment'} for a station with ${inNumbers(value)} litres`,
        amount: row.amount,
        currency: 'NGN',
        text: `A station with ${isLarge ? '' : 'less than '}${inNumbers(limit)} litres${isLarge ? ' or more' : ''} needs ${isLarge ? 'the management plan' : 'the site assessment and no management plan'}. The fee`,
        notes: permit.text,
        cites: [row.cite, ...(permit.cites ?? [])],
        at: `route/${id}`,
        table: nmdpra,
      };
    },
  },
];
