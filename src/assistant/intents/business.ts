// What questions about business routes, permits and fees have in common: which route they mean, the
// words that say nothing more, and which source stands behind a sentence. The intents in choosing/,
// rules/, routes/ and fees/ all read a question here, so that they agree on what it is about.
import { byId } from '../../shared/by-id.ts';
import { oncePer } from '../../shared/once.ts';
import type { Entity } from '../../shared/types.ts';
import { account } from '../account/index.ts';
import type {
  Context,
  Draft,
  IntentModule,
  Operation,
  Score,
  Span,
  TaggedQuestion,
} from '../contract.ts';
import { mayMatch } from '../lexicon/anchors.ts';
import { classOf } from '../lexicon/common-words.ts';
import { rootOf } from '../lexicon/roots.ts';
import { smallWords } from '../lexicon/words.ts';
import { lowerFirst, recordHeadline, capital } from '../respond/words.ts';
import { likely } from './confidence.ts';
import { spansOf, namesOfKind, indexesOf, tokensOf } from '../taggers/span.ts';
import { unique } from '../../shared/unique.ts';
import { readAmount } from '../taggers/units/read.ts';
import { noQuery, prose } from '../respond/blocks.ts';

export type Route = Entity.Route;
export type Permit = Route['permits'][number];
export type Permits = readonly Permit[];
type Cite = NonNullable<Draft['cites']>[number];

// ---------- Patterns over several words ----------

/** The words joined by single spaces, and where each one starts. */
const joined = oncePer((tokens: TaggedQuestion['tokens']) => {
  let text = ' ';
  const starts = tokens.map((token) => {
    const start = text.length;
    text += `${token.text} `;
    return start;
  });
  return { text, starts };
});

/** The indexes of the words that a pattern matches. The words are joined by single spaces. */
export function wordsLike({ tokens }: Pick<TaggedQuestion, 'tokens'>, pattern: string): number[] {
  const { text, starts } = joined(tokens);
  const expression = compiled(pattern);
  if (!mayMatch(expression, text)) return [];
  return [...text.matchAll(expression)].flatMap((match) =>
    indexesOf(
      tokens.filter((_, index) => {
        const start = starts[index] as number;
        return start >= match.index && start < match.index + match[0].length;
      }),
    ),
  );
}

const patterns = new Map<string, RegExp>();
function compiled(pattern: string): RegExp {
  let found = patterns.get(pattern);
  if (!found) patterns.set(pattern, (found = new RegExp(`(?<= )(?:${pattern})(?= )`, 'g')));
  return found;
}

export interface Quantity {
  value: number;
  unit: string;
  tokens: readonly number[];
  /** "More than 500 kg" */
  isMore: boolean;
}

/** The numbers of a question with their units: "800 kg", "5 million naira", "10". */
export const quantitiesIn = (q: TaggedQuestion): Quantity[] =>
  q.tokens.flatMap(({ index }) => {
    const amount = readAmount(q, index);
    if (!amount) return [];
    const [word = '', ...others] = (amount.unit ?? '').split(' ');
    const scale = { thousand: 1e3, million: 1e6, billion: 1e9 }[word];
    return {
      value: amount.value * (scale ?? 1),
      unit: scale ? others.join(' ') : (amount.unit ?? ''),
      tokens: q.tokens.slice(index, amount.end).map((token) => token.index),
      isMore: /than|above|over/.test(q.tokens[index - 1]?.text ?? ''),
    };
  });

export function has({ tokens }: Pick<TaggedQuestion, 'tokens'>, pattern: string): boolean {
  const { text } = joined(tokens);
  const expression = compiled(pattern);
  return mayMatch(expression, text) && text.search(expression) >= 0;
}

// ---------- Words with the same meaning ----------

/** What is left of a word without its ending: "construct" of "constructing" and "construction". */
const stemIn = (word: string): string =>
  rootOf(word)
    .replace(/(?<=.{5})(?<!product)(?:ations?|ions?|ers?|al|able|ment)$|(?<=.{3})(?:ing|ed|e)$/, '')
    .replace(/(.)\1$/, '$1');

/**
 * Words of a question and of the texts in data/routes/ that mean the same there. One form of each
 * word is enough, unless its stem changes.
 */
