// The assistant under test. GOLDEN_ASSISTANT=new asks the new one; without it, the first one is
// asked, because the site still uses that.
import { fileURLToPath } from 'node:url';
import { siteData } from '../../src/data/dataset.ts';
import { loadData } from '../../src/data/load.ts';
import type { Ask } from './lib/report.ts';

export const assistants = ['legacy', 'new'] as const;
export type AssistantName = (typeof assistants)[number];

export interface Subject {
  ask: Ask;
  /** The months that it is asked about, when that is not all of them. */
  isAsked?: (series: string, period: string) => boolean;
}

export async function loadAssistant(name: AssistantName): Promise<Subject> {
  if (name === 'legacy') {
    const { askLegacy, isAsked } = await import('./legacy.ts');
    return { ask: askLegacy, isAsked };
  }
  const { answer } = await import('../../src/assistant/index.ts');
  const data = siteData(await loadData(fileURLToPath(new URL('../../data', import.meta.url))));
  return { ask: (question, now) => answer(data, question, { now }) };
}
