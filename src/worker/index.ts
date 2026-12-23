import dataset from 'virtual:dataset';
import files from 'virtual:static-files';
import { createWorker } from './router.ts';

export default createWorker({ dataset, files });
