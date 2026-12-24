// Who comes here: a journalist or a student who wants one figure and may cite it, somebody who plans
// a business and asks which permit it needs, a trader who asks on a phone what a word means or when
// a return is due, and a reader whom the search or a link has sent with a question of their own.
// They ask in their own words and do not know how the records are named. On the first screen they
// must see the field, that answers come from records and name their source, and what can be asked. On
// a phone the keyboard takes half of the screen, so the field stands right below one short
// paragraph, and the examples follow it. Once there is an answer, the question and the answer fill
// that screen: how it was read, the working and the sources come below them.
import { longestQuestion, tooLongQuestion } from '../../../shared/asking.ts';
import { hasFigure, shownMeasures } from '../../../shared/shown.ts';
import { nameInText } from '../../../shared/words.ts';
import { readAnswer } from '../../components/answer/read.ts';
import { entriesOf } from '../../lib/entries.ts';
import type { PageModule, PageRequest } from '../../lib/page.ts';
import type { Site } from '../../lib/site.ts';
import { toTitle } from '../../lib/text.ts';
import { AskPage, type AskProps } from './ask.tsx';
import { examplesOf } from './examples.ts';
import { questionOf, readingIn, type Choice } from './reading.ts';

/** Every measure that has a figure, group by group. */
export const choicesOf = (site: Site): Choice[] =>
  [...shownMeasures(site).values()].flatMap((measure) => {
    const { id, name, group, months } = measure;
    const figures = months.filter(hasFigure);
    const [first] = figures;
    const last = figures.at(-1);
    if (!first || !last) return [];
    return [{ id, name, inText: nameInText(measure), group, from: first.period, to: last.period }];
  });

function load({ site, today, form, ask }: PageRequest): AskProps {
  const choices = choicesOf(site);
  const props = { today, choices, examples: examplesOf(site, today, choices) };
  if (!form) return props;
  // The fields below an answer, or the question in words.
  const reading = readingIn(form, choices);
  const question = reading ? questionOf(reading, choices) : (form.get('q') ?? '').trim();
  const problem = !question
    ? 'Type a question first.'
    : question.length > longestQuestion
      ? tooLongQuestion
      : undefined;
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
    title: asked?.answer
      ? toTitle(asked.question, ': answer')
      : 'Ask a question about petroleum in Nigeria',
    description:
      'Ask for a figure, a place, a permit, a fee, a term or a date in plain words. Answers come from the records on this site and name their source.',
  }),
  component: AskPage,
  addresses: () => ['/ask'],
  search: (site) => entriesOf(site, 'ask'),
  acceptsForm: true,
} satisfies PageModule<AskProps>;
