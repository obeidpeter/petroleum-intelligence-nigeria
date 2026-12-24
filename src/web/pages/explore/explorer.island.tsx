import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { formatList } from '../../../shared/format.ts';
import { linkAddress, type Query } from '../../../shared/links.ts';
import type { PackedMeasure } from '../../../shared/packed.ts';
import {
  addMonths,
  formatPeriod,
  formatPeriodSpan,
  monthsBetween,
  periodRange,
} from '../../../shared/periods.ts';
import { hasFigure } from '../../../shared/shown.ts';
import { explainUnits } from '../../../shared/words.ts';
import { Button, TextButton } from '../../components/button/button.tsx';
import type { ChartSource } from '../../components/chart/citing.ts';
import {
  showMeasures,
  toChartMeasures,
  type ChartFigures,
} from '../../components/chart/figures.ts';
import { describeRange } from '../../components/chart/words.ts';
import { Chips } from '../../components/chips/chips.tsx';
import { SelectField } from '../../components/field/field.tsx';
import { FilterBar, FilterItem } from '../../components/filter-bar/filter-bar.tsx';
import { linesOf } from '../../components/line-key/lines.ts';
import { SiteLink } from '../../components/link/site-link.tsx';
import { Failed, Waiting } from '../../components/message/message.tsx';
import { Notice } from '../../components/notice/notice.tsx';
import { Section } from '../../components/section/section.tsx';
import { Segmented, SegmentedLinks } from '../../components/segmented/segmented.tsx';
import { useAddress } from '../../lib/address.ts';
import { useAnnouncement } from '../../lib/announcement.ts';
import { useFocusAfterRender } from '../../lib/focus.ts';
import { readQuery, writeQuery } from '../../lib/query.ts';
import { AboutMeasures } from './about.tsx';
import { Averages } from './averages.tsx';
import type { Choice } from './choices.ts';
import { Figures } from './figures.tsx';
import { useMeasures } from './loading.ts';
import { NoFigures, NothingChosen } from './nothing.tsx';
import { Notes } from './notes.tsx';
import {
  againstLabels,
  explorerParameters,
  modes,
  views,
  type Against,
  type ExplorerValues,
  type Span,
} from './parameters.ts';
import { Picker } from './picker.tsx';
import { TakeAway } from './take-away.tsx';
import {
  compare,
  hasSomething,
  notesOn,
  pageTitleOf,
  rangeOf,
  titleOf,
  wholeRange,
  type AllOthers,
  type Range,
} from './view.ts';

export interface ExplorerProps {
  values: ExplorerValues;
  /** YYYY-MM-DD. */
  today: string;
  span: Span;
  choices: readonly Choice[];
  /** The figures of the measures that the page opens with. */
  measures: readonly PackedMeasure[];
  sources: readonly ChartSource[];
  /** Other official figures, by the id of the measure. */
  others: AllOthers;
  /** The size of the CSV file of each series, by its id. */
  sizes: Readonly<Record<string, number>>;
}

/**
 * The whole explorer: choosing, comparing, the chart or the table, the years, the notes and the
 * files. The worker writes it for the values in the address, and it is a plain form without a
 * script. A link in it that leads to other values of the explorer is followed without a new page.
 */
