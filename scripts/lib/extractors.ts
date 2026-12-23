import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Problem } from '../../src/data/validate.ts';
import { isId } from '../../src/shared/ids.ts';
import type { Entity } from '../../src/shared/types.ts';

/**
 * Finds releases whose extractor is not a folder in scripts/ingest/. Every published figure can be
 * worked out again from the publisher's file, so the code that reads the file has to be here.
 */
export const checkExtractors = (
  releases: readonly Partial<Entity.Release>[],
  root: string,
): Problem[] =>
  releases.flatMap(({ id = '', extractor }) =>
    // A name of the wrong form is a problem of its own.
    extractor === undefined ||
    !isId(extractor) ||
    existsSync(join(root, 'scripts/ingest', extractor, 'index.ts'))
      ? []
      : [
          {
            file: `releases/${id}.json`,
            field: 'extractor',
            message: `there is no scripts/ingest/${extractor}/index.ts`,
          },
        ],
  );
