// One business route: how to start, which permits in which order, how long they last, and its steps.
// What an official fee is, or a whole route costs, is said by fees/, and what the texts say about a
// rule by rules/.
import { wordsOf } from '../../taggers/span.ts';
import type { Draft } from '../../contract.ts';
import {
  asking,
  asksForAmount,
  conceptsIn,
  has,
  intentFrom,
  permitsFrom,
  scoreFor,
  wordsLike,
  yearly,
  type Business,
  type Permits,
  type Plan,
  type Route,
  askWhichBusiness,
} from '../business.ts';
import { confidence } from '../confidence.ts';
import {
  categories,
  conditionalPermits,
  describe,
  giver,
  permitsOf,
  permitsReply,
  renewals,
  stepsReply,
} from './parts.ts';

const vocabulary =
  'haulage calibration software lubricants customers renew renewal valid validity expire equipment';
export default intentFrom(42, vocabulary.split(' '), routePlan);

type Reply = () => Draft | null;

// ---------- One route ----------

const buyers = 'customers?|clients?|buyers?|orders?|contracts?|jobs?';

/**
 * What people ask about one route: the words without which it is not asked for, further words that
 * go with it, and the step with the answer. The first that fits is taken.
 */
const askedParts: readonly (readonly [asked: string, words: string, step: string])[] = [
  [`(?:first|1st) (?:\\w+ )?(?:${buyers})`, 'find|win', 'first-customer'],
  ['demand|(the )?market|validate', 'check|test|know|enough|before|area|there', 'validation'],
  [
    '(check|confirm|do|verify|know|ask)( \\w+){0,8} (before|first)|before( \\w+){0,4} (rent|lease|buy|sign|land|plot)|prepare|ready',
    'rent|lease|pay|sign|plot|land|store|site|truck|launch|before',
    'launch',
  ],
  [
    `${buyers}|patroni[sz]es?|who (?:\\w+ ){0,3}(?:buys?|buying)|who (?:should|can|do|will) (?:i|we) sell`,
    'sell|main|likely',
    'customers',
  ],
  [
    'risk(s|y)?|(go|goes) wrong|reasons? not|not start|dangers?',
    'not|when|reasons?|problems?|main|biggest',
    'risks',
  ],
  [
    'safe|safely|safety',
    'keep|store|rules?|things|arrange|sure|before|requirements?|follow|measures',
    'safety',
  ],
  ['equipment|tools?|machine(s|ry)?|partners?', 'work|kind|type|sort', 'equipment'],
  ['map', 'use', 'intelligence'],
  [
    'major|speciali[sz]ed|(which|what) category',
    'or|category|counts?|class|falls?|under|in',
    'categories',
  ],
  ['(local|nigerian) content', 'requirements?|rules?', 'local content'],
];

const permitWords =
  'how many(?= (licen[cs]es|permits|approvals))|licen[cs]es?|licensed|permits?|approvals?|approve[sd]?|papers|documents?|register(ed)?|registration|requirements?|certificates?|authori[sz]ations?|legal(ly)?|law|gives?|issues?|(in )?order|follow|(comes? )?(first|after|next)|covers?|steps|before|list|main';
const renewal = `how (?:long|often)|valid|validity|expire[sd]?|expiry|renew(?:al|ed|ing)?|lasts?|runs? out|finish(?:es)?|${yearly}`;
const renewWords = `${renewal}|\\w+(?= years?)|ends?|paid|pay|when|again|years?|take|before|late|early|soon|how much|costs?|fees?|price|charges?|amount|official`;
/** "Who gives the licence" is a question about the body. */
const givers = 'who (is |will |go |to )?(gives?|issues?|grants?|approves?|signs?)';
const notNeeded = '(not|without) (need|have)(ed|ing)?|not (required|necessary)|unnecessary';
const startWords = 'steps?|requirements?|involved|mean|road|one|two|guide|into|process|procedure';
type Option = Plan & { left: number };

