// Looks for the sentence that answers a question in the texts of data/: the glossary, the guides
// and the calendar. A question is seldom put in the words of a title, so what counts is how much of
// it a sentence, its paragraph and its record speak of. A rare word counts for more than a common
// one, and a word that nothing speaks of counts against the answer.
import { byId } from '../../shared/by-id.ts';
import { oncePer } from '../../shared/once.ts';
import type { Context, EntityValue, TaggedQuestion, Token } from '../contract.ts';
import { spansOf, wordsOf, indexesOf, tokensOf, hasWord } from '../taggers/span.ts';
import { anyMonth, askedTime, dayInText, yearOfReturn } from './dates.ts';
import { namedRecords } from './named.ts';
import { library, union, type Indexed, type Part, type TextRecord } from './texts.ts';
import { denying, otherStems, saysSomething, splitWords, stemOf, stemsOf } from './text-words.ts';

export interface Passage {
  record: TextRecord;
  part: Part;
  /** The sentence that answers, after those that it cannot be understood without. */
  text: string;
  /** The other sentences of the part, in order. */
  rest: string;
  /** How much of the question it speaks of, from 0 to 1. */
  score: number;
  /** The words of the question that the text has, by index. */
  said: readonly number[];
  /** Those that its paragraph or its title has, the text included. */
  near: readonly number[];
  /** Those that the names of the record have. */
  titled: readonly number[];
  /** The words that say something and that are nowhere in the record. */
  missing: readonly number[];
  /** For a sentence of a summary the paragraph behind it, which has the sources. */
  behind?: Part;
  /** True when the question asks for a number, an amount or a date that the text does not have. */
  isOpen: boolean;
  /**
   * The question has a word of the name of the record that few texts have, or no other record comes
   * near. Otherwise the best of many poor sentences is chance.
   */
  isClear: boolean;
  /** "Cost", "how do I apply": a word of several records, and any one of them would be a guess. */
  isVague?: boolean;
}

// ---------- Search ----------

const small = 'one|two|three|four|five|six|seven|eight|nine|ten|twelve';
/** What an answer has to have in it, by the words of the question. The first line that fits counts. */
const asksHowLong = new RegExp(
  `\\b(\\d+|${small}|once|every)( [a-z]+)? (hour|day|week|month|year|quarter)s?\\b`,
);
/** "Up to one year in prison" is not how long a permit lasts. */
const tellsHowLong =
  /(?=.*\b(years?|months?|weeks?|days?|december)\b).*\b(lasts?|life|valid|validity|periods?|ends?|expires?|renew(ed|al)?|terms?)\b/i;
const takesSoLong = new RegExp(
  `^(?!.*\\b(prison|jail)\\b).*\\b(\\d+|${small})( [a-z]+)? (hour|day|week|month|year)s?\\b`,
);
const isRepeated =
  /\b(once|twice|times|every|yearly|annual(ly)?|monthly|weekly|daily|quarterly|(a|each) (year|quarter|month|week|day|time))\b/i;
/** "Which business needs no licence" */
const withoutLicence = /\b(needs?|requires?|with) no (licen[cs]e|permit|approval)\b/;
const asksWhen = new RegExp(
  `\\b\\d{1,2} (${anyMonth})\\b|\\d(st|nd|rd|th)\\b|\\b(on the day|after|once|before|within|until(?! (they|it|this)))\\b`,
);
const allows =
  /\b(may|can|cannot|must|[Oo]nly|([Dd]o|does|is|are) not|[Nn]obody|need|right|offence|grounds|qualif(y|ies)|at most|no more than)\b/;
/** The same without words that any sentence may have. */
const rules = /\b(may|can|cannot|must|[Oo]nly|[Dd]o not|[Nn]obody|allowed|let|right|offence)\b/;
/** Only a date of the calendar lies ahead for sure, and no text does. */
const isAhead = /(?!)/;
const inPercent = /\b(is|at|of|to) (\w+ ){0,4}\d[\d.]*%/;
const isSize = /\d (square|metres|kilomet|days of)|\bmetres\b/;
const somebody =
  /\b(minister|president|commission|authority|government|nuprc|nmdpra|ncdmb|nnpc|incorporated|compan(y|ies)|communit(y|ies)|holders?|trustees|council|board|settlor|operators?|suppliers|sellers|marketers|federation account)\b/i;
