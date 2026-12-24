import { useEffect, useState } from 'preact/hooks';
import { recordFile, type RecordDetails } from '../../../shared/record-details.ts';
import { fetchJson } from '../../lib/fetch-json.ts';

export type LoadedDetails =
  | { state: 'waiting' }
  | { state: 'ready'; details: RecordDetails }
  | { state: 'failed'; retry: () => void };

/** The records that were opened so far. Going back to one asks for nothing. */
const known = new Map<string, RecordDetails>();

/** The rest of the record that is open. The page has it already for the one that it began with. */
export function useDetails(
  id: string,
  written: { id: string; details: RecordDetails } | undefined,
): LoadedDetails {
  const [failed, setFailed] = useState('');
  const [, setLoaded] = useState('');
  const [turn, setTurn] = useState(0);
  const details = id === written?.id ? written.details : known.get(id);
  const isMissing = Boolean(id) && !details;
  useEffect(() => {
    if (!isMissing) return;
    const leaving = new AbortController();
    setFailed('');
    fetchJson<RecordDetails>(recordFile(id), leaving.signal).then(
      (found) => {
        known.set(id, found);
        setLoaded(id);
      },
      () => {
        if (!leaving.signal.aborted) setFailed(id);
      },
    );
    return () => leaving.abort();
  }, [id, isMissing, turn]);
  if (details) return { state: 'ready', details };
  if (id && failed === id) return { state: 'failed', retry: () => setTurn((last) => last + 1) };
  return { state: 'waiting' };
}
