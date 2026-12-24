// Payments that the law asks for and that nobody has confirmed for a business, such as the one into
// the environmental remediation fund. The page of a route shows them outside its sums. A reply about
// costs names them too, because a reader would otherwise take the sum for all there is.
import { formatMoneyRange } from '../../shared/format.ts';
import { capital, listOf } from '../respond/words.ts';
import { certain } from './confidence.ts';
import {
  asking,
  has,
  replyAbout,
  scoreFor,
  sentencesIn,
  textOn,
  wordsLike,
  type Business,
  type Plan,
  type Route,
} from './business.ts';

type Payment = NonNullable<Route['unconfirmed']>[number];

export const openPaymentsOf = ({ unconfirmed = [] }: Route): readonly Payment[] => unconfirmed;

/** "Only for: Mother station", when the payment belongs to some kinds of the business. */
const scopeOf = ({ when = [] }: Payment, { choices = [] }: Route): string => {
  const kinds = choices.flatMap(({ id, options }) =>
    options.flatMap((option) =>
      when.some((it) => it.choice === id && it.option === option.id) ? option.label : [],
    ),
  );
  return kinds.length ? ` Only for: ${listOf(kinds, 'or')}.` : '';
};

/** The amount, that it is not confirmed, and what the record says about it. */
export const sayPayment = (payment: Payment, route: Route): string =>
  `${capital(payment.name)}, ${payment.authority}: ${formatMoneyRange(payment.yearly)} a year for each licence. The law asks for it, but this site has not confirmed that this business is charged.${scopeOf(payment, route)} ${payment.note}`;

/** What the note on the costs says of it: from the sentence that names it to who is charged. */
function saidOf({ name }: Payment, { costNote }: Route): string {
  const all = sentencesIn(costNote);
  const from = all.findIndex((text) => text.includes(name));
  const to = all.findIndex((text, at) => at > from && /\bnot confirmed\b/.test(text));
  return from < 0 ? '' : all.slice(from, to < 0 ? from + 1 : to + 1).join(' ');
}

const about =
  'how much|is|are|per|a|an|each|every|years?|yearly|annual(?:ly)?|pay(?:s|ing|ments?)?|paid|contribut\\w*|levy|levies|fees?|costs?|amount|charged?|exempt\\w*|exceptions?|excluded|small|appl(?:y|ies)|due|confirmed|into|licen[cs]es?|rate';

/** "How much does a filling station pay into the remediation fund?", "is a small plant exempt?" */
export function openPaymentPlan(biz: Business): Plan | undefined {
  const { q, route, words } = biz;
  if (!route || has(q, 'when|deadline|date|penalt\\w*|fined?|punish\\w*|late')) return undefined;
  // The last two words of the name are what people say: "remediation fund".
  const payment = openPaymentsOf(route).find(({ name }) =>
    has(q, name.split(' ').slice(-2).join(' ')),
  );
  if (!payment) return undefined;
  const claimed = wordsLike(q, `${payment.name.replaceAll(' ', '|')}|${about}|${asking}`);
  if (biz.rest(claimed).size) return undefined;
  const { name, yearly, cites } = payment;
  return {
    score: scoreFor(biz, certain, 'a payment that is not confirmed', [...words, ...claimed], true),
    draft: () =>
      replyAbout(
        route,
        {
          title: `${capital(name)}: ${formatMoneyRange(yearly)} a year for each licence, not confirmed for this business`,
          part: name,
          blocks: [
            ...textOn(capital(name), sayPayment(payment, route)),
            ...textOn('Who pays', saidOf(payment, route)),
          ],
          cites,
        },
        biz,
      ),
  };
}

export const openPayments = (route: Route) =>
  textOn(
    'Asked for by law, not confirmed, not in these amounts',
    openPaymentsOf(route)
      .map((payment) => sayPayment(payment, route))
      .join(' '),
  );