/** "How long does NUPRC have to decide": the days that the law gives a regulator. */
const daysToDecide = /\b(has|within|had) \d+ (working )?days\b/;
const amounts = /[₦%]|US\$|\bprison\b|\bfree\b|\bsets the (\w+ )?fee\b/;
const isCount = /^(two|three|four|five|six)$/;
const demands: readonly (readonly [question: RegExp, answer: RegExp])[] = [
  [/\b(what time|(opening|working|closing) (hours|time))\b/, /\d ?[ap]\.?m\b/],
  [
    /\bhow (long|many (\w+ )?days) (do|does|can|will|has|have|must|may) (nuprc|nmdpra|ncdmb|(the |a )?(\w+ )?(commission|authority|minister|regulator)) (have|take|got|get|decide)\b/,
    daysToDecide,
  ],
  // "They did not answer in 90 days, is it approved": what their silence means.
  [
    /\b(not|no|without( an?)?|never) (answer|repl|respon|deci)|\b(silen(t|ce)|quiet)\b/,
    /\bcounts? as\b|\bsilence\b|\bwithout an answer\b/,
  ],
  [/\bwhen (is|are|can|may) .*\b(not|no)\b/, /\b(unless|except)\b/],
  [/\bdays (left|until|till|to|before|remaining)\b/, isAhead],
  [/\bhow long\b.*\b(last|lasts|valid)$/, tellsHowLong],
  [/\bhow long\b.*\btakes?\b/, takesSoLong],
  [/\bhow often\b/, isRepeated],
  [withoutLicence, /\bno (licen[cs]e|permit|approval)\b|\bnot (need|require)\b/],
  [
    /\bhow many ([a-z-]+ )?(people|workers?|staff|persons|jobs)\b/,
    /\d[\d,.]* (people|workers|staff|persons|jobs)\b/,
  ],
  // "Does Nigeria import crude" asks what the country does, and not what somebody may do.
  [
    /^(do|does|did|is) (nigeria|the country) (\w+ )?(import|export|refin|buy|sell|produc|suppl)/,
    /\bnigeria\b/i,
  ],
  [
    /\bhow (long|soon|often|early|late|far)\b|\bhow (many|much) (days|months|years|time|notice)\b/,
    asksHowLong,
  ],
  [/\b(what|which|closing|opening|due|last) dates?\b/, dayInText],
  [
    /^(\w+ )?when\b|\bwhen (is|are|do|does|did|will|was|were|must|can|should|to)\b|\bdeadlines?\b|\bdue\b|\b(what|which) (date|day|time)\b/,
    asksWhen,
  ],
  // "Can I still register", "is it still open": there is a last day.
  [/\b(can|could|may) \w+ still\b|\btoo late\b|\b(open|closed|over|closing)$/, asksWhen],
  [/\bhow many times\b/, /\b(once|twice|times)\b/],
  [/\brates?\b/, inPercent],
  [/\bpercent(age)?\b|\bwhat (share|part|portion)\b/, /\d%/],
  [/\bhow (is|are) .*\b(shared|split|divided)\b/, /\d%.*\d%/],
  [/\bhow much of\b/, /\d%|\b(all|half|none)\b/],
  [/\bhow (big|large|deep|high)\b|\bsize\b/, isSize],
  [
    /\bhow much\b|\b(penalty|fine|punishment) for\b|^(?!is|are|do|does|can|who|where|why).*\b(cost|fee|amount|minimum|maximum)s?\b|\bwhat (do|does|will|must) .*\bpay\b/,
    amounts,
  ],
  [/\bpenalt|\bpunish/, /%|\b(prison|penalt|punish|fine|offence|revoke|lose|loss|void)/],
  [/\bmean(s|ing)?\b|\bstands? for\b/, /\b(means?|is (a|an|the)|short for|called)\b/],
  [
    /\b(what|which)\b.*\b(need|require|requirements?)\b/,
    /\b(must|needs?|includes?|requires?|at least)\b/,
  ],
  [/^must\b|\bhave to\b/, /\b(must|requires?|required)\b/],
  [/\bwho (can|may) (hold|have|own|get)\b.*\b(licen[cs]e|lease|block)\b/, /\bincorporated\b/],
  [/\bwho (can|may)\b/, /\b(qualif(y|ies)|compan(y|ies)|applicants?|holders?|anyone)\b/i],
  [/^(can|may|could)\b/, allows],
  [/\bwho\b/, somebody],
  [
    /\b(which|what) (type of |kind of )?(licen[cs]e|lease|title)\b/,
    /\b(prospecting|exploration|mining|processing|supply|distribution|storage)\b/,
  ],
  // "Which companies had their licence revoked" asks for names or a number of them.
  [
    /^(which|what) (oil |gas |nigerian |foreign )*(companies|company|operators|firms)\b(?! (must|needs?|have to|should|can|may))/,
    /\b(\d+|NNPC|Limited|largest) (\w+ )?(companies|company|operators|sellers|suppliers)\b|\bLimited\b/,
  ],
  // "How are the oil figures checked?" is about reports, and not about the skills of a contractor.
  [
    /\b(figures|statistics)\b/,
    /\b(figures?|numbers?|statistics|data|reports?|publish\w*|measure\w*)\b/i,
  ],
];
const asksNow = /\b(now|current(ly)?|today|still|(latest|newest)(?! (date|day|i|we|you)\b))\b/;
const tellsNow = new RegExp(
  `\\b(now|since|from [\\w ]*20\\d\\d|for (${anyMonth}) 20\\d\\d|no longer|not yet)\\b`,
  'i',
);
/** "This guide does not give a rate" answers a question about the rate better than another figure. */
const isHonest = (sentence: string) =>
  /\b(this (site|guide)|it|they|guidelines|documents) (do(es)? not (give|state|show|repeat)|shows? no|gives? no|ha(s|ve) no)\b/i.test(
    sentence,
  );

