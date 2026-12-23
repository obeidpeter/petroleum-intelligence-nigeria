import {
  addMonths,
  monthNames,
  periodRange,
  quarterOf,
  quarterPeriods,
  toPeriod,
} from '../../../shared/periods.ts';

const cardinal = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');
const ordinal =
  'zero first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(
    ' ',
  );
export const countOf = (s = '') =>
  Number.parseInt(s, 10) || Math.max(ordinal.indexOf(s), cardinal.indexOf(s), 0);

export interface Window {
  months: string[];
  groups?: string[][];
  problem?: string;
  choices?: string[];
  day?: boolean;
}
const problem = (reason: string): Window => ({ months: [], problem: reason });

const names = monthNames.map((name) => name.toLowerCase());

// A transposition, omission, insertion or substitution is recoverable when it
// identifies just one full month. Never fuzz short abbreviations.
function close(word: string, month: string) {
  if (Math.abs(word.length - month.length) > 1) return false;
  if (month.length > word.length) return close(month, word);
  let at = 0;
  while (at < month.length && word[at] === month[at]) at++;
  if (word.length !== month.length) return word.slice(at + 1) === month.slice(at);
  return (
    word.slice(at + 1) === month.slice(at + 1) ||
    (word[at] === month[at + 1] &&
      word[at + 1] === month[at] &&
      word.slice(at + 2) === month.slice(at + 2))
  );
}

function monthCandidates(word: string) {
  const exact = names.findIndex(
    (name) =>
      name === word || name.slice(0, 3) === word || (word === 'sept' && name === 'september'),
  );
  if (exact >= 0) return [exact + 1];
  if (
    word.length < 4 ||
    /^(just|jury|junk|jump|jane|duly|must|match|much|march[es]+|juniors?)$/.test(word)
  )
    return [];
  return names.flatMap((name, i) => (name.length > 3 && close(word, name) ? [i + 1] : []));
}

const yearMonths = (year: number, start = 1, count = 12) =>
  Array.from({ length: count }, (_, i) => toPeriod(year, start + i));
const unique = (months: string[]) => [...new Set(months)].sort();
const join = (groups: string[][]): Window => ({
  months: unique(groups.flat()),
  ...(groups.length > 1 ? { groups } : {}),
});

