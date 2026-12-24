// Questions about the site that its data answers: the latest month, how often a source comes out,
// where a figure comes from, how to download it, and what changed.
import { formatDate } from '../../../shared/format.ts';
import { formatPeriod } from '../../../shared/periods.ts';
import type { Context, DraftBlock, TaggedQuestion } from '../../contract.ts';
import { newest, point } from '../../engine/index.ts';
import { linkToRecord } from '../../respond/links.ts';
import { quote } from '../../respond/quote.ts';
import { listOf, nameInText, capital } from '../../respond/words.ts';
import { spansOf, tokensOf } from '../../taggers/span.ts';
import { unique } from '../../../shared/unique.ts';
import { oneOf, saidIn, type Said } from '../subject-words.ts';
import {
  asView,
  siteBlock,
  citing,
  mainSources,
  mainViews,
  publisherOf,
  publishersOf,
  sourceIn,
  sourceOf,
  type SiteReply,
  type View,
} from './reply.ts';

/** The section that describes a known problem with the figures of a source. */
const problems: Readonly<Record<string, string>> = {
  oil: 'methods-oil/2 ',
  gas: 'methods-gas/2 ',
  'nmdpra-monthly-factsheet': 'methods-fuel-supply/2 ',
  'cbn-crude-oil-price': 'methods-crude-price/1 ',
};

/** What people call the two main figures. */
const spokenNames: Readonly<Record<string, string>> = { combined: 'oil', gas: 'gas' };
const spokenName = ({ measure }: View): string => spokenNames[measure.id] ?? nameInText(measure);

/** "What is oil production" asks for the figure, and "what is the oil data" for what is here. */
const dataWords = oneOf(
  'data dataset figure number statistic information series document file report unit month',
);
const recentWords = oneOf(
  'last latest newest recent recently current up date update fresh old stop end',
);
const startWords = oneOf('back start begin cover period far year available run goes');
const monthWords = oneOf('most far run goes month check published out come');
const oftenWords = oneOf(
  'often frequently regularly frequency weekly monthly daily quarterly next',
);
const releaseWords = oneOf(
  'publish release update refresh come data figure many time will out again month new or every check',
);
/** "Next month" alone asks what a figure will be, and not when the file comes out. */
const isAboutRelease = /^(?!.*\bnext\b)|\b(publish|releas|updat|refresh|com(e|ing)\b)/;
const trustWords = oneOf(
  'accurate accuracy reliable reliability trust correct sure true verify right believe provisional',
);
const origin =
  /\b(sources?|origin|document|file|publish\w*|release[sd]?|compiles?|come from)\b|\b(who|where|wh\w+ body)\b.*\b(get|got|see|gives?|gave|find|from|provide[sd]?)\b|\bfrom\b/;
const originWords = oneOf(
  'source origin document file report publish release compile come from get got gave give given provide taken obtain see unit find use body agency official monthly',
);
const fileWords = oneOf('download export csv excel spreadsheet xls xlsx json api');
const filesToo = oneOf('file format offer full raw into as save table chart');
const isChange = /\b(changed|changes|new|corrected|corrections|added)\b/;
const changeWords = oneOf(
  'changed new corrected corrections added recently latest recent last since update tell about',
);

const aFile = (what: string) => ({
  knows: [fileWords, filesToo],
  title: `Yes. ${what}, listed in the data catalogue`,
  reading: 'How to download the figures.',
  after: [
    siteBlock(
      'Files',
      'CSV opens in Excel and other spreadsheets. The same data is there as JSON for programs.',
    ),
    siteBlock(
      'Before you use them elsewhere',
      'The terms of each publisher apply. The page of each source says what was found.',
    ),
  ],
  links: [{ label: 'Open the data catalogue', to: 'catalogue' }],
});

export function aboutFigures(q: TaggedQuestion, ctx: Context): SiteReply[] {
  const measured = spansOf(q, 'measure');
  if (!measured.length) return aboutSite(saidIn(q), ctx);
  const views = unique(
    measured.map(({ value: { ids } }) =>
      asView(
        ctx.measures.get(
          ids.includes('combined') ? 'combined' : ids.length === 1 ? (ids[0] ?? '') : '',
        ),
      ),
    ),
  );
  const [view, other, ...more] = views;
  if (!view || more.length || (views.length === 2 && !other)) return [];
  // The words of the name are not looked at: "gas exports" does not ask for a file.
  const tokens = tokensOf(measured);
  const said = saidIn(q, new Map(tokens.map((token) => [token, '#'])));
  const replies = other ? twoFigures(said, view, other, ctx) : oneFigure(said, view, ctx);
  // "In the last five years or so": no reply with a figure passes over a time that was not read.
  const isUnread = spansOf(q, 'period').some(({ value }) => value.form === 'unread');
  return replies.flatMap((reply) => (reply.results && isUnread ? [] : { ...reply, tokens }));
}