/** What the sentence before it says holds no more. */
const isOver = /\b(stopped|suspended|changed the practice)\b/;

/** What the answer has to have in it, if the question shows it. */
const demandOf = ({ tokens }: Pick<TaggedQuestion, 'tokens'>): RegExp | undefined => {
  const words = wordsOf({ tokens });
  // "How many blocks" asks for a number of blocks, and not for any number.
  const counted =
    /\bhow many (?:[a-z-]+ ){0,4}?([a-z]{3,})(?: (?:are|is|do|does|did|were|was|have|has|got|get|in|there|can|will|must|should|may|on|under|for|per|dey|makes?|fit|equals?)\b|$)/.exec(
      words,
    )?.[1];
  const found = demands.find(([question]) => question.test(words))?.[1];
  return (
    found ??
    (counted
      ? new RegExp(
          `\\b(\\d[\\d,.]*|${small})( of the \\d+| [a-z]+){0,3} (${[[stemOf(counted)], ...(otherStems.get(stemOf(counted)) ?? [])].map(([stem = '']) => stem.slice(0, 5)).join('|')})`,
          'i',
        )
      : undefined)
  );
};
/** Whether a sentence is of the kind that a question asks for: a time for "how long". */
export function answersTo(q: TaggedQuestion): (sentence: string) => boolean {
  const demand = isStrict(q) ? demandOf(q) : undefined;
  return (sentence) => !demand || demand.test(sentence);
}

/** "Is the levy 1%", "is a lease 30 years": whatever number the text has, it is the answer. */
const claiming = new RegExp(
  `^(?:is|are|does|do)\\b.* (?:\\d[\\d.]*|${small}) (percent|years?|months?|days?)$`,
);
/** For these an answer without a number, an amount or a date is none. */
const isStrict = ({ tokens }: Pick<TaggedQuestion, 'tokens'>) =>
  withoutLicence.test(wordsOf({ tokens })) ||
  /\bhow (many|much|long|soon|often|big|large)\b|\bsize\b|^(do|does|did|is) (nigeria|the country) (\w+ )?(import|export|refin|buy|sell|produc|suppl)|^(\w+ )?when\b|\bwhat (time|(do|does|will|must) .*(pay|cost))\b|\bpenalt|\bpercent|\bwho (can|may) (hold|have|own|get)\b|^(which|what) (type of |kind of )?(licen[cs]e|lease|title)\b|^(which|what) (companies|company|operators|firms)\b(?! (must|needs?|have to|should|can|may))/.test(
    wordsOf({ tokens }),
  );

/** What NMDPRA licenses, in one word. */
const licensed =
  /^(depots?|stations?|filling|petrol|fuel|lpg|cng|gas|plant|shop|lubricants?|tankers?|nmdpra)$/;

/** Who has to act: the days of the Minister are not those of the Commission. */
const actors = {
  Commission: /\b(nuprc|commission)\b/,
  Authority: /\b(nmdpra|authority)\b/,
  Minister: /\bminister\b/,
};
const actorIn = (text: string) =>
  /\bThe (Commission|Authority|Minister)(?= (then |also )?(has|must|can|may|decides|gives|publishes|approves|sets)\b)/.exec(
    text,
  )?.[1] as keyof typeof actors | undefined;

