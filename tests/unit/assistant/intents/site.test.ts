import assert from 'node:assert/strict';
import test from 'node:test';
import site from '../../../../src/assistant/intents/site/index.ts';
import { siteTopics } from '../../../../src/assistant/intents/site/topics.ts';
import { trace } from '../../../../src/assistant/pipeline.ts';
import { quotes } from '../../../../src/assistant/respond/quote.ts';
import { formatDate } from '../../../../src/shared/format.ts';
import { formatPeriod } from '../../../../src/shared/periods.ts';
import { largeContext, realContext } from '../../../fixtures/assistant.ts';

/** Asks this intent alone. */
const ask = (question: string, context = realContext) =>
  trace(question, context, { intents: { site } }).response;

/** Months and days change with every refresh, so they are read from the data. */
const latest = (id: string) => formatPeriod(realContext.measures.get(id)?.latest ?? '');
const first = (id: string) => formatPeriod(realContext.measures.get(id)?.first ?? '');
const checked = formatDate(realContext.data.site.checkedOn);

/** One answer, worked out by hand from data/, and the questions that lead to it. */
interface Expected {
  /** What the first line says. */
  first: RegExp | string;
  /** What the rest of the reply has to say as well. */
  says?: RegExp;
  /** The section of the guide that the reply comes from. */
  section?: string;
  /** A source that the reply names. */
  cites: string;
  asked: readonly string[];
}

function check(name: string, answers: readonly Expected[]) {
  for (const { first: line, says, section, cites, asked } of answers)
    for (const question of asked)
      test(`${name}: ${question}`, () => {
        const { kind, title, query, blocks, citations, links } = ask(question);
        assert.equal(kind, 'answer');
        assert.equal(query.intent, 'meta');
        if (typeof line === 'string') assert.equal(title, line);
        else assert.match(title, line);
        if (says) assert.match(JSON.stringify(blocks), says);
        if (section) assert.ok(query.entities.includes(`guide/${section}`), query.entities.join());
        assert.ok(
          citations.some(({ id }) => id === cites),
          `cites ${citations.map(({ id }) => id).join()}`,
        );
        assert.ok(links.length);
      });
}

check('how recent the figures are', [
  {
    first: `Last checked on ${checked}: oil runs to ${latest('combined')}, gas to ${latest('gas')}`,
    says: /Active rigs.*Bonny Light/s,
    cites: 'oil',
    asked: [
      'When did you last update the site?',
      'how current is your data',
      'Is the data up to date?',
      'last update',
      'when una last update this site',
      'How fresh are these figures?',
      'what is the date of your last check',
      'How recent is the information here?',
    ],
  },
  {
    first: `The figures for gross gas run to ${latest('gas')}, the latest published month`,
    cites: 'gas',
    asked: [
      'When was the gas data last updated?',
      'which month does the gas data stop',
      'how recent are the gas production figures',
      'Is the gas production data up to date?',
      'what is the newest month for gas production',
    ],
  },
  {
    first: `The figures for oil and condensate run to ${latest('combined')}, the latest published month`,
    cites: 'oil',
    asked: ['what is the most recent month of oil data', 'how far does the oil data go'],
  },
  {
    first: `The figures for active rigs run to ${latest('rigs-active')}, the latest published month`,
    cites: 'nuprc-rig-disposition',
    asked: ['when was the rig count last updated'],
  },
  {
    first: `The figures for oil and condensate run from ${first('combined')} to ${latest('combined')}`,
    cites: 'oil',
    asked: [
      'How far back does the oil data go?',
      'when does your oil data start',
      'what period does the oil data cover',
    ],
  },
  {
    first: `The figures for Bonny Light price run from ${first('price-crude')} to ${latest('price-crude')}`,
    cites: 'cbn-crude-oil-price',
    asked: [
      'how far back do the Bonny Light prices go',
      'which years does the Bonny Light price cover',
    ],
  },
  {
    first: `Gas stops at ${latest('gas')} and oil at ${latest('combined')}, because their files come out at different times`,
    says: /14 September 2026/,
    cites: 'gas',
    asked: [
      'why is the gas data behind the oil data',
      'Why is there newer data for oil than for gas?',
      'why una gas data old pass the oil data',
    ],
  },
]);

