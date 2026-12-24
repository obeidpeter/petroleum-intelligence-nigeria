import type { Amount as Money, NairaRange } from '../../../shared/costs.ts';
import { formatCount, formatList, formatMoneyRange } from '../../../shared/format.ts';
import { linkAddress, type Query } from '../../../shared/links.ts';
import { upperFirst } from '../../../shared/words.ts';
import { Amount } from '../../components/amount/amount.tsx';
import { LinkButton } from '../../components/button/button.tsx';
import { CostTable, type CostRow } from '../../components/cost-table/cost-table.tsx';
import { DatedList, type DatedItem } from '../../components/dated-list/dated-list.tsx';
import { Facts } from '../../components/facts/facts.tsx';
import { CheckBox, CheckBoxes, SelectField } from '../../components/field/field.tsx';
import { Fold } from '../../components/fold/fold.tsx';
import { Island } from '../../components/island/island.tsx';
import { LegalNote } from '../../components/legal-note/legal-note.tsx';
import { LinkList, NextSteps } from '../../components/link-list/link-list.tsx';
import { JumpLink, SiteLink } from '../../components/link/site-link.tsx';
import { LiveForm } from '../../components/live-form/live-form.tsx';
import { MapStill } from '../../components/map/map.tsx';
import type { Still } from '../../components/map/still.ts';
import { AddressNotice } from '../../components/notice/notice.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Section } from '../../components/section/section.tsx';
import { Segmented } from '../../components/segmented/segmented.tsx';
import { SourceLink, Sources, type CitedSource } from '../../components/source/source.tsx';
import { Steps, type StepFee } from '../../components/steps/steps.tsx';
import type { Authority } from '../../lib/authorities.ts';
import type { QueryNotice } from '../../lib/query.ts';
import { paragraphsOf } from '../../lib/text.ts';
import { AuthorityName } from './authority.tsx';
import { none, type Choice } from './parameters.ts';
import type { Line, Permit, Plan, Route } from './plan.ts';

/** A cost as the tables show it. */
export interface CostLine extends Pick<Line, 'id' | 'label' | 'note' | 'amount'> {
  /** The row of a fee table. */
  fee?: { place: string; name: string; locator: string };
  /** Who published the price. */
  price?: CitedSource;
}

interface StepProps {
  permit: Permit;
  /** With the full name where the page first has it. */
  authority: string;
  lines: Plan['steps'][number]['lines'];
  /** Where this site has more on the step. */
  link?: LinkTo;
  /** The page of the business that this step belongs to, when it has the fees. */
  elsewhere?: LinkTo;
  sources: CitedSource[];
}

/** A payment that the law ties to the licence and that nobody has confirmed for this business. */
interface Unconfirmed {
  id: string;
  /** In the middle of a sentence: "environmental remediation fund". */
  name: string;
  authority: string;
  /** What a full year comes to for one licence. */
  amount: Money;
  note: string;
  /** The page that explains it. */
  to: string;
  sources: CitedSource[];
}

interface LinkTo {
  to: string;
  label: string;
}

