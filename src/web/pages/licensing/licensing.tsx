import type { ComponentChildren } from 'preact';
import { formatDate, formatDateRange, formatDaysAway, formatList } from '../../../shared/format.ts';
import { linkAddress } from '../../../shared/links.ts';
import { labelInText } from '../../../shared/words.ts';
import { LinkButton } from '../../components/button/button.tsx';
import { CitedText } from '../../components/cited-text/cited-text.tsx';
import { DatedList } from '../../components/dated-list/dated-list.tsx';
import { Facts } from '../../components/facts/facts.tsx';
import { SelectField, TextField } from '../../components/field/field.tsx';
import { FilterItem } from '../../components/filter-bar/filter-bar.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import { LinkList, NextSteps } from '../../components/link-list/link-list.tsx';
import { JumpLink, SiteLink } from '../../components/link/site-link.tsx';
import { LiveForm } from '../../components/live-form/live-form.tsx';
import { Empty } from '../../components/message/message.tsx';
import { AddressNotice } from '../../components/notice/notice.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { SourceLink, SourceList, Sources } from '../../components/source/source.tsx';
import { Table, type Column } from '../../components/table/table.tsx';
import { quote } from '../../lib/query.ts';
import type { TerrainRow } from './blocks.ts';
import type { LicensingProps, Paragraph, Part, ShownDate } from './load.ts';
import { everyRound, longestName } from './parameters.ts';

const toBlocks = { to: 'blocks', label: 'Go to the blocks' };

export const LicensingPage = (props: LicensingProps) => {
  const { round, parts, documents, terms, related, notices, portal, datesReadOn } = props;
  return (
    <>
      <PageTop
        title={`${round.name} licensing round`}
        side={{
          label: 'About this page',
          content: (
            <div class="licensing-about">
              <p>
                General information, not legal advice.{' '}
                <SiteLink to="glossary/nuprc">NUPRC</SiteLink> runs the round, and only its own
                documents count. <SiteLink to="guide/about-no-advice">What that means</SiteLink>
              </p>
              {datesReadOn && (
                <p>
                  Dates and rules as read on {formatDate(datesReadOn)}. NUPRC can change them, and
                  posts changes on its portal.
                </p>
              )}
              {portal && (
                <p class="licensing-alone">
                  <SourceLink {...portal} />
                </p>
              )}
            </div>
          ),
        }}
      >
        <AddressNotice
          notices={notices}
          jumps={{ q: toBlocks, terrain: toBlocks, round: toBlocks }}
        />
        <Status {...props} />
        <nav aria-label="On this page">
          <ul class="licensing-jumps" role="list">
            {parts.map(({ id, title }) => (
              <li key={id}>
                <JumpLink to={id}>{title}</JumpLink>
              </li>
            ))}
          </ul>
        </nav>
      </PageTop>
      {parts.map((part) => (
        <PartSection {...props} part={part} key={part.id} />
      ))}
      <Section
        id="documents"
        title="The documents of the round"
        intro="What this page says rests on these. NUPRC can replace a file, so check the portal of the round before you apply or pay."
      >
        <SourceList sources={documents} />
      </Section>
      {terms.length > 0 && <Terms terms={terms} />}
      <Section id="next" title="Where to go from here">
        <NextSteps
          steps={[
            {
              to: 'calendar',
              label: 'See every date of the industry',
              note: 'Reports, levies and publications beside the dates of the round',
            },
            ...related.slice(0, 2).map((link) => ({
              ...link,
              note: 'What the Act says, in plain words',
            })),
            {
              to: 'fees',
              label: 'Look up fees for other permits',
              note: 'Those of business licences and service permits, with the page that prints each one',
            },
          ]}
        />
      </Section>
    </>
  );
};

// ---------- What is open now ----------

