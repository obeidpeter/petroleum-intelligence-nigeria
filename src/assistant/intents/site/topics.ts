// Questions about the site itself that its pages answer: the first line of the answer, where the
// text is, and the words that ask for it. The first topic that fits and leaves no word out replies.
import type { Context } from '../../contract.ts';
import { fromQuotes, quotes } from '../../respond/quote.ts';
import { newest } from '../../engine/index.ts';
import { listOf, nameInText } from '../../respond/words.ts';
import { fitsTo, type Cue, type Said } from '../subject-words.ts';
import { asView, siteBlock, citing, mainSources, publishersOf, type SiteReply } from './reply.ts';

export interface SiteTopic extends Cue {
  /** The answer in one line. */
  title: string;
  /** Addresses for respond/quote.ts. */
  from: string;
  /** Questions that are answered with "No. " before the title. */
  no?: RegExp;
  /** Sources to name when the texts have none. */
  cites?: string;
  /** The figure that it is about. */
  about?: string;
  /** No page says it, and the title says so. */
  isUnsaid?: true;
  /** A note in data/site.json that comes before the texts. */
  note?: 'mapCoverage' | 'routeEstimates';
}

const yesOrNo = /^(is|are|na|does|do|can|should)\b/;
const sideBySide =
  'compare different differ difference match agree same high higher low lower less more above below gap versus than';

const independence = {
  from: 'about-independence/0-1',
  asks: [
    'official government govt federal own owner run build built behind made create operate belong get part affiliated independent developer author',
    'site website page you your platform assistant',
  ],
  knows: 'agency company ministry approved state nuprc nmdpra nnpc mpr ncdmb nosdra neiti cbn nbs',
};

