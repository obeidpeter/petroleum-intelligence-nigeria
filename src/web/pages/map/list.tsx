import type { Query } from '../../../shared/links.ts';
import type { MapLayer } from '../../../shared/map-records.ts';
import { JumpLink } from '../../components/link/site-link.tsx';
import { MarkSheet } from '../../components/layer-shape/layer-shape.tsx';
import { shapeState } from '../../components/layer-shape/shapes.ts';
import { RecordEntry, RecordList } from '../../components/record-entry/record-entry.tsx';
import type { Row } from './listing.ts';

interface Props {
  rows: readonly Row[];
  layers: readonly MapLayer[];
  /** The filters, for the links of a page without scripts. */
  filters: Query;
  /** The id of the facility that is chosen. */
  current: string;
  /** Left out while the page cannot follow a link itself. */
  onChoose?: ((id: string) => void) | undefined;
}

const sheet = 'map-marks';

/** The facilities that fit the filters, by name. */
export function FacilityList({ rows, layers, filters, current, onChoose }: Props) {
  const known = rows.flatMap((row) => {
    const layer = layers.find(({ id }) => id === row.layer);
    return layer ? [{ ...row, layer }] : [];
  });
  return (
    <>
      <MarkSheet
        id={sheet}
        marks={known.map(({ layer: { shape, group }, status, approximate = false }) => ({
          shape,
          group,
          state: shapeState(status),
          approximate,
        }))}
      />
      <RecordList label="Facilities" besideLegend>
        {known.map(({ id, name, layer, status, geography, approximate = false }) => (
          <RecordEntry
            name={name}
            to={`map/${id}`}
            query={filters}
            layer={layer}
            status={status}
            detail={geography}
            approximate={approximate}
            current={id === current}
            sheet={sheet}
            onFollow={onChoose && (() => onChoose(id))}
            after={
              id === current && (
                <JumpLink class="skip map-skip" to="map-record">
                  Go to the record of {name}
                </JumpLink>
              )
            }
            key={id}
          />
        ))}
      </RecordList>
    </>
  );
}
