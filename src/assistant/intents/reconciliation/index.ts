// Questions about the figures themselves: why two official ones differ and which one this site uses,
// whether a figure was changed, and whether an amount is right.
import type { IntentModule } from '../../contract.ts';
import { readRequest } from './read.ts';

const reconciliation: IntentModule = {
  priority: 90,
  score: (question, ctx) => readRequest(question, ctx) ?? null,
  run: (question, ctx) => readRequest(question, ctx)?.run() ?? null,
};
export default reconciliation;