check('how often a source comes out', [
  {
    first: 'NUPRC oil production table: monthly, in one table for the year',
    says: /between the 11th and the 13th/,
    cites: 'oil',
    asked: [
      'How often does NUPRC publish oil production?',
      'how often is oil production data released',
      'Is the oil data monthly or weekly?',
      'how frequently are the oil figures updated',
    ],
  },
  {
    first: /^NUPRC monthly gas data: meant to be monthly$/,
    says: /No newer file was listed on 23 December 2026/,
    cites: 'gas',
    asked: ['How often is the gas data published?'],
  },
  {
    first:
      'No date is given for the next figures. NUPRC oil production table: monthly, in one table for the year',
    says: /between the 11th and the 13th/,
    cites: 'oil',
    asked: ['when is the next oil data coming out', 'When will the next oil figures be released?'],
  },
  {
    first: 'NMDPRA fact sheet: monthly since October 2025',
    says: /within 24 days of the end of the month/,
    cites: 'nmdpra-monthly-factsheet',
    asked: ['how often do petrol consumption figures come out'],
  },
  {
    first: 'NUPRC rig counts: irregular, several months at a time',
    cites: 'nuprc-rig-disposition',
    asked: ['How often is the rig count published?'],
  },
  {
    first: `This site gives no timetable for its updates. The last check was on ${checked}`,
    cites: 'oil',
    asked: [
      'How often do you update this site?',
      'how often is the data updated',
      'when will you update the data again',
    ],
  },
]);

check('where the figures come from', [
  {
    first: 'The figures for oil and condensate come from NUPRC',
    says: /NUPRC oil production, monthly table.*kb\/d/,
    cites: 'oil',
    asked: [
      'Where do you get your oil figures?',
      'source of oil production data',
      'what is the source of your oil figures',
      'which document is the oil production from',
      'who gave you the oil production figures',
      'where una see the oil production number',
      'Who publishes oil production figures?',
      'which body releases the oil production data',
    ],
  },
  {
    first: 'The figures for gross gas come from NUPRC',
    says: /14 September 2026.*MMSCF/,
    cites: 'gas',
    asked: [
      'What is the source of the gas production data?',
      'Which file is the gas production data from, and when was it published?',
      'In what unit is gas production given and where is it from?',
    ],
  },
  {
    first: 'The figures for petrol consumption come from NMDPRA',
    cites: 'nmdpra-monthly-factsheet',
    asked: [
      'Where does the petrol consumption data come from?',
      'Who publishes petrol consumption data?',
    ],
  },
  {
    first: 'The figures for Bonny Light price come from CBN',
    cites: 'cbn-crude-oil-price',
    asked: ['source of the Bonny Light price', 'who publishes the Bonny Light price'],
  },
  {
    first: 'The monthly figures come from NUPRC, CBN and NMDPRA',
    says: /NBS/,
    cites: 'nmdpra-monthly-factsheet',
    asked: [
      'Where do you get your data from?',
      'what are your sources',
      'list your data sources',
      'who provides the data on this website',
      'where una dey get una data from',
      'where is this information from',
    ],
  },
]);

