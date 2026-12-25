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

function confident(text: string) {
  const result = predict(text);
  if (result && result.task !== 'reject' && result.probability >= 0.8 && result.margin >= 0.55)
    return result.task;
}

/**
 * A complete idiom with its names already bound, and a taught way to ask the same question.
 * Unlike word synonyms these may only match the entire sentence. Never turn an unmatched
 * qualifier into filler, splice two examples, or use a model label as evidence of a fact.
 */
export type Idiom = readonly [pattern: RegExp, task: Proposal['task'], wording: string];

export function idiom(text: string, forms: readonly Idiom[], left: Left): Proposal | undefined {
  if (namesOwner(text, left)) return;
  const sentence = text.replace(
    /^(?:please |kindly |could you |can you |would you |i would like )/,
    '',
  );
  for (const [pattern, task, wording] of forms) {
    const match = pattern.exec(sentence);
    if (match?.[0] !== sentence) continue;
    // Check the visitor's wording as well as the taught version. Reduce only a closed
    // construction, e.g. a daily rate for one month is not a mean of multiple months.
    const masked = sentence
      .replace(
        /^how much (working capital|operating cash|running capital|initial investment|startup (?:money|cash|capital)) (?:should|would|do) (?:i|we) (?:need|budget|reserve|allow|set aside|plan) for (?:an? )?venture(?: business)?$/,
        (_, amount: string) =>
          /^(working|running|operating)/.test(amount)
            ? 'how much working capital do i need for venture'
            : 'how much capital to set up venture',
      )
      .replace(
        /^what is (?:the )?facility (?:meant|designed|built) to (?:carry|transport|handle)$/,
        'what does facility handle',
      )
      .replace(
        /^(?:what|which) month (?:in|during|of) period (?:saw|had|recorded) (?:the )?(highest|lowest|largest|biggest|smallest) (?:amount of |volume of |figure for )?metric$/,
        'which month recorded the $1 metric in period',
      )
      .replace(
        /^where did (?:the )?(?:figure|number|value) for metric (?:finish|land|end up) (?:in|for) period$/,
        'where did the figure for metric end up in period',
      )
      .replace(
        /^how much metric (?:in|for|during) period (?:on an average day|per day|a day)$/,
        'what was the daily rate of metric in period',
      )
      .replace(
        /^for (?:an? )?venture(?: business)? what would (?:the |my )?(initial investment|startup capital|startup budget) be$/,
        'what was the $1 for venture',
      );
    if (confident(masked) !== task) return;
    // Even the normal form needs confident model agreement and a complete taught example.
    // No words of the new sentence get a free pass from the original parser.
    const plan = propose(wording);
    if (plan?.task === task && plan.stands) return plan;
  }
}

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
  const task = confident(text);
  if (!task) return;
  const words = new Set<string>([...config.allowed[task], ...extra.split(' ')]);
  if (!text.split(' ').every((w) => neutral.has(w) || words.has(w))) return;
  const stands = standsAsTaught(task, text, left);
  // "Total's" is a company, and nothing here is by company. That is another question, and not one
  // whose words could only not be confirmed. So no reading of it is offered either.
  if (!stands && namesOwner(text, left)) return;
  return { task, stands };
}
