import { json } from '../respond.ts';
import type { Handler } from '../router.ts';

/** Tells whoever publishes the site which build is live and how old its data is. */
export const health: Handler = ({ version, data }) =>
  json({ status: 'ok', version, dataCheckedOn: data.site.checkedOn });