const meanings = [
  'penalty fine punishment sanction offence jail prison',
  'licence permit approval approve authorise licensed unlicensed permission certificate paper document',
  'last valid validity expire expiry end life',
  'renew yearly annual annually',
  'lease rent hire borrow',
  'bury burial',
  'divert diversion',
  'land plot landowner',
  'pay paid',
  'near close distance far',
  'staff worker employee attendant',
  'train course',
  'register registration incorporation incorporate',
  'dispense measure short',
  'gas lpg cooking',
  'cylinder bottle',
  'leak release spill',
  'accident incident injury',
  'fire extinguisher',
  'third 3rd',
  'tanker truck lorry vehicle car',
  'establish set open',
  'construct build install',
  'operate operation run sell sales sale',
  'workshop centre',
  'keep hold store',
  'convert conversion',
  'own owner',
  'pump nozzle dispenser',
  'foreign foreigner shareholding expatriate',
  'fund deduct levy',
  'ndt destructive',
  'calibrate calibration',
  'import importer',
  'fee charge',
  'drive driver',
  'buy purchase',
  'decide decision',
  'specialised specialized',
  'inspect audit',
  'distribute distributor',
  'environment environmental remediation',
  'dollar usd',
  'kilogram kg',
  'accept allow use',
  'grant refuse reject guarantee',
  'fuel petrol diesel',
  'late after penalise',
  'transfer transferable move',
  'refill fill',
  'report notify',
  'separate same different',
  'version prototype',
].map((line) => line.split(' ').map(stemIn));
const byStem = new Map(meanings.flatMap((stems) => stems.map((stem) => [stem, stems[0] ?? stem])));

/** What a word has in common with the others of its meaning: "fined" and "penalties". */
export function conceptOf(word: string): string {
  let concept = byWord.get(word);
  if (concept === undefined) {
    const stem = stemIn(word);
    concept = byStem.get(stem) ?? stem;
    // Enough for the words of all texts. Those of visitors must not fill the memory.
    if (byWord.size < 5_000) byWord.set(word, concept);
  }
  return concept;
}
const byWord = new Map<string, string>();

/** What a quantity in this unit is about. */
export const quantityOf = (unit: string): string => `in ${unit}`;

/** The texts say "product" for fuel, but not where they are about lubricants. */
export const conceptsIn = (text: string, isFuel = !/lubricant/i.test(text)): Set<string> => {
  const plain = text
    .toLowerCase()
    .replace(/(\d),(?=\d{3})/g, '$1')
    // "2% of revenue" is no answer to "2 years".
    .replace(/(\d)%/g, '$1percent')
    // A registration of staff, and no insurance of the business.
    .replace('social insurance trust fund', 'nsitf');
  // "Less than" in a text is no answer to "cheaper than".
  const words = (plain.match(/[\p{L}\d]+/gu) ?? []).filter((word) => word !== 'than');
  const concepts = new Set(words.map(conceptOf));
  // A text with a limit in litres can answer a question about 60,000 litres.
  for (const [, unit] of plain.matchAll(/\d (kilograms|tonnes|litres)\b/g))
    concepts.add(quantityOf(unit ?? ''));
  if (/largest tankers|tank size limit/.test(plain)) concepts.add(quantityOf('litres'));
  if (isFuel && /\bproducts?\b(?! regist)/.test(plain)) concepts.add(conceptOf('fuel'));
  return concepts;
};

// ---------- Which route ----------

/**
 * What people call the routes, next to the names in the data. The number says how sure the words
 * are: 4 for the work that somebody offers, which counts more than the place where it is done, 2
 * for a clear name and 1 for a word that only fits when nothing else is named.
 */
