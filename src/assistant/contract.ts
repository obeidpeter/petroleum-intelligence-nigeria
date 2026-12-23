// The contract of the assistant. The first part is the response, which the page shows and the golden
// suite in tests/golden grades. The second part is what taggers, calculations and intents hand to
// each other. This file holds types only. docs/assistant.md explains how the parts work together.
//
// The first assistant in legacy/ returns the Answer type from src/shared/types.ts instead.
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
  /** Ids of assets, routes, states, regulators, glossary terms or content. */
  entities: string[];
  /** Only for the kind "not_covered": the id of the topic the site does not cover. */
  topic?: string;
}

export type Block =
  | { type: 'stat'; label: string; value: number; unit: string; period?: string; status?: string }
  | { type: 'text'; label: string; text: string }
  | { type: 'calc'; label: string; text: string; value?: number; unit?: string }
  | { type: 'table'; label: string; columns: string[]; rows: (string | number | null)[][] }
  | { type: 'list'; label: string; items: { text: string; href?: string }[] };

export interface Coverage {
  text: string;
  /** Months with a figure. */
  used: number;
  /** Months in the requested span. */
  expected: number;
  /** The months without a figure, as YYYY-MM. */
  missing: string[];
}

export interface Citation {
  /** The source id. */
  id: string;
  title: string;
  url: string;
  period: string;
  checkedOn: string;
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

/** What each type of span holds. The type is the name of its tagger without the s at the end. */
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
  /** "latest", "current", "now": the latest published month, whichever that is. */
  | { form: 'latest' }
  /** One calendar month. `relative` is set for "last month" and the like, which count from today. */
  | { form: 'month'; month: string; relative?: true }
  /**
   * Every month from the first to the last, whether published or not. `to: 'latest'` means up to
   * the latest published month. `label` is set when the words name it otherwise: "Q2 2026", "2025".
   */
  | { form: 'span'; from: string; to: string; label?: string }
  /** The last few published months: "the last three months". */
  | { form: 'last'; count: number }
  /** "ever", "on record": every published month. */
  | { form: 'all' }
  /** Looks like time and could not be read. No answer can come from a question with one. */
  | { form: 'unread' };

/** The span covers every word that belongs to it, as in "which month had the highest". */
export interface OperationValue {
  name:
    | 'compare'
    | 'difference'
    | 'max'
    | 'min'
    | 'rank'
    | 'mean'
    | 'sum'
    | 'range'
    | 'trend'
    | 'share'
    | 'list'
    /** A calculation the site does not offer, such as a median. It blocks every answer. */
    | 'unsupported';
  /** For rank: 2 for "second highest". */
  place?: number;
  /** For rank: 3 for "top three". */
  count?: number;
  /** For rank. */
  order?: 'highest' | 'lowest';
  /** For difference and trend: the direction the question assumes. The figures may say otherwise. */
  direction?: 'up' | 'down';
  /** For difference: what to compare with when the question does not name a second month. */
  against?: 'month-before' | 'year-before';
  /** For difference: the change was asked for in percent. */
  percent?: true;
}

/** The unit in which the visitor wants the figure. */
export interface UnitValue {
  /** The way to write it: "Bscf/d", "million barrels a day". */
  unit: string;
  /** Set for a unit that no figure here can be converted to, such as tonnes of crude oil. */
  unsupported?: true;
}

export interface PlaceValue {
  /** "region" is a named part of the country that is not a zone, such as the Niger Delta. */
  kind: 'state' | 'zone' | 'region' | 'country';
  id: string;
  /** The states in it. Empty for another country. */
  states: readonly string[];
}

/** The kinds of record with names of their own. */
export type EntityKind =
  'asset' | 'layer' | 'route' | 'body' | 'term' | 'guide' | 'event' | 'block' | 'table';

export interface EntityValue {
  kind: EntityKind;
  /** More than one when several records of this kind have the name. */
  ids: readonly string[];
}

export interface TopicValue {
  ids: readonly string[];
}

/** Mark the words that only ask, such as "what is", as optional. "Why" and "where" are not. */
export interface QuestionValue {
  word: 'what' | 'which' | 'where' | 'when' | 'why' | 'who' | 'how' | 'how-much' | 'how-many';
}

export interface PolarityValue {
  /** The indexes of the tokens that the negation covers: "November" in "not in November". */
  negates: readonly number[];
}

export interface SmalltalkValue {
  act: 'greeting' | 'thanks' | 'farewell' | 'capabilities' | 'courtesy';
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
  tag(question: Question, context: Context): Span[];
  /**
   * Decides between one of this tagger's spans and a span of another tagger over the same words.
   * Without a decision the span with more words stays, and both stay when they are equally long.
   */
  settle?(
    own: Span,
    rival: Span,
    question: Question,
    context: Context,
  ): 'own' | 'rival' | undefined;
}

export interface Score {
  /** From 0 to 1. Use the steps in intents/confidence.ts, so that modules can be compared. */
  score: number;
  /** For people who debug: why this intent fits. */
  reason: string;
  /**
   * The spans that the answer takes into account. This is a promise: every other word is treated as
   * not understood. Do not list a span that the answer ignores.
   */
  uses: readonly Span[];
  /** Indexes of further words that the intent understands without a tagger. */
  words?: readonly number[];
  /**
   * The answer gives no figure from a measure, so a word nobody understood only gets a mention.
   * Without this, such a word can stop the answer.
   */
  loose?: true;
}

export interface IntentModule {
  /** Decides between equal scores: the higher number wins. docs/assistant.md lists the numbers. */
  priority: number;
  /** Like Tagger.words. */
  words?: readonly string[];
  /** Null when the question is not for this intent. */
  score(question: TaggedQuestion, context: Context): Score | null;
  /** Null when it cannot reply after all. Then the next intent is asked. */
  run(question: TaggedQuestion, context: Context): Draft | null;
}

/** What an intent hands to respond/, which checks it and makes the response. */
export interface Draft {
  kind: Kind;
  title: string;
  /** How the question was read, as one sentence. Make it with the helpers in respond/words.ts. */
  reading: string;
  query: ParsedQuery;
  blocks?: Block[];
  /**
   * The calculations behind the figures. The coverage line, the statuses, the notes on method and
   * the citations come from them. An answer about a measure cannot do without.
   */
  results?: readonly Calculation[];
  /** Ids of the sources of everything that is not in the results. */
  cites?: readonly string[];
  /** Links as data/ writes them: "map/bonny" or an https address. */
  links?: readonly { label: string; to: string }[];
  /** Only for "clarify": at least two complete questions. */
  options?: readonly Option[];
}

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
  kind: EntityKind | 'measure' | 'state' | 'topic';
  id: string;
  /** The words of the name, as Token.text. */
  words: readonly string[];
  /** Where it comes from. An id is a weaker sign than a name. */
  by: 'name' | 'alias' | 'id';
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
