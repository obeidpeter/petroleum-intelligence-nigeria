import files from 'virtual:static-files';
import version from 'virtual:version';
import type { Dataset } from '../shared/types.ts';
import { createWorker } from './router.ts';

// The assistant reads the same text that the page downloads, so the worker holds the data once.
const dataset = JSON.parse(String(files['/data/public.json']?.body)) as Dataset;

export default createWorker({ dataset, files, version });
