import type { Source } from '../../../shared/types.ts';
import type { PageProps } from '../../app/page.ts';
import { ExternalLink } from '../../components/external-link/external-link.tsx';
import { PageHeader } from '../../components/page-header/page-header.tsx';
import { DataTable } from '../../components/table/data-table.tsx';
import './sources.css';

export function Sources({ dataset }: PageProps) {
  return (
    <>
      <PageHeader
        label="Provenance and coverage"
        title="Sources & methods"
        summary="Find publication dates, reporting periods, definitions and gaps behind the dashboard and atlas."
      />
      <div class="sources-grid">
        {Object.entries(dataset.sources).map(([id, source]) => (
          <SourceCard key={id} source={source} />
        ))}
      </div>
      <section class="card pad section">
        <h2>Data dictionary</h2>
        <DataTable columns={['Field', 'Definition']}>
          {Object.entries(dataset.metrics).map(([id, metric]) => (
            <tr key={id}>
              <td>
                {id} · {metric.name}
              </td>
              <td>
                {metric.description} Unit: {metric.unit}.
              </td>
            </tr>
          ))}
          <tr>
            <td>period, geography</td>
            <td>Calendar month (YYYY-MM) and national geography for production or sales.</td>
          </tr>
          <tr>
            <td>value, status</td>
            <td>
              Reported value or null. Status may be reported, provisional, revised or missing. Zero
              is a recorded value. Revised is reserved for documented replacements.
            </td>
          </tr>
          <tr>
            <td>point, route, precision</td>
            <td>
              Approximate WGS84 anchor or schematic corridor, with the precision stated in each
              asset profile.
            </td>
          </tr>
          <tr>
            <td>source and method</td>
            <td>
              Publisher, direct URL, publication date, covered period, geography, unit, caveats,
              reuse and update cadence.
            </td>
          </tr>
        </DataTable>
      </section>
      <section class="card pad section">
        <h2>Reconciliation and coverage</h2>
        <p class="subheading">{dataset.reconciliation}</p>
        <p class="subheading">
          Oil and gas cover different periods. National production data cannot be allocated to
          states from terminal or stream names. The atlas contains selected public examples and does
          not measure site status or market share.
        </p>
        <div class="actions">
          <a class="button" href="/data/public.json" download="petroleum-public-data.json">
            Download public dataset and metadata
          </a>
          <a class="button" href="/data/nigeria-adm1.geojson" download="nigeria-adm1-pilot.geojson">
            Download boundary GeoJSON
          </a>
        </div>
      </section>
    </>
  );
}

const SourceCard = ({ source }: { source: Source }) => (
  <article class="card source-item">
    <span class="tag">{source.geography}</span>
    <h3>
      <ExternalLink href={source.url}>{source.title}</ExternalLink>
    </h3>
    <p>{source.method}</p>
    <p class="meta">
      {source.published} · {source.period}
    </p>
    <p class="meta">
      {source.units} · {source.frequency}
    </p>
    <p>{source.gaps}</p>
    <p class="meta">{source.reuse}</p>
    {source.catalogue && (
      <p>
        <ExternalLink href={source.catalogue}>Report catalogue</ExternalLink>
      </p>
    )}
  </article>
);
