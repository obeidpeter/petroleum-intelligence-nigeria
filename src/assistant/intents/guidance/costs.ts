import { costRange, type NairaRange } from '../../../shared/costs.ts';
import { formatDate, formatNumber } from '../../../shared/format.ts';
import type { Entity } from '../../../shared/types.ts';
import { text, type Context } from '../../common.ts';
import type { Block } from '../../contract.ts';

type Route = Entity.Route;
type Row = [name: string, minimum: number | null, maximum: number | null];
const row = (label: string, value?: NairaRange): Row => [
  label,
  value?.low ?? null,
  value?.high ?? null,
];
const naira = (amount: number) => '₦' + formatNumber(amount, 0);
const table = (label: string, rows: Row[]): Block => ({
  type: 'table',
  label,
  columns: ['Item', 'Low (₦)', 'High (₦)'],
  rows,
});

function combined({ startup, workingCapital }: Route): NairaRange | undefined {
  if (!startup || !workingCapital) return;
  return { low: startup.low + workingCapital.low, high: startup.high + workingCapital.high };
}

/** Only compare a budget if the user names the currency. Never assume an exchange rate. */
export function budget(q: string): number | undefined {
  const matches = [
    ...q.matchAll(
      /(₦|\bngn|\bn)?\s*(\d[\d,]*(?:\.\d+)?)\s*(billion|bn|million|mn|m|k|thousand)?\s*(naira|ngn)?\b/g,
    ),
  ].filter((m) => m[1] || m[4]);
  const [match] = matches;
  if (
    !match ||
    matches.length !== 1 ||
    !match[2] ||
    !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(match[2])
  )
    return;
  const scale = match[3]
    ? match[3].startsWith('b')
      ? 1_000_000_000
      : match[3].startsWith('m')
        ? 1_000_000
        : 1_000
    : 1;
  const value = Number(match[2]?.replaceAll(',', '')) * scale;
  return Number.isSafeInteger(value) ? value : undefined;
}

function budgetNote(amount: number, routes: Route[]) {
  return text(
    'Budget check',
    naira(amount) +
      ' including working capital. ' +
      routes
        .map((route) => {
          const range = combined(route);
          const fit = !range
            ? 'combined amount unavailable'
            : amount < range.low
              ? 'below the low estimate'
              : amount < range.high
                ? 'within the range, so the high estimate exceeds the budget'
                : 'covers the full planning range';
          return route.name + ' — ' + fit + '.';
        })
        .join(' '),
  );
}

export function costs({ data, q }: Context, routes: Route[]): Block[] {
  const amount = budget(q);
  const blocks: Block[] = [];
  const [first, second] = routes;
  if (!first) return [];
  const multiple = routes.length > 1;
  const workingOnly = /working capital/.test(q) && !/start[ -]?up|start|total|combined/.test(q);
  const rankedBy = workingOnly ? 'workingCapital' : 'startup';
  const label = workingOnly ? 'working capital' : 'startup';
  if (
    multiple &&
    /least|cheap|expensive|lowest|highest|smallest|most capital|least capital/.test(q)
  ) {
    const high = /expensive|highest|most capital/.test(q);
    const withEstimates = routes.filter((route) => route[rankedBy]);
    const target = high ? withEstimates.at(-1) : withEstimates[0];
    if (target)
      blocks.push(
        text(
          'Comparison',
          target.name +
            ' has the ' +
            (high ? 'highest' : 'lowest') +
            ' minimum ' +
            label +
            ' allowance among the listed routes with estimates. Actual quotes can change the ranking.',
        ),
      );
  }
  if (amount !== undefined) blocks.push(budgetNote(amount, routes));
  const rows: Row[] = [];
  for (const route of routes) {
    const prefix = multiple ? route.name + ' · ' : '';
    if (!workingOnly) rows.push(row(prefix + 'Startup', route.startup));
    rows.push(row(prefix + 'Working capital', route.workingCapital));
    if (amount !== undefined || /total|together|combined|altogether|including|all.in/.test(q))
      rows.push(row(prefix + 'Combined', combined(route)));
  }
  if (routes.length === 2 && second && /difference|gap|more|less|cheaper|higher|lower/.test(q)) {
    const a = first[rankedBy],
      b = second[rankedBy];
    if (a && b) {
      const low = b.low - a.low,
        high = b.high - a.high;
      blocks.push({
        type: 'calc',
        label: 'Difference at the low end',
        value: low,
        unit: 'NGN',
        text: second.name + ' minus ' + first.name + ' for ' + label + ' at the low end.',
      });
      blocks.push({
        type: 'calc',
        label: 'Difference at the high end',
        value: high,
        unit: 'NGN',
        text: second.name + ' minus ' + first.name + ' for ' + label + ' at the high end.',
      });
    }
  }
  blocks.push(table('Illustrative planning allowances', rows));
  if (!multiple) {
    if (
      /costs?|budget|break[ -]?down|items?|equipment|cylinders?|tools?|premises|training|devices|prototype|workshop|insurance|contingency|spares/.test(
        q,
      ) &&
      !workingOnly
    ) {
      blocks.push(
        table(
          'Included in startup',
          first.costs.map((cost) => row(cost.label, costRange(cost, data.fees))),
        ),
      );
    }
    if (first.workingCapitalBasis)
      blocks.push(text('Working capital assumptions', first.workingCapitalBasis));
    blocks.push(text('Before spending', first.costNote));
  }
  const date = routes.map((r) => r.reviewedOn).sort()[0];
  blocks.push(
    text(
      'Basis' + (date ? ' · reviewed ' + formatDate(date) : ''),
      'These are illustrative route estimates. The linked sources give context and guidance. Obtain three dated local quotes and confirm fees before spending.',
    ),
  );
  return blocks;
}
