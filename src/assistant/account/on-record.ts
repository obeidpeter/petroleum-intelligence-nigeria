// What the site has about the records that a question names, for a refusal. Nobody knows whether it
// answers the question, so it stands below a title that says no answer was found.
import { byId } from '../../shared/by-id.ts';
import { zoneNames } from '../../shared/zones.ts';
import type { Context, Draft, Entry, TaggedQuestion } from '../contract.ts';
import { sayDay } from '../intents/calendar/event-days.ts';
import { inShort } from '../intents/places/facts.ts';
import { prose } from '../respond/blocks.ts';
import { nameFor, recordsIn } from '../respond/links.ts';
import { capital, listOf } from '../respond/words.ts';
import { hasWord, spansOf, wordsOf } from '../taggers/span.ts';

/** With more names than this, the question is about how they go together. */
const most = 2;
/** Of the places in a state so many are named. */
const mostPlaces = 6;

type OnRecord = Required<Pick<Draft, 'title' | 'blocks' | 'cites'>>;

type Told = { text: string; cites?: Draft['cites'] };

const tellers: Partial<
  Record<Entry['kind'], (id: string, ctx: Context, words: string) => Told | undefined>
> = {
  asset(id, { data }) {
    const asset = byId(data.assets, id);
    return asset && { text: `${inShort(asset)} ${asset.description}`, cites: asset.evidence };
  },
  state(id, { data }) {
    const state = byId(data.states, id);
    const places = data.assets.filter(({ states }) => states.includes(id));
    const names = places.slice(0, mostPlaces).map(({ name }) => name);
    const others = places.length - names.length;
    const onMap = listOf([...names, ...(others ? [`${others} more`] : [])]);
    return (
      state && {
        text: [
          `The capital is ${state.capital}. The zone is ${zoneNames[state.zone]}.`,
          ...(names[0] ? [`On the map: ${onMap}.`] : []),
        ].join(' '),
      }
    );
  },
  term(id, { data }) {
    const term = byId(data.glossary, id);
    return term && { text: term.definition, cites: term.cites };
  },
  route(id, { data }) {
    const route = byId(data.routes, id);
    return (
      route && {
        text: `${route.promise} The guide names these permits and registrations: ${route.permits.map(({ title }) => title).join('; ')}.`,
      }
    );
  },
  guide(id, { data }) {
    const section = byId(data.guide, id);
    return (
      section && {
        text: section.summary,
        cites: section.paragraphs.flatMap(({ cites }) => cites),
      }
    );
  },
  event(id, { data, now }, words) {
    const event = byId(data.calendar, id);
    const day =
      event &&
      sayDay(event, undefined, undefined, {
        now,
        words,
        asked: undefined,
        wantsNext: false,
        wantsEnd: false,
        wantsLast: false,
      });
    return event && { text: [event.text, day?.text].join(' '), cites: event.cites };
  },
};

/** Undefined when the question names no record, or too many. */
export function onRecord(q: TaggedQuestion, ctx: Context): OnRecord | undefined {
  const records = recordsIn(q).filter(({ kind }) => kind in tellers);
  // "Natural gas" and "royalty" are terms. Beside a plant or a figure they only say what it is about.
  const places = records.filter(({ kind }) => kind === 'asset' || kind === 'state');
  const isAboutFigure =
    spansOf(q, 'measure').length > 0 &&
    (q.spans.some(({ type }) => /^(period|operation|unit)$/.test(type)) ||
      q.tokens.some(({ number }) => number !== undefined) ||
      hasWord(q.tokens, /^(when|much|many|figures?|total|average|production|sales?)$/));
  const named = places.length || isAboutFigure ? places : records;
  if (!named.length || named.length > most) return undefined;
  const words = wordsOf(q);
  const all = named.flatMap(({ kind, id }) => {
    const own = tellers[kind]?.(id, ctx, words);
    return own ? { ...own, name: nameFor(`${kind}/${id}`, ctx) ?? id } : [];
  });
  // A business route and a term can have the same name.
  const told = all.filter(({ name }, at) => all.findIndex((it) => it.name === name) === at);
  return {
    title: `No exact answer was found, but the site has this about ${listOf(told.map(({ name }) => name))}`,
    blocks: told.map(({ name, text }) => prose(capital(name), text)),
    cites: told.flatMap(({ cites = [] }) => cites),
  };
}
