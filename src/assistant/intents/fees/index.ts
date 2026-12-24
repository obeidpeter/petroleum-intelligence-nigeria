// Amounts in the business routes: official fees by size, class or category, the cost of a whole
// route, and one cost of it. Every amount says what it is: a fee, our allowance, or a quote to ask
// for. Where it depends on a choice that the question leaves open, all of them are shown.
import { range, wordsOf } from '../../taggers/span.ts';
import { unique } from '../../../shared/unique.ts';
import { formatDate, formatMoney, formatMoneyRange } from '../../../shared/format.ts';
import type { Cell, Draft } from '../../contract.ts';
import { listOf, capital } from '../../respond/words.ts';
import {
  limitIn,
  allowances,
  asksForAmount,
  conceptOf,
  conceptsIn,
  has,
  helpOf,
  intentFrom,
  listOn,
  moneyWords,
  products,
  quantitiesIn,
  replyAbout,
  scoreFor,
  tellingIn,
  sentencesIn,
  sentencesWith,
  textCites,
  textOn,
  wordsLike,
  yearly,
  type Blocks,
  type Business,
  type Plan,
  type Quantity,
  type Route,
  askWhichBusiness,
} from '../business.ts';
import { isYesNo } from '../claims.ts';
import { openPayments, openPaymentsOf } from '../open-payments.ts';
import { certain } from '../confidence.ts';
import {
  distinct,
  extraName,
  furtherSteps,
  isFree,
  linesOf,
  perText,
  sayFee,
  sayShort,
  sumOf,
  type Charged,
  type Line,
} from '../fee-lines.ts';

export default intentFrom(41, ['incorporation', 'capital', 'startup', 'quote'], feePlan);

const licenceWords = 'licen[cs]es?|permits?|approvals?|certificates?|authori[sz]ation';
/** "What did the 2023 guide print": an amount that is no longer charged. */
const olderGuide = '(pdf |old |word )*(guide|guidance|edition)( price)?|2023|prints?|printed';
const amountWords = `${moneyWords}|${licenceWords}|${yearly}|how much|charging|pay|pays|paid|free|money|total|sum|official|full|what|processing|service charge|included?|including|cheapest|lowest|per|expect|category|class|construct\\w*|on top|the two|both|together|difference|between|compare|versus|years?|renew(?:al|ing)?|each|true|correct|right|really|all|altogether|everything|how long|lasts?|valid(?:ity)?|dear(?:er|est)?|cheaper|pricier|expensive|more|less|agency|who|gives?|issues?|where|see|find|list|show|current(?:ly)?`;
const capitalWords = `${moneyWords}|how much|money|working|total|estimated|what|spend|break down|allowance|included?|not|leave|left out|exclud\\w+|based on|months?|how many|assumes?|assumption|keep|carry|why|no|where|range|average|minimum|initial(ly)?|covers?|construct\\w*|hold|together|least|most|maximum|lasts?|per|takes?|part|items?|biggest|largest|guide`;
/** "What takes the biggest part of the money?" */
const largestPart = '(biggest|largest|main|highest|most) (of|part|share|cost|expense|item)';

const stages: readonly (readonly [words: string, label: RegExp])[] = [
  ['establish(ment)?|lte', /licence to establish/i],
  ['licen[cs]e to (build|install)|construct(ion licen[cs]e)?|ltc', /licence to construct/i],
  ['licen[cs]e to run|operat(e|ing licen[cs]e)|lto', /licence to operate/i],
];

/** The licences before the one to operate. Each is paid for once. */
const isFirst = /licence to (establish|construct)/i;

function feePlan(biz: Business): Plan | undefined {
  const { q, named } = biz;
  // The place where the work is done decides the fee: "calibrate a filling station tank".
  const testing = 'inspection-and-calibration';
  const [place, another] = named.filter(({ route: { id } }) => id !== testing);
  const isWork = (biz.route?.id ?? testing) === testing && !another;
  const route = (isWork && place?.route) || biz.route;
  const asks =
    asksForAmount(biz) ||
    has(q, 'free') ||
    // "Major permit, everything included", "dearer at NUPRC", "is the licence ₦200,000".
    ((has(
      q,
      'total|altogether|everything included|all in|in all|dearer|cheaper|pricier|expensive|pay (less|more)',
    ) ||
      sumClaimed(biz)) &&
      has(q, `${licenceWords}|class`)) ||
    // "20 tonne LPG plant licence to establish".
    (stages.some(([words]) => has(q, words)) &&
      sizeIn(biz) !== undefined &&
      !has(q, 'do|does|can|must|(?<!what )is|when|who|where|how')) ||
    // Classes are told apart by their fees alone.
    (route?.id === 'lubricants-distribution' && has(q, 'difference|compare|between|versus'));
  // "Does NMDPRA set the price" asks who decides it.
  const isDecision = has(q, '(sets?|fix(es)?|controls?|decides?) (\\w+ ){0,3}prices?');
  if (!asks || isDecision || (named.length > 1 && !route)) return undefined;
  return officialFees({ ...biz, route }) ?? (route && wholeOrPart(biz, route));
}