const everyday: readonly (readonly [route: string, weight: 4 | 2 | 1, words: string])[] = (
  [
    [
      'gas-logistics-software',
      4,
      '((\\w+ )?delivery |dispatch |logistics |my )?(software|apps?)( (business|company))?( (for|(that|to) \\w+) (cooking gas|gas|lpg)( (deliver\\w+|logistics|distribut\\w+|dealers?|sellers?|companies))?)?',
    ],
    [
      'oilfield-equipment-maintenance',
      4,
      'maintenance (business|company|firm|route|workshop|team)|(repair|maintain|maintenance|fix)(s|ing)?( \\w+){0,3} (pumps?|equipment|machines)|servic(e|ing) (pumps?|valves?|machines)|(pumps?|equipment|oilfield|upstream)( equipment)? (repairs?|maintenance)',
    ],
    [
      'inspection-and-calibration',
      4,
      'to (pressure test|calibrate|inspect|test)|calibrating|calibration (of|for|work|services?|business|company)|ndt|non destructive testing|master meter',
    ],
    ['inspection-and-calibration', 1, 'calibration|pressure test|inspection'],
    [
      'petroleum-haulage',
      2,
      '(petrol |fuel |diesel )?(tankers?|haul(age|ier)|truck(s|ing)?)|(carry|haul|move?|transport)(ing)? (petrol|fuel|diesel)|class g',
    ],
    [
      'cng-refuelling',
      2,
      '((cng|gas) )?mother stations?|cng( \\w+)? stations?|(cng )?conversion (kits?|workshops?|centres?|shops?)|convert\\w*( \\w+)? (cars?|vehicles?|buses|taxis)( to cng)?',
    ],
    ['cng-refuelling', 1, 'cng'],
    [
      'lpg-refilling-plant',
      2,
      '((lpg|cooking|gas) )*(re)?fill(ing)? plants?|(lpg|cooking gas)( gas)? plants?',
    ],
    ['lpg-refilling-plant', 1, '(gas|tonnes?) plants?|plants? (?=of \\d)'],
    [
      'filling-station',
      2,
      '(petrol|fuel|filling|diesel) (stations?|outlets?)|under dispens\\w+|sell(ing)? (petrol|fuel|diesel)',
    ],
    ['filling-station', 1, '(?<!flow )stations?|(petrol|diesel) tanks?'],
    ['lubricants-distribution', 2, 'lub(e|ricants?)( oil)?|engine oils?|(class )?e [dr] ?[1-4]'],
    // Beside "lube" the plant is what is asked about, and no name.
    [
      'lubricants-distribution',
      1,
      '(?<! lub.*)(contract )?blending (plants?|approval|licen[cs]e)(?!.* lub)',
    ],
    [
      'lpg-distribution',
      2,
      '(lpg|cooking gas|(?<! and | or )gas) (shops?|outlets?|sellers?|retailers?|business|distribut\\w+)|sell(ing)? gas(?! (abroad|to|without|for (cars|export)))|cat(egory)? d',
    ],
    ['lpg-distribution', 1, 'lpg|cooking gas|(gas )?cylinders?'],
    [
      'upstream-service-company',
      2,
      '(oil |gas )?servic(e|ing) compan(y|ies)|(contractor|vendor|supplier)s?( to| for)? oil compan(y|ies)|suppl(y|ying)(?= (\\w+ ){0,6}<company> )|suppl(y|ying)( \\w+){0,2} (an? )?(oil compan(y|ies)|refiner(y|ies))|work for (\\w+ ){0,3}oil compan(y|ies)|contractors?',
    ],
  ] as const
).toSorted((a, b) => b[1] - a[1]);

/** Whether a text speaks of the business of a route: "separate from Category D shops". */
export const speaksOf = (text: string, { id }: Route): boolean =>
  everyday.some(([own, , words]) => own === id && new RegExp(`\\b(?:${words})\\b`, 'i').test(text));

/** Permits that several routes have. Without a route in the question they speak for these firms. */
const servicePermit =
  'ogisp|mdogisp|service permits?|(general|major|speciali[sz]ed) (category )?permits?|nogic( jqs)?|jqs|ncec|equipment certificate';

export interface NamedRoute {
  route: Route;
  /** From 1 to 4, see above. */
  weight: number;
  tokens: number[];
}

/** The routes that a question names, in its order. */
function routesIn(q: TaggedQuestion, { data }: Context): NamedRoute[] {
  const named: { id: string; weight: number; tokens: number[] }[] = namesOfKind(q, 'route').flatMap(
    ({ value, tokens }) => value.ids.map((id) => ({ id, weight: 3, tokens: [...tokens] })),
  );
  // A company in the question is what a supplier is recognised by.
  const companies = new Set(tokensOf(namesOfKind(q, 'body')));
  const marked = {
    tokens: q.tokens.map((token) =>
      companies.has(token.index) && !regulators.test(token.text)
        ? { ...token, text: '<company>' }
        : token,
    ),
  };
  for (const [id, weight, words] of everyday) {
    // "LPG" in "LPG plant" is no second route.
    const tokens = wordsLike(marked, words).filter(
      (at) => !named.some((item) => item.weight > weight && item.tokens.includes(at)),
    );
    if (!tokens.length) continue;
    const known = byId(named, id);
    if (known) {
      known.tokens.push(...tokens);
      known.weight = Math.max(known.weight, weight);
    } else named.push({ id, weight, tokens });
  }
  return named
    .flatMap(({ id, ...rest }) => {
      const route = byId(data.routes, id);
      return route ? { route, ...rest } : [];
    })
    .sort((a, b) => Math.min(...a.tokens) - Math.min(...b.tokens));
}
/** Bodies that the texts speak of: the regulators, and the Act, which the site keeps as one. */
const ownBodies = /^(petroleum-industry-act|nmdpra|nuprc|ncdmb|cac|ndpc|son|frsc|naddc)$/;
const regulators = /^(nmdpra|nuprc|ncdmb|cac|ndpc|son|frsc|naddc|dpr|commission|authority)$/;

// ---------- Words that say nothing more ----------

/**
 * What a reply about a route, a permit or a fee may leave out: who asks, that something is wanted,
 * that a business is started, and the trade itself. "Me and my brother want to open a small shop".
 */
