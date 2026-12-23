import { json } from '../respond.ts';
import type { Handler } from '../router.ts';

export const dataset: Handler = ({ dataset }) => json(dataset);
