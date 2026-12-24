// What the texts of the business routes say about a rule: a penalty, a condition, a deadline, who
// must do something. The reply is the text itself with the sentences that limit it.
import { rootOf } from '../../lexicon/roots.ts';
import { smallWords } from '../../lexicon/words.ts';
import { listOf } from '../../respond/words.ts';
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
  speaksOf,
  textCites,
  textOn,
  titleFrom,
  wordsLike,
  type Business,
  type Plan,
  type Route,
  conceptsIn,
} from '../business.ts';
import { openPaymentPlan } from '../open-payments.ts';
import { certain, likely, possible, weak } from '../confidence.ts';
import { answersTo } from '../passages.ts';
import { penaltiesIn, search } from './passages.ts';
import { unique } from '../../../shared/unique.ts';

export default intentFrom(43, ['calibrate', 'penalty', 'refundable'], (biz) => {
  const { open } = biz;
  if (has(open, penaltyWords)) return penalties(biz);
  // "What happens if I bury a tank without approval" has the penalty as its answer, when one fits.
  const payment = openPaymentPlan(biz);
  if (payment) return payment;
  const consequence = has(open, 'what (happens )?if(?! .*(lose|lost|stolen|missing))')
    ? penalties(biz)
    : undefined;
  if (consequence?.isExact) return consequence;
  return (
    (!asksForAmount(biz) || has(open, amountMatters) ? rulePlan(biz) : undefined) ?? unsaid(biz)
  );
});

/**
 * "What security deposit does the gas logistics route need?" A requirement that no text of the route
 * speaks of. That is no proof that there is none, so the reply says where to ask.
 */
function unsaid(biz: Business): Plan | undefined {
  const { q, route, words } = biz;
  const limits = 'restrict\\w*|allowed|permitted|banned|forbidden';
  if (!route || !has(q, `needs?|needed|requires?d?|${limits}`)) return undefined;
  const claimed = wordsLike(q, `${limits}|${asking}`);
  const rest = [...biz.rest(claimed).keys()];
  const [first = 0] = rest;
  // "What deposit does it need" names the thing. "I want to supply boots, what do I need" does not.
  const isAsked = has(q, limits) || /^(what|which|any|an?)$/.test(q.tokens[first - 1]?.text ?? '');
  if (!rest.length || rest.length > 3 || !isAsked) return undefined;
  const subject = rest.map((at) => q.tokens[at]?.surface).join(' ');
  return {
    score: scoreFor(biz, possible, 'a rule that no text of the route has', [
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
            `The texts of this route do not speak of it. That does not mean that there is no rule. Ask ${listOf(regulatorsOf(route), 'or')} before you decide.`,
          ),
          cites: permitCites(route),
        },
        biz,
      ),
      kind: 'not_covered',
    }),
  };
}

/** Who can say more about a rule: the regulator, and not the registry of companies. */
const regulatorsOf = ({ permits }: Route) =>
  unique(permits.map(({ authority }) => authority))
    .filter((authority) => authority !== 'CAC')
    .slice(0, 2);

const penaltyWords = 'penalt\\w*|fine[ds]?|punish\\w*|offence|jail|prison|sanctions?';
/** Rules with an amount that no fee table has. */
const asksForFact = 'will|which|where|who|when|what time|how (far|near|close|long)|has|have';
const amountMatters = 'refund\\w*|percent|deduct\\w*|dollars? (fees? )?in naira|fund|transfer\\w*';
/** What a rule of a business route is about. Without a route, one of these has to be asked for. */
const matters = `${amountMatters}|(un)?licen[cs]\\w*|permits?|mistdo|train\\w*|calibrat\\w*|certificates?|accredited|convert\\w*|cylinders?|regist\\w*|nogic|jqs|ncec|m?d?ogisp|lease[ds]?|dispens\\w+|stor(e|age|ing)|(re)?fill\\w*|major|speciali[sz]ed|shareholding|foreign\\w*|service company|compliance officer`;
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
function penalties(biz: Business): (Plan & { isExact: boolean }) | undefined {
  const { q, ctx, named, route, words } = biz;
  const claimed = wordsLike(
    q,
    `${penaltyWords}|(what )?(happens )?if|not|how much( is)?|pay|naira|amount|caught|${asking}`,
  );
  const rest = biz.rest(claimed);
  const acts = wordsLike(q, '(sell|build|operat|run|import)(e|n?ing)?').map((at) =>
    conceptOf(q.tokens[at]?.text ?? ''),
  );
  const asked = [...rest.values(), ...acts];
  const routes = route ? [route] : named.map((item) => item.route);
  const all = penaltiesIn(ctx.data).filter((item) => !routes.length || routes.includes(item.route));
  const fitting = all.filter(({ concepts }) => asked.every((concept) => concepts.has(concept)));
  const isExact = asked.length > 0 && fitting.length > 0;
  const shown = isExact ? fitting : all;
  const [first, another] = shown;
  if (!first || (!isExact && !routes.length)) return undefined;
  const about = unique(shown.map((item) => item.route));
  const covered = isExact ? [...rest.keys()] : [];
  const cites = shown.flatMap((item) => item.cites);
  const title = another ? undefined : titleFrom(sentencesIn(first.text).at(-1) ?? '');
  return {
    isExact,
    score: scoreFor(
      biz,
      isExact || !rest.size ? certain : possible,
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
          blocks: listOn(
            isExact ? 'Penalties' : 'Every penalty in the text of this route',
            unique(shown.map((item) => `${item.part}: ${item.text}`)),
          ),
          cites: cites.length ? cites : about.flatMap((item) => permitCites(item)),
        },
        biz,
      ),
  };
}

