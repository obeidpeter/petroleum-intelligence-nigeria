// Questions about several business routes: which there are, what a sum of money covers, the cheapest,
// two side by side, and what the costs on this site are based on. A question about one route is
// answered by routes/, fees/ and rules/.
import { byId } from '../../../shared/by-id.ts';
import type { Draft } from '../../contract.ts';
import { spansOf } from '../../taggers/span.ts';
import { unique } from '../../../shared/unique.ts';
import {
  asksForAmount,
  has,
  intentFrom,
  permitsFrom,
  quantitiesIn,
  replyAbout,
  scoreFor,
  textOn,
  wordsLike,
  type Business,
  type Plan,
  type Route,
} from '../business.ts';
import { certain, likely } from '../confidence.ts';
import { phoneNumber } from '../help/remarks.ts';
import { compareRoutes, listRoutes, rankRoutes, withinBudget } from './replies.ts';

export default intentFrom(44, [], (biz) => choosing(biz) ?? costBasis(biz));

type Reply = () => Draft | null;

const costWords =
  'how much|costs?|costing|price|capital|money|amount|budget|spend|expensive|cheap(er|est)?|dearer|ranges?|start ?up|working capital|(in )?total|estimate[sd]?|naira|enough|afford|low(er|est)?|high(er|est)?|least|fewest|most|2nd|second|third|more|less|than|between|versus|compared?|difference|rank(ing)?|order|carry|cover|only|way|better|best|which one|one of';
/** The question names routes only as such: "which business", "all routes". */
const allRoutes =
  '(which|what|list|all|any|among|every|how many|these|other|rank|cheapest|dearest)( \\w+){0,6} (business|businesses|routes?)|business routes?|(enter|into) (\\w+ ){0,4}(business|industry)|business to start|what can i start';
/** "The most capital", which no tagger reads without a measure. */
const extremes = {
  rank: 'rank|sort',
  max: 'most|highest|biggest|largest|dearest',
  min: 'least|lowest|smallest|cheapest|fewest',
};

function choosing(biz: Business): Plan | undefined {
  const { q, ctx, named, words } = biz;
  const all = ctx.data.routes;
  const budget =
    /share capital/.test(q.original) || phoneNumber.test(q.original)
      ? undefined
      : quantitiesIn(q).find(({ value, unit }) => /^(naira)?$/.test(unit) && value >= 50_000);
  const operations = spansOf(q, 'operation').map(({ value }) => value);
  const pick = (names: RegExp) => operations.find(({ name }) => names.test(name));
  const plan = (reason: string, draft: Reply): Plan => ({
    score: scoreFor(biz, certain, reason, [
      ...words,
      ...wordsLike(q, `${costWords}|${allRoutes}`),
      ...(budget?.tokens ?? []),
    ]),
    draft,
  });
  const strong = named.filter(({ weight }) => weight > 1);
  // Next to two clear names a short one counts as well: "the software business and the LPG one".
  const some = unique((strong.length === 1 ? strong : named).map(({ route }) => route));
  const isAll = has(q, allRoutes);
  // "What does the 8 million cover" asks what the amount is made of.
  const isContent = has(q, 'what (\\w+ ){1,5}(covers?|includes?)');
  if (budget && !isContent && (isAll || some.length || !named.length))
    return plan('a budget', () => withinBudget(some.length ? some : all, budget.value, biz));
  const [unread] = Object.entries(extremes).filter(([, pattern]) => has(q, pattern));
  const extreme: { name: string; order?: string; place?: number } | undefined =
    pick(/^(min|max|rank)$/) ?? (unread && { name: unread[0] });
  if (some.length > 1 && !extreme?.place) {
    const name = pick(/^(compare|difference|min|max|rank)$/)?.name;
    // "A gas shop and a filling station, how much do I need?"
    const isBoth = asksForAmount(biz) && has(q, 'start|open|set ?up|capital|business');
    if (!name && !isBoth && !has(q, 'or|versus|better|compare|between')) return undefined;
    const operation = name === 'min' || name === 'max' || name === 'difference' ? name : 'compare';
    return plan('several routes', () => compareRoutes(some, operation, biz));
  }
  if (some.length) return undefined;
  if (extreme && (isAll || has(q, 'start'))) {
    const { name, order, place = name === 'rank' ? 0 : 1 } = extreme;
    const isLowest = order ? order === 'lowest' : name !== 'max';
    return plan('the cheapest or dearest route', () =>
      rankRoutes(
        all,
        isLowest ? 'lowest' : 'highest',
        place,
        has(q, 'working capital') ? 'of working capital' : 'to start',
        biz,
      ),
    );
  }
  return isAll ? listed(biz) : undefined;
}

