import { formatCount, formatDate, formatNairaRange } from '../../../shared/format.ts';
import type { Founders } from '../../../shared/types.ts';
import { PageHeader } from '../../components/page-header/page-header.tsx';
import { RouteCards } from '../../components/route-cards/route-cards.tsx';
import { DataTable } from '../../components/table/data-table.tsx';
import './route-overview.css';

export const RouteOverview = ({ founders }: { founders: Founders }) => (
  <>
    <PageHeader
      label="Business roadmaps"
      title="Entrepreneur hub"
      summary={`Compare ${formatCount(founders.routes.length, 'route')} into Nigeria’s petroleum value chain and choose a first-customer experiment.`}
    />
    <div class="founder-hero">
      <div>
        <h2>Start with a customer problem</h2>
        <p>
          Compare startup and working capital, the evidence to collect, and what you need in place
          before you can sell.
        </p>
      </div>
      <span class="tag">Estimates · {formatDate(founders.estimate_as_of)}</span>
    </div>
    <RouteCards routes={founders.routes} />
    <section class="card pad section">
      <h2>Compare costs and entry points</h2>
      <DataTable
        columns={['Business route', 'Startup', 'Working capital', 'First-customer strategy']}
      >
        {founders.routes.map((route) => (
          <tr key={route.id}>
            <td>
              <a href={`#founders/${route.id}`}>{route.name}</a>
            </td>
            <td>{formatNairaRange(route.startup_ngn)}</td>
            <td>{formatNairaRange(route.working_capital_ngn)}</td>
            <td>{route.first_customer}</td>
          </tr>
        ))}
      </DataTable>
      <p class="caption">{founders.estimate_method}</p>
    </section>
  </>
);
