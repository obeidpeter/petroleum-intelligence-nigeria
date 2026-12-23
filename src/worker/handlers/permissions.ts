import { json } from '../respond.ts';
import { isReviewer } from '../reviewer.ts';
import type { Handler } from '../router.ts';

export const permissions: Handler = ({ request, env }) =>
  json({ role: isReviewer(request, env) ? 'reviewer' : 'public-data viewer' });
