import { useEffect, useState } from 'preact/hooks';
import type { Dataset } from '../../shared/types.ts';
import { fetchJson } from '../lib/fetch-json.ts';

export function useDataset(): Dataset | 'loading' | 'failed' {
  const [dataset, setDataset] = useState<Dataset | 'loading' | 'failed'>('loading');
  useEffect(() => {
    fetchJson<Dataset>('/data/public.json').then(setDataset, () => setDataset('failed'));
  }, []);
  return dataset;
}