function officialFees(biz: Business): Plan | undefined {
  const { q, route, ctx, authorities } = biz;
  // "The cost to establish a station" is that of the whole business.
  const size = sizeIn(biz);
  const isLicence =
    has(q, `${licenceWords}|lte|ltc|lto|fees?|charges?|e [dr] ?\\d|${yearly}`) ||
    // Only a fee depends on the litres that a station can hold: "how much for a 30,000 litre station".
    (size?.unit === 'litres' && !has(q, 'start|open|build|construct|set ?up|buy|sell|own|launch'));
  const stage = isLicence ? stages.filter(([words]) => has(q, words)) : [];
  const claimed = [
    ...wordsLike(q, [amountWords, ...stage.map(([words]) => words)].join('|')),
    ...(size?.tokens ?? []),
    ...(sumClaimed(biz)?.tokens ?? []),
    ...wordsLike(q, olderGuide),
  ];
  const rest = biz.rest(claimed, (item) => item.route === route);
  const wanted = [...rest.values()];
  const isShare = size?.unit === 'share capital';
  // These ask for what a route needs to start, and not for a fee.
  if (has(q, '(?<!share )capital|estimates?|budget|startup|breakdown|quotes?')) return undefined;
  // "The difference between class E-D1 and E-D4" is what each is for, and the fees do not say it.
  if (has(q, 'differences?|differs?|separates?') && !has(q, `${moneyWords}|how much`))
    return undefined;
  if (!wanted.length && !isShare && (route ? !isLicence && !authorities.length : !stage.length))
    return undefined;

  // "OGISP and MDOGISP" are two permits, and no line is about both.
  const isOther = (concept: string, line: Line) =>
    /ogisp$/.test(concept) &&
    wanted.some((item) => item !== concept && /ogisp$/.test(item) && line.concepts.has(item));
  let lines = linesOf(ctx.data).filter(
    (line): line is Charged =>
      line.fee !== undefined &&
      (!route || line.route === route) &&
      (!authorities.length || authorities.some((name) => line.authority.includes(`(${name})`))) &&
      (!stage.length || stage.some(([, label]) => label.test(line.label))) &&
      (!isShare || /^N1,000,000/.test(line.fee.row.per ?? '')) &&
      wanted.every((concept) => line.concepts.has(concept) || isOther(concept, line)),
  );
  /** Leaves the lines that pass, or all of them when none does. */
  const narrow = (test: (line: Charged) => boolean) => {
    const passing = lines.filter(test);
    if (passing.length) lines = passing;
  };
  // What a line is called says more than what its permit is about.
  narrow(({ label, fee }) => {
    const own = conceptsIn(`${label} ${fee.row.item}`);
    return wanted.every((concept) => own.has(concept));
  });
  // The fee of a new outlet is not that of a renewal, which only the text of the route has.
  if (has(q, 'renew\\w*') && lines.some(({ label }) => /\bnew outlet\b/.test(label)))
    return undefined;
  // What comes back every year is not what is paid once before building.
  if (has(q, `${yearly}|renew\\w*`))
    narrow(
      ({ label, permit, fee }) =>
        !isFirst.test(label) &&
        (/^(annum|year)$/.test(fee.row.per ?? '') || /year|December/.test(permit?.validity ?? '')),
    );
  for (const name of ['certificate', 'category d'])
    if (has(q, name)) narrow(({ label }) => label.toLowerCase().includes(name));
  if (route) lines = feesFor(lines, biz, size);
  if (!wanted.length && !stage.length && has(q, licenceWords))
    lines = lines.filter(
      ({ label, authority }) =>
        /licen[cs]e|permit|certificate of|class/i.test(label) && /(NMDPRA|NUPRC)/.test(authority),
    );
  lines = distinct(lines);
  if (!lines.length) return undefined;
  if (!route && !authorities.length) {
    const routes = unique(lines.map((line) => line.route));
    if (stage.length && !wanted.length && !isShare)
      return routes.length > 1 ? askWhichBusiness(biz, routes, claimed, 'The fee') : undefined;
    if (lines.length > 3) return undefined;
  }
  return {
    score: scoreFor(biz, certain, 'official fees', [...biz.words, ...claimed, ...rest.keys()]),
    draft: () => feesReply(lines, biz, size),
  };
}

