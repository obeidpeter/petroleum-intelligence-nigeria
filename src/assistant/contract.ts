// The contract of the assistant. The first part is the response, which the page shows and the golden
// suite in tests/golden grades. The second part is what taggers, calculations and intents hand to
// each other. This file holds types only. docs/assistant.md explains how the parts work together.
import type { NamedKindId } from '../shared/kinds.ts';
import type { Measure } from '../shared/measures.ts';
import type { SiteData } from '../shared/types.ts';

export type Kind = 'answer' | 'clarify' | 'not_covered' | 'help' | 'denied';

export interface AskResponse {
  kind: Kind;
  title: string;
  /** How the question was read, in words. */
  interpretation: string;
  query: ParsedQuery;
  blocks: Block[];
  /** How much of the requested span the figures cover. */
  coverage?: Coverage;
  citations: Citation[];
  links: Link[];
  /** Complete questions to choose from. Only for the kind "clarify". */
  options?: Option[];
}

export type Intent =
  | 'series'
  | 'asset'
  | 'route'
  | 'regulator'
  | 'glossary'
  | 'state'
  | 'content'
  | 'reconciliation'
  | 'meta'
  | 'restricted'
  | 'none';

export type Operation =
  | 'latest'
  | 'point'
  | 'compare'
  | 'max'
  | 'min'
  | 'rank'
  | 'mean'
  | 'sum'
  | 'range'
  | 'trend'
  | 'share'
  | 'difference'
  | 'list'
  | 'locate'
  | 'describe'
  | 'define'
  | 'none';

export interface ParsedQuery {
  intent: Intent;
  operation: Operation;
  /** Series ids or derived ids. */
  measures: string[];
  /** Months as YYYY-MM, sorted. */
  periods: string[];
  /**
   * The records the reply is about, as "kind/id": "asset/bonga", "state/rivers", "body/nuprc". The
   * kinds are those of Entry.kind. Two records of different kinds can have the same id.
   */
  entities: string[];
  /** Only for the kind "not_covered": the id of the topic the site does not cover. */
  topic?: string;
}

export type Block =
  | {
      type: 'stat';
      label: string;
      value: number;
      unit: string;
      /** Decimal places to show. Without it, as many as the value has. */
      digits?: number;
      period?: string;
      status?: string;
    }
  | { type: 'text'; label: string; text: string }
  | { type: 'calc'; label: string; text: string; value?: number; unit?: string; digits?: number }
  | { type: 'table'; label: string; columns: Column[]; rows: Cell[][] }
  | { type: 'list'; label: string; items: { text: string; href?: string }[] };

export interface Column {
  label: string;
  /** "text" when left out. A month is written as YYYY-MM and shown in words. */
  kind?: 'text' | 'number' | 'month';
  /** Only for numbers. */
  unit?: string;
  digits?: number;
}

/** Null when there is nothing to show, such as a month without a figure. */
export type Cell = string | number | null;

/** Counts one figure for each month and measure: two measures over six months are twelve. */
export interface Coverage {
  text: string;
  /** Figures found. */
  used: number;
  /** Figures asked for. */
  expected: number;
  /** The months in which at least one measure has no figure, as YYYY-MM. */
  missing: string[];
}

export interface Citation {
  /** The source id. */
  id: string;
  title: string;
  url: string;
  period: string;
  checkedOn: string;
  /** Where in the source, when the records say so: "section 234(1)", "page 4". */
  locators?: string[];
}

export interface Link {
  label: string;
  href: string;
}

export interface Option {
  label: string;
  question: string;
}

// ---------------------------------------------------------------------------------------------
// Below: how the assistant works inside. The page uses only the types above.
//
//   text -> tokens -> spans -> scores -> word accounting -> draft -> response
// ---------------------------------------------------------------------------------------------

