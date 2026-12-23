import { geographic } from '../atlas/index.ts';
import { formatNumber } from '../../../shared/format.ts';
import { type Context, reply, text } from '../../common.ts';
import { gap } from '../../limits.ts';

// Only run after agency, business, asset and glossary intents have had a chance
// to resolve the entities. A commodity name alone does not authorise answering
// an unrelated question with a national statistic.
export function checkScope(ctx: Context) {
  const { q, data } = ctx;
  if (
    (geographic(ctx) || /\b(?:regional|lga|local government|province|count(y|ies))\b/.test(q)) &&
    /\b(?:oil|gas|produ\w+|output|crude|condensate|sales|liquids)\b/.test(q)
  )
    return gap(ctx, 'state-production');
  if (
    !/\b(?:oil|crude|condensates?|gas|liquids|barrels?|kb\/d|mmscf|bscf|domestic sales)\b/.test(q)
  )
    return;
  if (
    /\b(?:gas|crude|oil|petroleum) (?:market|price|cost|tariff|worth)|\b(?:costs?|worth|price[s]?|tariffs?|usd|ngn|dollar\w*)\b|[₦$]/.test(
      q,
    )
  )
    return gap(
      ctx,
      'market-values',
      'Production rates and gas sales volumes cannot establish unit prices, tariffs, costs or market value.',
    );
  if (
    /\b(?:per (?:capita|person|head)|electricity|power (?:sector|generation|stations?|supply)|to power|power plants?|industr(?:ial|ies)|households?|transport sector|industr(?:y|ies) share|by sector|for fertilis\w*|per (?:well|field)|(?:oml|opl|pml|ppl)\s*\d+|to (?:europe|asia)|nlng|offshore|onshore|(?:deep|shallow) ?water|by (?:company|stream|terminal|grade)|benchmark grade|bonny light|brent)\b/.test(
      q,
    )
  )
    return gap(
      ctx,
      'disaggregation',
      'The published series describe Nigeria as a whole. They do not identify a specific buyer, grade, sector, licence or producing area. Try national production or domestic gas sales.',
    );
  if (
    /\b(?:where (?:is|did|does|was|are|in|has)|which (?:areas?|locations?|regions?|parts? of|towns?|cities|zones?))\b/.test(
      q,
    )
  )
    return gap(ctx, 'state-production');
  if (
    /\b(?:ratio|share|percentage|proportion)\b/.test(q) &&
    /\b(?:oil|crude|liquids|condensate)\b/.test(q) &&
    /\bgas\b/.test(q) &&
    !/\b(?:chang\w+|domestic|locally)\b/.test(q)
  )
    return gap(
      ctx,
      'different-units',
      'Oil is measured as a daily rate and gas as a monthly volume. The pilot supports crude and condensate shares of liquids and domestic sales as a share of gross gas.',
    );
  if (
    /\b(?:litres?|liters?|gallons?|joules?|btu|mmbtu|kwh|cubic met(?:er|re)s?|bcm|m3|m³|boe)\b/.test(
      q,
    )
  )
    return gap(
      ctx,
      'unsupported-unit',
      'That conversion is outside the validated units. Ask for oil in kb/d or barrels per day, or gas in MMSCF or Bscf.',
    );
  if (
    /\b(?:discover\w*|invent\w*|university|schools?|degree|learn|jobs?|scholarships?|invest\w*|pollut\w*|pollutants|environment\w*|risks?|scientific|composition|viscosity|gravity|chemical|ingredients?|flammab\w*|accidents?|safe|safety|how (?:to|do i|can i|can we)(?! (?:compar|find|calcul|view|see|get|check|download))|who|legislat\w*|policy|law|plans?|prospects?|regulat\w*|sustainab\w*|firms?|companies|business|secure|climate|research|licen[cs]\w*|types of|impact on|benefits?|markets?|directions?)\b/.test(
      q,
    )
  )
    return gap(
      ctx,
      'unsupported-scope',
      'The available monthly records support questions about national output and domestic gas sales. They cannot establish that claim.',
    );
  if (
    /\b(?:what(?: is|'s)|define|meaning of|explain)\s+(?:natural |crude )?(?:oil|gas)\s*[?.!]*$/.test(
      q,
    )
  )
    return gap(
      ctx,
      'undefined-term',
      'There is no separate glossary entry for that term. Try condensate, upstream, midstream, downstream or gas flaring.',
    );
  if (
    /\b(?:what is|how many|convert)\b/.test(q) &&
    /\bkb\/d\b/.test(q) &&
    !/\b(?:prod\w+|oil|crude|output|condensate|date)\b/.test(q)
  ) {
    const amount = q.match(/\b(\d+(?:,\d{3})*(?:\.\d+)?)\s*kb\/d\b/);
    const value = Number(amount?.[1]?.replaceAll(',', '') ?? 1);
    if (!Number.isSafeInteger(Math.round(value * 1000)))
      return gap(ctx, 'unsupported-unit', 'Use a smaller rate in kb/d.');
    const source = data.series.find((s) => s.unit === 'kb/d')?.source;
    if (source)
      return reply(ctx, {
        title: 'Thousand barrels per day',
        intent: 'glossary',
        operation: 'define',
        sources: [source],
        blocks: [
          {
            type: 'calc',
            label: 'Barrels per day',
            value: value * 1000,
            unit: 'barrels per day',
            text:
              'Multiply ' +
              formatNumber(value, 3) +
              ' kb/d by 1,000. A total volume also requires the number of days.',
          },
        ],
      });
  }
  if (/\bgas supply\b/.test(q) && !/\b(?:domestic|local|production|gross)\b/.test(q)) {
    return reply(ctx, {
      intent: 'series',
      title: 'Which measure of gas supply?',
      kind: 'clarify',
      blocks: [
        text(
          'Coverage',
          'Gross production and domestic sales answer different questions. Neither establishes all gas delivered to end users.',
        ),
      ],
      options: ['gross gas production', 'domestic gas sales'].map((name) => ({
        label: name,
        question: q.replace('gas supply', name),
      })),
    });
  }
  if (
    /\b(?:20\d\d)\s+(?:1[3-9]|[2-9]\d)\b|\b\d\d?\/\d\d\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)\w*\.? '?[0-9]{2}\b/.test(
      q,
    )
  )
    return gap(
      ctx,
      'invalid-date',
      'Use a calendar month and a four-digit year, for example June 2026.',
    );
}

export default { priority: 50, answer: checkScope };