export const plainWords = [
  'e(?= (fit|go|is|be|get|take) )|(some|any|every)(body|one)|persons?|people|brother|sister|friends?|guys?|mechanic|engineer|partner|small|new|own',
  'want(s|ing)?|wan|wish|like|plan(ning)?|hope|intend|interested|need(s|ed)?|requires?|required|gets?|got|getting|obtain|secure|will|go|going|fit|takes?|make|put|if|when|before|by|existing|already|don|(in|around|for) (my|our|this|the) (area|town|village|city|street)|(on|for) (the )?road|(in|for|on) (my|a|the) (cars?|vehicles?|bus|buses|taxis?|keke)',
  'start(s|ed|ing)?|begin(s|ning)?|open(s|ing)?|set(ting)?|setup|up|run(ning)?|launch|becom(e|ing)|enter(ing)?|establish|build(ing)?|create|owning|operat(e|ing)|buy|sell(ing)?|retail(ing)?|apply(ing)?',
  'business(es)?|shops?|outlets?|compan(y|ies)|firm|venture|trade|routes?|industry|sector|market|oil|gas|petroleum|downstream|(for (an? )?)?upstream( operators?)?|small scale',
].join('|');
/** Small words that are free in most questions, but say something about a licence or a fee. */
const loaded = /^(what|much|many|each|all|both|such|about|as|data|records?|levels?|reports?)$/;

// ---------- What is asked ----------

/** The words of a question that say that something is asked, and not what. */
export const asking =
  'how(?! (many|much|long|often|far|near|soon|old|big))|what( happens)?|which|who|where|tell|about|explain|describe|happens?';
export const moneyWords =
  'costs?|costing|cheapest|fees?|price|(?<!in )charges?|capital|budget|startup|start ?up (money|amount)s?|breakdown|estimates?|quotes?|naira|dollars?|what (do|does|will|must|would|should) ((?!before|if|when)\\w+ ){1,8}pay';
export const yearly = 'every year|yearly|annual(ly)?|each year|comes? back';
/** "How much gas does a plant sell" asks for a quantity, and not for money. */
const quantityAsked =
  'how much (cooking )?(gas|lpg|cng|petrol|diesel|fuel|oil|land|storage) (does|do|did|can|could|will|may|should|must)';
export const asksForAmount = ({ q }: Pick<Business, 'q'>): boolean =>
  (spansOf(q, 'question').some(({ value }) => /^how-much/.test(value.word)) &&
    !has(q, quantityAsked)) ||
  has(q, moneyWords);

// ---------- One question, read ----------

export interface Business {
  q: TaggedQuestion;
  ctx: Context;
  /**
   * The question without the names of routes and of what somebody supplies, so that "equipment" in
   * a name is no question about tools. `isNamed` says whether anything was taken out.
   */
  open: Pick<TaggedQuestion, 'tokens'>;
  isNamed: boolean;
  /** Every route that the question names, in its order. */
  named: readonly NamedRoute[];
  /** The one it is about, when one stands out. */
  route: Route | undefined;
  /** Regulators in the question, as they are written in Permit.authority. */
  authorities: readonly string[];
  /** The words that are understood without a look at what is asked, with the names of the routes. */
  words: readonly number[];
  /** A state or town. The fees are the same everywhere, and the rules of a state are not covered. */
  place: string | undefined;
  /**
   * The concepts of the words that are left, by their index. The names of the routes are left out,
   * or only those that `isName` takes: in "calibrate a filling station tank" the fee is about the
   * station, and calibration is what is asked.
   */
  rest(claimed?: readonly number[], isName?: (named: NamedRoute) => boolean): Map<number, string>;
}

/** Subjects of data/topics/ that belong to the intent about what the site does not cover. */
const otherTopics =
  /^(profitability|permit-timelines|other-business-routes|suppliers|funding|market-advice|jobs|crude-export-permit|licence-holders|people|imports|exports|demand|off-topic|other-countries|emergency)$/;

/** Terms of the glossary that are no permit of a business route. */
const otherLicences = /^(permit-to-work|gas-distribution|(oil|petroleum)-\w+-(lease|licence))$/;

/** What an intent would reply, and how well it fits. */
export interface Plan {
  score: Score;
  draft(): Draft | null;
}

/** An intent whose score and reply come from one look at the question. */
export function intentFrom(
  priority: number,
  words: readonly string[],
  plan: (biz: Business) => Plan | undefined,
): IntentModule {
  const plans = oncePer((q: TaggedQuestion) => ({
    byContext: new WeakMap<Context, { plan: Plan | undefined }>(),
    q,
  }));
  const planFor = (q: TaggedQuestion, ctx: Context) => {
    const { byContext } = plans(q);
    let known = byContext.get(ctx);
    if (!known) {
      const biz = read(q, ctx);
      byContext.set(ctx, (known = { plan: biz && plan(biz) }));
    }
    return known.plan;
  };
  return {
    priority,
    words,
    score: (q, ctx) => planFor(q, ctx)?.score ?? null,
    run: (q, ctx) => planFor(q, ctx)?.draft() ?? null,
  };
}

