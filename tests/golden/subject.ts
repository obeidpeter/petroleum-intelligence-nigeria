// The assistant under test. GOLDEN_ASSISTANT=new asks the new one; without it, the first one is
// asked, because the site still uses that.
import { fileURLToPath } from 'node:url';
import { siteData } from '../../src/data/dataset.ts';
import { loadData } from '../../src/data/load.ts';
import type { Ask } from './lib/report.ts';

export const assistants = ['legacy', 'new'] as const;
export type AssistantName = (typeof assistants)[number];

export async function loadAssistant(name: AssistantName): Promise<Ask> {
  if (name === 'legacy') return (await import('./legacy.ts')).askLegacy;
  const { answer } = await import('../../src/assistant/index.ts');
  const data = siteData(await loadData(fileURLToPath(new URL('../../data', import.meta.url))));
  return (question, now) => answer(data, question, { now });
}