/**
 * How long something lasts is said of what the title names. In "how long does a depot licence last"
 * a check at the depot is no licence.
 */
const lastsLong = (asked: readonly string[], title: string, sentence: string): boolean => {
  const concepts = conceptsIn(`${title} ${sentence} valid`);
  return (
    /\b(years?|months?|weeks?|days?|december)\b/i.test(sentence) &&
    (/\b(lasts?|valid|life)\b/.test(sentence) || asked.every((concept) => concepts.has(concept)))
  );
};

/** What the texts say about a rule. All of what was asked has to stand in the reply. */
function rulePlan(biz: Business): Plan | undefined {
  const { q, open, ctx, named, route, words, isNamed, authorities } = biz;
  const isAmount = asksForAmount(biz);
  const asksWhich = has(q, '(what|which) (permits?|licen[cs]es?|certificates?)');
  // A word such as "cylinder" names a route when nothing else does, but the answer is about it.
  const isWeak = named.length > 0 && named.every(({ weight }) => weight < 2);
  // A count of something is a figure, and none of these texts has one.
  if (
    ((!route || isWeak) && !has(q, matters)) ||
    // How long a licence lasts depends on the business, and routes/ asks which.
    (!route && has(q, 'valid') && has(q, 'licen[cs]e to')) ||
    has(
      q,
      // Nor does one say how much gas a shop sells.
      'how much (lpg|gas|cooking gas|cng|petrol|diesel|fuel) .*(sells?|sold)|(first|next) steps?|number of|how many(?! (times|years|days|hours|months|litres|tonnes|kilograms))',
    )
  )
    return undefined;
  const claimed = wordsLike(
    q,
    `how (much|long|soon|often)( is)?|how(?= (far|near|close))|how many (?=times|years|days|hours)|why|when|still|counts?|know|enough|more than|less than|above|over|below|another|between|minimum|(new |another )owner|${asking}`,
  );
  // In "what does a station need for the inspection" the inspection is no name of another business.
  const isOwn = (item: (typeof named)[number]) => !route || item.route === route;
  const strange = new Set(named.flatMap((item) => (isOwn(item) ? [] : item.tokens)));
  const rest = biz.rest(claimed, has(q, 'same|differ\\w*') ? undefined : isOwn);
  const quantity = quantitiesIn(q).find(({ unit }) => /^(tonnes|kilograms|litres)$/.test(unit));
  quantity?.tokens.forEach((at, index) =>
    index ? rest.delete(at) : rest.set(at, quantityOf(quantity.unit)),
  );
  // "How do I get an NMDPRA licence" is about no licence in particular.
  const isVague = (concept: string) =>
    vague.has(concept) || (authorities.length > 0 && concept === conceptOf('register'));
  if (!rest.size || (!named.length && [...rest.values()].every(isVague))) return undefined;
  const conceptAt = (at: number) => conceptOf(q.tokens[at]?.text ?? '');
  const names = named.flatMap(({ tokens }) => tokens.map(conceptAt));
  // "Small", "shop": free words, but of two texts that fit alike the one that has them is meant.
  const others = q.tokens.flatMap(({ index, text }) =>
    rest.has(index) || smallWords.has(text) ? [] : conceptAt(index),
  );
  const asked = [...rest.values()];
  const isLength = asked.includes(conceptOf('valid'));
  const isAnswer = answersTo(q);
  const noun = q.tokens.find(
    ({ index }, at) => rest.has(index) && /^(which|what)$/.test(q.tokens[at - 1]?.text ?? ''),
  );
  const all = search(
    ctx.data,
    asked,
    route ? [route] : named.map((item) => item.route),
    names,
    others,
    noun && new RegExp(`\\b${rootOf(noun.text)}`, 'i'),
  ).filter(
    ({ text, best, isCondition, passage: { authority, part } }) =>
      isAnswer(best) &&
      (!isLength || lastsLong(asked, `${part} ${authority}`, best)) &&
      // "The fire service will not accept the site" is a reason not to start, and no fact that
      // "will the fire service accept my site" asks for.
      (!isCondition || !has(q, asksForFact)) &&
      (!isAmount || /[₦%]|US\$|refund|Central Bank/i.test(text)) &&
      (!asksWhich || /permit|licen|certif|approv/i.test(text)) &&
      // A permit of another regulator than the one in the question.
      (!authorities.length ||
        !(authority ?? /NUPRC|NMDPRA/.test(text)) ||
        authorities.some((name) => (authority ?? text).includes(name))),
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
  // "Is it the same licence as a cylinder shop": the text says "separate from Category D shops".
  const alsoTold = named.flatMap((item) => (speaksOf(best.text, item.route) ? item.tokens : []));
  const covered = [...rest].filter(([, concept]) => best.covered.has(concept)).map(([at]) => at);
  const left = rest.size - covered.length;
  if (left > 3 || (left && (!isNamed || has(open, 'how (many|much|far|often|long|soon)|why'))))
    return undefined;
  // A quantity that the text says nothing about would be lost without a word.
  if (left && [...rest].some(([at]) => q.tokens[at]?.number !== undefined && !covered.includes(at)))
    return undefined;
  const told = shown.map(({ text }) => text).join(' ');
  const compared = quantity && limitIn(quantity, told);
  return {
    score: scoreFor(
      biz,
      // A text of one route is a poor answer to a question that names none.
      left ? weak : !named.length ? possible : isAmount ? certain : likely,
      'a rule in the texts of the routes',
      [
        ...words.filter((at) => !strange.has(at) || alsoTold.includes(at)),
        ...claimed,
        ...covered,
        ...(quantity?.tokens ?? []),
      ],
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
        biz,
      );
    },
  };
}