/**
 * How long petrol, a station or a tanker lasts, and what a truck of petrol costs: a question about
 * goods, and no text of a licence. Only the licence itself and a gas cylinder have a rule.
 */
export const isAboutGoods = (q: TaggedQuestion): boolean =>
  has(q, 'how much (is|for) (an?|one|\\d+|the) \\w+ of (petrol|diesel|fuel|gas|kerosene)') ||
  (has(q, 'how (long|many) .*lasts?|finish(ed)?') &&
    !has(
      q,
      'it|capital|\\w*[cr]ation|cat(egory)? \\w|lt[eco]|cylinders?|lease|term|rights?|round|licen[cs]es?|permits?|approvals?|certificates?|papers?|documents?|\\w*ogisp',
    ));

/** Undefined for a subject that the site does not cover, another country, or a figure by month. */
function read(q: TaggedQuestion, ctx: Context): Business | undefined {
  // "Can I sell my LPG licence": the Act has one rule for a transfer.
  if (
    has(
      q,
      '(sell|give|share|lend|refuse|revoke|cancel) (my|our|the|a|his|her) (\\w+ ){0,3}licen[cs]e|licen[cs]e (\\w+ ){0,3}(shared|sold|given|refused|revoked|cancelled)',
    ) &&
    !has(q, 'refund\\w*|fees?|costs?')
  )
    return undefined;
  if (isAboutGoods(q)) return undefined;
  const topics = spansOf(q, 'topic').flatMap(({ value }) => value.ids);
  const isValidity = has(q, 'finish|expires?|lasts?|valid|ends?|renew\\w*');
  if (topics.some((id) => otherTopics.test(id) && !(isValidity && id === 'permit-timelines')))
    return undefined;
  // A figure for a month is never about a route.
  const isGuide = has(q, '2023 (\\w+ ){0,2}guide|guide (\\w+ ){0,2}2023');
  if (
    !isGuide &&
    spansOf(q, 'period').some(({ value }) => value.form !== 'latest' && !isLoose(value))
  )
    return undefined;
  const places = spansOf(q, 'place');
  if (places.some(({ value }) => value.kind === 'country' && value.id !== 'nigeria'))
    return undefined;
  const named = routesIn(q, ctx);
  // Who regulates something, what became of the DPR and how a regulator decides are about the bodies.
  if (has(q, `regulat(e[sd]?|ing|ors?)|decided?|appeal${named.length ? '' : '|dpr'}`))
    return undefined;
  // "Permit to work" and "petroleum mining lease" are terms of their own, and no permits of a route.
  if (
    !named.length &&
    (has(q, '(an?|the|between) (oil )?leases?') ||
      spansOf(q, 'entity').some(({ value }) => value.ids.some((id) => otherLicences.test(id))))
  )
    return undefined;
  // "The LPG price per kg" names a route only by its product. A fee per kilogram is no answer.
  const isProduct = named.every(({ tokens }) =>
    products.test(tokens.map((at) => q.tokens[at]?.text).join(' ')),
  );
  // Nor is what petrol costs at a station.
  if (
    topics.includes('fuel-prices') &&
    (isProduct || has(q, '(petrol|diesel|pms|ago|gas) (costs?|prices?|sells?) (at|in|from)'))
  )
    return undefined;
  // "The difference between LPG and CNG" is about the products, unless a business is spoken of.
  if (
    isProduct &&
    has(q, 'differences? between') &&
    !has(q, `${moneyWords}|start|open|business(es)?|routes?|shops?|permits?|licen[cs]es?`)
  )
    return undefined;
  // What a motorist pays is a price, and no cost of a workshop.
  if (
    has(q, 'convert(ing)? (my |our |a |the |one )?(cars?|vehicles?|bus|buses|taxi|keke)') &&
    has(q, `how much|${moneyWords}`)
  )
    return undefined;
  const best = Math.max(0, ...named.map(({ weight }) => weight));
  const leading = named.filter(({ weight }) => weight === best);
  const isService = wordsLike(q, servicePermit);
  const service = byId(ctx.data.routes, 'upstream-service-company');
  const bodies = namesOfKind(q, 'body');
  const namesOf = (isName: (item: NamedRoute) => boolean = () => true) =>
    tokensOf(named.filter(isName));
  const isSupplier = named.some(({ route }) => route === service);
  const plain = [
    ...wordsLike(q, plainWords),
    ...q.tokens.flatMap(({ text, index }) =>
      smallWords.has(text) && !loaded.test(text) ? [index] : [],
    ),
    ...tokensOf(places),
    // Another body, such as a trust or a company, is something that no reply here is about.
    ...bodies.flatMap(({ value, tokens }) =>
      isSupplier || value.ids.some((id) => ownBodies.test(id)) ? tokens : [],
    ),
  ];
  const taken = new Set([
    ...namesOf(({ weight }) => weight > 1),
    ...wordsLike(q, '(?<=suppl(y|ying) )(?!to |for )\\w+( (?!to |for )\\w+){0,5}(?= (to|for) )'),
  ]);
  return {
    q,
    ctx,
    open: {
      tokens: q.tokens.map((token) => (taken.has(token.index) ? { ...token, text: '·' } : token)),
    },
    isNamed: taken.size > 0,
    named,
    route:
      leading.length === 1 ? leading[0]?.route : !best && isService.length ? service : undefined,
    authorities: bodies.flatMap(({ value }) =>
      value.ids.map((id) => id.toUpperCase()).filter((id) => regulators.test(id.toLowerCase())),
    ),
    words: [...namesOf(), ...plain],
    place: places.find(({ value }) => value.kind !== 'country')?.surface,
    rest: (claimed = [], isName) => {
      const words = [...namesOf(isName), ...plain, ...claimed];
      const { blocking } = account(q, { uses: [], words });
      const known = new Set([...words, ...blocking.flatMap((item) => indexesOf(item.tokens))]);
      // "Report" can be a word of politeness, but not next to a fire.
      const left = q.tokens.filter(
        ({ index, text }) =>
          !words.includes(index) && (known.has(index) || byStem.has(stemIn(text))),
      );
      return new Map(left.map(({ index, text }) => [index, conceptOf(text)]));
    },
  };
}

