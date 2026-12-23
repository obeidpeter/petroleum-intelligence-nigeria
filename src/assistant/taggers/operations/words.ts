// The words that ask for a calculation, as data. How phrases are written is in taggers/phrases.ts.
import type { OperationValue } from '../../contract.ts';
import { phraseList } from '../phrases.ts';
import type { Sense } from './senses.ts';

/** What a phrase is, before the words around it are looked at. */
export type Kind =
  | OperationValue['name']
  /** "Higher", "less": a comparison, or a change when it is asked by how much. */
  | 'comparative'
  /** "Exceed", "at least": needs a figure after it. */
  | 'limit'
  /** "Month-on-month". */
  | 'against';

const flags = {
  up: { direction: 'up' },
  down: { direction: 'down' },
  percent: { percent: true },
  chart: { chart: true },
  above: { side: 'above' },
  below: { side: 'below' },
  orEqual: { orEqual: true },
  'month-before': { against: 'month-before' },
  'year-before': { against: 'year-before' },
  month: { by: 'month' },
  quarter: { by: 'quarter' },
  year: { by: 'year' },
  highest: { order: 'highest' },
  lowest: { order: 'lowest' },
} as const satisfies Record<string, Partial<OperationValue>>;
type Flag = keyof typeof flags;

type Meaning =
  `${Kind}${'' | ` ${Flag | 'up percent' | 'down percent' | 'above orEqual' | 'below orEqual'}`}`;

export interface Core {
  kind: Kind;
  value: Partial<OperationValue>;
  /** The question in senses.ts that has to be answered with yes. */
  when?: Sense;
}

export const rise =
  'rise|rises|rose|risen|increase|increases|increased|grow|grows|grew|grown|growth|climb|climbed|jump|jumped|surge|surged|spike|spiked|improve|improved|gain|gained';
export const fall =
  'fall|falls|fell|fallen|drop|drops|dropped|decrease|decreases|decreased|decline|declines|declined|reduce|reduced|reduction|shrink|shrank|shrunk|dip|dipped|slump|slumped|crash|crashed|plunged';
const go = 'go|goes|went|gone|come|comes|came|move|moved';
const stay = 'stay|stayed|remain|remained';