check('whether to rely on the figures', [
  {
    first: 'The figures for oil and condensate are copied from NUPRC, which may still change them',
    says: /provisional/,
    cites: 'oil',
    asked: [
      'How accurate is the oil production data?',
      'can I trust the oil production figures',
      'Is your oil data correct?',
      'how sure are you about the oil production numbers',
    ],
  },
  {
    first:
      'The figures match the publishers’ files. Whether a publisher measured correctly is not checked',
    says: /printed total/,
    section: 'about-checking',
    cites: 'oil',
    asked: [
      'Can I trust this site?',
      'How accurate is your data?',
      'how do you check the figures',
      'are these numbers correct',
      'how reliable is this website',
      'Do you verify the data?',
    ],
  },
  {
    first: 'No. This site is independent and not an official publication',
    says: /Federal Government/,
    section: 'about-independence',
    cites: 'oil',
    asked: [
      'Is this an official government site?',
      'is this site owned by NNPC',
      'Is this website run by NUPRC?',
      'na government get this site?',
      'Are you part of the government?',
      'is this the official website of NMDPRA',
    ],
  },
  {
    first:
      'The pages of this site do not name its owner. They say that it is independent and not an official publication',
    says: /not an official publication of the Federal Government/,
    section: 'about-independence',
    cites: 'oil',
    asked: [
      'Who owns this site?',
      'who is behind this website',
      'who built this website',
      'who get this site',
      'who created this site',
    ],
  },
  {
    first: 'This site has no contact address, so it cannot take reports of mistakes',
    says: /use the document.*only the publisher can correct it/s,
    section: 'about-corrections',
    cites: 'oil',
    asked: [
      'I found a mistake on your site',
      'How do I report an error?',
      'there is a wrong figure on this page',
      'who do I tell about a mistake on this website',
      'one of your numbers is wrong',
      // Which figure it is does not matter.
      'The oil figure for June is wrong',
      'I think your June 2026 gas data is incorrect',
      'there is an error in the production figures for November',
      'your figure no correct, who I go tell',
      'how can I correct your data',
    ],
  },
  {
    first: 'This site has no public contact address',
    section: 'about-corrections',
    cites: 'oil',
    asked: [
      'How do I contact you?',
      'what is your email address',
      'do you have a phone number',
      'contact us',
      'how I go take reach una',
      'can I speak to someone',
    ],
  },
  {
    first: 'No. Nothing on this site is legal, tax or investment advice',
    section: 'about-no-advice',
    cites: 'pia-2021',
    asked: [
      'Is this legal advice?',
      'can I rely on this site as legal advice',
      'do you give tax advice',
    ],
  },
  {
    first: 'The costs are planning allowances, except official fees and published prices',
    says: /three dated quotes/,
    section: 'methods-business-routes',
    cites: 'nuprc-fees',
    asked: [
      'Are the startup costs official?',
      'where do your business cost estimates come from',
      'how accurate are the business costs',
    ],
  },
  {
    first: 'No. The costs are planning allowances, except official fees and published prices',
    says: /three dated quotes/,
    cites: 'nuprc-fees',
    asked: ['are the costs on the business pages quotes', 'Are the business costs real quotes?'],
  },
]);

check('using the figures elsewhere', [
  {
    // Two questions in one message.
    first:
      'Each publisher sets the terms for its own figures. To cite one, name the publisher and its document first',
    says: /written agreement/,
    section: 'about-citing',
    cites: 'cbn-crude-oil-price',
    asked: [
      'Can I use your data in my thesis and how do I cite it?',
      'may I copy your figures, and how should I credit them',
    ],
  },
  {
    first: 'Name the publisher and its document first, then this site and the day you opened it',
    says: /as shown by Petroleum Intelligence Nigeria/,
    section: 'about-citing',
    cites: 'oil',
    asked: [
      'how do I cite the NUPRC oil data',
      'how to reference NUPRC figures',
      'How do I cite this website?',
      'how should I reference your data',
      'what is the citation for this site',
      'how to quote your figures in my project',
      'how I go take cite una data',
    ],
  },
  {
    first: 'It depends on the publisher, because each one sets the terms for its own figures',
    says: /Central Bank of Nigeria allows copying.*National Bureau of Statistics does not allow/s,
    section: 'about-reuse',
    cites: 'cbn-crude-oil-price',
    asked: [
      'can I use the gas figures in my thesis',
      'can I publish your oil production data',
      'Can I reuse your figures?',
      'am I allowed to publish your data',
      'what are the terms of use',
      'Is the data copyrighted?',
      'what licence is your data under',
      'can I republish the charts in my newspaper',
      'fit I use una data for my blog?',
    ],
  },
  {
    first: 'Yes. Each series and each table is in a CSV file, listed in the data catalogue',
    says: /JSON/,
    cites: 'oil',
    asked: [
      'How do I download the data?',
      'Do you have an Excel file?',
      'where can I get the csv',
      'can I export the figures to excel',
      'download data',
      'I want to download the dataset',
      'fit I download am?',
    ],
  },
  {
    first:
      'Yes. The figures for oil and condensate are in a CSV file, listed in the data catalogue',
    cites: 'oil',
    asked: ['Can I download the oil production data?', 'oil production csv'],
  },
]);

