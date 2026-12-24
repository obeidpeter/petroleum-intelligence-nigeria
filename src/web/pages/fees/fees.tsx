import {
  formatCount,
  formatDate,
  formatList,
  formatLocator,
  formatMoneyRange,
} from '../../../shared/format.ts';
import { linkAddress } from '../../../shared/links.ts';
import { upperFirst } from '../../../shared/words.ts';
import { Amount } from '../../components/amount/amount.tsx';
import { LinkButton } from '../../components/button/button.tsx';
import { CostTable, type CostRow } from '../../components/cost-table/cost-table.tsx';
import { Facts } from '../../components/facts/facts.tsx';
import { SelectField, TextField } from '../../components/field/field.tsx';
import { FilterItem } from '../../components/filter-bar/filter-bar.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import { LegalNote } from '../../components/legal-note/legal-note.tsx';
import { LinkList, NextSteps } from '../../components/link-list/link-list.tsx';
import { JumpLink, SiteLink } from '../../components/link/site-link.tsx';
import { LiveForm } from '../../components/live-form/live-form.tsx';
import { Empty } from '../../components/message/message.tsx';
import { AddressNotice } from '../../components/notice/notice.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { SourceLink, SourceList, type ListedSource } from '../../components/source/source.tsx';
import type { Authority } from '../../lib/authorities.ts';
import { quote, type QueryNotice } from '../../lib/query.ts';
import { longest, type AuthorityOption } from './parameters.ts';
import type { Fee, FeeGroup, Schedule } from './rows.ts';

interface ShownSchedule extends Omit<Schedule, 'authority'> {
  authority: Authority;
  /** How many of its fees this site has, whatever the filters leave. */
  whole: number;
  document: ListedSource;
  /** What the document leaves open. */
  gaps: string | undefined;
}

export interface FeesProps {
  q: string;
  authority: AuthorityOption | undefined;
  options: readonly AuthorityOption[];
  notices: readonly QueryNotice[];
  /** The words that were looked for, when a spelling mistake was corrected. */
  readAs: string | undefined;
  /** The businesses that somebody meant with another name for them. */
  meant: readonly { to: string; label: string }[];
  /** How many fees there are now, and without the filters. */
  count: number;
  total: number;
  /** How many more match at other authorities. */
  elsewhere: number;
  /** How many businesses this site describes. */
  businesses: number;
  schedules: readonly ShownSchedule[];
  /** Every document with fees, whatever the filters leave. */
  documents: readonly ListedSource[];
  /** The days on which the fees were compared with the documents. */
  comparedOn: readonly string[];
  /** The sections of the guide that explain some of these fees. */
  guides: readonly { to: string; label: string }[];
}

const countOf = (count: number) => `${count} ${count === 1 ? 'fee' : 'fees'}`;

export function FeesPage(props: FeesProps) {
  const { q, authority, options, notices, count, total, documents, comparedOn, guides } = props;
  const isFiltered = q !== '' || authority !== undefined;
  return (
    <>
      <PageTop
        place={{ above: [{ to: 'business' }], here: 'Fees' }}
        title="Official fees"
        lede={
          <>
            Check an amount against the schedule that sets it. This page has the fees that the
            businesses on this site pay, not{' '}
            <JumpLink to="documents">the complete schedules</JumpLink>.
          </>
        }
        side={{
          label: 'About this page',
          content: (
            <LegalNote law="Each authority sets its own fees, so ask it before you pay.">
              <p>Compared with the schedules on {formatList(comparedOn.map(formatDate))}.</p>
            </LegalNote>
          ),
        }}
      >
        <LiveForm
          results="fees"
          action={linkAddress('fees')}
          label="Find a fee"
          count={isFiltered ? `${count} of ${countOf(total)}` : countOf(total)}
          chosen={[q && quote(q), authority?.name]}
        >
          <FilterItem size="wide">
            <TextField
              id="fees-words"
              name="q"
              type="search"
              label="Permit, business or amount"
              value={q}
              longest={longest}
            />
          </FilterItem>
          <FilterItem>
            <SelectField
              id="fees-authority"
              name="authority"
              label="Authority"
              value={authority?.id ?? ''}
              options={[
                { value: '', label: 'All authorities' },
                ...options.map(({ id, label }) => ({ value: id, label })),
              ]}
            />
          </FilterItem>
        </LiveForm>
        <AddressNotice notices={notices} />
      </PageTop>
      <div id="fees">
        <Results {...props} />
      </div>
      <Section
        id="documents"
        title="The complete schedules"
        intro="For a fee that is not on this page, look in the document of its authority."
      >
        <SourceList sources={documents} />
      </Section>
      <Section id="next" title="Where to go from here">
        <NextSteps
          steps={[
            {
              to: 'business',
              label: 'See what a business pays in its first year',
              note: 'Each route adds up the fees that apply to it',
            },
            {
              to: 'licensing',
              label: 'See what the licensing round costs',
              note: 'Its fees are in guidelines of their own, not in these schedules',
            },
            ...guides.slice(0, 2),
          ]}
        />
      </Section>
    </>
  );
}