/** How much a word counts that is not in the sentence, but near it. */
const nearby = { before: 0.95, names: 0.85, part: 0.7, record: 0.55 };
/** A record that speaks of less than this much of the question is not looked at. */
const least = 0.5;
/** So many sentences are read again for what the words alone do not show. */
const finalists = 40;
/** "Oil" and "licence" stand everywhere. A word that weighs this much says which record is meant. */
const telling = 2.5;
/** So far ahead of the next record is one without such a word. */
const ahead = 0.25;
/** What a sentence gains or loses by that. */
const worth = {
  demand: 0.15,
  /** The same for the days of a regulator, which every other sentence about it lacks. */
  days: 0.35,
  actor: 0.1,
  honest: 0.08,
  allowed: 0.05,
  subject: 0.12,
  phrase: 0.06,
  name: 0.1,
  entryName: 0.05,
  /** For each rate: "15% onshore, 12.5% in shallow water" says more than one of them. */
  rates: 0.01,
  dated: 0.15,
  leaning: 0.03,
  over: 0.1,
  meaning: 0.3,
  now: 0.2,
  denies: 0.02,
  about: 0.12,
  aboutNamed: 0.04,
  title: 0.06,
  summary: -0.04,
  definition: 0.08,
  /** A guide has the conditions, which an entry leaves out. */
  entry: 0.03,
  missing: 0.05,
  /** For 100 characters, and for four paragraphs before it: what is short and early comes first. */
  length: 0.01,
};

/** "What does X mean", "explain X", "what counts as X": nothing but the meaning is asked for. */
export const asksMeaning = (q: TaggedQuestion): boolean =>
  spansOf(q, 'question').some(({ value }) => value.word === 'meaning') ||
  /\b(explain|explained|describe)\b|^(what|which)( \w+)? (counts?|falls?|belongs?|comes?) (as|under|in|to)\b/.test(
    wordsOf(q),
  );

/** Who regulates a business, and what an institution does, is for the intent about institutions. */
export function asksInstitution(q: TaggedQuestion, ctx: Context): boolean {
  const isInstitution = (id: string) =>
    ctx.data.glossary.find((term) => term.id === id)?.category === 'institutions';
  return (
    asksWho(q) ||
    (asksDuties.test(wordsOf(q)) &&
      namedRecords(q, ctx).some(({ value }) => termsOf(value, ctx).some(isInstitution)))
  );
}
export const asksWho = (q: Pick<TaggedQuestion, 'tokens'>): boolean =>
  /\bwho (dey |is |are )?(regulates?|regulating|controls?|oversees?|supervises?|licenses?|in charge)\b/.test(
    wordsOf(q),
  );
const asksDuties =
  /\b(do|does what|work|job|role|purpose|functions?|duties)$|\b(role|job|work|functions?|duties) of\b/;

/** "Like I am five", "in simple words": how to say it, which is no part of the subject. */
const manner =
  /\b(like (i am|im|i m|a|to a)|as if|to a|for a|in (very )?(simple|plain|easy|lay)) (\w+ )?(five|5|year old|beginner|child|kid|layman|novice|terms|words|english|language)\b.*$/;
export function mannerOf({ tokens }: Pick<TaggedQuestion, 'tokens'>): ReadonlySet<number> {
  const words = wordsOf({ tokens });
  const count = manner.exec(words)?.[0].split(' ').length ?? 0;
  return new Set(count ? indexesOf(tokens.slice(-count)) : []);
}

/** The glossary terms behind a name. An institution has one too. */
const termsOf = ({ kind, ids }: EntityValue, { lexicon }: Context): readonly string[] =>
  kind === 'term'
    ? ids
    : kind === 'body'
      ? ids.flatMap((id) => lexicon.bodies.get(id)?.term ?? [])
      : [];

/** The guides about this site belong to the intent for questions about the site. */
const isAboutSite = ({ guide }: TextRecord) => guide === 'about' || guide === 'methods';

const passagesOf = oncePer((q: TaggedQuestion) =>
  oncePer((ctx: Context) => {
    const isForGuide = asksInstitution(q, ctx);
    const found = search(
      q,
      ctx,
      (record) => !isAboutSite(record) && !(isForGuide && record.kind === 'term'),
    );
    const isVague =
      q.tokens.filter(saysSomething).length < 2 &&
      found.filter(({ score, isOpen }) => score >= 0.84 && !isOpen).length > 1;
    return isVague ? found.map((passage) => ({ ...passage, isVague })) : found;
  }),
);
/** The best sentence of each record, the best record first. Two intents ask, so it is kept. */
export const passagesFor = (q: TaggedQuestion, ctx: Context): readonly Passage[] =>
  passagesOf(q)(ctx);

