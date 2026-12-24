// One business route: how to start, which permits in which order, how long they last, and its steps.
// What an official fee is, or a whole route costs, is said by fees/, and what the texts say about a
// rule by rules/.
import { wordsOf, tokensOf } from '../../taggers/span.ts';
import type { Draft } from '../../contract.ts';
import {
  asking,
  asksForAmount,
  conceptsIn,
  has,
  intentFrom,
  permitsFrom,
  scoreFor,
  tellingIn,
  wordsLike,
  yearly,
  type Business,
  type Permits,
  type Plan,
  type Route,
  askWhichBusiness,
} from '../business.ts';
import { certain, possible } from '../confidence.ts';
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

const knownWords =
  'haulage calibration software lubricants customers renew renewal valid validity expire equipment';
export default intentFrom(42, knownWords.split(' '), routePlan);

type Reply = () => Draft | null;

// ---------- One route ----------

const buyers = 'customers?|clients?|buyers?|orders?|contracts?|jobs?';

/**
 * What people ask about one route: the words without which it is not asked for, further words that
 * go with it, and the step with the answer. The first that fits is taken.
 */
const askedParts: readonly (readonly [asked: string, words: string, step: string])[] = [
  [
    `(first|1st) (paid )?(\\w+ )?(${buyers}|trial|pilot)`,
    'find|win|gives?|with|gas|distributor',
    'first-customer',
  ],
  ['capab\\w+|cvs?', 'show|contractor|team', 'launch'],
  [
    'demand|(the )?market|validate|enough \\w+( will)? buy',
    'check|test|know|enough|before|area|there|people|find|out|will|from|sign|lease',
    'validation',
  ],
  [
    '(check|confirm|do|verify|know|ask)( \\w+){0,8} (before|first)|before( \\w+){0,4} (rent|lease|buy|sign|land|plot)|prepare|ready',
    'rent|lease|pay|sign|plot|land|store|site|truck|launch|before',
    'launch',
  ],
  [
    `${buyers}|patroni[sz]es?|who (\\w+ ){0,3}(buys?|buying)|who (should|can|do|will) (i|we) sell`,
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
  'how many(?= (licen[cs]es|permits|approvals))|(from )?whom|asks?|licen[cs]es?|licensed|permits?|approvals?|approve[sd]?|papers?|documents?|owners?|register(ed)?|registration|requirements?|certificates?|authori[sz]ations?|legal(ly)?|law|gives?|issues?|(in )?order|follow|(comes? )?(first|after|next)|covers?|steps|before|list|main';
const renewal = `how (long|often)|valid|validity|expire[sd]?|expiry|renew(al|ed|ing)?|lasts?|runs? out|finish(es)?|${yearly}`;
const renewWords = `${renewal}|\\w+(?= years?)|ends?|paid|pay|when|again|years?|take|before|late|early|soon|how much|costs?|fees?|price|charges?|amount|official`;
/** "Who gives the licence" is a question about the body. */
const givers = 'who (is |will |go |to )?(gives?|issues?|grants?|approves?|signs?)';
const notNeeded = '(not|without) (need|have)(ed|ing)?|not (required|necessary)|unnecessary';
const startWords = 'steps?|requirements?|involved|mean|road|one|two|guide|into|process|procedure';
type Option = Plan & { left: number };

function routePlan(biz: Business): Plan | undefined {
  const { q, route, words, open, named, authorities } = biz;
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
    const rest = biz.rest(claimed);
    const left = tellingIn(rest, q).length && rest.size;
    const score = left ? possible : certain;
    return { left, score: scoreFor(biz, score, reason, [...words, ...claimed], true), draft };
  };
  const permits = route ? permitsOf(route, biz) : [];
  if (asksForAmount(biz)) {
    // The licence that comes back is the last one, to operate.
    const isFirst =
      has(q, 'establish\\w*|lte|construct\\w*|ltc') && !has(q, 'operat(e|es|ing|ion)|lto');
    const cost =
      route &&
      !isFirst &&
      has(open, `renew\\w*|${yearly}`) &&
      renewals(route, namedBy(open, permits), biz, true);
    return cost
      ? option('what a renewal costs', `${renewWords}|${permitWords}`, () => cost)
      : undefined;
  }
  // "How long to build a station" is about the work, and no text says it.
  const isRenewal =
    has(open, renewal) &&
    !has(open, 'how long( \\w+){0,4} (build|construct|finish building)|cylinders? last');
  const options = route ? aboutOne(route) : [];
  const found = options.find(({ left }) => !left) ?? namedPermit(biz, permits, isRenewal);
  if (found) return found;
  if (has(open, 'how (many|much|far|often|long|soon)|why')) return undefined;
  const [best] = options.toSorted((a, b) => a.left - b.left);
  return best && best.left <= 3 && biz.isNamed ? best : undefined;

  function aboutOne(route: Route): Option[] {
    const [asked, more, step = ''] = askedParts.find(([pattern]) => has(open, pattern)) ?? [];
    const sites = sitesIn(biz, route);
    const from = namedBy(open, permitsFrom(permits, sites?.authorities ?? authorities));
    const own = from.length ? from : permits;
    // Not every route has a permit from the body for local content. The step on permits says why.
    const content = permitsFrom(route.permits, ['NCDMB']);
    const isPermit = has(open, permitWords);
    const isGiver =
      has(open, givers) && has(open, 'approves?|licen[cs]es?|permits?|approvals?|certificates?');
    // "Can I", "must a": a question about a rule.
    const isRule = /^(can|must|may|is|are|do|does|should|will)$/.test(q.tokens[0]?.text ?? '');
    const isStart = has(
      q,
      'start\\w*|open(ing)?|begin|business|own|go about|set ?up|setting up|launch|want|how (\\w+ ){1,3}(sell|supply|distribute)',
    );
    // The name alone. "Filling stations in Ikeja" asks for places, and "the distance between two
    // filling stations" for something else.
    // And "what does FRSC do for tankers" asks about the body.
    const isRole = authorities.length > 0 && has(q, 'do|does|roles?|duty|duties');
    const isName = !isRule && !isRole && !biz.place && named.some(({ weight }) => weight > 1);
    // "A workshop that converts cars" says again what the route is called.
    const name = conceptsIn([route.name, ...route.aliases].join(' '));
    const again = () => [...biz.rest()].flatMap(([at, concept]) => (name.has(concept) ? [at] : []));
    return [
      ...(asked
        ? [
            option('a part of a route', `${asked}|${more}`, () =>
              step === 'categories'
                ? categories(route, biz)
                : step === 'local content' && content.length
                  ? permitsReply(route, content, biz)
                  : stepsReply(route, [step === 'local content' ? 'permits' : step], biz),
            ),
          ]
        : []),
      ...(isRenewal
        ? [
            option('how long permits last', `${renewWords}|${permitWords}`, () =>
              renewals(route, own, biz),
            ),
          ]
        : isGiver || isPermit
          ? [
              option(
                'the permits of a route',
                `licen[cs]e to (establish|construct|operate)|${permitWords}|${notNeeded}`,
                () =>
                  !isRule && has(q, notNeeded)
                    ? conditionalPermits(route, permits, biz)
                    : isGiver
                      ? giver(route, permits, biz)
                      : permitsReply(route, own, biz),
                sites?.tokens,
              ),
            ]
          : []),
      ...(isStart || isName
        ? [option('how to start', startWords, () => describe(route, biz), again())].filter(
            // "Can a foreigner own a filling station" is not answered by how to start one.
            ({ left }) => !left || (isStart && !isRule),
          )
        : []),
    ];
  }
}

/** "Licence to operate", "certificate of registration". */
const permitNames = ({ tokens }: Pick<Business['open'], 'tokens'>): string[] =>
  wordsOf({ tokens }).match(/\w+ (of|to) \w{5,}/g) ?? [];

/** The permits that the question names by a part of their titles, "the licence to operate", or all. */
function namedBy({ tokens }: Business['open'], permits: Permits): Permits {
  const text = wordsOf({ tokens });
  const names = permitNames({ tokens });
  // "What comes after the licence to establish" asks for the order.
  const isOrder = /\b(before|after|next|first|order)\b/.test(text);
  const own = permits.filter(
    ({ title }) => !isOrder && names.some((name) => title.toLowerCase().includes(name)),
  );
  return own.length ? own : permits;
}

/** Whose permit is needed follows from where the work is done. */
const siteWords = {
  NUPRC: 'flow stations?|oil ?fields?|fields?|platforms?|rigs?|wells?|offshore|upstream',
  NMDPRA:
    '(?<!flow )(depots?|(filling |petrol |fuel )?stations?|refiner(y|ies)|gas plants?|terminals?|downstream|midstream)',
};

function sitesIn({ q }: Business, { permits }: Route) {
  const sites = Object.entries(siteWords).map(([name, pattern]) => ({
    name,
    tokens: wordsLike(q, pattern),
    isOwn: permits.some(({ authority }) => authority.includes(name)),
  }));
  const asked = sites.filter(({ tokens }) => tokens.length);
  return asked.length && sites.every(({ isOwn }) => isOwn)
    ? {
        authorities: asked.map(({ name }) => name),
        tokens: [
          ...tokensOf(asked),
          ...wordsLike(q, 'and|both|one|two|same|separate|another|tanks?|work|also'),
        ],
      }
    : undefined;
}

/** "Licence to construct", "how long does a licence to operate last": several businesses have one. */
function whichBusiness(
  biz: Business,
  claimed: readonly number[],
  isRenewal: boolean,
): Plan | undefined {
  const { q, ctx } = biz;
  const names = permitNames(q);
  const routes = ctx.data.routes.filter(({ permits }) =>
    permits.some(
      ({ title, validity }) =>
        (validity || !isRenewal) && names.some((name) => title.toLowerCase().includes(name)),
    ),
  );
  const own = wordsLike(q, names.join('|'));
  return routes.length > 1 && !biz.rest([...claimed, ...own]).size
    ? askWhichBusiness(
        biz,
        routes,
        [...claimed, ...own],
        isRenewal ? 'How long it lasts' : 'The answer',
      )
    : undefined;
}

/** "Do I need an environmental assessment", "how long does the SON registration last". */
function namedPermit(biz: Business, own: Permits, isRenewal: boolean): Plan | undefined {
  const { q, ctx, route, words, authorities } = biz;
  const claimed = wordsLike(
    q,
    `${asking}|${permitWords}|${isRenewal ? renewWords : 'only|without|sell|both|together'}`,
  );
  // "Certificate" and "registration" belong to the name of a permit as well.
  const rest = biz.rest(claimed);
  const concepts = [...rest.values()];
  if (!route) {
    const several = whichBusiness(biz, claimed, isRenewal);
    if (several) return several;
  }
  const isOwnBody = authorities.some((name) => !/^(NMDPRA|NUPRC)$/.test(name));
  const isAsked =
    (isOwnBody || concepts.length > 0) &&
    (isRenewal || has(q, `${permitWords}|need|needed|required|both|why`));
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
          biz,
          certain,
          'a permit by its name',
          [...words, ...claimed, ...rest.keys()],
          true,
        ),
        draft: () => (isRenewal ? renewals : permitsReply)(candidate, permits, biz),
      };
  }
  return undefined;
}