export interface RouteProps {
  id: string;
  name: string;
  /** What the reader wants to do, and what is sold to whom. */
  opening: { title: string; sentence: string };
  promise: string;
  reviewedOn: string;
  choices: readonly Choice[];
  picked: Readonly<Record<string, readonly string[]>>;
  /** What is picked, in words: "Storage of the plant: 5.1 to 10 tonnes". */
  answers: readonly string[];
  /** True when the picks are the ones that the page begins with. */
  isStart: boolean;
  notices: readonly QueryNotice[];
  licences: { id: string; title: string; optional: boolean }[];
  /** Who grants what is picked. */
  authorities: Authority[];
  /** Everyone who grants a licence of this business, whatever is picked. */
  deciders: readonly string[];
  totals: readonly Money[];
  /** What the law asks for as well, without a word on whether this business is charged. In no sum. */
  unconfirmed: readonly Unconfirmed[];
  /** What the sums are worked out for: "two storage tanks". */
  assumptions: { firstYear: readonly string[]; later: readonly string[] };
  steps: StepProps[];
  unplaced: Plan['unplaced'];
  feeTables: { id: string; name: string }[];
  law: CostLine[];
  optional: CostLine[];
  quotes: { id: string; label: string; note?: string }[];
  later: {
    yearly: CostLine[];
    totals: readonly Money[];
    optional: CostLine[];
    /** What is paid again when something happens, by the words of the documents on it. */
    again: { of: string[]; text: string }[];
    open: CostLine[];
  };
  validity: { id: string; title: string; validity: string }[];
  /** What this site estimates itself. It is never mixed with fees. */
  allowances:
    | {
        lines: CostLine[];
        startup: NairaRange | undefined;
        workingCapital: NairaRange | undefined;
        workingCapitalBasis: string | undefined;
      }
    | undefined;
  costNote: string;
  stopIf: readonly string[];
  advice: Route['steps'];
  /** What the route rests on beside the documents of its steps and fees. */
  documents: CitedSource[];
  dates: DatedItem[];
  today: string;
  terms: LinkTo[];
  map: {
    /** The map with the layers that the places stand in. */
    link: { query: Query; label: string };
    marked: (LinkTo & { note?: string | number })[];
    still?: Still;
    text: string | undefined;
  };
  guides: LinkTo[];
}