/** One word of the question. */
export interface Token {
  /** Its place in the question, from 0. */
  index: number;
  /**
   * The word to compare with: lower case, without accents, with synonyms replaced and misspelt
   * words read. "Naija's" becomes "nigeria".
   */
  text: string;
  /** The word as the visitor wrote it. */
  surface: string;
  /** Where the surface stands in the original question. Tokens made from one word share it. */
  start: number;
  end: number;
  /** The signs between the token before and this one, without spaces: "-", "/" or ",". */
  gap: string;
  /** The value, when the token is a number: 1687710 for "1,687,710". */
  number?: number;
  /** Starts with a capital letter in the original. */
  capitalised: boolean;
  /** Had an apostrophe and s that shows an owner: "NNPC's". */
  possessive: boolean;
  /** Set when the word was misspelt and only one word came close to it. */
  corrected?: Correction;
  /** Set when a misspelt word could be several others. Then `text` is what the visitor wrote. */
  candidates?: readonly string[];
}

export interface Correction {
  /** What the visitor wrote. */
  written: string;
  /** What it was taken for, as it should be shown. */
  read: string;
}

export interface Question {
  /** Exactly what the visitor sent. */
  original: string;
  tokens: readonly Token[];
}

// ---------- Spans: what a tagger recognised ----------

/** What each type of span holds. The type is the singular of the name of its tagger. */
export interface SpanValues {
  measure: MeasureValue;
  period: PeriodValue;
  operation: OperationValue;
  unit: UnitValue;
  place: PlaceValue;
  entity: EntityValue;
  topic: TopicValue;
  question: QuestionValue;
  polarity: PolarityValue;
  smalltalk: SmalltalkValue;
}
export type SpanType = keyof SpanValues;

/** Make one with spanOf() from taggers/span.ts. */
export type Span<Type extends SpanType = SpanType> = {
  [Name in Type]: {
    type: Name;
    value: SpanValues[Name];
    /** The first token, and the one after the last. */
    start: number;
    end: number;
    /**
     * The indexes of the tokens it is made of. There can be gaps: in "how much gas did Nigeria
     * sell locally" the measure is made of "gas", "sell" and "locally".
     */
    tokens: readonly number[];
    /** Those words as the visitor wrote them. */
    surface: string;
    /**
     * From 0 to 1. Below 0.5 the tagger is guessing. An answer that uses nothing but guesses is
     * dropped.
     */
    confidence: number;
    /** The misspelt words in it. The response shows them. */
    resolvedFrom?: readonly Correction[];
    /** An answer may leave it unused, such as "what". Without this, an unused span blocks it. */
    optional?: true;
    /**
     * A name made of ordinary words, such as the glossary term "daily average". It never removes a
     * span that is not transparent, and only a longer proper name removes it. When the answer does
     * not use it, each of its words is looked at for itself.
     */
    transparent?: true;
  };
}[Type];

export interface MeasureValue {
  /**
   * One id when the words name one measure. More when they fit several: then ask which one is
   * meant, or show all of them. An answer about only one of them is dropped.
   */
  ids: readonly string[];
  /** The words are only a part of names, such as "production" or "petrol". The same goes for it. */
  partial?: true;
}

/** engine/months.ts turns a period into months for a given measure. */
export type PeriodValue =
  /**
   * "latest", "current", "now": the latest published month, whichever that is. `shared` is set for
   * "the latest month for which both are available", which is one month for several figures.
   */
  | { form: 'latest'; shared?: true }
  /**
   * So many months before the latest published one: 1 for "the latest month and the month before",
   * 12 for "up from the same month last year".
   */
  | { form: 'before-latest'; months: number }
  /**
   * One calendar month. `relative` is set for "last month" and the like, which count from today, and
   * `because` says which month it is when another figure names it: "when the oil price was highest".
   */
  | { form: 'month'; month: string; relative?: true; because?: string }
  /**
   * Every month from the first to the last, whether published or not. `from: 'first'` starts at the
   * first published month, as in "until June", and `to: 'latest'` ends at the latest one. `label` is
   * set when the words name it otherwise: "Q2 2026", "2025".
   *
   * `because` says how an unclear word was read, such as "through".
   *
   * `ends` has the two times that the words name when they are equally long: the first and the third
   * quarter in "from Q1 to Q3". A change is worked out between these two, and otherwise between the
   * first and the last month. It may leave out the months in the middle.
   */
  | {
      form: 'span';
      from: string;
      to: string;
      label?: string;
      because?: string;
      ends?: readonly [PeriodValue, PeriodValue];
    }
  /** The last few published months: "the last three months". */
  | { form: 'last'; count: number }
  /** "ever", "on record": every published month. */
  | { form: 'all' }
  /**
   * Looks like time and could not be read, or could mean two things. No answer about a figure can
   * come from a question with one. Any other answer may list the words in Score.words when they are
   * not about time after all: "days" in "how many days does a permit take".
   *
   * `finer` is set for a day, a week or another part of a month, for which there are no figures.
   * `month` is then the month it lies in, if that is known. Without a year in the question it is
   * in the past, so it says nothing about a deadline.
   */
  | { form: 'unread'; finer?: true; month?: string };