const releases = (id: string, ctx: Context): DraftBlock[] => {
  const { shortLabel, published, frequency } = sourceOf(id, ctx) ?? {};
  const facts = [published, frequency].flatMap((text) => text?.replace(/\.?$/, '.') ?? []);
  return shortLabel ? [siteBlock(shortLabel, facts.join(' '))] : [];
};

function oneFigure({ has, text }: Said, view: View, ctx: Context): SiteReply[] {
  const { measure } = view;
  const id = sourceIn(view);
  const source = sourceOf(id, ctx);
  if (!source) return [];
  const { frequency, shortLabel, gaps, units, method } = source;
  const publisher = publisherOf(id, ctx);
  const name = nameInText(measure);
  const figures = `The figures for ${name}`;
  const [from, to] = [formatPeriod(view.first), formatPeriod(view.latest)];
  const shared = {
    cites: citing([id]),
    links: [
      linkToRecord('measure', measure.id, ctx) ?? [],
      { label: `About this source: ${shortLabel}`, to: `sources/${id}` },
    ].flat(),
  };
  const hasData = has(dataWords);
  const asksStart =
    /\b(back|period|years?|cover)\b/.test(text) || (hasData && has(oneOf('start begin')));
  const replies: SiteReply[] = [];

  if (has(oftenWords) && has(releaseWords) && isAboutRelease.test(text) && frequency) {
    const [first = ''] = frequency.split('.');
    replies.push({
      knows: [oftenWords, releaseWords],
      title: `${/\b(when|next)\b/.test(text) ? 'No date is given for the next figures. ' : ''}${shortLabel}: ${first.slice(0, 1).toLowerCase()}${first.slice(1)}`,
      reading: `How often figures for ${name} are published.`,
      after: releases(id, ctx),
    });
  }
  if (
    asksStart ||
    (has(recentWords, oneOf('far')) &&
      // "How far, what is condensate" greets.
      (hasData || /\b(when|updated?|far(?! w)|stops?|ends?)\b/.test(text)) &&
      // "The month that just ended" asks for its figure.
      // And "when will Nigeria stop flaring" is not about the file.
      !/\bended\b|\b(will|should|must|to) (\w+ ){0,3}(stop|end)\b/.test(text))
  )
    replies.push({
      knows: asksStart ? [startWords] : [recentWords, monthWords],
      title: asksStart
        ? `${figures} run from ${from} to ${to}`
        : `${figures} run to ${to}, the latest published month`,
      reading: `The months that the site has for ${name}.`,
      query: {
        measures: [measure.id],
        periods: asksStart ? [view.first, view.latest] : [view.latest],
      },
      after: [...releases(id, ctx), siteBlock('The next month', 'This site gives no date for it.')],
      results: [...(asksStart ? [point(view, view.first)] : []), newest(view)],
    });
  if (has(trustWords)) {
    const { status } = view.points.get(view.latest) ?? {};
    const isOpen = [...view.points.values()].some((item) => item.status !== 'reported');
    replies.push({
      knows: [trustWords, oneOf('final about or rely check')],
      from: `${problems[id] ?? ''}about-checking/3`,
      title: `${figures} are copied from ${publisher}${isOpen ? ', which may still change them' : ' without changes'}`,
      reading: `How far to rely on the figures for ${name}.`,
      before: [
        siteBlock(
          'Status',
          `The figure for ${to} is ${status}. A provisional figure is expected to change, and a later report can change any other.`,
        ),
        ...(gaps ? [siteBlock('What the source leaves open', gaps)] : []),
      ],
    });
  }
  // "Do we export crude" is about the oil, and "can I export the data" about its figures.
  if (has(fileWords) && (hasData || !/^[^.]*\bexport(?! (it|them))/.test(text)))
    replies.push(aFile(`${figures} are in a CSV file`));
  if (origin.test(text) && (hasData || /source|publish|who/.test(text)))
    replies.push({
      knows: [originWords],
      title: `${figures} come from ${publisher}`,
      reading: `The source of the figures for ${name}.`,
      after: [
        siteBlock('Document', [source.title, source.period].filter(Boolean).join('. Period: ')),
        siteBlock('Published', source.published),
        ...(units ? [siteBlock('Unit in the document', units)] : []),
        ...(method ? [siteBlock('What this site takes from it', method)] : []),
      ],
    });
  // "How often does NUPRC publish" names the publisher.
  return replies.map((reply) => ({
    ...shared,
    ...reply,
    knows: [...reply.knows, oneOf(publisher.toLowerCase())],
  }));
}