export const RoutePage = (props: RouteProps) => (
  <>
    <PageTop
      place={{ above: [{ to: 'business' }], here: props.name }}
      title={props.opening.title}
      lede={props.opening.sentence}
    >
      {props.choices.length > 0 && <Choices {...props} />}
      <AddressNotice notices={props.notices} />
    </PageTop>
    {/* Everything that a choice changes. src/web/client/parts/live-forms.ts puts it in place. */}
    <div id="plan">
      <Answer {...props} />
      <StepsSection {...props} />
      <FirstYear {...props} />
      {props.allowances && <Allowances {...props} {...props.allowances} />}
      <LaterYears {...props} />
      {props.dates.length > 0 && <Dates {...props} />}
    </div>
    <Section id="stop" title="Reasons to stop or wait">
      <ul class="business-stops" role="list">
        {props.stopIf.map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    </Section>
    <Section
      id="advice"
      title="Plan and run the business"
      sideLabel="Other documents behind this page"
      side={
        props.documents.length > 0 && (
          <Facts
            facts={[
              {
                term: 'Other documents behind this page',
                value: (
                  <ul class="business-documents" role="list">
                    {props.documents.map((document) => (
                      <li key={document.url}>
                        <SourceLink {...document} />
                      </li>
                    ))}
                  </ul>
                ),
                wide: true,
              },
            ]}
          />
        )
      }
    >
      <p class="lede business-promise">{props.promise}</p>
      <div class="business-advice">
        {props.advice.map(({ id, title, text }) => (
          <div id={id} key={id}>
            <h3>{title}</h3>
            <Paragraphs text={text} />
          </div>
        ))}
      </div>
    </Section>
    <Places {...props.map} />
    {/* Both are only links, which paper cannot follow. */}
    <div class="no-print">
      {props.terms.length > 0 && <Terms terms={props.terms} />}
      <Section id="next" title="Where to go from here">
        <NextSteps steps={nextSteps(props)} />
      </Section>
    </div>
  </>
);

/** They follow what is picked, because a permit and a licence do not run out on the same day. */
const Dates = ({ dates, choices, today }: RouteProps) => (
  <Section
    id="dates"
    title="Dates that apply"
    intro={
      choices.length
        ? 'What has to be renewed comes first, for what you picked above. Then the next time that each other date comes round.'
        : 'What has to be renewed comes first. Then the next time that each other date comes round.'
    }
    side={
      <p class="business-alone">
        <SiteLink to="calendar">All dates of the calendar</SiteLink>
      </p>
    }
  >
    <DatedList items={dates} today={today} />
  </Section>
);

const Paragraphs = ({ text }: { text: string }) => (
  <>
    {paragraphsOf(text).map((paragraph) => (
      <p key={paragraph}>{paragraph}</p>
    ))}
  </>
);

// ---------- What the reader picks ----------

const Choices = ({ id, choices, picked, answers, isStart, totals, steps }: RouteProps) => (
  <LiveForm
    purpose="choices"
    results="plan"
    action={linkAddress(`business/${id}`)}
    label="Choose what this page is for"
    count={`${upperFirst(formatCount(steps.length, 'step'))}, ${formatList(totals.map(formatMoneyRange))} in fees`}
    chosen={isStart ? [] : answers}
  >
    {choices.map((choice) => (
      <div
        class={choice.pick === 'any' ? 'business-choice business-boxes' : 'business-choice'}
        key={choice.id}
      >
        <ChoiceField choice={choice} picked={picked[choice.id] ?? []} />
        {choice.help && (
          <Fold summary="Help with this choice" phoneClosed>
            <p class="field-hint">{choice.help}</p>
          </Fold>
        )}
      </div>
    ))}
  </LiveForm>
);

const ChoiceField = ({ choice, picked }: { choice: Choice; picked: readonly string[] }) => {
  const { id, label, pick, options, start } = choice;
  if (pick === 'any')
    return (
      <CheckBoxes
        label={label}
        // Without this, a form with no box ticked would lead back to what the page begins with.
        {...(start.length ? { otherwise: { name: id, value: none } } : {})}
      >
        {options.map((option) => (
          <CheckBox
            name={id}
            value={option.id}
            checked={picked.includes(option.id)}
            key={option.id}
          >
            {option.label}
          </CheckBox>
        ))}
      </CheckBoxes>
    );
  const field = {
    name: id,
    label,
    value: picked[0] ?? '',
    options: options.map((option) => ({ value: option.id, label: option.label })),
  };
  return options.length <= 4 ? (
    <Segmented {...field} />
  ) : (
    <SelectField id={`choice-${id}`} {...field} />
  );
};

// ---------- The answer in short ----------

const Answer = ({
  answers,
  isStart,
  licences,
  authorities,
  totals,
  unconfirmed,
  assumptions,
  quotes,
  optional,
  allowances,
  dates,
  deciders,
  reviewedOn,
}: RouteProps) => {
  const total = formatList(totals.map(formatMoneyRange));
  const sure = licences.filter(({ optional: onlySome }) => !onlySome).length;
  return (
    <div class="row business-answer">
      <div class="body">
        {isStart && answers.length > 0 && <p class="print-only">Chosen: {answers.join(', ')}.</p>}
        <p class="lede">
          {licences.length ? (
            <>
              It takes {sure ? '' : 'at most '}
              {formatCount(
                sure || licences.length,
                'licence or permit',
                'licences or permits',
              )}{' '}
              from {formatList(authorities.map(({ name }) => name))}, and the fees set by law for
              the first year come to <b>{total}</b>.{' '}
              {missingFrom(quotes.length, optional.length, allowances !== undefined)}
            </>
          ) : (
            <>
              None of the permits is chosen, so this page shows only what every company needs. The
              fees for that come to <b>{total}</b>.
            </>
          )}
        </p>
        {unconfirmed.map((payment) => (
          <p class="business-left-out" key={payment.id}>
            <NotInSum {...payment} />
          </p>
        ))}
        <div class="cols business-facts">
          <div>
            <p class="business-fact">
              {licences.length === 1 ? 'Licence or permit' : 'Licences and permits'}
            </p>
            {licences.length ? (
              <ul role="list">
                {licences.map(({ id, title, optional: onlySome }) => (
                  <li key={id}>
                    <JumpLink to={id}>{title}</JumpLink>
                    {onlySome && <small class="business-below">Only if it applies</small>}
                  </li>
                ))}
              </ul>
            ) : (
              <p>None chosen</p>
            )}
          </div>
          <div>
            <p class="business-fact">Who grants {licences.length === 1 ? 'it' : 'them'}</p>
            {authorities.length ? (
              authorities.map((authority) => (
                <p class="business-alone" key={authority.name}>
                  <AuthorityName {...authority} />
                </p>
              ))
            ) : (
              <p>No one yet</p>
            )}
          </div>
          <div>
            <p class="business-fact">Fees set by law, first year</p>
            {totals.map((amount) => (
              <p class="business-total" key={amount.currency}>
                <Amount amount={amount} />
              </p>
            ))}
            {assumptions.firstYear.length > 0 && <p>{workedOutFor(assumptions.firstYear)}</p>}
            <p class="business-alone">
              <JumpLink to="first-year">What is in it, and what is not</JumpLink>
            </p>
          </div>
        </div>
        <nav class="business-jumps" aria-label="On this page">
          {jumps(allowances !== undefined, dates.length > 0).map(([to, label]) => (
            <JumpLink to={to} key={to}>
              {label}
            </JumpLink>
          ))}
        </nav>
      </div>
      <aside class="side" aria-label="About this page">
        <LegalNote
          law={`${formatList(deciders)} ${deciders.length > 1 ? 'decide' : 'decides'} which licence fits a plan.`}
          reviewedOn={reviewedOn}
        />
      </aside>
    </div>
  );
};

/** Stands beside every sum that leaves it out. */
const NotInSum = ({ name, authority, amount, to }: Unconfirmed) => (
  <>
    <b>Not in the sum:</b> {formatMoneyRange(amount)} a year for each licence, for the{' '}
    <SiteLink to={to}>{name}</SiteLink>. The law asks for it with a licence, and this site has not
    confirmed whether {authority} charges it to a business like this.
  </>
);

/** "Worked out for share capital up to ₦1,000,000 and two storage tanks." */
const workedOutFor = (assumptions: readonly string[]) =>
  assumptions.length > 0 ? `Worked out for ${formatList(assumptions)}.` : '';

/** What a sum rests on, below it. */
const SumNotes = ({
  says,
  assumptions,
  unconfirmed,
}: {
  says: string;
  assumptions: readonly string[];
  unconfirmed: readonly Unconfirmed[];
}) => (
  <>
    {says} {unconfirmed.length > 0 && `Without the ${namesOf(unconfirmed)} below. `}
    {workedOutFor(assumptions)}
  </>
);

const namesOf = (payments: readonly Unconfirmed[]) => formatList(payments.map(({ name }) => name));

/** For a sum that stands far below the payment. */
const leftOut = (payments: readonly Unconfirmed[]) =>
  `The ${namesOf(payments)} above is not in it.`;

/** A group of its own in each table, right after the sum that leaves it out. */
const unconfirmedGroup = (payments: readonly Unconfirmed[]) =>
  payments.length
    ? [
        {
          id: 'unconfirmed',
          title: 'Asked for by law, not confirmed for this business, not added',
          rows: payments.map(({ id, name, amount, note, to, sources }) => ({
            id,
            label: <SiteLink to={to}>{upperFirst(name)}, for each licence and year</SiteLink>,
            amount,
            note,
            source: <Sources sources={sources} />,
          })),
        },
      ]
    : [];

type Jump = [id: string, label: string];

/** The parts of the page. It is long, because nothing that is open stands behind a click. */
const jumps = (hasAllowances: boolean, hasDates: boolean): Jump[] => [
  ['steps', 'Steps'],
  ['first-year', 'First year'],
  ...(hasAllowances ? [['allowances', 'Our estimate'] satisfies Jump] : []),
  ['later-years', 'Every year after'],
  ...(hasDates ? [['dates', 'Dates'] satisfies Jump] : []),
  ['stop', 'Reasons to stop'],
  ['advice', 'Plan and run it'],
  ['places', 'Map'],
];

/** Says what the sum of the fees leaves out. A reader who only sees the sum must see this as well. */
function missingFrom(quotes: number, optional: number, hasAllowances: boolean): string {
  const left = [
    ...(quotes
      ? [`${formatCount(quotes, 'cost')} ${quotes === 1 ? 'has' : 'have'} to be quoted`]
      : []),
    ...(hasAllowances ? ['equipment, premises and staff are not in it'] : []),
    ...(optional
      ? [
          `${formatCount(optional, 'more fee')} ${optional === 1 ? 'applies' : 'apply'} only in some cases`,
        ]
      : []),
  ];
  return left.length ? `That is not the full cost: ${formatList(left)}.` : '';
}

// ---------- Steps ----------

const StepsSection = ({ steps, unplaced, feeTables }: RouteProps) => (
  <Section
    id="steps"
    title="Steps, in order"
    sideLabel="Fees and what is not covered"
    side={
      <Facts
        facts={[
          {
            term: 'Fee tables',
            value: (
              <LinkList
                links={feeTables.map(({ id, name }) => ({ to: `fees/${id}`, label: name }))}
              />
            ),
            wide: true,
          },
          {
            term: 'Not covered',
            value: 'State and local charges, tax and import duty',
            wide: true,
          },
          {
            term: 'Every year after',
            value: <JumpLink to="later-years">Which fees come back</JumpLink>,
            wide: true,
          },
        ]}
      />
    }
  >
    <Steps
      steps={steps.map(({ permit, authority, lines, link, elsewhere, sources }) => ({
        id: permit.id,
        title: permit.title,
        authority,
        text: (
          <>
            <Paragraphs text={permit.text} />
            {link && (
              <p>
                <SiteLink to={link.to}>{link.label}</SiteLink>
              </p>
            )}
          </>
        ),
        validity: permit.validity,
        fees: elsewhere
          ? [
              {
                amount: {
                  elsewhere: (
                    <SiteLink to={elsewhere.to}>Fees on the page “{elsewhere.label}”</SiteLink>
                  ),
                },
              },
            ]
          : feesOf(permit, lines),
        sources,
        action: permit.apply && (
          <LinkButton href={permit.apply} aria-label={`Apply: ${permit.title}`}>
            Apply
          </LinkButton>
        ),
      }))}
    />
    {unplaced.length > 0 && (
      <div class="prose business-unplaced">
        <p>
          The fee schedule also lists what no step above explains. Ask the authority when it is due.
        </p>
        <ul role="list">
          {unplaced.map(({ id, label, amount, optional }) => (
            <li key={id}>
              {label}: <Amount amount={amount ?? 'depends'} />
              {optional && ', only if it applies'}
            </li>
          ))}
        </ul>
      </div>
    )}
  </Section>
);

function feesOf({ title, text: words }: Permit, lines: StepProps['lines']): StepFee[] {
  if (!lines.length)
    return [{ amount: /\bcentre sets the course fee\b/.test(words) ? 'centre' : 'not-found' }];
  return lines.map(({ label, amount, optional }) => {
    // One fee with the name of the step says nothing new.
    const words = [label === title ? '' : label, optional && 'only if it applies'];
    const text = words.filter(Boolean).join(', ');
    return { amount: amount ?? 'depends', ...(text ? { label: text } : {}) };
  });
}

// ---------- The first year ----------

const FirstYear = ({
  law,
  totals,
  unconfirmed,
  assumptions,
  optional,
  quotes,
  costNote,
  allowances,
}: RouteProps) => (
  <Section
    id="first-year"
    title="Add up the first year"
    sideLabel="How the costs are worked out"
    side={
      <div class="business-about">
        <p>
          <b>Set by law</b> means that a regulation or a regulator’s own page prints the amount.
        </p>
        <p>
          <b>Only if it applies</b> means that the authority asks for it in some cases. Ask before
          you add it.
        </p>
        {quotes.length > 0 && (
          <>
            <p>
              <b>To be quoted</b> means that no law sets the price. This site gives no estimate,
              because prices differ by town and by month.
            </p>
            <p data-needs-script>
              Your amounts stay in your browser and in the address of this page. They are not sent
              to this site.
            </p>
          </>
        )}
        <p class="business-alone">
          <SiteLink to="guide/methods-business-routes">How this site treats costs</SiteLink>
        </p>
      </div>
    }
  >
    <CostTable
      caption="Fees set by law for the first year"
      groups={[
        {
          id: 'law',
          title: 'Set by law',
          rows: law.map(toRow),
          sum: {
            label: 'Subtotal, set by law',
            totals,
            says: (
              <SumNotes
                says={
                  quotes.length
                    ? 'Without the costs that have to be quoted.'
                    : 'Without equipment, premises, stock and staff.'
                }
                assumptions={assumptions.firstYear}
                unconfirmed={unconfirmed}
              />
            ),
          },
        },
        ...unconfirmedGroup(unconfirmed),
        ...(optional.length
          ? [{ id: 'optional', title: 'Only if it applies, not added', rows: optional.map(toRow) }]
          : []),
      ]}
    />
    {quotes.length > 0 && (
      <Island
        of="business/quotes"
        when="visible"
        reads="#quotes="
        class="business-quotes"
        props={{
          costs: quotes,
          fees: totals,
          ...(unconfirmed.length ? { leftOut: leftOut(unconfirmed) } : {}),
        }}
      />
    )}
    {!allowances && <OpenQuestions text={costNote} />}
  </Section>
);

/** It stands where the costs end, always in full: the answers can change the whole plan. */
const OpenQuestions = ({ text }: { text: string }) => (
  <div class="prose business-open">
    <h3>What is open, and what to ask</h3>
    <Paragraphs text={text} />
  </div>
);

const toRow = ({ id, label, note, amount, fee, price }: CostLine): CostRow => ({
  id,
  label,
  note,
  // A cost without an amount is one that applies in some cases only. Its note says in which.
  amount: amount ?? 'depends',
  source: fee ? (
    <>
      <SiteLink to="fees" place={fee.place}>
        {fee.name}
      </SiteLink>
      , {fee.locator}
    </>
  ) : (
    price && <SourceLink {...price} />
  ),
});

// ---------- Allowances ----------

const Allowances = ({
  lines,
  startup,
  workingCapital,
  workingCapitalBasis,
  costNote,
  unconfirmed,
}: NonNullable<RouteProps['allowances']> & Pick<RouteProps, 'costNote' | 'unconfirmed'>) => (
  <Section
    id="allowances"
    title="Our estimate of the other costs"
    intro="No law sets these. They are not added to the fees above: an allowance can hold a fee already, as the note below says."
    sideLabel="What an allowance is"
    side={
      <div class="business-about">
        <p>
          <b>An allowance</b> is what this site sets aside for planning. It is not a quote, and no
          supplier has confirmed it.
        </p>
        <p class="business-alone">
          <SiteLink to="guide/methods-business-routes">How this site treats costs</SiteLink>
        </p>
      </div>
    }
  >
    <CostTable
      caption="Planning allowances of this site"
      heads={['Cost', 'Our estimate', 'What it rests on']}
      groups={[
        {
          id: 'allowances',
          rows: lines.map((line) => ({
            ...toRow(line),
            source: line.price ? <SourceLink {...line.price} /> : 'Allowance of this site',
          })),
          ...(startup
            ? {
                sum: {
                  label: 'To start, our estimate',
                  totals: [{ currency: 'NGN' as const, ...startup }],
                  says: [
                    'Get dated quotes before you decide.',
                    ...(unconfirmed.length ? [leftOut(unconfirmed)] : []),
                  ].join(' '),
                },
              }
            : {}),
        },
        ...(workingCapital
          ? [
              {
                id: 'working-capital',
                title: 'To keep it running, not added',
                rows: [
                  {
                    id: 'working-capital',
                    label: 'Working capital',
                    amount: { currency: 'NGN' as const, ...workingCapital },
                    source: workingCapitalBasis,
                  },
                ],
              },
            ]
          : []),
      ]}
    />
    <OpenQuestions text={costNote} />
  </Section>
);

// ---------- Later years ----------

const LaterYears = ({ later, validity, unconfirmed, assumptions }: RouteProps) => {
  const { yearly, totals, optional, again, open } = later;
  const groups = [
    ...(yearly.length
      ? [
          {
            id: 'yearly',
            title: 'Paid every year',
            rows: yearly.map(toRow),
            sum: {
              label: 'Every year, set by law',
              totals,
              says: (
                <SumNotes
                  says={again.length + open.length ? 'Without what is named below.' : ''}
                  assumptions={assumptions.later}
                  unconfirmed={unconfirmed}
                />
              ),
            },
          },
        ]
      : []),
    ...unconfirmedGroup(unconfirmed),
    ...(optional.length
      ? [{ id: 'optional', title: 'Only if it applies, not added', rows: optional.map(toRow) }]
      : []),
  ];
  return (
    <Section id="later-years" title="Every year after that">
      {groups.length > 0 && (
        <CostTable
          caption="Fees that come back"
          heads={['Fee', 'A year', 'Where it comes from']}
          groups={groups}
        />
      )}
      {again.length > 0 && (
        <div class="prose business-again">
          <h3>What the documents say about paying the others again</h3>
          <ul role="list">
            {again.map(({ of, text }) => (
              <li key={text}>
                <b>{formatList(of)}.</b> {text}
              </li>
            ))}
          </ul>
        </div>
      )}
      {validity.length > 0 && (
        <div class="business-open">
          <h3>How long each permit lasts</h3>
          <Facts
            across
            facts={validity.map(({ title, validity: text }) => ({ term: title, value: text }))}
          />
        </div>
      )}
      {open.length > 0 && (
        <div class="prose business-open">
          <h3>Ask whether these come back every year</h3>
          <p>The documents behind this page do not say.</p>
          <ul role="list">
            {open.map(({ id, label, amount }) => (
              <li key={id}>
                {label}: <Amount amount={amount ?? 'depends'} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
};

// ---------- Places, terms and next steps ----------

const Places = ({ link, marked, still, text }: RouteProps['map']) => (
  <Section
    id="places"
    title="Places on the map"
    side={
      still && (
        <Facts facts={[{ term: 'On record', value: <LinkList links={marked} />, wide: true }]} />
      )
    }
  >
    {text && (
      <div class="prose business-map-text">
        <Paragraphs text={text} />
      </div>
    )}
    {still ? <MapStill id="route-map" still={still} /> : <LinkList links={marked} />}
    <p class="business-map-link business-alone">
      <SiteLink to="map" query={link.query}>
        {link.label}
      </SiteLink>
    </p>
  </Section>
);

/** How many terms are shown at once. */
const most = 12;

const Terms = ({ terms }: Pick<RouteProps, 'terms'>) => (
  <Section id="terms" title="Terms to know">
    <LinkList links={terms.slice(0, most)} columns={2} />
    {terms.length > most && (
      <Fold summary={`${terms.length - most} more terms`}>
        <LinkList links={terms.slice(most)} columns={2} />
      </Fold>
    )}
  </Section>
);

const nextSteps = ({ guides, feeTables: [table] }: RouteProps) => [
  ...guides
    .slice(0, 2)
    .map(({ to, label }) => ({ to, label, note: 'What the Act says, in plain words' })),
  table
    ? {
        to: `fees/${table.id}`,
        label: 'Look up every fee in the schedules',
        note: 'Each amount with the page that prints it',
      }
    : { to: 'fees', label: 'Look up every fee in the schedules' },
  {
    to: 'business',
    label: 'Compare all businesses',
    note: 'Licence, authority and the first reason to stop',
  },
];