/** What the filters change. */
function Results(props: FeesProps) {
  const { q, readAs, meant, schedules, businesses } = props;
  if (!schedules.length) return <NothingFound {...props} />;
  return (
    <>
      {(readAs || meant.length > 0) && (
        <p class="fees-hint">
          {readAs && (
            <>
              No fee has “{q}”. These are for “{readAs}”.{' '}
            </>
          )}
          {meant.length > 0 && (
            <>
              Every fee is here for:{' '}
              {meant.map(({ to, label }, index) => (
                <>
                  {index > 0 && ', '}
                  <SiteLink to={to}>{label}</SiteLink>
                </>
              ))}
              .
            </>
          )}
        </p>
      )}
      {schedules.length > 1 && (
        <nav class="fees-schedules" aria-label="Schedules">
          <ul role="list">
            {schedules.map(({ id, title, authority, groups }) => (
              <li key={id}>
                <JumpLink to={id}>{shorten(title)}</JumpLink>{' '}
                <small>
                  {!shorten(title).includes(authority.name) && `${authority.name}, `}
                  {countIn(groups)}
                </small>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {schedules.map((schedule) => (
        <ScheduleSection {...schedule} all={businesses} key={schedule.id} />
      ))}
    </>
  );
}

/** "Midstream and Downstream Petroleum Fees Regulations", without the year and the number. */
const shorten = (title: string) => title.split(/[,:(]/)[0]?.trim() ?? title;

const countIn = (groups: Schedule['groups']) =>
  groups.reduce((sum, { fees }) => sum + fees.length, 0);

const NothingFound = ({
  q,
  authority,
  elsewhere,
}: Pick<FeesProps, 'q' | 'authority' | 'elsewhere'>) => (
  <Empty
    title={`No ${authority ? `${authority.name} fee` : 'fee'} matches “${q}”`}
    action={
      elsewhere ? (
        <LinkButton to="fees" query={{ q }}>
          Look at all authorities
        </LinkButton>
      ) : (
        <LinkButton to="search" query={{ q }}>
          Search the whole site
        </LinkButton>
      )
    }
  >
    {elsewhere > 0 && (
      <p>
        {upperFirst(formatCount(elsewhere, 'fee'))} of other authorities{' '}
        {elsewhere === 1 ? 'does' : 'do'}.
      </p>
    )}
    <p>
      That does not mean that there is no such fee. This page has only some rows of each schedule,
      so look in <JumpLink to="documents">the complete schedules</JumpLink> as well. The licensing
      round has <SiteLink to="licensing">fees of its own</SiteLink>.
    </p>
  </Empty>
);

// ---------- One schedule ----------

const ScheduleSection = ({
  id,
  title,
  authority,
  since,
  groups,
  whole,
  document,
  gaps,
  retrievedOn,
  all,
}: ShownSchedule & { all: number }) => {
  const count = countIn(groups);
  const { name, full, to } = authority;
  return (
    <Section
      id={id}
      title={title}
      intro={
        <>
          Set by the {to ? <SiteLink to={to}>{full ?? name}</SiteLink> : (full ?? name)}
          {full && ` (${name})`}.{' '}
          {since ? (
            <b>In force since {formatDate(since)}.</b>
          ) : (
            <>
              <b>The start date is not confirmed.</b> Ask {name} which amount applies now.
            </>
          )}
        </>
      }
      side={
        <Facts
          facts={[
            { term: 'Document', value: <SourceLink {...document} />, wide: true },
            { term: 'Read on', value: formatDate(retrievedOn) },
            {
              term: 'On this page',
              value:
                count === whole
                  ? `${countOf(whole)}, not the whole schedule`
                  : `${count} of ${countOf(whole)}`,
            },
            ...(gaps ? [{ term: 'What to know about it', value: gaps, wide: true }] : []),
          ]}
        />
      }
    >
      <CostTable
        caption={`${title}: fees that businesses on this site pay`}
        heads={['Fee', 'Amount', 'Who pays it']}
        linked
        groups={groups.map((group) => toGroup(group, all))}
      />
    </Section>
  );
};

function toGroup({ title, fees }: FeeGroup, all: number) {
  const [first] = fees;
  const isShared = fees.every(({ locator }) => locator === first?.locator);
  return {
    id: title,
    title: (
      <>
        {title}
        {first && isShared && <small>{placeIn(title, first.locator)}</small>}
      </>
    ),
    rows: fees.map((fee) => toRow(fee, all, !isShared)),
  };
}

/** "Page B875" below "Second Schedule, Table 13: ...", which names the table already. */
function placeIn(title: string, locator: string): string {
  const table = `${title.split(':')[0]}, `;
  return upperFirst(locator.startsWith(table) ? locator.slice(table.length) : locator);
}

const toRow = (fee: Fee, all: number, showsPlace: boolean): CostRow => {
  const { place, item, locator, notes, businesses } = fee;
  const where = showsPlace && `${upperFirst(formatLocator(locator))}.`;
  return {
    id: place,
    label: <JumpLink to={place}>{item}</JumpLink>,
    note: [where, ...notes].filter(Boolean).join(' '),
    amount: { field: <Price {...fee} /> },
    source: businesses.length > 0 && (
      <div class="fees-payers">
        {/* A phone does not show the heads of the columns. */}
        <span class="fees-payers-label">Paid by</span>
        <Payers businesses={businesses} all={all} />
      </div>
    ),
  };
};

/** "US$1 for each 2,500 litres", with what else the schedule prints and the charge below it. */
const Price = ({ amount, rate, printed, charge }: Fee) => {
  // "No Fees" is what the schedule says, and it is clearer than a zero.
  if (amount?.high === 0) return <span class="amount">{printed}</span>;
  return (
    <>
      <Amount amount={amount ?? 'depends'} />
      {amount && rate && ` ${rate}`}
      {printed && <small>{printed}</small>}
      {charge && (
        <small id={charge.place}>
          {'and '}
          <b>{charge.amount ? formatMoneyRange(charge.amount) : charge.printed}</b>
          {charge.rate && ` ${charge.rate}`}, {charge.what}
          {charge.amount && charge.printed && <>, printed as “{charge.printed}”</>}
        </small>
      )}
    </>
  );
};

/** More names than this would make a row higher than its neighbours. */
const mostNames = 3;

const Payers = ({ businesses, all }: Pick<Fee, 'businesses'> & { all: number }) => {
  if (businesses.length === all)
    return <SiteLink to="business">Every business on this site</SiteLink>;
  const list = <LinkList links={businesses} />;
  return businesses.length > mostNames ? (
    <Fold summary={`${businesses.length} of ${all} businesses`}>{list}</Fold>
  ) : (
    list
  );
};
