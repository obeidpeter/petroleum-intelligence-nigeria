import { evaluate, figures, resolvePeriods, type Facts } from './facts.ts';
import type { Expectation, GoldenCase, GradedResponse, ValueRule } from './types.ts';

export interface Grade {
  /** Everything that is wrong. Empty means correct. */
  problems: string[];
  /**
   * True for the worst result: a figure for another question than the one asked. That is an answer
   * whose measure, period or operation differs, that adds up daily rates, or that shows a figure
   * where no answer was expected.
   */
  silentWrong: boolean;
}

const same = (a: string[], b: string[]) =>
  JSON.stringify([...new Set(a)].sort()) === JSON.stringify([...new Set(b)].sort());
const list = (items: string[]) => items.join(', ') || 'none';

const monthName = (period: string, month: 'long' | 'short') =>
  new Intl.DateTimeFormat('en-US', { month, year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${period}-01T00:00:00Z`),
  );
const months = (period: string | undefined) =>
  period ? [period, monthName(period, 'long'), monthName(period, 'short')] : [];
const namesMonth = (text: string, period: string) =>
  months(period).some((name) => text.toLowerCase().includes(name.toLowerCase()));

interface Figure {
  value: number;
  /** The words that belong to this figure. */
  context: string;
}

function figuresIn({ blocks }: GradedResponse): Figure[] {
  return blocks.flatMap((block): Figure[] => {
    if (block.type === 'stat')
      return [{ value: block.value, context: [block.label, block.period].join(' ') }];
    if (block.type === 'calc' && block.value !== undefined)
      return [{ value: block.value, context: `${block.label} ${block.text}` }];
    if (block.type === 'table')
      return block.rows.flatMap((row) =>
        row
          .filter((cell) => typeof cell === 'number')
          .map((value) => ({ value, context: [block.label, ...row].join(' ') })),
      );
    return [];
  });
}

/** The ways a figure may be written on the page. */
const written = (value: number | undefined) =>
  value === undefined
    ? []
    : [String(value), value.toFixed(2), value.toLocaleString('en-US')].concat(
        value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      );

/** Everything a visitor can read in the response, in lower case. */
function textOf(response: GradedResponse): string {
  const blocks = response.blocks.flatMap((block) => {
    switch (block.type) {
      case 'stat':
        return [
          block.label,
          ...written(block.value),
          block.unit,
          block.status,
          ...months(block.period),
        ];
      case 'calc':
        return [block.label, block.text, ...written(block.value), block.unit];
      case 'text':
        return [block.label, block.text];
      case 'table':
        return [
          block.label,
          ...block.columns.flatMap(({ label, unit }) => [label, unit]),
          ...block.rows.flat().flatMap((cell) => (typeof cell === 'number' ? written(cell) : cell)),
        ];
      case 'list':
        return [block.label, ...block.items.map((item) => item.text)];
    }
  });
  return [
    response.title,
    response.interpretation,
    ...blocks,
    response.coverage?.text,
    ...response.citations.map((citation) => citation.title),
    ...response.links.map((link) => link.label),
    ...(response.options ?? []).flatMap((option) => [option.label, option.question]),
  ]
    .join('\n')
    .toLowerCase();
}

/** Within 0.01 after rounding to two decimals, or within 0.05%, unless the rule sets a tolerance. */
function close(actual: number, expected: number, tolerance?: number): boolean {
  const slack = 1e-9;
  if (tolerance !== undefined) return Math.abs(actual - expected) <= tolerance + slack;
  const round = (value: number) => Math.round(value * 100) / 100;
  const allowed = Math.max(0.01, Math.abs(expected) * 0.0005);
  return Math.abs(round(actual) - round(expected)) <= allowed + slack;
}

const isDifference = (rule: ValueRule): boolean =>
  rule.fn === 'diff' ||
  (rule.fn === 'ratio' && isDifference(rule.a)) ||
  ((rule.fn === 'scale' || rule.fn === 'perDay') && isDifference(rule.of));

function checkValue(rule: ValueRule, shown: Figure[], facts: Facts): string | undefined {
  const expected = evaluate(rule, facts);
  // "Fell by 18.66" is right for a difference of -18.66.
  const size = isDifference(rule) ? Math.abs : (value: number) => value;
  const matches = shown.filter(({ value }) => close(size(value), size(expected), rule.tolerance));
  if (!matches.length) return `no figure ${expected.toFixed(2)} (${rule.fn})`;
  if (rule.fn !== 'max' && rule.fn !== 'min' && rule.fn !== 'nth') return;
  // The month that holds the figure is part of the answer.
  const holders = [...figures(rule.over, rule.measure, facts)]
    .filter(([, value]) => value === expected)
    .map(([month]) => month);
  if (!matches.some(({ context }) => holders.some((month) => namesMonth(context, month))))
    return `${expected.toFixed(2)} (${rule.fn}) is shown without its month, ${holders.join(' or ')}`;
  return;
}

/** With several measures, "latest" and the like are worked out for each. */
function expectedPeriods({ periods, measures = [] }: Expectation, facts: Facts) {
  if (periods === undefined) return;
  if (Array.isArray(periods) || /^\d/.test(String(periods)))
    return resolvePeriods(periods, '', facts);
  if (!measures.length)
    throw new Error('periods such as "latest" or a year need expect.measures as well');
  return measures.flatMap((id) => resolvePeriods(periods, id, facts));
}

/** Grades one response. Throws when the case itself cannot be worked out from data/. */
export function grade({ expect }: GoldenCase, response: GradedResponse, facts: Facts): Grade {
  const problems: string[] = [];
  let silentWrong = false;
  const check = (valid: boolean, problem: string) => {
    if (!valid) problems.push(problem);
    return valid;
  };
  /** A difference that makes an answer silently wrong. */
  const checkQuestion = (valid: boolean, problem: string) => {
    if (!check(valid, problem) && response.kind === 'answer') silentWrong = true;
  };
  const { query } = response;
  /** The assistant names the kind as well: "asset/bonga". A case may leave it out. */
  const isAbout = (id: string) =>
    query.entities.some((entity) => entity === id || entity.endsWith(`/${id}`));
  const shown = figuresIn(response);
  const text = textOf(response);
  const expected = [expect.kind].flat();

  // Worked out first, so that a broken case is found whatever the response is.
  const periods = expectedPeriods(expect, facts);
  const values = (expect.values ?? []).map((rule) => checkValue(rule, shown, facts));

  // The publisher's verbatim title is attribution, not a claim in the assistant's prose.
  // Keep it for positive attribution checks. Never skip the generated text or link labels.
  const claims = expect.avoids?.length ? textOf({ ...response, citations: [] }) : text;
  for (const phrase of expect.avoids ?? [])
    check(!claims.includes(phrase.toLowerCase()), `says "${phrase}"`);
  if (!expected.includes(response.kind)) {
    check(false, `kind ${response.kind}, expected ${expected.join(' or ')}`);
    silentWrong = response.kind === 'answer' && shown.length > 0;
    return { problems, silentWrong };
  }

  for (const phrase of expect.mentions ?? [])
    check(text.includes(phrase.toLowerCase()), `does not mention "${phrase}"`);
  for (const id of expect.entities ?? []) check(isAbout(id), `entity ${id} is missing`);
  for (const id of expect.notEntities ?? []) check(!isAbout(id), `entity ${id} does not belong`);
  if (expect.intent)
    check(
      [expect.intent].flat().includes(query.intent),
      `intent ${query.intent}, expected ${[expect.intent].flat().join(' or ')}`,
    );
  if (expect.topic && response.kind === 'not_covered')
    check(query.topic === expect.topic, `topic ${query.topic}, expected ${expect.topic}`);
  if (expect.options && response.kind === 'clarify') {
    const questions = new Set(response.options?.map((option) => option.question.trim()));
    questions.delete('');
    check(questions.size >= 2, 'fewer than two questions to choose from');
  }
  // Where a refusal is also correct, it need not carry what an answer would.
  if (expected.length > 1 && response.kind !== 'answer') return { problems, silentWrong };

  if (expect.operation)
    checkQuestion(
      [expect.operation].flat().includes(query.operation),
      `operation ${query.operation}, expected ${[expect.operation].flat().join(' or ')}`,
    );
  if (expect.measures)
    checkQuestion(
      same(query.measures, expect.measures),
      `measures ${list(query.measures)}, expected ${list(expect.measures)}`,
    );
  if (periods)
    checkQuestion(
      same(query.periods, periods),
      `periods ${list(query.periods)}, expected ${list(periods)}`,
    );
  problems.push(...values.filter((problem) => problem !== undefined));
  for (const id of expect.cites ?? [])
    check(
      response.citations.some((citation) => citation.id === id),
      `does not cite ${id}`,
    );
  if (response.kind === 'answer') {
    check(response.interpretation.trim() !== '', 'does not say how it read the question');
    check(response.blocks.length > 0, 'an answer without content');
    check(response.citations.length > 0, 'an answer without a source');
    for (const id of query.measures)
      checkQuestion(!addsDailyRates(id), `adds up the daily rates of ${id}`);
  }
  return { problems, silentWrong };

  function addsDailyRates(id: string): boolean {
    const measure = facts.measures[id];
    if (!measure?.unit.endsWith('/d')) return false;
    return [query.periods, periods ?? []].some((span) => {
      const rates = span.flatMap((period) => measure.values.get(period) ?? []);
      const sum = rates.reduce((total, rate) => total + rate, 0);
      return rates.length > 1 && shown.some(({ value }) => close(value, sum));
    });
  }
}
