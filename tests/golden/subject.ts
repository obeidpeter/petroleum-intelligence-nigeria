// The production assistant. The test harness supplies the clock, never the answers.
import { fileURLToPath } from 'node:url';
import { answerQuestion } from '../../src/assistant/index.ts';
import { siteData } from '../../src/data/dataset.ts';
import { loadData } from '../../src/data/load.ts';

const data = siteData(await loadData(fileURLToPath(new URL('../../data', import.meta.url))));
export const ask = (question: string, now: string) => answerQuestion(data, question, now);
