import { formatCount, formatDate, formatFileSize } from '../../../shared/format.ts';
import { upperFirst } from '../../../shared/words.ts';
import { Fold } from '../fold/fold.tsx';
import { ExternalLink } from '../link/external-link.tsx';
import { Table, type Column } from '../table/table.tsx';
import { nameOfFormat } from './files.ts';

/** A file of a publisher that figures of this site were read from. publisherFile() makes one. */
export interface PublisherFile {
  id: string;
  title: string;
  url: string;
  sha256: string;
  bytes: number;
  mediaType: string;
  /** YYYY-MM-DD. */
  readOn: string;
  publishedOn?: string;
  /** What to know about it. */
  note?: string;
  /** The months, in words. */
  months: string;
}

interface Props {
  /** What the files are for. It is there for screen readers. */
  caption: string;
  /** What `months` says: "Months from it" or "Months in it". */
  monthsHead: string;
  files: readonly PublisherFile[];
}

/** A publisher with a file a month has a dozen new ones each year. As many show at once. */
const most = 6;

/** The files of the publishers, each with its address, its dates and its checksum. */
export function PublisherFiles({ files, ...props }: Props) {
  const earlier = files.slice(most);
  return (
    <>
      <FileTable {...props} files={files.slice(0, most)} />
      {earlier.length > 0 && (
        <div class="publisher-files-earlier">
          <Fold summary={upperFirst(formatCount(earlier.length, 'earlier file'))}>
            <FileTable {...props} caption={`${props.caption}, continued`} files={earlier} />
          </Fold>
        </div>
      )}
    </>
  );
}

function FileTable({ caption, monthsHead, files }: Props) {
  // Some publishers never write a date on a file. Then there is no column for it.
  const dated: Column<PublisherFile>[] = files.some(({ publishedOn }) => publishedOn)
    ? [
        {
          head: 'Published on',
          small: true,
          oneLine: true,
          cell: ({ publishedOn }) => publishedOn && formatDate(publishedOn),
        },
      ]
    : [];
  return (
    <Table
      caption={caption}
      phones="stack"
      rows={files}
      rowId={({ id }) => id}
      columns={[
        {
          head: 'File',
          plain: true,
          cell: ({ title, url }) => <ExternalLink href={url}>{title}</ExternalLink>,
          below: ({ note, sha256 }) => (
            <>
              {note && <>{note} </>}
              <span class="publisher-files-sum">SHA-256: {sha256}</span>
            </>
          ),
        },
        { head: monthsHead, small: true, cell: ({ months }) => months },
        ...dated,
        { head: 'Read on', small: true, oneLine: true, cell: ({ readOn }) => formatDate(readOn) },
        {
          head: 'Kind and size',
          small: true,
          oneLine: true,
          cell: ({ mediaType, bytes }) => `${nameOfFormat(mediaType)}, ${formatFileSize(bytes)}`,
        },
      ]}
    />
  );
}