check('what the site holds and how it works out', [
  {
    first:
      'National figures on oil, gas, rigs and fuel supply, a map, business routes and guides to the rules',
    says: /Oil and condensate.*Domestic gas sales.*Active rigs/s,
    section: 'about-coverage',
    cites: 'oil',
    asked: [
      'What information is on this site?',
      'what data do you have',
      'which figures can I find here',
      'what does this website cover',
      'wetin dey this site',
      'What is this website about?',
    ],
  },
  {
    first: 'No output by state, field or company, no pump prices and no forecasts',
    says: /Counts of oil spills/,
    section: 'methods-left-out',
    cites: 'nuprc-annual-report-2025',
    asked: [
      'What data do you not have?',
      "what doesn't this site cover",
      'what is missing from this site',
    ],
  },
  {
    first:
      'The assistant is a program that looks up the records of this site. It does not search the web',
    section: 'about-purpose',
    cites: 'oil',
    asked: [
      'Do you search the internet?',
      'where does the assistant get its answers',
      'does the assistant use google',
    ],
  },
  {
    first: 'Daily rates are averaged by days, and everything else is the simple mean of the months',
    says: /1,657\.97/,
    section: 'methods-averages',
    cites: 'oil',
    asked: [
      'How do you calculate averages?',
      'how are averages worked out',
      'what method do you use for the average',
      'is your average weighted',
      'how do you calculate the yearly average',
    ],
  },
  {
    first: 'A month without a published figure stays empty. It is never shown as zero',
    section: 'methods-statuses',
    cites: 'nuprc-rig-disposition',
    asked: [
      'Why are some months empty?',
      'why is there no figure for some months',
      'what does a blank month mean',
      'why do you have missing months',
    ],
  },
  {
    first: 'Reported, provisional and revised say how final a figure is',
    says: /expected to change/,
    section: 'methods-statuses',
    cites: 'oil',
    asked: [
      'what do the statuses mean',
      'What is the difference between provisional and revised figures?',
    ],
  },
  {
    first: 'The documents do not explain why the monthly file has 36.0% more condensate for 2025',
    section: 'methods-oil',
    cites: 'nuprc-annual-report-2025',
    asked: [
      'why does your 2025 condensate not match the annual report',
      'your condensate for 2025 is different from NUPRC annual report, why',
    ],
  },
  {
    first: 'No. Recent oil spill records are incomplete',
    says: /held back/,
    section: 'methods-oil-spills',
    cites: 'nosdra-oil-spill-monitor',
    asked: ['Are the oil spill records complete?', 'is the spill data for 2026 complete'],
  },
  {
    first:
      'The Central Bank’s export column is production less exactly 0.45 million barrels a day, not a measurement',
    section: 'methods-comparison',
    cites: 'cbn-crude-oil-price',
    asked: [
      'Why do you not show the CBN export figures?',
      'why is CBN crude export always 0.45 less than production',
    ],
  },
  {
    first: 'The Central Bank’s figures equal NUPRC’s, and JODI’s are close to them',
    section: 'methods-comparison',
    cites: 'jodi-oil-nigeria',
    asked: [
      'why is the JODI figure different from yours',
      'how do your oil figures compare with JODI',
    ],
  },
]);