// ---------- What the fee depends on ----------

/** Costs whose note says what the guide of an earlier year printed. */
const printed = ({ cost }: Line) =>
  sentencesIn(cost?.note ?? '').find((item) => /guide( of 2023)? prints/.test(item));

/** "Is the licence to establish a station ₦200,000?" The sum that the reply says yes or no to. */
const sumClaimed = ({ q }: Business): Quantity | undefined =>
  isYesNo(q) ? quantitiesIn(q).find(({ unit }) => /^(naira|US\$)$/.test(unit)) : undefined;

/** "10 tonnes", "60,000 litres", "two trucks", "5 million share capital". */
function sizeIn({ q }: Business): Quantity | undefined {
  const isShare = has(q, 'share capital');
  const quantities = quantitiesIn(q);
  for (const [at, one] of quantities.entries()) {
    let next = Math.max(...one.tokens) + 1;
    while (/^(underground|storage|petrol|diesel|fuel)$/.test(q.tokens[next]?.text ?? '')) next++;
    // "Three 33,000 litre tanks" hold 99,000 litres. "Three underground tanks" are three.
    const [count] = quantities.slice(0, at);
    const isEach =
      count?.unit === '' &&
      count.tokens.at(-1) === one.tokens[0]! - 1 &&
      /^tanks$/.test(q.tokens[next]?.text ?? '');
    const quantity = isEach
      ? { ...one, value: one.value * count.value, tokens: [...count.tokens, ...one.tokens] }
      : one;
    const unit = isShare
      ? 'share capital'
      : quantity.unit.split(' ').at(-1) || conceptOf(q.tokens[next]?.text ?? '');
    if (/^(tonnes|kilograms|litres|share capital|tank|tanker|year|mmscf\S*)$/i.test(unit))
      return {
        ...quantity,
        unit,
        tokens: [
          ...quantity.tokens,
          ...(quantity.unit || isShare ? [] : range(one.tokens.at(-1)! + 1, next + 1)),
          ...wordsLike(
            q,
            'share capital|storage|capacity|tanks?|carry|(making|producing|keep|hold(s|ing)?|storing|store)(?= \\d)|a year',
          ),
        ],
      };
  }
  return undefined;
}

/** Whether "5.1 to 10 tonnes" has this size. The gap up to 5.1 tonnes is not filled here. */
function isInBand({ value, unit }: Quantity, label: string): boolean {
  const [, from, to] = /([\d.]+) to (\d+) tonnes/.exec(label) ?? [];
  const tonnes = value / ({ tonnes: 1, kilograms: 1000 }[unit] ?? 0);
  return tonnes >= Number(from) && tonnes <= Number(to);
}

const telling =
  'station mother convert workshop own import brand blend plant major specialised general'
    .split(' ')
    .map(conceptOf);

/** Leaves the lines of the option that the question names, or all of them when it names none. */
function feesFor<L extends Line>(
  lines: readonly L[],
  { q, route }: Business,
  size?: Quantity,
): L[] {
  const words = conceptsIn(wordsOf(q));
  let left = [...lines];
  /** The choices that the question decides. */
  const named = new Set<string>();
  for (const { id, options, start } of route?.choices ?? []) {
    const fits = options.map((option) => {
      const code = /E-([DR]\d)/.exec(option.label)?.[1]?.toLowerCase();
      const own = conceptsIn(option.label);
      const [seller] = /^(Distributor|Retailer)/.exec(option.label) ?? [];
      return {
        id: option.id,
        fit:
          (size && isInBand(size, option.label)) || (code && has(q, `(?:class )?(?:e )?${code}`))
            ? 9
            : telling.filter((word) => own.has(word) && words.has(word)).length +
              (seller && has(q, `${seller.toLowerCase()}s?`) ? 1 : 0),
      };
    });
    const best = Math.max(...fits.map(({ fit }) => fit));
    if (best) named.add(id);
    const picked = new Set(fits.flatMap((item) => (item.fit === best ? [item.id] : [])));
    const kept = left.filter(
      ({ cost }) =>
        cost?.when?.choice !== id ||
        // A step for later, such as an import licence, is shown only when it is asked for.
        (best ? picked.has(cost.when.option) : id !== 'later-steps' || start.length > 0),
    );
    if (kept.length) left = kept;
  }
  // "A blending plant" is no question about the classes of a distributor.
  const own = left.filter(({ cost }) => named.has(cost?.when?.choice ?? ''));
  return own.length ? own : left;
}

