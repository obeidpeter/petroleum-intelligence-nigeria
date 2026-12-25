// The assistant under test, as the worker of the site calls it, with all of data/.
import { fileURLToPath } from 'node:url';
import { answer } from '../../src/worker/understanding/index.ts';
import { siteData } from '../../src/data/dataset.ts';
import { loadData } from '../../src/data/load.ts';
import type { Ask } from './lib/report.ts';

export async function loadAssistant(): Promise<Ask> {
  const data = siteData(await loadData(fileURLToPath(new URL('../../data', import.meta.url))));
  return (question, now) => answer(data, question, { now });
}