/** "Which upstream routes are there", "which routes need an NCDMB certificate". */
function listed(biz: Business): Plan {
  const { q, ctx, authorities, words } = biz;
  const sector = /\b(up|down)stream\b/i.exec(q.original)?.[0].toLowerCase();
  const isGas = !sector && has(q, 'gas') && !has(q, 'oil');
  const without = '(no|without)( a)? total( costs?)?';
  const isWithout = has(q, without);
  const own = ({ permits }: Route) => (authorities.length ? permitsFrom(permits, authorities) : []);
  const routes = ctx.data.routes.filter((route) =>
    isWithout
      ? !route.startup
      : authorities.length
        ? own(route).length
        : (!sector || route.sector.toLowerCase() === sector) &&
          (!isGas || /gas|lpg|cng/.test(route.id)),
  );
  const what = isWithout
    ? ' without a total'
    : authorities.length
      ? ` with something from ${authorities.join(' and ')}`
      : sector
        ? ` in the ${sector}`
        : isGas
          ? ' about gas'
          : '';
  // The list has what each route costs. "The most" or "less than" would be lost in it.
  const claimed = `${allRoutes}|${without}|costs?|how much|cover|describe|on|site|page|website|available|list|how many|show|is|different${authorities.length ? '|certificates?|permits?|licences?|registration' : ''}`;
  return {
    score: scoreFor(biz, certain, 'a list of routes', [...words, ...wordsLike(q, claimed)]),
    draft: () =>
      listRoutes(
        routes,
        what,
        biz,
        authorities.length && !isWithout
          ? (route) =>
              own(route)
                .map(({ title }) => title)
                .join('; ')
          : undefined,
      ),
  };
}

/** "Are these costs official?" */
function costBasis(biz: Business): Plan | undefined {
  const { q, ctx, words, named } = biz;
  const about = '(business |start ?up )?(costs?|figures|prices|amounts|estimates?|numbers)|put';
  const asks = '(real )?quotes?|official|estimates?|guess\\w*|accurate|real|come from';
  const guide = byId(ctx.data.guide, 'methods-business-routes');
  if (named.length || !guide || !has(q, 'costs?|estimates?|amounts') || !has(q, asks))
    return undefined;
  const claimed = `${about}|${asks}|just|allowances?|where|based on|exact|calculated|get`;
  return {
    score: scoreFor(biz, likely, 'what the costs are based on', [
      ...words,
      ...wordsLike(q, claimed),
    ]),
    draft: () => ({
      ...replyAbout(
        [],
        {
          title: 'Fees are official. Other costs are planning allowances or quotes to ask for',
          blocks: ['What each cost is based on', 'Totals', 'Fees'].flatMap((label, index) =>
            textOn(label, guide.paragraphs[index + 1]?.text),
          ),
          cites: guide.paragraphs.flatMap(({ cites }) => cites).slice(0, 2),
          links: [
            { label: `See the guide section "${guide.title}"`, to: `guide/${guide.id}` },
            { label: 'See all business routes', to: 'business' },
          ],
        },
        biz,
      ),
      reading: 'What the costs of the business routes are based on.',
    }),
  };
}