/** What is left without the ordinary words that the reply names in front, see account/doubt.ts. */
export const tellingIn = (rest: ReadonlyMap<number, string>, { tokens }: TaggedQuestion) =>
  [...rest].filter(([at]) => {
    const { text = '' } = tokens[at] ?? {};
    return classOf(text) !== 'free' || byStem.has(stemIn(text));
  });

/** Products that a route is named by. Alone they can ask for a price, which no route has. */
export const products =
  /^(engine oils?|lubricants?|lube|lpg|cooking gas|gas cylinders?|cylinders?|cng|(petrol|diesel) tanks?)$/;

/** "A month", "24 hours", "yearly": time that no figure is asked for. */
const isLoose = (value: Span<'period'>['value']) => value.form === 'unread' || value.form === 'all';

// ---------- Scores ----------

/**
 * The score of a reply that understands these words. Every span over one of them is listed, so
 * accounting knows that the reply takes it into account.
 */
export function scoreFor(
  { q }: Business,
  score: number,
  reason: string,
  words: Iterable<number>,
  loose = false,
): Score {
  const claimed = new Set(words);
  return {
    score,
    reason,
    uses: q.spans.filter(
      ({ type, tokens }) => type !== 'measure' && tokens.every((token) => claimed.has(token)),
    ),
    words: [...claimed],
    ...(loose ? { loose: true as const } : {}),
  };
}

// ---------- Drafts ----------

interface Reply {
  title?: string;
  /** Which part of the route the reply has: "customers", "safety". */
  part?: string;
  /** "describe" when it is left out. */
  operation?: Operation;
  blocks: Blocks;
  cites: readonly Cite[];
  links?: Draft['links'];
  /** Further records, as "kind/id". */
  entities?: readonly string[];
}

/** An answer about one or more routes, with their pages as links. */
export function replyAbout(
  about: Route | readonly Route[],
  { title, part, operation = 'describe', blocks, cites, links = [], entities = [] }: Reply,
  biz: Business,
): Draft {
  const routes = [about].flat();
  const [route] = routes;
  const names = routes.map(({ name }) => name).join(' and ');
  const heading = recordHeadline(names, `business route${routes.length > 1 ? 's' : ''}`, part);
  return {
    kind: 'answer',
    title: title ?? (route ? heading : 'Permits and fees'),
    reading: route ? `${heading}.` : `Permits and fees${part ? `: ${part}` : ''}.`,
    query: {
      intent: 'route',
      operation,
      measures: [],
      periods: [],
      entities: unique([
        ...routes.map(({ id }) => `route/${id}`),
        // Those that the question names.
        ...biz.authorities.map((name) => `body/${name.toLowerCase()}`),
        ...entities,
      ]),
    },
    blocks: [
      ...blocks,
      ...textOn(
        biz.place ?? '',
        biz.place &&
          `Nothing here is only about ${biz.place}. Local planning, building and fire rules differ by state and are not covered.`,
      ),
    ],
    cites,
    links: [
      ...routes.map(({ id, name }) => ({
        label: `See the business route "${name}"`,
        to: `business/${id}`,
      })),
      ...links,
    ],
  };
}

