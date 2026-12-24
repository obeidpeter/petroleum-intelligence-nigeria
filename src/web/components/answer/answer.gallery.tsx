import type { AskResponse } from '../../../assistant/contract.ts';
import { formatNumber } from '../../../shared/format.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import type { GalleryEntry } from '../../gallery/entry.ts';
import type { Site } from '../../lib/site.ts';
import { oil, rigs } from '../../gallery/examples.ts';
import { TextButton } from '../button/button.tsx';
import { Failed, Waiting } from '../message/message.tsx';
import { Answer, Turn } from './answer.tsx';
import { ChangeForm, type ChangeField } from './change.tsx';
import { readAnswer, type ReadAnswer } from './read.ts';

const [first, second, third] = oil.slice(-3).map(({ period, value }) => ({
  period,
  value: value ?? 0,
}));
const newest = third ?? { period: '2026-01', value: 0 };
const before = second ?? newest;
const month = formatPeriod(newest.period);

/** Some sources of the site as an answer names them. */
const cite = (site: Site, count: number, places: (index: number) => string[] = () => []) =>
  site.sources.slice(0, count).map(({ id, title, url, period = '' }, index) => ({
    id,
    title,
    url,
    period,
    checkedOn: '2026-12-01',
    locators: places(index),
  }));

const query = { intent: '', operation: '', confidence: 'high', measures: [], periods: [] } as const;

/** Reads the answer as a page does, so that the sheet shows what a reader would get. */
function read(answer: Partial<AskResponse> & Record<string, unknown>): ReadAnswer {
  const all = { kind: 'answer', query, blocks: [], citations: [], links: [], ...answer };
  const ready = readAnswer(all);
  if (!ready) throw new Error('An example of an answer says nothing');
  return ready;
}

const fields: ChangeField[] = [
  {
    name: 'measure',
    label: 'Figure',
    value: 'combined',
    options: [
      { value: 'combined', label: 'Oil and condensate' },
      { value: 'crude', label: 'Crude oil only' },
    ],
  },
  {
    name: 'show',
    label: 'Show',
    value: 'month',
    options: [
      { value: 'month', label: 'One month' },
      { value: 'average', label: 'Average' },
    ],
  },
  {
    name: 'from',
    label: 'Month',
    value: newest.period,
    options: [newest, before].map(({ period }) => ({
      value: period,
      label: formatPeriod(period),
    })),
  },
];

const figure = (site: Site) =>
  read({
    title: `Oil and condensate: ${formatNumber(newest.value, 2)} kb/d in ${month}`,
    interpretation: `Oil and condensate, ${month}.`,
    blocks: [
      {
        type: 'stat',
        label: 'Oil and condensate',
        value: newest.value,
        unit: 'kb/d',
        digits: 2,
        period: newest.period,
        status: 'provisional',
      },
      {
        type: 'text',
        label: 'What it covers',
        text: 'A national figure, as an average for a day.',
      },
    ],
    citations: cite(site, 1),
    links: [{ label: 'See oil and condensate by month', href: '/explore?s=combined' }],
  });

