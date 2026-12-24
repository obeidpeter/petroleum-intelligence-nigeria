// What the words of time mean, as patterns for the line of text that line.ts makes. The rules run in
// this order, each over the whole question, and what one of them has read is a single capital letter
// for the next:
//
//   P  part of a year without the year: "June", "the third quarter"     D  the same with its year
//   W  a year       T  months counted from today or from another month   V  the latest month
//   A  "ever", "the last three months"                                   F  "so far", "to date"
//   S  counted from another time: "the month before"                     B  "those two months"
//   X  time that cannot be read                                          J  one or two with a word
//                                                                           before: "since June"
//
// The patterns are regular expressions with short forms, see `like`.
import { partOf, type Item, type Rule, type Today } from './line.ts';
import { lastOf, nameMonths, unread } from './months.ts';

/**
 * `#` is a number, `{a|b}` a group whose text the rule gets, and `(a|b)` one that it does not get. A
 * space also fits a hyphen and "the", and `_` also a comma and a slash.
 */
const like = (pattern: string, make: Rule[1]): Rule => {
  const source = pattern
    .replace(/\((?!\?)/g, '(?:')
    .replace(/[{}]/g, (sign) => (sign === '{' ? '(' : ')'))
    .replaceAll('#', '\\d+')
    .replaceAll(' ', '(?:-| (?:the )?)')
    .replaceAll('_', '[ ,/-](?:the )?');
  return [new RegExp(`(?<![\\w.])(?:${source})(?!\\w)`, 'g'), make];
};

const aMonth = 'M#x1';
const aPart = '[MQH]#x#';
const aUnit = '(month|quarter|year)';
const anAmount = `N# ${aUnit}`;
const prior = '(previous|preceding|prior)';
const aYear = `(Y#( full)?( year)?|(this|current|next|(last )?last|${prior}) year( Y#)?|year before last)`;
/** "2026", "of last year", "in the year 2026", "two years ago". */
const itsYear = `((of |in )?((year )?${aYear}|N# year (ago|back))|(of|in) (the|that|same) year(?! before))`;
const edge = '(early|mid|late|(end|start|beginning|middle|close|rest) of)';
const newest = '(latest|newest|last|most recent)';
const aFigure = '(a )?(figures?|data|numbers?|values?)';
/** "Which two months", "how many months", "each month": asked for, or how often. */
const notAsked = '(?<!\\b(which|what|top|best|worst|highest|lowest|many|per|each|every|by|on) )';
/** A word of a comparison between two times. */
export const joint = '(and|or|versus|than|with|to|against|compared|relative)';
/** "Up", "higher", "change": words that compare, or ask how something changed. */
export const comparing =
  '(compar\\w+|higher|lower|more|less|above|below|up|down|(rise|fall|grow|chang|increas|decreas|drop|declin)\\w*|rose|fell|grew|differ\\w*)';

// ---------- What the rules make ----------

const lost = { text: 'X', value: unread };
/** A day, a week or a part of a month, and the month if it says so. */
const finer = (first = 0) => {
  const own = nameMonths({ first });
  const month = own.form === 'month' && { month: own.month };
  return { text: 'X', value: { form: 'unread', finer: true, ...month } as const };
};
const theLatest = () => ({ text: 'V', value: { form: 'latest' } as const });
const inBoth = () => ({ text: 'V', value: { form: 'latest', shared: true } as const });
const allMonths = { text: 'A', value: { form: 'all' } } as const;
const lastMonths = (count: number) => ({ text: 'A', value: { form: 'last', count } as const });
const monthNamed = ([text]: RegExpExecArray) => `M${text === 'may' ? 5 : 3}x1`;

/** "N3 month": how many, the length of the unit, and of all together. */
function amountIn(text: string) {
  const number = /N(\d+)/.exec(text)?.[1];
  const size = /quarter/.test(text) ? 3 : /half/.test(text) ? 6 : /year/.test(text) ? 12 : 1;
  const count = Number(number ?? 1);
  return { number, count, size, length: count * size };
}

/** The first month of the year in the words, which may count from today. */
export function yearIn(text: string, { now }: Today): number {
  const own = /Y(\d+)/.exec(text)?.[1];
  const back =
    /N(\d+) year/.exec(text)?.[1] ??
    (/before last|last last/.test(text)
      ? 2
      : /last|pr[ei]/.test(text)
        ? 1
        : /next/.test(text)
          ? -1
          : 0);
  return own ? Number(own) * 12 : now - (now % 12) - Number(back) * 12;
}

/** The months of "M6x1". */
function partIn(text: string) {
  const [, letter, first, length] = /([MQH])(\d+)x(\d+)/.exec(text) ?? [];
  const name = letter === 'M' ? undefined : (letter as 'Q' | 'H');
  return { first: Number(first) - 1, length: Number(length), name };
}

/** "June 2026". "2025, the first half of the year" has its year in another place. */
const dated: Rule[1] = ({ 0: text, input, index }, today) => {
  const own = partIn(text);
  if (/ (the|that|same) year$/.test(text)) {
    const [, year, after = ''] = /.*\b(Y\d+)(.*)/.exec(input.slice(0, index)) ?? [];
    // "Exports in 2023, and flaring in June of the same year" are two times.
    if (year && /;| and /.test(after))
      return { text: 'D', ...own, first: own.first + yearIn(year, today) };
    if (/Y\d|(last|next|this|previous) year|year ago/.test(input.replace(text, '')))
      return { text: 'P', ...own };
    if (!text.endsWith(' the year')) return lost;
  }
  return { text: 'D', ...own, first: own.first + yearIn(text, today) };
};

/** A day in a month. Without a year, it is in the last month of the name that has begun. */
const dayIn: Rule[1] = ([text], today) => {
  if (/N[2-9]\d$/.test(text)) return lost; // "Jun 25" is a day, or the year 2025.
  const { first } = partIn(text);
  const isDated = /Y|year/.test(text);
  const own = first + yearIn(isDated ? text : '', today);
  return finer(!isDated && own > today.now ? own - 12 : own);
};

/** Whole months, quarters or years from the one of today: -1 is the last one that is over. */
const calendar = ({ now }: Today, size: number, by: number, count = 1) => ({
  text: 'T',
  first: now - (now % size) + by * size,
  length: size * count,
  name: count === 1 ? ({ 3: 'Q', 12: 'Y' } as const)[size] : undefined,
  ...(size * count === 1 && { relative: true as const }),
});

/** The months so far of this year. In January, that is the month that is running. */
function soFar(today: Today) {
  const first = yearIn('', today);
  const value = nameMonths({ first, length: Math.max(1, today.now - first) });
  return { text: 'A', value: { ...value, label: `${first / 12} so far` } };
}

const closeBy = '((and|or|to|versus|until|reach) )?';
const aDate = `(${aMonth}|Y#)`;
/** Friday, Monday, Tuesday, Saturday, and yesterday as well. */
const weekday = '(fri|\\w+[nrs])day';
const orKnown = '(available|published|reported)';
const isVerb = '( (i|we|you|he|she|it|they|be|have|not|also|well)\\b)';

/** "Last last month" and "the month before last" are the same. */
const leads: Record<string, number> = {
  this: 0,
  current: 0,
  next: 1,
  'last last': -2,
  '': -2,
};

const opener = '({since|from|after|until|before|between|during|thru} )';
const joining = (opener: string | undefined, items: readonly Item[], isOpen = false) => ({
  text: 'J',
  of: items.filter(({ text }) => /^[A-EG-Z]$/.test(text)),
  isOpen,
  opener,
});

// ---------- The rules ----------

export const rules: readonly Rule[] = [
  // ----- Words that other rules need

  // "Hello June" is a person.
  like(`(?<=\\b(hello|hi|hey|dear|thanks|m[rs]s?|name is) )${aMonth}`, () => '-'),
  // One word for each side of a time.
  like('(starting|beginning)( from)?', () => 'since'),
  // "Through 2025" alone means that year, and "2023 through 2025" goes on until its end.
  like('(all|right) through(?! to)|through(?= (whole|entire|full))', () => 'during'),
  like('through(?= (year )?(Y#|[QH]#|O# (quarter|half)))', ({ input, index }) =>
    /[MQHY]\d|\b(since|from)\b/.test(input.slice(0, index)) ? undefined : 'thru',
  ),
  like('(up )?(until|till)|up to(?! date)|through', () => 'until'),
  like('prior to', () => 'before'),
  like('(throughout|over|within|across)(?! N)', () => 'during'),
  // "Oil apart from June" is not about the time from June on.
  like('(apart|aside) from', () => 'without'),
  // "May" and "march" are months next to a date and after words like "in".
  like(
    `(may|march)(?=_'?[YNO]?\\d|_${closeBy}(in )?(${aDate}|(may|march)_Y#))|(?<=\\b(except|excluding|without|months? but) )(may|march)|(?<=\\b(in|for|of|since|until|by|from|between|during|before|after|last|this|next|early|late|versus|against|with|than) |${aDate}_${closeBy}|(from|between|${aDate})_.* (to|until|and) )(may|march)(?!${isVerb})`,
    monthNamed,
  ),
  // "Oil production in May" without "in": at an end, or right before what is measured.
  like(
    `(?<={\\w*}[\\s-]?)(may|march)(?!${isVerb}|.* (be|have) )(?=([\\s-]{\\w+})?)`,
    (match, { isFigure }) => {
      const [, before = '', after] = match;
      const isMonth = isFigure(after ?? before) || (!after && !before && match.input.length > 5);
      return isMonth ? monthNamed(match) : undefined;
    },
  ),
  like('(Y# )?(year to date|ytd)( Y#)?', ([text], today) =>
    yearIn(text, today) === yearIn('', today) ? soFar(today) : lost,
  ),
  like('(most )?up to date', theLatest),
  // "The latest month for which both are available", "the last month with figures for both"
  like(
    `${newest} (shared|common) month|${newest} month (they|both|all) (have|share)( in common)?|${newest} month (that|where|when|with|having|(for|in|on) which)( (has|have|had|there (is|are)))?( (${aFigure})( (for|on|of|in))?)?( (they|we|you|i))?( (are|have))? (both|all)( (two|of (them|these|those)))?(( (are|is|have|has|were))? (${aFigure}|available|published|out|known|reported))*`,
    inBoth,
  ),
  // "This year, how much oil so far?" says the same thing in two places.
  like('so far|this year', ({ input }, today) =>
    /so far/.test(input) && /this year/.test(input) ? soFar(today) : undefined,
  ),
  like('so far|(to|until) (date|present|now|today)', () => ({ ...allMonths, text: 'F' })),
  like('(a )?couple( of)?', () => 'N2'),
  like('start of Y#(?=_(until|till|to|up)_)', ([text], today) => ({
    text: 'D',
    first: yearIn(text, today),
    length: 1,
  })),
  // "Since the start of 2026" and "until the end of June" are exact.
  like('(since|from) (start|since) of|(until|to) end of', ([text]) => /^\w+/.exec(text)?.[0]),

  // ----- Dates, days and weeks

  like('Y#/Y#', () => lost),
  like('{N#[-/]}?N#[-/]Y#|Y#[-/]N#{[-/]N#}?', ([text, ...isDay], today) => {
    const index = Number(/N(\d+)/.exec(text)?.[1]) - 1;
    const first = index + yearIn(text, today);
    if (isDay.some(Boolean)) return finer(/^Y/.test(text) ? first : 0);
    return index < 0 || index > 11 ? lost : { text: 'D', first, length: 1 };
  }),
  like(`{${aMonth}}-N{[23]\\d}`, ([, own, digits]) => `${own} Y20${digits}`),
  like(
    `((O#|last|final) (N# )?(day|week(end)?|half|part) of|${edge}|(\\w+day_)?[NO]#( of)?) ${aMonth}(_${itsYear})?|${aMonth} [NO]#(?! year)(_Y#)?`,
    dayIn,
  ),
  like(
    `(last|past|previous|next|coming|following) N# (day|week(end)?)|N# (day|week) (ago|back|earlier|later)|((last|this|next|past|every) )?(${weekday}|weekend|week)|today|tomorrow|weekly`,
    () => finer(),
  ),

  // ----- Months, quarters and halves

  // "The first and third quarter".
  like(
    'O{#}( {quarter|half}( year)?|(?=(_(and |or )?O#)* {quarter|half}))',
    ([, place, own, other]) => partOf(amountIn((own ?? other) as string).size, Number(place)),
  ),
  like('(quarter|q) N{[1-4]}', ([, place]) => partOf(3, Number(place))),
  // "The first six months", "the last quarter of 2025", "the first month of the year".
  like(
    `O1 N# (month|quarter)|(O#|last|final) (N# )?(month|quarter|half)(?= ${itsYear})`,
    ([text]) => {
      const { number, size, length } = amountIn(text);
      const place = /O(\d+)/.exec(text)?.[1];
      if (length > 11) return undefined;
      return number
        ? `M${place ? 1 : 13 - length}x${length}`
        : partOf(size, Number(place ?? 12 / size));
    },
  ),
  like(
    `(${notAsked}month (of )?)?${aPart}( month)?_${itsYear}|${aYear}_((in|for) )?${aPart}(?!_${itsYear})`,
    dated,
  ),
  like(
    `({this|last|past|previous|next} |${notAsked}month (of )?)?${aPart}( month(?! (on|by|during|before|after)))?`,
    ([text, lead], today) => {
      const own = partIn(text);
      const { first } = own;
      if (first > 11) return lost;
      if (!lead) return { text: 'P', ...own };
      const { now, limit } = today;
      const from = lead === 'this' ? now : lead === 'next' ? now - first + 12 : limit - lastOf(own);
      return { text: 'D', ...own, first: first + 12 * Math.floor(from / 12), isLast: from < now };
    },
  ),

  // ----- Times that are counted from another

  // "The 12 months to August 2026" and "the year ended June".
  like(
    '(((last|past) )?N# (month|quarter|year)|(?<=the )year) (to|until|ended|ending)( in)? [PD]',
    ([text], _, items) => {
      const { text: kind, first = 0, length = 1 } = items.at(-1) as Item;
      const own = amountIn(text).length;
      return { text: kind, first: first + length - own, length: own };
    },
  ),
  like('(?<=\\b(in|during) the )last year', () => lastMonths(12)),
  like(
    `({this|same} time|(same|corresponding|equivalent) (month|period|quarter|half|time)( of| in| from)?) ((last|${prior}) year|(a |N1 )?year (ago|earlier|before|prior)|(year )?{${aYear}})`,
    ([, isNow, own], today) => ({
      text: 'S',
      by: -12,
      ...(own && { first: yearIn(own, today) }),
      ...(isNow && { alone: calendar(today, 1, -12) }),
    }),
  ),
  like(
    // "Does a licence last 5 years" asks how long.
    `(?<!\\b(licen[cs]e|permit|lease|approval|certificate|it|they)s? )((month|quarter) before last|{last|past|latest|most recent|last last|this|current|next|${prior}|following|recent|coming} ((N#|{few|several|recent}) )?(month|quarter|half|year|decade))`,
    ([text, lead = '', isVague], today) => {
      const { number, count, size, length } = amountIn(text);
      const by = leads[lead];
      if (isVague || /half|decade|^recent|coming/.test(text) || (by === 0 && number)) return lost;
      // "This year", "last year" and "next year" are years, see below.
      const isYear = size > 3 && !number;
      if (by !== undefined) return isYear ? undefined : calendar(today, size, by, count);
      if (/^(pr|fol)/.test(lead)) {
        const isBack = lead[0] === 'p';
        const alone = count > 1 ? lastMonths(length) : calendar(today, size, -1);
        return {
          text: 'S',
          by: isBack ? -length : length,
          ...(count > 1 ? { length } : { size }),
          ...(isBack && { alone }),
        };
      }
      if (size === 3) return calendar(today, 3, -count, count);
      if (length > 1 && (number || lead === 'past')) return lastMonths(length);
      if (isYear) return lead === 'last' ? undefined : lost;
      // "The latest month" is the latest published one.
      return number || /^(last|past)$/.test(lead) ? calendar(today, 1, -1) : undefined;
    },
  ),
  like(
    `(same|those|these|both)( N#)? ${aUnit}|same (period|time)|(?<=\\bthe )${anAmount}(?! (before|after|prior|earlier|later|ago|back|end|of))`,
    ([text], { hasMeasure }) => {
      const { number, count, size } = amountIn(text.replace('both', 'N2'));
      return hasMeasure ? { text: 'B', size, by: number ? count : 0 } : undefined;
    },
  ),
  like(
    `${notAsked}((N#|an?) ${aUnit} (ago|back)|((N#|an?) )?${aUnit} {before|earlier|prior|previously|after|later|afterwards}(?=[,;]|$| (${joint}|${comparing})\\b| (for|in|of) {\\w+}))`,
    ([text, side, next], today) => {
      // "June and the month before for crude oil", but not "the month before in June".
      if (next && !today.isFigure(next)) return undefined;
      const { count, size, length } = amountIn(text);
      if (!side)
        return size < 12
          ? calendar(today, size, -count)
          : { text: 'S', by: -length, alone: calendar(today, 1, -length) };
      return { text: 'S', by: /^[al]/.test(side) ? length : -length, size };
    },
  ),
  like(`${notAsked}${anAmount}`, (_, { hasMeasure }) => (hasMeasure ? lost : undefined)),

  // ----- Years, and the latest month

  // It runs from October to September.
  like(`gas year( ${aYear})?`, () => lost),
  // "The year with the highest output" is no year yet.
  like(
    `((whole|full|entire|all|calendar|fiscal|financial|fy)( of)?( month)?( of| in)? )?(year )?${aYear}`,
    ([text], today) => ({
      text: 'W',
      length: 12,
      name: 'Y',
      first: yearIn(text, today),
      isWhole: /^([wea]|ful)/.test(text),
    }),
  ),
  // "2024 for the whole year" says the same year twice. Alone, it is the present one.
  like(
    '(whole|full|entire|all) year|(?<=\\b(in|for|of|since) the )year(?=[,;]|$| F)',
    ([text], today, _, line) => {
      const { first = today.now } = line.findLast((item) => /^[WD]$/.test(item.text)) ?? {};
      const own = { text: 'W', length: 12, name: 'Y', first: first - (first % 12) } as const;
      return { ...own, isWhole: text !== 'year' };
    },
  ),
  like(
    '{all month|on records?|all time|during (time|year)|(whole|entire) period|since records \\w+}|ever|(in )?history|historic(al)?',
    ([, isClear], { hasMeasure }) => (isClear || hasMeasure ? allMonths : undefined),
  ),
  like(
    `((latest|most recent)( ${orKnown})?|last (${orKnown}|figure|number|value|reading))( month)?|newest|recent|current(ly)?|presently|(right )?now|nowadays|at (present|(this )?moment)`,
    theLatest,
  ),
  like(
    `(${edge}|([ABX]|month|quarter|year) (before|after|to|until|ended|ending)) [PDWT]|since then`,
    () => lost,
  ),

  // ----- Two times, and one side of a time

  // "So far in 2025" says nothing, and "2025 to date" goes on in 2026.
  like('F( (in|of|for))? W|((since|from) )?W F', ([text], today, items) => {
    const year = items.find((item) => item.text === 'W')?.first;
    if (year === yearIn('', today)) return soFar(today);
    return text[0] === 'F' ? lost : joining(undefined, items, true);
  }),
  like(
    `${opener}?[PDWTX](-| {to|until|reach|down to|and} )[PDWTXVS]`,
    ({ 1: start, 2: sign, index, input }, _, items) => {
      // "Compare June to August" and "the difference between June and August" are about two months,
      // and "from June to August" about three.
      // In "the gap between imports and exports between June and August" two other things are.
      const [about, ...compared] = input
        .slice(0, index)
        .split(/compar|differ|gap/)
        .reverse();
      const isPair =
        compared.length > 0 &&
        !/ between |(est|peak|worst|top|m(ax|in)\w*) (and|to|versus) /.test(`${about} `) &&
        !/(\b[A-Z]\b.*){3}/.test(input);
      return (sign === 'and' && (isPair || start !== 'between')) ||
        (isPair && sign === 'to' && !start)
        ? undefined
        : joining(start, items);
    },
  ),
  like(`${opener}?[PDWT]( F| onwards?)`, ([, start], _, items) => joining(start, items, true)),
  like(`${opener}[PDWTXVASB]`, ([, start], _, items) => joining(start, items)),
  // What is left of time. Words that also mean other things are left to the count of the words:
  // "first gas", "oil production before the war". "AGO" is diesel.
  like(
    'q\\d|h\\d|\\dq|#s|season|since|recently|previously|upcoming|future|(?<=\\b(long|day|week|month|year) )ago',
    () => lost,
  ),
];
