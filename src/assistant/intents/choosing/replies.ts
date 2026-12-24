// Several routes in one reply: the list, the cheapest, what fits a budget, two side by side. Only
// some routes have a total. The others are named as such, and never as cheaper or dearer.
import { formatCount, formatMoney, formatMoneyRange } from '../../../shared/format.ts';
import type { Draft, Operation } from '../../contract.ts';
import { listOf, capital } from '../../respond/words.ts';
import {
  allowances,
  namedIn,
  permitCites,
  replyAbout,
  textOn,
  type Blocks,
  type Business,
  type Route,
} from '../business.ts';

type Routes = readonly Route[];
type Costed = Route & Required<Pick<Route, 'startup' | 'workingCapital'>>;
type Range = Costed['startup'];
const amounts = [
  'to start',
  'of working capital',
  'for start and working capital together',
] as const;
export type Amount = (typeof amounts)[number];

const isCosted = (route: Route): route is Costed =>
  route.startup !== undefined && route.workingCapital !== undefined;
const naira = (value: number) => formatMoney(value, 'NGN');
const money = ({ low, high }: Range) => formatMoneyRange(low, high, 'NGN');
const rangeOf = ({ startup, workingCapital }: Costed, amount: Amount): Range =>
  amount === 'to start'
    ? startup
    : amount === 'of working capital'
      ? workingCapital
      : { low: startup.low + workingCapital.low, high: startup.high + workingCapital.high };
const sorted = (routes: Routes, amount: Amount) =>
  routes
    .filter(isCosted)
    .sort(
      (a, b) =>
        rangeOf(a, amount).low - rangeOf(b, amount).low ||
        rangeOf(a, amount).high - rangeOf(b, amount).high,
    );

const citesFor = (routes: Routes) =>
  routes.flatMap((route) => {
    const named = namedIn(route, route.costNote);
    return named.length ? named.slice(0, 2) : permitCites(route, 1);
  });

/** What is not known is not called cheap or expensive. */
const withoutTotal = (routes: Routes): Blocks =>
  textOn(
    'No total on this site',
    routes.length
      ? `${routes.map(({ name }) => name).join('; ')}: no total, because some costs need a quote. That does not make ${routes.length > 1 ? 'them' : 'it'} cheaper or more expensive.`
      : '',
  );

const toAll = { label: 'See all business routes', to: 'business' };

/** Every route, or those that fit a filter. `what` says which. */
export function listRoutes(
  routes: Routes,
  what: string,
  biz: Business,
  noteOf: (route: Route) => string = ({ startup, tier }) =>
    startup ? `${money(startup)} to start` : tier.toLowerCase(),
): Draft | null {
  return routes.length
    ? {
        ...replyAbout(
          routes,
          {
            title: `${capital(formatCount(routes.length, 'business route'))}${what}`,
            operation: 'list',
            blocks: [
              {
                type: 'list',
                label: 'Business routes',
                items: routes.map((route) => ({
                  text: `${route.name}: ${noteOf(route)}`,
                  to: `business/${route.id}`,
                })),
              },
            ],
            cites: citesFor(routes),
          },
          biz,
        ),
        reading: `The business routes on this site${what}.`,
        links: [toAll],
      }
    : null;
}

/** The routes by an amount. `place` is 2 for the second cheapest, and 0 asks for all in order. */
export function rankRoutes(
  routes: Routes,
  from: 'lowest' | 'highest',
  place: number,
  amount: Amount,
  biz: Business,
): Draft | null {
  const costed = sorted(routes, amount);
  if (from === 'highest') costed.reverse();
  const chosen = costed[Math.max(0, place - 1)];
  if (!chosen) return null;
  const count = `${formatCount(costed.length, 'route')} with a total`;
  const draft = replyAbout(
    place ? chosen : costed,
    {
      title: place
        ? `${chosen.name}: ${money(rangeOf(chosen, amount))} ${amount}, ${place > 1 ? `number ${place} from the ${from}` : `the ${from} range`} of the ${count}`
        : `The ${count}, from the ${from}`,
      operation: !place ? 'rank' : from === 'lowest' ? 'min' : 'max',
      blocks: [
        ...allowances(costed.map((route) => [route.name, rangeOf(route, amount)])),
        ...withoutTotal(routes.filter((route) => !isCosted(route))),
      ],
      cites: citesFor(costed),
      links: [toAll],
    },
    biz,
  );
  return {
    ...draft,
    reading: `Business routes by the amount ${amount}, the ${from} first. Only routes with a total can be compared.`,
  };
}