export default function Explorer({
  values: start,
  today,
  span,
  choices,
  measures: own,
  sources,
  others,
  sizes,
}: ExplorerProps) {
  const names = useMemo(
    () => Object.fromEntries(choices.map(({ id, name }) => [id, name])),
    [choices],
  );
  const parameters = useMemo(() => explorerParameters(names, span), [names, span]);
  const [values, setValues] = useState(start);
  const { measures, waiting, failed, tryAgain } = useMeasures(own, values.s);
  const focus = useFocusAfterRender();

  const change = (part: Partial<ExplorerValues>) => setValues((now) => ({ ...now, ...part }));
  /** The query of the explorer with some other values, for a link. */
  const queryWith = (part: Partial<ExplorerValues>): Query =>
    writeQuery({ ...values, ...part }, parameters);

  const chosen = values.s.flatMap((id) => choices.find((choice) => choice.id === id) ?? []);
  const title = chosen.length ? titleOf(chosen) : 'No measure is chosen';
  const range = useMemo(() => rangeOf(measures, values), [measures, values]);
  const compared = range && compare(measures, values, range, today);
  // A month that is no longer shown is not in the address either.
  const month = compared?.month === values.month ? values.month : '';
  useAddress(waiting.length ? values : { ...values, month }, parameters);

  const { from = '', to = '' } = range ?? {};
  const figures = useMemo(
    () => (from && to ? showMeasures(toChartMeasures(measures), from, to, values.mode) : undefined),
    [measures, from, to, values.mode],
  );
  const hasFigures =
    range &&
    measures.some(({ months }) =>
      months.some((each) => hasFigure(each) && each.period >= from && each.period <= to),
    );
  const starts = range && !values.from && range.from > range.first;
  const intro =
    figures &&
    [
      introOf(figures, measures.length, Boolean(starts)),
      // Several units have their meaning above their plots.
      ...(hasFigures && !namesUnits(figures, values) ? explainUnits(measures) : []),
    ].join(' ');
  const heard = useAnnouncement(`${title}. ${intro ?? ''}`);
  const pageTitle = pageTitleOf(chosen);
  useEffect(() => {
    // The tab says what the page would say if it were loaded again.
    if (values !== start) document.title = pageTitle;
  }, [pageTitle, values, start]);

  const heading = () => document.getElementById('figures-title');
  const toHeading = () => {
    const element = heading();
    if (element) element.tabIndex = -1;
    return element;
  };
  /** Follows a link to other values of the explorer. Other links and other keys are not touched. */
  const follow = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest('a') : null;
    // A link to a part of this page is one that the browser follows.
    if (!link || link.hash || link.pathname !== linkAddress('explore')) return;
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const isChip = link.closest('.chips');
    setValues(readQuery(new URLSearchParams(link.search), parameters).values);
    focus(() => {
      if (link.isConnected) return link;
      return isChip ? document.querySelector<HTMLElement>('.explore-picker summary') : toHeading();
    });
  };

  const notes = range ? notesOn(measures, periodRange(from, to), others) : [];

  return (
    <div class="explore" onClick={follow}>
      <form
        method="get"
        action={linkAddress('explore')}
        aria-label="Choose what is shown"
        autocomplete="off"
        onSubmit={(event) => event.preventDefault()}
      >
        <div class="explore-choose">
          <FilterBar label="Measures and months">
            <FilterItem size="wide">
              <p class="field-label explore-label">Measures, up to four</p>
              <div class="explore-chosen">
                {chosen.length > 0 && (
                  <Chips
                    label="Chosen measures"
                    chips={chosen.map(({ id, shortName }, index) => ({
                      id,
                      label: shortName,
                      line: linesOf(values.s)[index] ?? 1,
                      remove: {
                        to: 'explore',
                        query: queryWith({ s: values.s.filter((other) => other !== id) }),
                      },
                    }))}
                  />
                )}
                <Picker
                  choices={choices}
                  chosen={values.s}
                  onChange={(s) => change({ s })}
                  onDone={() => toHeading()?.focus()}
                />
              </div>
            </FilterItem>
            {range && (
              <PhoneFold id="explore-months" summary={formatPeriodSpan(from, to)}>
                <FilterItem size="half">
                  <SelectField
                    id="explore-from"
                    name="from"
                    label="From"
                    value={values.from === range.usual.from ? '' : values.from}
                    options={monthOptions(range, range.usual.from, values.from)}
                    onPick={(value) => change({ from: value })}
                  />
                </FilterItem>
                <FilterItem size="half">
                  <SelectField
                    id="explore-to"
                    name="to"
                    label="To"
                    value={values.to === range.usual.to ? '' : values.to}
                    options={monthOptions(range, range.usual.to, values.to).reverse()}
                    onPick={(value) => change({ to: value })}
                  />
                </FilterItem>
                <LastMonths range={range} queryWith={queryWith} />
              </PhoneFold>
            )}
            <div class="explore-send" data-without-script>
              <Button type="submit">Show the figures</Button>
            </div>
          </FilterBar>
        </div>
        <p class="sr" role="status">
          {heard}
        </p>

        <Section
          id="figures"
          title={title}
          intro={
            <>
              {intro}
              {starts && (
                <>
                  {' '}
                  <SiteLink to="explore" query={queryWith({ from: range.first })}>
                    Show every month from {formatPeriod(range.first)}
                  </SiteLink>
                </>
              )}
            </>
          }
          sideLabel="What the measures mean and where they come from"
          side={
            compared && (
              <AboutMeasures
                measures={measures}
                lines={compared.lines}
                range={range}
                today={today}
                sources={sources}
                terms={termsOf(chosen)}
              />
            )
          }
        >
          {range?.isTurned && (
            <Notice live>
              <p>
                The first month, {formatPeriod(values.from)}, is after the last,{' '}
                {formatPeriod(values.to)}. The page shows the months between them.{' '}
                <SiteLink to="explore" query={queryWith({ from: values.to, to: values.from })}>
                  Swap the two months
                </SiteLink>
              </p>
            </Notice>
          )}
          {!values.s.length && <NothingChosen choices={choices} queryWith={queryWith} />}
          {waiting.length > 0 && (
            <Waiting height={measures.length ? 'line' : 'chart'}>
              Loading {formatList(waiting.map((id) => names[id] ?? id))}
            </Waiting>
          )}
          {failed.length > 0 && (
            <Failed
              title={`${formatList(failed.map((id) => names[id] ?? id))} did not load.`}
              retry={<TextButton onClick={tryAgain}>Try again</TextButton>}
            >
              {measures.length > 0 && 'The other measures are shown.'}
            </Failed>
          )}
          {range && !hasFigures && (
            <NoFigures measures={measures} range={range} today={today} queryWith={queryWith} />
          )}
          {compared && figures && hasFigures && (
            <>
              <PhoneFold
                id="explore-ways"
                summary={`${modes[values.mode]}, ${formatPeriod(compared.month, 'short')} against ${againstLabels[values.with]}`}
              >
                <FilterBar label="How the figures are shown">
                  <FilterItem size="fit">
                    <Segmented
                      name="mode"
                      label="Show as"
                      options={toOptions(modes)}
                      value={values.mode}
                      onPick={(mode) => change({ mode: mode as ExplorerValues['mode'] })}
                    />
                  </FilterItem>
                  <FilterItem size="half">
                    <SelectField
                      id="explore-month"
                      name="month"
                      label="Month to compare"
                      value={month === compared.usual ? '' : month}
                      options={monthOptions(
                        { first: range.from, last: range.to },
                        compared.usual,
                      ).reverse()}
                      onPick={(value) => change({ month: value })}
                    />
                  </FilterItem>
                  <FilterItem size="half">
                    <SelectField
                      id="explore-with"
                      name="with"
                      label="Compared with"
                      value={values.with}
                      options={toOptions(againstLabels)}
                      onPick={(value) => change({ with: value as Against })}
                    />
                  </FilterItem>
                  <FilterItem size="fit">
                    <Segmented
                      name="view"
                      label="View"
                      options={toOptions(views)}
                      value={values.view}
                      onPick={(view) => change({ view: view as ExplorerValues['view'] })}
                    />
                  </FilterItem>
                  <div class="explore-send" data-without-script>
                    <Button type="submit">Show the figures</Button>
                  </div>
                </FilterBar>
              </PhoneFold>
              {values.zero && <input type="hidden" name="zero" value={values.zero} />}
              <Figures
                title={title}
                measures={measures}
                figures={figures}
                range={range}
                compared={compared}
                values={values}
                change={change}
                queryWith={queryWith}
              />
              {hasSomething(figures) && (
                <TakeAway
                  figures={figures}
                  title={
                    values.mode === 'value'
                      ? title
                      : `${title}, ${modes[values.mode].toLowerCase()}`
                  }
                  sources={sources}
                  today={today}
                  zero={Boolean(values.zero)}
                  compared={compared.against}
                  chosen={chosen}
                  sizes={sizes}
                  names={names}
                />
              )}
            </>
          )}
        </Section>
      </form>

      {range && hasFigures && (
        <Averages {...{ title, measures, from, to, today, sources, others, notes }} />
      )}
      {notes.length > 0 && <Notes notes={notes} />}
    </div>
  );
}

