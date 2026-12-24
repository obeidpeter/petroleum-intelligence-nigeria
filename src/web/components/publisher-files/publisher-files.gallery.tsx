import type { GalleryEntry } from '../../gallery/entry.ts';
import { newestFirst, publisherFile } from './files.ts';
import { PublisherFiles } from './publisher-files.tsx';

export default {
  title: 'Files of the publisher',
  about:
    'What the figures were read from. The checksum shows whether a file is still the one that was read. The column for the day of publication is there when at least one file has one.',
  examples: [
    {
      name: 'Files with the day of publication',
      content: (site) => (
        <PublisherFiles
          caption="Two fact sheets"
          monthsHead="Months in it"
          files={newestFirst(site.releases.filter(({ publisherDate }) => publisherDate))
            .slice(0, 2)
            .map((release) => publisherFile(release))}
        />
      ),
    },
    {
      name: 'More files than show at once',
      content: (site) => (
        <PublisherFiles
          caption="Every fact sheet"
          monthsHead="Months in it"
          files={newestFirst(site.releases.filter(({ publisherDate }) => publisherDate)).map(
            (release) => publisherFile(release),
          )}
        />
      ),
    },
    {
      name: 'A file without it, and the months that were taken from it',
      content: (site) => (
        <PublisherFiles
          caption="One table"
          monthsHead="Months from it"
          files={site.releases
            .filter(({ publisherDate }) => !publisherDate)
            .slice(0, 1)
            .map((release) => publisherFile(release, [release.covers.from, release.covers.to]))}
        />
      ),
    },
  ],
} satisfies GalleryEntry;