function routePlan(business: Business): Plan | undefined {
  const { question, route, words, open, named, authorities } = business;
  // A penalty is told by rules/, and an amount by fees/, but for that of a renewal.
  if (has(open, 'penalt\\w*|fine[ds]?|punish\\w*|offence|jail|prison|sanctions?|number of'))
    return undefined;
  const option = (
    reason: string,
    claims: string,
    draft: Reply,
    more: readonly number[] = [],
  ): Option => {
    const claimed = [...wordsLike(open, `${claims}|${asking}`), ...more];
    const left = business.rest(claimed).size;
    const score = left ? confidence.possible : confidence.certain;
    return { left, score: scoreFor(business, score, reason, [...words, ...claimed], true), draft };
  };
  const permits = route ? permitsOf(route, business) : [];
  if (asksForAmount(business)) {
    const cost =
      route &&
      has(open, `renew\\w*|${yearly}`) &&
      renewals(route, namedBy(open, permits), business, true);
    return cost
      ? option('what a renewal costs', `${renewWords}|${permitWords}`, () => cost)
      : undefined;
  }
  // "How long to build a station" is about the work, and no text says it.
  const isRenewal =
    has(open, renewal) && !has(open, 'how long( \\w+){0,4} (build|construct|finish building)');
  const options = route ? aboutOne(route) : [];
  const found = options.find(({ left }) => !left) ?? namedPermit(business, permits, isRenewal);
  if (found) return found;
  if (has(open, 'how (many|much|far|often|long|soon)|why')) return undefined;
  const [best] = options.toSorted((a, b) => a.left - b.left);
  return best && best.left <= 3 && business.isNamed ? best : undefined;

  function aboutOne(route: Route): Option[] {
    const [asked, more, step = ''] = askedParts.find(([pattern]) => has(open, pattern)) ?? [];
    const sites = sitesIn(business, route);
    const from = namedBy(open, permitsFrom(permits, sites?.authorities ?? authorities));
    const own = from.length ? from : permits;
    const isPermit = has(open, permitWords);
    const isGiver =
      has(open, givers) && has(open, 'approves?|licen[cs]es?|permits?|approvals?|certificates?');
    // "Can I", "must a": a question about a rule.
    const isRule = /^(can|must|may|is|are|do|does|should|will)$/.test(
      question.tokens[0]?.text ?? '',
    );
    const isStart = has(
      question,
      'start\\w*|open(ing)?|begin|business|own|go about|set ?up|setting up|launch|want|how (\\w+ ){1,3}(sell|supply|distribute)',
    );
    // The name alone. "Filling stations in Ikeja" asks for places, and "the distance between two
    // filling stations" for something else.
    // And "what does FRSC do for tankers" asks about the body.
    const isRole = authorities.length > 0 && has(question, 'do|does|roles?|duty|duties');
    const isName = !isRule && !isRole && !business.place && named.some(({ weight }) => weight > 1);
    // "A workshop that converts cars" says again what the route is called.
    const name = conceptsIn([route.name, ...route.aliases].join(' '));
    const again = () =>
      [...business.rest()].flatMap(([at, concept]) => (name.has(concept) ? [at] : []));
    return [
      ...(asked
        ? [
            option('a part of a route', `${asked}|${more}`, () =>
              step === 'categories'
                ? categories(route, business)
                : step === 'local content'
                  ? permitsReply(route, permitsFrom(route.permits, ['NCDMB']), business)
                  : stepsReply(route, [step], business),
            ),
          ]
        : []),
      ...(isRenewal
        ? [
            option('how long permits last', `${renewWords}|${permitWords}`, () =>
              renewals(route, own, business),
            ),
          ]
        : isGiver || isPermit
          ? [
              option(
                'the permits of a route',
                `${permitWords}|${notNeeded}`,
                () =>
                  !isRule && has(question, notNeeded)
                    ? conditionalPermits(route, permits, business)
                    : isGiver
                      ? giver(route, permits, business)
                      : permitsReply(route, own, business),
                sites?.tokens,
              ),
            ]
          : []),
      ...(isStart || isName
        ? [option('how to start', startWords, () => describe(route, business), again())].filter(
            ({ left }) => isStart || !left,
          )
        : []),
    ];
  }
}

/** "Licence to operate", "certificate of registration". */
const permitName = ({ tokens }: Pick<Business['open'], 'tokens'>): string | undefined =>
  /\w+ (?:of|to) \w{5,}/.exec(wordsOf({ tokens }))?.[0];