// ---------- Fees ----------

function feesReply(all: readonly Charged[], biz: Business, size?: Quantity): Draft {
  const { q, route } = biz;
  let lines = all;
  // The schedule has one fee for each of the first licences, and a renewal may cost something else.
  const isNew = has(q, 'renew\\w*') && lines.every(({ label }) => isFirst.test(label));
  const lasting = unique(lines.flatMap(({ permit }) => permit?.validity ?? [])).join(' ');
  const again = sentencesIn(lasting).find((item) => /^(Renewal|Revalidation) costs/.test(item));
  // Only fees of one kind can be compared: the same table, currency and unit.
  const kinds = new Set(
    lines.map(({ fee: { table, row } }) =>
      [table.id, row.currency, row.per, /licence to (\w+)|class/i.exec(row.item)?.[1]].join(),
    ),
  );
  if (has(q, 'cheapest|lowest') && kinds.size === 1) {
    const total = ({ fee }: Charged) => sumOf(fee) ?? fee.row.amount ?? 0;
    lines = lines.toSorted((a, b) => total(a) - total(b)).slice(0, 1);
  }
  const worked = size && workedOut(lines, size);
  const note = size && !worked ? sizeNote(lines, size) : '';
  const claim = sumClaimed(biz);
  const only = lines.length === 1 ? lines[0]?.fee : undefined;
  const fees = worked ? [worked.block.value] : [only?.row.amount, only && sumOf(only)];
  const isSo = claim && fees.includes(claim.value);
  const old = has(q, olderGuide)
    ? lines.flatMap((line) => {
        const text = printed(line);
        return text ? `${capital(line.label)}: ${text.replace(/\.$/, '')}` : [];
      })
    : [];
  const lead = claim && (only || worked) ? (isSo ? 'Yes. ' : 'No. ') : '';
  const tables = [...new Map(lines.map(({ fee }) => [fee.table.id, fee.table])).values()];
  return replyAbout(
    route ?? [],
    {
      // Among many fees, the size decides only one of them.
      title:
        lead +
        (!isNew
          ? ''
          : again
            ? `${again} New: `
            : 'This site has no renewal fee for this licence. New: ') +
        (old.length && old.length < 4
          ? old.join('; ')
          : worked && (lines.length < 5 || worked.isOnly)
            ? `${worked.title}${lines.length < 5 ? '' : `, one of ${lines.length} official fees`}`
            : / above the limit/.test(note)
              ? note.replace(/\.$/, '')
              : titleOf(lines, biz)),
      operation: lines.length === 1 ? 'describe' : 'list',
      part: 'official fees',
      blocks: [
        ...textOn(
          'About a renewal',
          isNew
            ? `The table has the fees of a new licence. ${lasting || 'No text on this site says what a renewal costs, so ask the body that issues the licence.'}`
            : undefined,
        ),
        ...(worked ? [worked.block] : []),
        ...feeTable([...lines, ...alsoIn(lines)]),
        ...textOn('The amount in your question', note),
        ...notesOn(lines, biz),
        ...textOn(
          'How current',
          tables
            .map(
              ({ title, status, effectiveOn, retrievedOn }) =>
                `${title}: ${status === 'in-force' && effectiveOn ? `in force since ${formatDate(effectiveOn)}` : 'the document gives no start date, so confirm the amount before you pay'}. Checked on ${formatDate(retrievedOn)}.`,
            )
            .join(' '),
        ),
      ],
      cites: [
        ...feeCites([...lines, ...alsoIn(lines)]),
        ...(isNew && lasting ? lines.flatMap(({ permit }) => permit?.cites ?? []) : []),
      ],
      links: tables.map(({ id, title }) => ({
        label: `See the fee table "${title}"`,
        to: `fees/${id}`,
      })),
    },
    biz,
  );
}

