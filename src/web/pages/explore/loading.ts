// The figures of the measures that a reader chooses. The page brings those of the measures that it
// was opened with, and the others come from /data/v1/shown/ when they are chosen.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { oncePer } from '../../../shared/once.ts';
import { packedFile, unpackMeasure, type PackedMeasure } from '../../../shared/packed.ts';
import type { ShownMeasure } from '../../../shared/shown.ts';
import { fetchJson } from '../../lib/fetch-json.ts';

/** The worker gets the same measures with every request for them. */
const unpackOnce = oncePer(unpackMeasure);

interface Loaded {
  /** The chosen measures that are here, in the order in which they were chosen. */
  measures: ShownMeasure[];
  /** The ids of the chosen ones that are on their way. */
  waiting: string[];
  /** The ids of the chosen ones that did not arrive. */
  failed: string[];
  tryAgain: () => void;
}

export function useMeasures(own: readonly PackedMeasure[], chosen: readonly string[]): Loaded {
  const [known, setKnown] = useState(
    () => new Map(own.map((packed) => [packed.id, unpackOnce(packed)])),
  );
  const [failed, setFailed] = useState<readonly string[]>([]);
  const asked = useRef(new Set<string>());
  useEffect(() => {
    for (const id of chosen) {
      if (known.has(id) || asked.current.has(id) || failed.includes(id)) continue;
      asked.current.add(id);
      fetchJson<{ measure: PackedMeasure }>(packedFile(id))
        // Fails as well when a newer version of the site has put it into another form.
        .then(({ measure }) => unpackMeasure(measure))
        .then(
          (measure) => setKnown((all) => new Map(all).set(id, measure)),
          () => setFailed((all) => [...all, id]),
        )
        .finally(() => asked.current.delete(id));
    }
  }, [chosen, known, failed]);
  const measures = useMemo(() => chosen.flatMap((id) => known.get(id) ?? []), [chosen, known]);
  return {
    measures,
    waiting: chosen.filter((id) => !known.has(id) && !failed.includes(id)),
    failed: chosen.filter((id) => !known.has(id) && failed.includes(id)),
    tryAgain: () => setFailed([]),
  };
}
