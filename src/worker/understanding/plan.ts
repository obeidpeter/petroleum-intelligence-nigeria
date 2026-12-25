import type { AskResponse } from '../../assistant/contract.ts';
import { predict, type Task } from './model.ts';
import { namesOwner, standsAsTaught, type Left } from './usage.ts';
import { config } from './weights.ts';

const neutral = new Set(
  'a an the this that these it we you i my us our your as to is was were are do did does has have had would could should can may please kindly how what which much many for at and between from of in on about by across per during over through with give tell show me get see know need like want find look up check nigeria nigerian national nationwide country nation whole public record records reports report reported reporting data numbers table tables statistics figure figures value values amount quantity month months year monthly really according exactly'.split(
    ' ',
  ),
);

/** The request that the model reads in a question. */
export interface Proposal {
  task: Exclude<Task, 'reject'>;
  /**
   * Whether the request explains every word that the exact path could not use. Without that it is
   * never answered. It may be offered as a question, for the visitor to ask or to leave.
   */
  stands: boolean;
}

/**
 * A request whose words could not be confirmed, as a complete question in the words of the site. The
 * exact path answers it on its own. It holds no figure and no fact of a record.
 */
export interface Offer {
  offer: string;
}

/** What a route makes of a question: a reply, a question to offer in the place of one, or nothing. */
export type Found = AskResponse | Offer | undefined;

export const isOffer = (found: Found): found is Offer => found !== undefined && 'offer' in found;

/** The reply to a request that stands, and otherwise the question that asks for it. */
export const orOffer = (plan: Proposal, question: string, reply: AskResponse | undefined): Found =>
  reply && (plan.stands ? reply : { offer: question });

// The label proposes a plan, never a value. Only allow extra vocabulary
// whitelisted by the caller for the matched quantity or record. A word that
// the exact path could not use must also be explained by the plan. Without
// word from the exact path, that is every word. A plan that leaves one
// unexplained does not stand, and the caller may only offer it as a question.
export function propose(
  text: string,
  extra = '',
  left: Left = () => ({ obstacle: 'unknown' }),
): Proposal | undefined {
  const result = predict(text);
  if (!result || result.task === 'reject' || result.probability < 0.8 || result.margin < 0.55)
    return;
  const words = new Set<string>([...config.allowed[result.task], ...extra.split(' ')]);
  if (!text.split(' ').every((w) => neutral.has(w) || words.has(w))) return;
  const stands = standsAsTaught(result.task, text, left);
  // "Total's" is a company, and nothing here is by company. That is another question, and not one
  // whose words could only not be confirmed. So no reading of it is offered either.
  if (!stands && namesOwner(text, left)) return;
  return { task: result.task, stands };
}
