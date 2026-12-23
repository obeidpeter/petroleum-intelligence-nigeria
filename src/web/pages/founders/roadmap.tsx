import type { ComponentChildren } from 'preact';
import { formatDate, formatNairaRange } from '../../../shared/format.ts';
import type { BusinessRoute, Founders, GuidanceSource } from '../../../shared/types.ts';
import { DocumentList } from '../../components/document-list/document-list.tsx';
import { ExternalLink } from '../../components/external-link/external-link.tsx';
import { PageHeader } from '../../components/page-header/page-header.tsx';
import './roadmap.css';

/** The atlas view to offer with a route. Without an entry the link opens the atlas as it is. */
const atlasViews: Readonly<Record<string, string>> = {
  'gas-logistics-software': 'gas',
  'oilfield-equipment-maintenance': 'terminal',
  'lpg-distribution': 'bonny',
};

interface RoadmapProps {
  founders: Founders;
  route: BusinessRoute;
}

export function Roadmap({ founders, route }: RoadmapProps) {
  const atlasView = atlasViews[route.id];
  return (
    <>
      <PageHeader label="Entrepreneur roadmap" title={route.name} summary={route.promise}>
        <a class="button" href="#founders">
          Compare all routes
        </a>
      </PageHeader>
      <div class="founder-detail">
        <article class="card pad">
          <h2>From idea to first customer</h2>
          <Step title="Customers and business model" text={route.target_customers} />
          <Step title="Validate demand" text={route.validation} />
          <Step title="Prepare to launch" text={route.launch} />
          <Step title="Pursue a first paid engagement" text={route.first_customer} />
          <Step title="Equipment, software and partners" text={route.equipment_and_partners} />
          <Step title="Permits and local content" text={route.regulation} />
          <Step title="Safety and operating responsibilities" text={route.safety} />
          <Step title="Use the intelligence" text={route.intelligence_link}>
            <a class="button tonal" href={atlasView ? `#atlas/${atlasView}` : '#atlas'}>
              Explore related infrastructure
            </a>
          </Step>
        </article>
        <Costs founders={founders} route={route} />
      </div>
    </>
  );
}

const Step = ({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: ComponentChildren;
}) => (
  <section class="roadmap-step">
    <h3>{title}</h3>
    <p>{text}</p>
    {children}
  </section>
);

const Costs = ({ founders, route }: RoadmapProps) => (
  <aside class="card pad">
    <h2>Capital and assumptions</h2>
    <div class="costs">
      <div>
        Startup <b>{formatNairaRange(route.startup_ngn)}</b>
      </div>
      <div>
        Working capital <b>{formatNairaRange(route.working_capital_ngn)}</b>
      </div>
    </div>
    <p class="small">Illustrative planning allowances · {formatDate(founders.estimate_as_of)}</p>
    <table class="amount-table">
      <thead>
        <tr>
          <th scope="col">Startup allowance</th>
          <th scope="col">₦m</th>
        </tr>
      </thead>
      <tbody>
        {route.startup_items_m_ngn.map(([name, low, high]) => (
          <tr key={name}>
            <td>{name}</td>
            <td>
              {low}–{high}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    <p class="caption">{route.working_capital_basis}</p>
    <p class="caption">{route.cost_basis_note}</p>
    <p class="caption">{founders.estimate_method}</p>
    <hr />
    <h3>Official guidance and benchmarks</h3>
    <DocumentList>
      {route.source_ids.map((id) => {
        // The build checks that the source exists.
        const source = founders.sources[id] as GuidanceSource;
        return (
          <li key={id}>
            <ExternalLink href={source.url}>{source.title}</ExternalLink>
            <br />
            <small>
              {source.date} · {source.caveat}
            </small>
          </li>
        );
      })}
    </DocumentList>
  </aside>
);