// Calendar references use the date supplied by the caller. A bare month uses
// the reporting year, so a later calendar year cannot move all undated queries.
export function readWindow(q: string, now: string, latest: string, comparison: boolean): Window {
  const current = now.slice(0, 7);
  q = q.replace(
    /\b(?:year[ -](?:on|over|to)[ -]year|same (?:month|period) (?:of )?(?:the )?(?:last|previous) year|a year earlier)\b/g,
    'yoy',
  );
  const yearNow = Number(now.slice(0, 4));
  const years = [...q.matchAll(/\b(20\d\d)\b/g)].map((m) => Number(m[0]));
  const year =
    years[0] ??
    (/\b(?:last|previous) (?:year|yr)\b/.test(q)
      ? yearNow - 1
      : /\b(?:this (?:year|yr)|year.to.date|ytd|so far)\b/.test(q)
        ? yearNow
        : Number(latest.slice(0, 4)));
  if (year < 2000 || /\b(?!20)\d{4}\b(?!\s*(?:k?b|barrels?|mmscf))/.test(q))
    return problem(
      'This year is outside the supported calendar. Use a month and year between 2000 and 2099.',
    );
  if (
    /\b(?:today|yesterday|tomorrow|daily data|daily figures|last week|this week|weekly|which day|what day|production day|on the day)\b/.test(
      q,
    )
  )
    return { months: [], day: true };
  if (/\b(?:q[05-9]|q\d\d+|h[03-9])\b/.test(q))
    return problem('Choose a quarter from Q1 to Q4, or H1 or H2.');
  let day = /\bon (?:the )?\d\d?(?:st|nd|rd|th)?\b(?![/-]\d)|\b20\d\d-\d\d-\d\d\b/.test(q);
  const named: string[] = [];
  const quarters: string[][] = [];
  const halves: string[][] = [];
  const words = /\b(?:20\d\d[-/][0-9]{1,2}|\d{1,2}[-/]20\d\d|q[1-4]|h[12]|[a-z]+)\b/g;
  for (const match of q.matchAll(words)) {
    const word = match[0];
    const before = q.slice(0, match.index);
    const after = q.slice(match.index + word.length);
    const localYear = Number(
      after.match(/^[., /-]+(?:of )?(20\d\d)\b/)?.[1] ??
        before.match(/\b(20\d\d)[ -]+$/)?.[1] ??
        year,
    );
    if (/^\d/.test(word)) {
      const [a, b] = word.split(/[-/]/).map(Number) as [number, number];
      const [y, m] = a >= 2000 ? [a, b] : [b, a];
      if (m < 1 || m > 12) return problem('Use a month between 01 and 12.');
      named.push(toPeriod(y, m));
      continue;
    }
    if (/^q[1-4]$/.test(word) || word === 'quarter') {
      const qualifier = before.trim().split(' ').at(-1);
      if (word === 'quarter' && qualifier && ['last', 'previous', 'this'].includes(qualifier)) {
        quarters.push(
          quarterPeriods(quarterOf(qualifier === 'this' ? current : addMonths(current, -3))),
        );
        continue;
      }
      const number = word === 'quarter' ? countOf(qualifier) : Number(word[1]);
      if (number >= 1 && number <= 4) quarters.push(quarterPeriods(`${localYear}-Q${number}`));
      continue;
    }
    if (/^h[12]$/.test(word) || word === 'half') {
      const n = word === 'half' ? countOf(before.trim().split(' ').at(-1)) : Number(word[1]);
      if (n === 1 || n === 2) halves.push(yearMonths(localYear, n === 1 ? 1 : 7, 6));
      continue;
    }
    if (
      word === 'may' &&
      (/\bhow $/.test(before) || /^ (?:i|we|you|have|be|one|it|the|there)\b/.test(after))
    )
      continue;
    const choices = monthCandidates(word);
    if (choices.length > 1)
      return {
        months: [],
        problem: 'That spelling could mean more than one month.',
        choices: choices.map((n) => toPeriod(localYear, n)),
      };
    const month = choices[0];
    if (!month || /\b(?:not|except|excluding) (?:in |for )?$/.test(before)) continue;
    if (
      /^\s+\d{1,2}(?:st|nd|rd|th)?\b/.test(after) ||
      /\b\d{1,2}(?:st|nd|rd|th)? (?:of )?$/.test(before)
    )
      day = true;
    named.push(toPeriod(localYear, month));
  }
  const groups = [...quarters, ...halves].sort((a, b) => (a[0] ?? '').localeCompare(b[0] ?? ''));
  if (named.length) {
    const periods = unique(named);
    const first = periods[0] as string;
    const last = periods.at(-1) as string;
    const since =
      /\b(?:since|after|(?:until|to|till|through) (?:now|today|date|the latest))\b/.test(q);
    if (since && periods.length === 1 && first <= latest)
      return { months: periodRange(first, latest) };
    const interval =
      periods.length === 2 &&
      !comparison &&
      /\b(?:to|through|until|till|between|thru)\b|[a-z\s][-–—]|\d\s+[-–—]\s+/.test(q);
    const months = interval ? periodRange(first, last) : periods;
    return { ...join([...groups, months]), day };
  }
  if (groups.length) return join(groups);
  if (/\b(?:by quarter|quarterly|which quarter|what quarter|each quarter|per quarter)\b/.test(q))
    return join([1, 2, 3, 4].map((n) => quarterPeriods(`${year}-Q${n}`)));
  // Reject a malformed date rather than silently choosing the last month.
  if (
    /\b(?:20\d\d[-/]\d{3,}|\d{1,2}[-/]\d{2}|\d{4}[-/]\d{4}[-/]\d+)\b/.test(q) ||
    (/\b(?:in|during|for|since|between|from) [a-z]+(?:[ ,]+20\d\d)?[.?! ]*$/.test(q) &&
      !/\b(?:production|data|oil|gas|output|condensates?|liquids|crude|nigeria|naija|sales|months?|year|percent|mmscf|bscf|million|total|figures?|volume|barrels?|december|kb|q[1-4])(?:[ ,]+20\d\d)?[.?! ]*$/.test(
        q,
      ) &&
      !/\b(?:last|this|the|previous|next) (?:month|year)\b/.test(q))
  )
    return problem(
      'I could not identify a supported date or scope. Specify a month and a four-digit year, such as 2026-05.',
    );

  if (/\b(?:last|this|current|previous|next) month\b|\bmonth before last\b/.test(q)) {
    const delta = /month before last/.test(q)
      ? -2
      : /(?:this|current) month/.test(q)
        ? 0
        : /next month/.test(q)
          ? 1
          : -1;
    return { months: [addMonths(current, delta)] };
  }
  const relative = q.match(/\b(\w+) months? ago\b/);
  if (relative) {
    const n = relative[1] === 'a' ? 1 : countOf(relative[1]);
    if (n < 1 || n > 120)
      return problem('Please specify a shorter monthly interval or a start and end date.');
    return { months: [addMonths(current, -n)] };
  }
  const spans = [
    ...q.matchAll(
      /\b(first|last|past|previous|latest|most recent) (\w+) (?:(published|reported|available|complete) )?(months|quarters)\b/g,
    ),
  ];
  if (spans.length) {
    const ranges: string[][] = [];
    if (years.length && new Set(years).size > 1)
      return problem('For different years, please specify explicit start and end months.');
    for (const [, which, count, basis, unit] of spans) {
      const n = countOf(count);
      const width = unit === 'quarters' ? 3 : 1;
      const length = n * width;
      const calendar =
        which === 'first' ||
        (which === 'last' && !basis && (years.length > 0 || /of (?:the |this )?year/.test(q)));
      if (n < 1 || length > (calendar ? 12 : 120))
        return problem('Specify a shorter interval or name the start and end months.');
      if (calendar) {
        ranges.push(yearMonths(year, which === 'first' ? 1 : 13 - length, length));
        continue;
      }
      const published = (basis && basis !== 'complete') || which === 'latest';
      let end = published ? latest : addMonths(current, -1);
      if (published && years.length && !end.startsWith(year + '-'))
        return problem(
          'The latest published month is outside that year. Please specify the reporting months.',
        );
      if (width === 3) end = addMonths(end, -(Number(end.slice(-2)) % 3));
      ranges.push(periodRange(addMonths(end, 1 - length), end));
    }
    return join(ranges);
  }
  if (/\b(?:year.to.date|ytd)\b/.test(q) && year === yearNow)
    return { months: periodRange(toPeriod(year, 1), current) };
  if (/\b(?:last|previous) (?:year|yr)\b/.test(q) && !years.length)
    return { months: yearMonths(year) };
  if (years.length || /\b(?:year|yr|so far)\b/.test(q)) {
    const all = [...new Set(years)];
    if (all.length === 2 && /\b(?:to|through|until|between)\b/.test(q) && !comparison) {
      if (Math.max(...all) - Math.min(...all) > 10)
        return problem('Select a range of up to ten years.');
      return { months: periodRange(toPeriod(Math.min(...all), 1), toPeriod(Math.max(...all), 12)) };
    }
    return all.length ? join(all.map((y) => yearMonths(y))) : { months: yearMonths(year) };
  }
  if (/\b(?:quarter|half|ago|years|months ago|weeks?)\b/.test(q))
    return problem('Please specify a month or quarter and year.');
  return { months: [] };
}
