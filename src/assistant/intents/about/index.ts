// Questions about the site itself in words of their own: see table.ts. The intent site/ knows the
// usual ones word by word and goes first.
import { replyingWith } from '../reply.ts';
import { replyFromRows } from '../rows.ts';
import { aboutSite } from './table.ts';

export default replyingWith(40, (q, ctx) => replyFromRows(aboutSite, q, ctx));