check('the map', [
  {
    first:
      'GRID3 made the state boundaries, for 2022. geoBoundaries publishes them under CC BY 4.0',
    cites: 'gis',
    asked: [
      'Where are the state boundaries from?',
      'who drew the map boundaries',
      'what licence do the map boundaries have',
      'source of the boundaries on the map',
    ],
  },
  {
    first: 'Positions on the map are approximate, and each record says how exact its own is',
    says: /navigation, digging or a land search/,
    section: 'methods-map',
    cites: 'geonames-ng',
    asked: [
      'How accurate is the map?',
      'are the locations on the map exact',
      'can I use the map for navigation',
      'how precise are the coordinates',
    ],
  },
  {
    first: 'No. The map holds selected facilities, and one that is missing may still exist',
    section: 'methods-map',
    cites: 'geonames-ng',
    asked: ['Is the map complete?', 'does the map show all the depots in Nigeria'],
  },
  {
    first: 'The map holds selected facilities, and one that is missing may still exist',
    section: 'methods-map',
    cites: 'geonames-ng',
    asked: ['why is some facility not on the map'],
  },
]);

test('what changed is the list of changes, the newest day first', () => {
  for (const question of [
    'what is new on this site',
    'What changed recently?',
    'show me the latest changes',
    'any new data?',
    'what have you corrected',
  ]) {
    const { kind, title, blocks, links } = ask(question);
    assert.equal(kind, 'answer', question);
    const [newest] = realContext.data.changes;
    assert.match(title, new RegExp(`${formatDate(newest?.date ?? '')}$`));
    const text = JSON.stringify(blocks);
    for (const change of realContext.data.changes.slice(0, 5))
      assert.ok(text.includes(change.title));
    assert.ok(links.some(({ label }) => /changes/.test(label)));
  }
});

test('the latest month is a figure of the query, so that the page can show it', () => {
  const { query, coverage } = ask('What is the newest month of the gas data?');
  assert.deepEqual(query.measures, ['gas']);
  assert.deepEqual(query.periods, [realContext.measures.get('gas')?.latest]);
  assert.match(coverage?.text ?? '', /is published/);
});

test('an answer about a source holds for any data', () => {
  const { kind, title } = ask('Where does the gas data come from?', largeContext);
  assert.equal(kind, 'answer');
  assert.match(title, /come from/);
});

test('no reply gives an address for reports of mistakes', () => {
  for (const question of ['how do I report a mistake', 'what is your email', 'contact'])
    assert.doesNotMatch(JSON.stringify(ask(question)), /@|mailto/, question);
});

test('a question about something else gets no answer from this intent', () => {
  for (const question of [
    'What was oil production in June 2026?',
    'why did oil production fall in June',
    'Where is the Bonny terminal?',
    'where can I buy petrol',
    'Can I sell petrol in Lagos?',
    'what is wrong with gas in June 2026',
    'What is the average oil production figure for June?',
    'how do I report an oil spill',
    'who owns Dangote refinery',
    'when was the refinery built',
    'when was the pipeline last repaired',
    'how accurate is the forecast of oil production',
    'what is the latest news',
    'is the petrol in my tank clean',
    'download the NUPRC staff list',
    'how often do rigs move',
    'what changed in the Petroleum Industry Act',
    'how do you calculate royalty',
    'who built the refinery',
    'what is the email of NUPRC',
    'Is my personal data safe with you?',
    'do you have an app',
  ])
    assert.notEqual(ask(question).kind, 'answer', question);
});

test('every text that an answer stands on is there', () => {
  for (const { title, from, cites } of siteTopics) {
    const count = from
      .split(' ')
      .map((address) => /\/(\d+)-(\d+)$/.exec(address)?.slice(1).map(Number) ?? [0, 0])
      .reduce((sum, [first = 0, last = 0]) => sum + last - first + 1, 0);
    assert.equal(quotes(from, realContext).length, count, title);
    for (const id of cites?.split(' ') ?? [])
      assert.ok(
        realContext.data.sources.some((source) => source.id === id),
        id,
      );
  }
});
