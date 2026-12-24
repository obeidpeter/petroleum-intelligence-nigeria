import client from 'virtual:client';
import data from 'virtual:site-data';
import files from 'virtual:static-files';
import today from 'virtual:today';
import version from 'virtual:version';
import { dateInLagos } from '../shared/today.ts';
import * as pages from '../web/render.tsx';
import * as assistant from './assistant.ts';
import { createWorker } from './router.ts';

// Only the dev server fixes the day, when it builds. No request can choose one.
const now = () => (today ? new Date(`${today}T11:00:00Z`) : new Date());

pages.prepare(data);

export default createWorker({
  data,
  files,
  version,
  pages,
  client,
  now,
  warmUp: (time) => assistant.prepare(data, dateInLagos(time)),
});