/**
 * The span holds its own words only, wherever they stand: "which", "month" and "highest" in "in
 * which month was oil the highest". Words between them that belong to nobody are looked at by word
 * accounting. Joining words such as "between" and "and" are free, see lexicon/filler.ts.
 */
export interface OperationValue {
  name:
    | 'compare'
    | 'difference'
    /** The month with the largest change: "biggest drop", "when did it grow the most". */
    | 'largest-change'
    | 'max'
    | 'min'
    | 'rank'
    | 'mean'
    | 'sum'
    /** From the lowest to the highest: "the gap between the highest and the lowest month". */
    | 'range'
    | 'trend'
    | 'share'
    /** How many times as much: "ratio of", "twice", "how many times higher". */
    | 'ratio'
    /** The months above or below a figure: "how many months were above 1.7 million barrels". */
    | 'threshold'
    /** What something is made up of: "breakdown of gas production". */
    | 'parts'
    /** One result for each month, quarter or year: "monthly", "by quarter". See `by`. */
    | 'list'
    /** A calculation the site does not offer, such as a median. It blocks every answer. */
    | 'unsupported';
  /** For rank: 2 for "second highest". */
  place?: number;
  /** For rank: 3 for "top three". Without a place and a count, every month in order. */
  count?: number;
  /** For rank. */
  order?: 'highest' | 'lowest';
  /** For everything that compares: the direction the question assumes. The figures may say otherwise. */
  direction?: 'up' | 'down';
  /** For difference: what to compare with when the question does not name a second month. */
  against?: 'month-before' | 'year-before';
  /** For difference: the change was asked for in percent. */
  percent?: true;
  /**
   * For list: one result for each of these. "Average oil production by quarter" has two spans, an
   * average and this one. Absent for "list the refineries".
   */
  by?: 'month' | 'quarter' | 'year';
  /** For threshold: which side of the limit counts. */
  side?: 'above' | 'below';
  /** For threshold: a month that is equal to the limit counts too, as in "at least". */
  orEqual?: true;
  /**
   * For threshold: the figure as it was written, or the average of the months asked for. The unit is
   * one that src/shared/conversion.ts reads. Without one, the reply has to say how it took the figure.
   */
  limit?: 'average' | { value: number; unit?: string };
  /** For trend: a chart was asked for. */
  chart?: true;
}

/** The unit in which the visitor wants the figure. An amount such as "10 tonnes" is none. */
export interface UnitValue {
  /**
   * The way to write it: "Bscf/d", "million barrels a day". src/shared/conversion.ts reads and
   * converts it. A scale alone, such as "million", keeps the unit of the figure. Absent when the
   * words only say per what: "how much oil per day".
   */
  unit?: string;
  /** "day" for "per day" and "daily", "barrel" for "the price per barrel". Only without a unit. */
  per?: string;
  /**
   * Set for a unit that no figure of the site can be converted to, such as joules. Without it, the
   * unit may still not fit the measure of the question: cooking gas is counted in tonnes, and crude
   * oil can not be. whyNotConverted() in src/shared/conversion.ts tells.
   */
  unsupported?: true;
}

export interface PlaceValue {
  /**
   * "region" is a named part of the country that is not a zone, such as the Niger Delta. "town" is
   * one that the records speak of, see lexicon/towns.ts.
   */
  kind: 'state' | 'town' | 'zone' | 'region' | 'country';
  id: string;
  /** The states in it, or the one a town is in. Empty for another country. */
  states: readonly string[];
}

