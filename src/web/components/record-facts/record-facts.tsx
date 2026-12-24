import type { ComponentChildren } from 'preact';
import { formatDate, formatNumber } from '../../../shared/format.ts';
import type { MapRecord } from '../../../shared/map-records.ts';
import type { RecordDetails } from '../../../shared/record-details.ts';
import { upperFirst } from '../../../shared/words.ts';
import { Facts, NotStated, type Fact } from '../facts/facts.tsx';
import { describeStatus } from '../layer-shape/shapes.ts';
import { precisionWords } from '../map/words.ts';
import { SourceLink } from '../source/source.tsx';

/** A sentence from a record ends with a full stop, whether the record has one or not. */
const sentence = (text: string): string => (/[.?]$/.test(text) ? text : `${text}.`);

type Placed = Pick<MapRecord, 'status' | 'precision' | 'operator'>;

/**
 * What a source reports, and for which day. A record has no status when the sources say nothing,
 * show no date or disagree, so the words have to fit all three.
 */
export const StatusValue = ({
  status,
  asOf,
}: {
  status: MapRecord['status'];
  asOf?: string | undefined;
}) =>
  status === 'not-stated' ? (
    <>
      <NotStated>No clear status in the sources.</NotStated> That does not mean closed.
    </>
  ) : (
    <>{describeStatus(status, asOf)}</>
  );

/** How exact the mark is, and why it stands where it does. */
export const PositionValue = ({
  precision,
  note,
}: {
  precision: MapRecord['precision'];
  note?: string | undefined;
}) => (
  <>
    <b>{upperFirst(precisionWords[precision])}.</b>
    {note && ` ${sentence(note)}`}
  </>
);

/** A capacity with what it counts, the day and the source. It is what was built, not what flows. */
export const CapacityValue = ({
  capacity: { value, unit, basis, asOf, source },
}: {
  capacity: NonNullable<RecordDetails['capacity']>;
}) => (
  <>
    <b>
      {formatNumber(value, Number.isInteger(value) ? 0 : 1)} {unit}
    </b>
    <small class="record-facts-more">
      {sentence(basis)} As of {formatDate(asOf)}. Source: <SourceLink {...source} />
    </small>
  </>
);

/** Each source with what it supports. The first one is the main source of the record. */
export const EvidenceList = ({ evidence }: Pick<RecordDetails, 'evidence'>) => (
  <ul class="record-facts-evidence" role="list">
    {evidence.map(({ supports, locator, ...source }, index) => (
      <li key={index}>
        <SourceLink {...source} />
        <small class="record-facts-more">
          {sentence(supports)}
          {locator && ` ${sentence(locator)}`}
        </small>
      </li>
    ))}
  </ul>
);

interface Props {
  record: Placed;
  /** Left out while they are on their way: then the values that are known already are shown. */
  details?: RecordDetails | undefined;
  /** What this page adds, before what supports the record. */
  more?: readonly Fact[];
  across?: boolean;
}

/**
 * What the sources say about a facility: its status with the day, its capacity with what that
 * counts, how exact its place is, who runs and who owns it, and what supports all of it.
 */
export const RecordFacts = ({ record, details, more = [], across = false }: Props) => (
  <Facts facts={toFacts(record, details, more)} across={across} />
);

function toFacts(
  { status, precision, operator }: Placed,
  details: RecordDetails | undefined,
  more: readonly Fact[],
): Fact[] {
  const { statusAsOf, precisionNote, capacity, owners, evidence } = details ?? {};
  const fact = (term: string, value: ComponentChildren, wide = false): Fact => ({
    term,
    value,
    ...(wide ? { wide } : {}),
  });
  return [
    fact('Status', <StatusValue status={status} asOf={statusAsOf} />),
    ...(capacity ? [fact('Capacity', <CapacityValue capacity={capacity} />)] : []),
    fact('Position on the map', <PositionValue precision={precision} note={precisionNote} />),
    fact('Operator', operator ?? <NotStated>Not stated in the sources</NotStated>),
    ...(owners ? [fact(owners.length === 1 ? 'Owner' : 'Owners', owners.join(', '))] : []),
    ...more,
    ...(evidence ? [fact('What supports it', <EvidenceList evidence={evidence} />, true)] : []),
  ];
}
