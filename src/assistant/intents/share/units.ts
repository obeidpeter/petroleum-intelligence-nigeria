// A figure in the unit that the visitor wants: "gas production in Bscf per day". The published figure
// always stands next to it.
import { digitsFor, readUnit } from '../../../shared/conversion.ts';
import { formatPeriods } from '../../../shared/periods.ts';
import type {
  Block,
  Calculation,
  Context,
  Draft,
  Operation,
  OperationValue,
  Span,
  TaggedQuestion,
} from '../../contract.ts';
import { max, mean, min, point, sumVolume } from '../../engine/index.ts';
import { covers, calcOf, noSingleDays, statOf, prose, viewsTable } from '../../respond/blocks.ts';
import { headline, nameInText, operationHeadline, textOf, capital } from '../../respond/words.ts';
import { askedIn, countsBefore, linksBefore, phrasesIn } from '../asked.ts';
import {
  missingBlocks,
  partOf,
  publishedBlocks,
  queryOf,
  titleTime,
  type Part,
} from '../figures.ts';
import { inWantedUnit, type Wanted } from '../wanted.ts';
import { unique } from '../../../shared/unique.ts';

type Name = 'mean' | 'sum' | 'max' | 'min';

export interface UnitRequest {
  /** In the published unit. */
  part: Part;
  unit: Span<'unit'>;
  wanted: Wanted;
  /** The volume of whole months was asked for: "how many barrels". */
  isAmount: boolean;
  operation?: Name;
  isLatest: boolean;
  /** "Per month": the average month of several. */
  isMonthly: boolean;
  uses: Span[];
  words: number[];
}

const offeredHere: readonly OperationValue['name'][] = ['mean', 'sum', 'max', 'min', 'list'];

export function readUnits(q: TaggedQuestion, ctx: Context): UnitRequest | undefined {
  const asked = askedIn(q);
  if (!asked) return undefined;
  const { measures, periods, operations, units, ruledOut, negations } = asked;
  const [measure, ...others] = measures;
  const [unit, ...moreUnits] = units;
  if (!measure || others.length || !unit || moreUnits.length) return undefined;
  // "Not thousands" is understood next to the unit that is meant.
  if (ruledOut.some((span) => span.type !== 'unit')) return undefined;
  if (operations.some(({ value }) => !offeredHere.includes(value.name))) return undefined;
  const names = operations.flatMap(({ value }) => (value.name === 'list' ? [] : value.name));
  if (names.length > 1) return undefined;
  const [id, ...more] = measure.value.ids;
  const view = ctx.measures.get(id ?? '');
  if (!view || more.length) return undefined;
  const part = partOf(view, periods);
  const wanted = inWantedUnit(view, unit.value, part.months);
  if (!wanted) return undefined;

  const counting = countsBefore(q, units);
  const [operation] = names as Name[];
  return {
    part,
    unit,
    wanted,
    isAmount: counting.length > 0 || operation === 'sum',
    ...(operation ? { operation } : {}),
    isMonthly: operations.some(({ value }) => value.name === 'list'),
    isLatest: periods.every(({ value }) => value.form === 'latest'),
    uses: [measure, ...periods, ...operations, ...units, ...ruledOut, ...negations, ...counting],
    words: [
      ...phrasesIn(q, ['convert', 'converted', 'expressed', 'full number']),
      ...linksBefore(q, units, ['to', 'into', 'as']),
    ],
  };
}