/** The documents that a text of a route names, by the words it names them with. */
const documents: readonly (readonly [words: RegExp, sources: string])[] = [
  [
    /Operations Regulations|2025 regulations|penalt|within five working days/i,
    'nmdpra-operations-regulations-2025',
  ],
  [/Safety Regulations|safety audit|gas detection|Report a death/, 'lpg-safety'],
  [/Environmental Regulations/, 'nmdpra-environmental-regulations-2023'],
  [/Fees Regulations|schedule/, 'nmdpra-fees-regulations-2024'],
  [/remediation fund/, 'nmdpra-remediation-fund-regulations-2023 pia-2021'],
  [/(?<!Protection )\bAct\b/, 'pia-2021'],
  [/Data Protection Act/, 'ndpc'],
  [/2024 notice|three levels/, 'ndpc-registration-notice-2024'],
  [
    /NUPRC guide|[Bb]oth guides|both regulators|NUPRC lists|OGISP|Oil and Gas Industry Service Permit/,
    'nuprc-service',
  ],
  [
    /NMDPRA guide|PDF guide|[Bb]oth guides|both regulators|MDOGISP|two guidelines/,
    'nmdpra-service',
  ],
  [/Word edition|two guidelines/, 'nmdpra-service-guidelines-2023'],
  [/MISTDO/, 'nmdpra-mistdo'],
  [/NOGIC JQS|Joint Qualification/, 'nogic-jqs nogic-jqs-service-companies ncdmb-jqs'],
  [/Nigerian [Cc]ontent document/, 'ncdmb-jqs'],
  [/equipment certificate/, 'ncdmb-equipment-certificate'],
  [/1%/, 'ncdmb-fund-guideline'],
  [/steel cylinder/, 'son-lpg-cylinder-notice'],
  [/80 approved standards/, 'son-cng-standards-2024'],
  [/authentication mark/, 'son-product-authentication-faq'],
  [/MANCAP/, 'son-mancap-faq'],
  [/Presidential CNG Initiative/, 'pi-cng-faq nan-cng-cylinder-warning-2026'],
  [/NADDC/, 'naddc-cng-ev-portal'],
  [/FRSC/, 'frsc-rtsss'],
  [/Safe-to-Load|Class G/, 'nan-safe-to-load-2026'],
  [/largest tankers/, 'nan-tanker-limits-2025'],
  [/Barging and Trucking/, 'nmdpra-crude-trucking-guideline'],
  [/ROMS/, 'nmdpra-roms'],
  [/NBS/, 'nbs-lpg nbs-petrol-price-watch nbs-diesel-price-watch'],
  [/fact sheet/, 'nmdpra-monthly-factsheet'],
  [/Category D/, 'lpg-category-d'],
];

/** The sources of the route that a text speaks of. Empty for advice of the site itself. */
export const namedIn = ({ sources }: Route, text: string): Cite[] =>
  documents
    .filter(([words]) => words.test(text))
    .flatMap(([, ids]) => ids.split(' '))
    .filter((source) => sources.includes(source))
    .map((source) => ({ source }));

/** What an answer rests on when the text itself names no document: the permits of the route. */
export const permitCites = ({ permits }: Route, count = 3): Cite[] =>
  permits
    .flatMap(({ cites }) => cites.slice(0, 1))
    .filter(({ source }) => source !== 'cac')
    .slice(0, count);

/** The sources that a text names, or those of the whole route. */
export function textCites(route: Route, text: string): readonly Cite[] {
  const named = namedIn(route, text);
  return named.length ? named : permitCites(route);
}

/** The permits of a regulator, or all when none is named. */
export const permitsFrom = (permits: Permits, authorities: readonly string[]): Permits =>
  permits.filter(
    ({ authority }) => !authorities.length || authorities.some((name) => authority.includes(name)),
  );

/** For a title inside a sentence. A name such as "Nigerian Content Equipment Certificate" stays. */
export const inText = (title: string): string =>
  /.[ -]\p{Lu}\p{Ll}/u.test(title) ? title : lowerFirst(title);

export const sentencesIn = (text: string): string[] => text.split(/(?<=[.?!]”?) (?=[\p{Lu}₦“])/u);

/** A sentence that says nothing for certain without the one before it. */
export const leans =
  /^(It|They|These|Those|He|This|The two higher levels|The 2023 regulations set it)\b/;

/** The sentences that fit, each after those that it leans on. */
export const sentencesWith = (text: string, fits: (sentence: string) => boolean): string[] => {
  const all = sentencesIn(text);
  const isKept = all.map(fits);
  for (let at = all.length - 1; at > 0; at--)
    if (isKept[at] && leans.test(all[at] ?? '')) isKept[at - 1] = true;
  return all.filter((_, at) => isKept[at]);
};

/**
 * A sentence that can stand alone as the first line of an answer. A long one ends where a further
 * statement begins, and never before a condition. The whole of it follows below the title.
 */
