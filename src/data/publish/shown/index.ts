// shown/<id>.json: each measure as the pages show it, in the short form of src/shared/packed.ts. The
// explorer loads one when a reader chooses it. Gas is a daily average in it, and the measures that
// the site works out are there too, so for other uses the files in series/ are the better ones.
import { packedFile, packMeasure } from '../../../shared/packed.ts';
import { shownMeasures } from '../../../shared/shown.ts';
import { creditFor, publishedAt, type Publication } from '../publication.ts';

export default ((data) =>
  Object.fromEntries(
    [...shownMeasures(data).values()].map((measure) => {
      const { months, annual = [] } = measure;
      const { credit, rule } = creditFor(
        data,
        [
          ...months.flatMap(({ sources }) => sources),
          ...annual.flatMap(({ cites }) => cites.map(({ source }) => source)),
        ],
        'aggregates',
      );
      return [
        packedFile(measure.id).slice(publishedAt.length),
        { credit, rule, measure: packMeasure(measure) },
      ];
    }),
  )) satisfies Publication;