/** The other fees of a short schedule: a company pays for its name before it is registered. */
const alsoIn = (lines: readonly Charged[]): Charged[] =>
  distinct(lines).flatMap((line) => {
    const { table } = line.fee;
    const isKnown = (id: string) => lines.some(({ fee: { name } }) => name.row === id);
    if (table.rows.length > 3) return [];
    return table.rows
      .filter(({ id }) => !isKnown(id))
      .map((row) => ({
        ...line,
        label: row.item,
        fee: { name: { table: table.id, row: row.id }, row, table },
      }));
  });

const feeCites = (lines: readonly Line[]) =>
  lines.flatMap(({ fee }) => (fee ? { source: fee.table.source, locator: fee.row.locator } : []));

/** The amounts of one kind of fee, without mixing currencies. */
function rangeOf(lines: readonly Charged[]): string {
  const ranges = (['NGN', 'USD'] as const).flatMap((currency) => {
    const amounts = lines.flatMap(({ fee: { row } }) =>
      row.amount && row.currency === currency ? row.amount : [],
    );
    return amounts.length
      ? formatMoneyRange(Math.min(...amounts), Math.max(...amounts), currency)
      : [];
  });
  return listOf(ranges, 'or');
}

/**
 * Few fees are all in the title. A range stands there only for one licence that costs more by
 * size, class or category: from the fee of one licence to that of another would mean nothing.
 */
function titleOf(lines: readonly Charged[], { route, authorities }: Business): string {
  if (lines.every(isFree)) return `${listOf(lines.map(({ label }) => capital(label)))}: no fee`;
  // What is paid only in a further case stands in the table.
  const usual = lines.filter(({ cost, label }) => !cost?.optional && !/only if/.test(label));
  const main = usual.length ? usual : lines;
  if (main.length <= 3) {
    const say = main.length > 1 ? sayShort : sayFee;
    const names = main.map(({ label }) => capital(label.replaceAll(': ', ', ')).split(', '));
    const [head = ''] = names[0] ?? [];
    const isOne = names.length > 1 && names.every(([first]) => first === head);
    return `${isOne ? `${head}: ` : ''}${main
      .map(({ fee }, at) => `${names[at]?.slice(isOne ? 1 : 0).join(', ')}: ${say(fee)}`)
      .join('; ')}`;
  }
  const [choice, another] = unique(main.map(({ cost }) => cost?.when?.choice));
  const [charged] = main.filter(({ fee }) => fee.extra);
  const extra = charged ? `, before the ${extraName(charged.fee)}` : '';
  return `${route?.name ?? listOf(authorities)}: ${
    choice && !another && main.every(({ fee }) => !/litres|MMSCFD/.test(fee.row.per ?? ''))
      ? `${rangeOf(main)} for each licence or permit, by size, class or category${extra}`
      : `${lines.length} official fees, each for its own licence, permit or approval`
  }`;
}

/** Naira and dollars have a column each, and so have the parts of a fee. */
function feeTable(lines: readonly Charged[]): Blocks {
  if (lines.every(isFree)) return [];
  const isService = lines.some(({ fee }) => extraName(fee) === 'service charge');
  const digits = lines.some(({ fee }) => !Number.isInteger(fee.row.amount)) ? 2 : 0;
  const inCurrency =
    (currency: 'NGN' | 'USD') =>
    ({ fee: { row } }: Charged) =>
      row.currency === currency ? row.amount : undefined;
  const all: readonly (readonly [string, string, (line: Charged) => Cell | undefined])[] = [
    ['For', '', ({ label }) => capital(label)],
    ['Fee', 'naira', inCurrency('NGN')],
    ['Fee in dollars', 'US$', inCurrency('USD')],
    [isService ? 'Service charge' : 'Processing fee', 'naira', ({ fee }) => fee.extra?.amount],
    ['Together', 'naira', ({ fee }) => sumOf(fee)],
    ['Charged', '', ({ fee }) => perText(fee.row.per).trim() || undefined],
  ];
  const columns = all.filter(([, , cell]) => lines.some((line) => cell(line) !== undefined));
  return [
    {
      type: 'table',
      // "NMDPRA", from "Nigerian Midstream and Downstream … Authority (NMDPRA)".
      label: `Official fees of ${listOf(unique(lines.map(({ authority }) => /\((\w+)\)/.exec(authority)?.[1] ?? authority)))}`,
      columns: columns.map(([label, unit]) =>
        unit ? { label, kind: 'number', unit, digits } : { label },
      ),
      rows: lines.map((line) =>
        columns.map(
          ([, unit, cell]) =>
            cell(line) ??
            (unit
              ? null
              : line.fee.table.id === 'cac-fees-2025'
                ? 'per filing'
                : 'for each licence or approval'),
        ),
      ),
    },
  ];
}