export function titleFrom(sentence: string): string | undefined {
  const all = capital(
    sentence
      .replace(/^[^:.]{5,40}: (?=the |a )/, '')
      // What the sentence adds to the one before it is no part of an answer that stands alone.
      .replace(/ also\b|the same (?=\d)|\.$/g, ''),
  );
  const ends = indexesOf([
    ...all.matchAll(
      /, (?!(?:unless|if|but|except|only|which|where|although|or|when|while|with|for|as|so|not)\b)/g,
    ),
  ]).filter((index) => index > 40 && index <= 150);
  // "If the plant grows, …" says nothing without what comes after the comma.
  const text =
    all.length <= 150 ? all : /^(If|When|Where)\b/.test(all) ? '' : all.slice(0, ends.at(-1) ?? 0);
  return !text ||
    /\b(this|these|them|such(?! as))\b|^(It|They|This|That|These|Its|He|But|However|Ask|Before|The (later|other|two|fees shown)|For)\b/.test(
      text,
    )
    ? undefined
    : text;
}

/** What a choice depends on. The sentences about the form on the page are left out. */
export const helpOf = ({ help = '' }: NonNullable<Route['choices']>[number]): string[] =>
  sentencesIn(help).filter((item) => !/^(The page begins|Choose )/.test(item));

/** What a limit in the text means for the quantity in the question. */
export function limitIn(
  { value, unit, isMore }: Pick<Quantity, 'value' | 'unit' | 'isMore'>,
  text: string,
): { text: string; limit?: string } {
  const surface = `${isMore ? 'More than ' : ''}${value.toLocaleString('en-NG')} ${unit}`;
  const [, side = '', limit] =
    new RegExp(`(no more|up to|not exceeding|less|more)(?: than)? ([\\d,]+) ${unit}`).exec(text) ??
    [];
  if (!limit) return { text: `${surface}: the text gives no limit in ${unit}. Ask the regulator.` };
  const most = Number(limit.replaceAll(',', ''));
  const isOver = value > most || (isMore && value === most);
  const isBound = /^(less|more)$/.test(side);
  return {
    limit,
    text: isBound
      ? `${surface} is ${isOver ? 'more than' : value < most ? 'less than' : 'exactly'} the ${limit} ${unit} in this text.`
      : `${surface} is ${isOver ? 'above' : 'within'} the limit of ${limit} ${unit}.`,
  };
}

// ---------- Blocks ----------

export type Blocks = NonNullable<Draft['blocks']>;

/** A text or a list under its label. Nothing when it is empty. */
export const textOn = (label: string, text: string | undefined): Blocks =>
  text ? [prose(label, text)] : [];
export const listOn = (label: string, items: readonly string[]): Blocks =>
  items.length ? [{ type: 'list', label, items: items.map((text) => ({ text })) }] : [];

type Range = Readonly<Record<'low' | 'high', number>>;
/** Amounts of our own. They are never in one table with a fee. */
export const allowances = (rows: readonly (readonly [label: string, range: Range])[]): Blocks =>
  rows.length
    ? [
        {
          type: 'table',
          label: 'Planning allowances, not quotes',
          columns: [
            { label: 'For' },
            ...['From', 'To'].map((label) => ({
              label,
              kind: 'number' as const,
              unit: 'naira',
              digits: 0,
            })),
          ],
          rows: rows.map(([label, { low, high }]) => [label, low, high]),
        },
      ]
    : [];

/**
 * Says so when a text names no document. Advice of the site is called that, and a text about a
 * regulator, a duty or an amount is not.
 */
export const ownAdvice = (route: Route, text: string): Blocks =>
  textOn(
    'Where this comes from',
    namedIn(route, text).length
      ? ''
      : `${/\b(NMDPRA|NUPRC|NCDMB|FRSC|SON|Act|Authority|regulat\w+|licen[cs]\w+|permits?|must|penalt\w+)\b|₦|US\$|\d/.test(text) ? 'The text names no document for this.' : 'This is the site’s own guidance, not a rule.'} The sources below are those of the route.`,
  );

/** "How much is the licence to operate?": of what? */
export const askWhichBusiness = (
  biz: Business,
  routes: readonly Route[],
  claimed: readonly number[],
  what: string,
): Plan => ({
  score: scoreFor(biz, likely, 'a licence of what', [...biz.words, ...claimed]),
  draft: () => ({
    kind: 'clarify',
    title: 'For which business?',
    reading: `${what} depends on the business, and the question names none.`,
    query: { ...noQuery, intent: 'route' },
    options: routes.map(({ name, aliases }) => ({
      label: name,
      question: `${biz.q.original.replace(/[?.!\s]+$/, '')} for ${aliases[0] ?? name}?`,
    })),
  }),
});
