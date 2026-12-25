import { predict, type Task } from './model.ts';
import { standsAsTaught, type Left } from './usage.ts';
import { config } from './weights.ts';

const neutral = new Set(
  'a an the this that these it we you i my us our your as to is was were are do did does has have had would could should can may please kindly how what which much many for at and between from of in on about by across per during over through with give tell show me get see know need like want find look up check nigeria nigerian national nationwide country nation whole public record records reports report reported reporting data numbers table tables statistics figure figures value values amount quantity month months year monthly really according exactly'.split(
    ' ',
  ),
);

// The label proposes a plan, never a value. Only allow extra vocabulary
// whitelisted by the caller for the matched quantity or record. A word that
// the exact path could not use must also be explained by the plan. Without
// word from the exact path, that is every word.
export function propose(
  text: string,
  extra = '',
  left: Left = () => ({ obstacle: 'unknown' }),
): Exclude<Task, 'reject'> | undefined {
  const result = predict(text);
  if (!result || result.task === 'reject' || result.probability < 0.8 || result.margin < 0.55)
    return;
  const words = new Set<string>([...config.allowed[result.task], ...extra.split(' ')]);
  if (!text.split(' ').every((w) => neutral.has(w) || words.has(w))) return;
  if (!standsAsTaught(result.task, text, left)) return;
  return result.task;
}