/** The meaning, "if" and the sense that is needed, and the phrases. */
const meanings: { [Key in Meaning | `${Meaning} if ${Sense}`]?: string[] } = {
  max: [
    'highest|largest|biggest|greatest|strongest|steepest|sharpest',
    'most expensive|costly|productive',
    'all time high|peak|record|best',
    'record high|highs|peak',
    'peaked|peaks|peaking',
    'at its|their peak|best|highest',
    'high pass',
  ],
  'max if figure': ['best|top|peak|maximum'],
  'max if most': ['most'],
  'max if pass': ['pass'],
  'max if record': ['record'],
  'max if level': ['high'],
  min: [
    'lowest|smallest|least|weakest|cheapest',
    'least expensive|costly',
    'all time low|worst',
    'record low|lows',
    'at its|their lowest|worst',
    'low pass',
  ],
  'min if figure': ['worst|bottom|minimum'],
  'min if level': ['low'],
  'rank highest': [
    'from? highest|best|largest to lowest|worst|smallest',
    'highest|largest|best first',
  ],
  'rank lowest': [
    'from? lowest|worst|smallest to highest|best|largest',
    'lowest|smallest|worst first',
  ],
  'rank if rank': ['rank|ranked|ranking|sort|sorted|order|ordered'],

  'difference up if change': [rise],
  'difference down if change': [fall],
  'difference up': [`${go} up|higher`],
  'difference down': [`${go} down|lower`],
  'difference up if position': ['up on?'],
  'difference down if position': ['down on?'],
  difference: [`${go} up or|and down`, 'up or|and down', 'difference|differences|differ|gap'],
  'difference if delta': ['delta'],
  'difference if subtracted': ['minus|less|subtract'],
  'difference if change': ['change|changes|changed|vary|varied'],
  'difference up percent': ['growth rate', 'rate of growth|increase'],
  'difference down percent': ['rate of decline|decrease|fall'],
  'difference percent': ['rate of change'],
  'against month-before': ['month on|over|to month', 'm o? m'],
  'against month-before if measured': ['mom'],
  'against year-before': ['year on|over|to year', 'y o? y', 'yoy'],
  'range if interval': ['range|spread'],

  trend: [
    'trend|trends|trajectory',
    'over time',
    'going|moving|trending up or|and down',
    'is go up or down',
  ],
  // "Dey go up", because "dey" is read as "is".
  'trend up': ['going|coming|moving|trending up|higher', 'is go|come up'],
  'trend down': ['going|coming|moving|trending down|lower', 'is go|come down'],
  'trend up if change': [
    'rising|increasing|growing|climbing|improving|recover|recovered|recovering|rebound|rebounded',
  ],
  'trend down if change': ['falling|dropping|decreasing|declining|shrinking|worsening'],
  // Whether more is better depends on the measure. For flaring, it is worse.
  'trend up if state': ['getting better|higher|bigger'],
  'trend down if state': ['getting worse|lower|smaller'],
  'trend if state': ['stable|steady|flat'],
  'trend chart': [
    'trend|line|bar? chart|graph',
    'draw a|the? line|bar? chart|graph',
    'charts|graphs',
  ],
  'trend chart if plot': ['plot|visualise|visualize'],
  'trend if plot': ['trending? direction of'],

  mean: ['on? average', 'averages|averaged'],
  'mean if mean': ['mean'],
  'sum if total': ['total|totals'],
  sum: [
    'in|running|grand total',
    'totalled|totaled|cumulative|aggregate|altogether',
    'all together',
    'everything join|together|combined',
  ],
  'sum if measured': ['overall|sum', 'sum|add up|together'],
  'sum if add': ['add|combine'],

  compare: [
    'compare|compares|compared|comparing to|with|against?',
    'comparison|versus',
    'in comparison to|with',
    'relative to',
  ],
  'compare if against': ['against'],
  'compare up if against': ['pass'],
  'comparative up if comparative': ['higher|more|greater|larger|bigger|better'],
  'comparative down if comparative': ['lower|less|fewer|smaller|worse|cheaper'],
  'comparative up if average': ['above|over'],
  'comparative down if average': ['below|under'],

  'limit above': [
    'exceed|exceeds|exceeded|exceeding|pass|passed|cross|crossed|topped',
    `${rise}|${go}|${stay} above|over`,
    'above|over',
    'more|higher|greater than',
  ],
  'limit above orEqual': [
    'at least',
    'reach|reached|hit',
    'not|no less|lower|fewer than',
    'not|never below|under',
  ],
  'limit below': [
    `${fall}|${go}|${stay} below|under`,
    'below|under|beneath',
    'less|lower|fewer than',
  ],
  'limit below orEqual': ['at most', 'not|no more|higher|greater than', 'not|never above|over'],

  share: ['as a|the? percentage|percent|share|proportion|fraction'],
  'share if share': ['share|proportion|fraction'],
  'share if percentage': ['what|which? percentage|percent', 'what|which share|proportion|fraction'],
  ratio: ['ratio|ratios', 'more|less than? doubled|tripled|halved'],
  'ratio if measured': ['double|doubled|twice|triple|tripled|halve|halved', 'how many times'],
  parts: ['breakdown'],
  'parts if parts': ['break|broken down'],

  'list month': ['by month|months', 'month by month'],
  'list month if each': ['per|a|each|every month', 'monthly'],
  'list quarter': ['by quarter|quarters', 'quarter by quarter'],
  'list quarter if sought': ['which|what? quarter|quarters'],
  'list quarter if each': ['per|a|each|every quarter', 'quarterly'],
  'list year': ['by year|years', 'year by year'],
  'list year if sought': ['which|what? year|years'],
  'list year if each': ['per|a|each|every year|annum', 'yearly|annual|annually'],
  'list if request': ['list|table'],

  // What the site does not offer. It is marked, so that no answer passes over it.
  unsupported: [
    // The average of a change, not of a figure
    `average monthly|annual|yearly|percentage? change|changes|${rise}|${fall}`,
    `average month|year on|over month|year change|${rise}|${fall}`,
    'median|medians|variance|variation|variability|volatility|volatile',
    'standard? deviation|deviations',
    'correlation|correlate|correlates|correlated|regression',
    'percentile|percentiles|quartile|quartiles',
    'moving|rolling|weighted|trailing|geometric average|averages|mean',
    'compound|compounded annual? growth rate?',
    'cagr|annualised|annualized|extrapolate|extrapolated|extrapolation',
    'forecast|forecasts|forecasted|predict|predicted|prediction|predictions',
    'seasonally|seasonal adjusted|adjustment',
  ],
  'unsupported if figure': ['projection|projections|projected'],
  'unsupported if index': ['index|mode'],
};

export const cores = phraseList<Core>(
  Object.entries(meanings).flatMap(([key, phrases]) => {
    const [meaning = '', when] = key.split(' if ');
    const [kind, ...own] = meaning.split(' ');
    const value = Object.assign({}, ...own.map((flag) => flags[flag as Flag])) as Core['value'];
    const core = { kind: kind as Kind, value, ...(when ? { when: when as Sense } : {}) };
    return phrases.map((phrase): [string, Core] => [phrase, core]);
  }),
);