/** What the glossary explains about these measures, each once. */
const termsOf = (chosen: readonly Choice[]) => [
  ...new Map(chosen.flatMap(({ terms }) => terms.map((term) => [term.id, term]))).values(),
];

const toOptions = (labels: Readonly<Record<string, string>>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

/**
 * Every month that the measures have, and the one that is chosen when it is another one. The month
 * that the page takes on its own has no value, so it is not in the address.
 */
function monthOptions(
  { first, last }: Pick<Range, 'first' | 'last'>,
  usual: string,
  chosen: string = usual,
) {
  const all = new Set([...periodRange(first, last), usual, ...(chosen ? [chosen] : [])]);
  return [...all].sort().map((period) => ({
    value: period === usual ? '' : period,
    label: formatPeriod(period, 'short'),
  }));
}

/** "January 2024 to November 2026", and what the figures are when they are not as published. */
function introOf(
  figures: ReturnType<typeof showMeasures>,
  count: number,
  startsLater: boolean,
): string {
  const { mode, base } = figures;
  if (mode !== 'index' || !base)
    return `${describeRange(figures)}${startsLater ? ', from the first month that all of them have' : ''}.`;
  const hundred =
    count > 1
      ? `${formatPeriod(base)} is 100, the first month that all of them have.`
      : `${formatPeriod(base)}, the first month with a figure, is 100.`;
  return `${describeRange(figures)}. ${hundred}`;
}

/** Whether the page shows several plots, each with its unit and what that means above it. */
const namesUnits = (figures: ChartFigures, { mode, view }: ExplorerValues): boolean =>
  view === 'chart' && mode === 'value' && figures.plots.length > 1;

interface PhoneFoldProps {
  id: string;
  /** What is chosen in it: "January 2024 to November 2026". */
  summary: string;
  children: ComponentChildren;
}

/**
 * Fields that fold into one line on a phone, so that the figures come sooner. The line says what is
 * chosen. Everywhere else, and without a script, the fields stand there.
 */
function PhoneFold({ id, summary, children }: PhoneFoldProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <div class={isOpen ? 'explore-fold explore-fold-open' : 'explore-fold'}>
      <button
        type="button"
        class="explore-fold-button"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span>{summary}</span>
      </button>
      <div id={id} class="explore-fold-fields">
        {children}
      </div>
    </div>
  );
}

interface LastMonthsProps {
  range: Range;
  queryWith: (part: Partial<ExplorerValues>) => Query;
}

/** The newest months of the measures, as many as readers often ask for. */
function LastMonths({ range, queryWith }: LastMonthsProps) {
  const { first, last, from, to } = range;
  const spans = [12, 24, 36].filter((count) => count <= monthsBetween(first, last));
  if (!spans.length) return null;
  const starts = spans.map((count) => addMonths(last, 1 - count));
  return (
    <FilterItem size="fit">
      <div class="explore-last">
        <p class="field-label" aria-hidden="true">
          Last
        </p>
        <SegmentedLinks
          label="Last months"
          options={[
            ...starts.map((start, index) => ({
              label: index ? (
                <>
                  {spans[index]}
                  <span class="sr"> months</span>
                </>
              ) : (
                `${spans[index]} months`
              ),
              to: 'explore',
              query: queryWith({ from: start, to: '' }),
              current: from === start && to === last,
            })),
            {
              label: 'All',
              to: 'explore',
              query: queryWith(wholeRange(range)),
              current: from === first && to === last,
            },
          ]}
        />
      </div>
    </FilterItem>
  );
}
