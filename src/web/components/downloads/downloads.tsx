import { formatFileSize } from '../../../shared/format.ts';
import { FileLink } from '../stand-in/links.tsx';

export interface Download {
  /** What is in the file: "Oil and condensate, every month". */
  name: string;
  /** "CSV", "JSON" or "GeoJSON". */
  format: string;
  href: `/${string}`;
  bytes?: number;
  /** What a reader has to know before using it. */
  note?: string;
}

/** Files that the browser saves, each with its format and size. */
export const Downloads = ({ files }: { files: readonly Download[] }) => (
  <ul class="downloads" role="list">
    {files.map(({ name, format, href, bytes, note }) => (
      <li key={href}>
        <FileLink href={href} download>
          {name}
        </FileLink>
        <span class="downloads-format">
          {format}
          {bytes !== undefined && `, ${formatFileSize(bytes)}`}
        </span>
        {note && <small>{note}</small>}
      </li>
    ))}
  </ul>
);
