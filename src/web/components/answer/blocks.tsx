import type { ComponentChildren } from 'preact';
import type { Cell, Column } from '../../../assistant/contract.ts';
import { statusWords } from '../../../shared/coverage.ts';
import { formatNumber } from '../../../shared/format.ts';
import { linkAddress } from '../../../shared/links.ts';
import type { MonthStatus } from '../../../shared/measures.ts';
import { formatPeriod, isPeriod } from '../../../shared/periods.ts';
import { spellOutUnit } from '../../../shared/units.ts';
import { upperFirst } from '../../../shared/words.ts';
import { paragraphsOf } from '../../lib/text.ts';
import { AddressLink } from '../link/address-link.tsx';
import { StatusWord } from '../status/status.tsx';
import { Table } from '../table/table.tsx';
import { countItems, countRows } from './arrange.ts';
import type { ReadBlock } from './read.ts';
import { digitsOf, isMoney, writeCell, writeHead, writeValue } from './values.ts';

/** Asks another question in place. Without it the button sends the form that it stands in. */
export type OnAsk = ((question: string) => void) | undefined;

/** The part of an answer below its name: small and quiet, and beside the content on a wide screen. */
export const Part = ({ label, children }: { label: string; children: ComponentChildren }) => (
  <div class="answer-part">
    {label ? <h3 class="answer-label">{label}</h3> : <span />}
    <div class="answer-content">{children}</div>
  </div>
);

/** More that few readers need. It opens without a script, and on paper it is open. */
export const Rest = ({
  label,
  about,
  children,
}: {
  label: string;
  about: string;
  children: ComponentChildren;
}) => (
  <details class="answer-rest">
    <summary>
      {label}
      {about && <span class="sr">: {about}</span>}
    </summary>
    {children}
  </details>
);

