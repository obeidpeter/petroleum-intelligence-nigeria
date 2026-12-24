import { formatCount } from '../../../shared/format.ts';
import { upperFirst } from '../../../shared/words.ts';
import { authorityOf } from '../../lib/authorities.ts';
import { listedSource } from '../../lib/cites.ts';
import { entriesOf } from '../../lib/entries.ts';
import type { PageModule, PageRequest } from '../../lib/page.ts';
import { quote, readQuery } from '../../lib/query.ts';
import { toDescription, toTitle } from '../../lib/text.ts';
import { FeesPage, type FeesProps } from './fees.tsx';
import { matching } from './matching.ts';
import { authorityOptions, filtersOf } from './parameters.ts';
import { authoritiesOf, feesOf, shortName, toSchedules } from './rows.ts';

function load({ site, query }: PageRequest): FeesProps {
  const { values, notices } = readQuery(query, filtersOf(site));
  const { q, authority } = values;
  const options = authorityOptions(site);
  const chosen = options.find(({ id }) => id === authority);

  const all = feesOf(site);
  const { found: matches, readAs, meant } = q ? matching(all, q) : { found: all };
  const found = matches.filter(
    ({ schedule }) => !chosen || shortName(schedule.authority) === chosen.name,
  );
  const sources = [...new Set(authoritiesOf(site).flatMap((name) => sourcesOf(site, name)))];
  return {
    q,
    authority: chosen,
    options,
    notices,
    readAs: found.length ? readAs : undefined,
    meant: site.routes
      .filter(({ name }) => meant?.includes(name))
      .map(({ id, name }) => ({ to: `business/${id}`, label: name })),
    count: found.length,
    total: all.length,
    elsewhere: matches.length - found.length,
    businesses: site.routes.length,
    schedules: toSchedules(found).map((schedule) => ({
      ...schedule,
      authority: authorityOf(site, schedule.authority),
      whole: all.filter((item) => item.schedule.id === schedule.id).length,
      document: listedSource(site, { source: schedule.source }),
      gaps: site.get('sources', schedule.source).gaps,
    })),
    documents: sources.map((source) => listedSource(site, { source })),
    comparedOn: [...new Set(site.fees.map(({ retrievedOn }) => retrievedOn))].sort(),
    guides: site.guide
      .filter(({ fees }) => fees)
      .map(({ id, title }) => ({ to: `guide/${id}`, label: title })),
  };
}

/** The documents that an authority sets its fees in. */
const sourcesOf = (site: PageRequest['site'], authority: string) =>
  site.fees.filter((table) => table.authority === authority).map(({ source }) => source);

export default {
  id: 'fees',
  paths: ['/business/fees'],
  load,
  head({ q, authority, count, total, options }) {
    const names = options.map(({ name }) => name).join(', ');
    const chosen = [q && quote(q), authority?.name].filter(Boolean).join(', ');
    return {
      title: toTitle(
        chosen ? `Official fees: ${chosen}` : 'Official fees for oil and gas permits in Nigeria',
      ),
      description: toDescription(
        chosen
          ? `${upperFirst(formatCount(count, 'fee'))} of ${total} for ${chosen}, as the schedules print them, with the place in the document.`
          : `${total} fees that ${names} print in their schedules: the amount, what it is for, the page, and whether it is in force.`,
      ),
    };
  },
  component: FeesPage,
  addresses: () => ['/business/fees'],
  examples: () => [
    '/business/fees?authority=nuprc',
    '/business/fees?q=filling+station',
    '/business/fees?q=calibration&authority=nmdpra',
  ],
  search: (site) => entriesOf(site, 'fees'),
} satisfies PageModule<FeesProps>;
