// The last thing that a refusal offers: where on this site the words of the question stand. It is a
// list of pages, like that of a search, and no answer. closest.ts asks for more and shows more.
import { byId } from '../../shared/by-id.ts';
import { oncePer } from '../../shared/once.ts';
import type { Context, DraftBlock, Entry, TaggedQuestion } from '../contract.ts';
import { isAboutGoods } from '../intents/business.ts';
import { isForOthers } from '../intents/reply.ts';
import { otherStems, saysSomething, splitWords, stemOf, stemsOf } from '../intents/text-words.ts';
import { leansBack, library, union } from '../intents/texts.ts';
import { textsOfRoutes } from '../intents/wording/index.ts';
import { classOf } from '../lexicon/common-words.ts';
import { linkToRecord } from '../respond/links.ts';
import { capital } from '../respond/words.ts';
import { hasWord, spansOf } from '../taggers/span.ts';

/** How much a word counts that is not in the sentence itself, but in one of these. */
const inOther = { name: 0.8, part: 0.5, record: 0.4 };
/** The same for a word that means nearly the same. */
const alike = 0.6;
/** With less, the words in common are chance: in all, and as a part of the question. */
const least = { all: 8, share: 0.4 };
/** So much is enough, however long the question is. */
const strong = 10;
/** Beside a figure many texts have its words, so more of them are needed. */
const leastForFigures = 0.45;
/** A record with less than this part of the best one is left out. */
const close = 0.7;
const most = 3;

interface Text {
  kind: Entry['kind'];
  id: string;
  name: string;
  names: ReadonlySet<string>;
  all: ReadonlySet<string>;
  parts: readonly {
    sentences: readonly string[];
    own: readonly ReadonlySet<string>[];
    all: ReadonlySet<string>;
  }[];
}

/** Places and tables. The other texts are indexed already. */
const others = ({ data }: Context): Text[] =>
  [
    ...data.assets.map((it) => ({
      kind: 'asset' as const,
      id: it.id,
      name: it.name,
      aliases: it.aliases,
      texts: [it.description, it.geography],
    })),
    ...data.tables.map((it) => ({
      kind: 'table' as const,
      id: it.id,
      name: it.title,
      aliases: it.aliases,
      texts: [it.description],
    })),
  ].map(({ kind, id, name, aliases = [], texts }) => {
    const parts = texts.map((text) => {
      const sentences = text.split(/(?<=[.?!]) (?=[\p{Lu}\d“₦])/u);
      const own = sentences.map(stemsOf);
      return { sentences, own, all: union(own) };
    });
    const names = stemsOf([name, ...aliases].join(' ; '));
    return { kind, id, name, names, parts, all: union([names, ...parts.map(({ all }) => all)]) };
  });

const textsIn = oncePer((ctx: Context) => {
  const indexed = [...library(ctx).texts, ...textsOfRoutes(ctx).texts].map((text): Text => ({
    ...text,
    parts: text.parts
      .filter(({ role }) => role !== 'fee')
      .map((part) => ({ ...part, own: part.stems.map(({ own }) => own) })),
  }));
  const texts = [...indexed, ...others(ctx)];
  const found = new Map<string, number>();
  for (const { all } of texts) for (const stem of all) found.set(stem, (found.get(stem) ?? 0) + 1);
  const weight = (stem: string) => Math.log(1 + texts.length / (1 + (found.get(stem) ?? 0)));
  return { texts, found, weight };
});

/** The sentence, with the one before it when it cannot be understood alone: "It does not count." */
const thoughtAt = (sentences: readonly string[], at: number): string =>
  at && leansBack(sentences[at]!) ? `${sentences[at - 1]!} ${sentences[at]!}` : sentences[at]!;

/** Undefined when no page has enough of the words. */
export function nearby(q: TaggedQuestion, ctx: Context): DraftBlock | undefined {
  if (isForOthers(q) || isAboutGoods(q)) return undefined;
  const { texts, found, weight } = textsIn(ctx);
  const wanted = q.tokens
    .filter((it) => saysSomething(it) && classOf(it.text) !== 'free' && it.text.length > 1)
    .filter(({ number = 1000 }) => number >= 1000)
    .flatMap(({ text }) => splitWords(text).map(stemOf));
  const words = [...new Set(wanted)]
    .map((stem) => ({ stem, ways: otherStems.get(stem) ?? [], weight: weight(stem) }))
    .filter(
      ({ stem, ways }) => found.has(stem) || ways.some((way) => way.every((it) => found.has(it))),
    );
  const total = words.reduce((sum, word) => sum + word.weight, 0);
  // A row of signs has hundreds of words, and no subject.
  if (words.length < 2 || words.length > 60) return undefined;

  const valuesIn = (stems: ReadonlySet<string>) =>
    words.map(({ stem, ways }) =>
      stems.has(stem) ? 1 : ways.some((way) => way.every((it) => stems.has(it))) ? alike : 0,
    );
  const isAboutFigures = spansOf(q, 'measure').length > 0;
  const best = new Map<string, { text: Text; score: number; sentence: string }>();
  for (const text of texts) {
    // A field or a business has a part in a national figure only when much of the question is about it.
    const isApart = isAboutFigures && (text.kind === 'asset' || text.kind === 'route');
    const enoughHere = isApart ? strong : least.all;
    const inRecord = valuesIn(text.all);
    const possible = inRecord.reduce<number>(
      (sum, value, at) => sum + value * words[at]!.weight,
      0,
    );
    if (possible < enoughHere) continue;
    const inName = valuesIn(text.names);
    for (const { sentences, own, all } of text.parts) {
      const inPart = valuesIn(all);
      for (const [at, stems] of own.entries()) {
        const inSentence = valuesIn(stems);
        const score = words.reduce(
          (sum, word, index) =>
            sum +
            word.weight *
              Math.max(
                inSentence[index]!,
                inName[index]! * inOther.name,
                inPart[index]! * inOther.part,
                inRecord[index]! * inOther.record,
              ),
          0,
        );
        const key = `${text.kind}/${text.id}`;
        if (score >= enoughHere && score > (best.get(key)?.score ?? 0))
          best.set(key, { text, score, sentence: thoughtAt(sentences, at) });
      }
    }
  }
  const share = total * (isAboutFigures ? leastForFigures : least.share);
  const enough = Math.min(strong, Math.max(least.all, share));
  const [first, ...rest] = [...best.values()].sort((a, b) => b.score - a.score);
  if (!first || first.score < enough) return undefined;
  const asksFigure =
    hasWord(
      q.tokens,
      /^(much|many|costs?|fees?|prices?|pay|charges?|amount|highest|lowest|most)$/,
    ) ||
    (isAboutFigures && q.spans.some(({ type }) => /^(period|operation|unit)$/.test(type)));
  const items = [first, ...rest.filter(({ score }) => score >= first.score * close)]
    .slice(0, most)
    .flatMap(({ text: { kind, id, name }, sentence }) => {
      const link = linkToRecord(kind, id, ctx);
      const route = kind === 'route' ? byId(ctx.data.routes, id) : undefined;
      const page = route ? route.name : capital(name);
      // The number of another case would pass for the answer.
      const isShown = !(asksFigure && /\d/.test(sentence));
      return link ? { text: isShown ? `${page}: ${sentence}` : page, to: link.to } : [];
    });
  return items[0] && { type: 'list', label: 'Pages here with words of your question', items };
}