/** The things that a fee is counted by, as a title names several of them. */
const counted: Partial<Record<string, string>> = {
  tanker: 'trucks',
  tank: 'tanks',
  litres: 'litres',
  kilograms: 'kilograms',
  year: 'years',
};
const numberIn = (text = '') => Number(/[\d,]+/.exec(text)?.[0].replaceAll(',', ''));

/** What a fee per tank, per step of storage or per part of the capital comes to for this size. */
function workedOut(lines: readonly Charged[], { value: size, unit }: Quantity) {
  const isFurther = ({ fee }: Charged) => /^additional/.test(fee.row.per ?? '');
  const isShare = unit === 'share capital';
  const thing = conceptOf(
    unit
      .toLowerCase()
      .replace(/^mmscf.*/, 'mmscfd')
      .replace('year', 'annum'),
  );
  const further = unit === 'litres' ? lines.find(isFurther) : undefined;
  const line = lines.find((item) =>
    further
      ? /first [\d,]+ litres/.test(item.fee.row.item)
      : isShare
        ? /^N1,000,000/.test(item.fee.row.per ?? '')
        : conceptsIn((item.fee.row.per ?? '').replace('year', 'annum')).has(thing),
  );
  const surface = size.toLocaleString('en-NG');
  const [large] = lines;
  const steps = unit === 'tonnes' && lines.length === 1 && large && furtherSteps(large.fee, size);
  const row = (steps ? large : line)?.fee.row;
  if (!row?.amount || (!steps && line && isFurther(line))) return undefined;
  const say = (value: number) => formatMoney(value, row.currency);
  // A processing fee in another currency cannot be added.
  const extra = steps ? undefined : line?.fee.extra;
  const other = extra && extra.currency !== row.currency ? extra : undefined;
  const more = other?.amount
    ? ` and a ${extraName({ extra: other })} of ${formatMoney(other.amount, other.currency)}`
    : '';
  const result = (label: string, value: number, text: string, time = '') => ({
    title: `${label}: ${say(value)}${time}${more}`,
    /** No other fee in the list depends on the size. */
    isOnly: further !== undefined,
    block: {
      type: 'calc' as const,
      label,
      text: `${text} is ${say(value)}${time}.`,
      value,
      unit: row.currency === 'NGN' ? 'naira' : 'US$',
      digits: 0,
    },
  });
  if (steps)
    return result(
      large.label.replace(/plant of .*/, `plant of ${surface} tonnes`),
      steps.total,
      steps.text,
      ' a year',
    );
  if (further) {
    const { per, amount: each = 0 } = further.fee.row;
    const step = numberIn(per);
    const count = Math.max(0, Math.ceil(size / step) - 1);
    return result(
      `Licence to operate for ${surface} litres of storage`,
      row.amount + count * (each ?? 0),
      `${say(row.amount)} for the first ${step.toLocaleString('en-NG')} litres${count ? ` and ${count} × ${say(each ?? 0)} for the further steps` : ''}`,
    );
  }
  // "2,500 litres or part thereof", but "litre for volumes 500,000 litres or less".
  const { per = '' } = row;
  const units = Math.ceil(size / (/^N?\d/.test(per) ? numberIn(per) : 1));
  if (units === 1 || (/or less/.test(per) && size > numberIn(per))) return undefined;
  return result(
    isShare
      ? `Registering a company with ${say(size)} of share capital`
      : `${capital(line!.label.replace(/ of one \w+/, ''))}, ${surface} ${counted[unit] ?? 'MMSCFD'}`,
    units * row.amount,
    `${units.toLocaleString('en-NG')} × ${say(row.amount)}`,
  );
}

/** What the fees say about a size that is in none of the calculations. */
function sizeNote(lines: readonly Charged[], size: Quantity): string {
  const bands = lines.filter(({ label }) => /\d to \d+ tonnes/.test(label));
  if (size.value === 1 || (bands.length && bands.every(({ label }) => isInBand(size, label))))
    return '';
  return size.unit === 'kilograms' && !bands.length
    ? limitIn(size, lines.map(({ permit }) => permit?.text ?? '').join(' ')).text
    : `No fee here is for exactly ${size.value.toLocaleString('en-NG')} ${counted[size.unit] ?? size.unit}. Ask the regulator.`;
}