/** A long text begins with a few sentences. The others are one press away. */
export function LongText({ text, about, most }: { text: string; about: string; most: number }) {
  // A handful of words more is no reason to hide them.
  if (text.length < most * 1.4) return <p>{text}</p>;
  const [first = '', ...others] = paragraphsOf(text, most);
  const rest = paragraphsOf(others.join(' '), 480);
  return (
    <>
      <p>{first}</p>
      {rest.length > 0 && (
        <Rest label="Read the rest" about={about}>
          {rest.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </Rest>
      )}
    </>
  );
}

const isStatus = (word: string): word is MonthStatus => Object.hasOwn(statusWords, word);

type Figure = Extract<ReadBlock, { type: 'stat' }>;

interface StandingProps extends Pick<Figure, 'period' | 'status' | 'unit'> {
  /** What stands above it and may name the month already. */
  above?: string;
  /** False when a figure before it has explained the unit, or when none of them shows it. */
  explain?: boolean | undefined;
}

/** "November 2026, ○ provisional", and what a short unit means. */
export function Standing({ period, status, unit, above = '', explain = true }: StandingProps) {
  const full = explain ? spellOutUnit(unit) : unit;
  const name = period && (isPeriod(period) ? formatPeriod(period) : period);
  const month = name && above.includes(name) ? '' : name;
  const word = status && isStatus(status) ? statusWords[status] : (status ?? '');
  const shown = month ? word : upperFirst(word);
  return (
    <>
      {month}
      {month && shown && ', '}
      {status && isStatus(status) ? <StatusWord status={status}>{shown}</StatusWord> : shown}
      {full !== unit && (
        <>
          {(month || shown) && '. '}
          <span class="quiet">
            {unit} is {full}.
          </span>
        </>
      )}
    </>
  );
}

interface BlockProps {
  /** Different for every block of the page. */
  id: string;
  block: ReadBlock;
  onAsk?: OnAsk;
  /** The most characters of a text that stand there at once. */
  longest?: number;
  /** False when a figure before this one has explained the unit. */
  explain?: boolean;
  /** True when it stands between the answer and its sources, where there is less room. */
  isNear?: boolean;
}

/** One block of an answer, whatever its kind. */
export function AnswerBlock({ id, block, onAsk, longest = 260, explain, isNear }: BlockProps) {
  const { label, more = [] } = block;
  const others = more.map((text) => <p key={text}>{text}</p>);
  switch (block.type) {
    case 'stat': {
      const value = writeValue(block.value, block.unit, block.digits);
      return (
        <Part label={label}>
          <p>
            <b class="answer-figure">{value}</b>{' '}
            <Standing {...block} explain={explain && value.includes(block.unit)} />
          </p>
          {others}
        </Part>
      );
    }
    case 'calc': {
      const { text, value, unit, digits } = block;
      const result = value === undefined ? '' : writeValue(value, unit, digits);
      // "4.3 rigs lower" needs no "−4.3 rigs" below it.
      const isSaid = value !== undefined && text.includes(formatNumber(Math.abs(value), digits));
      return (
        <Part label={label}>
          <LongText text={text} about={label} most={longest} />
          {result && !isSaid && <p>{result}</p>}
          {others}
        </Part>
      );
    }
    case 'list':
      return (
        <Part label={label}>
          <Items id={id} label={label} items={block.items} onAsk={onAsk} />
          {others}
        </Part>
      );
    case 'table':
      return (
        <div class="answer-table">
          <AnswerTable
            label={label}
            columns={block.columns}
            rows={block.rows}
            isNear={isNear ?? false}
          />
          {others}
        </div>
      );
    default:
      return (
        <Part label={label}>
          <LongText text={block.text} about={label} most={longest} />
          {others}
        </Part>
      );
  }
}

// ---------- Lists ----------

type Item = Extract<ReadBlock, { type: 'list' }>['items'][number];

interface ItemsProps {
  id: string;
  label: string;
  items: readonly Item[];
  onAsk: OnAsk;
}

function Items({ id, label, items, onAsk }: ItemsProps) {
  const count = countItems(items.map(({ text }) => text));
  const isQuestion = ({ text, href }: Item) => !href && text.endsWith('?');
  if (items.length > 0 && items.every(isQuestion))
    return <Questions questions={items.map(({ text }) => ({ question: text }))} onAsk={onAsk} />;
  // Of "Bonny oil terminal: Rivers, operating" only the name is the link, and so in the whole list.
  const isNamed = items.some(({ text, href }) => href && text.length > 50 && text.includes(': '));
  const hasLinks = items.some(({ href }) => href);
  const list = (shown: readonly Item[]) => (
    <ul class={hasLinks ? 'answer-list answer-links' : 'answer-list'} role="list">
      {shown.map((item, index) => (
        <li key={`${id}-${index}`}>
          <ItemText {...item} isNamed={isNamed} />
        </li>
      ))}
    </ul>
  );
  return (
    <>
      {list(items.slice(0, count))}
      {count < items.length && (
        <Rest label={`Show ${items.length - count} more`} about={label}>
          {list(items.slice(count))}
        </Rest>
      )}
    </>
  );
}

function ItemText({ text, href, isNamed }: Item & { isNamed: boolean }) {
  if (!href) return <>{text}</>;
  const end = isNamed ? text.indexOf(': ') : -1;
  const name = end > 0 ? text.slice(0, end) : text;
  return (
    <>
      <AddressLink href={href}>{name}</AddressLink>
      {text.slice(name.length)}
    </>
  );
}

interface QuestionsProps {
  questions: readonly { question: string; label?: string; note?: string }[];
  onAsk: OnAsk;
}

/** Questions to ask with one press. Without a script the button sends it to the page /ask. */
export const Questions = ({ questions, onAsk }: QuestionsProps) => (
  <form method="post" action={linkAddress('ask')}>
    <ul class="answer-rows" role="list">
      {questions.map(({ question, label = question, note }) => (
        <li key={question}>
          <button
            type="submit"
            name="q"
            value={question}
            {...(onAsk
              ? {
                  onClick: (event: MouseEvent) => {
                    event.preventDefault();
                    onAsk(question);
                  },
                }
              : {})}
          >
            <span>{label}</span>
            {note && <small>{note}</small>}
          </button>
        </li>
      ))}
    </ul>
  </form>
);

// ---------- Tables ----------

interface TableProps {
  label: string;
  columns: readonly Column[];
  rows: readonly (readonly Cell[])[];
  isNear: boolean;
}

/** For an amount that does not exist. A phone leaves the line out. */
const NoneStated = () => (
  <span class="answer-none">
    <span aria-hidden="true">–</span>
    <span class="sr">none stated</span>
  </span>
);

function AnswerTable({ label, columns, rows, isNear }: TableProps) {
  const lines = rows.map((cells, index) => ({ id: String(index), cells }));
  const heads = columns.map((column, index) => {
    const sizes = rows.map((cells) => (typeof cells[index] === 'number' ? cells[index] : 0));
    // One number of decimals for the whole column, so that the digits line up.
    const digits = column.digits ?? Math.max(0, ...sizes.map(digitsOf));
    const head = writeHead(column);
    const isTwice = columns.findIndex((other) => writeHead(other) === head) < index;
    return {
      head: isTwice ? `${head} (${index + 1})` : head,
      number: column.kind === 'number',
      plain: true,
      absent: isMoney(column) || column.kind !== 'number' ? <NoneStated /> : 'no figure',
      cell: ({ cells }: (typeof lines)[number]) =>
        writeCell(cells[index] ?? null, { ...column, digits }),
    };
  });
  const [name, ...others] = heads;
  if (!name) return null;
  // Months and numbers are compared from row to row. Rows with sentences are read one by one.
  const isShort = ({ kind }: Column) => kind === 'number' || kind === 'month';
  const isNumbers = columns.slice(columns.length > 2 ? 0 : 1).every(isShort);
  const table = (shown: typeof lines, caption: string) => (
    <Table
      caption={caption}
      showCaption
      columns={[name, ...others]}
      rows={shown}
      rowId={({ id }) => id}
      phones={isNumbers ? 'scroll' : 'stack'}
      tight={isNumbers}
    />
  );
  const count = countRows(rows.length, columns.length, isNear);
  return (
    <>
      {table(lines.slice(0, count), label)}
      {count < rows.length && (
        <Rest label={`Show ${rows.length - count} more rows`} about={label}>
          {table(lines.slice(count), `${label}, the other rows`)}
        </Rest>
      )}
    </>
  );
}
