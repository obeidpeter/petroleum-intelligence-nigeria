// Greetings, thanks and "what can you do". Only a message that is nothing but small talk gets here,
// so that "hello" never hides a question that was not understood.
import type {
  Context,
  Draft,
  IntentModule,
  SmalltalkValue,
  TaggedQuestion,
} from '../../contract.ts';
import { questionFor } from '../../respond/words.ts';
import { wholeQuestion } from '../reply.ts';
import { remarkIn } from './remarks.ts';
import { spansOf } from '../../taggers/span.ts';
import { isUnderstood } from '../subject-words.ts';
import { certain, possible } from '../confidence.ts';
import { noQuery, prose } from '../../respond/blocks.ts';

type Act = SmalltalkValue['act'];

/** What to reply to, when a message has several: "hello, what can you do?" asks for help. */
const helpFor: readonly (readonly [act: Act, title: string, reading: string])[] = [
  [
    'capabilities',
    'You can ask about petroleum in Nigeria: figures, places, permits and rules',
    'A question about this assistant.',
  ],
  [
    'followup',
    'Please ask the whole question. Nothing is kept of the one before',
    'A message that leans on an earlier one.',
  ],
  ['farewell', 'Goodbye', 'The end of a conversation.'],
  ['thanks', 'You are welcome', 'Thanks.'],
  ['greeting', 'Hello. Ask me about petroleum in Nigeria', 'A greeting.'],
  ['courtesy', 'Ask me about petroleum in Nigeria when you are ready', 'No question yet.'],
];

const actsIn = (q: TaggedQuestion) => spansOf(q, 'smalltalk').map((span) => span.value.act);

const help: IntentModule = {
  priority: 92,
  words: ['gode', 'weldone'],

  score(q) {
    const remark = remarkIn(q);
    if (remark)
      return { score: certain, reason: 'a message that asks nothing', ...wholeQuestion(q) };
    const uses = spansOf(q, 'smalltalk');
    if (!uses.length || !isUnderstood(q, { uses })) return null;
    // "Are you a robot" has an answer in the intent for the site.
    const score = actsIn(q).includes('capabilities') ? possible : certain;
    return { score, reason: 'nothing but small talk', uses };
  },

  run(q, ctx): Draft | null {
    const acts = actsIn(q);
    const [, title, reading] = helpFor.find(([act]) => acts.includes(act)) ?? [];
    const said = remarkIn(q) ?? (title && reading ? { title, reading } : undefined);
    if (!said) return null;
    return {
      kind: 'help',
      title: said.title,
      reading: said.reading,
      query: { ...noQuery, intent: 'meta' },
      blocks: [
        prose(
          'What this assistant knows',
          'It looks up the records of this site: monthly figures on oil, gas, rigs and fuel supply, a map of facilities, the permits and fees for a petroleum business, the rules of the Petroleum Industry Act, and what the words mean. It does not search the web.',
        ),
        { type: 'list', label: 'Questions you can ask', items: examples(ctx) },
      ],
      links: [{ label: 'What this site covers', to: 'about' }],
    };
  },
};
export default help;

/** A test asks them all. */
const examples = ({ measures }: Context): { text: string }[] => [
  ...[...measures.values()]
    .filter(({ measure, latest }) => measure.display?.kpi && !measure.partOf && latest)
    .map(({ measure, latest }) => ({ text: questionFor(measure, latest) })),
  { text: 'Who regulates filling stations?' },
  { text: 'What is the difference between NUPRC and NMDPRA?' },
  { text: 'Where do your oil figures come from?' },
  { text: 'When was the data last updated?' },
];
