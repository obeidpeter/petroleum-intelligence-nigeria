// The way back from the law to the guide: which topic explains a section of the Act.
import { oncePer } from '../../../shared/once.ts';
import { placesIn } from '../../lib/law-places.ts';
import type { Site } from '../../lib/site.ts';
import { topicsOf, type Topic } from './topics.ts';

export interface ActSections {
  /** The numbers, in order. Neighbours that the same topics explain stand together. */
  sections: number[];
  topics: Topic[];
}

const theAct = 'pia-2021';

export const sectionsOfTheAct = oncePer((site: Site): readonly ActSections[] => {
  const byNumber = new Map<number, Topic[]>();
  for (const topic of topicsOf(site, 'petroleum-industry-act')) {
    const places = topic.paragraphs
      .flatMap(({ cites }) => cites)
      .filter(({ source }) => source === theAct)
      .flatMap(({ locator = '' }) => placesIn(locator));
    for (const place of new Set(places)) {
      const [, number] = /^section (\d+)$/.exec(place) ?? [];
      if (number) byNumber.set(Number(number), [...(byNumber.get(Number(number)) ?? []), topic]);
    }
  }
  const rows: ActSections[] = [];
  for (const [number, topics] of [...byNumber].sort(([a], [b]) => a - b)) {
    const last = rows.at(-1);
    if (last && String(last.topics.map(({ id }) => id)) === String(topics.map(({ id }) => id)))
      last.sections.push(number);
    else rows.push({ sections: [number], topics });
  }
  return rows;
});
