// What the texts of the business routes say about a rule: a penalty, a condition, a deadline, who
// must do something. The reply is the text itself with the sentences that limit it.
import { smallWords } from '../../lexicon/words.ts';
import { listOf, upperFirst } from '../../respond/words.ts';
import {
  limitIn,
  asking,
  asksForAmount,
  conceptOf,
  has,
  intentFrom,
  listOn,
  inText,
  ownAdvice,
  permitCites,
  quantitiesIn,
  quantityOf,
  replyAbout,
  scoreFor,
  sentencesIn,
  textCites,
  textOn,
  wordsLike,
  type Business,
  type Plan,
} from '../business.ts';
import { confidence } from '../confidence.ts';
import { penaltiesIn, search } from './passages.ts';

export default intentFrom(43, ['calibrate', 'penalty', 'refundable'], (business) => {
  const { open } = business;
  if (has(open, penaltyWords)) return penalties(business);
  // "What happens if I bury a tank without approval" has the penalty as its answer, when one fits.
  const consequence = has(open, 'what (happens )?if') ? penalties(business) : undefined;
  if (consequence?.isExact) return consequence;
  return (
    (!asksForAmount(business) || has(open, amountMatters) ? rulePlan(business) : undefined) ??
    unsaid(business)
  );
});

/**
 * "What security deposit does the gas logistics route need?" A requirement that no text of the route
 * speaks of. That is no proof that there is none, so the reply says where to ask.
 */
function unsaid(business: Business): Plan | undefined {
  const { question, route, words } = business;
  const limits = 'restrict\\w*|allowed|permitted|banned|forbidden';
  if (!route || !has(question, `needs?|needed|requires?d?|${limits}`)) return undefined;
  const claimed = wordsLike(question, `${limits}|${asking}`);
  const rest = [...business.rest(claimed).keys()];
  const [first = 0] = rest;
  // "What deposit does it need" names the thing. "I want to supply boots, what do I need" does not.
  const isAsked =
    has(question, limits) || /^(what|which|any|an?)$/.test(question.tokens[first - 1]?.text ?? '');
  if (!rest.length || rest.length > 3 || !isAsked) return undefined;
  const subject = rest.map((at) => question.tokens[at]?.surface).join(' ');
  return {
    score: scoreFor(business, confidence.possible, 'a rule that no text of the route has', [
      ...words,
      ...claimed,
      ...rest,
    ]),
    draft: () => ({
      ...replyAbout(
        route,
        {
          title: `${route.name}: nothing here about “${subject}”`,
          blocks: textOn(
            'What this means',
            `The texts of this route do not speak of it. That does not mean that there is no rule. Ask ${listOf([...new Set(route.permits.map(({ authority }) => authority))].slice(0, 2), 'or')} before you decide.`,
          ),
          cites: permitCites(route),
        },
        business,
      ),
      kind: 'not_covered',
    }),
  };
}

const penaltyWords = 'penalt\\w*|fine[ds]?|punish\\w*|offence|jail|prison|sanctions?';
/** Rules with an amount that no fee table has. */
const asksForFact = 'will|which|where|who|when|what time|how (far|near|close|long)|has|have';
const amountMatters = 'refund\\w*|percent|deduct\\w*|dollars? (fees? )?in naira|fund|transfer\\w*';
/** What a rule of a business route is about. Without a route, one of these has to be asked for. */
const matters = `${amountMatters}|(?:un)?licen[cs]\\w*|permits?|mistdo|train\\w*|calibrat\\w*|certificates?|accredited|convert\\w*|cylinders?|regist\\w*|nogic|jqs|ncec|m?d?ogisp|lease[ds]?|dispens\\w+|stor(?:e|age|ing)|(?:re)?fill\\w*|major|speciali[sz]ed|shareholding|foreign\\w*|service company|compliance officer`;
/** These alone say nothing about which licence is meant. */
const vague = new Set(
  'licence renew last pay no not without own establish construct operate after come next step first'
    .split(' ')
    .map(conceptOf),
);

/**
 * A penalty belongs to one act, so the act has to be in the same words. When none fits, all of the
 * penalties of the route are listed with their acts, and none stands in the title.
 */
