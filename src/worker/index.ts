import client from 'virtual:client';
import data from 'virtual:site-data';
import files from 'virtual:static-files';
import today from 'virtual:today';
import version from 'virtual:version';
import type { Dataset } from '../shared/types.ts';
import * as pages from '../web/render.tsx';
import { createWorker } from './router.ts';

// The first assistant reads the same text that the worker serves, so that text is held once.
const dataset = JSON.parse(String(files['/data/public.json']?.body)) as Dataset;

// Only the dev server fixes the day, when it builds. No request can choose one.
const now = () => (today ? new Date(`${today}T11:00:00Z`) : new Date());

pages.prepareSearch(data);

export default createWorker({ dataset, data, files, version, pages, client, now });
