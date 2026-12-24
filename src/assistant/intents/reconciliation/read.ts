// Which question about the figures themselves was asked: whether two of them agree, whether one was
// changed, or whether an amount is right. Every word has to fit.
import { readUnit } from '../../../shared/conversion.ts';
import { formatNumber } from '../../../shared/format.ts';
import { account } from '../../account/index.ts';
import type { Context, Draft, Score, TaggedQuestion } from '../../contract.ts';
import { smallWords } from '../../lexicon/words.ts';
import { linksToNamed } from '../../respond/links.ts';
import { spansOf } from '../../taggers/span.ts';
import { amountsIn } from '../../taggers/units/read.ts';
import { confidence } from '../confidence.ts';
import { differ, isBank, overview, pair, pairOf } from './differ.ts';
import { balance, claim, equal, statusOf } from './figures.ts';
import { also, passagesOn, type Publication } from './passages.ts';

type Answer = () => Draft | null;

const says = (text: string, words: string): boolean => new RegExp(`\\b(${words})\\b`).test(text);

/** Words that say that two figures differ. */
const differing =
  '(conflict|discrepanc|mismatch|inconsisten|contradict|disagree|match|reconcil|unreconcil)\\w*|differ(s|ing|ent)?|agrees?';
/** Words that say that one of them is not right, or ask which one is. */
const doubted = 'misprints?|typo|mistakes?|errors?|wrong|incorrect|inaccurate|doubtful';
const chosen = 'correct|right|true|accurate|use|trust|believe|quote|cite|rely';
/** "Why did NMDPRA change the figure?" asks for a revision, "why did it change?" does not. */
const revised =
  '(?<=\\b(nuprc|nmdpra|cbn|they|you) )change|revised?|revisions?|restated|corrected|updated|changed';
const provisional = 'provisional|preliminary';
const publications: readonly [Publication, string][] = [
  ['report', 'annual reports?|(un)?reconciled'],
  ['jodi', 'jodi'],
  ['cbn', 'cbn|central bank'],
  ['satellite', 'satellites?|world bank'],
  ['news', 'news|statements?|press release'],
];
/** Words that say nothing more once the question is about the figures themselves. */
const around =
  'official|sources?|files?|tables?|statements?|news|item|press|release|published|says?|said|' +
  'talk|gives?|gave|shows?|looks?|two|same|equals?|equivalent|than|by|versus|against|between|' +
  'other|another|ever|sometimes|always|monthly|totals?|year|how|far|counts?|value|more|less|why|' +
  'not|no|e|like|up|adds?|sum|plus|makes?|missing|blank|empty|absent|zero|yet|still|according|' +
  'differences?|compared?|comparison|higher|lower|change|annual|internal|jodi|cbn|central|bank|' +
  'satellites?|seen|estimate|world|nuprc|nmdpra';

