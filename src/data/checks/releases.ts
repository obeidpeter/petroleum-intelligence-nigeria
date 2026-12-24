// The records of the publishers' files.
import { checkUnique, fileOf, type Parsed, type Report } from './shared.ts';

export function checkReleases({ releases, site }: Parsed, report: Report) {
  for (const release of releases) {
    const { covers, retrievedOn, publisherDate } = release;
    const tell = (field: string, message: string) =>
      report(fileOf('releases', release), field, message);
    if (retrievedOn.slice(0, 7) < covers.to)
      tell('retrievedOn', `${retrievedOn} is before the last month the file covers (${covers.to})`);
    if (site && retrievedOn > site.checkedOn)
      tell('retrievedOn', `${retrievedOn} is after the last check of the data (${site.checkedOn})`);
    if (publisherDate !== undefined && publisherDate > retrievedOn)
      tell('publisherDate', `${publisherDate} is after the download on ${retrievedOn}`);
  }
  checkUnique(
    releases.map(({ sha256 }) => sha256),
    (index, checksum) => {
      const [first, second] = [releases.find(({ sha256 }) => sha256 === checksum), releases[index]];
      if (first && second)
        report(fileOf('releases', second), 'sha256', `is the same file as "${first.id}"`);
    },
  );
}
