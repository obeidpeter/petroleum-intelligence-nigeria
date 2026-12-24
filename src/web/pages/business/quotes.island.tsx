import { useEffect, useState } from 'preact/hooks';
import type { Amount } from '../../../shared/costs.ts';
import { formatAnySize, formatList, formatMoneyRange } from '../../../shared/format.ts';
import { CostTable } from '../../components/cost-table/cost-table.tsx';
import { TextField } from '../../components/field/field.tsx';
import { mostAmount, readAmount } from '../../lib/amounts.ts';
import { pause, useAnnouncement } from '../../lib/announcement.ts';
import { showAddress } from '../../lib/shown-address.ts';
import { readQuotes, withQuotes, writeQuotes, type Quotes } from './quotes.ts';

export interface QuotesProps {
  costs: readonly { id: string; label: string; note?: string }[];
  /** The fees that the law sets for the first year. They are a part of the total. */
  fees: readonly Amount[];
  /** What the total leaves out besides, as a sentence. */
  leftOut?: string | undefined;
}

const rule = `It has to be a number from 0 to ${formatAnySize(mostAmount)}, such as 250,000.`;

/**
 * What the reader has typed on this page, also for costs that the current choice does not have. The
 * table is drawn again after each choice, and finds its amounts here.
 */
let typed: Quotes = {};

/** The costs that no law sets, with a field for each price that the reader has been quoted. */
export default function QuoteTable({ costs, fees, leftOut }: QuotesProps) {
  const [quotes, setQuotes] = useState<Quotes>({});
  /** The field that the reader is typing in. Half a number is no mistake yet. */
  const [open, setOpen] = useState<string>();
  const change = (next: Quotes) => {
    typed = next;
    setQuotes(next);
  };

  useEffect(() => {
    // The amounts are in the address when the reader has followed a link or loaded the page again.
    const read = () => change({ ...typed, ...readQuotes(location.hash) });
    const follow = () => {
      read();
      // A link to a place on this page has taken them out of the address.
      keepInAddress(typed);
    };
    read();
    addEventListener('hashchange', follow);
    return () => removeEventListener('hashchange', follow);
  }, []);
  useEffect(() => {
    if (quotes !== typed) return;
    const timer = setTimeout(() => keepInAddress(quotes), pause / 2);
    // Whoever stops for a while has written what was meant.
    const stop = setTimeout(() => setOpen(undefined), pause);
    return () => {
      clearTimeout(timer);
      clearTimeout(stop);
    };
  }, [quotes]);

  const { totals, missing } = withQuotes(
    costs.map(({ id }) => id),
    quotes,
    fees,
  );
  const says = missing
    ? `Not a full cost: ${missing} of ${costs.length} ${costs.length === 1 ? 'quote' : 'quotes'} ${missing === 1 ? 'is' : 'are'} missing.`
    : 'With a price for each cost in this table.';
  const unread = costs.find(({ id }) => id !== open && isUnread(quotes[id] ?? ''));
  const heard = useAnnouncement(
    unread
      ? `${unread.label}: ${rule}`
      : `Total so far: ${formatList(totals.map(formatMoneyRange)) || 'no amount yet'}. ${says}`,
  );
  return (
    <>
      <p class="sr" role="status">
        {heard}
      </p>
      <CostTable
        caption="Costs that no law sets, and the total with your own amounts"
        heads={['Cost', 'Your amount', 'Whom to ask']}
        groups={[
          {
            id: 'quotes',
            title: 'To be quoted',
            rows: costs.map(({ id, label, note }) => ({
              id,
              label,
              amount: {
                field: (
                  <Quote
                    id={id}
                    label={label}
                    text={quotes[id] ?? ''}
                    isOpen={open === id}
                    onType={(text) => {
                      setOpen(id);
                      change({ ...typed, [id]: text });
                    }}
                    onLeave={() => setOpen(undefined)}
                  />
                ),
              },
              source: note,
            })),
            sum: { label: 'Total so far', totals, says: leftOut ? `${says} ${leftOut}` : says },
          },
        ]}
      />
    </>
  );
}

/** True for a text that is no amount. An empty field is no mistake. */
const isUnread = (text: string) => text.trim() !== '' && readAmount(text) === undefined;

interface QuoteProps {
  id: string;
  label: string;
  text: string;
  isOpen: boolean;
  onType: (text: string) => void;
  onLeave: () => void;
}

const Quote = ({ id, label, text, isOpen, onType, onLeave }: QuoteProps) => (
  <>
    <span data-needs-script>
      <TextField
        id={`quote-${id}`}
        name={id}
        label={`${label}: your amount in naira`}
        hideLabel
        sign="₦"
        value={text}
        onType={onType}
        onLeave={onLeave}
        problem={!isOpen && isUnread(text) ? rule : undefined}
      />
    </span>
    <span class="amount" data-without-script>
      To be quoted
    </span>
    <span class="print-only">{readAmount(text) === undefined ? '₦ ............' : `₦${text}`}</span>
  </>
);

/** Everything after the "#" stays in the browser. No server sees it. */
function keepInAddress(quotes: Quotes) {
  const hash = writeQuotes(quotes);
  // A link to a place on the page keeps its own "#", as long as no amount is typed.
  if (!hash && !location.hash.startsWith('#quotes=')) return;
  if (hash !== location.hash) showAddress(location.pathname + location.search + hash, []);
}