/** A term that the question names in other words: "entering a tank" for "tank entry". */
export function alsoNamed(q: TaggedQuestion, ctx: Context): string | undefined {
  const inName = new Set(tokensOf(namedRecords(q, ctx)));
  const stems = new Set(
    q.tokens
      .filter((token) => !inName.has(token.index) && saysSomething(token))
      .map(({ text }) => stemOf(text))
      .flatMap((stem) => [stem, ...(otherStems.get(stem) ?? []).flatMap((way) => way)]),
  );
  return library(ctx).texts.find(
    ({ kind, others }) =>
      kind === 'term' && others.some((name) => name.every((stem) => stems.has(stem))),
  )?.id;
}

/** `wording/` has a library of its own, in which each word has another weight. */
export function search(
  q: TaggedQuestion,
  ctx: Context,
  among: (record: TextRecord) => boolean,
  { texts, weight } = library(ctx),
): Passage[] {
  const { tokens } = q;
  const spoken = wordsOf(q);
  const wordsBefore = (index: number, count: number) =>
    tokens
      .slice(Math.max(0, index - count), index)
      .map(({ text }) => text)
      .join(' ');
  /** "Which documents", "what type of contract", "how much is the rent". */
  const isAskedFor = (index: number) =>
    /^(what|which)$/.test(tokens[index - 1]?.text ?? '') ||
    (/^(type|kind|sort)$/.test(tokens[index - 2]?.text ?? '') &&
      tokens[index - 1]?.text === 'of') ||
    /^how much (is|are) (the|a)?$/.test(wordsBefore(index, 4)) ||
    /how much (is|are)$/.test(wordsBefore(index, 3)) ||
    // "Where do I complain", "how do I apply".
    /^(where|how) (do|can|must|should) (i|we|you)$/.test(wordsBefore(index, 3));
  const named = namedRecords(q, ctx);
  const inName = new Set(tokensOf(named));
  const inBody = new Set(tokensOf(named.filter(({ value }) => value.kind === 'body')));
  const inManner = mannerOf(q);
  const asksForMeaning = asksMeaning(q);
  const claimed = claiming.exec(spoken)?.[1];
  const demand = !claimed ? demandOf(q) : claimed === 'percent' ? inPercent : asksHowLong;
  const isClaimed = (index: number) => !!claimed && index > tokens.length - 3;
  const isContent = (token: Token) =>
    // "How much does it cost to submit two bids": the amount is that of one.
    !(demand === amounts && isCount.test(token.text)) &&
    !(token.text === 'oil' && /^blocks?$/.test(tokens[token.index + 1]?.text ?? '')) &&
    !inManner.has(token.index) &&
    !isClaimed(token.index) &&
    !(tokens[token.index + 1]?.text === 'of' && token.text === 'share') &&
    !(asksForMeaning && /^(activit(y|ies)|operations?|sector|industry)$/.test(token.text)) &&
    (saysSomething(token) ||
      (inName.has(token.index) && !/^(a|an|the|of|for|to|in|on)$/.test(token.text)));
  /** "FIRS" is said by a text that has "Nigeria Revenue Service". */
  const nameBehind = (index: number) =>
    named
      .filter((span) => span.tokens.includes(index))
      .flatMap(({ value }) => termsOf(value, ctx))
      .map((id) => [...stemsOf(texts.find((it) => it.kind === 'term' && it.id === id)?.name ?? '')])
      .filter((stems) => stems.length);
  // "Can I transfer my depot licence": the Act has one rule for all that the Authority licenses.
  const isForAll =
    /\b(licen[cs]e|application|permit)/.test(spoken) &&
    /\b(transfer|revoke|cancel|refuse|reject|appeal|challenge|deci|repl(y|ied)|answer|((sell|give|share|lend) (\w+ ){1,4}licen[cs]e))/.test(
      spoken,
    );
  // What a block costs is the bonus, and not a report about it.
  const isBlock = demand === amounts && /\bblocks?\b/.test(spoken) && !/\bbid/.test(spoken);
  const contents = tokens.filter(isContent);
  // No question has so many words that say something. A row of signs has 400.
  if (contents.length > 80) return [];
  const words = contents.map(({ index, text }) => {
    let stem = stemOf(text);
    const isLicensed = isForAll && licensed.test(text);
    // "Sell my licence" is no sale of gas.
    if (isForAll && /^(sell|give|share|lend)$/.test(text)) stem = 'transf';
    if (isForAll && /^permits?$/.test(text)) stem = stemOf('licence');
    if (isBlock && /^(cost|price|buy|money|worth)/.test(text)) stem = 'bonus';
    const isSubject =
      isAskedFor(index) || (isForAll && /^(transf|revok|cancel|refus|withdr)/.test(stem));
    return {
      index,
      isSubject,
      weight: isLicensed ? 1 : weight(stem) * (isSubject ? 2 : 1),
      ways: [
        [stem],
        ...(otherStems.get(stem) ?? []),
        ...nameBehind(index),
        ...(isLicensed ? [[stemOf('authority')]] : []),
      ],
    };
  });
  const total = words.reduce((sum, word) => sum + word.weight, 0);
  // "Not what I asked" names no subject.
  if (!total || words.every(({ index }) => denying.has(tokens[index]!.text))) return [];
  /** For each word how well a set of words has it. */
  const values = (stems: ReadonlySet<string>) =>
    words.map(({ ways }) => {
      const at = ways.findIndex((way) => way.every((stem) => stems.has(stem)));
      return at < 0 ? 0 : at ? 0.9 : 1;
    });
  /** "On 22 January" is compared with the date of an event, which is not in its text. */
  const dates = askedTime(q, ctx.now)?.words ?? [];
  // "The report on 2027" is one that comes every year, and its text names no year.
  const year = yearOfReturn(spoken);
  const years = indexesOf(tokens.filter(({ text }) => year !== undefined && text === year));
  const isYearly = ({ kind, id }: TextRecord) =>
    kind === 'event' && byId(ctx.data.calendar, id)?.yearly !== undefined;
  const sumOf = (parts: readonly number[]) =>
    parts.reduce((sum, value, index) => sum + value * (words[index]?.weight ?? 0), 0) / total;

  /** What holds for every sentence of a record, whether the sentence says it or not. */
  const scopeOf = (record: Indexed, inTitle: readonly number[]) =>
    values(record.scope).map((value, at) => {
      const { index } = words[at]!;
      const isGiven =
        // The date of an event is a field of its own.
        (record.kind === 'event' && dates.includes(index)) ||
        (years.includes(index) && isYearly(record)) ||
        // The section about NNPC is about NNPC all the time.
        (inBody.has(index) && inTitle[at]);
      return isGiven ? 1 : value;
    });
  const found: { record: Indexed; item: Indexed['parts'][number]; at: number; score: number }[] =
    [];
  for (const record of texts) {
    // A section whose title speaks of leases is about the upstream.
    const isUpstream = record.names.has(stemOf('lease'));
    if (!among(record) || (isForAll && isUpstream && hasWord(tokens, licensed))) continue;
    const anywhere = values(record.all);
    if (sumOf(anywhere) < least) continue;
    const inTitle = values(record.names);
    const inScope = scopeOf(record, inTitle);
    for (const item of record.parts) {
      const inPart = values(item.all).map((value, index) =>
        Math.max(
          inScope[index] ?? 0,
          nearby.part * value,
          nearby.names * (inTitle[index] ?? 0),
          nearby.record * (anywhere[index] ?? 0),
        ),
      );
      item.stems.forEach(({ own, from, whole }, at) => {
        const said = values(own);
        const thought = from < at ? values(whole) : said;
        const all = inPart.map((value, index) =>
          Math.max(value, said[index] ?? 0, nearby.before * (thought[index] ?? 0)),
        );
        found.push({ record, item, at, score: sumOf(all) });
      });
    }
  }

  // "Can a foreigner own a station": a text without the foreigner is about somebody else.
  const [first, article, second] = tokens;
  const whoMay =
    /^(can|may|could)$/.test(first?.text ?? '') &&
    !/^(i|we|you|it|they|one|somebody|anyone)$/.test(article?.text ?? '')
      ? (/^(a|an|the)$/.test(article?.text ?? '') ? second : article)?.index
      : undefined;
  const isCost = demand === amounts && !/\b(penalt|fine|punish)/.test(spoken);
  /** An event has its date in a field and not in its text. */
  const isDated =
    demand === asksWhen ||
    demand === asksHowLong ||
    demand === tellsHowLong ||
    demand === dayInText ||
    demand === isAhead;
  const names = new Set(
    spansOf(q, 'entity').flatMap(({ value }) => [
      ...value.ids.map((id) => `${value.kind}/${id}`),
      ...termsOf(value, ctx).map((id) => `term/${id}`),
    ]),
  );
  const isPast = /\bwhen (did|was|were)\b/.test(wordsOf({ tokens }));
  const wantsNow = hasWord(tokens, asksNow);
  /** Words that stand side by side: "exploration licence" is not "exploration and appraisal". */
  const pairs = words.flatMap(({ index }, at) =>
    words[at + 1]?.index === index + 1
      ? [[stemOf(tokens[index]!.text), stemOf(tokens[index + 1]!.text)] as const]
      : [],
  );
  // "What is a royalty", but not "what is the royalty rate" or "what is the size of a lease".
  const firstName = Math.min(...tokensOf(named));
  const isDefinition =
    asksForMeaning ||
    (tokens[0]?.text === 'what' && !demand && !words.some(({ index }) => index < firstName));
  const asksIfAllowed = hasWord(tokens, /^(can|may|must|allowed)$/);
  const isYesNo = /^(does|do|is|are|will|can)$/.test(tokens[0]?.text ?? '');
  const mustMeet = !!claimed || isStrict(q);
  const asked = new Set(tokens.map(({ text }) => stemOf(text)));
  /**
   * "Does the tax apply to gas" is best answered by "it does not apply to natural gas", and "do gas
   * companies pay it" as well.
   */
  const deniedBy = (text: string): number => {
    const verb = /\b(?:not|cannot|no)\b(?! clear) ?([a-z]*)/.exec(text)?.[1];
    if (verb === undefined) return 0;
    const stem = stemOf(verb);
    return asked.has(stem) ? 5 : words.some(({ ways }) => ways.flat().includes(stem)) ? 4 : 1;
  };
  const isOther = (text: string) => {
    const actor = actorIn(text);
    return (
      actor !== undefined &&
      !actors[actor].test(spoken) &&
      Object.values(actors).some((name) => name.test(spoken))
    );
  };
  const heaviest = words.reduce(
    (most, word, index) => (word.weight > (words[most]?.weight ?? 0) ? index : most),
    0,
  );
  const best = new Map<Indexed, Passage>();
  const isNamed = (record: TextRecord) => names.has(`${record.kind}/${record.id}`);
  const ranked = found.sort((a, b) => b.score - a.score);
  for (const { record, item, at, score } of [
    ...ranked.slice(0, finalists),
    ...ranked.slice(finalists).filter((it) => isNamed(it.record)),
  ]) {
    const { from, whole } = item.stems[at]!;
    const text = item.sentences.slice(from, at + 1).join(' ');
    const inOrder = splitWords(item.sentences[at] ?? '').map(stemOf);
    const hasPair = (list: readonly string[], [a, b]: readonly [string, string]) =>
      list.some((stem, index) => stem === a && list[index + 1] === b);
    const apart = pairs.filter((pair) => !hasPair(inOrder, pair) && !hasPair(record.title, pair));
    const given = isYearly(record) ? years : [];
    const missing = indexesOf(
      words.filter(({ ways }) => !ways.some((way) => way.every((stem) => record.all.has(stem)))),
    ).filter((index) => !given.includes(index));
    const inTitle = values(record.names);
    const isTitle = item.role === 'summary' && inTitle.every(Boolean);
    const inScope = scopeOf(record, inTitle);
    const said = values(whole);
    // The word after "which", and any year or number, has to be in the sentence itself.
    const isWithoutSubject = words.some(
      ({ index, isSubject }, at) =>
        !said[at] && (isSubject || (tokens[index]?.number !== undefined && !inScope[at])),
    );
    const isNext = isDated && !isPast && record.kind === 'event';
    // "It shows no rent amount" is an answer when the rent is what the question asks for.
    const isAdmitted =
      !isDated &&
      isHonest(text) &&
      Boolean(said[heaviest]) &&
      (!mustMeet || words[heaviest]?.isSubject === true || said.every(Boolean));
    const isMet =
      !demand ||
      (demand.test(text) && !(isPast && /\b(plans?|will|due|to be)\b/.test(text))) ||
      isNext ||
      isAdmitted;
    // A share is a size too, when no other is given: "the guarantee equals 5% of the bonus".
    const isShare = demand === isSize && /\d%/.test(text);
    // "The board of NUPRC": the section about the Commission, and not another board.
    const isAboutNamed = words.some(
      ({ index }, at) => inName.has(index) && inTitle[at] && !values(record.scope)[at],
    );
    const final =
      score -
      (isMet
        ? 0
        : isShare
          ? worth.demand / 2
          : demand === daysToDecide
            ? worth.days
            : worth.demand) -
      (isOther(text) ? worth.actor : 0) -
      // The days for a transfer are not those for a new licence.
      ((isForAll || demand === daysToDecide) && !/\btransf/.test(spoken) && item.all.has('transf')
        ? worth.actor
        : 0) -
      // A penalty is no cost.
      (isCost && /\bpenalt/.test(text) ? worth.actor : 0) +
      (demand === inPercent ? worth.rates * (text.match(/\d%/g)?.length ?? 0) : 0) +
      (isCost ? worth.rates * (text.match(/US\$|₦/g)?.length ?? 0) : 0) +
      (demand && isAdmitted ? worth.honest : 0) -
      (from < at ? (demand === daysToDecide ? 2 : 1) * worth.leaning : 0) -
      (isOver.test(item.sentences[at + 1] ?? '') ? worth.over : 0) -
      (pairs.length ? (worth.phrase * apart.length) / pairs.length : 0) +
      (isNamed(record)
        ? (record.kind === 'term' && isDefinition) || isNext
          ? worth.meaning
          : record.kind === 'term'
            ? worth.entryName
            : worth.name
        : 0) +
      worth.about * sumOf(inTitle) +
      (isAboutNamed ? worth.aboutNamed : 0) +
      (wantsNow && tellsNow.test(text) ? worth.now : 0) +
      (isYesNo ? worth.denies * deniedBy(text) : 0) -
      (asksIfAllowed && !rules.test(text) ? worth.allowed : 0) -
      (isWithoutSubject ? worth.subject : 0) +
      (item.role === 'summary' ? (isTitle ? worth.title : worth.summary) : 0) +
      (isNext ? worth.dated : 0) -
      (record.kind === 'term' && !isDefinition ? (at ? worth.entry : worth.definition) : 0) -
      worth.missing * missing.length -
      worth.length * (text.length / 100 + record.parts.indexOf(item) / 4);
    if (final <= (best.get(record)?.score ?? 0)) continue;
    // An entry of the glossary is short and shown as a whole.
    const nearby = values(record.kind === 'term' ? record.all : union([item.all, record.names]));
    const those = (has: readonly number[]) => indexesOf(words.filter((_, index) => has[index]));
    best.set(record, {
      record,
      part: item,
      text,
      rest: [...item.sentences.slice(0, from), ...item.sentences.slice(at + 1)].join(' '),
      score: final,
      said: those(said),
      near: [
        ...those(nearby),
        ...given,
        ...tokens.flatMap(({ index }) => (isClaimed(index) ? [index] : [])),
      ],
      titled: those(inTitle),
      missing,
      isOpen:
        (demand === allows && !isMet && record.kind !== 'event') ||
        words.some(({ index }, at) => index === whoMay && !inName.has(index) && !nearby[at]) ||
        (demand === daysToDecide && isOther(text)) ||
        (mustMeet &&
          ((!isMet && !isShare) ||
            // The amount in the sentence before may be that of another thing.
            (demand === amounts && record.kind === 'route' && !amounts.test(item.sentences[at]!)) ||
            // "When is the NNPC result due": a name alone says nothing about the date.
            words.every(({ index }) => inBody.has(index)) ||
            (missing.length > 0 && !(record.kind === 'event' && inTitle.some(Boolean))))),
      isClear:
        // Nothing but the days of a regulator is the answer to how long it has.
        (demand === daysToDecide && isMet && !missing.length) ||
        words.some((word, index) => inTitle[index] && word.weight >= telling),
    });
  }
  /** The paragraph that says most of what the question and a sentence of the summary say. */
  const behind = (record: Indexed, text: string): Part | undefined => {
    const stems = splitWords(text)
      .filter((word) => saysSomething({ text: word }))
      .map(stemOf);
    const sum = (list: readonly string[]) => list.reduce((all, stem) => all + weight(stem), 0);
    const fits = record.parts
      .filter((item) => item.role !== 'summary')
      .map((item) => ({
        item,
        fit:
          3 * sumOf(values(item.all)) +
          sum(stems.filter((stem) => item.all.has(stem))) / (sum(stems) || 1),
      }));
    return fits.sort((a, b) => b.fit - a.fit)[0]?.item;
  };
  return [...best]
    .sort(([, a], [, b]) => b.score - a.score)
    .map(([record, passage], at, all) => {
      const part = at || passage.part.role !== 'summary' ? undefined : behind(record, passage.text);
      const next = all[at + 1]?.[1].score ?? 0;
      const isClear = passage.isClear || (!passage.missing.length && passage.score - next >= ahead);
      return { ...passage, isClear, ...(part ? { behind: part } : {}) };
    });
}