/** Whether a sum covers the start and the working capital of each route. */
export function withinBudget(routes: Routes, budget: number, biz: Business): Draft {
  const [, , both] = amounts;
  const costed = sorted(routes, both);
  const [first] = routes;
  const sum = naira(budget);
  const fitting = costed.filter((route) => rangeOf(route, both).low <= budget);
  const covers = (route: Costed) => {
    const { low, high } = rangeOf(route, both);
    if (budget < low) return 'is below the low end';
    return budget < high ? 'covers the low end but not the high end' : 'covers the whole range';
  };
  const [only] = costed;
  const title =
    routes.length === 1
      ? only
        ? `${only.name}: ${sum} ${covers(only)} of ${money(rangeOf(only, both))} ${both}`
        : `${first?.name}: this site has no total to compare with ${sum}`
      : fitting.length
        ? `With ${sum}: ${listOf(fitting.map(({ name }) => name))}, at the low end of the costs`
        : `With ${sum}: none of the ${formatCount(costed.length, 'route')} that have a total`;
  return {
    ...replyAbout(
      fitting.length ? fitting : costed.length ? costed : routes,
      {
        title,
        operation: 'compare',
        blocks: [
          ...allowances(
            costed.flatMap((route) =>
              amounts
                .slice(routes.length > 1 && !fitting.includes(route) ? 2 : 0)
                .map(
                  (amount) =>
                    [
                      `${route.name}, ${amount.replace('of ', '')}`,
                      rangeOf(route, amount),
                    ] as const,
                ),
            ),
          ),
          ...textOn(
            `What ${sum} covers`,
            costed.map((route) => `${route.name}: ${sum} ${covers(route)}.`).join(' '),
          ),
          ...withoutTotal(routes.filter((route) => !isCosted(route))),
          ...textOn('Why', only ? '' : `${first?.costNote.split('. ')[0]}.`),
        ],
        cites: citesFor(costed.length ? costed : routes),
      },
      biz,
    ),
    reading: `${routes.length > 3 ? 'All business routes' : listOf(routes.map(({ name }) => name))}, with a budget of ${sum}.`,
  };
}

/** Two or more routes side by side, without a word on which one is better. */
export function compareRoutes(
  routes: Routes,
  operation: Extract<Operation, 'compare' | 'difference' | 'min' | 'max'>,
  biz: Business,
): Draft {
  const costed = sorted(routes, 'to start');
  const others = routes.filter((route) => !isCosted(route));
  const [low, high] = [costed[0], costed.at(-1)];
  const isPair = costed.length === 2 && !others.length;
  const gaps =
    low && high && costed.length === 2
      ? (['low', 'high'] as const).map((end) => ({
          end,
          value: high.startup[end] - low.startup[end],
          text: `${naira(high.startup[end])} less ${naira(low.startup[end])}`,
        }))
      : [];
  const chosen = operation === 'max' ? high : low;
  const title =
    chosen && !others.length && (operation === 'min' || operation === 'max')
      ? `${chosen.name}: ${money(chosen.startup)} to start, the ${operation === 'max' ? 'highest' : 'lowest'} of the ${formatCount(costed.length, 'route').split(' ')[0]}`
      : isPair
        ? `${high?.name} costs ${gaps.map(({ value }) => naira(value)).join(' to ')} more to start than ${low?.name}`
        : costed.length
          ? `${listOf(costed.map((route) => `${route.name}: ${money(route.startup)} to start`))}${others.length ? `, and no total for ${listOf(others.map(({ name }) => name))}` : ''}`
          : `${listOf(routes.map(({ name }) => name))}: no total for ${routes.length > 2 ? 'any of them' : 'either'}`;
  return replyAbout(
    routes,
    {
      title,
      part: 'side by side',
      operation,
      blocks: [
        ...allowances(
          costed.flatMap((route) =>
            amounts
              .slice(0, 2)
              .map(
                (amount) =>
                  [`${route.name}, ${amount.replace('of ', '')}`, rangeOf(route, amount)] as const,
              ),
          ),
        ),
        ...gaps.map(({ end, value, text }) => ({
          type: 'calc' as const,
          label: `Difference at the ${end} end`,
          text: `${text} is ${naira(value)}.`,
          value,
          unit: 'naira',
          digits: 0,
        })),
        ...withoutTotal(others),
        ...routes.flatMap(({ name, promise }) => textOn(name, promise)),
        ...textOn('No recommendation', 'This site does not say which business to choose.'),
      ],
      cites: citesFor(routes),
    },
    biz,
  );
}