/**
 * The kinds of record with names of their own that are no measure, state or topic. They come from
 * src/shared/kinds.ts. A body is a regulator, agency or company, see lexicon/bodies.ts.
 */
export type EntityKind = Exclude<NamedKindId, 'measure' | 'state' | 'topic'> | 'body';

export interface EntityValue {
  kind: EntityKind;
  /** More than one when several records of this kind have the name. */
  ids: readonly string[];
}

export interface TopicValue {
  ids: readonly string[];
}

/**
 * "What", "how much", and "which" before a word for a figure only ask, so they are optional. All
 * others say what is asked for.
 */
export interface QuestionValue {
  word:
    | 'what'
    | 'which'
    | 'where'
    | 'when'
    | 'why'
    | 'who'
    | 'how'
    | 'how-much'
    | 'how-many'
    /** "How much is petrol", "how much gas is there": a price or a stock, not a monthly figure. */
    | 'how-much-is'
    /** "What does X mean", "meaning of X", "define X". Never an average. */
    | 'meaning';
}

export interface PolarityValue {
  /** The indexes of the tokens that the negation covers: "November" in "not in November". */
  negates: readonly number[];
}

/** An answer may always leave small talk out, so these spans are optional. */
export interface SmalltalkValue {
  /** `followup` leans on the reply before, which nothing here remembers: "the second one". */
  act: 'greeting' | 'thanks' | 'farewell' | 'capabilities' | 'courtesy' | 'followup';
}

export interface TaggedQuestion extends Question {
  /** In order of their first token. Spans of different types may cover the same words. */
  spans: readonly Span[];
}

// ---------- What the modules are given ----------

export type Role = 'public' | 'reviewer';

/** The same for every question on a day. Never change anything in it. */
export interface Context {
  data: SiteData;
  /** Today, as YYYY-MM-DD. The only clock there is. */
  now: string;
  role: Role;
  lexicon: Lexicon;
  /** Every measure with its figures, by id, in the order to show them. */
  measures: ReadonlyMap<string, SeriesView>;
}

export interface Tagger {
  /**
   * The words the tagger knows, apart from names in the data. A misspelt word can then be read as
   * one of them, and one of them is never taken for a misspelt word. Write them as they should be
   * shown: "June", "highest".
   */
  words?: readonly string[];
  tag(question: Question, ctx: Context): Span[];
  /**
   * Decides between one of this tagger's spans and a span of another tagger over the same words.
   * Without a decision the span with more words stays, and both stay when they are equally long.
   */
  settle?(own: Span, rival: Span, question: Question, ctx: Context): 'own' | 'rival' | undefined;
}

export interface Score {
  /** From 0 to 1. Use the steps in intents/confidence.ts, so that modules can be compared. */
  score: number;
  /** For people who debug: why this intent fits. */
  reason: string;
  /**
   * The spans that the answer takes into account. This is a promise: every other word is treated as
   * not understood. Do not list a span that the answer ignores. For measures and periods the
   * promise is checked against the draft, see intents/promise.ts.
   */
  uses: readonly Span[];
  /** Indexes of further words that the intent understands without a tagger. */
  words?: readonly number[];
  /**
   * A word that nobody understood, or a name that the intent does not use, only gets a mention.
   * Without this, every such word stops the reply. Time, calculations and question words that the
   * intent does not use, such as "why" and "how much", stop a loose reply too. It has no effect on
   * a reply with figures, whatever they are about: a measure, a result, a "stat" or "calc" block,
   * or a table with a column of numbers.
   */
  loose?: true;
}

export interface IntentModule {
  /** Decides between equal scores: the higher number wins. docs/assistant.md lists the numbers. */
  priority: number;
  /** Like Tagger.words. */
  words?: readonly string[];
  /** Null when the question is not for this intent. */
  score(question: TaggedQuestion, ctx: Context): Score | null;
  /** Null when it cannot reply after all. Then the next intent is asked. */
  run(question: TaggedQuestion, ctx: Context): Draft | null;
  /** It is asked only when no other intent has an answer. */
  speaksLast?: boolean;
}