/** Undefined when the question is not about the figures themselves, or was not understood. */
export function readRequest(
  question: TaggedQuestion,
  context: Context,
): (Score & { run: Answer }) | undefined {
  const { spans, tokens } = question;
  const periods = spansOf(question, 'period');
  const period = periods[0]?.value;
  const month = period?.form === 'month' ? period.month : undefined;
  const year = period?.form === 'span' ? /^20\d\d$/.exec(period.label ?? '')?.[0] : undefined;
  // Nothing here is about a state, a company or a subject that the site does not have, and
  // "report a wrong figure" is about the page on corrections.
  if (
    periods.length > 1 ||
    (period && !month && !year) ||
    spans.some(
      ({ type, value }) =>
        (type === 'topic' && value.ids[0] !== 'causes') ||
        (type === 'entity' && value.ids.includes('about-corrections')),
    )
  )
    return undefined;

  const time = month ?? year ?? '';

  const text = tokens.map((token) => token.text).join(' ');
  const has = (words: string) => says(text, words);
  const isYesNo = /^(is|are|was|were|do|does|did|has|have) /.test(text);
  const allows = (names: string) =>
    spansOf(question, 'operation').every(({ value }) => says(names, value.name));
  const amounts = amountsIn(
    question,
    periods.flatMap((span) => span.tokens),
  );
  const [amount, another, ...more] = amounts;
  const measures = spansOf(question, 'measure');
  const ids = [...new Set(measures.flatMap(({ value }) => (value.partial ? [] : value.ids)))];
  // "Did Nigeria produce 1.7 million barrels a day" is about oil and condensate.
  const isBarrels = readUnit(amount?.unit ?? '')?.substance === 'liquid';
  const [id, ...others] = ids.length || !isBarrels ? ids : ['combined'];
  const view = others.length ? undefined : context.measures.get(id ?? '');
  const from =
    has('jodi') && has('cbn|central bank')
      ? 'banks'
      : publications.find(([, words]) => has(words))?.[0];
  // The tables of this site say nothing about what JODI or the annual report has revised. Only
  // these two series are the Central Bank's own.
  const isOurs = !from || (from === 'cbn' && /^(crude-cbn|price-crude)$/.test(id ?? ''));
  const isBanks = isBank(from);

  let score: number = confidence.certain;
  const run = find();
  if (!run) return undefined;
  const words = tokens
    .filter(
      ({ index, text: word }) =>
        amounts.some(({ start, end }) => index >= start && index < end) ||
        smallWords.has(word) ||
        // "Which months are provisional?" gets a list of months.
        (/^months?$/.test(word) && !month && has(`${revised}|${provisional}|${doubted}`)) ||
        says(word, [around, differing, doubted, chosen, revised, provisional].join('|')),
    )
    .map(({ index }) => index);
  const uses = spans.filter(
    ({ type, tokens: own, value }) =>
      type === 'period' ||
      (type === 'measure' && !isBanks && !value.partial) ||
      own.every((token) => words.includes(token)),
  );
  // JODI and the Central Bank are compared for crude oil, whatever oil figure was asked for. And
  // in "did Nigeria produce 1.7 million barrels" the verb is no measure of its own.
  for (const { value, tokens: own } of measures)
    if (isBanks || (!ids.length && isBarrels && value.partial)) words.push(...own);
  // "What is reconciliation?" next to the question is for the glossary, which explains both.
  if (has('what (is|are|does|do) (an? |the )?(reconcil\\w+|provisional|revised)'))
    score = confidence.possible;
  return account(question, { uses, words }).blocking.length
    ? undefined
    : { run, uses, words, score, reason: 'figures themselves' };

  function find(): Answer | undefined {
    if (amount?.unit && another?.unit && !more.length && !ids.length && !period)
      return has('same|equals?|equivalent')
        ? () => equal(amount, another, linksToNamed(question, context), context)
        : undefined;

    const sum = context.data.balances.find(
      ({ total, parts }) =>
        ids.length > 2 &&
        ids.every((it) => it === total || parts.includes(it)) &&
        ids.includes(total),
    );
    if (sum)
      return isOurs && !year && has('add(s|ed)? up|equals?|sum|match') && allows('sum compare')
        ? () => balance(sum, month, context)
        : undefined;

    const { gasSupply } = also;
    if (ids.length === 2 && ids.every((it) => gasSupply.measures.includes(it)))
      return isOurs && !period && allows('compare difference')
        ? () => pair(gasSupply, context)
        : undefined;

    // The guide has some of the news items, with the figure that they gave.
    const isNews = from === 'news' && passagesOn(id ?? 'combined', from, time).length;
    if (view) {
      const isRevised =
        has(revised) &&
        (!has('changed') || has('been|figures?|numbers?|reconciliation')) &&
        (isYesNo || has('why|which|list'));
      // "Is it provisional?" is for the reply with the figure, which says so.
      if (isRevised || has(provisional))
        return isOurs && allows('list difference') && (isRevised || has('why|which|list'))
          ? () => statusOf(view, isRevised ? 'revised' : 'provisional', time, context)
          : undefined;

      const isClaim = isYesNo || has('true|correct|right|says?|said|claim(s|ed)?|really');
      // "Is it true that Nigeria produces 2 million barrels a day?" is about now.
      const isNow = !period && amount?.unit && !has('did|was|were|had|ever');
      const about = month ?? (isNow ? view.latest : undefined);
      if (about && amount && !another && isClaim && allows('')) {
        const { note = '', revisionNote = '' } = view.points.get(about) ?? {};
        const written = formatNumber(amount.value, amount.decimals);
        // "Were 42 rigs active in August 2025?" One file has 41, and another one has 42.
        // The title of that reply has the figures of both publications next to each other.
        const isPair = from === 'report' && pairOf(view, about, context).length === 2;
        if (isNews || isPair || says(note, written))
          return () => differ({ view, time: about, from, isChoice: false }, context);
        // "1.7 million according to JODI" cannot be checked against the figure of NUPRC.
        if (!isOurs) return undefined;
        return says(revisionNote, written)
          ? () => statusOf(view, 'revised', about, context)
          : () => claim(view, about, amount, context);
      }
    }

    // One amount would be left out here without a word, but "two files" has none.
    const isLeftOut = amount && !another && (amount.unit || amount.value !== 2);
    if (
      !allows('compare difference sum list') ||
      others.length ||
      isLeftOut ||
      (!isOurs && has(provisional))
    )
      return undefined;
    const isChoice = has(chosen) && (isYesNo || has('which'));
    const isPlain =
      isChoice ||
      has(`${differing}|${doubted}`) ||
      has('(two|both|another|other) (\\w+ )?(figures|files|counts|numbers|sources|reports)') ||
      // "How many rigs were active in August 2025, 41 or 42?"
      (view && month && another && has('or'));
    // "Oil production in the JODI data": somebody else may have a better answer. "CBN crude" is a
    // series of this site, which is compared when NUPRC is named as well.
    if (!isPlain) score = confidence.likely;
    if (!isPlain && !(from && (id !== 'crude-cbn' || has('nuprc')))) return undefined;
    // The banks are compared for crude oil.
    if (isBanks && id && !/^(combined|crude(-cbn)?)$/.test(id)) return undefined;
    const about = view ?? (isBanks || isNews ? context.measures.get('combined') : undefined);
    if (about) return () => differ({ view: about, time, from, isChoice }, context);
    return !id &&
      !period &&
      !from &&
      has(differing) &&
      has('figures|numbers|data|sources|reports|files')
      ? () => overview(context)
      : undefined;
  }
}