export default {
  title: 'Answer',
  about:
    'What the assistant says, under the question. The title is the answer. A refusal and a question back look the same. Parts that the page does not know show their text.',
  wide: true,
  examples: [
    {
      name: 'One figure, with a way to change the question',
      content: (site) => (
        <Answer
          id="answer-figure"
          question="How much oil does Nigeria produce?"
          answer={figure(site)}
          change={
            <ChangeForm
              id="answer-figure"
              about="How much oil does Nigeria produce?"
              fields={fields}
            />
          }
        />
      ),
    },
    {
      name: 'Several figures, a calculation, a table and what is missing',
      content: (site) => (
        <Answer
          id="answer-compared"
          question="How did oil change, month by month?"
          answer={read({
            title: `Oil and condensate rose from ${formatPeriod(before.period)} to ${month}`,
            interpretation: 'Oil and condensate, month by month.',
            blocks: [
              ...[before, newest].map(({ period, value }) => ({
                type: 'stat' as const,
                label: 'Oil and condensate',
                value,
                unit: 'kb/d',
                digits: 2,
                period,
                status: 'provisional',
              })),
              {
                type: 'calc',
                label: 'Change',
                text: `${formatNumber(newest.value, 2)} − ${formatNumber(before.value, 2)} = ${formatNumber(newest.value - before.value, 2)} kb/d`,
              },
              {
                type: 'table',
                label: 'By month',
                columns: [
                  { label: 'Month', kind: 'month' },
                  { label: 'Oil and condensate', kind: 'number', unit: 'kb/d', digits: 2 },
                  { label: 'Active rigs', kind: 'number', digits: 0 },
                ],
                rows: [first ?? newest, before, newest].map(({ period, value }) => [
                  period,
                  value,
                  rigs.find((row) => row.period === period)?.value ?? null,
                ]),
              },
              { type: 'text', label: 'Method', text: 'The average that the publisher prints.' },
            ],
            coverage: {
              text: 'The count of rigs is not published for these months yet.',
              used: 3,
              expected: 6,
              missing: [newest.period],
            },
            citations: cite(site, 2),
            links: [{ label: 'See oil and condensate by month', href: '/explore?s=combined' }],
          })}
        />
      ),
    },
    {
      name: 'A text and a long list, with links',
      content: (site) => (
        <Answer
          id="answer-list"
          question="Which rules apply to a filling station?"
          answer={read({
            title: 'Rules for a filling station',
            interpretation: 'Rules, filling station.',
            blocks: [
              {
                type: 'text',
                label: 'In short',
                text: 'A filling station needs a licence to build and a licence to run. '.repeat(
                  12,
                ),
              },
              {
                type: 'list',
                label: 'Parts of the Act',
                items: Array.from({ length: 14 }, (_, index) => ({
                  text: `Part ${index + 1}: what the Act says about it`,
                  ...(index % 2 ? {} : { href: '/guide' }),
                })),
              },
            ],
            citations: cite(site, 1, () => ['Section 174', 'Section 180', 'Third Schedule']),
            links: [{ label: 'Read the guide to the Act', href: '/guide' }],
          })}
        />
      ),
    },
    {
      name: 'Many sources with many places',
      content: (site) => (
        <Answer
          id="answer-sources"
          question="What are the fees?"
          answer={read({
            title: 'Fees are set by several regulations',
            interpretation: 'Fees of all permits.',
            blocks: [{ type: 'text', label: '', text: 'Each regulation has its own schedule.' }],
            citations: cite(site, 6, (index) =>
              Array.from({ length: 7 - index }, (_, at) => `Section ${at + 1}`),
            ),
          })}
        />
      ),
    },
    {
      name: 'A question back',
      content: (
        <Answer
          id="answer-clarify"
          question="What was production in November?"
          answer={read({
            kind: 'clarify',
            title: 'Which figure do you mean?',
            interpretation: `A production figure for ${month}.`,
            options: [
              { label: 'Oil and condensate', question: `How much oil in ${month}?` },
              { label: 'Gross gas production', question: `How much gross gas in ${month}?` },
            ],
          })}
        />
      ),
    },
    {
      name: 'Not on this site, with the nearest thing',
      content: (
        <Answer
          id="answer-refused"
          question="How much oil on 3 November?"
          answer={read({
            kind: 'not_covered',
            title: 'The site has no figures for a single day',
            interpretation: 'Oil and condensate on one day.',
            blocks: [
              {
                type: 'text',
                label: 'What you can ask',
                text: `Figures are published by month. Ask “How much oil did Nigeria produce in ${month}?”`,
              },
            ],
            links: [{ label: 'See oil and condensate by month', href: '/explore?s=combined' }],
          })}
        />
      ),
    },
    {
      name: 'Not on this site, and nothing near it',
      content: (
        <Answer
          id="answer-stuck"
          question="Who won the match?"
          answer={read({
            kind: 'not_covered',
            title: 'This site has no answer to that',
            interpretation: 'A question about something else.',
          })}
        />
      ),
    },
    {
      name: 'Refused',
      content: (
        <Answer
          id="answer-denied"
          question="Show the restricted records"
          answer={read({
            kind: 'denied',
            title: 'Only public records can be shown here',
            interpretation: 'A request for records that are not public.',
            links: [{ label: 'See the sources', href: '/sources' }],
          })}
        />
      ),
    },
    {
      name: 'Help',
      content: (
        <Answer
          id="answer-help"
          question="help"
          answer={read({
            kind: 'help',
            title: 'You can ask about petroleum in Nigeria',
            interpretation: 'A question about this assistant.',
            blocks: [
              {
                type: 'list',
                label: 'Questions you can ask',
                items: [{ text: 'Who regulates filling stations?' }],
              },
            ],
          })}
        />
      ),
    },
    {
      name: 'A kind, a block and a field that the page does not know',
      content: (
        <Answer
          id="answer-unknown"
          question="What will the page do with this?"
          answer={read({
            kind: 'forecast' as AskResponse['kind'],
            title: 'An answer of a newer form',
            interpretation: 'Something new.',
            blocks: [
              {
                type: 'timeline',
                label: 'A block of another kind',
                steps: [
                  { period: before.period, note: 'The first step' },
                  { period: newest.period, note: 'The second step' },
                ],
              } as unknown as AskResponse['blocks'][number],
            ],
            nextRelease: 'The next figures come in a month.',
          })}
        />
      ),
    },
    {
      name: 'From an earlier day, while a new answer is on its way',
      content: (site) => (
        <Answer
          id="answer-busy"
          question="How much oil did Nigeria produce last month?"
          answer={figure(site)}
          isBusy
          note={
            <p class="note">
              This answer is from 1 December 2026. <TextButton>Ask again</TextButton>
            </p>
          }
        />
      ),
    },
    {
      name: 'On its way',
      content: (
        <Turn id="answer-waiting" question="Which facilities are in Rivers State?">
          <div class="answer-state">
            <Waiting height="line">Looking in the records</Waiting>
          </div>
        </Turn>
      ),
    },
    {
      name: 'No answer came',
      content: (
        <Turn id="answer-failed" question="Which facilities are in Kano?">
          <div class="answer-state">
            <Failed
              title="There is no connection to this site."
              retry={<TextButton>Try again</TextButton>}
              live={false}
            >
              Your question is kept.
            </Failed>
          </div>
        </Turn>
      ),
    },
  ],
} satisfies GalleryEntry;
