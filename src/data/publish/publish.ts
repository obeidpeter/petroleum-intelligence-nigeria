// Runs every publication. The build puts the files into the worker.
import type { SiteData } from '../../shared/types.ts';
import { checkTerms } from '../checks/sources.ts';
import publications from './index.gen.ts';
import { publishedAt, TermsError, type JsonFile, type Publication } from './publication.ts';

/** The files to serve, by their path on the site. */
export function publishFiles(
  data: SiteData,
  all: Record<string, Publication> = publications,
): Map<string, string> {
  // data/ has passed this check. It runs again so that nothing else can be published either.
  const refused: string[] = [];
  checkTerms(data, (file, field, message) => refused.push(`${file}, ${field}: ${message}`));
  if (refused.length) throw new TermsError(refused.join('\n'));

  const files = new Map<string, string>();
  for (const [name, publication] of Object.entries(all))
    for (const [path, content] of Object.entries(publication(data))) {
      if (!/^([a-z0-9-]+\/)*[a-z0-9-]+\.(json|csv|xml)$/.test(path))
        throw new Error(`The publication "${name}" makes "${path}", which is not a file name`);
      if (files.has(publishedAt + path))
        throw new Error(`Two publications make "${path}"; one of them is "${name}"`);
      if (path.endsWith('.json') === (typeof content === 'string'))
        throw new Error(`The publication "${name}" makes "${path}" from the wrong kind of content`);
      if (typeof content !== 'string' && !isCredited(content))
        throw new TermsError(
          `The publication "${name}" makes "${path}" without a credit and a rule. Take both from creditFor(), or set the credit to null when the file holds no figures`,
        );
      files.set(
        publishedAt + path,
        typeof content === 'string' ? content : JSON.stringify(content),
      );
    }
  return files;
}

const isCredited = ({ credit, rule }: JsonFile): boolean =>
  credit === null || Boolean(credit?.trim() && rule);