const Status = (props: LicensingProps) => {
  const { round, now, next, last, warnings, today, datesReadOn, portal } = props;
  const shown = now.length ? now : next ? [next] : [];
  return (
    <div class="licensing-status">
      {!now.length && next && <p class="licensing-lead">Nothing is open to companies today</p>}
      {shown.map((date) => (
        <CurrentDate date={date} isNow={now.length > 0} today={today} key={date.name} />
      ))}
      {!shown.length && last && (
        <>
          <p class="licensing-lead">
            The last date of this round was <b>{formatDate(last.lastSafeDay)}</b>
          </p>
          {datesReadOn && datesReadOn <= last.lastSafeDay && (
            <p class="prose">
              This site read the documents on {formatDate(datesReadOn)}. What NUPRC has decided
              since then is not on this page.
              {portal && (
                <>
                  {' '}
                  The newest state is on the <SourceLink {...portal} />.
                </>
              )}
            </p>
          )}
        </>
      )}
      <p class="prose">{describeRound(props)}</p>
      {warnings.length > 0 && (
        <div class="notice">
          <p>
            <b>Read these before you {round.tasks.apply?.isOver ? 'bid' : 'apply'}</b>, because
            NUPRC’s own documents differ
          </p>
          <ul class="licensing-warnings" role="list">
            {warnings.map(({ place, text }) => (
              <li key={place}>
                <JumpLink to={place}>{text}</JumpLink>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

interface CurrentProps {
  date: ShownDate;
  /** False for a date that is still to come. */
  isNow: boolean;
  today: string;
}

const CurrentDate = ({ date, isNow, today }: CurrentProps) => {
  const { name, date: first, endDate, lastSafeDay, isDeadline, who, text, sources } = date;
  const inText = labelInText(name);
  // The days are counted to the deadline, to the end of what goes on, or to the start of the rest.
  const counted = isDeadline ? lastSafeDay : isNow ? (endDate ?? first) : first;
  const away = formatDaysAway(counted, today);
  return (
    <div>
      <p class="licensing-lead">
        {isDeadline ? (
          <>
            <b>
              {name} {counted === today ? 'today,' : 'on'} {formatDate(counted)}
            </b>
            {counted !== today && `, ${away}`}
          </>
        ) : isNow ? (
          <>
            {endDate ? `Under way until ${formatDate(endDate)}` : 'Today'}: <b>{inText}</b>
          </>
        ) : (
          <>
            Next, {endDate ? 'from' : 'on'} {formatDate(first)}, {away}: <b>{inText}</b>
          </>
        )}
      </p>
      <p class="licensing-who">
        {!isDeadline && isNow && endDate && `The last day is ${away}. `}
        {who && `For: ${who}`}
      </p>
      <p class="prose">{text}</p>
      <p class="licensing-sources">
        <Sources sources={sources} />
      </p>
    </div>
  );
};

/** How many blocks there are, and what a company can still do. */
function describeRound({ round, onOffer, today, datesReadOn = '' }: LicensingProps): string {
  const { apply, bid } = round.tasks;
  const total = onOffer.reduce((sum, { count }) => sum + count, 0);
  const terrains = onOffer.map(
    // The number stays on one line with the first word after it.
    ({ terrain, count }) => `${count}\u00a0${labelInText(terrain)}`,
  );
  const isOver = apply?.isOver && (!bid || bid.isOver);
  const blocks = `The ${round.name} round ${isOver ? 'offered' : 'offers'} ${total} blocks: ${formatList(terrains)}.`;
  if (!apply?.isOver) return blocks;

  // A deadline can be extended after the day on which the records were read.
  const closed =
    datesReadOn > apply.lastSafeDay
      ? `Registration closed on ${formatDate(apply.lastSafeDay)}`
      : `By the timetable that this site read on ${formatDate(datesReadOn)}, registration closed on ${formatDate(apply.lastSafeDay)}`;
  if (!bid) return `${closed}. ${blocks}`;
  if (bid.isOver)
    return `${closed}, and bids were due by ${formatDate(bid.lastSafeDay)}. ${blocks}`;
  const when =
    bid.date <= today
      ? `until ${formatDate(bid.lastSafeDay)}`
      : `from ${formatDateRange(bid.date, bid.endDate)}`;
  return `${closed}. Only companies that NUPRC has prequalified can bid, ${when}. ${blocks}`;
}

// ---------- The parts ----------

const PartSection = ({ part, ...props }: LicensingProps & { part: Part }) => {
  const { id, title, summary, paragraphs, to, reviewedOn } = part;
  return (
    <Section
      id={id}
      title={title}
      intro={
        id === 'timetable' ? (
          'The dates of the calendar, with how certain each one is.'
        ) : (
          <>
            {pastNote(id, props)} {summary}
          </>
        )
      }
      side={
        <Facts
          facts={[
            { term: 'In the guide', value: <SiteLink to={to}>{title}</SiteLink>, wide: true },
            { term: 'Last reviewed', value: formatDate(reviewedOn) },
          ]}
        />
      }
    >
      {id === 'blocks' && <Blocks {...props} />}
      {id === 'timetable' ? (
        <Timetable {...props} paragraphs={paragraphs} />
      ) : (
        <Paragraphs paragraphs={paragraphs} />
      )}
      {id === 'changes' && props.otherDates.length > 0 && (
        <DatedList items={props.otherDates} today={props.today} />
      )}
    </Section>
  );
};

/**
 * The records are written for a reader who can still take part. Once that is over, a sentence before
 * them says so.
 */
function pastNote(id: string, { round, last, next, now }: LicensingProps): ComponentChildren {
  const { apply, bid } = round.tasks;
  if (id === 'eligibility' && apply?.isOver)
    return <b>Registration closed on {formatDate(apply.lastSafeDay)}. This is what was asked.</b>;
  if ((id === 'fees' || id === 'bids') && bid?.isOver)
    return <b>Bids were due by {formatDate(bid.lastSafeDay)}. This is what was asked.</b>;
  if (id === 'blocks' && bid?.isOver)
    return <b>Bids were due by {formatDate(bid.lastSafeDay)}. This is what was on offer.</b>;
  if (id === 'changes' && last && !next && !now.length)
    return <b>The last date of the round was {formatDate(last.lastSafeDay)}.</b>;
  return null;
}

/** Those on which the documents differ have a rule beside them, and an id that the top links to. */
const Paragraphs = ({ paragraphs }: { paragraphs: readonly Paragraph[] }) => (
  <>
    {paragraphs.map(({ place, ...paragraph }) =>
      place ? (
        <div class="licensing-differs" id={place} key={place}>
          <CitedText paragraphs={[paragraph]} />
        </div>
      ) : (
        <CitedText paragraphs={[paragraph]} key={paragraph.text} />
      ),
    )}
  </>
);

/** The dates say most of what the text says. So the rest of it opens only for those who want it. */
const Timetable = ({
  ahead,
  over,
  today,
  paragraphs,
}: LicensingProps & Pick<Part, 'paragraphs'>) => {
  const isUrgent = ({ place }: Paragraph) => place !== undefined;
  return (
    <>
      {ahead.length > 0 && <DatedList items={ahead} today={today} />}
      {over.length > 0 &&
        (ahead.length ? (
          <Fold summary="Dates that have passed">
            <DatedList items={over} today={today} />
          </Fold>
        ) : (
          <DatedList items={over} today={today} />
        ))}
      <Paragraphs paragraphs={paragraphs.filter(isUrgent)} />
      <Fold summary="What happens on these dates">
        <Paragraphs paragraphs={paragraphs.filter((paragraph) => !isUrgent(paragraph))} />
      </Fold>
    </>
  );
};

// ---------- Blocks ----------

const countOf = (count: number) => `${count} ${count === 1 ? 'block' : 'blocks'}`;

const Blocks = ({ blocks }: LicensingProps) => {
  const { q, terrain, terrains, round, rounds, count, total, source } = blocks;
  const chosen = terrains.find(({ value }) => value === terrain);
  const isFiltered = q !== '' || terrain !== '';
  const all = countOf(total);
  return (
    <div class="licensing-blocks">
      <LiveForm
        results="block-list"
        action={linkAddress('licensing', {}, 'blocks')}
        label="Filter the blocks"
        count={isFiltered ? `${count} of ${all}` : all}
        chosen={[q && quote(q), chosen?.label, round !== rounds[0] && 'All rounds']}
      >
        <FilterItem size="fit">
          <TextField
            id="licensing-block"
            name="q"
            type="search"
            label="Name of the block"
            value={q}
            longest={longestName}
          />
        </FilterItem>
        <FilterItem size="fit">
          <SelectField
            id="licensing-terrain"
            name="terrain"
            label="Terrain"
            value={terrain}
            options={[{ value: '', label: 'All terrains' }, ...terrains]}
          />
        </FilterItem>
        {/* One round is no choice. */}
        {rounds.length > 1 && (
          <FilterItem size="fit">
            <SelectField
              id="licensing-round"
              name="round"
              label="Round"
              value={round}
              options={[
                ...rounds.map((name) => ({ value: name, label: `${name} round` })),
                { value: everyRound, label: 'All rounds' },
              ]}
            />
          </FilterItem>
        )}
      </LiveForm>
      <div id="block-list">
        <BlockTable {...blocks} />
      </div>
      {source && (
        <p class="licensing-sources">
          Source: <SourceLink {...source} />
        </p>
      )}
    </div>
  );
};

function BlockTable({ q, terrain, terrains, round, rows, elsewhere }: LicensingProps['blocks']) {
  if (!rows.length) {
    const chosen = terrains.find(({ value }) => value === terrain);
    return (
      <Empty
        title={`No ${chosen ? `${labelInText(chosen.label)} ` : ''}block matches “${q}”`}
        action={
          elsewhere ? (
            <LinkButton to="licensing" query={{ q }} place="blocks">
              Look in all terrains
            </LinkButton>
          ) : (
            <LinkButton to="search" query={{ q }}>
              Search the whole site
            </LinkButton>
          )
        }
      >
        {elsewhere ? (
          <p>
            {countOf(elsewhere)} in another terrain {elsewhere === 1 ? 'does' : 'do'}.
          </p>
        ) : (
          <p>
            This list has only the blocks that NUPRC offers in a round. Licences that somebody holds
            already are counted, not listed:{' '}
            <SiteLink to="guide/methods-licences">Licence counts</SiteLink>.
          </p>
        )}
      </Empty>
    );
  }
  const statuses = [...new Set(rows.map(({ status }) => status))];
  return (
    <Table
      caption={`Blocks by terrain. ${statuses.join('. ')}`}
      columns={[
        { head: 'Terrain', cell: (row) => row.terrain, oneLine: true },
        ...(round === everyRound ? [roundColumn] : []),
        { head: 'Number', cell: (row) => row.blocks.length, number: true },
        { head: 'Blocks', cell: (row) => <Names blocks={row.blocks} /> },
        ...(statuses.length > 1 ? [statusColumn] : []),
      ]}
      rows={rows}
      rowId={({ id }) => id}
      phones="stack"
    />
  );
}

const roundColumn: Column<TerrainRow> = { head: 'Round', cell: ({ round }) => round };
const statusColumn: Column<TerrainRow> = { head: 'Status', cell: ({ status }) => status };

/** Each name has an id, so that a search result leads to it. */
const Names = ({ blocks }: Pick<TerrainRow, 'blocks'>) => (
  <ul class="licensing-names" role="list">
    {blocks.map(({ id, name, note }) => (
      <li id={id} key={id}>
        {name}
        {note && <small> ({note})</small>}
      </li>
    ))}
  </ul>
);

// ---------- Terms ----------

/** How many terms are shown at once. */
const most = 12;

const Terms = ({ terms }: Pick<LicensingProps, 'terms'>) => (
  <Section id="terms" title="Terms to know">
    <LinkList links={terms.slice(0, most)} columns={2} />
    {terms.length > most && (
      <Fold summary={`${terms.length - most} more terms`}>
        <LinkList links={terms.slice(most)} columns={2} />
      </Fold>
    )}
  </Section>
);