/** The conditions of the fees: what they do not cover, and what the choice depends on. */
function notesOn(lines: readonly Charged[], { route }: Business): Blocks {
  const isFew = lines.length <= 3;
  const choices = new Set(lines.map(({ cost }) => cost?.when?.choice));
  const permits = unique(lines.flatMap(({ permit }) => permit ?? []));
  const notes = [
    ...(isFew ? lines.flatMap(({ cost, fee }) => [cost?.note, fee.row.note]) : []),
    ...permits.flatMap(({ text }) =>
      sentencesWith(
        text,
        (item) => /₦|US\$|\bfees?\b|invoice|refund|charged/i.test(item) && !/penalt/i.test(item),
      ),
    ),
    ...(route?.choices ?? []).filter(({ id }) => !isFew && choices.has(id)).flatMap(helpOf),
  ].flatMap((text) => sentencesIn(text ?? ''));
  const text = unique(notes)
    .map((item) => item.replace(', so two years are counted', ''))
    // The page counts an example, and says which fees it shows. The table here has others.
    .filter((item) => item && !/^Assumes |^The fees? shown|The example /.test(item))
    .slice(0, 9)
    .join(' ');
  const lasting = permits.filter(({ validity }) => validity);
  return [
    ...textOn('What to know', text),
    ...listOn(
      'How long it lasts',
      lasting.length > 3 ? [] : lasting.map(({ title, validity }) => `${title}: ${validity}`),
    ),
  ];
}

// ---------- The cost of a route, or of one part of it ----------

function wholeOrPart(biz: Business, route: Route): Plan | undefined {
  const { q, ctx, named } = biz;
  const text = (tokens: readonly { text: string }[]) => tokens.map((item) => item.text).join(' ');
  // A thing to buy that also names the route: "how much is a tanker", "a master meter".
  const [, thing] =
    /(?: buy| is| are| be| price of| cost of) (?:(?:one|a|an|the|new|used|petrol|fuel|diesel|cng) )*(tanker|truck|master meter|conversion kit)s? /.exec(
      ` ${text(q.tokens)} `,
    ) ?? [];
  const claimed = wordsLike(q, capitalWords);
  const rest = new Map(tellingIn(biz.rest(claimed), q));
  // "I want to start a workshop that repairs pumps. What should I budget?": the first sentence says
  // which business it is, and the second one asks for the whole of it.
  const last = q.tokens.findLast(({ gap, index }) => index && /[.;?!]/.test(gap))?.index ?? 0;
  const [before, asked] = [q.tokens.slice(0, last), q.tokens.slice(last)].map((own) => text(own));
  const isWhole =
    /\b(start|open|set ?up|launch|begin|establish)\b/.test(before ?? '') &&
    /\b(budget|how much|cost|capital|money)\b/.test(asked ?? '') &&
    [...rest.keys()].every((index) => index < last);
  const wanted = isWhole ? [] : [...rest.values(), ...conceptsIn(thing ?? '')];
  const isProduct = named.every(({ tokens }) =>
    products.test(text(q.tokens.filter(({ index }) => tokens.includes(index)))),
  );
  const isStart = has(
    q,
    'start(ing|up)?|open(ing)?|(build|construct)(ing)?|set ?up|setting up|launch|own|begin|capital|business|company|shop|route|estimates?',
  );
  if (isProduct && !isStart) return undefined;
  const planFor = (reason: string, draft: () => Draft): Plan => ({
    score: scoreFor(biz, certain, reason, [...biz.words, ...claimed, ...rest.keys()]),
    draft,
  });
  // "Does it include land and a van": the reply says what the amounts leave out.
  const isCovered = route.startup && has(q, 'include[sd]?|covers?|join|leaves? out');
  if (!wanted.length || isCovered)
    return planFor('what a route costs', () => startingMoney(route, biz));
  const parts = linesOf(ctx.data).filter(
    (line) =>
      line.route === route && !line.fee && wanted.every((concept) => line.concepts.has(concept)),
  );
  // The label says what a cost is. Its note names other things too.
  const best = parts.filter(({ label }) => wanted.some((item) => conceptsIn(label).has(item)));
  // Tyres and insurance are for the truck as well, and nobody asks for them with "a tanker".
  const lines = (best.length ? best : parts).slice(0, thing ? 1 : undefined);
  return lines.length
    ? planFor('one cost of a route', () => oneCost(route, lines, biz))
    : undefined;
}

