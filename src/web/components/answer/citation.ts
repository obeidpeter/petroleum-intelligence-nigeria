// What a reader takes away from an answer: the words for screen readers, and the text to paste.
import { formatDate, formatLocator } from '../../../shared/format.ts';
import { formatPeriod, isPeriod } from '../../../shared/periods.ts';
import { firstSentence, shorten } from '../../lib/text.ts';
import { arrange } from './arrange.ts';
import type { ReadAnswer, ReadBlock } from './read.ts';
import { writeCell, writeHead, writeValue } from './values.ts';

/** A longer list helps nobody who pastes it, and the address leads to all of them. */
const most = { sources: 4, places: 3, characters: 300, list: 500 };

/** The title with the status of its figure, and what the answer begins with when it is a text. */
export function tellAnswer(answer: ReadAnswer): string {
  const { lead } = arrange(answer);
  return [headline(answer), ...(lead?.first ? [end(lead.first)] : [])].join(' ');
}

/** "Crude oil, November 2026: 1,522.42 kb/d" says nothing yet about how final that is. */
function headline(answer: ReadAnswer): string {
  const { title } = answer;
  const { figure } = arrange(answer);
  const status = figure?.status?.replace(/_/g, ' ');
  if (!figure || !status) return end(title);
  return title.endsWith(writeValue(figure.value, figure.unit, figure.digits))
    ? `${title}, ${status}.`
    : `${end(title)} The figure is ${status}.`;
}

/** What a reader pastes elsewhere: the question, the answer with its status, and the sources. */
export function citeAnswer(question: string, answer: ReadAnswer): string {
  const { citations, coverage } = answer;
  const { figure, lead, near, far } = arrange(answer);
  // A long table comes after the sources on the page, and its first rows are the answer still.
  const facts = near.length ? near : far.slice(0, 1).filter(({ type }) => type !== 'text');
  const sources = citations
    .slice(0, most.sources)
    .map(({ title: name, url, checkedOn, locators }) => {
      const places = (locators ?? []).map(formatLocator);
      const rest = places.length - most.places;
      return [
        [name, ...places.slice(0, most.places)].join(', '),
        rest > 0 ? ` and ${rest} more ${rest > 1 ? 'places' : 'place'}` : '',
        url && `, ${url}`,
        checkedOn && ` (read on ${formatDate(checkedOn)})`,
      ].join('');
    });
  const others = citations.length - sources.length;
  if (others > 0) sources.push(`${others} more on the page of this answer`);
  return [
    `“${question}”`,
    headline(answer),
    ...(lead ? [cut([lead.first, lead.rest].filter(Boolean).join(' '))] : []),
    ...facts.map(sayBlock).filter(Boolean).map(end),
    ...(coverage && !figure ? [cut(coverage.text)] : []),
    ...(sources.length
      ? [`${sources.length > 1 ? 'Sources' : 'Source'}: ${sources.join('; ')}.`]
      : []),
    'Answered by Petroleum Intelligence Nigeria.',
  ]
    .filter(Boolean)
    .join(' ');
}

/** A block in one line: what it is about, then what it says. */
function sayBlock(block: ReadBlock): string {
  const about = block.label ? `${block.label}: ` : '';
  switch (block.type) {
    case 'stat': {
      const { value, unit, digits, status, period = '' } = block;
      const name = [block.label, isPeriod(period) ? formatPeriod(period) : period]
        .filter(Boolean)
        .join(', ');
      const state = status ? `, ${status.replace(/_/g, ' ')}` : '';
      return `${name && `${name}: `}${writeValue(value, unit, digits)}${state}`;
    }
    case 'list':
      return about + someOf(block.items.map(({ text }) => text.replace(/\.$/, '')));
    case 'table': {
      const rows = block.rows.map((cells) =>
        block.columns
          .flatMap((column, index) => {
            const cell = writeCell(cells[index] ?? null, column);
            if (cell === null) return [];
            return index && column.kind === 'number' ? `${writeHead(column)} ${cell}` : cell;
          })
          .join(', '),
      );
      return about + someOf(rows);
    }
    default:
      return about + cut(block.text);
  }
}

/** As many items as fit, and how many more there are. */
function someOf(items: readonly string[]): string {
  let length = 0;
  const end = items.findIndex((item) => (length += item.length) > most.list);
  // One more is as long as the words that count it.
  if (end < 0 || end >= items.length - 1) return items.join('; ');
  const count = Math.max(1, end);
  return `${items.slice(0, count).join('; ')}; and ${items.length - count} more on the page of this answer`;
}

/** The sentences at the start of a text that fit. A first sentence that is too long is shortened. */
function cut(text: string): string {
  let shown = '';
  for (let rest = text.trim(); rest;) {
    const sentence = firstSentence(rest);
    if (shown && shown.length + sentence.length > most.characters) break;
    shown = shown ? `${shown} ${sentence}` : sentence;
    rest = rest.slice(sentence.length).trim();
  }
  return shown.length > 2 * most.characters ? shorten(shown, most.characters) : shown;
}

const end = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);
