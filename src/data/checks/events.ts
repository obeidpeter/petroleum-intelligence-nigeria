import { checkUnique, fileOf, type Parsed, type Report } from './shared.ts';

/** The pages find the dates of a topic and of a licensing round by what the events name. */
export function checkEvents({ calendar, guide, blocks }: Parsed, report: Report) {
  const rounds = new Set(blocks.map(({ round }) => round));
  // These explain the site and its figures, so no date has its rule there.
  const noLaw = new Set(
    guide.filter((section) => ['about', 'methods'].includes(section.guide)).map(({ id }) => id),
  );
  for (const event of calendar) {
    const file = fileOf('calendar', event);
    if (event.round !== undefined && !rounds.has(event.round))
      report(
        file,
        'round',
        `no block on record is in the round "${event.round}"; leave it out until there is one`,
      );
    event.guide?.forEach((id, index) => {
      if (noLaw.has(id)) report(file, `guide[${index}]`, `"${id}" is not about a law or a round`);
    });
    checkUnique(event.guide ?? [], (index, id) =>
      report(file, `guide[${index}]`, `"${id}" is listed twice`),
    );
  }
}