export const siteTopics: readonly SiteTopic[] = [
  {
    title: 'This site has no contact address, so it cannot take reports of mistakes',
    from: 'about-corrections/0-3',
    asks: ['mistake error wrong incorrect correct typo bug'],
    // "Oil production for wrong figure" asks for production.
    test: /(?<!\bfor )(mistake|error|wrong|incorrect|typo|bug|(no|not) correct|correct (your|the|this|a)\b)/,
    knows:
      '# think find found see saw seen spot notice report tell inform look seem no not someone about',
  },
  {
    title: 'This site has no public contact address',
    from: 'about-corrections/0-1',
    asks: ['contact email mail phone telephone whatsapp reach speak talk'],
    knows: 'address line someone somebody person human call detail owner team',
  },
  {
    title: 'Nothing on this site is legal, tax or investment advice',
    from: 'about-no-advice/0-2',
    asks: ['advice', 'legal tax investment financial professional'],
    knows: 'give rely use as trust offer',
    no: yesOrNo,
    cites: 'pia-2021',
  },
  {
    ...independence,
    title:
      'The pages of this site do not name its owner. They say that it is independent and not an official publication',
    // "Who get this site" is the owner in Nigerian English. "Who do you get your data from" is not.
    test: /^(na )?who\b(?!.*\bget\b(?! this (site|website)$))/,
  },
  {
    ...independence,
    title: 'This site is independent and not an official publication',
    test: /^(?!.*\bget\b(?! this (site|website)$))(is|are|na|does|do|what)\b/,
    no: yesOrNo,
  },
  {
    ...independence,
    title:
      'The pages of this site do not say who pays for it. They say that it is independent and not an official publication',
    isUnsaid: true,
    asks: [
      'pay fund finance sponsor money funder sponsorship',
      'site website page you platform app',
    ],
    test: /^(?!.*\b(i|we|my|tax|royalt\w*|levy|fees?|rent)\b)(na |so |but )?(who|which|where|how|is|are|do|does)\b/,
    knows: 'behind this company from come get make run',
  },
  {
    title:
      'The pages of this site do not say what is kept of a question. The assistant looks up the records of this site',
    isUnsaid: true,
    from: 'about-purpose/2',
    asks: [
      'data question information privacy private search history chat',
      'sell safe safety secure private privacy save saved keep store stored track collect record recorded policy',
    ],
    test: /\b(my|our|me|privacy)\b/,
    knows: 'site website you here this personal use sell share',
  },
  {
    title: 'The pages of this site name no app and no price for using it',
    isUnsaid: true,
    from: 'about-purpose/0',
    asks: [
      'app pay android iphone download install free subscription subscribe account login sign register',
    ],
    test: /^(is|na) (it|this|the|this (site|website|app|assistant)|the (site|website|app|assistant)|your (site|app)) free( to use| of charge)?$|\b(have|has|is there|get|download|install) (an? |the |your |any )*((mobile|phone|android|iphone) )?app\b|\b(pay|subscribe|register|sign up|log ?in|account) (to|for|before)( \w+)? (use|using|this (site|website|assistant|app))\b/,
    knows: 'pay up in this site website assistant use phone mobile play store before charge log',
  },
  {
    title:
      'Each publisher sets the terms for its own figures. To cite one, name the publisher and its document first',
    from: 'about-reuse/0 about-citing/0-3 about-reuse/1-4',
    asks: ['cite citation reference credit', 'use reuse copy share allowed permission'],
    test: /^(can|may|could|fit|is|are|am)\b/,
    knows: '# thesis project essay report article paper research school',
  },
  {
    title: 'Name the publisher and its document first, then this site and the day you opened it',
    from: 'about-citing/0-3',
    asks: ['cite citation reference quote credit bibliography'],
    test: /^(?!.*\b(cost|price))/,
    knows:
      '# properly correctly project thesis essay report article paper research school assignment style apa use as',
  },
  {
    title: 'It depends on the publisher, because each one sets the terms for its own figures',
    from: 'about-reuse/0-4',
    asks: [
      'reuse republish publish copyright licence terms allowed permission use share copy print sell',
    ],
    test: /^(?!.*\b(boundar|(my|our) (personal )?(data|information)\b))(can|may|fit|could|am|are|is|do|what)\b/,
    knows:
      '# licensed condition permitted free put under open commercial commercially chart map newspaper blog article book report project thesis paper research app presentation video school business',
  },
  {
    title:
      'The assistant is a program that looks up the records of this site. It does not search the web',
    from: 'about-purpose/2',
    asks: ['internet web google ai robot bot assistant human answers'],
    knows: 'search look up artificial intelligence person real use question find work online come',
  },
  {
    title: 'The documents do not explain why the monthly file has 36.0% more condensate for 2025',
    from: 'methods-oil/2-3',
    asks: ['condensate', '2025 report', sideBySide],
    knows: 'annual nuprc not monthly file table between year reconciled',
  },
  {
    title: 'Domestic gas sales do not measure how much gas is used in Nigeria',
    from: 'methods-gas/4',
    asks: ['domestic', 'consume consumed consumption demand use used need needs usage', 'gas'],
    test: /^(is|are|do|does|can|why)\b/,
    knows: 'sale sales tell show mean measure same total all amount actual real nigeria nigerian',
    no: /^(is|are|do|does|can)\b/,
    about: 'domestic',
    cites: 'gas',
  },
  {
    title: 'Recent oil spill records are incomplete',
    from: 'methods-oil-spills/1 methods-oil-spills/0',
    asks: ['spill spillage', 'complete incomplete full reliable accurate correct missing date'],
    knows: 'oil up 2020 2021 2022 2023 2024 2025 2026 nosdra monitor recent',
    no: /^(is|are)\b(?!.*\b(incomplete|missing)\b)/,
  },
  {
    title:
      'The Central Bank’s export column is production less exactly 0.45 million barrels a day, not a measurement',
    from: 'methods-comparison/4',
    asks: ['cbn', 'export', 'why 0.45 show'],
    knows: `${sideBySide} crude oil production always equal not use minus million barrels day column table`,
  },
  {
    title: 'The Central Bank’s figures equal NUPRC’s, and JODI’s are close to them',
    from: 'methods-comparison/1-3',
    asks: ['jodi cbn', sideBySide],
    knows: 'nuprc oil crude production between not',
  },
  {
    title: 'Daily rates are averaged by days, and everything else is the simple mean of the months',
    from: 'methods-averages/0-1 methods-averages/4',
    asks: ['average mean'],
    test: /\baverag\w+|calculate/,
    knows:
      'calculate compute worked out method formula use weighted simple yearly annual year monthly month daily rate',
  },
  {
    title: 'Reported, provisional and revised say how final a figure is',
    from: 'methods-statuses/1 methods-statuses/0 methods-statuses/2',
    asks: ['status provisional revised reported', 'mean difference between explain status'],
    knows: 'final different label word next beside',
  },
  {
    title: 'A month without a published figure stays empty. It is never shown as zero',
    from: 'methods-statuses/4 methods-statuses/3',
    asks: ['month year gap', 'empty blank missing no not gap zero skipped without dash'],
    knows: 'instead leave left mean shown chart table rather than',
  },
  {
    title: 'The costs are planning allowances, except official fees and published prices',
    from: 'methods-business-routes/1-3',
    note: 'routeEstimates',
    asks: ['cost estimate amount'],
    test: /official|quot|estimate|accurate|reliable|real|exact|true|just|trust|sure|guess|come from|calculat/,
    knows:
      'startup start up business page route supplier official quote quotation take bank real accurate reliable come calculate put exact true trust sure guess only got',
    no: /^are\b.*\bquot/,
  },
  {
    title:
      'GRID3 made the state boundaries, for 2022. geoBoundaries publishes them under CC BY 4.0',
    from: 'methods-map/6',
    asks: ['boundary border outline'],
    knows:
      'line state map draw drew drawn made make source licence licensed under publish come year represent got',
  },
  {
    title: 'The map holds selected facilities, and one that is missing may still exist',
    from: 'methods-map/0 methods-map/3',
    note: 'mapCoverage',
    asks: ['map', 'complete every all everything full missing not no'],
    // "Show everything on the map" asks for the records.
    test: /complete|full|missing|\bnot?\b|^(is|are|na|does|do|why)\b/,
    knows:
      'facility depot refinery terminal station filling petrol fuel gas oil plant pipeline field place asset include cover',
    no: yesOrNo,
    cites: 'geonames-ng wikidata',
  },
  {
    title: 'Positions on the map are approximate, and each record says how exact its own is',
    from: 'methods-map/2 methods-map/1',
    asks: [
      'map location position coordinates pin marker',
      'accurate exact precise precision accuracy correct navigation navigate direction distance measure reliable trust',
    ],
    knows: 'use facility asset place',
  },
  {
    title: 'No output by state, field or company, no pump prices and no forecasts',
    from: 'about-coverage/2 methods-left-out/0-6',
    asks: ['not no missing left leave lack'],
    test: /^(what|which|why)\b/,
    knows: 'out cover include contain hold',
  },
  {
    title:
      'The figures match the publishers’ files. Whether a publisher measured correctly is not checked',
    from: 'about-checking/0-3',
    asks: [
      'accurate accuracy reliable reliability trust trustworthy verify check correct real true genuine sure right validate quality believe fake rely',
    ],
    test: /^(?!.*\b(last|corrected)\b)/,
    knows: 'about good',
  },
];

