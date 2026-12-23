import files from 'virtual:static-files';
import version from 'virtual:version';
import dataset from 'virtual:site-data';
import { createWorker } from './router.ts';

export default createWorker({ dataset, files, version });