function penalties(business: Business): (Plan & { isExact: boolean }) | undefined {
  const { question, ctx, named, route, words } = business;
  const claimed = wordsLike(
    question,
    `${penaltyWords}|(?:what )?(?:happens )?if|not|how much(?: is)?|pay|naira|amount|caught|${asking}`,
  );
  const rest = business.rest(claimed);
  const acts = wordsLike(question, '(sell|build|operat|run|import)(e|n?ing)?').map((at) =>
    conceptOf(question.tokens[at]?.text ?? ''),
  );
  const asked = [...rest.values(), ...acts];
  const routes = route ? [route] : named.map((item) => item.route);
  const all = penaltiesIn(ctx.data).filter((item) => !routes.length || routes.includes(item.route));
  const fitting = all.filter(({ concepts }) => asked.every((concept) => concepts.has(concept)));
  const isExact = asked.length > 0 && fitting.length > 0;
  const shown = isExact ? fitting : all;
  const [first, another] = shown;
  if (!first || (!isExact && !routes.length)) return undefined;
  const about = [...new Set(shown.map((item) => item.route))];
  const covered = isExact ? [...rest.keys()] : [];
  const cites = shown.flatMap((item) => item.cites);
  const title = another ? undefined : titleFrom(sentencesIn(first.text).at(-1) ?? '');
  return {
    isExact,
    score: scoreFor(
      business,
      isExact || !rest.size ? confidence.certain : confidence.possible,
      'penalties',
      [...words, ...claimed, ...covered],
      true,
    ),
    draft: () =>
      replyAbout(
        about,
        {
          ...(title ? { title } : {}),
          part: isExact ? 'penalties for this' : 'penalties, by what they are for',
          blocks: listOn(isExact ? 'Penalties' : 'Every penalty in the text of this route', [
            ...new Set(shown.map((item) => `${item.part}: ${item.text}`)),
          ]),
          cites: cites.length ? cites : about.flatMap((item) => permitCites(item)),
        },
        business,
      ),
  };
}