/** "Why does the gas data stop earlier than the oil data?" */
function twoFigures({ has }: Said, one: View, other: View, ctx: Context): SiteReply[] {
  const [early, late] = one.latest < other.latest ? [one, other] : [other, one];
  const later = oneOf('behind earlier later old older newer stop');
  if (!has(later) || early.latest === late.latest) return [];
  const ids = [early, late].map(sourceIn);
  return [
    {
      knows: [later, recentWords, oneOf('new than pass more less late run not far as')],
      title: `${capital(spokenName(early))} stops at ${formatPeriod(early.latest)} and ${spokenName(late)} at ${formatPeriod(late.latest)}, because their files come out at different times`,
      reading: `The latest month of ${nameInText(early.measure)} and of ${nameInText(late.measure)}.`,
      after: ids.flatMap((id) => releases(id, ctx)),
      links: [early, late].flatMap(({ measure }) => linkToRecord('measure', measure.id, ctx) ?? []),
      cites: citing(ids),
    },
  ];
}

function aboutSite({ text, has }: Said, ctx: Context): SiteReply[] {
  const { data } = ctx;
  const checked = formatDate(data.site.checkedOn);
  const main = mainViews(ctx);
  const ids = mainSources(ctx);
  const cites = citing(ids);
  const links = [{ label: 'See all changes', to: 'changes' }];
  const replies: SiteReply[] = [];

  const shown = data.changes.slice(0, 5);
  if (isChange.test(text) && text !== 'what changed' && shown[0]) {
    const sources = shown.flatMap(({ links: own = [] }) =>
      own.flatMap((to) => (to.startsWith('sources/') ? [to.slice(8)] : [])),
    );
    replies.push({
      knows: [changeWords],
      title: `The last changes are of ${formatDate(shown[0].date)}`,
      reading: 'What changed on this site.',
      query: { operation: 'list' },
      after: [
        {
          type: 'list',
          label: `The newest ${shown.length} of ${data.changes.length}`,
          items: shown.map(({ date, title, text: what, links: [to] = [] }) => ({
            text: `${formatDate(date)}: ${title}. ${what}`,
            to,
          })),
        },
      ],
      links,
      cites: sources.length ? citing(sources) : cites,
    });
  }
  if ((has(oftenWords) || /\bwhen will\b/.test(text)) && has(releaseWords))
    replies.push({
      knows: [oftenWords, releaseWords],
      title: `This site gives no timetable for its updates. The last check was on ${checked}`,
      reading: 'How often this site is updated.',
      after: ids.flatMap((id) => releases(id, ctx)),
      links,
      cites,
    });
  if (has(recentWords)) {
    const known = Object.keys(spokenNames).flatMap((id) => asView(ctx.measures.get(id)) ?? []);
    const lead = (known.length > 1 ? known : main).slice(0, 2);
    const runs = lead.map(
      (view, at) => `${spokenName(view)}${at ? '' : ' runs'} to ${formatPeriod(view.latest)}`,
    );
    replies.push({
      knows: [recentWords, monthWords],
      title: `Last checked on ${checked}: ${runs.join(', ')}`,
      reading: 'How recent the figures on this site are.',
      after: [
        {
          type: 'table',
          label: 'The latest published month',
          columns: [
            { label: 'Figure', kind: 'text' },
            { label: 'Latest month', kind: 'month' },
            { label: 'Status', kind: 'text' },
          ],
          rows: main.map(({ measure, points, latest: month }) => [
            measure.name,
            month,
            points.get(month)?.status ?? '',
          ]),
        },
      ],
      links,
      cites,
    });
  }
  if (has(fileWords))
    replies.push({ ...aFile('Each series and each table is in a CSV file'), cites });
  if (origin.test(text) && !/\bget this\b/.test(text) && has(oneOf('source'), dataWords)) {
    const all = unique(data.series.map(({ source }) => source));
    const prices = quote('about-reuse/3', ctx);
    replies.push({
      knows: [originWords],
      title: `The monthly figures come from ${listOf(publishersOf(all, ctx))}`,
      reading: 'The sources of this site.',
      query: { operation: 'list' },
      after: [
        {
          type: 'list',
          label: 'Main sources',
          items: all.map((id) => ({
            text: `${publisherOf(id, ctx)}: ${sourceOf(id, ctx)?.title}`,
            to: `sources/${id}`,
          })),
        },
        ...(prices ? [siteBlock('Prices from NBS', prices.text)] : []),
      ],
      links: [{ label: `See all ${data.sources.length} sources`, to: 'sources' }],
      cites: citing(all),
    });
  }
  if (
    /\b(what|which)\b/.test(text) &&
    has(dataWords, oneOf('site website page platform assistant cover here'))
  )
    replies.push({
      knows: [oneOf('cover find show contain hold kind type offer available inside about see')],
      from: 'about-coverage/1-2',
      title:
        'National figures on oil, gas, rigs and fuel supply, a map, business routes and guides to the rules',
      reading: 'What this site covers.',
      query: { operation: 'list' },
      before: [
        {
          type: 'list',
          label: 'The main figures, by month',
          items: main.map(({ measure }) => ({ text: measure.name, to: `explore/${measure.id}` })),
        },
      ],
      links: [{ label: 'See all figures', to: 'explore' }],
      cites,
    });
  return replies;
}