/** What an intent hands to respond/, which checks it and makes the response. */
export interface Draft {
  kind: Kind;
  title: string;
  /** How the question was read, as one sentence. Make it with the helpers in respond/words.ts. */
  reading: string;
  query: ParsedQuery;
  blocks?: DraftBlock[];
  /**
   * The calculations behind the figures. The coverage line, the statuses, the notes on months and
   * on method, and the citations come from them. An answer about a measure cannot do without.
   */
  results?: readonly Calculation[];
  /** The sources of everything that is not in the results, in the form that records have. */
  cites?: readonly { source: string; locator?: string | undefined }[];
  /** Links as data/ writes them: "map/bonny" or an https address. */
  links?: readonly { label: string; to: string }[];
  /** Only for "clarify": at least two complete questions. */
  options?: readonly Option[];
  /** In the place of those in the score, for an intent that knows them only with the reply. */
  uses?: readonly Span[];
  words?: readonly number[];
}

/** Like Block, with links the way data/ writes them. respond/ checks and converts them. */
export type DraftBlock =
  | Exclude<Block, { type: 'list' }>
  | { type: 'list'; label: string; items: readonly { text: string; to?: string | undefined }[] };

// ---------- Figures and calculations ----------

export type PublishedStatus = 'reported' | 'provisional' | 'revised';

/** One published figure. */
export interface Point {
  /** YYYY-MM. */
  month: string;
  value: number;
  status: PublishedStatus;
  sources: readonly string[];
  note?: string;
  revisionNote?: string;
}

/** A measure with quick access to its figures. */
export interface SeriesView {
  measure: Measure;
  /** The published months in order. */
  months: readonly string[];
  points: ReadonlyMap<string, Point>;
  first?: string;
  latest?: string;
}

/** The result of every function in engine/. */
export interface Calculation {
  /** The measures it was worked out from. */
  measures: readonly string[];
  /** Null when there is no result. `refusal` then says why. */
  value: number | null;
  unit: string;
  /** Decimal places to show. */
  digits: number;
  /** The months asked for, in order. */
  asked: readonly string[];
  /** Those with a figure that went into the result. */
  used: readonly string[];
  /** Those without a figure. */
  missing: readonly string[];
  /**
   * When the value is that of certain months, such as the highest: those. The reply then has the
   * notes on them and only counts the notes on the others.
   */
  months?: readonly string[];
  /** The figures that went into it, in order of month. */
  points: readonly Point[];
  /** The statuses that occur among them. */
  statuses: readonly PublishedStatus[];
  /** Whole sentences on the method, such as how an average was weighted. The response shows them. */
  notes: readonly string[];
  /** Why there is no value, as a whole sentence. */
  refusal?: string;
}

// ---------- Names ----------

/** A name in the data and the record it belongs to. */
export interface Entry {
  kind: NamedKindId | 'body';
  id: string;
  /** The words of the name, as Token.text. */
  words: readonly string[];
  /**
   * Where it comes from. "short" is the name of a map record without the part in brackets, so
   * others may share it: "Afam Power Station" for "Afam Power Station (I to V)". An id is a weaker
   * sign than a name.
   */
  by: 'name' | 'alias' | 'short' | 'id';
}

/** Names found at one place in the question. */
export interface Match {
  start: number;
  end: number;
  /** Every record with this name. Several records of one kind mean that the name is ambiguous. */
  entries: readonly Entry[];
}

export interface Lexicon {
  /** Every name of these kinds in the question, at every length. Longer ones come first. */
  find(question: Question, kinds: readonly Entry['kind'][]): Match[];
  /** Every name of these kinds in the data. */
  entries(kind: Entry['kind']): readonly Entry[];
  /** Regulators, companies and agencies. See lexicon/bodies.ts. */
  bodies: ReadonlyMap<string, Body>;
  /** True for any word that is not a spelling mistake as far as the site can tell. */
  isKnown(word: string): boolean;
  /** What an unknown word may be: the closest words, all equally close. */
  closest(word: string): readonly string[];
  /** The way to show a word: "June" for "june". */
  display(word: string): string;
}

/** An institution or publisher: one record made from the glossary and the source register. */
export interface Body {
  id: string;
  name: string;
  aliases: readonly string[];
  /** The glossary term about it. */
  term?: string;
  /** The ids of the sources it published. */
  sources: readonly string[];
}