/** The latest month of a figure, under what is said about it. */
function figureOf(id: string | undefined, { measures }: Context): Partial<SiteReply> {
  const view = asView(measures.get(id ?? ''));
  if (!view) return {};
  const { measure, latest: month } = view;
  return {
    query: { measures: [measure.id], periods: [month] },
    results: [newest(view)],
    links: [{ label: `See ${nameInText(measure)}`, to: `explore/${measure.id}` }],
  };
}

export const fromTopics = (said: Said, ctx: Context): SiteReply[] =>
  fitsTo(siteTopics, said).map(({ entry, knows }) => {
    const { title, from, no, cites, note, about, isUnsaid = false } = entry;
    const named = [...fromQuotes(quotes(from, ctx)).cites, ...citing(cites?.split(' ') ?? [])];
    const documents = named.length ? [] : mainSources(ctx);
    return {
      knows: [knows],
      from,
      title: no?.test(said.text) ? `No. ${title}` : title,
      reading: 'A question about this site.',
      isUnsaid,
      ...figureOf(about, ctx),
      before: note ? [siteBlock('In short', ctx.data.site.notes[note])] : [],
      after: documents.length
        ? [
            siteBlock(
              'Official documents',
              `The main figures here come from ${listOf(publishersOf(documents, ctx))}. The sources listed with this answer are their files.`,
            ),
          ]
        : [],
      cites: named.length ? named : citing(documents),
    };
  });
