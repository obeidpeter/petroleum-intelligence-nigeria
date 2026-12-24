// What people want to check, in words that no other intent knows. It speaks last: only a question
// that nobody else has an answer to comes here.
import { replyingWith } from '../reply.ts';
import { replyFromRows } from '../rows.ts';
import { checks } from './table.ts';

export default { ...replyingWith(1, (q, ctx) => replyFromRows(checks, q, ctx)), speaksLast: true };
