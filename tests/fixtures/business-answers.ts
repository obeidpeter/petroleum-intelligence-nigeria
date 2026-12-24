// Asks the intents about business routes, and compares a reply with what a question in business.ts
// expects.
import type { AskResponse, IntentModule } from '../../src/assistant/contract.ts';
import choosing from '../../src/assistant/intents/choosing/index.ts';
import fees from '../../src/assistant/intents/fees/index.ts';
import routes from '../../src/assistant/intents/routes/index.ts';
import rules from '../../src/assistant/intents/rules/index.ts';
import { trace } from '../../src/assistant/pipeline.ts';
import { formatMoney } from '../../src/shared/format.ts';
import { realContext } from './assistant.ts';
import type { BusinessQuestion } from './business.ts';

/** These four divide the questions about business routes among themselves. */
export const businessIntents: Record<string, IntentModule> = { choosing, fees, routes, rules };

/** Asks them without the rest of the assistant, or only those that are given. */
export const askBusiness = (question: string, intents = businessIntents): AskResponse =>
  trace(question, realContext, { intents }).response;

export const routeOf = (id: string) => {
  const route = realContext.data.routes.find((item) => item.id === id);
  if (!route) throw new Error(`No route ${id}`);
  return route;
};

/**
 * The amount of a reference: "table/row", or a place in a route, "route:startup.low" and
 * "route:costs.2.high".
 */
export function amountOf(reference: string): { value: number; text: string } {
  const [table = '', id] = reference.split('/');
  const row = realContext.data.fees
    .find((item) => item.id === table)
    ?.rows.find((item) => item.id === id);
  if (typeof row?.amount === 'number')
    return {
      value: row.amount,
      text: row.amount ? formatMoney(row.amount, row.currency) : 'no fee',
    };
  const [route = '', path = ''] = reference.split(':');
  const { startup, workingCapital, costs } = routeOf(route);
  const [part, end] = path.split(/\.(?=low|high)/);
  const range =
    part === 'startup'
      ? startup
      : part === 'workingCapital'
        ? workingCapital
        : costs[Number(part?.replace('costs.', ''))];
  const value = range?.[end === 'low' ? 'low' : 'high'];
  if (value === undefined) throw new Error(`No amount ${reference}`);
  return { value, text: formatMoney(value, 'NGN') };
}

export const routesIn = ({ query }: AskResponse): string[] =>
  query.entities.flatMap((entity) => /^route\/(.+)/.exec(entity)?.[1] ?? []);

/**
 * Whether an amount stands in a table, in a calculation or in `words`, which are those of the whole
 * reply unless a test looks at a part of them.
 */
export function hasAmount(
  response: AskResponse,
  reference: string,
  words = JSON.stringify(response),
): boolean {
  const { value, text } = amountOf(reference);
  const isInBlock = response.blocks.some(
    (block) =>
      ('value' in block && block.value === value) ||
      (block.type === 'table' && block.rows.some((row) => row.includes(value))),
  );
  const escaped = text.replace(/[$.]/g, '\\$&');
  return isInBlock || new RegExp(`${escaped}(?![\\d,]*\\d)`, 'i').test(words);
}

/** What is wrong with the reply to a question of the fixture. Empty when nothing is. */
export function problemsWith(question: BusinessQuestion, response: AskResponse): string[] {
  const text = JSON.stringify(response).toLowerCase();
  const has = (words: string) => text.includes(words.toLowerCase());
  const about = routesIn(response);
  return [
    ...(response.kind === 'answer' ? [] : [`is ${response.kind}`]),
    ...(question.routes ?? []).filter((id) => !about.includes(id)).map((id) => `not about ${id}`),
    ...(question.amounts ?? []).filter((id) => !hasAmount(response, id)).map((id) => `lacks ${id}`),
    // A sentence beside the answer may name the lowest and the highest fee of the schedule.
    ...(question.notAmounts ?? [])
      .filter((id) => hasAmount(response, id, response.title))
      .map((id) => `has ${id}`),
    ...(question.says ?? []).filter((words) => !has(words)).map((words) => `lacks "${words}"`),
    ...(question.never ?? []).filter(has).map((words) => `says "${words}"`),
    ...(question.cites ?? [])
      .filter((id) => !response.citations.some((citation) => citation.id === id))
      .map((id) => `does not cite ${id}`),
  ].map((problem) => `${question.ask} => ${response.title}: ${problem}`);
}