/** The costs that this site has a range for. */
const rangesIn = (costs: Route['costs']) =>
  costs.flatMap(({ label, low, high }) =>
    low === undefined || high === undefined ? [] : [[label, { low, high }] as const],
  );

function oneCost(route: Route, lines: readonly Line[], biz: Business): Draft {
  const costs = lines.flatMap(({ cost }) => cost ?? []);
  const known = rangesIn(costs);
  const quotes = costs.filter(({ basis }) => basis === 'quote');
  const [first] = known;
  return replyAbout(
    route,
    {
      title: first
        ? `${first[0]}: ${formatMoneyRange(first[1].low, first[1].high, 'NGN')}`
        : `${quotes[0]?.label}: no amount, because it needs a quote`,
      part: 'one cost',
      operation: 'range',
      blocks: [
        ...allowances(known),
        ...quotes.flatMap(({ label, note }) => textOn(label, note)),
        ...textOn('What it is', first && noteOf(route)),
      ],
      cites: costCites(route),
    },
    biz,
  );
}

/** What the amounts are. Where prices of gas are published is told on the page of the route. */
const noteOf = ({ costNote }: Route) =>
  sentencesIn(costNote)
    .filter((item) => !/\bNBS publishes|no price appears here|is linked too/.test(item))
    .join(' ')
    .replace(' on this page', '');

const costCites = (route: Route) => [
  ...textCites(route, `${route.costNote} ${route.workingCapitalBasis ?? ''}`),
  ...openPaymentsOf(route).flatMap(({ cites }) => cites),
];

function startingMoney(route: Route, biz: Business): Draft {
  const { name, startup, workingCapital, costs, workingCapitalBasis } = route;
  const { q } = biz;
  if (!startup || !workingCapital) return withoutTotal(route, biz);
  const onlyWorking =
    has(q, 'working capital') && !has(q, 'start|startup|total|include|together|set ?up');
  const [largest] = has(q, largestPart)
    ? rangesIn(costs).toSorted(([, a], [, b]) => b.high - a.high)
    : [];
  const wantsParts =
    largest || has(q, 'breakdown|break down|included?|includes|made up|covers?|join');
  const both = { low: startup.low + workingCapital.low, high: startup.high + workingCapital.high };
  const { low, high } = onlyWorking ? workingCapital : startup;
  return replyAbout(
    route,
    {
      title: `${name}: ${formatMoneyRange(low, high, 'NGN')} ${onlyWorking ? 'of working capital' : 'to start'}${largest ? `. The largest cost is “${largest[0]}”` : ''}`,
      part: onlyWorking ? 'working capital' : 'cost to start and working capital',
      operation: 'range',
      blocks: [
        ...allowances([
          ...(wantsParts && !onlyWorking ? rangesIn(costs) : []),
          ...(onlyWorking ? [] : [['To start', startup] as const]),
          ['Working capital', workingCapital],
          ...(onlyWorking ? [] : [['Both together', both] as const]),
        ]),
        ...textOn('What the working capital assumes', workingCapitalBasis),
        ...(onlyWorking ? [] : openPayments(route)),
        ...textOn('What it is', onlyWorking ? '' : noteOf(route)),
      ],
      cites: costCites(route),
    },
    biz,
  );
}

/** Fees that are known, the costs that need a quote, and why there is no total. */
function withoutTotal(route: Route, biz: Business): Draft {
  const shown = feesFor(
    linesOf(biz.ctx.data).filter((line) => line.route === route),
    biz,
  );
  const charged = distinct(
    shown.filter(
      (line): line is Charged =>
        line.fee !== undefined && /(NMDPRA|NUPRC)/.test(line.authority) && !line.cost?.optional,
    ),
  );
  return replyAbout(
    route,
    {
      title: `${route.name}: no total, because part of it needs a quote`,
      part: 'costs',
      blocks: [
        ...textOn(
          'Why there is no total',
          sentencesIn(route.costNote)
            .filter((item) => /^No total|depend/.test(item))
            .join(' ') || route.costNote,
        ),
        ...feeTable(charged),
        ...listOn(
          'Ask for a quote',
          shown.flatMap(({ cost }) =>
            cost?.basis === 'quote' && !cost.optional ? cost.label : [],
          ),
        ),
        ...openPayments(route),
      ],
      cites: [...feeCites(shown), ...costCites(route)],
      links: [{ label: 'See the fee tables', to: 'fees' }],
    },
    biz,
  );
}