export function answerUnits(request: UnitRequest): Draft {
  const { part, unit, wanted, isAmount, operation, isLatest, isMonthly } = request;
  const { measure } = part.view;
  const time = titleTime([part]) ?? '';
  const name = nameInText(measure);
  const { months } = part;
  const [only, ...others] = months;
  const published = months.map((month) => point(part.view, month));
  const found = published.filter((it) => it.value !== null);
  const plain = headline(name, time);
  // "Per day" and "daily" name no unit of their own.
  const inUnit = unit.value.unit === undefined ? 'for an average day' : `in ${unit.surface}`;
  const reading = `${headline(`${name} ${inUnit}`, time)}${isLatest ? ', the latest published month' : ''}.`;
  const asked = (own: Operation, results: readonly Calculation[]) => queryOf(own, [part], results);
  const ownOperation: Operation = isLatest ? 'latest' : others.length ? 'list' : 'point';

  if (!wanted.view || !found.length)
    return {
      kind: 'not_covered',
      title: wanted.view
        ? `No figure for ${name}, ${time}`
        : `${capital(name)} cannot be given in ${unit.value.unit ?? unit.surface}`,
      reading,
      query: asked(ownOperation, published),
      blocks: [
        ...(wanted.refusal ? [{ type: 'text' as const, label: 'Why', text: wanted.refusal }] : []),
        ...(found.length && !others.length
          ? found.flatMap(({ points }) => points.map((item) => statOf(measure, item)))
          : []),
        ...(found.length ? [] : missingBlocks([part])),
      ],
      results: published,
    };

  // The highest day of a month: nobody publishes the days.
  const isExtreme = operation === 'max' || operation === 'min';
  if (isExtreme && !others.length)
    return {
      kind: 'not_covered',
      title: `${plain}: no figures for single days`,
      reading,
      query: asked(ownOperation, published),
      blocks: [
        noSingleDays,
        ...found.map((it) => prose('The average day', `${time}: ${textOf(it)}.`)),
      ],
      results: published,
    };

  const { view, volume } = wanted;
  const isSame = view === part.view;
  // "In litres" is the whole volume of several months, and the average day of a single one.
  const isWhole = isAmount || (others.length > 0 && !isExtreme && unit.value.per === undefined);
  const main = isWhole && volume ? volume : view;
  const other = main === volume ? view : volume;
  const table = (label: string): Block[] =>
    others.length && months.length <= 24
      ? [viewsTable(label, isSame && !volume ? [main] : unique([main, part.view]), months)]
      : [];

  // Several months of an amount are added up: "how many barrels in 2025".
  const isRateOnly = main.measure.quantity !== 'volume';
  const work =
    operation ?? (others.length ? (isMonthly || isRateOnly ? 'mean' : 'sum') : undefined);
  if (work) {
    const run = { mean, sum: sumVolume, max, min }[work];
    const worked = run(main, months);
    // The converted months are rounded, so their total has no more digits than they have.
    const result = {
      ...worked,
      digits: isSame ? worked.digits : Math.min(worked.digits, digitsFor(worked.value ?? 0)),
    };
    // The largest volume and the largest daily rate can occur in different months.
    // Report the original amount for the selected month, not a second maximum.
    const source = run(part.view, worked.months ?? months);
    const sourceText =
      work === 'mean' && measure.quantity === 'volume'
        ? `The average monthly volume is ${textOf(source)}.`
        : work === 'mean' && measure.quantity === 'rate'
          ? `The average daily rate is ${textOf(source)}.`
          : `This is ${textOf(source)}.`;
    const placed = 'months' in result ? formatPeriods(result.months as string[]) : undefined;
    const subject = operationHeadline(work, [measure], time);
    const rhythm = work === 'mean' && main.measure.quantity === 'volume' ? ' a month' : '';
    return {
      kind: result.value === null ? 'not_covered' : 'answer',
      title:
        result.value === null
          ? `No result for ${name}, ${time}`
          : `${subject}: ${textOf(result)}${rhythm}${placed ? ` (${placed})` : ''}`,
      reading: `${subject}, ${inUnit}.`,
      query: asked(work, [result]),
      blocks: [
        ...(placed
          ? result.points
              .filter(({ value }) => value === result.value)
              .map((item) => statOf(main.measure, item))
          : [
              calcOf(
                work === 'mean' ? 'Average' : 'Total',
                result.value === null
                  ? (result.refusal ?? '')
                  : `${formatPeriods(result.used)}: ${textOf(result)}${rhythm}.`,
                result,
              ),
            ]),
        ...(source.value === null ||
        source.unit === result.unit ||
        (worked.months && worked.months.length > 1)
          ? []
          : [
              calcOf(
                measure.formula ? 'Before conversion' : 'In the published unit',
                sourceText,
                source,
              ),
            ]),
        ...(isExtreme && unit.value.unit === undefined ? [noSingleDays] : []),
        ...table('By month'),
      ],
      results: [result],
    };
  }

  const results = months.map((month) => point(main, month));
  const month = only as string;
  const [result] = results as [Calculation];
  const second = other && other !== part.view ? point(other, month) : undefined;
  const isRate = (text: string) => readUnit(text)?.per === 'day';
  return {
    kind: 'answer',
    title: `${plain}: ${textOf(result)}${second ? `, ${isRate(second.unit) ? 'or' : 'which is'} ${textOf(second)}${isRate(second.unit) ? '' : ' in the whole month'}` : ''}`,
    reading,
    query: asked(ownOperation, results),
    blocks: [
      ...result.points.map((item) => statOf(main.measure, item)),
      ...(second
        ? [
            calcOf(
              isRate(second.unit) ? 'On an average day' : 'In the whole month',
              isRate(second.unit)
                ? `Divided by the days of ${formatPeriods([month])}, this is ${textOf(second)}.`
                : `Over the days of ${formatPeriods([month])}, this is ${textOf(second)}.`,
              second,
            ),
          ]
        : []),
      ...publishedBlocks(part.view, month, main.measure.unit),
      covers(measure),
    ],
    results: [...results, ...published],
  };
}
