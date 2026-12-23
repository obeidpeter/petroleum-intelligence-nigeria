import { linkAddress } from '../../../shared/links.ts';
import type { Entity } from '../../../shared/types.ts';
import { reply, text, type Context } from '../../common.ts';
import type { AskResponse, Block } from '../../contract.ts';
import { geographic } from '../atlas/index.ts';
import { budget, costs } from './costs.ts';

type Route = Entity.Route;
const application =
  /\b(licen[cs]\w*|permit\w*|approval\w*|regist\w*|allowed|legal|compliance|mdogisp|ogisp|local content|nigerian content|law|privacy|data protection|categories|category d|regulat\w*|rent|lease|zoning|restric\w*|phone numbers?)\b/;
const expenses =
  /\b(costs?|spend|outlay|finance|cheaper|cheapest|more expensive|expensive|money|capital|budget|afford|allowances?|assumptions?|estimates?|how much|naira|ngn|prices?|funds|start[ -]?up|difference)\b|₦/;
const business =
  /\b(business\w*|routes?|entrepreneurs?|roadmaps?|ventures?|founders?|business models?|start[ -]?ups?)\b/;
const lpg =
  /\b(lpg|cooking gas|gas (?:shop|outlet|retail\w*|filling plant)|category d|cylinder shop)\b/;
const software =
  /\b(software|gas logistics|(?:gas|delivery|dispatch|logistics) (?:apps?|platforms?)|app\b.*\bgas delivery)\b/;
const maintenance =
  /\b(oil[ -]?field (?:contractors?|services?|servicing|equipment|maintenance|repair\w*)|equipment (?:repair|maintenance)|maintenance (?:business|workshop|route)|repair\w*\b.*\boil[ -]?field)\b/;

function matches(route: Route, q: string) {
  if (
    route.id === 'lpg-distribution' &&
    /\b(?:app|software|platform) for (?:an? )?(?:lpg|cooking gas)\b/.test(q)
  )
    return false;
  if ([route.name, ...route.aliases].some((name) => q.includes(name.toLowerCase()))) return true;
  if (route.id === 'gas-logistics-software')
    return (
      software.test(q) &&
      /gas|lpg|dispatch|delivery|logistics|equipment|oilfield|oil and gas/.test(q)
    );
  if (route.id === 'oilfield-equipment-maintenance') return maintenance.test(q);
  if (route.id === 'lpg-distribution') {
    // LPG dispatch software serves sellers. It is a separate entry model from LPG retail.
    const seller = q.replace(
      /(?:lpg|cooking gas)(?: (?:logistics|delivery|dispatch|business))? (?:software|app)/g,
      '',
    );
    return (
      lpg.test(seller) &&
      (application.test(q) ||
        business.test(q) ||
        expenses.test(q) ||
        /demand|sell|open|start|shop|outlet|retail|distrib\w*|safety|storag\w*|customers?|equip\w*|gas filling plant|category d|fire|cylinders?/.test(
          q,
        ))
    );
  }
  return false;
}

function sortByCost(routes: Route[], q: string) {
  const key =
    /working capital/.test(q) && !/start|total|combined/.test(q) ? 'workingCapital' : 'startup';
  return routes.toSorted((a, b) => (a[key]?.low ?? Infinity) - (b[key]?.low ?? Infinity));
}

function requestedSteps(q: string): string[] {
  const steps: string[] = [];
  if (application.test(q)) steps.push('permits');
  if (/safety|fire|safe\b|store\b|hse\b|near homes|zoning|storage/.test(q)) steps.push('safety');
  if (/first|win|subcontract|(?:find|reach|secure|get)\b.*(?:customer|order|client)/.test(q))
    steps.push('first-customer');
  else if (/buy\w*|customer|client|sell to|target|market for|purchas\w*/.test(q))
    steps.push('customers');
  if (/validate|test demand|demand|interview/.test(q)) steps.push('validation');
  if (/launch|prepare|rent|lease|qualify|onboard/.test(q)) steps.push('launch');
  if (
    /tools?|equipment|workshop|technolog\w*|partners?|spare|supplie\w*|calibration|cylinder|skill/.test(
      q,
    )
  )
    steps.push('equipment');
  if (/intelligence|atlas|\bmap\b/.test(q)) steps.push('intelligence');
  return steps;
}

const linksFor = (routes: Route[]) =>
  routes.map((route) => ({
    label: route.name + ' roadmap',
    href: linkAddress('business/' + route.id),
  }));

