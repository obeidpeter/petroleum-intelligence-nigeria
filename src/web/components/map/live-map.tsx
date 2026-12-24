import type { RefObject } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { Drawing } from './drawing.tsx';
import { useMapContent } from './files.ts';
import type { MapFilter } from './filter.ts';
import { useFrame } from './frame.ts';
import { MapMessage } from './messages.tsx';
import { LiveNotes } from './notes.tsx';
import { Picture } from './picture.tsx';
import type { Still } from './still.ts';
import type { Box, ViewName } from './view.ts';

/** What a page can ask of its map. */
export interface MapControls {
  /** Shows a part of the map: one with a name, a box such as that of a state, or the start. */
  show(what: ViewName | Box | 'home'): void;
  /** Moves the map to a record. */
  showRecord(id: string): void;
  /** Takes the keyboard to the map. */
  focus(): void;
}

export interface LiveMapProps {
  /** The start of the ids inside. Different for each map on a page. */
  id: string;
  /** What the worker wrote. It stands there until the map has loaded. */
  still: Still;
  /** What the button for the whole map shows, and the map at first. */
  home: ViewName | Box;
  /** What a phone shows first instead. Its still has the same view as `onPhone`. */
  onPhone?: ViewName | Box;
  /** The label of that button: "Show the whole country". */
  homeLabel: string;
  filter?: MapFilter;
  /** The only records on this map, for a map that is about one of them. */
  only?: readonly string[];
  /**
   * The id of the record that is chosen. When the page changes it, the map moves there. It stays
   * where it is when the record was pressed on the map.
   */
  chosen?: string | undefined;
  /** The place in the address, as onMove() gave it. */
  place?: string | undefined;
  /** A mark was pressed. The page sets `chosen`. */
  onChoose?: ((id: string) => void) | undefined;
  /** The land of a state was pressed. Without this the states cannot be pressed. */
  onState?: ((id: string) => void) | undefined;
  /** Takes away all filters, for the button beside "the filters hide it". */
  onClear?: (() => void) | undefined;
  /** The map has moved. The text is for the address. */
  onMove?: ((place: string) => void) | undefined;
  controls?: RefObject<MapControls | null>;
  /**
   * True for a map that is the page: the wheel and one finger move it. Otherwise they move the
   * page, and Ctrl with the wheel or two fingers move the map.
   */
  isPage?: boolean;
  /** Said when no facility fits. Left out: that none fits the filters. */
  nothing?: string;
  /** False when the page says the name of the chosen record beside the map. */
  withPlate?: boolean;
}

/**
 * The map that works. It draws `still` first, exactly as the worker wrote it, then loads its two
 * files and takes over. It is a part of an island and fills the height that its place has.
 */
export function LiveMap(props: LiveMapProps) {
  const { id, still, isPage } = props;
  const host = useRef<HTMLDivElement>(null);
  const loaded = useMapContent();
  const frame = useFrame(host);
  const [missing, setMissing] = useState<readonly string[]>();
  return (
    <div class={isPage ? 'map-view map-view-live map-view-page' : 'map-view map-view-live'}>
      <div class="map-view-area" ref={host}>
        {loaded.state === 'ready' && frame ? (
          <Drawing {...props} content={loaded.content} frame={frame} onNames={setMissing} />
        ) : (
          <>
            <Picture id={id} still={still} />
            <div class="map-view-rim" />
          </>
        )}
        {loaded.state === 'waiting' && <MapMessage>Loading the map</MapMessage>}
        {loaded.state === 'failed' && (
          <MapMessage action="Try again" onAction={loaded.retry} isProblem>
            The map did not load. This picture shows the same facilities.
          </MapMessage>
        )}
      </div>
      <LiveNotes still={still} missing={missing} />
    </div>
  );
}
