// Who comes here: a journalist or a student who wants one figure and may cite it, somebody who plans
// a business and asks which permit it needs, a trader who asks on a phone what a word means or when
// a return is due, and a reader whom the search or a link has sent with a question of their own.
// They ask in their own words and do not know how the records are named. On the first screen they
// must see the field, that answers come from records and name their source, and what can be asked. On
// a phone the keyboard takes half of the screen, so the field stands right below one short
// paragraph, and the examples follow it. Once there is an answer, the question and the answer fill
// that screen, with how it was read and the first source. The working comes below them.
import { cleanQuestion, problemWith } from '../../../shared/asking.ts';
import { readAnswer } from '../../components/answer/read.ts';
import { entriesOf } from '../../lib/entries.ts';
import type { PageModule, PageRequest } from '../../lib/page.ts';
import { toTitle } from '../../lib/text.ts';
import { AskPage, type AskProps } from './ask.tsx';
import { choicesOf } from './choices.ts';
import { examplesOf } from './examples.ts';
import { fitReading, questionOf, readingIn } from './reading.ts';

function load({ site, today, form, ask }: PageRequest): AskProps {
  const choices = choicesOf(site);
  const props = { today, choices, examples: examplesOf(site, today, choices) };
  if (!form) return props;
  // The fields below an answer, or the question in words.
  const reading = readingIn(form, choices);
  const question = reading
    ? questionOf(fitReading(reading, choices), choices)
    : cleanQuestion(form.get('q') ?? '');
  const problem = problemWith(question);
  if (problem) return { ...props, asked: { question, problem } };
  const answer = readAnswer(ask(question));
  return {
    ...props,
    asked: {
      question,
      reading,
      answer,
      ...(answer ? {} : { problem: 'This site could not answer just now. Try again.' }),
    },
  };
}

export default {
  id: 'ask',
  paths: ['/ask'],
  nav: { order: 40, place: 'bar' },
  load,
  head: ({ asked }) => ({
    // The browser keeps the title in its history. The question itself does not belong there.
    title: asked?.answer
      ? 'Answer to your question'
      : asked?.problem
        ? toTitle(asked.problem.replace(/\.$/, ''), ': ask about petroleum in Nigeria')
        : 'Ask a question about petroleum in Nigeria',
    description:
      'Ask for a figure, a place, a permit, a fee, a term or a date in plain words. Answers come from the records on this site and name their source.',
  }),
  component: AskPage,
  addresses: () => ['/ask'],
  search: (site) => entriesOf(site, 'ask'),
  acceptsForm: true,
} satisfies PageModule<AskProps>;