export function routes(ctx: Context): AskResponse | undefined {
  const { data, q } = ctx;
  if (
    /\b(fees?|profit\w*|funding|grants?|loans?|wholesale|prices?|filling stations?|conversion cent\w*|refiner\w*|haulage|how long|timeline|processing time|currency|turnover|margin\w*|revenue|percentage|exports?|retail price|per kg|kg|roi|production|jobs?|forecast\w*)\b/.test(
      q,
    )
  )
    return;
  if (
    /\b(pipelines?|map|assets?)\b/.test(q) &&
    !/\b(business|software|distribution|maintenance|roadmap)\b/.test(q)
  )
    return;
  if (/\b(?:lng|cng)\b/.test(q)) return;
  if (/filling plant/.test(q) && (expenses.test(q) || !application.test(q))) return;
  const named = data.routes.filter((route) => matches(route, q));
  const overall =
    business.test(q) &&
    /business routes?|roadmaps?|venture|afford|budget|naira|₦|each business|all businesses|start|business (?:ideas|opportunities|models|options)|compare|capital|cheapest|least|expensive|entrepreneur|cost|quote/.test(
      q,
    );
  if (!named.length && !overall) return;
  if (
    !named.length &&
    /\b(register|cac|permits?|licen[cs]\w*|other|build|open|bank|diesel|petrol|cng|solar|retail|farm|transport|trading|fuel)\b/.test(
      q,
    )
  )
    return;
  const all = sortByCost(named.length ? named : data.routes, q);
  const [first] = all;
  if (!first) return;
  const common = { intent: 'route' as const, entities: all.map((r) => r.id), links: linksFor(all) };
  if (!named.length && /quotes?|official|illustrative|real|estimates?/.test(q))
    return reply(ctx, {
      ...common,
      title: 'How the route costs were estimated',
      operation: 'describe',
      blocks: [text('Basis', data.site.notes.routeEstimates)],
      sources: [
        ...new Set(all.flatMap((r) => r.sources.filter((s) => /-fees$|-pricing$/.test(s)))),
      ],
    });
  const choose =
    /cheap\w*|least|lowest|smallest|entry.level|most (?:expensive|capital)|highest/.test(q);
  // In a route name, equipment is the service object, not necessarily the user's question.
  const selected = requestedSteps(q.replace(/equipment (maintenance|repair)/g, '$1'));
  const detail = selected.length > 0;
  const showCosts =
    expenses.test(q.replace(/\b(?:my|a) (?:\w+ ){0,4}startup\b|before spending money/g, '')) ||
    budget(q) !== undefined ||
    choose ||
    (!detail && !!named.length);
  const blocks: Block[] = [];
  const entities = new Set(common.entities);
  const sources = new Set<string>();
  const multiple = all.length > 1;
  if (
    named.some((route) => route.id === 'lpg-distribution') &&
    /\b(how many|how much|limit|maximum|capacity)\b.*\b(cylinders?|storage|storage capacity|can i store)\b/.test(
      q,
    ) &&
    !/cost|budget|spend/.test(q)
  ) {
    return reply(ctx, {
      ...common,
      kind: 'not_covered',
      title: 'No verified storage limit',
      blocks: [
        text(
          'Site safety',
          'The roadmap cannot establish a safe or permitted storage quantity. Confirm site, equipment and licence conditions with NMDPRA and the relevant local authorities before handling LPG.',
        ),
      ],
      sources: ['lpg-safety', 'lpg-category-d'],
    });
  }
  if (showCosts && geographic(ctx)) {
    blocks.push(
      text(
        'Coverage',
        'The estimates are national planning scenarios. They cannot establish costs in a particular state or compare locations.',
      ),
    );
    if (/compare|difference|versus|cheaper/.test(q) && named.length <= 1)
      return reply(ctx, {
        ...common,
        kind: 'not_covered',
        title: 'Local costs unavailable',
        blocks,
      });
  }
  if (showCosts && /[$£€]|\b(?:usd|dollars?|pounds?|eur|gbp)\b/.test(q))
    blocks.push(
      text('Currency', 'This snapshot has no exchange rate. I can show naira estimates only.'),
    );
  if (/security deposit|distance|near homes|at home|setback|zoning|residential/.test(q)) {
    const item = q.includes('deposit') ? 'a security deposit' : 'a verified site or distance rule';
    blocks.push(
      text(
        'Coverage',
        'This roadmap does not specify ' +
          item +
          '. Obtain written confirmation for the proposed activity and location.',
      ),
    );
    if (!detail)
      return reply(ctx, {
        ...common,
        kind: 'not_covered',
        title: first.name,
        blocks,
        sources: first.sources,
      });
  }
  if (showCosts) blocks.push(...costs(ctx, all));
  for (const route of all) {
    if (!detail && (!showCosts || (!expenses.test(q) && !choose)))
      blocks.push(text(route.name, route.promise));
    const ids = detail
      ? selected
      : !multiple && !expenses.test(q)
        ? ['customers', 'validation', 'permits', 'first-customer']
        : [];
    for (const id of ids) {
      const step = route.steps.find((s) => s.id === id);
      if (!step) continue;
      blocks.push(text((multiple ? route.name + ' · ' : '') + step.title, step.text));
    }
    if (ids.includes('permits') || ids.includes('safety')) {
      for (const permit of route.permits) {
        for (const cite of permit.cites) {
          const publisher = data.sources.find((s) => s.id === cite.source)?.publisherId;
          if (publisher) entities.add(publisher);
          sources.add(cite.source);
        }
      }
    }
    // Other steps use the general roadmap references. Permit citations come from the
    // matching records above, excluding unrelated provider pricing.
    if (showCosts || !ids.length || ids.some((id) => !['permits', 'safety'].includes(id))) {
      for (const source of route.sources) {
        if (showCosts || !/fees|pricing/.test(source)) sources.add(source);
      }
    }
  }
  if (selected.includes('permits') || selected.includes('safety'))
    blocks.push(
      text(
        'Before applying',
        'Confirm your exact activity and site with the relevant authority. The roadmap cannot establish eligibility or approval.',
      ),
    );
  const operation = multiple
    ? choose
      ? /most|highest/.test(q)
        ? 'max'
        : 'min'
      : showCosts || detail
        ? 'compare'
        : 'list'
    : 'describe';
  return reply(ctx, {
    ...common,
    entities: [...entities],
    sources: [...sources],
    operation,
    blocks,
    title: multiple ? (showCosts ? 'Compare planning costs' : 'Business routes') : first.name,
  });
}
