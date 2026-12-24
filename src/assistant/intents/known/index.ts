// Questions that people put in words of their own, answered with the sentence of the site that says
// it: see table.ts and duties.ts. This intent goes before every search, because it knows what its
// words mean.
import { replyingWith } from '../reply.ts';
import { replyFromRows } from '../rows.ts';
import { known } from './table.ts';

export default replyingWith(60, (q, ctx) => replyFromRows(known, q, ctx));
