// Two official figures for the same thing: both, why they differ, and which one this site uses.
import { monthNames } from '../../../shared/periods.ts';
import type { Context, Draft, SeriesView } from '../../contract.ts';
import { latest, mean, point, sumVolume } from '../../engine/index.ts';
import { monthsTable, statOf, textBlock } from '../../respond/blocks.ts';
import { figure, listOf, resultText, upperFirst } from '../../respond/words.ts';
import {
  also,
  explained,
  passagesOn,
  reportsOn,
  saidIn,
  type Explained,
  type Publication,
} from './passages.ts';
import { inTime, monthsOf, replyTo, rowsOf, subjectOf } from './reply.ts';
import { withoutFigure } from '../uncovered/missing.ts';

export interface Differing {
  view: SeriesView;
  /** "2026-10", "2025", or nothing for any time. */
  time: string;
  from?: Publication | undefined;
  /** "Which one is right?" */
  isChoice: boolean;
}

/** Notes on a month that give another figure for it. */
const givesAnother = /annual report gives|Another NUPRC file|Charts in|issue gives/;
const flares = 'flaring-satellite';
const reconciled = 'oil-2025-reconciled';
const compared = 'crude-sources-compared';

export const isBank = (from: Publication | undefined): boolean => /banks|cbn|jodi/.test(from ?? '');

export function differ(asked: Differing, context: Context): Draft {
  const { view, time, from } = asked;
  const { measure } = view;
  if (isBank(from)) return withBanks(asked, context);
  const isMonth = time.length > 4;
  const found = view.points.get(time);
  if (isMonth && !found) return withoutFigure(view, time);

  const { note = '' } = found ?? {};
  const isSatellite = from === 'satellite';
  // The comparison with the satellites is for one year, and it is worth reading for any.
  const passages = passagesOn(measure.id, from, isSatellite ? '' : time);
  const [first] = passages;
  const reports = isSatellite ? undefined : reportsOn(view, time);
  const seen =
    isSatellite && first
      ? rowsOf(flares, context).find(({ year }) => String(year) === time)?.total
      : undefined;
  const isDoubtful = note.startsWith('Doubtful');
  const isKnown =
    (first && (!isSatellite || !time || seen)) || givesAnother.test(note) || reports !== undefined;
  // Without the monthly figure, which would look like the one that was asked for.
  const isRefused = !isKnown && (isSatellite || (from === 'report' && time !== ''));
  // Crude oil has other publishers for most months.
  if (isMonth && !isKnown && !isRefused && measure.id === 'crude') return withBanks(asked, context);

  const subject = subjectOf(view, time);
  const months = monthsOf(time);
  const isVolume = measure.quantity === 'volume';
  const result = found
    ? point(view, time)
    : time
      ? (isVolume ? sumVolume : mean)(view, months)
      : latest(view);
  const [own, other] = pairOf(view, time, context);
  const both = [own, other].map((value) => figure(value ?? 0, measure.unit, 2));
  const share = own && other ? (own / other - 1) * 100 : undefined;
  const title = isRefused
    ? `This site has no ${isSatellite ? 'satellite estimate' : 'annual report figure'} for ${subject}`
    : seen
      ? `The World Bank’s satellite estimate for ${subject}: ${figure(Number(seen), 'billion cubic metres', 2)}`
      : isDoubtful
        ? `The figure for ${subject} is doubtful`
        : found && passages.some((item) => item.from === 'news')
          ? `A news item and the table differ for ${subject}. This site uses the table`
          : share !== undefined
            ? found
              ? `Two official figures for ${subject}: ${both[0]} in the monthly table and ${both[1]} in the annual report, after reconciliation`
              : `The monthly figures for ${subject} are ${figure(Math.abs(share), '%', 1)} ${share < 0 ? 'lower' : 'higher'} than the annual report: ${both.join(' against ')}`
            : first?.name && (!time || first.name.includes(time.slice(0, 4)))
              ? `${first.name}: ${saidIn(first, context)}`
              : isKnown
                ? (reports?.replace(/\.$/, '') ?? `Official figures for ${subject} differ`)
                : `No second official figure is recorded for ${subject}`;
  return replyTo(
    {
      title,
      reading: `Whether official figures for ${subject} differ.`,
      views: [view],
      months,
      results: [result],
      isRefused,
      blocks: isRefused
        ? []
        : [
            ...(found ? [statOf(measure, found)] : []),
            ...(isKnown || isDoubtful
              ? []
              : [
                  textBlock(
                    'What is known',
                    'This site has no other official figure for this time, and no note on a mistake. That does not prove that the figure is right.',
                  ),
                ]),
            ...(result.value === null
              ? []
              : [
                  textBlock(
                    'Which figure this site uses',
                    `The monthly table: ${resultText(result)}${found ? '' : time ? `, the ${isVolume ? 'total' : 'average'} for ${time}` : inTime(view.latest ?? '')}.`,
                  ),
                ]),
          ],
      passages,
      table: isSatellite ? flares : share === undefined ? undefined : reconciled,
    },
    context,
  );
}

