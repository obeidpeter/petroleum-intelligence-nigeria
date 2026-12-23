import { formatDate } from '../../../shared/format.ts';
import type { PageProps } from '../../app/page.ts';
import { Icon } from '../../components/icon/icon.tsx';
import { PageHeader } from '../../components/page-header/page-header.tsx';
import { RouteCards } from '../../components/route-cards/route-cards.tsx';
import { Headline } from './headline.tsx';
import { MapPreview } from './map-preview.tsx';
import { Trend } from './trend.tsx';
import './overview.css';

export function Overview({ dataset }: PageProps) {
  return (
    <>
      <PageHeader
        label="National dashboard"
        title="Petroleum Intelligence"
        summary="Explore Nigeria’s reported oil and gas production, domestic gas sales and petroleum infrastructure."
      >
        <span class="date-tag">
          <Icon name="calendar" />
          Sources checked {formatDate(dataset.checkedOn)}
        </span>
      </PageHeader>
      <div class="metrics">
        <Headline dataset={dataset} id="combined" label="Oil and condensate" icon="oil" />
        <Headline dataset={dataset} id="crude" label="Crude oil only" icon="oil" />
        <Headline dataset={dataset} id="domestic" label="Domestic gas sales" icon="gas" />
      </div>
      <div class="dashboard-grid">
        <Trend dataset={dataset} />
        <MapPreview gis={dataset.gis} />
      </div>
      <section class="section" aria-labelledby="founders-preview">
        <div class="section-title">
          <h2 id="founders-preview">Entrepreneur hub</h2>
          <a href="#founders" class="text-button">
            Compare business routes
          </a>
        </div>
        <RouteCards routes={dataset.founders.routes} />
      </section>
    </>
  );
}
