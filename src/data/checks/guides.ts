import type { Guide } from '../schema.ts';
import { fileOf, groupBy, type Parsed, type Report } from './shared.ts';

/** Sections of these guides explain a law or rules, so they must name their source. */
const needCites: Guide['guide'][] = ['petroleum-industry-act', 'licensing-round'];

export function checkGuides({ guide: sections }: Parsed, report: Report) {
  for (const section of sections)
    if (
      needCites.includes(section.guide) &&
      !section.paragraphs.some((paragraph) => paragraph.cites.length)
    )
      report(
        fileOf('guide', section),
        'paragraphs',
        `a section of "${section.guide}" cites a source`,
      );

  for (const same of groupBy(sections, ({ guide, order }) => `${guide} ${order}`).values())
    for (const section of same) {
      const other = same.find((item) => item !== section);
      if (other)
        report(
          fileOf('guide', section),
          'order',
          `${section.order} is also the place of ${other.id} in "${section.guide}"`,
        );
    }
}