/** The figure of the monthly table and the one of the annual report, for a month or a year. */
export function pairOf({ measure: { id } }: SeriesView, time: string, context: Context): number[] {
  const [year = '', month] = time.split('-');
  const label = `${month ? monthNames[Number(month) - 1] : 'Year'} ${year}`;
  const row = rowsOf(reconciled, context).find((own) => own.month === label) ?? {};
  return ['monthly', 'reconciled'].flatMap(
    (it) => Number(row[`${id === 'combined' ? 'total' : id}-${it}`]) || [],
  );
}

/** NUPRC beside the Central Bank and JODI, which publish crude oil for the same months. */
function withBanks({ time, from, isChoice }: Differing, context: Context): Draft {
  const views = (from === 'jodi' ? ['crude'] : ['crude', 'crude-cbn']).flatMap(
    (id) => context.measures.get(id) ?? [],
  );
  const rows = rowsOf(compared, context).filter(({ month }) => String(month).startsWith(time));
  const banks = from === 'cbn' || from === 'jodi' ? [from] : ['cbn', 'jodi'];
  const passages = explained.filter((item) => banks.includes(item.from ?? ''));
  const gap = Number(rows[0]?.['jodi-difference']);
  const said = passages.map((item) =>
    item.from === 'jodi' && time.length > 4
      ? `JODI is ${figure(Math.abs(gap), 'kb/d', 2)} ${gap < 0 ? 'below' : 'above'} NUPRC for crude oil${inTime(time)}`
      : saidIn(item, context),
  );
  // Without a time, the title speaks of every month and the table has the newest one.
  const months = time ? monthsOf(time) : [String(rows.at(-1)?.month)];
  return replyTo(
    {
      title: rows.length
        ? [...(isChoice ? ['This site uses NUPRC’s figures'] : []), ...said].join('. ')
        : `This site has no comparison with other publishers for crude oil${inTime(time)}`,
      reading: `Crude oil without condensate, NUPRC beside other publishers${inTime(time)}.`,
      views,
      months,
      isRefused: !rows.length,
      blocks: rows.length
        ? [
            monthsTable(
              'Figures on this site',
              views.flatMap((view) => months.map((month) => point(view, month))),
              context,
            ),
            textBlock(
              'Which figure this site uses',
              'The oil figures on this site are those of NUPRC.',
            ),
          ]
        : [],
      passages: [...passages, also.agreement],
      table: compared,
    },
    context,
  );
}

/** "Why is gas supply higher than domestic gas sales?" */
export function pair(item: Explained, context: Context): Draft | null {
  const views = item.measures.flatMap((id) => context.measures.get(id) ?? []);
  const month = views[0]?.months.findLast((own) => views.every(({ points }) => points.has(own)));
  if (!month) return null;
  const names = listOf(views.map((view) => subjectOf(view)));
  const results = views.map((view) => point(view, month));
  return replyTo(
    {
      title: `${upperFirst(names)} are different measures`,
      reading: `Why ${names} differ.`,
      views,
      months: [month],
      blocks: [
        monthsTable('The latest month that both have, in different units', results, context),
      ],
      passages: [item],
    },
    context,
  );
}

/** "Do official figures ever disagree?" */
export function overview(context: Context): Draft {
  const items = explained.filter((item) => item.name && saidIn(item, context));
  const gas = context.measures.get('gas');
  const reports = gas && reportsOn(gas, '');
  const draft = replyTo(
    {
      title: 'Yes. These are the differences this site knows of',
      reading: 'Whether official figures disagree.',
      passages: items,
    },
    context,
  );
  const list = [
    ...items.map((item) => ({ text: `${item.name}: ${saidIn(item, context)}.` })),
    ...(reports ? [{ text: `${upperFirst(subjectOf(gas))}: ${reports}` }] : []),
  ];
  return { ...draft, blocks: [{ type: 'list', label: 'Differences', items: list }] };
}