/** What the texts say about a rule. All of what was asked has to stand in the reply. */
function rulePlan(business: Business): Plan | undefined {
  const { question, open, ctx, named, route, words, isNamed, authorities } = business;
  const isAmount = asksForAmount(business);
  // A word such as "cylinder" names a route when nothing else does, but the answer is about it.
  const isWeak = named.length > 0 && named.every(({ weight }) => weight < 2);
  // A count of something is a figure, and none of these texts has one.
  if (
    ((!route || isWeak) && !has(question, matters)) ||
    // How long a licence lasts depends on the business, and routes/ asks which.
    (!route && has(question, 'valid') && has(question, 'licen[cs]e to')) ||
    has(
      question,
      '(first|next) steps?|number of|how many(?! (times|years|days|hours|months|litres|tonnes|kilograms))',
    )
  )
    return undefined;
  const claimed = wordsLike(
    question,
    `how (?:much|long|soon|often)(?: is)?|how(?= (?:far|near|close))|how many (?=times|years|days|hours)|why|when|still|counts?|know|enough|more than|less than|above|over|below|another|between|minimum|(?:new |another )owner|${asking}`,
  );
  const rest = business.rest(claimed);
  const quantity = quantitiesIn(question).find(({ unit }) =>
    /^(tonnes|kilograms|litres)$/.test(unit),
  );
  quantity?.tokens.forEach((at, index) =>
    index ? rest.delete(at) : rest.set(at, quantityOf(quantity.unit)),
  );
  // "How do I get an NMDPRA licence" is about no licence in particular.
  const isVague = (concept: string) =>
    vague.has(concept) || (authorities.length > 0 && concept === conceptOf('register'));
  if (!rest.size || (!named.length && [...rest.values()].every(isVague))) return undefined;
  const conceptAt = (at: number) => conceptOf(question.tokens[at]?.text ?? '');
  const names = named.flatMap(({ tokens }) => tokens.map(conceptAt));
  // "Small", "shop": free words, but of two texts that fit alike the one that has them is meant.
  const others = question.tokens.flatMap(({ index, text }) =>
    rest.has(index) || smallWords.has(text) ? [] : conceptAt(index),
  );
  const all = search(
    ctx.data,
    [...rest.values()],
    route ? [route] : named.map((item) => item.route),
    names,
    others,
  ).filter(
    ({ text, isCondition, passage: { authority } }) =>
      // "The fire service will not accept the site" is a reason not to start, and no fact that
      // "will the fire service accept my site" asks for.
      (!isCondition || !has(question, asksForFact)) &&
      (!isAmount || /[₦%]|US\$|refund|Central Bank/i.test(text)) &&
      // A permit of another regulator than the one in the question.
      (!authority || !authorities.length || authorities.some((name) => authority.includes(name))),
  );
  const [best] = all;
  if (
    !best ||
    (!route && best.share < 1) ||
    (isWeak && !names.some((name) => best.covered.has(name)))
  )
    return undefined;
  const second = all.find(
    ({ share, rank, text, passage }) =>
      share >= best.share &&
      rank > best.rank * 0.85 &&
      passage.kind !== 'cost' &&
      passage.route === best.passage.route &&
      !best.text.includes(text) &&
      !text.includes(best.best),
  );
  const shown = second ? [best, second] : [best];
  const covered = [...rest].filter(([, concept]) => best.covered.has(concept)).map(([at]) => at);
  const left = rest.size - covered.length;
  if (left > 3 || (left && (!isNamed || has(open, 'how (many|much|far|often|long|soon)|why'))))
    return undefined;
  // A quantity that the text says nothing about would be lost without a word.
  if (
    left &&
    [...rest].some(([at]) => question.tokens[at]?.number !== undefined && !covered.includes(at))
  )
    return undefined;
  const told = shown.map(({ text }) => text).join(' ');
  const compared = quantity && limitIn(quantity, told);
  return {
    score: scoreFor(
      business,
      // A text of one route is a poor answer to a question that names none.
      left
        ? confidence.weak
        : !named.length
          ? confidence.possible
          : isAmount
            ? confidence.certain
            : confidence.likely,
      'a rule in the texts of the routes',
      [...words, ...claimed, ...covered, ...(quantity?.tokens ?? [])],
      true,
    ),
    draft: () => {
      const { route: about, part } = best.passage;
      const cites = shown.flatMap(({ passage }) => passage.cites);
      const title = compared?.limit
        ? `${compared.text.replace(/\.$/, '')} (${part})`
        : left || best.isCondition
          ? undefined
          : best.sentences.flatMap((item) => titleFrom(item) ?? [])[0];
      return replyAbout(
        about,
        {
          ...(title ? { title } : {}),
          part: inText(part),
          blocks: [
            ...shown.flatMap(({ passage: { part: name }, isCondition, text }) =>
              isCondition ? textOn('Do not start if this is true', text) : textOn(name, text),
            ),
            ...textOn('The amount in your question', compared?.limit ? undefined : compared?.text),
            ...(cites.length ? [] : ownAdvice(about, told)),
          ],
          cites: cites.length ? cites : textCites(about, told),
        },
        business,
      );
    },
  };
}

/**
 * A sentence that can stand alone as the first line of an answer. A long one ends where a further
 * statement begins, and never before a condition. The whole of it follows below the title.
 */
function titleFrom(sentence: string): string | undefined {
  const all = upperFirst(
    sentence
      .replace(/^[^:.]{5,40}: (?=the |a )/, '')
      // What the sentence adds to the one before it is no part of an answer that stands alone.
      .replace(/ also\b|the same (?=\d)|\.$/g, ''),
  );
  const ends = [
    ...all.matchAll(
      /, (?!(?:unless|if|but|except|only|which|where|although|or|when|while|with|for|as|so|not)\b)/g,
    ),
  ]
    .map(({ index }) => index)
    .filter((index) => index > 40 && index <= 150);
  const text = all.length <= 150 ? all : all.slice(0, ends.at(-1) ?? 0);
  return !text ||
    /\b(this|these|them|such(?! as))\b|^(It|They|This|That|These|Its|He|But|However|Ask|Before|The (later|other|two|fees shown)|For)\b/.test(
      text,
    )
    ? undefined
    : text;
}