/** The permits that the question names by a part of their titles, "the licence to operate", or all. */
function namedBy({ tokens }: Business['open'], permits: Permits): Permits {
  const text = wordsOf({ tokens });
  const name = permitName({ tokens });
  // "What comes after the licence to establish" asks for the order.
  const isOrder = /\b(before|after|next)\b/.test(text);
  const own = permits.filter(({ title }) => name && !isOrder && title.toLowerCase().includes(name));
  return own.length ? own : permits;
}

/** Whose permit is needed follows from where the work is done. */
const siteWords = {
  NUPRC: 'flow stations?|oil ?fields?|fields?|platforms?|rigs?|wells?|offshore|upstream',
  NMDPRA:
    '(?<!flow )(depots?|(filling |petrol |fuel )?stations?|refiner(y|ies)|gas plants?|terminals?|downstream|midstream)',
};

function sitesIn({ question }: Business, { permits }: Route) {
  const sites = Object.entries(siteWords).map(([name, pattern]) => ({
    name,
    tokens: wordsLike(question, pattern),
    isOwn: permits.some(({ authority }) => authority.includes(name)),
  }));
  const asked = sites.filter(({ tokens }) => tokens.length);
  return asked.length && sites.every(({ isOwn }) => isOwn)
    ? {
        authorities: asked.map(({ name }) => name),
        tokens: [
          ...asked.flatMap(({ tokens }) => tokens),
          ...wordsLike(question, 'and|both|one|two|same|separate|another|tanks?|work|also'),
        ],
      }
    : undefined;
}

/** "How long does a licence to operate last": several businesses have one, each with its own rule. */
function whichBusiness(business: Business, claimed: readonly number[]): Plan | undefined {
  const { question, ctx } = business;
  const name = permitName(question);
  const routes = ctx.data.routes.filter(({ permits }) =>
    permits.some(({ title, validity }) => name && validity && title.toLowerCase().includes(name)),
  );
  const own = wordsLike(question, name ?? '');
  return routes.length > 1 && !business.rest([...claimed, ...own]).size
    ? askWhichBusiness(business, routes, [...claimed, ...own], 'How long it lasts')
    : undefined;
}

/** "Do I need an environmental assessment", "how long does the SON registration last". */
function namedPermit(business: Business, own: Permits, isRenewal: boolean): Plan | undefined {
  const { question, ctx, route, words, authorities } = business;
  const claimed = wordsLike(
    question,
    `${asking}|${permitWords}|${isRenewal ? renewWords : 'only|without|sell|both|together'}`,
  );
  // "Certificate" and "registration" belong to the name of a permit as well.
  const rest = business.rest(claimed);
  const concepts = [...rest.values()];
  if (isRenewal && !route) {
    const several = whichBusiness(business, claimed);
    if (several) return several;
  }
  const isOwnBody = authorities.some((name) => !/^(NMDPRA|NUPRC)$/.test(name));
  const isAsked =
    (isOwnBody || concepts.length > 0) &&
    (isRenewal || has(question, `${permitWords}|need|needed|required|both|why`));
  if (!isAsked) return undefined;
  for (const candidate of route ? [route] : ctx.data.routes) {
    const titled = permitsFrom(route ? own : candidate.permits, authorities)
      .filter(({ validity }) => !isRenewal || validity)
      // "Safe-to-Load check at the depot" is no licence for a depot.
      .map((permit) => ({ permit, title: conceptsIn(permit.title.replace(/ at the .*/, '')) }));
    const all = titled.filter(({ title }) => concepts.every((concept) => title.has(concept)));
    // "Both OGISP and MDOGISP" names two of them.
    const each = titled.filter(({ title }) => concepts.some((concept) => title.has(concept)));
    const isCovered = concepts.every((concept) => each.some(({ title }) => title.has(concept)));
    const permits = (all.length ? all : isCovered ? each : []).map(({ permit }) => permit);
    if (permits.length && permits.length <= 3)
      return {
        score: scoreFor(
          business,
          confidence.certain,
          'a permit by its name',
          [...words, ...claimed, ...rest.keys()],
          true,
        ),
        draft: () => (isRenewal ? renewals : permitsReply)(candidate, permits, business),
      };
  }
  return undefined;
}
