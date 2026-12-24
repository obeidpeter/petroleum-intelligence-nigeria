import { linkAddress, type Query } from '../../../shared/links.ts';
import type { MapLayer, MapRecord } from '../../../shared/map-records.ts';
import type { FieldOption } from '../../components/field/field.tsx';
import { SelectField, TextField } from '../../components/field/field.tsx';
import { FilterItem } from '../../components/filter-bar/filter-bar.tsx';
import { LayerShape } from '../../components/layer-shape/layer-shape.tsx';
import { describeStatus, isApproximate, shapeState } from '../../components/layer-shape/shapes.ts';
import { SiteLink } from '../../components/link/site-link.tsx';
import { LiveForm } from '../../components/live-form/live-form.tsx';
import { Empty } from '../../components/message/message.tsx';
import { AddressNotice } from '../../components/notice/notice.tsx';
import { PageTop } from '../../components/page-top/page-top.tsx';
import { Table } from '../../components/table/table.tsx';
import { quote, type QueryNotice } from '../../lib/query.ts';
import { countWords } from './words.ts';

export type TableRow = Pick<
  MapRecord,
  'id' | 'name' | 'geography' | 'operator' | 'status' | 'precision'
> & { layer: MapLayer; statusAsOf?: string | undefined };

export interface TableProps {
  notices: readonly QueryNotice[];
  q: string;
  longest: number;
  /** The value of each field, and what it can be. */
  layer: string;
  layers: readonly FieldOption[];
  state: string;
  states: readonly FieldOption[];
  status: string;
  statuses: readonly FieldOption[];
  /** As many as there is room for. */
  rows: TableRow[];
  found: number;
  total: number;
  /** What is chosen, in words. */
  chosen: readonly string[];
  /** The filters, for the way to the map. */
  filters: Query;
}

/** Every facility with its kind, place, operator and status: the map in words. */
export const TablePage = ({
  notices,
  q,
  longest,
  layer,
  layers,
  state,
  states,
  status: chosenStatus,
  statuses,
  rows,
  found,
  total,
  chosen,
  filters,
}: TableProps) => (
  <div class="page">
    <PageTop
      title="List of facilities"
      place={{ above: [{ to: 'map' }], here: 'List' }}
      lede="Everything that is on the map, with who runs it and what the sources last reported. These are facilities that public sources name, not a full list."
    >
      <AddressNotice notices={notices} />
    </PageTop>
    <LiveForm
      results="map-facilities"
      action={linkAddress('assets')}
      label="Filter the facilities"
      count={countWords(found, total)}
      chosen={[q && quote(q), ...chosen]}
    >
      {/* Without it the address shows the map. */}
      <input type="hidden" name="view" value="list" />
      <FilterItem size="wide">
        <TextField
          id="map-words"
          name="q"
          type="search"
          label="Name or operator"
          value={q}
          longest={longest}
        />
      </FilterItem>
      <FilterItem size="half">
        <SelectField id="map-layer" name="layers" label="Kind" value={layer} options={layers} />
      </FilterItem>
      <FilterItem size="half">
        <SelectField id="map-state" name="state" label="State" value={state} options={states} />
      </FilterItem>
      <FilterItem size="half">
        <SelectField
          id="map-status"
          name="status"
          label="Status"
          value={chosenStatus}
          options={statuses}
        />
      </FilterItem>
    </LiveForm>
    <div id="map-facilities" class="map-table">
      {rows.length ? (
        <>
          <p class="map-link">
            <SiteLink to="map" query={filters}>
              Show {found === 1 ? 'it' : 'them'} on the map
            </SiteLink>
          </p>
          <Table
            caption="Facilities with their place, operator and status"
            phones="brief"
            rows={rows}
            rowId={({ id }) => id}
            columns={[
              {
                head: 'Facility',
                cell: ({ id, name, layer: { shape, group, singular }, status, precision }) => (
                  <LayerShape
                    shape={shape}
                    group={group}
                    state={shapeState(status)}
                    approximate={isApproximate(precision)}
                  >
                    <SiteLink to={`assets/${id}`}>{name}</SiteLink>
                    <small class="map-table-kind">{singular}</small>
                  </LayerShape>
                ),
              },
              { head: 'Place', cell: ({ geography }) => geography },
              { head: 'Operator', cell: ({ operator }) => operator },
              {
                head: 'Status',
                cell: ({ status, statusAsOf }) => describeStatus(status, statusAsOf),
                small: true,
                oneLine: true,
              },
            ]}
          />
        </>
      ) : (
        <Empty title="No facility fits the filters">
          A public source may not describe it yet. The map holds only what a published document
          supports.
        </Empty>
      )}
      {found > rows.length && (
        <p>
          These are the first {rows.length} by name. A name, a kind or a state above finds the
          others.
        </p>
      )}
    </div>
  </div>
);
